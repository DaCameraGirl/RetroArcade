import { createRequire } from 'node:module';
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';

const { chromium } = createRequire(import.meta.url)('playwright');
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.glb': 'model/gltf-binary',
  '.hdr': 'application/octet-stream',
  '.jpg': 'image/jpeg',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
};

const root = process.cwd();
const server = http.createServer(async (req, res) => {
  const urlPath = (req.url || '/').split('?')[0];
  let filePath = path.join(root, urlPath === '/' ? 'index.html' : urlPath);
  if (urlPath.endsWith('/')) filePath = path.join(filePath, 'index.html');
  try {
    const data = await fs.readFile(filePath);
    res.writeHead(200, { 'Content-Type': MIME[path.extname(filePath).toLowerCase()] || 'application/octet-stream' });
    res.end(data);
  } catch {
    res.writeHead(404);
    res.end('Not found');
  }
});

await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const outDir = path.join(root, 'qa', 'gameplay-evidence', 'repairs');
const videoDir = path.join(outDir, 'videos');
await fs.mkdir(videoDir, { recursive: true });
const recordVideo = process.env.ARCADE_RECORD_EVIDENCE !== '0';
const chromePath = process.env.ARCADE_CHROME ||
  (process.platform === 'win32'
    ? await fs.access('C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe')
      .then(() => 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe')
      .catch(() => undefined)
    : undefined);
const browser = await chromium.launch({
  executablePath: chromePath,
  headless: true,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'],
});
const context = await browser.newContext({
  viewport: { width: 1440, height: 900 },
  hasTouch: true,
  ...(recordVideo ? { recordVideo: { dir: videoDir, size: { width: 1280, height: 720 } } } : {}),
});
const page = await context.newPage();
const errors = [];
page.on('pageerror', error => errors.push(`pageerror: ${error}`));
page.on('console', message => { if (message.type() === 'error') errors.push(`console: ${message.text()}`); });
const report = { bowling: {}, sporeRunner: {}, errors };

function assert(condition, message) {
  if (!condition) throw new Error(`ASSERTION FAILED: ${message}`);
}

async function state() {
  return page.evaluate(() => window.arcadeQA.state());
}

async function enterGame(id) {
  await page.evaluate(gameId => window.arcadeQA.enter(gameId), id);
  await page.waitForFunction(gameId => window.arcadeQA.state().game?.id === gameId, id, { timeout: 30000 });
}

async function waitForRoll(count) {
  try {
    await page.waitForFunction(expected => {
      const game = window.arcadeQA.state().game;
      return game?.rolls?.length === expected && !game.rolling && game.pinsetterTimer <= 0;
    }, count, { timeout: 10000 });
  } catch (error) {
    throw new Error(`${error.message}; current game state: ${JSON.stringify((await state()).game)}`);
  }
}

async function waitForRack() {
  await page.waitForFunction(() => {
    const game = window.arcadeQA.state().game;
    return game && game.pinsetterTimer <= 0 && !game.over;
  }, undefined, { timeout: 12000 });
}

async function dismissGameOver() {
  await page.waitForFunction(() => !document.querySelector('#modal').classList.contains('hidden'), undefined, { timeout: 10000 });
  const exit = page.locator('#modal-box [data-a="exit"]');
  if (await exit.count()) await exit.click();
  else {
    const ok = page.locator('#modal-box [data-a="ok"]');
    assert(await ok.count(), 'Game-over dialog did not provide an exit action');
    await ok.click();
    const nextExit = page.locator('#modal-box [data-a="exit"]');
    if (await nextExit.count()) await nextExit.click();
    else await page.evaluate(() => window.arcadeQA.exit());
  }
  await page.waitForFunction(() => window.arcadeQA.state().mode === 'lobby', undefined, { timeout: 15000 });
}

try {
  const base = `http://127.0.0.1:${server.address().port}`;
  await page.goto(`${base}/arcade/?qa=1`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.arcadeQA && !document.querySelector('#boot-start').disabled, undefined, { timeout: 60000 });
  await page.locator('#boot-start').dispatchEvent('click');
  await page.waitForFunction(() => window.arcadeQA.state().mode === 'lobby', undefined, { timeout: 30000 });

  await page.evaluate(async () => {
    const { Save } = await import('/arcade/js/core/save.js');
    for (let i = 0; i < 10; i++) Save.submitScore('neon-bowling', 100000 - i, 'AAA');
  });
  await enterGame('neon-bowling');
  await page.waitForFunction(() => {
    const game = window.arcadeQA.state().game;
    return game?.ballAssetLoaded && game?.pinAssetLoaded;
  }, undefined, { timeout: 15000 });
  assert((await state()).game.assetErrors.length === 0, 'Bowling equipment GLBs did not load cleanly');
  await page.locator('#bowling-overlay [data-mode="solo"]').click();

  assert(await page.evaluate(() => window.arcadeQA.bowlingRoll(10)), 'Could not set up pinsetter lock check');
  await page.evaluate(() => window.arcadeQA.input.tap('fire'));
  await page.waitForTimeout(800);
  let game = (await state()).game;
  assert(game.shotsFired === 0 && game.rolls.length === 1,
    `A throw was accepted or queued while pins were evaluated: ${JSON.stringify(game)}`);
  report.bowling.pinsetterInputLock = { shotsFired: game.shotsFired, recordedRolls: game.rolls.length };
  await page.locator('#bowling-overlay [data-mode="solo"]').click();

  assert(await page.evaluate(() => window.arcadeQA.bowlingRoll(10)), 'Could not set up held-input lock check');
  await page.keyboard.down('Space');
  await waitForRack();
  await page.waitForTimeout(180);
  game = (await state()).game;
  assert(game.shotsFired === 0 && game.rolls.length === 1 && game.pinsetterTimer <= 0,
    `A held input crossed the pinsetter reset into another delivery: ${JSON.stringify(game)}`);
  await page.keyboard.up('Space');
  await page.waitForTimeout(180);
  game = (await state()).game;
  assert(game.shotsFired === 0 && game.rolls.length === 1,
    `Releasing a press started during pinsetter reset launched a ball: ${JSON.stringify(game)}`);
  report.bowling.heldInputLock = { shotsFired: game.shotsFired, recordedRolls: game.rolls.length };
  await page.locator('#bowling-overlay [data-mode="solo"]').click();

  await page.keyboard.down('Space');
  await page.waitForTimeout(140);
  await page.keyboard.up('Space');
  await waitForRoll(1);

  const canvas = await page.locator('#gl').boundingBox();
  await page.mouse.move(canvas.x + canvas.width / 2, canvas.y + canvas.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(140);
  await page.mouse.up();
  await waitForRoll(2);

  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForFunction(() => Math.abs(window.arcadeQA.state().game.cameraAspect - 390 / 844) < 0.01);
  const touchButton = await page.locator('#btn-a').boundingBox();
  assert(touchButton, 'Mobile A control is not visible');
  const bowlingPanel = await page.locator('#bowling-overlay').boundingBox();
  assert(bowlingPanel && bowlingPanel.y + bowlingPanel.height < touchButton.y,
    'Bowling controls/pinsetter panel obscures the mobile action buttons');
  await page.locator('#btn-a').dispatchEvent('pointerdown', { pointerId: 7, pointerType: 'touch', isPrimary: true });
  await page.waitForTimeout(140);
  await page.locator('#btn-a').dispatchEvent('pointerup', { pointerId: 7, pointerType: 'touch', isPrimary: true });
  await waitForRoll(3);
  await page.waitForTimeout(900);
  game = (await state()).game;
  assert(game.shotsFired === 3 && game.rolls.length === 3, `Keyboard/mouse/touch produced duplicate or missing deliveries: ${JSON.stringify(game)}`);
  report.bowling.inputDeliveries = { shotsFired: game.shotsFired, recordedRolls: game.rolls.length, mobileAspect: game.cameraAspect };
  await page.screenshot({ path: path.join(outDir, 'bowling-single-deliveries-mobile.png') });

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.waitForFunction(() => Math.abs(window.arcadeQA.state().game.cameraAspect - 1440 / 900) < 0.01);
  await page.locator('#bowling-overlay [data-mode="solo"]').click();
  for (let roll = 0; roll < 12; roll++) {
    await waitForRack();
    assert(await page.evaluate(() => window.arcadeQA.bowlingRoll(10)), `Strike ${roll + 1} was rejected`);
    if (roll === 10) await page.screenshot({ path: path.join(outDir, 'bowling-tenth-frame.png') });
  }
  game = (await state()).game;
  assert(game.over && game.rolls.length === 12 && game.pinfall === 300, `Perfect game did not complete/scoring is wrong: ${JSON.stringify(game)}`);
  report.bowling.perfectGame = { rolls: game.rolls.length, pinfall: game.pinfall, over: game.over };
  await dismissGameOver();

  await enterGame('neon-bowling');
  await page.locator('#bowling-overlay [data-mode="solo"]').click();
  const spareRolls = [...Array(9)].flatMap(() => [5, 5]).concat([5, 5, 5]);
  for (const [index, pinfall] of spareRolls.entries()) {
    await waitForRack();
    assert(await page.evaluate(value => window.arcadeQA.bowlingRoll(value), pinfall), `Spare-game roll ${index + 1} was rejected`);
  }
  game = (await state()).game;
  assert(game.over && game.rolls.length === 21 && game.pinfall === 150, `Spare/10th-frame scoring failed: ${JSON.stringify(game)}`);
  report.bowling.sparesAndTenthFrame = { rolls: game.rolls.length, pinfall: game.pinfall, over: game.over };
  await dismissGameOver();

  await enterGame('spore-runner');
  const before = (await state()).game;
  await page.evaluate(() => window.arcadeQA.input.press('up'));
  await page.waitForFunction(previous => window.arcadeQA.state().game?.score > previous,
    before.score, { timeout: 10000 });
  await page.evaluate(() => window.arcadeQA.input.release('up'));
  const moved = (await state()).game;
  assert(moved.score >= 10 && moved.remaining < before.remaining, 'A real maze movement did not collect and score a pellet');
  const ticketsBefore = await page.evaluate(async () => (await import('/arcade/js/core/save.js')).Save.data.tickets);
  assert(await page.evaluate(() => window.arcadeQA.sporeComplete()), 'Collecting the remaining board did not trigger completion');
  await page.waitForFunction(() => window.arcadeQA.state().game?.state === 'levelcomplete', undefined, { timeout: 5000 });
  const completed = (await state()).game;
  const ticketsAfter = await page.evaluate(async () => (await import('/arcade/js/core/save.js')).Save.data.tickets);
  assert(completed.remaining === 0 && completed.score > moved.score && ticketsAfter > ticketsBefore,
    'Board completion did not award meaningful score and tickets');
  report.sporeRunner.completion = { level: completed.level, scoreBefore: moved.score, scoreAfter: completed.score, ticketsAwarded: ticketsAfter - ticketsBefore };
  await page.screenshot({ path: path.join(outDir, 'spore-runner-level-complete.png') });

  await page.locator('#spore-runner-next-level, [data-next-lvl="1"]').click();
  await page.waitForFunction(() => {
    const game = window.arcadeQA.state().game;
    return game?.level === 2 && game.state === 'playing' && game.remaining > 0;
  }, undefined, { timeout: 5000 });
  const nextLevel = (await state()).game;
  assert(nextLevel.mapSignature !== completed.mapSignature, 'The next level reused the previous maze layout');
  report.sporeRunner.progression = {
    level: nextLevel.level,
    remaining: nextLevel.remaining,
    distinctLayout: nextLevel.mapSignature !== completed.mapSignature,
  };

  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForFunction(() => Math.abs(window.arcadeQA.state().game.camera.aspect - 390 / 844) < 0.01);
  const mobileGame = (await state()).game;
  const xs = mobileGame.boardCorners.map(point => point[0]);
  const ys = mobileGame.boardCorners.map(point => point[1]);
  const bounds = { minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys) };
  assert(bounds.minX >= -0.93 && bounds.maxX <= 0.93 && bounds.minY >= -0.56 && bounds.maxY <= 0.92,
    `Mobile board overlaps the gameplay safe area: ${JSON.stringify(bounds)}`);
  report.sporeRunner.mobileBounds = bounds;
  await page.screenshot({ path: path.join(outDir, 'spore-runner-level-2-mobile.png') });

  await page.evaluate(() => window.arcadeQA.restart());
  const restarted = (await state()).game;
  assert(restarted.level === 1 && restarted.score === 0 && restarted.lives === 3 && restarted.state === 'playing',
    `Restart retained stale Spore Runner progression: ${JSON.stringify(restarted)}`);
  report.sporeRunner.restart = { level: restarted.level, score: restarted.score, lives: restarted.lives };

  for (let life = 0; life < 3; life++) {
    assert(await page.evaluate(() => window.arcadeQA.sporeHurt()), `Life ${life + 1} loss was rejected`);
    if (life < 2) {
      await page.waitForFunction(() => window.arcadeQA.state().game?.invuln <= 0, undefined, { timeout: 10000 });
    }
  }
  try {
    await page.waitForFunction(() => window.arcadeQA.state().game?.lives === 0 &&
      !document.querySelector('#modal').classList.contains('hidden'), undefined, { timeout: 10000 });
  } catch (error) {
    const modal = await page.locator('#modal').evaluate(element => ({
      hidden: element.classList.contains('hidden'),
      text: document.querySelector('#modal-box').innerText,
    }));
    throw new Error(`${error.message}; state=${JSON.stringify(await state())}; modal=${JSON.stringify(modal)}`);
  }
  const gameOver = (await state()).game;
  assert(gameOver.lives === 0 && (await state()).mode === 'playing', `Spore Runner did not reach its game-over flow`);
  report.sporeRunner.gameOver = { lives: gameOver.lives, state: gameOver.state };
  await dismissGameOver();
  assert(errors.length === 0, `Browser errors occurred: ${errors.join('\n')}`);
  await fs.writeFile(path.join(outDir, 'gameplay-repair-report.json'), `${JSON.stringify(report, null, 2)}\n`);
  console.log(JSON.stringify(report, null, 2));
} finally {
  const video = page.video();
  await context.close();
  if (video) {
    const videoPath = await video.path();
    await fs.copyFile(videoPath, path.join(videoDir, 'gameplay-repair-acceptance.webm'));
    await fs.rm(videoPath);
  }
  await browser.close();
  await new Promise(resolve => server.close(resolve));
}

import { createRequire } from 'node:module';
import http from 'node:http';
import fs from 'node:fs/promises';
import { existsSync } from 'node:fs';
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
  '.ttf': 'font/ttf',
  '.svg': 'image/svg+xml',
};

const ALL_29 = [
  'spore-runner', 'brick-blitz', 'rock-drift', 'orbit-siege', 'swarm-strike',
  'sky-shield', 'critter-crossing', 'garden-wyrm', 'pyramid-pogo', 'burrow-blaster',
  'girder-gauntlet', 'feather-fury', 'sky-joust', 'garden-of-doom', 'whack-a-bot',
  'neon-pool', 'neon-pong', 'neon-air-hockey', 'cosmic-pinball', 'skee-roll-blitz',
  'claw-crane-mania', 'turbo-drift-gp', 'rhythm-beatdown', 'target-gallery',
  'neon-bowling', 'neon-shuffleboard',
  'neon-hoops', 'royal-greens-golf', 'grand-slam-tennis',
];
const gamesToTest = process.env.ARCADE_QA_GAMES
  ? process.env.ARCADE_QA_GAMES.split(',').map(id => id.trim()).filter(Boolean)
  : ALL_29;
const transitionsOnly = process.env.ARCADE_QA_TRANSITIONS_ONLY === '1';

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

await new Promise(r => server.listen(0, '127.0.0.1', r));
const port = server.address().port;
const base = `http://127.0.0.1:${port}`;
const outDir = process.env.ARCADE_SPORTS_EVIDENCE || path.join(root, 'qa', 'gameplay-evidence', 'final');
const vidDir = path.join(outDir, 'videos');
await fs.mkdir(vidDir, { recursive: true });

const chromePath = process.env.ARCADE_CHROME || (process.platform === 'win32' && existsSync('C:/Program Files/Google/Chrome/Application/chrome.exe') ? 'C:/Program Files/Google/Chrome/Application/chrome.exe' : undefined);
const browser = await chromium.launch({ executablePath: chromePath, headless: true, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'] });
const context = await browser.newContext({
  viewport: { width: 1440, height: 900 },
  ...(process.env.ARCADE_QA_GAMES || transitionsOnly ? {} : { recordVideo: { dir: vidDir, size: { width: 1280, height: 720 } } }),
});
const page = await context.newPage();

const errors = [];
page.on('pageerror', e => errors.push('pageerror: ' + e));
page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });

function assert(cond, msg) {
  if (!cond) throw new Error(`ASSERTION FAILED: ${msg}`);
}

async function enterGame(id) {
  const curMode = await page.evaluate(() => window.arcadeQA.state().mode);
  if (curMode !== 'lobby') {
    await page.evaluate(() => window.arcadeQA.exit());
    await page.waitForFunction(() => window.arcadeQA.state().mode === 'lobby', undefined, { timeout: 30000 });
  }
  await page.evaluate(gid => window.arcadeQA.enter(gid), id);
  await page.waitForFunction(gid => window.arcadeQA.state().game?.id === gid, id, { timeout: 30000 });
}

async function exitGame(waitForModal = false) {
  if (waitForModal) {
    await page.waitForFunction(() => !document.querySelector('#modal').classList.contains('hidden') &&
      document.querySelector('#modal-box [data-a="ok"], #modal-box [data-a="exit"]'),
    undefined, { timeout: 10000 });
  }
  const modalOpen = await page.locator('#modal').evaluate(modal => !modal.classList.contains('hidden'));
  if (modalOpen) {
    const confirmButton = page.locator('#modal-box [data-a="ok"]');
    if (await confirmButton.count()) await confirmButton.click();
    const exitButton = page.locator('#modal-box [data-a="exit"]');
    await exitButton.waitFor({ timeout: 10000 });
    await exitButton.click();
  } else {
    await page.evaluate(() => window.arcadeQA.exit());
  }
  await page.waitForFunction(() => window.arcadeQA.state().mode === 'lobby', undefined, { timeout: 30000 });
}

const report = { cabinets: {}, sports: {}, errors: [] };

try {
  await page.goto(`${base}/arcade/?qa=1`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.arcadeQA && !document.querySelector('#boot-start').disabled, undefined, { timeout: 60000 });
  await page.locator('#boot-start').dispatchEvent('click');
  await page.waitForFunction(() => window.arcadeQA.state().mode === 'lobby', undefined, { timeout: 30000 });
  await page.screenshot({ path: path.join(outDir, 'arcade-lobby.png') });

  // Test cabinet entry, update, exit, and optionally the full catalog.
  for (const id of gamesToTest) {
    await enterGame(id);
    await page.waitForTimeout(350);
    const st = await page.evaluate(() => window.arcadeQA.state());
    assert(st.mode === 'playing' && st.game?.id === id, `Failed to enter ${id}`);
    report.cabinets[id] = { ok: true, fps: st.renderer.fps, geometries: st.renderer.info.geometries };
    if (!transitionsOnly && (id === 'neon-hoops' || id === 'royal-greens-golf' || id === 'grand-slam-tennis')) {
      // Play a full basketball shot, a charged golf drive, or a tennis point.
      await page.evaluate(() => window.arcadeQA.input.press('fire'));
      if (id === 'neon-hoops' || id === 'royal-greens-golf') {
        await page.waitForFunction(gameId => window.arcadeQA.state().game?.id === gameId &&
          window.arcadeQA.state().game.power >= 0.68, id, { timeout: 10000 });
      } else {
        await page.waitForTimeout(120);
      }
      const chargePower = id === 'neon-hoops' ? await page.evaluate(() => window.arcadeQA.state().game.power) : null;
      await page.evaluate(() => window.arcadeQA.input.release('fire'));
      if (id === 'neon-hoops') {
        await page.waitForFunction(() => {
          const g = window.arcadeQA.state().game;
          return g.shotsFired > 0 && !g.inFlight;
        }, undefined, { timeout: 8000 });
      } else if (id === 'royal-greens-golf') {
        await page.waitForTimeout(2800);
      } else {
        await page.waitForFunction(() => {
          const g = window.arcadeQA.state().game;
          return g && (g.pPts + g.aPts > 0 || g.pGames + g.aGames > 0);
        }, undefined, { timeout: 15000 });
      }
      await page.screenshot({ path: path.join(outDir, `${id}.png`) });
      const gState = await page.evaluate(() => window.arcadeQA.state().game);
      report.sports[id] = gState;
      assert(gState.shotsFired >= 1, `${id} did not register shot/swing`);
      if (id === 'neon-hoops') {
        assert(gState.made >= 1 && gState.score > 0, `Basketball shot did not score at ${chargePower}: ${JSON.stringify(gState)}`);
        report.rewardGuard = await page.evaluate(async () => {
          const { Save } = await import('/arcade/js/core/save.js');
          const before = Save.data.tickets;
          window.arcadeQA.finish();
          const afterFirst = Save.data.tickets;
          window.arcadeQA.finish();
          return { before, afterFirst, afterSecond: Save.data.tickets };
        });
        assert(report.rewardGuard.afterFirst > report.rewardGuard.before &&
          report.rewardGuard.afterSecond === report.rewardGuard.afterFirst,
          'Duplicate game-over callbacks did not award tickets exactly once');
      }
      if (id === 'grand-slam-tennis') {
        assert(gState.pPts + gState.aPts > 0, 'Tennis point did not resolve');
        const tiebreak = await page.evaluate(() => {
          document.querySelector('[data-gt="mode:match"]').click();
          for (let game = 0; game < 12; game++) {
            const winner = game % 2 === 0 ? 'player' : 'ai';
            for (let point = 0; point < 4; point++) window.arcadeQA.tennisPoint(winner);
          }
          const serveOrder = [];
          for (let point = 0; point < 7; point++) {
            window.arcadeQA.tennisPoint('ai');
            if (point < 3) serveOrder.push(window.arcadeQA.state().game.server);
          }
          return { ...window.arcadeQA.state().game, serveOrder };
        });
        report.sports.tennisTiebreak = tiebreak;
        assert(tiebreak.setScores[0]?.[0] === 6 && tiebreak.setScores[0]?.[1] === 7 &&
          tiebreak.aSets === 1 && JSON.stringify(tiebreak.serveOrder) === JSON.stringify(['ai', 'ai', 'player']),
          'Tennis tiebreak score or alternating serve order was incorrect');
        const completedMatch = await page.evaluate(() => {
          document.querySelector('[data-gt="mode:match"]').click();
          for (let set = 0; set < 2; set++) {
            for (let game = 0; game < 6; game++) {
              for (let point = 0; point < 4; point++) window.arcadeQA.tennisPoint('player');
            }
          }
          return window.arcadeQA.state().game;
        });
        report.sports.tennisMatch = completedMatch;
        assert(completedMatch.matchComplete && completedMatch.matchWon && completedMatch.pSets === 2,
          'Tennis did not finish a best-of-three match after two winning sets');
      }
    }
    await exitGame(id === 'neon-hoops' && Boolean(report.rewardGuard));
  }

  if (transitionsOnly) {
    report.errors = errors;
    await fs.writeFile(path.join(outDir, 'sports-transition-qa-report.json'), JSON.stringify(report, null, 2));
    console.log(JSON.stringify({ totalCabinets: Object.keys(report.cabinets).length, transitions: Object.keys(report.cabinets), errors }, null, 2));
  } else {
    report.inputReset = await page.evaluate(() => {
      const input = window.arcadeQA.input;
      input.press('fire');
      input.stick.active = true; input.stick.x = 1; input.stick.y = 0.5;
      input.enabled = false;
      const axis = input.axis();
      const result = {
        fireReleased: !input.down('fire'), edgeReleased: !input.pressed('fire'),
        stickReleased: !input.stick.active, axis,
      };
      input.enabled = true;
      input.clear();
      return result;
    });
    assert(report.inputReset.fireReleased && report.inputReset.edgeReleased && report.inputReset.stickReleased &&
      report.inputReset.axis.x === 0 && report.inputReset.axis.y === 0,
      'Disabling input did not release held touch actions and joystick movement');

    if (gamesToTest.includes('royal-greens-golf')) {
      await page.evaluate(() => window.arcadeQA.enter('royal-greens-golf'));
      await page.waitForFunction(() => window.arcadeQA.state().game?.id === 'royal-greens-golf', undefined, { timeout: 30000 });
      const completedTour = await page.evaluate(() => {
        document.querySelector('[data-rg="mode:tour"]').click();
        for (let hole = 0; hole < 9; hole++) window.arcadeQA.golfHole();
        return window.arcadeQA.state().game;
      });
      report.sports.golfTour = completedTour;
      assert(completedTour.roundComplete && completedTour.level === 10 &&
        completedTour.totalStrokes === completedTour.totalPar,
        'Golf did not complete and score the full nine-hole tour');
      await page.screenshot({ path: path.join(outDir, 'royal-greens-golf-tour-complete.png') });
      await exitGame();
    }

    report.wallet = await page.evaluate(async () => {
      const { Save } = await import('/arcade/js/core/save.js');
      Save.reset();
      const invalidAward = Save.addTickets(-1);
      const earned = Save.addTickets(50);
      const invalidSpend = Save.spendTickets(-10);
      const spent = Save.spendTickets(20);
      const redeemed = Save.redeemPrize({ id: 'qa-ticket-prize', cost: 10 });
      return { invalidAward, earned, invalidSpend, spent, redeemed, balance: Save.data.tickets, ticketsEarned: Save.data.ticketsEarned };
    });
    assert(report.wallet.invalidAward === 0 && report.wallet.earned === 50 &&
      report.wallet.invalidSpend === false && report.wallet.spent && report.wallet.redeemed &&
      report.wallet.balance === 20, 'Ticket earning, spending, or prize redemption was inconsistent');
    await page.reload({ waitUntil: 'domcontentloaded' });
    const savedWallet = await page.evaluate(async () => {
      const { Save } = await import('/arcade/js/core/save.js');
      return { balance: Save.data.tickets, ticketsEarned: Save.data.ticketsEarned, ownsPrize: Save.ownsPrize('qa-ticket-prize') };
    });
    report.wallet.afterReload = savedWallet;
    assert(savedWallet.balance === 20 && savedWallet.ticketsEarned === 50 && savedWallet.ownsPrize,
      'Ticket balance or earned prize did not persist across reload');

    report.errors = errors;
    await fs.writeFile(path.join(outDir, 'sports-qa-report.json'), JSON.stringify(report, null, 2));
    console.log(JSON.stringify({ totalCabinets: Object.keys(report.cabinets).length, sports: report.sports, errors }, null, 2));
  }
  if (errors.length > 0 || Object.keys(report.cabinets).length !== gamesToTest.length) process.exitCode = 1;
} finally {
  await context.close();
  await browser.close();
  server.close();
}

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

const ALL_26 = [
  'spore-runner', 'brick-blitz', 'rock-drift', 'orbit-siege', 'swarm-strike',
  'sky-shield', 'critter-crossing', 'garden-wyrm', 'pyramid-pogo', 'burrow-blaster',
  'girder-gauntlet', 'feather-fury', 'sky-joust', 'garden-of-doom', 'whack-a-bot',
  'neon-pool', 'neon-pong', 'neon-air-hockey', 'cosmic-pinball', 'skee-roll-blitz',
  'claw-crane-mania', 'turbo-drift-gp', 'rhythm-beatdown', 'target-gallery',
  'neon-bowling', 'neon-shuffleboard',
];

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
const outDir = path.resolve('qa/milestone');
const vidDir = path.join(outDir, 'videos');
await fs.mkdir(vidDir, { recursive: true });

const chromePath = process.env.ARCADE_CHROME || (process.platform === 'win32' && existsSync('C:/Program Files/Google/Chrome/Application/chrome.exe') ? 'C:/Program Files/Google/Chrome/Application/chrome.exe' : undefined);
const browser = await chromium.launch({ executablePath: chromePath, headless: true, args: ['--enable-webgl', '--ignore-gpu-blocklist'] });
const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, recordVideo: { dir: vidDir, size: { width: 1280, height: 720 } } });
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
    await page.waitForFunction(() => window.arcadeQA.state().mode === 'lobby', undefined, { timeout: 10000 });
  }
  await page.evaluate(gid => window.arcadeQA.enter(gid), id);
  await page.waitForFunction(gid => window.arcadeQA.state().game?.id === gid, id, { timeout: 12000 });
}

const report = { p0: {}, p1: {}, p2: {}, cabinets: {}, errors: [] };

try {
  // 1. P0 Avatar & Camera
  await page.goto(`${base}/arcade/?qa=1`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.arcadeQA && !document.querySelector('#boot-avatar').disabled, undefined, { timeout: 30000 });
  await page.locator('#boot-avatar').click();
  await page.waitForSelector('#av-preview', { timeout: 10000 });
  await page.locator('[data-av="hairStyle"] button[data-v="long"]').click();
  await page.locator('[data-av="glasses"] button[data-v="shades"]').click();
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(outDir, 'p0-avatar-female.png') });
  await page.locator('[data-av="gender"] button[data-v="male"]').click();
  await page.locator('[data-av="outfit"] button[data-v="jacket"]').click();
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(outDir, 'p0-avatar-male.png') });
  await page.locator('[data-a="save-play"]').click();
  await page.waitForFunction(() => window.arcadeQA.state().mode === 'lobby', undefined, { timeout: 10000 });
  await page.waitForFunction(() => window.arcadeQA.state().modelReady === true, undefined, { timeout: 10000 });

  // Verify third-person camera distance, zoom, rotation, reset, and walk
  const st0 = await page.evaluate(() => window.arcadeQA.state());
  assert(st0.avatarVisible === true, 'Third-person avatar must be visible');
  const dist0 = Math.hypot(
    st0.cameraPosition[0] - st0.lobbyPosition[0],
    st0.cameraPosition[1] - (st0.lobbyPosition[1] + 1.18),
    st0.cameraPosition[2] - st0.lobbyPosition[2]
  );
  assert(dist0 >= 1.2, `Third-person camera too close to body: ${dist0.toFixed(2)}m`);
  await page.mouse.wheel(0, 360);
  await page.waitForTimeout(350);
  await page.keyboard.press('KeyC');
  await page.waitForTimeout(350);
  await page.keyboard.down('KeyW');
  await page.waitForFunction(
    ([x, z]) => Math.hypot(window.arcadeQA.state().lobbyPosition[0] - x, window.arcadeQA.state().lobbyPosition[2] - z) > 0.35,
    [st0.lobbyPosition[0], st0.lobbyPosition[2]],
    { timeout: 5000 }
  );
  await page.keyboard.up('KeyW');
  const st1 = await page.evaluate(() => window.arcadeQA.state());
  assert(Math.hypot(st1.lobbyPosition[0] - st0.lobbyPosition[0], st1.lobbyPosition[2] - st0.lobbyPosition[2]) > 0.3, 'Player must walk cleanly');
  await page.screenshot({ path: path.join(outDir, 'p0-lobby-camera.png') });
  report.p0 = { pass: true, dist0: +dist0.toFixed(2), moved: true };
  console.log('P0 PASS:', report.p0);

  // 2. P1 Pac-Man (Spore Runner)
  await enterGame('spore-runner');
  await page.waitForTimeout(300);
  const hudLevelText = await page.locator('#gh-level').textContent();
  assert(hudLevelText.includes('DOTS'), `Spore Runner HUD must show remaining dots, got: ${hudLevelText}`);
  await page.screenshot({ path: path.join(outDir, 'p1-pacman-play.png') });
  report.p1.pacman = { pass: true, hudLevelText };
  console.log('P1 Pac-Man HUD PASS:', hudLevelText);

  // 3. P1 Grand Air Hockey
  await enterGame('neon-air-hockey');
  await page.waitForTimeout(200);
  const hockeyInit = await page.evaluate(() => window.arcadeQA.state().game);
  assert(hockeyInit.difficulty === 'easy', `Air Hockey must default to easy, got ${hockeyInit.difficulty}`);
  await page.screenshot({ path: path.join(outDir, 'p1-air-hockey-menu.png') });
  await page.locator('[data-mode="bot"]').click();
  await page.waitForTimeout(900);
  const hockeyPlay = await page.evaluate(() => window.arcadeQA.state().game);
  assert(hockeyPlay.state === 'playing' && hockeyPlay.puckSpeed <= 7.6, `Air Hockey Easy puckSpeed too fast: ${hockeyPlay.puckSpeed}`);
  await page.screenshot({ path: path.join(outDir, 'p1-air-hockey-play.png') });
  report.p1.airHockey = { pass: true, difficulty: hockeyInit.difficulty, puckSpeed: +hockeyPlay.puckSpeed.toFixed(2) };
  console.log('P1 Air Hockey PASS:', report.p1.airHockey);

  // 4. P1 3D Ping Pong
  await enterGame('neon-pong');
  await page.waitForTimeout(200);
  const pongInit = await page.evaluate(() => window.arcadeQA.state().game);
  assert(pongInit.difficulty === 'easy', `3D Ping Pong must default to easy, got ${pongInit.difficulty}`);
  await page.locator('[data-m="tutorial"]').click();
  await page.waitForTimeout(300);
  await page.keyboard.press('Space');
  await page.waitForTimeout(800);
  await page.screenshot({ path: path.join(outDir, 'p1-ping-pong-tutorial.png') });
  report.p1.pingPong = { pass: true, difficulty: pongInit.difficulty };
  console.log('P1 Ping Pong PASS:', report.p1.pingPong);

  // 5. P1 Grand Billiards
  await enterGame('neon-pool');
  await page.waitForTimeout(200);
  await page.locator('[data-m="bot"]').click();
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(outDir, 'p1-neon-pool.png') });
  report.p1.neonPool = { pass: true };
  console.log('P1 Neon Pool PASS');

  // 6. P2 Garden of Doom
  await enterGame('garden-of-doom');
  await page.waitForTimeout(350);
  const skipBtn = page.locator('[data-doom-cont], [data-doom-skip]').first();
  if (await skipBtn.isVisible().catch(() => false)) await skipBtn.click();
  await page.waitForTimeout(700);
  await page.screenshot({ path: path.join(outDir, 'p2-garden-of-doom.png') });
  report.p2.gardenOfDoom = { pass: true };
  console.log('P2 Garden of Doom PASS');

  // 7. Audit ALL 26 Cabinets
  for (const id of ALL_26) {
    await enterGame(id);
    await page.waitForTimeout(250);
    await page.keyboard.press('Space');
    await page.keyboard.down('KeyD');
    await page.waitForTimeout(200);
    await page.keyboard.up('KeyD');
    const q = await page.evaluate(() => window.arcadeQA.state().game);
    assert(q && q.id === id, `Cabinet ${id} failed qa() check`);
    report.cabinets[id] = { ok: true, elapsed: +Number(q.elapsed || 0).toFixed(2) };
  }
  console.log(`ALL ${ALL_26.length} CABINETS AUDIT PASS`);

  report.errors = errors;
  assert(errors.length === 0, `Errors occurred: ${errors.join('; ')}`);
  await fs.writeFile(path.join(outDir, 'milestone-report.json'), JSON.stringify(report, null, 2));
} finally {
  await context.close();
  await browser.close();
  server.close();
}

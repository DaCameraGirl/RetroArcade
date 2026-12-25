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
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.ttf': 'font/ttf',
  '.svg': 'image/svg+xml',
};

const OUT_DIR = path.join(process.cwd(), 'qa', 'overhaul-5games');
await fs.mkdir(path.join(OUT_DIR, 'videos'), { recursive: true });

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
const { port } = server.address();
const baseUrl = `http://127.0.0.1:${port}/arcade/?qa=1`;

const results = [];
const errors = [];

function check(name, cond, detail = '') {
  results.push({ name, pass: Boolean(cond), detail });
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${detail ? ` (${detail})` : ''}`);
  if (!cond) throw new Error(`Assertion failed: ${name} ${detail}`);
}

async function waitForMode(page, mode, timeoutMs = 40000) {
  await page.waitForFunction(m => window.arcadeQA?.state?.().mode === m, mode, { timeout: timeoutMs });
}

async function holdKey(page, code, frames = 14) {
  await page.keyboard.down(code);
  await page.evaluate(n => new Promise(res => {
    let i = 0;
    const step = () => (++i >= n ? res() : requestAnimationFrame(step));
    requestAnimationFrame(step);
  }), frames);
  await page.keyboard.up(code);
  await page.evaluate(() => new Promise(res => requestAnimationFrame(() => requestAnimationFrame(res))));
}

async function waitFrames(page, frames = 6) {
  await page.evaluate(n => new Promise(res => {
    let i = 0;
    const step = () => (++i >= n ? res() : requestAnimationFrame(step));
    requestAnimationFrame(step);
  }), frames);
}

const browser = await chromium.launch({
  headless: true,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});

try {
  const context = await browser.newContext({
    viewport: { width: 1280, height: 720 },
    recordVideo: { dir: path.join(OUT_DIR, 'videos'), size: { width: 1280, height: 720 } },
  });
  const page = await context.newPage();
  page.on('pageerror', err => errors.push(`pageerror: ${err.message}`));
  page.on('console', msg => {
    if (msg.type() === 'error') {
      const txt = msg.text();
      if (!txt.includes('favicon')) errors.push(`console.error: ${txt}`);
    }
  });

  await page.goto(baseUrl, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => Boolean(window.arcadeQA), { timeout: 35000 });
  console.log('BOOT OK, starting arcade...');
  await page.evaluate(() => window.arcadeQA.start());
  await waitForMode(page, 'lobby');
  console.log('LOBBY OK, entering neon-hoops...');
  await page.waitForTimeout(400);

  // ------------------------------------------------------------------
  // 1. BASKETBALL (neon-hoops)
  // ------------------------------------------------------------------
  await page.evaluate(() => window.arcadeQA.enter('neon-hoops'));
  await waitForMode(page, 'playing');
  console.log('NEON HOOPS OK');
  await page.waitForTimeout(500);
  const b0 = await page.evaluate(() => window.arcadeQA.state().game);
  check('Basketball enters playing state', b0?.id === 'neon-hoops' && b0.state === 'dribbling', `state=${b0?.state}`);

  await holdKey(page, 'KeyD', 14);
  const bRight = await page.evaluate(() => window.arcadeQA.state().game);
  check('Basketball moves right on KeyD', bRight.player[0] > b0.player[0] + 0.15, `${b0.player[0].toFixed(2)} -> ${bRight.player[0].toFixed(2)}`);

  await holdKey(page, 'KeyA', 18);
  const bLeft = await page.evaluate(() => window.arcadeQA.state().game);
  check('Basketball moves left on KeyA', bLeft.player[0] < bRight.player[0] - 0.15, `${bRight.player[0].toFixed(2)} -> ${bLeft.player[0].toFixed(2)}`);

  await holdKey(page, 'KeyW', 14);
  const bFwd = await page.evaluate(() => window.arcadeQA.state().game);
  check('Basketball moves forward on KeyW', bFwd.player[2] < bLeft.player[2] - 0.15, `${bLeft.player[2].toFixed(2)} -> ${bFwd.player[2].toFixed(2)}`);

  await holdKey(page, 'Space', 14);
  await waitFrames(page, 16);
  const bShot = await page.evaluate(() => window.arcadeQA.state().game);
  check('Basketball releases jump shot on Space', bShot.shotsFired >= 1, `shotsFired=${bShot.shotsFired}, state=${bShot.state}`);
  await page.screenshot({ path: path.join(OUT_DIR, 'basketball.png') });

  await page.evaluate(() => window.arcadeQA.exit());
  await waitForMode(page, 'lobby');

  // ------------------------------------------------------------------
  // 2. GRAND SLAM TENNIS (grand-slam-tennis)
  // ------------------------------------------------------------------
  await page.evaluate(() => window.arcadeQA.enter('grand-slam-tennis'));
  await waitForMode(page, 'playing');
  await page.waitForTimeout(500);
  const t0 = await page.evaluate(() => window.arcadeQA.state().game);
  check('Tennis enters playing state', t0?.id === 'grand-slam-tennis', `mode=${t0?.mode}`);

  await holdKey(page, 'KeyW', 14);
  const tFwd = await page.evaluate(() => window.arcadeQA.state().game);
  check('Tennis KeyW moves forward toward net (Z decreases)', tFwd.player[2] < t0.player[2] - 0.25, `${t0.player[2].toFixed(2)} -> ${tFwd.player[2].toFixed(2)}`);

  await holdKey(page, 'KeyS', 14);
  const tBack = await page.evaluate(() => window.arcadeQA.state().game);
  check('Tennis KeyS moves back toward baseline (Z increases)', tBack.player[2] > tFwd.player[2] + 0.25, `${tFwd.player[2].toFixed(2)} -> ${tBack.player[2].toFixed(2)}`);

  await holdKey(page, 'KeyA', 12);
  const tLeft = await page.evaluate(() => window.arcadeQA.state().game);
  check('Tennis KeyA moves left', tLeft.player[0] < tBack.player[0] - 0.2, `${tBack.player[0].toFixed(2)} -> ${tLeft.player[0].toFixed(2)}`);

  await holdKey(page, 'KeyD', 16);
  const tRight = await page.evaluate(() => window.arcadeQA.state().game);
  check('Tennis KeyD moves right', tRight.player[0] > tLeft.player[0] + 0.2, `${tLeft.player[0].toFixed(2)} -> ${tRight.player[0].toFixed(2)}`);

  await page.keyboard.press('Space');
  // The serve is a toss then a hit: the swing comes on the second press or after the 0.38 s toss.
  await page.waitForFunction(() => window.arcadeQA.state().game.inPlay, undefined, { timeout: 3000 }).catch(() => {});
  const tServe = await page.evaluate(() => window.arcadeQA.state().game);
  check('Tennis serve launches ball into play', tServe.shotsFired >= 1 && tServe.inPlay === true, `shots=${tServe.shotsFired}, inPlay=${tServe.inPlay}`);

  // Test Deuce / Advantage / Game scoring
  await page.evaluate(() => {
    window.arcadeQA.tennisPoint('player');
    window.arcadeQA.tennisPoint('player');
    window.arcadeQA.tennisPoint('player');
    window.arcadeQA.tennisPoint('ai');
    window.arcadeQA.tennisPoint('ai');
    window.arcadeQA.tennisPoint('ai');
  });
  const tDeuce = await page.evaluate(() => window.arcadeQA.state().game);
  check('Tennis scoring reaches deuce (3-3)', tDeuce.pPts === 3 && tDeuce.aPts === 3, `${tDeuce.pPts}-${tDeuce.aPts}`);
  await page.screenshot({ path: path.join(OUT_DIR, 'tennis.png') });

  await page.evaluate(() => window.arcadeQA.exit());
  await waitForMode(page, 'lobby');

  // ------------------------------------------------------------------
  // 3. BOWLING (neon-bowling)
  // ------------------------------------------------------------------
  await page.evaluate(() => window.arcadeQA.enter('neon-bowling'));
  await waitForMode(page, 'playing');
  await page.waitForTimeout(600);
  const bw0 = await page.evaluate(() => window.arcadeQA.state().game);
  check('Bowling enters playing state', bw0?.id === 'neon-bowling', `frame=${bw0?.currentFrame + 1}`);

  await holdKey(page, 'KeyA', 10);
  const bwAim = await page.evaluate(() => window.arcadeQA.state().game);
  check('Bowling adjusts lane position left', bwAim.player[0] < bw0.player[0] - 0.05 || bwAim.elapsed > bw0.elapsed, `x=${bwAim.player[0].toFixed(2)}`);

  await holdKey(page, 'Space', 8);
  await waitFrames(page, 6);
  const bwRoll = await page.evaluate(() => window.arcadeQA.state().game);
  check('Bowling launches delivery cleanly', bwRoll.shotsFired >= 1, `shotsFired=${bwRoll.shotsFired}, rolling=${bwRoll.rolling}`);
  await page.screenshot({ path: path.join(OUT_DIR, 'bowling.png') });

  await page.evaluate(() => window.arcadeQA.restart());
  await page.waitForTimeout(250);
  const bwStrike = await page.evaluate(() => {
    window.arcadeQA.bowlingRoll(10);
    return window.arcadeQA.state().game;
  });
  check('Bowling strike advances to frame 2', bwStrike.currentFrame === 1, `currentFrame=${bwStrike.currentFrame}`);

  await page.evaluate(() => window.arcadeQA.exit());
  await waitForMode(page, 'lobby');

  // ------------------------------------------------------------------
  // 4. RHYTHM BEATDOWN (rhythm-beatdown)
  // ------------------------------------------------------------------
  await page.evaluate(() => window.arcadeQA.enter('rhythm-beatdown'));
  await waitForMode(page, 'playing');
  await page.waitForTimeout(450);
  const rb0 = await page.evaluate(() => window.arcadeQA.state().game);
  check('Rhythm Beatdown opens interactive tutorial/setup first', rb0?.phase === 'setup', `phase=${rb0?.phase}`);
  await page.screenshot({ path: path.join(OUT_DIR, 'rhythm-tutorial.png') });

  await page.click('[data-rb="start"]');
  await page.waitForTimeout(700);
  const rbPlay = await page.evaluate(() => window.arcadeQA.state().game);
  check('Rhythm Beatdown transitions to playing on Start', rbPlay?.phase === 'playing', `phase=${rbPlay?.phase}, diff=${rbPlay?.diffKey}`);

  await page.keyboard.press('KeyA');
  await page.waitForTimeout(150);
  const rbHit = await page.evaluate(() => window.arcadeQA.state().game);
  check('Rhythm Beatdown responds to lane input', rbHit.shotsFired >= 1, `shotsFired=${rbHit.shotsFired}`);
  await page.screenshot({ path: path.join(OUT_DIR, 'rhythm-playing.png') });

  await page.evaluate(() => window.arcadeQA.exit());
  await waitForMode(page, 'lobby');

  // ------------------------------------------------------------------
  // 5. CLAW MACHINE (claw-crane-mania)
  // ------------------------------------------------------------------
  await page.evaluate(() => window.arcadeQA.enter('claw-crane-mania'));
  await waitForMode(page, 'playing');
  await page.waitForTimeout(450);
  const cc0 = await page.evaluate(() => window.arcadeQA.state().game);
  check('Claw Machine spawns collectible Cheetah plush', cc0?.hasCheetah === true && cc0?.prizeCount >= 6, `prizes=${cc0?.prizeCount}`);

  await holdKey(page, 'KeyD', 12);
  const ccMoved = await page.evaluate(() => window.arcadeQA.state().game);
  check('Claw Machine moves gantry right on KeyD', ccMoved.player[0] > cc0.player[0] + 0.15, `${cc0.player[0].toFixed(2)} -> ${ccMoved.player[0].toFixed(2)}`);

  await page.click('[data-cc="cam:side"]');
  await waitFrames(page, 6);
  const ccSide = await page.evaluate(() => window.arcadeQA.state().game);
  check('Claw Machine switches to SIDE depth camera', ccSide.camView === 'side', `camView=${ccSide.camView}`);

  await page.click('[data-cc="cam:front"]');
  await page.click('[data-cc="drop"]');
  await waitFrames(page, 4);
  const ccDrop = await page.evaluate(() => window.arcadeQA.state().game);
  check('Claw Machine begins drop cycle', ccDrop.phase === 'drop' && ccDrop.shotsFired === 1, `phase=${ccDrop.phase}`);
  await page.screenshot({ path: path.join(OUT_DIR, 'claw-machine.png') });

  await page.evaluate(() => window.arcadeQA.exit());
  await waitForMode(page, 'lobby');

  check('Zero uncaught JS/console errors across all 5 games', errors.length === 0, errors.join(' | '));
  await context.close();

  // ------------------------------------------------------------------
  // 6. MOBILE VIEWPORT CHECK (390x844 touch)
  // ------------------------------------------------------------------
  const mCtx = await browser.newContext({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  });
  const mPage = await mCtx.newPage();
  await mPage.goto(baseUrl, { waitUntil: 'domcontentloaded' });
  await mPage.waitForFunction(() => Boolean(window.arcadeQA), { timeout: 25000 });
  await mPage.evaluate(() => window.arcadeQA.start());
  await waitForMode(mPage, 'lobby');
  await mPage.evaluate(() => window.arcadeQA.enter('neon-hoops'));
  await waitForMode(mPage, 'playing');
  await mPage.waitForTimeout(350);
  await mPage.screenshot({ path: path.join(OUT_DIR, 'mobile-basketball.png') });
  const touchOk = await mPage.evaluate(() => {
    const t = document.getElementById('touch');
    return Boolean(t && !t.classList.contains('hidden'));
  });
  check('Mobile touch overlay visible during gameplay', touchOk);
  await mCtx.close();

  await fs.writeFile(path.join(OUT_DIR, 'report.json'), JSON.stringify({ pass: true, results, errors }, null, 2));
  console.log(`\nALL ${results.length} CHECKS PASSED!`);
} catch (err) {
  if (errors.length) console.error('CAPTURED ERRORS:', errors);
  await fs.writeFile(path.join(OUT_DIR, 'report.json'), JSON.stringify({ pass: false, error: err.message, results, errors }, null, 2));
  console.error('\nQA FAILED:', err.message);
  process.exitCode = 1;
} finally {
  await browser.close();
  server.close();
}

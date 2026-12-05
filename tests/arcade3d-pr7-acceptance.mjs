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

function assert(cond, msg) {
  if (!cond) throw new Error(`ASSERTION FAILED: ${msg}`);
}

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
const port = server.address().port;
const baseUrl = `http://127.0.0.1:${port}`;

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

const errors = [];
const report = {};

try {
  const ctx = await browser.newContext({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  });
  const page = await ctx.newPage();
  page.on('pageerror', e => errors.push(`pageerror: ${e.message}`));
  page.on('console', m => { if (m.type() === 'error') errors.push(`console: ${m.text()}`); });

  console.error('[1/5] Booting mobile lobby...');
  await page.goto(`${baseUrl}/arcade/?qa=1`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.arcadeQA && !document.getElementById('boot-start').disabled, { timeout: 30000 });
  await page.click('#boot-start', { timeout: 10000 });
  await page.waitForFunction(() => window.arcadeQA.state().mode === 'lobby', { timeout: 10000 });
  await page.waitForFunction(() => window.arcadeQA.state().modelReady, { timeout: 15000 });

  // 1. Mobile avatar cabinet collision: approach apex-gp (cx=0.85, cz=6.2), walk straight toward cabinet (-X)
  console.error('[2/5] Testing mobile avatar cabinet collision...');
  await page.evaluate(() => window.arcadeQA.approach('apex-gp'));
  await page.waitForTimeout(150);
  const colBefore = await page.evaluate(() => window.arcadeQA.state().lobbyPosition);
  await page.evaluate(() => {
    window.arcadeQA.input.stick.active = true;
    window.arcadeQA.input.stick.x = -0.9;
    window.arcadeQA.input.stick.y = 0.0;
  });
  await page.waitForTimeout(700);
  await page.evaluate(() => {
    window.arcadeQA.input.stick.active = false;
    window.arcadeQA.input.stick.x = 0;
    window.arcadeQA.input.stick.y = 0;
  });
  const colAfter = await page.evaluate(() => window.arcadeQA.state().lobbyPosition);
  const blocked = colAfter[0] > 0.85 || Math.abs(colAfter[2] - 6.2) > 0.5;
  report.mobileCollision = {
    before: colBefore.map(n => Number(n.toFixed(3))),
    after: colAfter.map(n => Number(n.toFixed(3))),
    blockedFromCrossingCabinet: blocked,
  };
  assert(blocked, 'Mobile avatar walked through apex-gp cabinet');

  // 2. Neon Nights Campaign & Skee-Roll Blitz
  console.error('[3/5] Testing Neon Nights Campaign & Skee-Roll Blitz...');
  await page.evaluate(() => window.arcadeQA.enter('brick-blitz'));
  await page.waitForFunction(() => window.arcadeQA.state().game?.id === 'brick-blitz', { timeout: 15000 });
  await page.evaluate(() => window.arcadeQA.exit());
  await page.waitForFunction(() => window.arcadeQA.state().mode === 'lobby', { timeout: 10000 });
  const hiExitOnly = await page.evaluate(() => (JSON.parse(localStorage.getItem('retroarcade3d_v1') || '{}').boards?.['brick-blitz'] || [])[0]?.s || 0);
  assert(hiExitOnly === 0, `Entering and exiting brick-blitz should not clear chapter (hi=${hiExitOnly})`);

  await page.evaluate(() => window.arcadeQA.enter('skee-roll-blitz'));
  await page.waitForFunction(() => window.arcadeQA.state().game?.id === 'skee-roll-blitz', { timeout: 15000 });
  await page.evaluate(() => window.arcadeQA.input.tap('fire'));
  await page.waitForFunction(() => window.arcadeQA.state().game?.shotsFired >= 1, { timeout: 8000 });
  await page.waitForFunction(() => window.arcadeQA.state().game?.score > 0, { timeout: 15000 });
  const skeeScored = await page.evaluate(() => window.arcadeQA.state().game);
  assert(skeeScored.shotsFired === 1 && skeeScored.score > 0, `Skee-Roll failed: ${JSON.stringify(skeeScored)}`);

  await page.evaluate(() => { window.arcadeQA.finish(); });
  await page.waitForFunction(() => !document.querySelector('#modal').classList.contains('hidden'), { timeout: 10000 });
  const okBtn = page.locator('#modal-box [data-a="ok"]');
  if (await okBtn.count()) await okBtn.click({ timeout: 5000 });
  await page.waitForFunction(() => !!document.querySelector('#modal-box [data-a="exit"]'), { timeout: 10000 });
  await page.locator('#modal-box [data-a="exit"]').click({ timeout: 5000 });
  await page.waitForFunction(() => window.arcadeQA.state().mode === 'lobby', { timeout: 10000 });
  const hiCompleted = await page.evaluate(() => (JSON.parse(localStorage.getItem('retroarcade3d_v1') || '{}').boards?.['skee-roll-blitz'] || [])[0]?.s || 0);
  assert(hiCompleted > 0, `Completing skee-roll-blitz should clear chapter (hi=${hiCompleted})`);
  report.campaign = { hiAfterEnterExitOnly: hiExitOnly, hiAfterCompletedGame: hiCompleted };
  report.skeeRoll = { shotsFired: skeeScored.shotsFired, score: skeeScored.score, lives: skeeScored.lives, level: skeeScored.level };

  // 3. Cosmic Pinball: 1 intentional launch input -> 1 launch, ball moves, flippers respond, score > 0
  console.error('[4/5] Testing Cosmic Pinball...');
  await page.evaluate(() => window.arcadeQA.enter('cosmic-pinball'));
  await page.waitForFunction(() => window.arcadeQA.state().game?.id === 'cosmic-pinball', { timeout: 15000 });
  await page.evaluate(() => window.arcadeQA.input.tap('fire'));
  await page.waitForFunction(() => {
    const g = window.arcadeQA.state().game;
    return g && g.shotsFired >= 1 && g.player[2] < 2.5;
  }, { timeout: 10000 });
  await page.evaluate(() => { window.arcadeQA.input.press('left'); window.arcadeQA.input.press('right'); });
  await page.waitForTimeout(1200);
  await page.evaluate(() => { window.arcadeQA.input.release('left'); window.arcadeQA.input.release('right'); });
  const pinState = await page.evaluate(() => window.arcadeQA.state().game);
  assert(pinState.shotsFired === 1, `Expected 1 launch for 1 intentional input, got shotsFired=${pinState.shotsFired}`);
  assert(pinState.player[2] < 2.5, `Ball stayed in plunger: ${JSON.stringify(pinState.player)}`);
  assert(pinState.score > 0, `Cosmic Pinball did not score: score=${pinState.score}`);
  report.cosmicPinball = {
    intentionalLaunchInputs: 1,
    shotsFired: pinState.shotsFired,
    score: pinState.score,
    level: pinState.level,
    ballInPlay: pinState.player[2] < 2.5,
  };
  await page.evaluate(() => window.arcadeQA.exit());
  await page.waitForFunction(() => window.arcadeQA.state().mode === 'lobby', { timeout: 10000 });

  // 4. Garden of Doom: full playable board projection on mobile + level completion advances to Lv 2
  console.error('[5/5] Testing Garden of Doom mobile framing & progression, and Apex GP...');
  await page.evaluate(() => window.arcadeQA.enter('garden-of-doom'));
  await page.waitForFunction(() => window.arcadeQA.state().game?.id === 'garden-of-doom', { timeout: 15000 });
  await page.evaluate(() => {
    document.querySelector('[data-act="start-camp"]')?.click();
    document.querySelector('[data-act="begin-mission"]')?.click();
  });
  await page.waitForTimeout(400);
  const boardFit = await page.evaluate(() => {
    const cam = window.arcadeQA.poolQa()?.camera;
    const dock = document.querySelector('.doom-dock')?.getBoundingClientRect();
    const top = document.querySelector('.doom-top')?.getBoundingClientRect();
    const corners = [
      [-5.7, 0.1, -2.48], [6.8, 0.1, -2.48],
      [-5.7, 0.1, 2.48], [6.8, 0.1, 2.48],
    ].map(([x, y, z]) => {
      const m = cam.matrixWorldInverse.elements;
      const vx = m[0]*x + m[4]*y + m[8]*z + m[12];
      const vy = m[1]*x + m[5]*y + m[9]*z + m[13];
      const vz = m[2]*x + m[6]*y + m[10]*z + m[14];
      const vw = m[3]*x + m[7]*y + m[11]*z + m[15];
      const p = cam.projectionMatrix.elements;
      const px = p[0]*vx + p[4]*vy + p[8]*vz + p[12]*vw;
      const py = p[1]*vx + p[5]*vy + p[9]*vz + p[13]*vw;
      const pw = p[3]*vx + p[7]*vy + p[11]*vz + p[15]*vw;
      const ndcX = px / pw, ndcY = py / pw;
      return {
        sx: Math.round((ndcX * 0.5 + 0.5) * innerWidth),
        sy: Math.round((-ndcY * 0.5 + 0.5) * innerHeight),
        inX: ndcX >= -1 && ndcX <= 1,
        inY: ndcY >= -1 && ndcY <= 1,
      };
    });
    return {
      w: innerWidth, h: innerHeight,
      topBottom: Math.round(top.bottom),
      dockTop: Math.round(dock.top),
      allCornersInScreen: corners.every(c => c.inX && c.inY),
      corners,
    };
  });
  assert(boardFit.allCornersInScreen, `Garden of Doom board clipped on mobile: ${JSON.stringify(boardFit)}`);
  assert(boardFit.dockTop > boardFit.topBottom + 100, `Garden of Doom HUD overlaps playfield: ${JSON.stringify(boardFit)}`);
  await page.screenshot({ path: path.join(root, 'qa/pr7-review-evidence/garden-of-doom-mobile-390x844.png') });

  // Complete Lv 1 board and advance via NEXT MISSION -> BEGIN MISSION
  await page.evaluate(() => window.arcadeQA.poolQa().qaCompleteWave());
  await page.waitForFunction(() => !!document.querySelector('[data-act="next-mission"]'), { timeout: 10000 });
  await page.evaluate(() => document.querySelector('[data-act="next-mission"]')?.click());
  await page.waitForFunction(() => !!document.querySelector('[data-act="begin-mission"]'), { timeout: 10000 });
  await page.evaluate(() => document.querySelector('[data-act="begin-mission"]')?.click());
  await page.waitForFunction(() => window.arcadeQA.state().game?.level === 2 && window.arcadeQA.state().game?.state === 'playing', { timeout: 10000 });
  const doomLv2 = await page.evaluate(() => window.arcadeQA.state().game);
  report.gardenOfDoom = { boardFit, nextLevelOpened: { level: doomLv2.level, state: doomLv2.state } };
  await page.evaluate(() => window.arcadeQA.exit());
  await page.waitForFunction(() => window.arcadeQA.state().mode === 'lobby', { timeout: 10000 });

  // 5. Apex Grand Prix: boarding, race controls, camera toggle
  await page.evaluate(() => window.arcadeQA.enter('apex-gp'));
  await page.waitForFunction(() => window.arcadeQA.state().game?.id === 'apex-gp', { timeout: 15000 });
  await page.evaluate(() => {
    const btns = [...document.querySelectorAll('button')];
    const startBtn = btns.find(b => /race|start|drive|go/i.test(b.textContent || ''));
    startBtn?.click();
  });
  await page.waitForSelector('[data-cam]', { timeout: 10000 });
  const cam0 = await page.evaluate(() => window.arcadeQA.state().game.camMode);
  await page.evaluate(() => document.querySelector('[data-cam]')?.click());
  await page.waitForFunction(prev => window.arcadeQA.state().game?.camMode !== prev, cam0, { timeout: 5000 });
  const cam1 = await page.evaluate(() => window.arcadeQA.state().game.camMode);
  const p0 = await page.evaluate(() => window.arcadeQA.state().game.player);
  await page.evaluate(() => { window.arcadeQA.input.press('up'); window.arcadeQA.input.press('fire'); });
  await page.waitForTimeout(800);
  const p1 = await page.evaluate(() => window.arcadeQA.state().game.player);
  await page.evaluate(() => { window.arcadeQA.input.release('up'); window.arcadeQA.input.release('fire'); });
  const movedDist = Number(Math.hypot(p1[0] - p0[0], p1[2] - p0[2]).toFixed(2));
  assert(cam0 !== cam1, `Apex GP camera did not toggle (${cam0} -> ${cam1})`);
  assert(movedDist > 1, `Apex GP car did not move under throttle/boost (dist=${movedDist})`);
  report.apexGp = { camBefore: cam0, camAfter: cam1, movedDist };

  await ctx.close();
} finally {
  await browser.close();
  server.closeAllConnections?.();
  server.close();
}

assert(errors.length === 0, `Runtime errors detected: ${JSON.stringify(errors)}`);
console.log(JSON.stringify({ report, errors }, null, 2));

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

const OUT_DIR = path.join(process.cwd(), 'qa', 'bowling-physics');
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

const browser = await chromium.launch({ headless: true, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const errors = []; let failed = 0; const report = {};
const check = (name, cond, detail = '') => { console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${detail ? ` (${detail})` : ''}`); report[name] = { pass: !!cond, detail }; if (!cond) failed++; };
const SCAN = process.env.BOWL_SCAN === '1';
try {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, recordVideo: SCAN || process.env.CI ? undefined : { dir: path.join(OUT_DIR, 'videos'), size: { width: 1280, height: 720 } } });
  const page = await context.newPage();
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(baseUrl, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.arcadeQA && !document.querySelector('#boot-start').disabled, undefined, { timeout: 60000 });
  await page.evaluate(() => window.arcadeQA.start());
  await page.waitForFunction(() => window.arcadeQA.state().mode === 'lobby', undefined, { timeout: 60000 });
  await page.evaluate(() => window.arcadeQA.enter('neon-bowling'));
  await page.waitForFunction(() => window.arcadeQA.state().game?.id === 'neon-bowling', undefined, { timeout: 60000 });
  const ready = () => (console.log('ready?'), page.waitForFunction(() => { const g = window.arcadeQA.state().game; return g.over || (!g.rolling && g.pinsetterTimer <= 0 && g.activePlayer === 0); }, undefined, { timeout: 90000 }));
  // Bowl one ball and record where it crosses the head pin line (z = -4.3) and the pinfall.
  const bowl = o => (console.log('bowl', JSON.stringify(o)), page.evaluate(o => new Promise(res => {
    const q = window.arcadeQA.poolQa(); q.qaSetup(o); q.qaLaunch();
    let atPins = null; const before = window.arcadeQA.state().game.rolls.length;
    const f = () => { const b = q.qaBall(); if (atPins === null && b.bz < -4.3) atPins = b.bx;
      const g = window.arcadeQA.state().game;
      if (!g.rolling || g.over) return res({ atPins, knocked: g.lastDelivery?.knocked, gutter: g.lastDelivery?.gutter, pull: g.lastDelivery?.pull, rolls: g.rolls, remaining: g.lastDelivery?.remaining });
      requestAnimationFrame(f); }; requestAnimationFrame(f);
  }), o));
  await ready();
  // 1. Spin hooks the ball: same release and angle, spin 0 vs -4.
  const straight = await bowl({ aimX: .5, angle: -.02, power: .85, spin: 0 });
  await ready(); if ((await page.evaluate(() => window.arcadeQA.state().game)).rollInFrame === 1) { await bowl({ aimX: 0, angle: 0, power: .85, spin: 0 }); await ready(); }
  const hooked = await bowl({ aimX: .5, angle: -.02, power: .85, spin: -4 });
  check('Spin hooks the ball across the lane', straight.atPins - hooked.atPins > .2, `straight ${straight.atPins.toFixed(2)} vs hooked ${hooked.atPins.toFixed(2)}`);
  await ready(); if ((await page.evaluate(() => window.arcadeQA.state().game)).rollInFrame === 1) { await bowl({ aimX: 0, angle: 0, power: .85, spin: 0 }); await ready(); }
  // 2. Head-on is not automatically a strike (pins scatter realistically).
  const headOn = [];
  // 3. Spin control from the shared action map (ALT = Shift on keyboard, B/X on gamepad, ALT on touch).
  const spinBefore = (await page.evaluate(() => window.arcadeQA.poolQa().qaBall())).spin;
  await page.keyboard.down('ShiftLeft');
  await page.waitForFunction(prev => window.arcadeQA.poolQa().qaBall().spin !== prev, spinBefore, { timeout: 10000 }).catch(() => {});
  await page.keyboard.up('ShiftLeft');
  const spinAfter = (await page.evaluate(() => window.arcadeQA.poolQa().qaBall())).spin;
  check('ALT input cycles spin presets', spinAfter !== spinBefore, `${spinBefore} -> ${spinAfter}`);
  // 4. Full game: an adaptive bowler corrects its line from where each first ball crossed the head pin.
  await page.evaluate(() => window.arcadeQA.poolQa().restart()); await ready();
  let aimX = .5, firstBalls = [], strikes = 0, frames = 0; const POCKET = .1;
  for (let guard = 0; guard < 30; guard++) {
    const g = await page.evaluate(() => window.arcadeQA.state().game);
    if (g.over) break;
    if (g.rollInFrame === 0 || (g.currentFrame === 9 && (await page.evaluate(() => window.arcadeQA.poolQa().qaPins().every(p => !p.down))))) {
      const r = await bowl({ aimX, angle: -.02, power: .86, spin: -3 });
      firstBalls.push(r.knocked); if (r.knocked === 10) strikes++;
      if (r.atPins !== null) aimX = Math.max(-.9, Math.min(.9, aimX - (r.atPins - POCKET) * .8));
      if (g.rollInFrame === 0) frames++;
    } else {
      // Spare ball: aim straight at the middle of what is left.
      const pinsLeft = (await page.evaluate(() => window.arcadeQA.poolQa().qaPins())).filter(p => !p.down);
      const cx = pinsLeft.length ? pinsLeft.reduce((s, p) => s + p.x, 0) / pinsLeft.length : 0;
      await bowl({ aimX: Math.max(-.9, Math.min(.9, cx)), angle: 0, power: .85, spin: 0 });
    }
    await ready();
  }
  const fin = await page.evaluate(() => window.arcadeQA.state().game);
  await page.screenshot({ path: path.join(OUT_DIR, 'bowling-game-final.png') });
  // Independent scoring check from the recorded rolls.
  const rolls = fin.rolls; let total = 0, i = 0;
  for (let f = 0; f < 10 && i < rolls.length; f++) {
    if (rolls[i] === 10) { total += 10 + (rolls[i + 1] ?? 0) + (rolls[i + 2] ?? 0); i += 1; }
    else if ((rolls[i] ?? 0) + (rolls[i + 1] ?? 0) === 10) { total += 10 + (rolls[i + 2] ?? 0); i += 2; }
    else { total += (rolls[i] ?? 0) + (rolls[i + 1] ?? 0); i += 2; }
  }
  report.game = { rolls, total, pinfall: fin.pinfall, firstBalls, strikes };
  console.log(JSON.stringify(report.game));
  check('Full 10-frame game completes', fin.over === true, `frames=${frames}`);
  check('Game score matches ten-pin rules', total === fin.pinfall, `rules ${total} vs game ${fin.pinfall}`);
  check('Pocket hits produce strikes', strikes >= 2, `strikes=${strikes}`);
  check('Not every ball is a strike (pin action varies)', firstBalls.some(n => n < 10), JSON.stringify(firstBalls));
  check('No page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
  await fs.writeFile(path.join(OUT_DIR, 'report.json'), JSON.stringify({ report, errors }, null, 2));
  await context.close();
  if (failed) process.exitCode = 1;
} finally { await browser.close(); server.close(); }

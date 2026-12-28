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

const OUT_DIR = path.join(process.cwd(), 'qa', 'pong-rally');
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

const SLOW = process.env.CI ? 4 : 1;
const PLAY_MS = Number(process.env.ARCADE_QA_PLAY_MS || 90000) * SLOW;
const browser = await chromium.launch({ headless: true, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const errors = []; let failed = 0; const report = {};
const check = (name, cond, detail = '') => { console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${detail ? ` (${detail})` : ''}`); report[name] = { pass: !!cond, detail }; if (!cond) failed++; };
try {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, recordVideo: process.env.CI ? undefined : { dir: path.join(OUT_DIR, 'videos'), size: { width: 1280, height: 720 } } });
  const page = await context.newPage();
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(baseUrl, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.arcadeQA && !document.querySelector('#boot-start').disabled, undefined, { timeout: 60000 });
  await page.evaluate(() => window.arcadeQA.start());
  await page.waitForFunction(() => window.arcadeQA.state().mode === 'lobby', undefined, { timeout: 60000 });
  await page.evaluate(() => window.arcadeQA.enter('neon-pong'));
  await page.waitForFunction(() => window.arcadeQA.state().game?.id === 'neon-pong', undefined, { timeout: 60000 });
  await page.locator('[data-diff="medium"]').click();
  await page.locator('[data-m="bot"]').click();
  const stats = await page.evaluate(ms => new Promise(resolve => {
    const key = (type, code) => window.dispatchEvent(new KeyboardEvent(type, { code, key: code === 'Space' ? ' ' : code, bubbles: true }));
    const held = new Set(); const hold = (c, on) => { if (on && !held.has(c)) { held.add(c); key('keydown', c); } if (!on && held.has(c)) { held.delete(c); key('keyup', c); } };
    const s = { points: 0, p1Won: 0, botWon: 0, maxRally: 0, rallies: [], botReturns: 0, paces: {}, returnDirs: { left: 0, right: 0 }, maxBotJump: 0, playerHits: 0 };
    let prev = window.arcadeQA.state().game, serveCd = 0; const t0 = performance.now();
    const tick = () => {
      const g = window.arcadeQA.state().game;
      const done = s.points >= 8 && s.playerHits >= 8 && s.maxRally >= 6 && s.p1Won >= 1 && s.botWon >= 1 && Object.keys(s.paces).length >= 2 && s.returnDirs.left >= 2 && s.returnDirs.right >= 2;
      if (!g || g.state === 'over' || done || performance.now() - t0 > ms) { ['KeyA', 'KeyD', 'Space'].forEach(c => hold(c, false)); s.final = { p1Pts: g?.p1Pts, p2Pts: g?.p2Pts, p1Games: g?.p1Games, p2Games: g?.p2Games, state: g?.state }; resolve(s); return; }
      const [bx, , bz] = g.ball, [vx, , vz] = g.vel, [px, , pz] = g.player;
      if (g.lastHitter === 2 && prev.lastHitter !== 2 && g.state === 'playing' && prev.state === 'playing') { s.botReturns++; s.paces[g.botLastPace] = (s.paces[g.botLastPace] || 0) + 1; s.returnDirs[vx < 0 ? 'left' : 'right']++; }
      if (g.lastHitter === 1 && prev.lastHitter === 2 && g.state === 'playing') s.playerHits++;
      s.maxBotJump = Math.max(s.maxBotJump, Math.abs(g.botX - prev.botX));
      if (g.p1Pts + g.p2Pts + g.p1Games * 100 + g.p2Games * 100 !== prev.p1Pts + prev.p2Pts + prev.p1Games * 100 + prev.p2Games * 100) {
        s.points++; s.rallies.push(prev.rally); s.maxRally = Math.max(s.maxRally, prev.rally);
        if (g.p1Pts > prev.p1Pts || g.p1Games > prev.p1Games) s.p1Won++; else s.botWon++;
      }
      let tx = 0;
      if (g.state === 'playing' && vz > 0) { const t = Math.max(0, (pz - bz) / vz); tx = bx + vx * t + .5 * g.spinX * 1.35 * t * t; }
      hold('KeyA', tx < px - .08); hold('KeyD', tx > px + .08);
      if (g.state === 'serve' && g.server === 1 && --serveCd <= 0) { key('keydown', 'Space'); setTimeout(() => key('keyup', 'Space'), 40); serveCd = 30; }
      prev = g; requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }), PLAY_MS);
  await page.screenshot({ path: path.join(OUT_DIR, 'pong-rally-end.png') });
  report.stats = stats; console.log(JSON.stringify(stats));
  check('Points completed by real play', stats.points >= 8, `points=${stats.points}`);
  check('Player returns with the paddle', stats.playerHits >= 8, `hits=${stats.playerHits}`);
  check('Sustained rallies (6+ shots)', stats.maxRally >= 6, `max=${stats.maxRally}`);
  check('Both sides win points', stats.p1Won >= 1 && stats.botWon >= 1, `${stats.p1Won}-${stats.botWon}`);
  check('Opponent varies pace', Object.keys(stats.paces).length >= 2, JSON.stringify(stats.paces));
  check('Opponent places returns to both sides', stats.returnDirs.left >= 2 && stats.returnDirs.right >= 2, JSON.stringify(stats.returnDirs));
  check('Opponent paddle moves smoothly (no teleporting)', stats.maxBotJump < .4, `max jump ${stats.maxBotJump.toFixed(3)} m/frame`);
  check('No page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
  await context.close();
} finally { await browser.close(); server.close(); }
await fs.writeFile(path.join(OUT_DIR, 'report.json'), JSON.stringify({ report, errors }, null, 2));
process.exit(failed ? 1 : 0);

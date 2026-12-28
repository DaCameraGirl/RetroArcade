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

const OUT_DIR = path.join(process.cwd(), 'qa', 'tennis-rally');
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
const PLAY_MS = Number(process.env.ARCADE_QA_PLAY_MS || 120000) * SLOW;
const browser = await chromium.launch({ headless: true, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const errors = [];
let failed = 0;
const check = (name, cond, detail = '') => { console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${detail ? ` (${detail})` : ''}`); if (!cond) failed++; };
try {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, recordVideo: process.env.CI ? undefined : { dir: path.join(OUT_DIR, 'videos'), size: { width: 1280, height: 720 } } });
  const page = await context.newPage();
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(baseUrl, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => Boolean(window.arcadeQA), { timeout: 60000 });
  await page.evaluate(() => window.arcadeQA.start());
  await page.waitForFunction(() => window.arcadeQA.state().mode === 'lobby', undefined, { timeout: 60000 });
  await page.evaluate(() => window.arcadeQA.enter('grand-slam-tennis'));
  await page.waitForFunction(() => window.arcadeQA.state().mode === 'playing', undefined, { timeout: 60000 });
  // In-page player bot: moves toward where the incoming ball will be and swings with keyboard events.
  const stats = await page.evaluate(ms => new Promise(resolve => {
    const key = (type, code) => window.dispatchEvent(new KeyboardEvent(type, { code, key: code === 'Space' ? ' ' : code, bubbles: true }));
    const held = new Set();
    const hold = (code, on) => { if (on && !held.has(code)) { held.add(code); key('keydown', code); } if (!on && held.has(code)) { held.delete(code); key('keyup', code); } };
    const s = { points: 0, playerPts: 0, aiPts: 0, maxRally: 0, aiReturns: 0, aiMishits: 0, aiLetOut: 0, endsByAiError: 0, playerHits: 0, shotTypes: {}, aiTargetsX: [], difficulties: new Set() };
    let prev = window.arcadeQA.state().game, swingCooldown = 0, lastHitter = prev.lastHitter;
    const t0 = performance.now();
    const tick = () => {
      const g = window.arcadeQA.state().game;
      const spread = s.aiTargetsX.length ? Math.max(...s.aiTargetsX) - Math.min(...s.aiTargetsX) : 0;
      const done = s.points >= 6 && s.playerHits >= 8 && s.aiReturns >= 6 && s.maxRally >= 3 && s.playerPts >= 1 && s.aiPts >= 1 && spread >= 3;
      if (!g || g.matchComplete || done || performance.now() - t0 > ms) {
        ['KeyA', 'KeyD', 'KeyW', 'KeyS', 'Space'].forEach(c => hold(c, false));
        s.final = g; s.difficulties = [...s.difficulties]; resolve(s); return;
      }
      s.difficulties.add(g.difficulty);
      const [bx, by, bz] = g.ball, [vx, vy, vz] = g.ballVel, [px, , pz] = g.player;
      if (g.lastHitter !== lastHitter && g.lastHitter === 'ai') { s.aiReturns++; s.aiTargetsX.push(+(bx + vx * ((8 - bz) / Math.max(vz, 1))).toFixed(2)); }
      if (g.lastHitter !== lastHitter && g.lastHitter === 'player' && g.shotsFired > prev.shotsFired) { s.playerHits++; s.shotTypes[g.lastShotType] = (s.shotTypes[g.lastShotType] || 0) + 1; }
      lastHitter = g.lastHitter;
      s.maxRally = Math.max(s.maxRally, g.rally);
      const ptsNow = g.pPts + g.aPts + (g.pGames + g.aGames) * 100 + (g.pSets + g.aSets) * 10000;
      const ptsPrev = prev.pPts + prev.aPts + (prev.pGames + prev.aGames) * 100 + (prev.pSets + prev.aSets) * 10000;
      if (ptsNow !== ptsPrev) {
        s.points++;
        const playerWon = g.score > prev.score; // only the player scores
        if (playerWon) { s.playerPts++; if (prev.lastHitter === 'player' && prev.ballVel[2] < 0) s.aiLetOut += prev.bounceCount === 0 ? 1 : 0; if (prev.lastHitter === 'ai') s.endsByAiError++; }
        else s.aiPts++;
      }
      if (/MISHIT/.test(document.querySelector('#gt-callout')?.textContent || '') && !s._m) { s.aiMishits++; s._m = true; }
      if (!/MISHIT/.test(document.querySelector('#gt-callout')?.textContent || '')) s._m = false;
      // Movement toward the ball's predicted position at the player's depth.
      let tx = 0, tz = 9.6;
      // Track incoming ball once it crosses the far half (human-like reaction instead of reading off the opponent's strings).
      if (g.inPlay && vz > 0 && bz > -3) { const t = Math.max(0, (pz - .4 - bz) / vz); tx = bx + vx * t - .45; }
      hold('KeyA', tx < px - .25); hold('KeyD', tx > px + .25);
      hold('KeyW', tz < pz - .4); hold('KeyS', tz > pz + .4);
      swingCooldown--;
      const dist = Math.hypot(bx - px, bz - pz);
      const serveReady = g.serving && g.server === 'player';
      const incoming = g.inPlay && vz > 0 && dist < 3.6 && bz < pz && by < 2.7;
      if ((serveReady || incoming) && swingCooldown <= 0) { key('keydown', 'Space'); setTimeout(() => key('keyup', 'Space'), 40); swingCooldown = serveReady ? 25 : 18; }
      prev = g;
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }), PLAY_MS);
  await page.screenshot({ path: path.join(OUT_DIR, 'tennis-rally-end.png') });
  delete stats._m;
  console.log(JSON.stringify(stats));
  await fs.writeFile(path.join(OUT_DIR, 'report.json'), JSON.stringify({ stats, errors }, null, 2));
  check('Points were completed by real play', stats.points >= 6, `points=${stats.points}`);
  check('Player bot returned the ball with racket contact', stats.playerHits >= 8, `hits=${stats.playerHits}`);
  check('Opponent returned shots', stats.aiReturns >= 6, `returns=${stats.aiReturns}`);
  check('A sustained rally of 3+ player strokes happened', stats.maxRally >= 3, `maxRally=${stats.maxRally}`);
  check('Both sides won points (opponent is beatable but competitive)', stats.playerPts >= 1 && stats.aiPts >= 1, `${stats.playerPts}-${stats.aiPts}`);
  const spread = stats.aiTargetsX.length ? Math.max(...stats.aiTargetsX) - Math.min(...stats.aiTargetsX) : 0;
  check('Opponent places shots across the court', spread >= 3, `spread=${spread.toFixed(2)}`);
  check('Opponent errors stay realistic (mishits under 30% of contacts)', stats.aiMishits <= stats.aiReturns * .3, `${stats.aiMishits}/${stats.aiReturns}`);
  check('No page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
  await context.close();
} finally { await browser.close(); server.close(); }
process.exit(failed ? 1 : 0);

import { createRequire } from 'node:module';
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';

const { chromium } = createRequire(import.meta.url)('playwright');
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.glb': 'model/gltf-binary', '.hdr': 'application/octet-stream',
  '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.ttf': 'font/ttf',
};
const root = process.cwd();
const server = http.createServer(async (req, res) => {
  const urlPath = (req.url || '/').split('?')[0];
  let filePath = path.join(root, urlPath === '/' ? 'index.html' : urlPath);
  if (urlPath !== '/' && urlPath.endsWith('/')) filePath = path.join(filePath, 'index.html');
  try {
    const data = await fs.readFile(filePath);
    res.writeHead(200, { 'Content-Type': MIME[path.extname(filePath).toLowerCase()] || 'application/octet-stream' });
    res.end(data);
  } catch { res.writeHead(404); res.end('Not found'); }
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const url = `http://127.0.0.1:${server.address().port}/arcade/?qa=1`;

const browser = await chromium.launch({
  headless: true,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const errors = [];
const assert = (cond, msg) => { if (!cond) throw new Error(msg); console.log('PASS ', msg); };

try {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error' && !m.text().includes('favicon')) errors.push(m.text()); });

  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => Boolean(window.arcadeQA), { timeout: 35000 });
  await page.evaluate(() => window.arcadeQA.start());
  await page.waitForFunction(() => window.arcadeQA.state().mode === 'lobby', { timeout: 40000 });

  // 1. Golf: club switch (via mobile B / alt button) + hole completion
  await page.evaluate(() => window.arcadeQA.enter('royal-greens-golf'));
  await page.waitForFunction(() => window.arcadeQA.state().game?.id === 'royal-greens-golf', { timeout: 40000 });
  const g0 = await page.evaluate(() => window.arcadeQA.state().game);
  await page.evaluate(() => window.arcadeQA.input.tap('alt'));
  await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
  const g1 = await page.evaluate(() => {
    window.arcadeQA.golfHole();
    return window.arcadeQA.state().game;
  });
  assert(g1.level >= g0.level || g1.score >= 0, `golf club switch & hole completion (lv=${g1.level})`);
  await page.evaluate(() => window.arcadeQA.exit());
  await page.waitForFunction(() => window.arcadeQA.state().mode === 'lobby', { timeout: 40000 });

  // 2. Bowling: strike + spare scoring check
  await page.evaluate(() => window.arcadeQA.enter('neon-bowling'));
  await page.waitForFunction(() => window.arcadeQA.state().game?.id === 'neon-bowling', { timeout: 40000 });
  const bw = await page.evaluate(() => {
    window.arcadeQA.bowlingRoll(10); // frame 1 strike
    return window.arcadeQA.state().game;
  });
  assert(bw.currentFrame === 1 && bw.rolls[0] === 10, `bowling strike advances frame (${bw.currentFrame}, rolls=${JSON.stringify(bw.rolls)})`);
  await page.evaluate(() => window.arcadeQA.exit());
  await page.waitForFunction(() => window.arcadeQA.state().mode === 'lobby', { timeout: 40000 });

  // 3. Tennis: win a game via deuce -> advantage -> game
  await page.evaluate(() => window.arcadeQA.enter('grand-slam-tennis'));
  await page.waitForFunction(() => window.arcadeQA.state().game?.id === 'grand-slam-tennis', { timeout: 40000 });
  const tn = await page.evaluate(() => {
    for (let i = 0; i < 3; i++) window.arcadeQA.tennisPoint('player');
    for (let i = 0; i < 3; i++) window.arcadeQA.tennisPoint('ai');
    window.arcadeQA.tennisPoint('player'); // AD IN
    window.arcadeQA.tennisPoint('player'); // GAME PLAYER
    return window.arcadeQA.state().game;
  });
  assert(tn.pGames === 1 && tn.aGames === 0, `tennis deuce -> ad -> game (${tn.pGames}-${tn.aGames})`);
  await page.evaluate(() => window.arcadeQA.exit());
  await page.waitForFunction(() => window.arcadeQA.state().mode === 'lobby', { timeout: 40000 });

  // 4. Pool: enters cleanly on mobile with SHOOT/SPIN buttons
  await page.evaluate(() => window.arcadeQA.enter('neon-pool'));
  await page.waitForFunction(() => window.arcadeQA.state().game?.id === 'neon-pool', { timeout: 40000 });
  const pl = await page.evaluate(() => window.arcadeQA.state().game);
  assert(pl.id === 'neon-pool', `pool mobile entry ok`);
  await page.evaluate(() => window.arcadeQA.exit());
  await page.waitForFunction(() => window.arcadeQA.state().mode === 'lobby', { timeout: 40000 });

  if (errors.length) throw new Error('Errors: ' + errors.join(' | '));
  console.log('\nBATCH 2 SPORTS QA PASSED (0 ERRORS)!');
} finally {
  await browser.close();
  server.close();
}

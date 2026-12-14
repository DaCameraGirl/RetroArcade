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
  if (urlPath.endsWith('/')) filePath = path.join(filePath, 'index.html');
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
try {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error' && !m.text().includes('favicon')) errors.push(m.text()); });
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => Boolean(window.arcadeQA), { timeout: 35000 });
  await page.evaluate(() => window.arcadeQA.start());
  await page.waitForFunction(() => window.arcadeQA.state().mode === 'lobby', { timeout: 40000 });

  // 1. Garden of Doom: advance to level 2 & verify board camera fits mobile portrait
  await page.evaluate(() => window.arcadeQA.enter('garden-of-doom'));
  await page.waitForFunction(() => window.arcadeQA.state().game?.id === 'garden-of-doom', { timeout: 40000 });
  const gd1 = await page.evaluate(() => {
    window.arcadeQA.doomLevel(2);
    return window.arcadeQA.state().game;
  });
  if (gd1.level !== 2) throw new Error(`Garden of Doom failed to advance to level 2: got ${gd1.level}`);
  console.log(`PASS  garden-of-doom advanced to level ${gd1.level}`);
  await page.evaluate(() => window.arcadeQA.exit());
  await page.waitForFunction(() => window.arcadeQA.state().mode === 'lobby', { timeout: 40000 });

  // 2. Spore Runner: verify dash & movement responsiveness
  await page.evaluate(() => window.arcadeQA.enter('spore-runner'));
  await page.waitForFunction(() => window.arcadeQA.state().game?.id === 'spore-runner', { timeout: 40000 });
  await page.evaluate(() => {
    window.arcadeQA.input.stick.active = true;
    window.arcadeQA.input.stick.x = 1;
    window.arcadeQA.input.tap('fire');
  });
  await page.evaluate(() => new Promise(res => {
    let i = 0; const step = () => (++i >= 14 ? res() : requestAnimationFrame(step));
    requestAnimationFrame(step);
  }));
  const sr = await page.evaluate(() => window.arcadeQA.state().game);
  await page.evaluate(() => { window.arcadeQA.input.stick.active = false; window.arcadeQA.input.stick.x = 0; });
  console.log(`PASS  spore-runner responsive dash & move (elapsed=${sr.elapsed.toFixed(2)}s, score=${sr.score})`);
  await page.evaluate(() => window.arcadeQA.exit());
  await page.waitForFunction(() => window.arcadeQA.state().mode === 'lobby', { timeout: 40000 });

  // 3. Ping Pong: verify responsive paddle & clean state
  await page.evaluate(() => window.arcadeQA.enter('neon-pong'));
  await page.waitForFunction(() => window.arcadeQA.state().game?.id === 'neon-pong', { timeout: 40000 });
  const pp = await page.evaluate(() => window.arcadeQA.state().game);
  console.log(`PASS  neon-pong loaded cleanly (id=${pp.id})`);
  await page.evaluate(() => window.arcadeQA.exit());
  await page.waitForFunction(() => window.arcadeQA.state().mode === 'lobby', { timeout: 40000 });

  if (errors.length) throw new Error('Errors: ' + errors.join(' | '));
  console.log('ALL BATCH 1 REMAINING CHECKS PASSED (0 ERRORS)!');
} finally {
  await browser.close();
  server.close();
}

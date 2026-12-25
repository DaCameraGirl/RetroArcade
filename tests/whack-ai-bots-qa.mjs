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
const OUT = path.join(process.cwd(), 'qa', 'whack-ai-bots');
await fs.mkdir(OUT, { recursive: true });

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
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const page = await ctx.newPage();
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error' && !m.text().includes('favicon')) errors.push(m.text()); });

  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => Boolean(window.arcadeQA), { timeout: 35000 });
  await page.evaluate(() => window.arcadeQA.start());
  await page.waitForFunction(() => window.arcadeQA.state().mode === 'lobby', { timeout: 40000 });
  await page.evaluate(() => window.arcadeQA.enter('whack-a-bot'));
  await page.waitForFunction(() => window.arcadeQA.state().game?.id === 'whack-a-bot', { timeout: 40000 });

  // Wait several frames so multiple AI bots pop up
  await page.evaluate(() => new Promise(res => {
    let i = 0; const step = () => (++i >= 45 ? res() : requestAnimationFrame(step));
    requestAnimationFrame(step);
  }));
  await page.screenshot({ path: path.join(OUT, 'whack-ai-bots.png') });
  const info = await page.evaluate(() => {
    const ids = new Set();
    window.arcadeQA.scene().traverse(o => { if (o.userData?.aiId) ids.add(o.userData.aiId); });
    return { game: window.arcadeQA.state().game, spawnedIds: [...ids] };
  });
  console.log('WHACK-A-BOT CHECK:', JSON.stringify(info, null, 2));
  if (errors.length) throw new Error('Errors: ' + errors.join(' | '));
  console.log('PASS: Whack-a-Bot AI characters rendered cleanly with 0 errors!');
} finally {
  await browser.close();
  server.close();
}

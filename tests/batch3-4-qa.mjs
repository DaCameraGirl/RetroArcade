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
const GAMES = ['neon-air-hockey', 'skee-roll-blitz', 'cosmic-pinball', 'rhythm-beatdown', 'whack-a-bot', 'apex-gp', 'turbo-drift-gp', 'neon-shuffleboard'];

async function frames(page, n = 8) {
  await page.evaluate(count => new Promise(res => {
    let i = 0; const step = () => (++i >= count ? res() : requestAnimationFrame(step));
    requestAnimationFrame(step);
  }), n);
}

try {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error' && !m.text().includes('favicon')) errors.push(m.text()); });

  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => Boolean(window.arcadeQA), { timeout: 35000 });
  await page.evaluate(() => window.arcadeQA.start());
  await page.waitForFunction(() => window.arcadeQA.state().mode === 'lobby', { timeout: 40000 });

  for (const id of GAMES) {
    await page.evaluate(g => window.arcadeQA.enter(g), id);
    await page.waitForFunction(g => window.arcadeQA.state().game?.id === g, id, { timeout: 40000 });
    if (id === 'neon-air-hockey') { const b = await page.$('[data-mode="bot"]'); if (b) await b.click(); }
    if (id === 'rhythm-beatdown') { const b = await page.$('[data-rb="start"]'); if (b) await b.click(); }
    await page.evaluate(() => {
      window.arcadeQA.input.stick.active = true;
      window.arcadeQA.input.stick.x = 0.8;
      window.arcadeQA.input.press('fire');
    });
    await frames(page, 10);
    await page.evaluate(() => {
      window.arcadeQA.input.release('fire');
      window.arcadeQA.input.stick.active = false;
      window.arcadeQA.input.stick.x = 0;
    });
    const st = await page.evaluate(() => window.arcadeQA.state().game);
    console.log(`PASS  ${id.padEnd(20)} shots=${st.shotsFired ?? 0} score=${st.score ?? 0}`);
    await page.evaluate(() => window.arcadeQA.exit());
    await page.waitForFunction(() => window.arcadeQA.state().mode === 'lobby', { timeout: 40000 });
  }
  if (errors.length) throw new Error('Errors: ' + errors.join(' | '));
  console.log('\nBATCH 3 & 4 QA PASSED (0 ERRORS)!');
} finally {
  await browser.close();
  server.close();
}

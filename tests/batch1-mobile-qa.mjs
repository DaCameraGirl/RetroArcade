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

const GAMES = [
  { id: 'royal-greens-golf', aLabel: 'SWING', bLabel: 'CLUB' },
  { id: 'neon-pool', aLabel: 'SHOOT', bLabel: 'SPIN' },
  { id: 'neon-air-hockey', aLabel: 'STRIKE', bLabel: '' },
  { id: 'neon-pong', aLabel: 'SERVE', bLabel: '' },
  { id: 'neon-shuffleboard', aLabel: 'SLIDE', bLabel: '' },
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

await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const { port } = server.address();
const baseUrl = `http://127.0.0.1:${port}/arcade/?qa=1`;

const browser = await chromium.launch({
  headless: true,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});

const errors = [];
const results = [];

function check(name, cond, detail = '') {
  results.push({ name, pass: Boolean(cond), detail });
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${detail ? ` (${detail})` : ''}`);
  if (!cond) throw new Error(`Assertion failed: ${name} ${detail}`);
}

try {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  page.on('pageerror', err => errors.push(`pageerror: ${err.message}`));
  page.on('console', msg => { if (msg.type() === 'error' && !msg.text().includes('favicon')) errors.push(msg.text()); });

  await page.goto(baseUrl, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => Boolean(window.arcadeQA), { timeout: 35000 });
  await page.evaluate(() => window.arcadeQA.start());
  await page.waitForFunction(() => window.arcadeQA.state().mode === 'lobby', { timeout: 40000 });

  for (const g of GAMES) {
    await page.evaluate(id => window.arcadeQA.enter(id), g.id);
    await page.waitForFunction(id => window.arcadeQA.state().mode === 'playing' && window.arcadeQA.state().game?.id === id, g.id, { timeout: 40000 });
    await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));

    const labels = await page.evaluate(() => ({
      a: document.getElementById('btn-a')?.textContent?.trim() || '',
      b: document.getElementById('btn-b')?.textContent?.trim() || '',
      bHidden: document.getElementById('btn-b')?.style.display === 'none',
    }));
    check(`${g.id} touch A label`, labels.a === g.aLabel, `got "${labels.a}"`);
    if (g.bLabel) check(`${g.id} touch B label`, labels.b === g.bLabel && !labels.bHidden, `got "${labels.b}"`);
    else check(`${g.id} hides unused B button`, labels.bHidden, `bHidden=${labels.bHidden}`);

    if (g.id === 'neon-air-hockey') {
      await page.click('[data-mode="bot"]');
      await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
      const before = await page.evaluate(() => window.arcadeQA.state().game?.player?.[0]);
      await page.evaluate(() => {
        window.arcadeQA.input.stick.active = true;
        window.arcadeQA.input.stick.x = 1;
        window.arcadeQA.input.stick.y = 0;
      });
      await page.evaluate(() => new Promise(res => {
        let i = 0;
        const step = () => (++i >= 10 ? res() : requestAnimationFrame(step));
        requestAnimationFrame(step);
      }));
      await page.evaluate(() => {
        window.arcadeQA.input.stick.active = false;
        window.arcadeQA.input.stick.x = 0;
      });
      const after = await page.evaluate(() => window.arcadeQA.state().game?.player?.[0]);
      check('neon-air-hockey responds to virtual stick', Number.isFinite(before) && Number.isFinite(after) && after > before + 0.05, `${before} -> ${after}`);
    }

    await page.evaluate(() => window.arcadeQA.exit());
    await page.waitForFunction(() => window.arcadeQA.state().mode === 'lobby', { timeout: 40000 });
  }

  check('Zero console/page errors across Batch 1', errors.length === 0, errors.join(' | '));
  console.log(`\nALL ${results.length} BATCH 1 MOBILE CHECKS PASSED!`);
} finally {
  await browser.close();
  server.close();
}

import { createRequire } from 'node:module';
import http from 'node:http';
import fs from 'node:fs/promises';
import { existsSync } from 'node:fs';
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
  '.ttf': 'font/ttf',
  '.svg': 'image/svg+xml',
};

const STATIONS = ['fruit', 'egypt', 'ocean', 'neon', 'haunt', 'poker', 'blackjack', 'roulette'];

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

await new Promise(r => server.listen(0, '127.0.0.1', r));
const port = server.address().port;
const base = `http://127.0.0.1:${port}`;
const outDir = path.resolve('C:/Users/enter/Downloads/GAME_ASSETS/luxury-casino-evidence');
await fs.mkdir(outDir, { recursive: true });

const chromePath = process.env.ARCADE_CHROME || (process.platform === 'win32' && existsSync('C:/Program Files/Google/Chrome/Application/chrome.exe') ? 'C:/Program Files/Google/Chrome/Application/chrome.exe' : undefined);
const browser = await chromium.launch({ executablePath: chromePath, headless: true, args: ['--enable-webgl', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });

const errors = [];
page.on('pageerror', e => errors.push('pageerror: ' + e));
page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });

try {
  await page.goto(`${base}/arcade/lounge.html?qa=1`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.loungeQA && !document.querySelector('#lounge-start').disabled, undefined, { timeout: 30000 });
  await page.evaluate(() => window.loungeQA.start());
  await page.waitForFunction(() => window.loungeQA.state().mode === 'walk', undefined, { timeout: 10000 });
  await page.waitForTimeout(700);
  await page.screenshot({ path: path.join(outDir, 'luxury-casino-atrium.png') });

  const stations = {};
  for (const id of STATIONS) {
    await page.evaluate(sid => window.loungeQA.enter(sid), id);
    await page.waitForFunction(() => window.loungeQA.state().mode === 'seated', undefined, { timeout: 8000 });
    await page.waitForTimeout(300);
    const st = await page.evaluate(() => window.loungeQA.state());
    stations[id] = { ok: true, fps: st.renderer.fps };
    await page.evaluate(() => window.loungeQA.leave());
    await page.waitForFunction(() => window.loungeQA.state().mode === 'walk', undefined, { timeout: 8000 });
  }

  const report = { stations, errors };
  await fs.writeFile(path.join(outDir, 'luxury-casino-report.json'), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
  if (errors.length > 0 || Object.keys(stations).length !== 8) process.exitCode = 1;
} finally {
  await browser.close();
  server.close();
}

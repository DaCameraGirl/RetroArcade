import { createRequire } from 'node:module';
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';

const pw = createRequire(import.meta.url)('playwright');
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.glb': 'model/gltf-binary', '.hdr': 'application/octet-stream',
  '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.ttf': 'font/ttf', '.svg': 'image/svg+xml',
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
const port = server.address().port;
const entranceUrl = `http://127.0.0.1:${port}/`;
const casinoUrl = `http://127.0.0.1:${port}/arcade/lounge.html`;

const report = { browsers: {}, pass: true };
try {
  for (const name of ['chromium', 'firefox', 'webkit']) {
    try {
      const browser = await pw[name].launch({ headless: true });
      const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
      const page = await ctx.newPage();
      const errs = [];
      page.on('pageerror', e => errs.push(e.message));
      await page.goto(entranceUrl, { waitUntil: 'domcontentloaded', timeout: 20000 });
      await page.waitForTimeout(200);
      const title = await page.title();
      const hasArcade = Boolean(await page.$('a[href="arcade/"]'));
      const hasCasino = Boolean(await page.$('a[href="arcade/lounge.html"]'));
      await page.goto(casinoUrl, { waitUntil: 'domcontentloaded', timeout: 20000 });
      const casinoTitle = await page.title();
      const ok = hasArcade && hasCasino && title.includes('RetroArcade Grand') && errs.length === 0;
      report.browsers[name] = { pass: ok, title, casinoTitle, hasArcade, hasCasino, errors: errs };
      console.log(`${ok ? 'PASS' : 'FAIL'}  ${name.padEnd(10)} entrance="${title}" casino="${casinoTitle}" errs=${errs.length}`);
      if (!ok) report.pass = false;
      await browser.close();
    } catch (err) {
      report.browsers[name] = { pass: false, error: err.message };
      console.log(`WARN  ${name.padEnd(10)} ${err.message}`);
    }
  }
  await fs.mkdir(path.join(process.cwd(), 'qa', 'cross-browser'), { recursive: true });
  await fs.writeFile(path.join(process.cwd(), 'qa', 'cross-browser', 'report.json'), JSON.stringify(report, null, 2));
} finally {
  server.close();
}

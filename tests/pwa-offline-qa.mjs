// Installable / offline check in a real browser: the service worker installs,
// "Save for offline" downloads everything, and with the network cut the
// product page, entrance and arcade still load and a game can be entered.
//   node tests/pwa-offline-qa.mjs                  (serves this checkout)
//   ARCADE_URL=https://dacameragirl.github.io/RetroArcade/ node tests/pwa-offline-qa.mjs
import { createRequire } from 'node:module';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
const { chromium } = createRequire(import.meta.url)('playwright');
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Z]:)/, '$1')), '..');
const OUT = path.join(root, 'qa/pwa');
fs.mkdirSync(OUT, { recursive: true });
const SLOW = process.env.CI ? 4 : 1;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.glb': 'model/gltf-binary', '.svg': 'image/svg+xml', '.wasm': 'application/wasm', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.hdr': 'application/octet-stream' };

let base, server;
if (process.env.ARCADE_URL) base = process.env.ARCADE_URL;
else {
  // Serve the checkout under /RetroArcade/ like GitHub Pages does.
  server = http.createServer((req, res) => {
    const u = decodeURIComponent(req.url.split('?')[0]);
    if (!u.startsWith('/RetroArcade/')) { res.writeHead(404); return res.end(); }
    let f = path.join(root, u.slice('/RetroArcade/'.length));
    if (f.endsWith(path.sep) || u.endsWith('/')) f = path.join(f, 'index.html');
    fs.readFile(f, (err, data) => { if (err) { res.writeHead(404); return res.end(); } res.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); res.end(data); });
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${server.address().port}/RetroArcade/`;
}

const browser = await chromium.launch({ headless: true, args: ['--enable-webgl', '--ignore-gpu-blocklist'] });
const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
const page = await context.newPage();
const errors = [];
page.on('pageerror', e => errors.push(String(e)));
let fails = 0;
const ok = (name, cond, detail = '') => { if (!cond) fails++; console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${cond ? '' : ' ' + detail}`); };
const report = {};
try {
  await page.goto(base + 'product/', { waitUntil: 'load' });
  await page.waitForFunction(() => navigator.serviceWorker?.controller || navigator.serviceWorker?.ready.then(() => true), undefined, { timeout: 60000 * SLOW });
  await page.evaluate(() => navigator.serviceWorker.ready);
  ok('service worker is active', await page.evaluate(async () => !!(await navigator.serviceWorker.ready).active));
  const manifest = await page.evaluate(async () => (await fetch(document.querySelector('link[rel=manifest]').href)).json());
  ok('web app manifest loads', manifest.name === 'RetroArcade Grand');
  await page.screenshot({ path: path.join(OUT, 'product-page.png'), fullPage: true });

  await page.locator('#save-offline').click();
  await page.waitForFunction(() => /^Saved/.test(document.getElementById('offline-status').textContent), undefined, { timeout: 240000 * SLOW });
  report.saveStatus = await page.locator('#offline-status').textContent();
  ok('Save for offline completes', /works offline/.test(report.saveStatus), report.saveStatus);

  await context.setOffline(true);
  for (const p of ['product/', '', 'arcade/?enter=1']) {
    const res = await page.goto(base + p, { waitUntil: 'domcontentloaded' }).catch(e => ({ ok: () => false, e }));
    ok(`offline: ${p || 'entrance'} loads`, res && res.ok(), String(res?.e || ''));
  }
  await page.goto(base + 'arcade/?qa=1', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.arcadeQA && !document.querySelector('#boot-avatar')?.disabled, undefined, { timeout: 90000 * SLOW });
  await page.evaluate(() => window.arcadeQA.start());
  await page.waitForFunction(() => window.arcadeQA.state().mode === 'lobby', undefined, { timeout: 60000 * SLOW });
  ok('offline: arcade lobby boots', true);
  await page.evaluate(() => window.arcadeQA.enter('memory-matrix'));
  await page.waitForFunction(() => window.arcadeQA.state().game?.id === 'memory-matrix' && window.arcadeQA.state().mode === 'playing', undefined, { timeout: 40000 * SLOW });
  await page.waitForTimeout(1500);
  ok('offline: a game starts', true);
  await page.screenshot({ path: path.join(OUT, 'offline-memory-matrix.png') });
  ok('no page errors', errors.length === 0, errors.join(' | '));
} catch (e) {
  ok('offline flow', false, String(e.message || e).split('\n')[0]);
  await page.screenshot({ path: path.join(OUT, 'failure.png') }).catch(() => {});
} finally {
  fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify({ base, ...report, errors, pass: fails === 0 }, null, 2));
  await browser.close(); server?.close();
}
if (fails) { console.log(`${fails} FAILURES`); process.exit(1); }
console.log('PWA OFFLINE QA PASS');

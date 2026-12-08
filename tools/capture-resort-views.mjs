// Capture third-person views around the resort for art-direction review.
//
//   node tools/capture-resort-views.mjs <out-dir> [game-id ...]
//
// The player is placed in front of each named station (default: one per wing).
import { createServer } from 'node:http';
import { mkdir, readFile } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { chromium } from 'playwright';

const root = resolve('.');
const out = resolve(process.argv[2] || 'qa/resort-views');
const stations = process.argv.slice(3);
const views = stations.length ? stations : ['grand-slam-tennis', 'spore-runner', 'neon-pool', 'neon-bowling', 'apex-gp', 'neon-hoops', 'royal-greens-golf'];
await mkdir(out, { recursive: true });
const mime = { '.html': 'text/html', '.css': 'text/css', '.js': 'application/javascript', '.json': 'application/json', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const server = createServer(async (req, res) => {
  const { pathname } = new URL(req.url, 'http://localhost');
  const file = resolve(root, '.' + pathname + (pathname.endsWith('/') ? 'index.html' : ''));
  try {
    if (!file.startsWith(root + sep)) throw new Error('outside');
    const bytes = await readFile(file);
    res.writeHead(200, { 'Content-Type': mime[extname(file)] || 'application/octet-stream' });
    res.end(bytes);
  } catch { res.writeHead(404).end(); }
});
await new Promise(ok => server.listen(0, '127.0.0.1', ok));
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 760 } });
const errors = [];
page.on('pageerror', e => errors.push(e.message));
await page.goto(`http://127.0.0.1:${server.address().port}/arcade/?qa=1`);
await page.locator('#boot-start:not([disabled])').click({ timeout: 60_000 });
await page.waitForFunction(() => window.arcadeQA?.state().mode === 'lobby' && window.arcadeQA.state().modelReady, null, { timeout: 60_000 });
for (const id of views) {
  await page.evaluate(game => window.arcadeQA.approach(game), id);
  await page.waitForTimeout(2500);
  await page.screenshot({ path: resolve(out, `resort-${id}.png`) });
  console.log('captured', id);
}
if (errors.length) console.log('page errors:', errors.slice(0, 6));
await browser.close();
server.close();

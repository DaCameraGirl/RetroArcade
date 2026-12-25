const SLOW = process.env.CI ? 4 : 1;
// Shared harness for gameplay QA: static server, Chrome via Playwright,
// avatar boot, and enter/exit helpers built on window.arcadeQA.
import { createRequire } from 'node:module';
import http from 'node:http';
import fs from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';

const { chromium } = createRequire(import.meta.url)('playwright');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.mjs': 'application/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.glb': 'model/gltf-binary', '.hdr': 'application/octet-stream', '.jpg': 'image/jpeg', '.png': 'image/png', '.ttf': 'font/ttf', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg' };

export async function openArcade({ outDir, video = true, viewport = { width: 1440, height: 900 }, url = '/arcade/?qa=1', contextOptions = {} } = {}) {
  const root = process.cwd();
  const server = http.createServer(async (req, res) => {
    const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
    let filePath = path.join(root, urlPath === '/' ? 'index.html' : urlPath);
    if (urlPath.endsWith('/')) filePath = path.join(filePath, 'index.html');
    try { const data = await fs.readFile(filePath); res.writeHead(200, { 'Content-Type': MIME[path.extname(filePath).toLowerCase()] || 'application/octet-stream' }); res.end(data); }
    catch { res.writeHead(404); res.end('Not found'); }
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  await fs.mkdir(outDir, { recursive: true });
  const chromePath = process.env.ARCADE_CHROME || (process.platform === 'win32' && existsSync('C:/Program Files/Google/Chrome/Application/chrome.exe') ? 'C:/Program Files/Google/Chrome/Application/chrome.exe' : undefined);
  const browser = await chromium.launch({ executablePath: chromePath, headless: true, args: ['--enable-webgl', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
  const context = await browser.newContext({ viewport, ...(video ? { recordVideo: { dir: path.join(outDir, 'videos'), size: { width: 1280, height: 720 } } } : {}), ...contextOptions });
  const page = await context.newPage();
  page.setDefaultTimeout(30000 * SLOW);
  const errors = [];
  page.on('pageerror', e => errors.push('pageerror: ' + e + (e.stack ? ' @ ' + String(e.stack).split('\n').slice(1, 3).map(s => s.trim()).join(' < ') : '')));
  page.on('console', m => { if (m.type() === 'error' && !/404|Failed to load resource/.test(m.text())) errors.push('console: ' + m.text()); });
  await page.goto(base + url, { waitUntil: 'domcontentloaded' });

  const st = () => page.evaluate(() => window.arcadeQA.state());
  const h = {
    page, base, errors, st,
    shot: name => page.screenshot({ path: path.join(outDir, name) }),
    async boot() {
      await page.waitForFunction(() => !!window.arcadeQA && !document.querySelector('#boot-avatar').disabled, undefined, { timeout: 30000 * SLOW });
      await page.locator('#boot-avatar').click();
      await page.waitForSelector('#av-preview', { timeout: 10000 * SLOW });
      await page.locator('[data-a="save-play"]').click();
      await page.waitForFunction(() => window.arcadeQA.state().mode === 'lobby', undefined, { timeout: 10000 * SLOW });
    },
    async toLobby() {
      if ((await st()).mode !== 'lobby') {
        await page.evaluate(() => window.arcadeQA.exit());
        await page.waitForFunction(() => window.arcadeQA.state().mode === 'lobby', undefined, { timeout: 10000 * SLOW });
      }
    },
    async enter(id) {
      await h.toLobby();
      await page.evaluate(g => window.arcadeQA.enter(g), id);
      await page.waitForFunction(g => window.arcadeQA.state().game?.id === g, id, { timeout: 15000 * SLOW });
    },
    game: async () => (await st()).game,
    waitGame: (fn, arg, timeout = 15000 * SLOW) => page.waitForFunction(([src, a]) => { const g = window.arcadeQA.state().game; return g && new Function('g', 'a', `return (${src})(g, a)`)(g, a); }, [fn.toString(), arg], { timeout }),
    async close() { await context.close(); await browser.close(); server.close(); },
  };
  return h;
}

export const assert = (c, m) => { if (!c) throw new Error('ASSERTION FAILED: ' + m); };

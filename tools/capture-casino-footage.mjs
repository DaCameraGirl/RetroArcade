// Deterministic development footage of the Grand casino for RepoRoulette Studio.
//
// The real casino runs in Chromium with a page-side virtual clock: after boot,
// performance.now, Date.now, animation-frame timestamps and timers advance only
// when the tool steps them, by exactly 1/30 s per captured frame, regardless of
// how slow software rendering is. Real frames keep painting for screenshots. Camera moves use the lounge QA view hook; the slot spin
// is a real round on virtual credits. FFmpeg assembles the PNG frames into an
// H.264 MP4 and a cover still.
//
//   node tools/capture-casino-footage.mjs            # local checkout
//   ARCADE_PREVIEW=https://<draft>.netlify.app node tools/capture-casino-footage.mjs
//
// Output: qa/grand-casino-expansion/footage/ (MP4, cover JPEG, shot log JSON).
import { createRequire } from 'node:module';
import http from 'node:http';
import fs from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import os from 'node:os';

const { chromium } = createRequire(import.meta.url)('playwright');
const root = process.cwd();
const MIME = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.json': 'application/json', '.glb': 'model/gltf-binary', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.ttf': 'font/ttf', '.hdr': 'application/octet-stream' };
const server = http.createServer(async (req, res) => {
  const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
  let file = path.join(root, urlPath);
  if (urlPath.endsWith('/')) file = path.join(file, 'index.html');
  try { const data = await fs.readFile(file); res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' }); res.end(data); }
  catch { res.writeHead(404); res.end(); }
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const base = process.env.ARCADE_PREVIEW || `http://127.0.0.1:${server.address().port}`;
const outDir = path.resolve(process.env.ARCADE_FOOTAGE_DIR || 'qa/grand-casino-expansion/footage');
const frameDir = await fs.mkdtemp(path.join(os.tmpdir(), 'casino-frames-'));
const FPS = 30, W = Number(process.env.ARCADE_FOOTAGE_W || 1280), H = Number(process.env.ARCADE_FOOTAGE_H || 720);
const ffmpeg = process.env.FFMPEG || 'ffmpeg';
await fs.mkdir(outDir, { recursive: true });

const chromePath = process.env.ARCADE_CHROME || (process.platform === 'win32' && existsSync('C:/Program Files/Google/Chrome/Application/chrome.exe') ? 'C:/Program Files/Google/Chrome/Application/chrome.exe' : undefined);
const browser = await chromium.launch({ executablePath: chromePath, headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: W, height: H } });
const errors = [];
page.on('pageerror', e => errors.push(e.message));
await page.addInitScript(() => {
  localStorage.setItem('retroarcade3d_v1', JSON.stringify({ settings: { preset: 'Medium', muted: true, cam: 'third' } }));
  localStorage.removeItem('retroarcade3d_lounge_v1');
});
await page.addInitScript(() => {
  const perf = performance.now.bind(performance), date = Date.now, nativeTimeout = setTimeout, nativeClear = clearTimeout,
    nativeInterval = setInterval, nativeClearInterval = clearInterval, raf = requestAnimationFrame.bind(window);
  const vt = { frozen: false, now: 0, offset: 0, timers: new Map(), id: 1e6 };
  window.__footageClock = vt;
  performance.now = () => (vt.frozen ? vt.now : perf());
  Date.now = () => (vt.frozen ? vt.offset + vt.now : date());
  window.requestAnimationFrame = cb => raf(() => cb(performance.now()));
  const add = (fn, ms, every) => { const id = ++vt.id; vt.timers.set(id, { at: vt.now + Math.max(0, +ms || 0), fn, every }); return id; };
  window.setTimeout = (fn, ms, ...a) => (vt.frozen ? add(() => fn(...a), ms, 0) : nativeTimeout(fn, ms, ...a));
  window.setInterval = (fn, ms, ...a) => (vt.frozen ? add(() => fn(...a), ms, Math.max(1, +ms || 1)) : nativeInterval(fn, ms, ...a));
  window.clearTimeout = id => (vt.timers.has(id) ? vt.timers.delete(id) : nativeClear(id));
  window.clearInterval = id => (vt.timers.has(id) ? vt.timers.delete(id) : nativeClearInterval(id));
  window.__freezeClock = () => { vt.now = perf(); vt.offset = date() - vt.now; vt.frozen = true; };
  window.__advanceClock = ms => {
    const end = vt.now + ms;
    for (;;) {
      let next = null;
      for (const [id, t] of vt.timers) if (t.at <= end && (!next || t.at < next[1].at)) next = [id, t];
      if (!next) break;
      const [id, t] = next;
      vt.now = Math.max(vt.now, t.at);
      if (t.every) t.at += t.every; else vt.timers.delete(id);
      try { t.fn(); } catch (e) { console.error(e); }
    }
    vt.now = end;
  };
});

const step = ms => page.evaluate(ms => window.__advanceClock(ms), ms);
async function until(check, label, limit = 1200) {
  for (let i = 0; i < limit; i++) {
    if (await page.evaluate(check)) return;
    await new Promise(r => setTimeout(r, 250));
  }
  throw new Error('Timed out waiting for ' + label);
}
const painted = () => page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));

let frame = 0;
const shots = [];
async function capture() {
  await step(1000 / FPS);
  await painted();
  await page.screenshot({ path: path.join(frameDir, String(frame++).padStart(5, '0') + '.png') });
}
const ease = t => t * t * (3 - 2 * t);
async function glide(name, from, to, seconds) {
  const start = frame, n = Math.round(seconds * FPS);
  for (let i = 0; i < n; i++) {
    const t = ease(i / (n - 1));
    await page.evaluate(v => window.loungeQA.view(...v), from.map((a, k) => a + (to[k] - a) * t));
    await capture();
  }
  shots.push({ name, startFrame: start, frames: frame - start });
}
async function hold(name, seconds, between) {
  const start = frame;
  for (let i = 0; i < Math.round(seconds * FPS); i++) { if (between) await between(i); await capture(); }
  shots.push({ name, startFrame: start, frames: frame - start });
}

let spin = null;
try {
  await page.goto(`${base}/arcade/lounge.html?qa=1`, { waitUntil: 'domcontentloaded' });
  await until(() => !!window.loungeQA && !document.querySelector('#lounge-start').disabled, 'casino boot');
  await page.evaluate(() => document.querySelector('#lounge-start').click());
  await until(() => window.loungeQA.state().modelReady && window.loungeQA.state().staff.length >= 4, 'avatars and staff');
  await page.evaluate(() => window.__freezeClock());
  await step(500); await painted();

  await glide('Atrium entrance under the crystal chandelier', [0, 1.7, 10.6, 0, 1.6, 0], [0, 2.6, 3, 0, 3.2, -6], 3.5);
  await glide('Into the Grand Slot Lounge', [0, 2.6, 3, 0, 3.2, -6], [-8.5, 1.8, 1.2, -18.9, 2.1, 0], 3.5);
  await glide('Animated cabinet toppers', [-15.6, 1.75, -.4, -18.9, 2.4, -3.2], [-15.6, 1.75, .4, -18.9, 2.4, 5.9], 4);
  await page.evaluate(() => { window.loungeQA.view(); window.loungeQA.enter('dragon'); });
  const before = await page.evaluate(() => window.loungeQA.state().game.bank.credits);
  await hold("Seated at Dragon's Vault", 1);
  await page.evaluate(() => window.loungeQA.click('spin'));
  await hold('Live spin on virtual credits', 4);
  const after = await page.evaluate(() => window.loungeQA.state().game);
  spin = { before, after: after.bank.credits, win: after.lastWin, result: after.lastResult, settled: !after.busy };
  await page.evaluate(() => window.loungeQA.leave());
  await glide('Card and table salon with croupiers', [3.4, 2.1, -3.2, 7.9, 1.2, 2.4], [4.4, 1.9, 6.0, 7.9, 1.2, 9.6], 3.5);
  await glide('The Grand Bar', [0, 1.9, -5.2, 0, 1.7, -11.2], [0, 1.75, -7.2, 0, 1.8, -11.6], 2.5);

  const mp4 = path.join(outDir, 'grand-casino-release-candidate.mp4');
  execFileSync(ffmpeg, ['-y', '-v', 'error', '-framerate', String(FPS), '-i', path.join(frameDir, '%05d.png'),
    '-c:v', 'libx264', '-preset', 'slow', '-crf', '21', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', mp4]);
  const coverFrame = shots[2].startFrame + Math.floor(shots[2].frames / 2);
  execFileSync(ffmpeg, ['-y', '-v', 'error', '-i', path.join(frameDir, String(coverFrame).padStart(5, '0') + '.png'), '-q:v', '3', path.join(outDir, 'cover.jpg')]);
  const log = {
    source: process.env.ARCADE_PREVIEW ? 'hosted preview' : 'local checkout',
    commit: execFileSync('git', ['rev-parse', 'HEAD']).toString().trim(),
    capture: 'Chromium with Playwright virtual clock; one 1/30 s app step per frame; SwiftShader WebGL; Medium preset',
    fps: FPS, size: [W, H], frames: frame, seconds: +(frame / FPS).toFixed(2), shots, spin, errors,
    file: path.relative(root, mp4).replaceAll('\\', '/'),
  };
  await fs.writeFile(path.join(outDir, 'footage-log.json'), JSON.stringify(log, null, 2) + '\n');
  console.log(JSON.stringify(log, null, 2));
  if (errors.length) process.exitCode = 1;
} finally {
  await browser.close();
  server.close();
  await fs.rm(frameDir, { recursive: true, force: true });
}

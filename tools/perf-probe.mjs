// Frame-timing probe for the 3D arcade, used for before/after performance work.
//
//   node tools/perf-probe.mjs <out.json> [--url http://...] [--desktop] [--cpu 4] [--gpu]
//
// Default profile emulates a phone: 390x844 viewport, DPR 3, touch, and the CPU
// slowed 4x through DevTools. --gpu uses the workstation's real GPU through ANGLE
// instead of the SwiftShader software rasterizer. Every frame's rAF interval and
// main-thread callback time are recorded, along with long tasks (freezes),
// draw calls and triangles. Scenarios: walking and turning in the lobby, then
// several games entered from their cabinets.
import { createServer } from 'node:http';
import { readFile, writeFile } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { chromium } from 'playwright';

const args = process.argv.slice(2);
const flag = name => args.includes(name);
const opt = (name, d) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : d; };
const outFile = resolve(args.find(a => !a.startsWith('--') && !args[args.indexOf(a) - 1]?.startsWith('--')) || 'perf.json');
const desktop = flag('--desktop');
const cpuRate = Number(opt('--cpu', desktop ? '1' : '4'));
const games = (opt('--games', 'spore-runner,neon-bowling,neon-pool,apex-gp')).split(',').filter(Boolean);

let baseUrl = opt('--url', null), server = null;
if (!baseUrl) {
  const root = resolve('.');
  const mime = { '.html': 'text/html', '.css': 'text/css', '.js': 'application/javascript', '.mjs': 'application/javascript', '.json': 'application/json', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.hdr': 'application/octet-stream', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.woff2': 'font/woff2' };
  server = createServer(async (req, res) => {
    const { pathname } = new URL(req.url, 'http://localhost');
    const file = resolve(root, '.' + decodeURIComponent(pathname) + (pathname.endsWith('/') ? 'index.html' : ''));
    try {
      if (!file.startsWith(root + sep)) throw new Error('outside');
      const bytes = await readFile(file);
      res.writeHead(200, { 'Content-Type': mime[extname(file)] || 'application/octet-stream' });
      res.end(bytes);
    } catch { res.writeHead(404).end(); }
  });
  await new Promise(ok => server.listen(0, '127.0.0.1', ok));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
}

const gpuArgs = flag('--gpu') ? ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
const browser = await chromium.launch({ args: [...gpuArgs, '--disable-renderer-backgrounding', '--disable-background-timer-throttling'] });
const context = await browser.newContext(desktop
  ? { viewport: { width: 1280, height: 760 } }
  : { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
await context.addInitScript(() => {
  // Wrap rAF so each callback's main-thread time and the interval between
  // frames are recorded without changing the app.
  const rec = window.__perf = { on: false, intervals: [], work: [], long: [], calls: [], last: 0, n: 0 };
  for (const proto of [window.WebGL2RenderingContext?.prototype, window.WebGLRenderingContext?.prototype].filter(Boolean)) {
    for (const fn of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) {
      const orig = proto[fn]; if (!orig) continue;
      proto[fn] = function (...a) { rec.n++; return orig.apply(this, a); };
    }
  }
  const raf = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = cb => raf(ts => {
    const t0 = performance.now();
    try { cb(ts); } finally {
      // Only frames that drew count; paced (skipped) vsyncs are not frames.
      if (rec.n > 0) {
        if (rec.on) {
          if (rec.last) rec.intervals.push(t0 - rec.last);
          rec.work.push(performance.now() - t0);
          rec.calls.push(rec.n);
        }
        rec.last = t0;
      }
      rec.n = 0;
    }
  });
  try {
    new PerformanceObserver(list => { for (const e of list.getEntries()) if (rec.on) rec.long.push(Math.round(e.duration)); })
      .observe({ type: 'longtask', buffered: false });
  } catch {}
});
const page = await context.newPage();
const errors = [];
page.on('pageerror', e => errors.push(e.message));
const cdp = await context.newCDPSession(page);
if (cpuRate > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: cpuRate });

const pct = (a, p) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y); return +s[Math.min(s.length - 1, Math.floor(p * s.length))].toFixed(1); };
async function window_(name, ms, during) {
  await page.evaluate(() => { Object.assign(window.__perf, { on: true, intervals: [], work: [], long: [], calls: [], last: 0 }); });
  if (during) await during(); else await page.waitForTimeout(ms);
  const r = await page.evaluate(() => {
    window.__perf.on = false;
    const st = window.arcadeQA?.state?.().renderer || {};
    return { ...window.__perf, dpr: st.dpr, heap: performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : null };
  });
  const iv = r.intervals;
  const total = iv.reduce((a, b) => a + b, 0);
  const s = {
    name, frames: iv.length, fps: +(iv.length / (total / 1000)).toFixed(1),
    intervalP50: pct(iv, .5), intervalP95: pct(iv, .95), intervalP99: pct(iv, .99), intervalMax: pct(iv, 1),
    // Frames that missed a 60 Hz deadline, and visible hitches (over 50 ms).
    over20ms: +(100 * iv.filter(x => x > 20).length / Math.max(1, iv.length)).toFixed(1),
    over50ms: iv.filter(x => x > 50).length,
    workP50: pct(r.work, .5), workP95: pct(r.work, .95),
    longTasks: r.long.length, longestTask: r.long.length ? Math.max(...r.long) : 0,
    drawCallsP50: pct(r.calls, .5), drawCallsMax: pct(r.calls, 1),
    dpr: r.dpr, heapMB: r.heap,
  };
  console.log(JSON.stringify(s));
  return s;
}

const report = { url: baseUrl, profile: desktop ? 'desktop' : 'phone 390x844 dpr3 touch', cpuThrottle: cpuRate, gpu: null, load: {}, scenarios: [] };
const t0 = Date.now();
await page.goto(`${baseUrl}/arcade/?qa=1`, { waitUntil: 'domcontentloaded', timeout: 180_000 });
await page.locator('#boot-start:not([disabled])').waitFor({ timeout: 180_000 });
report.load.bootReadyMs = Date.now() - t0;
report.gpu = await page.evaluate(() => window.arcadeQA?.state().renderer.gpuRenderer || null);
const t1 = Date.now();
await page.locator('#boot-start').click();
await page.waitForFunction(() => window.arcadeQA?.state().mode === 'lobby' && window.arcadeQA.state().modelReady, null, { timeout: 180_000 });
report.load.lobbyReadyMs = Date.now() - t1;
await page.waitForTimeout(3000);

if (flag('--profile')) {
  // Sampled CPU profile while walking: prints the hottest functions by self time.
  await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 250 }); await cdp.send('Profiler.start');
  await page.keyboard.down('KeyW'); await page.waitForTimeout(5000); await page.keyboard.up('KeyW');
  const { profile } = await cdp.send('Profiler.stop');
  const byId = new Map(profile.nodes.map(n => [n.id, n])), self = new Map();
  profile.samples.forEach((id, i) => {
    const f = byId.get(id).callFrame, k = `${f.functionName || '(anon)'} ${f.url.split('/').pop()}:${f.lineNumber + 1}`;
    self.set(k, (self.get(k) || 0) + (profile.timeDeltas[i] || 0));
  });
  // Inclusive time: each sample counts once for every distinct function on its stack.
  const parent = new Map(); for (const n of profile.nodes) for (const c of n.children || []) parent.set(c, n.id);
  const incl = new Map();
  profile.samples.forEach((id, i) => {
    const seen = new Set();
    for (let n = id; n != null; n = parent.get(n)) {
      const f = byId.get(n).callFrame; const k = `${f.functionName || '(anon)'} ${f.url.split('/').pop()}:${f.lineNumber + 1}`;
      if (!seen.has(k)) { seen.add(k); incl.set(k, (incl.get(k) || 0) + (profile.timeDeltas[i] || 0)); }
    }
  });
  const all = profile.timeDeltas.reduce((a, c) => a + c, 0);
  console.log('INCLUSIVE'); console.log([...incl].sort((a, c) => c[1] - a[1]).slice(0, 40).map(([k, v]) => `${(100 * v / all).toFixed(1)}% ${k}`).join(String.fromCharCode(10)));
  console.log('SELF');
  const tot = [...self.values()].reduce((a, c) => a + c, 0);
  console.log([...self].sort((a, c) => c[1] - a[1]).slice(0, 35).map(([k, v]) => `${(100 * v / tot).toFixed(1)}% ${k}`).join(String.fromCharCode(10)));
  await browser.close(); server?.close(); process.exit(0);
}
report.scenarios.push(await window_('lobby-idle', 5000));
report.scenarios.push(await window_('lobby-walk-turn', 0, async () => {
  await page.keyboard.down('KeyW');
  for (let i = 0; i < 4; i++) {
    await page.keyboard.down(i % 2 ? 'KeyA' : 'KeyD'); await page.waitForTimeout(700);
    await page.keyboard.up(i % 2 ? 'KeyA' : 'KeyD'); await page.waitForTimeout(1300);
  }
  await page.keyboard.up('KeyW');
}));
for (const id of games) {
  const enterStart = Date.now();
  await page.evaluate(g => { window.__perf.on = true; window.__perf.long = []; window.arcadeQA.enter(g); }, id);
  try {
    await page.waitForFunction(() => window.arcadeQA.state().mode === 'playing', null, { timeout: 120_000 });
  } catch { console.log('could not enter', id); continue; }
  const enterLong = await page.evaluate(() => { const l = window.__perf.long; window.__perf.on = false; return l; });
  const enterMs = Date.now() - enterStart;
  await page.waitForTimeout(2500);
  const s = await window_(`game:${id}`, 6000);
  s.enterMs = enterMs; s.enterLongestTask = enterLong.length ? Math.max(...enterLong) : 0;
  report.scenarios.push(s);
  await page.evaluate(() => window.arcadeQA.exit());
  await page.waitForFunction(() => window.arcadeQA.state().mode === 'lobby', null, { timeout: 60_000 }).catch(() => {});
  await page.waitForTimeout(1500);
}
report.errors = errors.slice(0, 10);
await writeFile(outFile, JSON.stringify(report, null, 2));
console.log('gpu:', report.gpu, 'load:', JSON.stringify(report.load), 'errors:', errors.length);
await browser.close();
server?.close();

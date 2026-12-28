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

const OUT_DIR = path.join(process.cwd(), 'qa', 'apex-race');
await fs.mkdir(path.join(OUT_DIR, 'videos'), { recursive: true });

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

const browser = await chromium.launch({ headless: true, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const errors = []; let failed = 0; const report = {};
const check = (name, cond, detail = '') => { console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${detail ? ` (${detail})` : ''}`); report[name] = { pass: !!cond, detail }; if (!cond) failed++; };
try {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const page = await context.newPage();
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(baseUrl, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.arcadeQA && !document.querySelector('#boot-start').disabled, undefined, { timeout: 60000 });
  await page.evaluate(() => window.arcadeQA.start());
  await page.waitForFunction(() => window.arcadeQA.state().mode === 'lobby', undefined, { timeout: 60000 });
  await page.evaluate(() => window.arcadeQA.enter('apex-gp'));
  await page.waitForFunction(() => window.arcadeQA.state().game?.previewLoaded, undefined, { timeout: 60000 });
  // Drives a full 3-lap race against the AI field with fixed 1/60 s steps (deterministic speed of simulation).
  const race = brakeForCorners => page.evaluate(brake => {
    const { poolQa, input } = window.arcadeQA; const game = poolQa(); const track = game.qaTrack();
    const axis = (a, on) => on ? input.press(a) : input.release(a);
    input.clear(); game.qaStartRace('race');
    let s = game.qa(); let maxSpeed = 0, maxSlip = 0, slideFrames = 0, heavySlideFrames = 0, ticks = 0, minPos = 9, overtakes = 0, lastPos = s.position;
    const headingTo = (i) => { const [x, , z] = s.player; const [ax, az] = track[i % track.length]; const h = Math.atan2(x - ax, z - az) - s.heading; return Math.atan2(Math.sin(h), Math.cos(h)); };
    try {
      for (; ticks < 20000 && s.state === 'racing'; ticks++) {
        const turn = headingTo(s.sampleIndex + 6);
        // Look further ahead at how much the track bends to decide corner speed.
        const bend = Math.abs(headingTo(s.sampleIndex + 22) - headingTo(s.sampleIndex + 8));
        const cornerSpeed = brake ? Math.max(16, 36 - bend * 30) : 99;
        axis('left', turn > .06); axis('right', turn < -.06);
        axis('up', s.speed < cornerSpeed); axis('down', brake && s.speed > cornerSpeed + 3);
        game.update(1 / 60); input.endFrame();
        s = game.qa();
        maxSpeed = Math.max(maxSpeed, s.speed); maxSlip = Math.max(maxSlip, s.slip); if (s.slip > .12) slideFrames++; if (s.slip > .30) heavySlideFrames++;
        if (s.position < lastPos) overtakes++; lastPos = s.position; minPos = Math.min(minPos, s.position);
      }
    } finally { input.clear(); }
    return { finished: s.state !== 'racing', place: s.finishPlace, time: s.elapsed, bestLap: s.bestLap, wallHits: s.wallHits, maxSpeed, maxSlip, slideFrames, heavySlideFrames, overtakes, bestPosition: minPos, ticks };
  }, brakeForCorners);
  const braking = await race(true);
  await page.screenshot({ path: path.join(OUT_DIR, 'race-finish.png') });
  await page.evaluate(() => window.arcadeQA.poolQa().start());
  const flatOut = await race(false);
  report.braking = braking; report.flatOut = flatOut;
  console.log(JSON.stringify(report));
  check('Braking driver finishes the 3-lap race', braking.finished && braking.place >= 1, `place=${braking.place} time=${braking.time?.toFixed(1)}`);
  check('Car reaches racing speed on the straights', braking.maxSpeed > 28, `max=${braking.maxSpeed.toFixed(1)}`);
  check('Overtakes happen in traffic', braking.overtakes >= 1, `overtakes=${braking.overtakes}`);
  check('Driving flat out into bends causes slides', flatOut.heavySlideFrames > braking.heavySlideFrames && flatOut.maxSlip > braking.maxSlip * 1.5, `heavy flat=${flatOut.heavySlideFrames} braking=${braking.heavySlideFrames}, maxSlip ${flatOut.maxSlip.toFixed(2)} vs ${braking.maxSlip.toFixed(2)}`);
  check('Braking for corners is faster or cleaner than flat out', braking.wallHits < flatOut.wallHits || (flatOut.finished && braking.time < flatOut.time), `walls ${braking.wallHits} vs ${flatOut.wallHits}, time ${braking.time.toFixed(1)} vs ${flatOut.time.toFixed(1)}`);
  check('No page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
  await context.close();
} finally { await browser.close(); server.close(); }
await fs.writeFile(path.join(OUT_DIR, 'report.json'), JSON.stringify({ report, errors }, null, 2));
process.exit(failed ? 1 : 0);

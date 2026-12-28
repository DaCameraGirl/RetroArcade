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

const OUT_DIR = path.join(process.cwd(), 'qa', 'pool-physics');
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
const deg = r => r * 180 / Math.PI;
try {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, recordVideo: process.env.CI ? undefined : { dir: path.join(OUT_DIR, 'videos'), size: { width: 1280, height: 720 } } });
  const page = await context.newPage();
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(baseUrl, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.arcadeQA && !document.querySelector('#boot-start').disabled, undefined, { timeout: 60000 });
  await page.evaluate(() => window.arcadeQA.start());
  await page.waitForFunction(() => window.arcadeQA.state().mode === 'lobby', undefined, { timeout: 60000 });
  await page.evaluate(() => window.arcadeQA.enter('neon-pool'));
  await page.waitForFunction(() => window.arcadeQA.state().game?.id === 'neon-pool', undefined, { timeout: 60000 });
  await page.locator('[data-m="practice"]').click();
  await page.waitForFunction(() => window.arcadeQA.state().game.state === 'playing');
  const T = await page.evaluate(() => window.arcadeQA.poolQa().qaTable());
  const g = () => page.evaluate(() => window.arcadeQA.state().game);
  const settle = async () => {
    await page.waitForFunction(() => window.arcadeQA.state().game?.state === 'playing', undefined, { timeout: 60000 }).catch(() => {});
    await page.waitForFunction(() => window.arcadeQA.poolQa().qaVel().every(b => Math.hypot(b.vx, b.vz) < 1e-6), undefined, { timeout: 60000 });
    await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
  };
  const clearTable = async keep => page.evaluate(([keep]) => { const q = window.arcadeQA.poolQa(); for (let i = 1; i <= 15; i++) if (!keep.includes(i)) q.qaPlaceBall(i, 0, 0, false); }, [keep]);
  const place = (id, x, z) => page.evaluate(([id, x, z]) => window.arcadeQA.poolQa().qaPlaceBall(id, x, z, true), [id, x, z]);
  const aim = (a, p) => page.evaluate(([a, p]) => window.arcadeQA.poolQa().qaAim(a, p), [a, p]);
  const SLOW = process.env.CI ? 4 : 1;
  const tapSpace = async () => {
    await page.keyboard.down('Space');
    await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
    await page.keyboard.up('Space');
  };
  const fire = async () => {
    const n = (await g()).shotsFired;
    await tapSpace();
    await page.waitForFunction(n => window.arcadeQA.state().game.shotsFired !== n, n, { timeout: 15000 * SLOW });
    // Wait for the 0.28s cue pull-back animation to launch the cue ball before settle() checks velocities.
    await page.waitForFunction(() => window.arcadeQA.poolQa().qaVel().some(b => Math.hypot(b.vx, b.vz) > .05), undefined, { timeout: 15000 * SLOW }).catch(() => {});
  };
  const angleTo = (fx, fz, tx, tz) => Math.atan2(-(tx - fx), -(tz - fz));
  // Sample velocities right after contact.
  const watchContact = () => page.evaluate(() => new Promise(res => { const q = window.arcadeQA.poolQa(); let n = 0; const f = () => { const v = q.qaVel(); const ob = v.find(b => b.id === 1); if ((ob && Math.hypot(ob.vx, ob.vz) > .05) || n++ > 600) { requestAnimationFrame(() => res(q.qaVel())); return; } requestAnimationFrame(f); }; f(); }));

  // 1. Straight-in shot to a corner pocket.
  const [cpx, cpz] = T.pockets.reduce((a, b) => (b[0] < 0 && b[1] < 0 ? b : a));
  await clearTable([1]);
  await place(1, cpx + .55, cpz + .55); await place(0, cpx + 1.35, cpz + 1.35);
  await aim(angleTo(cpx + 1.35, cpz + 1.35, cpx + .55, cpz + .55), .55);
  await fire(); await settle();
  let s = await g();
  check('Straight-in shot pockets the object ball', !s.balls.find(b => b.id === 1).active);

  // 2. 30-degree cut: object ball follows the ghost-ball line; stun cue ball leaves at about 90 degrees.
  await clearTable([1]);
  await place(1, 0, -.4); await place(0, 0, .9);
  const cutDir = Math.PI / 6; // object path direction from vertical
  const gx = 0 + Math.sin(cutDir) * 2 * T.R, gz = -.4 + Math.cos(cutDir) * 2 * T.R; // ghost ball behind object, object travels toward -sin,-cos
  await aim(angleTo(0, .9, gx, gz), .5);
  s = await g();
  check('Tangent (cue-ball deflection) guide is shown on a cut', s.tangentGuide === true);
  await page.screenshot({ path: path.join(OUT_DIR, 'cut-shot-guides.png') });
  await fire();
  const v = await watchContact();
  const ob = v.find(b => b.id === 1), cb = v.find(b => b.id === 0);
  const obAng = deg(Math.atan2(-ob.vx, -ob.vz)), expected = deg(Math.atan2(-(0 - gx), -(-.4 - gz)));
  check('Object ball leaves along the line of centres', Math.abs(obAng - expected) < 6, `got ${obAng.toFixed(1)} expected ${expected.toFixed(1)}`);
  const sep = deg(Math.acos((ob.vx * cb.vx + ob.vz * cb.vz) / (Math.hypot(ob.vx, ob.vz) * Math.hypot(cb.vx, cb.vz) || 1)));
  check('Stun cut separates the balls by about 90 degrees', sep > 75 && sep < 105, `sep=${sep.toFixed(1)}`);
  await settle();

  // 3. Cushion: a firm hit into the short rail rebounds slower and rolls to a stop.
  await clearTable([]);
  await place(0, .3, 0);
  await aim(0, .8); // toward -Z rail
  await fire();
  const rail = await page.evaluate(() => new Promise(res => { const q = window.arcadeQA.poolQa(); let pre = 0, post = 0, n = 0; const f = () => { const c = q.qaVel()[0]; if (c.vz < 0) pre = Math.max(pre, -c.vz); else if (c.vz > 0 && !post) post = c.vz; if (post || n++ > 900) return res({ pre, post }); requestAnimationFrame(f); }; f(); }));
  check('Cushion rebound loses speed', rail.post > 0 && rail.post < rail.pre * .92, `in≈${rail.pre.toFixed(2)} out=${rail.post.toFixed(2)}`);
  const t0 = Date.now(); await settle();
  check('Cue ball rolls out and stops', true, `stopped after ${(Date.now() - t0) / 1000}s`);

  // 4. Practice sequence on a full rack: aim each shot with ghost-ball geometry and play 10 shots.
  await page.evaluate(() => window.arcadeQA.poolQa().restart()); await page.waitForTimeout(500);
  await page.locator('[data-m="practice"]').click().catch(() => {});
  await settle();
  let pocketedTotal = 0;
  for (let shot = 0; shot < 10; shot++) {
    s = await g();
    if (s.ballInHand) { await tapSpace(); await page.waitForFunction(() => !window.arcadeQA.state().game.ballInHand, undefined, { timeout: 15000 * SLOW }); s = await g(); }
    const cue = s.balls[0];
    let best = null;
    for (const b of s.balls.filter(b => b.id && b.active)) for (const [px, pz] of T.pockets) {
      const dx = px - b.x, dz = pz - b.z, d = Math.hypot(dx, dz);
      const gx = b.x - dx / d * 2 * T.R, gz = b.z - dz / d * 2 * T.R;
      const cx = gx - cue.x, cz = gz - cue.z, cd = Math.hypot(cx, cz);
      const cut = (cx * dx + cz * dz) / (cd * d);
      const score = cut * 3 - (cd + d) * .2;
      if (cut > .5 && (!best || score > best.score)) best = { score, a: angleTo(cue.x, cue.z, gx, gz), p: Math.min(.95, .45 + (cd + d) * .07) };
    }
    if (!best) break;
    const before = s.balls.filter(b => b.active && b.id).length;
    await aim(best.a, best.p); await fire(); await settle();
    s = await g();
    const after = s.balls.filter(b => b.active && b.id).length;
    // Pocketing the 8-ball in practice auto re-racks all 15 balls; count the 8-ball rather than subtracting -7.
    pocketedTotal += after > before && s.shotsFired === 0 ? 1 : Math.max(0, before - after);
  }
  await page.screenshot({ path: path.join(OUT_DIR, 'practice-after-10.png') });
  check('Ten aimed practice shots pocket balls', pocketedTotal >= 3, `pocketed=${pocketedTotal}`);
  check('No page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
  await context.close();
} finally { await browser.close(); server.close(); }
await fs.writeFile(path.join(OUT_DIR, 'report.json'), JSON.stringify({ report, errors }, null, 2));
process.exit(failed ? 1 : 0);

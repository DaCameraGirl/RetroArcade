// Avatar visibility check across games with on-screen participants.
//
//   node tools/check-game-avatars.mjs <out-dir> [--phone] [game-id ...]
//
// Enters each game, starts a round (clicking a "vs bot" mode where offered),
// moves the pointer around the play area, and samples every named participant
// (player, opponent, bowler, golfer and so on): whether it is visible and
// whether its head is inside the camera view. Screenshots are saved per game.
import { createServer } from 'node:http';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { chromium } from 'playwright';

const args = process.argv.slice(2);
const phone = args.includes('--phone');
const rest = args.filter(a => !a.startsWith('--'));
const out = resolve(rest[0] || 'qa/avatar-visibility');
const games = rest.slice(1).length ? rest.slice(1) : ['neon-air-hockey', 'neon-pong', 'neon-pool', 'neon-shuffleboard', 'neon-bowling', 'neon-hoops', 'royal-greens-golf', 'grand-slam-tennis', 'skee-roll-blitz', 'target-gallery'];
await mkdir(out, { recursive: true });

const root = resolve('.');
const mime = { '.html': 'text/html', '.css': 'text/css', '.js': 'application/javascript', '.json': 'application/json', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.hdr': 'application/octet-stream' };
const server = createServer(async (req, res) => {
  const { pathname } = new URL(req.url, 'http://localhost');
  const file = resolve(root, '.' + decodeURIComponent(pathname) + (pathname.endsWith('/') ? 'index.html' : ''));
  try {
    if (!file.startsWith(root + sep)) throw new Error('outside');
    res.writeHead(200, { 'Content-Type': mime[extname(file)] || 'application/octet-stream' });
    res.end(await readFile(file));
  } catch { res.writeHead(404).end(); }
});
await new Promise(ok => server.listen(0, '127.0.0.1', ok));
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const context = await browser.newContext(phone
  ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }
  : { viewport: { width: 1280, height: 760 } });
const page = await context.newPage();
const errors = [];
page.on('pageerror', e => errors.push(e.message));
await page.goto(`http://127.0.0.1:${server.address().port}/arcade/?qa=1`, { timeout: 120_000 });
await page.locator('#boot-start:not([disabled])').click({ timeout: 120_000 });
await page.waitForFunction(() => window.arcadeQA?.state().mode === 'lobby' && window.arcadeQA.state().modelReady, null, { timeout: 120_000 });

const sample = () => page.evaluate(() => {
  const qa = window.arcadeQA, scene = qa.scene(), T = qa.three;
  const found = [];
  scene.traverse(o => {
    if (!/player|participant|golfer|bowler|opponent|slider|shooter|server/i.test(o.name || '')) return;
    let skinned = false; o.traverse(c => { if (c.isSkinnedMesh) skinned = true; });
    if (!skinned) return;
    let visible = true; for (let p = o; p; p = p.parent) if (!p.visible) visible = false;
    const head = o.getObjectByName('Head') || o.getObjectByName('mixamorig:Head') || o;
    const camera = qa.camera(); camera.updateMatrixWorld();
    const v = head.getWorldPosition(new T.Vector3()).project(camera);
    const inView = v.z < 1 && Math.abs(v.x) <= 1.02 && Math.abs(v.y) <= 1.02;
    found.push({ name: o.name, visible, inView });
  });
  return found;
});

const report = { profile: phone ? 'phone' : 'desktop', games: {} };
for (const id of games) {
  await page.evaluate(g => window.arcadeQA.enter(g), id);
  try { await page.waitForFunction(() => window.arcadeQA.state().mode === 'playing', null, { timeout: 60_000 }); }
  catch { report.games[id] = { error: 'could not enter' }; continue; }
  await page.waitForTimeout(2500);
  const bot = page.locator('[data-mode="bot"]:visible').first();
  if (await bot.count()) await bot.click().catch(() => {});
  await page.waitForTimeout(1500);
  const vp = page.viewportSize();
  const samples = [];
  for (let i = 0; i < 14; i++) {
    // Sweep the pointer from the near end to the centre line and side to side.
    const fx = .3 + .4 * ((i % 4) / 3), fy = .78 - .4 * ((i % 7) / 6);
    await page.mouse.move(vp.width * fx, vp.height * fy, { steps: 4 });
    await page.waitForTimeout(350);
    samples.push(await sample());
    if (i === 3 || i === 10) await page.screenshot({ path: resolve(out, `${id}-${phone ? 'phone' : 'desktop'}-${i}.png`) });
  }
  const names = [...new Set(samples.flat().map(p => p.name))];
  report.games[id] = Object.fromEntries(names.map(n => {
    const seen = samples.map(s => s.find(p => p.name === n));
    return [n, { samples: seen.length, present: seen.filter(Boolean).length, visible: seen.filter(p => p?.visible).length, inView: seen.filter(p => p?.visible && p.inView).length }];
  }));
  console.log(id, JSON.stringify(report.games[id]));
  await page.evaluate(() => window.arcadeQA.exit());
  await page.waitForFunction(() => window.arcadeQA.state().mode === 'lobby', null, { timeout: 60_000 }).catch(() => {});
  await page.waitForTimeout(1000);
}
report.errors = errors.slice(0, 10);
await writeFile(resolve(out, `report-${phone ? 'phone' : 'desktop'}.json`), JSON.stringify(report, null, 2));
console.log('errors:', errors.length, errors.slice(0, 3));
await browser.close();
server.close();

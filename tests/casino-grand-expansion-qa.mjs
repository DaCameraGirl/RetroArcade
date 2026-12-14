// Grand casino expansion regression and development-footage capture.
// Verifies the luxury environment, the animated slot cabinets, croupier and
// avatar interaction, and a real slot round on virtual credits. Records the
// walkthrough as WebM when ARCADE_QA_VIDEO=1 (smooth marketing footage comes
// from tools/capture-casino-footage.mjs, which steps a virtual clock).
import { createRequire } from 'node:module';
import http from 'node:http';
import fs from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';

const { chromium } = createRequire(import.meta.url)('playwright');
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.glb': 'model/gltf-binary', '.hdr': 'application/octet-stream',
  '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.ttf': 'font/ttf', '.svg': 'image/svg+xml',
};
const root = process.cwd();
const server = http.createServer(async (req, res) => {
  const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
  let filePath = path.join(root, urlPath);
  if (urlPath.endsWith('/')) filePath = path.join(filePath, 'index.html');
  try {
    const data = await fs.readFile(filePath);
    res.writeHead(200, { 'Content-Type': MIME[path.extname(filePath).toLowerCase()] || 'application/octet-stream' });
    res.end(data);
  } catch {
    res.writeHead(404); res.end('Not found');
  }
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const base = process.env.ARCADE_PREVIEW || `http://127.0.0.1:${server.address().port}`;
const outDir = path.resolve(process.env.ARCADE_QA_EVIDENCE || 'qa/grand-casino-expansion');
const preset = process.env.ARCADE_QA_PRESET || 'Low';
const recordVideo = process.env.ARCADE_QA_VIDEO === '1';
await fs.mkdir(path.join(outDir, recordVideo ? 'videos' : ''), { recursive: true });

const chromePath = process.env.ARCADE_CHROME || (process.platform === 'win32' && existsSync('C:/Program Files/Google/Chrome/Application/chrome.exe') ? 'C:/Program Files/Google/Chrome/Application/chrome.exe' : undefined);
const browser = await chromium.launch({ executablePath: chromePath, headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const context = await browser.newContext({
  viewport: { width: 1280, height: 720 },
  ...(recordVideo ? { recordVideo: { dir: path.join(outDir, 'videos'), size: { width: 1280, height: 720 } } } : {}),
});
const page = await context.newPage();
await page.addInitScript(p => {
  localStorage.setItem('retroarcade3d_v1', JSON.stringify({ settings: { preset: p, muted: true, cam: 'third' } }));
  localStorage.removeItem('retroarcade3d_lounge_v1');
}, preset);

const errors = [], external = [];
page.on('pageerror', e => errors.push('pageerror: ' + e.message));
page.on('console', m => { if (m.type() === 'error' && !m.text().startsWith('Failed to load resource')) errors.push('console: ' + m.text()); });
page.on('request', r => { const u = r.url(); if (!u.startsWith(base) && !u.startsWith('data:') && !u.startsWith('blob:') && !u.includes('cheetah-pulse')) external.push(u); });

const qa = (fn, arg) => page.evaluate(fn, arg);
const shot = name => page.screenshot({ path: path.join(outDir, name + '.png') });
const frames = n => qa(n => new Promise(r => { const step = () => (--n ? requestAnimationFrame(step) : r()); requestAnimationFrame(step); }), n);
async function glide(from, to, ms, steps = 12) {
  for (let i = 0; i <= steps; i++) {
    const t = i / steps, e = t * t * (3 - 2 * t);
    const v = from.map((a, k) => a + (to[k] - a) * e);
    await qa(v => window.loungeQA.view(...v), v);
    await page.waitForTimeout(ms / steps);
  }
}

const report = { preset, target: process.env.ARCADE_PREVIEW || "local", checks: {} };
try {
  await page.goto(`${base}/arcade/lounge.html?qa=1`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.loungeQA && !document.querySelector('#lounge-start').disabled, undefined, { timeout: 120_000 });
  await page.click('#lounge-start');
  await page.waitForFunction(() => window.loungeQA.state().mode === 'walk' && window.loungeQA.state().modelReady, undefined, { timeout: 120_000 });
  await page.waitForFunction(() => window.loungeQA.state().staff.length >= 3, undefined, { timeout: 120_000 });

  // 1. Environment and finishes.
  const lux = await qa(() => window.loungeQA.luxury());
  assert.equal(lux.environment, true, 'casino reflection environment is bound to the scene');
  assert.ok(lux.chandeliers >= 4, 'crystal chandeliers in the atrium, salon and slot lounge');
  assert.ok(lux.coffered >= 2, 'coffered ceilings in the atrium and slot lounge');
  for (const name of ['Grand Slot Lounge', 'Card & Table Salon', 'Poker Salon', 'The Grand Bar', 'Exotic Slot Salon']) assert.ok(lux.plaques.includes(name), 'plaque ' + name);
  assert.ok(lux.slots.length === 21, 'all 21 cabinet slots present (12 lounge/atrium + 9 exotic salon): ' + lux.slots.length);
  assert.ok(lux.slots.every(s => s.animated && s.bulbs >= 30), 'every cabinet has a topper animation and a bulb marquee');
  report.checks.environment = { chandeliers: lux.chandeliers, coffered: lux.coffered, plaques: lux.plaques };

  // 2. Every topper moves over rendered frames.
  await frames(4);
  const later = await qa(() => window.loungeQA.luxury());
  const moving = lux.slots.map((s, i) => ({ id: s.id, moved: Math.abs(s.signature - later.slots[i].signature) > 1e-4 }));
  assert.ok(moving.every(m => m.moved), 'topper animation advanced on every cabinet: ' + JSON.stringify(moving));
  report.checks.toppersAnimated = moving.map(m => m.id);

  // Cinematic footage: entrance, atrium, slot lounge and table salon.
  await glide([0, 1.7, 10.6, 0, 1.6, 0], [0, 2.6, 3, 0, 3.2, -6], 2600);
  await shot('01-atrium');
  await glide([0, 2.6, 3, 0, 3.2, -6], [-8.5, 1.8, 1.2, -18.9, 2.1, 0], 2600);
  await glide([-8.5, 1.8, 1.2, -18.9, 2.1, 0], [-15.6, 1.75, -.4, -18.9, 2.4, -2.8], 2400);
  await shot('02-slot-lounge');
  await glide([-15.6, 1.75, -.4, -18.9, 2.4, -2.8], [-15.6, 1.75, .4, -18.9, 2.4, 5.9], 2600);
  await shot('03-dragon-cosmic-toppers');
  await glide([-15.6, 1.75, .4, -18.9, 2.4, 5.9], [3.6, 2.1, -2.2, 7.9, 1.2, 4.2], 3000);
  await shot('04-table-salon');
  await glide([3.6, 2.1, -2.2, 7.9, 1.2, 4.2], [0, 1.8, -6.6, 0, 1.6, -11.2], 2400);
  await shot('05-grand-bar');
  await qa(() => window.loungeQA.view());

  // 3. Slot round on virtual credits with the cabinet reacting.
  await qa(() => window.loungeQA.enter('dragon'));
  await page.waitForSelector('.lounge-slot [data-a=spin]');
  const before = await qa(() => window.loungeQA.state().game.bank.credits);
  const idleLights = (await qa(() => window.loungeQA.luxury())).slots.find(s => s.id === 'dragon').lit.join();
  await page.click('.lounge-slot [data-a=spin]');
  await page.waitForTimeout(250);
  const spinState = await qa(() => window.loungeQA.state().game);
  assert.equal(spinState.busy, true, 'spin in progress');
  // The chase pattern repeats every six bulbs, so one sample can land on the
  // idle phase by chance; watch the bulbs for a moment while the reels spin.
  let spinLights = idleLights;
  for (let sample = 0; sample < 8 && spinLights === idleLights; sample++) {
    if (sample) await page.waitForTimeout(90);
    spinLights = (await qa(() => window.loungeQA.luxury())).slots.find(s => s.id === 'dragon').lit.join();
  }
  assert.notEqual(spinLights, idleLights, 'marquee bulbs chase during the spin');
  await shot('06-dragon-spin');
  await page.waitForFunction(() => !window.loungeQA.state().game.busy, undefined, { timeout: 30_000 });
  const settled = await qa(() => window.loungeQA.state().game);
  assert.equal(settled.bank.credits, before - 25 + settled.lastWin, 'wager deducted and any win credited once');
  await page.waitForTimeout(900);
  await shot('07-dragon-settled');
  report.checks.slotRound = { before, after: settled.bank.credits, wager: 25, win: settled.lastWin, result: settled.lastResult };
  await qa(() => window.loungeQA.leave());

  // 4. Croupier greets a seated guest and turns toward them; the avatar reaches to the felt.
  await page.waitForFunction(() => window.loungeQA.state().staff.some(m => m.name === 'Croupier:roulette'), undefined, { timeout: 60_000 });
  const yaw0 = (await qa(() => window.loungeQA.state().staff)).find(m => m.name === 'Croupier:roulette').yaw;
  await qa(() => window.loungeQA.enter('roulette'));
  await page.waitForTimeout(120);
  const greeting = (await qa(() => window.loungeQA.state().staff)).find(m => m.name === 'Croupier:roulette');
  assert.equal(greeting.greeting, true, 'roulette croupier greets the seated guest');
  await page.waitForSelector('.roulette-cell');
  await page.locator('.roulette-cell').nth(17).click();
  assert.equal(await qa(() => window.loungeQA.reaching()), true, 'avatar reaches to the felt when placing a chip');
  await page.waitForTimeout(1200);
  const yaw1 = (await qa(() => window.loungeQA.state().staff)).find(m => m.name === 'Croupier:roulette').yaw;
  // The guest sits across the felt on the -x side, so facing them is yaw -π/2.
  assert.ok(Math.abs(yaw1 + Math.PI / 2) < .1, 'croupier faces the seated guest');
  const bartender = async () => (await qa(() => window.loungeQA.state().staff)).find(m => m.name === 'Bartender')?.yaw;
  const b0 = await bartender();
  await page.waitForTimeout(1500); await frames(3);
  const b1 = await bartender();
  assert.ok(b0 !== undefined && Math.abs(b1 - b0) > .002, 'bartender looks around the bar');
  report.checks.staff = { greeted: true, yawBefore: yaw0, yawAfter: yaw1, avatarReach: true, staff: (await qa(() => window.loungeQA.state().staff)).map(m => m.name) };
  await qa(() => window.loungeQA.leave());

  // 5. Closing shot: the seated avatar view of the atrium toward the exit.
  await glide([0, 2.6, -4, 0, 1.6, 6], [0, 1.9, 6.5, 0, 2.2, 12], 2200);
  await frames(2);
  await shot('08-arcade-doorway');
  await qa(() => window.loungeQA.view());

  assert.deepEqual(errors, [], 'no page errors');
  assert.deepEqual(external, [], 'no external requests');
  report.errors = errors; report.external = external; report.pass = true;
} catch (error) {
  report.pass = false; report.failure = String(error?.stack || error); report.errors = errors;
  process.exitCode = 1;
} finally {
  const video = recordVideo ? page.video() : null;
  await context.close();
  if (video) {
    const target = path.join(outDir, 'videos', 'grand-casino-walkthrough.webm');
    await fs.rm(target, { force: true });
    await fs.rename(await video.path(), target).catch(() => {});
    report.video = path.relative(root, target).replaceAll('\\', '/');
  }
  await fs.writeFile(path.join(outDir, 'grand-casino-expansion-report.json'), JSON.stringify(report, null, 2) + '\n');
  console.log(JSON.stringify(report, null, 2));
  await browser.close();
  server.close();
}

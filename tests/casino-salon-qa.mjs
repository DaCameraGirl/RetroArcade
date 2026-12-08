// Grand Salon slots: browser regression (desktop + phone emulation, Low preset).
// Verifies the three new cabinets are placed and animated, every feature plays in
// the real page with exact credit accounting, repeated presses cannot double-charge,
// a stored round is recovered once after a reload, and the phone layout fits.
// Phone checks are emulation only; they are not physical-device evidence.
import { createRequire } from 'node:module';
import http from 'node:http';
import fs from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';

const { chromium } = createRequire(import.meta.url)('playwright');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.glb': 'model/gltf-binary', '.hdr': 'application/octet-stream', '.jpg': 'image/jpeg',
  '.png': 'image/png', '.webp': 'image/webp', '.ttf': 'font/ttf', '.svg': 'image/svg+xml' };
const root = process.cwd();
const server = http.createServer(async (req, res) => {
  const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
  let filePath = path.join(root, urlPath);
  if (urlPath.endsWith('/')) filePath = path.join(filePath, 'index.html');
  try { const data = await fs.readFile(filePath); res.writeHead(200, { 'Content-Type': MIME[path.extname(filePath).toLowerCase()] || 'application/octet-stream' }); res.end(data); }
  catch { res.writeHead(404); res.end('Not found'); }
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const base = process.env.ARCADE_PREVIEW || `http://127.0.0.1:${server.address().port}`;
const outDir = path.resolve(process.env.ARCADE_QA_EVIDENCE || 'qa/grand-salon');
await fs.mkdir(outDir, { recursive: true });
const chromePath = process.env.ARCADE_CHROME || (process.platform === 'win32' && existsSync('C:/Program Files/Google/Chrome/Application/chrome.exe') ? 'C:/Program Files/Google/Chrome/Application/chrome.exe' : undefined);
const browser = await chromium.launch({ executablePath: chromePath, headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const report = { target: process.env.ARCADE_PREVIEW || 'local', preset: 'Low', checks: {} };

async function open(context, bankSeed) {
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error' && !m.text().startsWith('Failed to load resource')) errors.push('console: ' + m.text()); });
  await page.addInitScript(seed => {
    if (sessionStorage.getItem('salon-qa-seeded')) return;
    sessionStorage.setItem('salon-qa-seeded', '1');
    localStorage.setItem('retroarcade3d_v1', JSON.stringify({ settings: { preset: 'Low', muted: true, cam: 'third' } }));
    if (seed) localStorage.setItem('retroarcade3d_lounge_v1', JSON.stringify(seed)); else localStorage.removeItem('retroarcade3d_lounge_v1');
  }, bankSeed || null);
  await page.goto(`${base}/arcade/lounge.html?qa=1`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.loungeQA && !document.querySelector('#lounge-start').disabled, undefined, { timeout: 120_000 });
  return { page, errors };
}
const qa = (page, fn, arg) => page.evaluate(fn, arg);

// Find a generator seed whose first round on `id` has the wanted feature, using the page's own rules module.
async function forceFeature(page, id, bet, want) {
  const seed = await qa(page, async ([id, bet, want]) => {
    const { playRound } = await import('/arcade/js/lounge/salon-slots.js');
    const make = s => () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
    for (let s = 1; s < 400000; s++) {
      const r = playRound(id, bet, make(s));
      if (want === 'cascade' ? r.steps?.length >= 3 && r.win > 0 : r.feature === want) return s;
    }
    return -1;
  }, [id, bet, want]);
  assert.ok(seed > 0, `seed for ${id} ${want}`);
  await qa(page, s => { let x = s; window.loungeQA.salonRng = () => ((x = (x * 1664525 + 1013904223) >>> 0) / 4294967296); }, seed);
  return seed;
}

try {
  // ---------------- Desktop ----------------
  const desktop = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const { page, errors } = await open(desktop);
  await page.click('#lounge-start');
  await page.waitForFunction(() => window.loungeQA.state().mode === 'walk', undefined, { timeout: 120_000 });

  // 1. Three cabinets placed in the slot lounge, classic nine untouched, toppers animate.
  const salon0 = await qa(page, () => window.loungeQA.salon());
  assert.deepEqual(salon0.map(s => s.id), ['aurora', 'lantern', 'carousel']);
  assert.ok(salon0.every(s => s.screen && s.position[0] < -11 && s.position[0] > -21), 'cabinets stand in the slot lounge');
  assert.equal((await qa(page, () => window.loungeQA.luxury())).slots.length, 9, 'classic nine slots preserved');
  await page.waitForTimeout(600);
  const salon1 = await qa(page, () => window.loungeQA.salon());
  assert.ok(salon1.every((s, i) => Math.abs(s.signature - salon0[i].signature) > 1e-4), 'every salon topper animates');
  await qa(page, () => window.loungeQA.view(-14.4, 1.75, 2.6, -14.4, 1.9, 7.5));
  await page.waitForTimeout(500);
  await page.screenshot({ path: path.join(outDir, 'salon-row.png') });
  await qa(page, () => window.loungeQA.view());
  report.checks.cabinets = salon1.map(s => ({ id: s.id, position: s.position }));

  // 2. Directory seats the guest at each machine; play its signature feature.
  const plays = {};
  for (const [id, want] of [['aurora', 'cascade'], ['lantern', 'hold'], ['carousel', 'wheel']]) {
    await page.locator('#lounge-directory-btn').click();
    await page.locator(`[data-lounge-station=${id}]`).click();
    await page.waitForSelector('.lounge-salon canvas');
    const g0 = await qa(page, () => window.loungeQA.state().game);
    assert.equal(g0.active, id);
    const bet = g0.salon.bet;
    await forceFeature(page, id, bet, want);
    const before = g0.bank.credits;
    await page.click('.lounge-salon [data-a=spin]');
    const during = await qa(page, () => window.loungeQA.state().game);
    assert.equal(during.salon.busy, true, 'round in progress');
    assert.equal(during.bank.credits, before - bet, 'wager deducted once');
    await qa(page, () => window.loungeQA.leave());
    assert.equal(await qa(page, () => window.loungeQA.state().mode), 'seated', 'cannot stand mid-round');
    // Wait into the feature, capture it, then let it finish naturally.
    const featureAt = want === 'wheel' ? 'wheel' : want === 'hold' ? 'respin' : 'fall';
    await page.waitForFunction(() => window.loungeQA.state().game.salon.elapsed > 900, undefined, { timeout: 20_000 });
    if (id === 'carousel') {
      const w0 = (await qa(page, () => window.loungeQA.salon())).find(s => s.id === 'carousel').wheel;
      await page.waitForFunction(w0 => {
        const s = window.loungeQA.salon().find(x => x.id === 'carousel');
        return Math.abs(s.wheel - w0) > 1;
      }, w0, { timeout: 30_000 });
      plays.carouselWheelTurned = true;
    }
    await page.waitForTimeout(want === 'hold' ? 2600 : 1200);
    await page.screenshot({ path: path.join(outDir, `salon-${id}-${featureAt}.png`) });
    await page.waitForFunction(() => !window.loungeQA.state().game.salon.busy, undefined, { timeout: 60_000 });
    const after = await qa(page, () => window.loungeQA.state().game);
    assert.equal(after.salon.settled, true);
    assert.equal(after.salon.feature, want === 'cascade' ? 'cascade' : want);
    assert.equal(after.bank.credits, before - bet + after.salon.win, 'feature win credited exactly once');
    assert.equal(after.bank.pendingSpin, null, 'no pending round left behind');
    plays[id] = { feature: after.salon.feature, bet, win: after.salon.win, before, after: after.bank.credits };
    await page.waitForTimeout(400);
    await page.screenshot({ path: path.join(outDir, `salon-${id}-result.png`) });
    await qa(page, () => { delete window.loungeQA.salonRng; });

    // 3. Rapid repeated presses: first spins, second skips; only one wager is taken.
    const c0 = (await qa(page, () => window.loungeQA.state().game)).bank.credits;
    await page.click('.lounge-salon [data-a=spin]');
    await page.click('.lounge-salon [data-a=spin]');
    await page.waitForFunction(() => !window.loungeQA.state().game.salon.busy, undefined, { timeout: 10_000 });
    const quick = await qa(page, () => window.loungeQA.state().game);
    assert.equal(quick.bank.credits, c0 - bet + quick.salon.win, 'skip settles the same round; no double charge');
    await qa(page, () => window.loungeQA.leave());
    assert.equal(await qa(page, () => window.loungeQA.state().mode), 'walk', 'stand up after the round');
  }
  report.checks.desktopPlays = plays;
  assert.deepEqual(errors, [], 'no desktop page errors');
  await desktop.close();

  // ---------------- Phone emulation + recovery ----------------
  const phone = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const seeded = { credits: 1000, jackpot: 5000, pendingSpin: { id: 'lantern', salon: true, wager: 20, win: 140 }, pendingRoulette: null, earnedBonuses: {} };
  const { page: p2, errors: e2 } = await open(phone, seeded);
  await p2.waitForFunction(() => window.loungeQA.state().game.bank.credits === 1140, undefined, { timeout: 10_000 });
  await p2.reload({ waitUntil: 'domcontentloaded' });
  await p2.waitForFunction(() => !!window.loungeQA && !document.querySelector('#lounge-start').disabled, undefined, { timeout: 120_000 });
  assert.equal((await qa(p2, () => window.loungeQA.state().game)).bank.credits, 1140, 'recovered round paid once, not again on reload');
  report.checks.recovery = { stored: 140, credits: 1140 };
  await p2.locator('#lounge-start').tap();
  await p2.waitForFunction(() => window.loungeQA.state().mode === 'walk', undefined, { timeout: 120_000 });
  await p2.locator('#lounge-directory-btn').tap();
  await p2.locator('[data-lounge-station=carousel]').tap();
  await p2.waitForSelector('.lounge-salon canvas');
  const fit = await qa(p2, () => {
    const box = s => document.querySelector(s).getBoundingClientRect();
    const spin = box('.lounge-salon [data-a=spin]');
    return { overflow: document.querySelector('#lounge-play').scrollWidth - innerWidth, canvas: box('.salon-screen canvas').width, spinH: spin.height,
      buttons: [...document.querySelectorAll('.lounge-salon .salon-buttons button')].map(b => Math.round(b.getBoundingClientRect().height)) };
  });
  assert.ok(fit.overflow <= 1, 'no horizontal overflow on phone: ' + fit.overflow);
  assert.ok(fit.canvas >= 340, 'reel screen uses the phone width');
  assert.ok(fit.buttons.every(h => h >= 44), 'touch targets at least 44px: ' + fit.buttons);
  const before = (await qa(p2, () => window.loungeQA.state().game)).bank.credits;
  await p2.locator('.lounge-salon [data-a=spin]').tap();
  await p2.waitForFunction(() => !window.loungeQA.state().game.salon.busy, undefined, { timeout: 60_000 });
  const g = await qa(p2, () => window.loungeQA.state().game);
  assert.equal(g.bank.credits, before - g.salon.bet + g.salon.win);
  await p2.screenshot({ path: path.join(outDir, 'salon-phone.png') });
  report.checks.phone = { ...fit, spin: { before, after: g.bank.credits, win: g.salon.win }, note: 'Playwright emulation, not a physical device' };
  assert.deepEqual(e2, [], 'no phone page errors');
  await phone.close();
  report.pass = true;
} catch (error) {
  report.pass = false; report.failure = String(error?.stack || error);
  process.exitCode = 1;
} finally {
  await fs.writeFile(path.join(outDir, 'grand-salon-report.json'), JSON.stringify(report, null, 2) + '\n');
  console.log(JSON.stringify(report, null, 2));
  await browser.close();
  server.close();
}

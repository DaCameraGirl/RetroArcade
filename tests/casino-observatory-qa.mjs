// The Observatory (casino east wing): browser regression on the Low preset, desktop and phone emulation.
// Checks the wing and its archway (walk-through and blocked walls), the directory, and plays
// Grand Hold'em (deal → call and deal → fold), Grand Craps (bets, rolls through a point) and the
// Starfall Peg Board (a drop replayed on the panel and the 3D board, skip, rapid double press)
// with real clicks. Every round's credits are checked exactly against the page's own rules
// modules. A saved, unfinished Hold'em hand and chips on the craps felt survive a reload and settle
// once. Screenshots go to the evidence folder. Phone checks are emulation, not physical devices.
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
const outDir = path.resolve(process.env.ARCADE_QA_EVIDENCE || 'qa/observatory');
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
    if (sessionStorage.getItem('obs-qa-seeded')) return;
    sessionStorage.setItem('obs-qa-seeded', '1');
    localStorage.setItem('retroarcade3d_v1', JSON.stringify({ settings: { preset: 'Low', muted: true, cam: 'third' } }));
    if (seed) localStorage.setItem('retroarcade3d_lounge_v1', JSON.stringify(seed)); else localStorage.removeItem('retroarcade3d_lounge_v1');
  }, bankSeed || null);
  await page.goto(`${base}/arcade/lounge.html?qa=1`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.loungeQA && !document.querySelector('#lounge-start').disabled, undefined, { timeout: 120_000 });
  await page.click('#lounge-start');
  await page.waitForFunction(() => window.loungeQA.state().mode === 'walk', undefined, { timeout: 60_000 });
  return { page, errors };
}
const qa = (page, fn, arg) => page.evaluate(fn, arg);
const game = page => qa(page, () => window.loungeQA.state().game);
const idle = (page, timeout = 30_000) => page.waitForFunction(() => !window.loungeQA.state().game.busy, undefined, { timeout });
const shot = (page, name) => page.screenshot({ path: path.join(outDir, name + '.png') });
const press = (page, action) => page.click(`.obs-panel [data-a="${action}"]`);
// Card index from text such as 'A♥' (suit-major, as in holdem.js).
const cardIndex = t => '♠♥♦♣'.indexOf(t.slice(-1)) * 13 + ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'].indexOf(t.slice(0, -1));

try {
  // ---------------- Desktop ----------------
  const desktop = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const { page, errors } = await open(desktop);

  // The wing, its plaque, stations and the directory.
  const wing = await qa(page, () => {
    const lux = window.loungeQA.luxury();
    const names = []; document.querySelectorAll('[data-lounge-station]').forEach(b => names.push(b.dataset.loungeStation));
    const sections = [...document.querySelectorAll('#lounge-directory h3')].map(h => h.textContent);
    return { plaques: lux.plaques, directory: names, sections };
  });
  assert.ok(wing.plaques.includes('The Observatory'), 'Observatory plaque');
  for (const id of ['holdem', 'craps', 'starfall']) assert.ok(wing.directory.includes(id), 'directory lists ' + id);
  assert.ok(wing.sections.includes('The Observatory'));

  // Walking: through the archway into the wing; the wall beside it blocks. Software rendering runs
  // at a few frames per second, so find the key that walks toward +x, then hold it until arrival.
  const pos = () => qa(page, () => window.loungeQA.state().position);
  const place = async (x, z) => { await qa(page, ([x, z]) => window.loungeQA.teleport(x, z), [x, z]); await page.waitForTimeout(300); };
  // Yaw only changes with mouse look, so each key's walking direction is fixed: pick the most
  // eastward key and aim its path through the middle of the arch.
  const { yaw } = await qa(page, () => window.loungeQA.state().look);
  const dirs = { KeyW: [-Math.sin(yaw), -Math.cos(yaw)], KeyS: [Math.sin(yaw), Math.cos(yaw)], KeyD: [Math.cos(yaw), -Math.sin(yaw)], KeyA: [-Math.cos(yaw), Math.sin(yaw)] };
  const [eastKey, [ex, ez]] = Object.entries(dirs).sort((a, b) => b[1][0] - a[1][0])[0];
  const slope = ez / ex;
  const holdEast = async (x, z, until, ms) => {
    await place(x, z);
    await page.keyboard.down(eastKey);
    const end = Date.now() + ms;
    let p = await pos();
    while (Date.now() < end && !until(p)) { await page.waitForTimeout(250); p = await pos(); }
    await page.keyboard.up(eastKey);
    return p[0];
  };
  const throughArch = await holdEast(9.2, -slope * 2.2, p => p[0] > 12.5, 30_000);
  // Beside the arch, on the side the guest slides away from: the wall must hold.
  const atWall = await holdEast(9.2, (slope < 0 ? -1 : 1) * 5.6, () => false, 6000);
  await qa(page, () => window.loungeQA.teleport(14.5, 0));
  await qa(page, () => window.loungeQA.view(12.2, 2.6, 0, 20, 1.2, 0));
  await page.waitForTimeout(900);
  await shot(page, 'observatory-wing');
  await qa(page, () => window.loungeQA.view());
  report.checks.wing = { ...wing, throughArch: +throughArch.toFixed(2), atWall: +atWall.toFixed(2) };

  // ---- Grand Hold'em: deal and call ----
  await qa(page, () => window.loungeQA.enter('holdem'));
  await page.waitForSelector('.obs-panel[data-obs=holdem]');
  await press(page, 'ante-10');
  let g = await game(page);
  const start = g.bank.credits;
  await press(page, 'holdem-deal');
  g = await game(page);
  assert.equal(g.bank.credits, start - 10, 'ante taken');
  assert.ok(g.special.holdem.pending?.phase === 'decide' && g.special.holdem.pending.deck.length === 9, 'hand saved at the decision');
  assert.equal(await page.locator('.obs-holdem img[data-card=board]').count(), 3, 'flop shown');
  const leaveBlocked = await qa(page, () => { window.loungeQA.leave(); return window.loungeQA.state().mode; });
  assert.equal(leaveBlocked, 'seated', 'cannot leave with a hand waiting');
  await shot(page, 'observatory-holdem-decision');
  const deck = g.special.holdem.pending.deck;
  const expected = await qa(page, async deck => (await import('/arcade/js/lounge/holdem.js')).resolve(deck, 10, true).paid, deck);
  await press(page, 'holdem-call');
  await page.waitForTimeout(200);
  const mid = await game(page);
  assert.equal(mid.bank.credits, start - 30 + expected, 'call settled in the same save');
  assert.equal(mid.shownCredits, start - 30, 'meter holds the win back during the reveal');
  await idle(page);
  g = await game(page);
  assert.equal(g.bank.credits, start - 30 + expected, 'Hold\'em call paid exactly once');
  assert.equal(g.shownCredits, g.bank.credits, 'meter shows the full balance after the reveal');
  assert.equal(g.special.holdem.pending, null);
  assert.equal(await page.locator('.obs-holdem img[data-card=board]').count(), 5, 'turn and river revealed');
  await shot(page, 'observatory-holdem-showdown');
  // Deal and fold.
  const beforeFold = g.bank.credits;
  await press(page, 'holdem-deal');
  await press(page, 'holdem-fold');
  g = await game(page);
  assert.equal(g.bank.credits, beforeFold - 10, 'fold loses only the ante');
  report.checks.holdem = { call: { paid: expected, outcome: g.special.holdem.last?.outcome }, fold: { after: g.bank.credits } };
  await qa(page, () => window.loungeQA.leave());

  // ---- Grand Craps ----
  await qa(page, () => window.loungeQA.enter('craps'));
  await page.waitForSelector('.obs-panel[data-obs=craps]');
  await press(page, 'chip-10');
  const crapsStart = (await game(page)).bank.credits;
  await press(page, 'craps-pass');
  await press(page, 'craps-field');
  g = await game(page);
  assert.equal(g.bank.credits, crapsStart - 20, 'chips leave the balance when placed');
  assert.deepEqual(g.special.craps.table.bets, { pass: 10, field: 10 });
  await shot(page, 'observatory-craps-bets');
  const rolls = [];
  let point = 0;
  for (let i = 0; i < 12; i++) {
    const before = await game(page);
    if (!Object.keys(before.special.craps.table.bets).length) break;
    const tableBefore = before.special.craps.table;
    await press(page, 'craps-roll');
    await page.waitForTimeout(250);
    if (i === 0) await shot(page, 'observatory-craps-rolling');
    await idle(page);
    const after = await game(page);
    const last = after.special.craps.last;
    const replay = await qa(page, async ([t, d]) => (await import('/arcade/js/lounge/craps.js')).roll(t, d), [tableBefore, last.dice]);
    assert.equal(after.bank.credits, before.bank.credits + replay.paid, 'roll paid exactly what the rules say');
    assert.deepEqual(after.special.craps.table.bets, replay.table.bets, 'table matches the rules after the roll');
    rolls.push({ dice: last.dice, event: last.event, paid: last.paid, point: after.special.craps.table.point });
    if (after.special.craps.table.point) point = after.special.craps.table.point;
    if (point && !Object.keys(after.special.craps.table.bets).includes('field') && i < 11) { await press(page, 'craps-field'); }
    if (rolls.length >= 6) break;
  }
  assert.ok(rolls.length >= 1);
  await shot(page, 'observatory-craps-result');
  report.checks.craps = { rolls };
  // Chips on the felt survive a reload.
  if (!Object.keys((await game(page)).special.craps.table.bets).length) { await press(page, 'craps-field'); }
  const feltBefore = (await game(page)).special.craps.table;
  await qa(page, () => window.loungeQA.leave());

  // ---- Starfall ----
  await qa(page, () => window.loungeQA.enter('starfall'));
  await page.waitForSelector('.obs-panel[data-obs=starfall]');
  await press(page, 'level-supernova');
  await press(page, 'sbet-10');
  const sfStart = (await game(page)).bank.credits;
  await press(page, 'starfall-drop');
  await page.waitForFunction(() => {
    const g = window.loungeQA.state().game;
    return g.special.busy && g.special.ball[1] < 2.55;
  }, undefined, { timeout: 5000 });
  const flying = await game(page);
  assert.ok(flying.special.busy, 'star in flight');
  const drop = flying.special.starfall.drop;
  assert.equal(drop.pocket, drop.steps.reduce((a, b) => a + b, 0));
  const pays = await qa(page, async () => (await import('/arcade/js/lounge/starfall.js')).LEVELS.supernova.pays);
  assert.equal(drop.win, Math.floor(10 * pays[drop.pocket] + 1e-9), 'win matches the pocket');
  assert.equal(flying.bank.credits, sfStart - 10 + drop.win, 'drop settled in one save');
  assert.ok(flying.special.ball[1] < 2.55, 'the 3D star has left the top of the board: y = ' + flying.special.ball[1]);
  await shot(page, 'observatory-starfall-flight');
  await idle(page, 20_000);
  g = await game(page);
  assert.equal(g.bank.credits, sfStart - 10 + drop.win, 'Starfall paid once');
  await shot(page, 'observatory-starfall-landed');
  // Rapid double press: the second press only skips.
  const before2 = g.bank.credits;
  await qa(page, () => { const b = document.querySelector('.obs-panel [data-a=starfall-drop]'); b.click(); document.querySelector('.obs-panel [data-a=starfall-drop]').click(); });
  await idle(page, 5000);
  g = await game(page);
  assert.equal(g.bank.credits, before2 - 10 + g.special.starfall.drop.win, 'double press took one wager');
  report.checks.starfall = { first: { pocket: drop.pocket, win: drop.win }, doublePress: { win: g.special.starfall.drop.win } };
  await qa(page, () => window.loungeQA.leave());
  // Resort navigation: walk-to-room buttons in the casino directory, and links to the arcade's wings.
  await page.locator('#lounge-directory-btn').click();
  const links = await qa(page, () => ({
    rooms: [...document.querySelectorAll('[data-lounge-area]')].map(b => b.dataset.loungeArea),
    resort: [...document.querySelectorAll('[data-resort-area]')].map(a => a.getAttribute('href')),
  }));
  assert.ok(links.rooms.includes('casino-observatory') && links.rooms.includes('casino-exotic') && links.rooms.length >= 6, 'casino rooms listed including observatory and exotic salon');
  assert.ok(links.resort.some(h => h.startsWith('./?') && h.includes('area=bowling')), 'bowling alley linked from the casino');
  await page.locator('[data-lounge-area=casino-salon]').click();
  const atSalon = await qa(page, () => window.loungeQA.state().position);
  assert.ok(atSalon[0] < -11 && atSalon[2] > 4, 'walked to the Grand Salon: ' + atSalon);
  report.checks.navigation = { rooms: links.rooms, resort: links.resort, atSalon };
  assert.deepEqual(errors, [], 'no desktop page errors');

  // Reload: chips on the felt are still there and the balance is unchanged.
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.loungeQA, undefined, { timeout: 120_000 });
  const reloaded = await qa(page, () => window.loungeQA.state().game.bank);
  assert.deepEqual(reloaded.special.craps.bets, feltBefore.bets, 'craps chips survive a reload');
  assert.equal(reloaded.special.craps.point, feltBefore.point);
  assert.equal(reloaded.credits, g.bank.credits, 'balance survives a reload');
  await page.close();
  // Arrival in the arcade from the casino's link: ./?area=bowling places the guest in the bowling wing.
  const arcade = await desktop.newPage();
  const arcadeErrors = [];
  arcade.on('pageerror', e => arcadeErrors.push(e.message));
  await arcade.goto(`${base}/arcade/?qa=1&area=bowling`, { waitUntil: 'domcontentloaded', timeout: 120_000 });
  await arcade.waitForFunction(() => !!window.arcadeQA && !document.querySelector('#boot-start').disabled, undefined, { timeout: 180_000 });
  await arcade.click('#boot-start');
  await arcade.waitForFunction(() => window.arcadeQA.state().mode === 'lobby', undefined, { timeout: 60_000 });
  const arrived = await arcade.evaluate(() => window.arcadeQA.state().lobbyPosition);
  assert.ok(arrived[2] < -11 && arrived[0] < 0, 'arrived in the bowling wing: ' + arrived);
  await arcade.locator('#resort-btn').click();
  const casinoLinks = await arcade.evaluate(() => [...document.querySelectorAll('[data-area]')].map(a => a.getAttribute('href')));
  assert.ok(casinoLinks.some(h => h.startsWith('lounge.html?') && h.includes('area=casino-observatory')), 'arcade map links into the Observatory');
  await arcade.screenshot({ path: path.join(outDir, 'resort-map-casino-rooms.png') });
  assert.deepEqual(arcadeErrors, [], 'no arcade page errors');
  report.checks.navigation.arcadeArrival = arrived;
  report.checks.navigation.casinoLinks = casinoLinks;
  await desktop.close();

  // ---------------- Phone: saved Hold'em hand resumes and settles once ----------------
  const phone = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, reducedMotion: 'reduce' });
  // Guest A♥ 9♥ makes a heart flush; the dealer's pair of kings qualifies: 10 + 20 + 20 + 20 = 70 back on a 10 ante.
  const savedDeck = ['A♥', '9♥', 'K♠', 'K♣', '2♥', '5♥', 'J♥', '3♦', '8♣'].map(cardIndex);
  const seed = { credits: 990, jackpot: 5000, pendingSpin: null, pendingRoulette: null, earnedBonuses: {},
    special: { holdem: { id: 'hdqa', ante: 10, deck: savedDeck, phase: 'decide' }, craps: { point: 0, bets: { field: 25 }, rolls: 0 } } };
  const { page: p2, errors: e2 } = await open(phone, seed);
  let pg = await game(p2);
  assert.equal(pg.bank.credits, 990, 'saved hand does not settle on its own');
  assert.equal(pg.bank.special.holdem?.id, 'hdqa', 'saved hand restored');
  await qa(p2, () => window.loungeQA.enter('holdem'));
  await p2.waitForSelector('.obs-panel [data-a=holdem-call]');
  await shot(p2, 'observatory-phone-holdem-resume');
  await p2.locator('.obs-panel [data-a=holdem-call]').tap();
  await idle(p2);
  pg = await game(p2);
  assert.equal(pg.bank.credits, 990 - 20 + 70, 'resumed hand paid exactly once');
  assert.equal(pg.special.holdem.last.outcome, 'win');
  // Reload again: nothing is paid twice.
  await p2.reload({ waitUntil: 'domcontentloaded' });
  await p2.waitForFunction(() => !!window.loungeQA, undefined, { timeout: 120_000 });
  assert.equal((await qa(p2, () => window.loungeQA.state().game.bank.credits)), 1040, 'no second payment after reload');
  await p2.click('#lounge-start');
  await p2.waitForFunction(() => window.loungeQA.state().mode === 'walk', undefined, { timeout: 60_000 });
  const fits = {};
  for (const id of ['holdem', 'craps', 'starfall']) {
    await qa(p2, id => window.loungeQA.enter(id), id);
    await p2.waitForSelector(`.obs-panel[data-obs=${id}]`);
    fits[id] = await qa(p2, () => {
      const panel = document.querySelector('.obs-panel').getBoundingClientRect();
      const buttons = [...document.querySelectorAll('.obs-panel .obs-buttons button')].map(b => b.getBoundingClientRect());
      return { width: Math.round(panel.width), overflow: document.documentElement.scrollWidth > innerWidth || panel.right > innerWidth + 1,
        minButton: Math.round(Math.min(...buttons.map(b => b.height))) };
    });
    assert.ok(!fits[id].overflow, id + ' panel fits the phone width');
    assert.ok(fits[id].minButton >= 44, id + ' buttons are at least 44 px tall');
    await shot(p2, `observatory-phone-${id}`);
    if (id === 'starfall') {
      const s0 = (await game(p2)).bank.credits;
      await p2.locator('.obs-panel [data-a=starfall-drop]').tap();
      await idle(p2, 10_000);
      const s1 = await game(p2);
      assert.equal(s1.bank.credits, s0 - s1.special.starfall.bet + s1.special.starfall.drop.win, 'phone drop settled once (reduced motion)');
    }
    await qa(p2, () => window.loungeQA.leave());
  }
  report.checks.phone = { resumedHand: { before: 990, after: 1040 }, fits, note: 'Playwright emulation with reduced motion, not a physical device' };
  assert.deepEqual(e2, [], 'no phone page errors');
  await phone.close();
  report.pass = true;
} catch (error) {
  report.pass = false; report.failure = String(error?.stack || error);
  process.exitCode = 1;
} finally {
  await fs.writeFile(path.join(outDir, 'observatory-report.json'), JSON.stringify(report, null, 2) + '\n');
  console.log(JSON.stringify(report, null, 2));
  await browser.close();
  server.close();
}

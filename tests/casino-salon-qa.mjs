// Grand Salon slots: browser regression (desktop + phone emulation, Low preset).
// Verifies the three cabinets (upper displays, three-ring wheel) are placed and animated; plays
// every bonus sequence in the real page, passing its gates with real clicks (voyage launch, chest
// picks, wheel pulls); checks exact credit accounting, the pinned ticket/wild round, the rules
// panels, that repeated presses cannot double-charge, that a stored round is recovered once after a
// reload, reduced effects, and the phone layout. Screenshots of every stage go to the evidence folder.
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

// Find a generator seed whose first round on `id` matches `want`, using the page's own rules module.
async function forceFeature(page, id, bet, want) {
  const seed = await qa(page, async ([id, bet, want]) => {
    const { playRound } = await import('/arcade/js/lounge/salon-slots.js');
    const make = s => () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
    for (let s = 1; s < 400000; s++) {
      const r = playRound(id, bet, make(s));
      const ok = want === 'cascade' ? r.feature === 'cascade' && r.steps.length >= 3
        : want === 'voyage' ? r.feature === 'voyage' && r.voyage.awarded <= 12 && r.voyage.stars >= 4
        : want === 'ladder' ? r.feature === 'wheel' && r.chain.length >= 2
        : want === 'chamber' ? r.feature === 'chamber' && r.chamber.picks.length >= 5
        : r.feature === want;
      if (ok) return s;
    }
    return -1;
  }, [id, bet, want]);
  assert.ok(seed > 0, `seed for ${id} ${want}`);
  await qa(page, s => { let x = s; window.loungeQA.salonRng = () => ((x = (x * 1664525 + 1013904223) >>> 0) / 4294967296); }, seed);
  return seed;
}
const game = page => qa(page, () => window.loungeQA.state().game);
const salonQA = page => qa(page, () => window.loungeQA.state().game.salon);
const waitSalon = (page, test, arg, timeout = 30_000) => page.waitForFunction(([src, arg]) => new Function('s', 'arg', 'return ' + src)(window.loungeQA.state().game.salon, arg), [test, arg], { timeout });
// Freeze the round's presentation clock for the screenshot: on software rendering a capture can take
// seconds, long enough for short stages (respins, the wheel landing) to pass unobserved.
async function shot(page, name) {
  await page.evaluate(() => { if (window.loungeQA) window.loungeQA.salonFreeze = true; });
  try { await page.screenshot({ path: path.join(outDir, name + '.png') }); }
  finally {
    // Let two frames run so the loop takes up the stall before anything reads the stage.
    await page.evaluate(() => new Promise(r => { if (window.loungeQA) window.loungeQA.salonFreeze = false; requestAnimationFrame(() => requestAnimationFrame(r)); }));
  }
}

// Play one forced round to the end, driving every gate with a real click, and check settlement.
async function playFeature(page, id, want, plays) {
  const g0 = await game(page);
  const bet = g0.salon.bet, before = g0.bank.credits;
  await forceFeature(page, id, bet, want);
  // Hold gates open: on software rendering a screenshot can outlast the 9 s automatic pass.
  await qa(page, () => { window.loungeQA.salonHoldGates = true; });
  await page.click('.lounge-salon [data-a=spin]');
  const during = await game(page);
  assert.equal(during.salon.busy, true, 'round in progress');
  assert.equal(during.bank.credits, before - bet, 'wager deducted once');
  assert.ok(during.bank.pendingSpin && during.bank.pendingSpin.win === during.salon.win, 'decided round stored at wager time');
  await qa(page, () => window.loungeQA.leave());
  assert.equal(await qa(page, () => window.loungeQA.state().mode), 'seated', 'cannot stand mid-round');
  const log = { gates: [], stages: new Set(), shots: [] };
  const deadline = Date.now() + 240_000;
  let captured = new Set();
  for (;;) {
    assert.ok(Date.now() < deadline, `${id} ${want} finished in time`);
    const s = await salonQA(page);
    if (!s.busy) break;
    if (s.stage) log.stages.add(s.segment);
    // Capture each distinct bonus stage once, part-way in.
    const key = s.segment;
    const wanted = { comets: 'comets', warp: null, drop: s.stage ? 'voyage' : null, constellation: 'constellation', respin: 'court', chest: 'chamber-open',
      tickets: 'tickets', rspin: 'ride', rwins: 'ride-win', wheelLand: 'wheel-3d', holdIntro: 'hold-intro', voyageEnd: 'voyage-total', courtEnd: 'court-total' }[key];
    if ((key === 'wheelSpin' || key === 'wheelLand') && !log.wheelView) {
      // Read the stage, the DOM and the cabinet in one evaluation, so a slow frame cannot race it.
      // Read the stage, the DOM and the cabinet together just after a frame has painted, so the
      // DOM and the clock agree; sample a few frames in case one lands on a stage boundary.
      let view;
      for (let k = 0; k < 6; k++) {
        view = await qa(page, () => new Promise(r => requestAnimationFrame(() => setTimeout(() => r({ segment: window.loungeQA.state().game.salon.segment, see3d: !!document.querySelector('.lounge-salon.salon-see3d'),
          canvasHidden: getComputedStyle(document.querySelector('.salon-screen')).display === 'none',
          cabinet: window.loungeQA.salon().find(x => x.id === 'carousel'), camera: window.loungeQA.camera() }), 0))));
        if (!(view.segment === 'wheelSpin' || view.segment === 'wheelLand') || (view.see3d && view.canvasHidden && view.cabinet.shot === 'topper')) break;
      }
      if (view.segment === 'wheelSpin' || view.segment === 'wheelLand') {
        assert.ok(view.see3d && view.canvasHidden, 'wheel stage steps aside for the 3D wheel');
        assert.equal(view.cabinet.shot, 'topper', 'camera frames the topper wheel');
        log.wheelView = view;
      }
    }
    if (wanted && !captured.has(wanted) && s.elapsed > 0) {
      captured.add(wanted);
      await page.waitForTimeout(wanted === 'court' ? 900 : 350);
      await shot(page, `salon-${id}-${wanted}`); log.shots.push(wanted);
    }
    if (s.gate) {
      log.gates.push(s.gate.kind);
      if (!captured.has('gate-' + s.gate.kind)) { captured.add('gate-' + s.gate.kind); await shot(page, `salon-${id}-gate-${s.gate.kind}`); }
      if (s.gate.kind === 'pick') {
        // Open the chests the guest taps, in order: 7, 2, 10, 0, ... (never one already open).
        const order = [7, 2, 10, 0, 5, 11, 3, 8, 1, 9, 4, 6];
        const pick = order.find(i => !s.choices.includes(i));
        await page.click(`.lounge-salon [data-a=chest-${pick}]`);
        await waitSalon(page, 's.choices.includes(arg)', pick, 5000);
      } else if (s.gate.kind === 'launch') {
        await page.click('.lounge-salon [data-a=salon-canvas]');
      } else {
        await page.click('.lounge-salon [data-a=spin]');
      }
      await waitSalon(page, '!s.gate || s.gatesDone > arg', s.gatesDone, 5000);
      continue;
    }
    await page.waitForTimeout(200);
  }
  const after = await game(page);
  assert.equal(after.salon.settled, true);
  assert.equal(after.salon.feature, want === 'ladder' ? 'wheel' : want);
  assert.equal(after.bank.credits, before - bet + after.salon.win, 'feature win credited exactly once');
  assert.equal(after.bank.pendingSpin, null, 'no pending round left behind');
  assert.equal(after.salon.gatesDone, after.salon.gates, 'every gate passed');
  await page.waitForTimeout(500);
  await shot(page, `salon-${id}-${want}-result`);
  await qa(page, () => { delete window.loungeQA.salonRng; delete window.loungeQA.salonHoldGates; });
  assert.equal(log.gates.length, after.salon.gates, 'the guest passed every gate by hand');
  plays[`${id}:${want}`] = { bet, win: after.salon.win, before, after: after.bank.credits, gates: log.gates, stages: [...log.stages], screenshots: log.shots, choices: after.salon.choices, chain: after.salon.chain, wheelView: log.wheelView };
  return plays[`${id}:${want}`];
}

try {
  // ---------------- Desktop ----------------
  const desktop = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const { page, errors } = await open(desktop);
  await page.click('#lounge-start');
  await page.waitForFunction(() => window.loungeQA.state().mode === 'walk', undefined, { timeout: 120_000 });

  // 1. Three cabinets placed in the slot lounge, classic nine untouched, displays animate.
  const salon0 = await qa(page, () => window.loungeQA.salon());
  assert.deepEqual(salon0.map(s => s.id), ['aurora', 'lantern', 'carousel']);
  assert.ok(salon0.every(s => s.screen && s.position[0] < -11 && s.position[0] > -21), 'cabinets stand in the slot lounge');
  assert.deepEqual(salon0.map(s => s.upper), [true, true, false], 'Aurora and Lantern carry upper displays');
  assert.ok(salon0[2].rings.every(r => r !== null), 'carousel wheel has three rings');
  assert.equal((await qa(page, () => window.loungeQA.luxury())).slots.length, 21, 'all 21 cabinet slots preserved (plus 3 Grand Salon = 24 total)');
  await page.waitForTimeout(600);
  const salon1 = await qa(page, () => window.loungeQA.salon());
  assert.ok(salon1.every((s, i) => Math.abs(s.signature - salon0[i].signature) > 1e-4), 'every salon cabinet animates');
  await qa(page, () => window.loungeQA.view(-14.4, 2.1, 3.4, -14.4, 2.3, 7.5));
  await page.waitForTimeout(600);
  await shot(page, 'salon-row');
  await qa(page, () => window.loungeQA.view(-12.3, 2.6, 5.0, -12.3, 2.9, 7.6));
  await page.waitForTimeout(400);
  await shot(page, 'salon-carousel-cabinet');
  await qa(page, () => window.loungeQA.view());
  report.checks.cabinets = salon1.map(s => ({ id: s.id, position: s.position, upper: s.upper }));

  // 2. Seat at each machine; play every bonus sequence through its gates.
  const plays = {};
  const FEATURES = { aurora: ['cascade', 'voyage'], lantern: ['hold', 'chamber'], carousel: ['ladder', 'ride'] };
  for (const id of ['aurora', 'lantern', 'carousel']) {
    await page.locator('#lounge-directory-btn').click();
    await page.locator(`[data-lounge-station=${id}]`).click();
    await page.waitForSelector('.lounge-salon canvas');
    const g0 = await game(page);
    assert.equal(g0.active, id);
    assert.ok(g0.salon.canvas[0] > 200, 'screen canvas sized');
    await page.waitForTimeout(400);
    await shot(page, `salon-${id}-seated`);
    for (const want of FEATURES[id]) await playFeature(page, id, want, plays);
    if (id === 'aurora') assert.ok(plays['aurora:voyage'].gates.includes('launch') && plays['aurora:voyage'].stages.some(s => s === 'warp' || s === 'drop'), 'voyage launched and staged');
    if (id === 'lantern') {
      const ch = plays['lantern:chamber'];
      assert.ok(ch.gates.length >= 5 && ch.gates.every(k => k === 'pick') && ch.choices.length === ch.gates.length, 'one pick per chest, each chosen by the guest');
      assert.deepEqual(ch.choices.slice(0, 3), [7, 2, 10], 'the chests the guest chose were the ones opened');
      assert.ok(plays['lantern:hold'].stages.includes('respin'), 'hold & spin court staged');
    }
    if (id === 'carousel') {
      assert.ok(plays['carousel:ladder'].chain.length >= 2 && plays['carousel:ladder'].gates.filter(k => k === 'pull').length === plays['carousel:ladder'].chain.length, 'one pull per wheel');
      assert.ok(plays['carousel:ladder'].wheelView?.see3d, 'the 3D wheel stage was shown');
      assert.ok(plays['carousel:ride'].stages.includes('rspin'), 'carousel ride staged');
      const rings = (await qa(page, () => window.loungeQA.salon())).find(s => s.id === 'carousel').rings;
      assert.ok(rings.some(r => Math.abs(r) > .1), 'the physical wheel rings turned');
    }

    // In-machine rules: readable paytable, feature instructions and the practice-credit note.
    await page.click('.lounge-salon [data-a=salon-rules]');
    const rules = await qa(page, () => {
      const el = document.querySelector('.lounge-salon .salon-rules');
      return { rows: [...el.querySelectorAll('tbody tr')].map(r => [...r.children].map(c => c.textContent)), cols: el.querySelectorAll('thead th').length, caption: el.querySelector('caption').textContent,
        items: [...el.querySelectorAll('li')].map(li => li.textContent), text: el.textContent, fits: el.scrollWidth <= el.clientWidth + 1 };
    });
    const bet = (await game(page)).salon.bet;
    assert.ok(rules.rows.length >= 6 && rules.rows.every(r => r.length === rules.cols), 'paytable lists each symbol with every pay column');
    assert.equal(rules.cols, id === 'aurora' ? 6 : 4);
    assert.ok(rules.caption.includes(String(bet)), 'paytable states the current bet');
    assert.ok(rules.items.length >= 4, 'feature instructions listed');
    assert.match(rules.text, /Practice credits only\. They have no cash value/);
    assert.match(rules.text, /Maximum win per spin/);
    assert.ok(rules.fits, 'rules panel has no sideways scroll');
    if (id === 'carousel') assert.ok(rules.items.some(t => t.includes('TICKET on that reel stays')));
    if (id === 'lantern') assert.ok(rules.items.some(t => t.includes('decided when you spin')));
    await shot(page, `salon-${id}-rules`);
    await page.click('.lounge-salon [data-a=salon-rules]');
    plays[id + ':rules'] = { symbols: rules.rows.length, columns: rules.cols, features: rules.items.length };

    if (id === 'carousel') {
      // Pinned ticket/wild round (see tests/salon-carousel-ticket-regression.mjs): the centre reel
      // shows RIBBON / CHIME / WILD / CLOVER / TICKET and pays 22 at a 20-credit bet, not the old 27.
      const g = await game(page);
      assert.equal(g.salon.bet, 20);
      const lens = await qa(page, async () => (await import('/arcade/js/lounge/salon-slots.js')).MACHINES.carousel.strips.map(s => s.length));
      const stops = [0, 2, 29, 19, 0];
      await qa(page, values => { let i = 0; window.loungeQA.salonRng = () => values[i++] ?? 0; }, stops.map((s, r) => (s + .5) / lens[r]));
      const p0 = g.bank.credits;
      await page.click('.lounge-salon [data-a=spin]');
      // The win stage lasts about a second of wall time; on a slow runner one
      // frame can step past it, so a later stage also counts as reached.
      await waitSalon(page, "s.segment === 'wins' || s.segment === 'result' || !s.busy", null, 30_000);
      await page.waitForTimeout(300);
      await shot(page, 'salon-carousel-ticket-wild');
      await waitSalon(page, '!s.busy', null, 60_000);
      const pinned = await game(page);
      assert.deepEqual(pinned.salon.grid[2], ['RIBBON', 'CHIME', 'WILD', 'CLOVER', 'TICKET'], 'pinned round reproduced in the page');
      assert.equal(pinned.salon.win, 22, 'ticket under an expanding wild does not pay as a wild');
      assert.equal(pinned.bank.credits, p0 - 20 + 22, 'pinned round settled once');
      plays.carouselTicketWild = { win: 22, oldWin: 27, before: p0, after: pinned.bank.credits };
      await qa(page, () => { delete window.loungeQA.salonRng; });
    }

    // 3. Rapid repeated presses: first spins, second skips (passing any gates); one wager only.
    const c0 = (await game(page)).bank.credits;
    // Both presses land in the same task through the real click handler; separate Playwright clicks
    // can be far enough apart on software rendering that a quick round settles in between.
    const pressed = await qa(page, () => {
      const press = () => document.querySelector('.lounge-salon [data-a=spin]').click();
      press(); const busyAfterFirst = window.loungeQA.state().game.salon.busy; press();
      return { busyAfterFirst, credits: window.loungeQA.state().game.bank.credits };
    });
    assert.ok(pressed.busyAfterFirst, 'first press starts the round');
    await waitSalon(page, '!s.busy', null, 15_000);
    const quick = await game(page);
    assert.equal(quick.bank.credits, c0 - quick.salon.bet + quick.salon.win, 'skip settles the same round; no double charge');
    await qa(page, () => window.loungeQA.leave());
    assert.equal(await qa(page, () => window.loungeQA.state().mode), 'walk', 'stand up after the round');
  }
  report.checks.desktopPlays = plays;
  assert.deepEqual(errors, [], 'no desktop page errors');
  await desktop.close();

  // ---------------- Phone emulation + recovery + reduced effects ----------------
  const phone = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, reducedMotion: 'reduce' });
  const seeded = { credits: 1000, jackpot: 5000, pendingSpin: { id: 'lantern', salon: true, wager: 20, win: 140 }, pendingRoulette: null, earnedBonuses: {} };
  const { page: p2, errors: e2 } = await open(phone, seeded);
  await p2.waitForFunction(() => window.loungeQA.state().game.bank.credits === 1140, undefined, { timeout: 10_000 });
  await p2.reload({ waitUntil: 'domcontentloaded' });
  await p2.waitForFunction(() => !!window.loungeQA && !document.querySelector('#lounge-start').disabled, undefined, { timeout: 120_000 });
  assert.equal((await game(p2)).bank.credits, 1140, 'recovered round paid once, not again on reload');
  report.checks.recovery = { stored: 140, credits: 1140 };
  await p2.locator('#lounge-start').tap();
  await p2.waitForFunction(() => window.loungeQA.state().mode === 'walk', undefined, { timeout: 120_000 });
  const phoneFits = {};
  for (const id of ['aurora', 'lantern', 'carousel']) {
    await p2.locator('#lounge-directory-btn').tap();
    await p2.locator(`[data-lounge-station=${id}]`).tap();
    await p2.waitForSelector('.lounge-salon canvas');
    const fit = await qa(p2, () => {
      const box = s => document.querySelector(s).getBoundingClientRect();
      return { overflow: document.querySelector('#lounge-play').scrollWidth - innerWidth, canvas: Math.round(box('.salon-screen canvas').width), canvasH: Math.round(box('.salon-screen canvas').height),
        buttons: [...document.querySelectorAll('.lounge-salon .salon-buttons button')].map(b => Math.round(b.getBoundingClientRect().height)) };
    });
    assert.ok(fit.overflow <= 1, `${id}: no horizontal overflow on phone: ${fit.overflow}`);
    assert.ok(fit.canvas >= (id === 'aurora' ? 300 : 340), `${id}: screen uses the phone width (${fit.canvas})`);
    assert.ok(fit.buttons.every(h => h >= 44), `${id}: touch targets at least 44px: ${fit.buttons}`);
    assert.equal((await salonQA(p2)).reduced, true, 'reduced effects honoured');
    await shot(p2, `salon-phone-${id}`);
    phoneFits[id] = fit;
    if (id !== 'carousel') { await qa(p2, () => window.loungeQA.leave()); }
  }
  // A wheel bonus on the phone: the stage bar keeps its gate button reachable.
  const bet = (await salonQA(p2)).bet;
  const before = (await game(p2)).bank.credits;
  await forceFeature(p2, 'carousel', bet, 'ladder');
  await p2.locator('.lounge-salon [data-a=spin]').tap();
  await waitSalon(p2, "s.gate && s.gate.kind === 'pull'", null, 30_000);
  const gateBtn = await qa(p2, () => { const b = document.querySelector('.lounge-salon [data-a=spin]').getBoundingClientRect(); return { h: b.height, bottom: b.bottom, vh: innerHeight }; });
  assert.ok(gateBtn.h >= 44 && gateBtn.bottom <= gateBtn.vh, 'gate button reachable on phone');
  await shot(p2, 'salon-phone-carousel-gate');
  await p2.locator('.lounge-salon [data-a=spin]').tap();
  await waitSalon(p2, '!s.busy', null, 90_000);
  const g = await game(p2);
  assert.equal(g.bank.credits, before - g.salon.bet + g.salon.win, 'phone wheel round settled once');
  assert.ok(g.salon.chain.length >= 2 && g.salon.gatesDone === g.salon.gates, 'later wheel pulls passed on their own (automatic pass after 9 s)');
  await shot(p2, 'salon-phone-carousel-result');
  report.checks.phone = { fits: phoneFits, gateButton: gateBtn, spin: { before, after: g.bank.credits, win: g.salon.win }, note: 'Playwright emulation with reduced motion, not a physical device' };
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

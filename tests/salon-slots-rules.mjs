// Grand Salon slot rules: deterministic rule checks plus a Monte Carlo return check.
// Pure Node (no browser), so it is safe to run while the machine is short on memory.
// SALON_SPINS overrides the Monte Carlo length (default 400,000 spins per machine).
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

// The repository package is CommonJS; the browser module is ES, so load it as such.
const source = await readFile(new URL('../arcade/js/lounge/salon-slots.js', import.meta.url), 'utf8');
const S = await import('data:text/javascript;base64,' + Buffer.from(source).toString('base64'));
const { MACHINES, LINES, WILD, AURORA_LADDER, VOYAGE_LADDER, VOYAGE_SPINS, VOYAGE_RETRIGGER, VOYAGE_MAX, CONSTELLATION_STARS, CONSTELLATION_X,
  LANTERN_GRAND_X, CHESTS, WHEELS, RIDE_SPINS, evaluateClusters, evaluateLines, evaluateWays, playRound, windowAt, cellId, validPendingWin, paytable, PRACTICE_NOTE } = S;

const seeded = seed => { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); };
const counts = {};

// Shapes: 6×5, 5×4 and 3-4-5-4-3; strips built from the weights.
assert.deepEqual(MACHINES.aurora.rows, [5, 5, 5, 5, 5, 5]);
assert.deepEqual(MACHINES.lantern.rows, [4, 4, 4, 4, 4]);
assert.deepEqual(MACHINES.carousel.rows, [3, 4, 5, 4, 3]);
for (const m of Object.values(MACHINES)) {
  assert.equal(m.strips.length, m.cols);
  m.strips.forEach((strip, reel) => assert.equal(strip.length, Object.values(m.weights[reel]).reduce((a, b) => a + b, 0)));
  windowAt(m, Array(m.cols).fill(0)).forEach((column, reel) => assert.equal(column.length, m.rows[reel]));
  assert.equal(m.cells, m.rows.reduce((a, b) => a + b, 0));
}
assert.equal(MACHINES.carousel.rows.reduce((a, b) => a * b, 1), 720, '720 ways');
assert.equal(LINES.length, 40);
assert.equal(new Set(LINES.map(l => l.join())).size, 40, '40 distinct lines');
assert.ok(LINES.every(l => l.length === 5 && l.every(r => r >= 0 && r <= 3)));

// ---- Aurora: clusters -------------------------------------------------------------
{
  const m = MACHINES.aurora;
  const grid = Array.from({ length: 6 }, (_, reel) => Array.from({ length: 5 }, (_, row) => ((reel + row) % 2 ? 'PRISM' : 'SNOWFLAKE')));
  assert.equal(evaluateClusters(m, grid, 25).length, 0, 'a checkerboard has no clusters');
  // Four NORTHSTAR cells in an L joined by a WILD make a 5-cell cluster.
  for (const [c, r] of [[0, 0], [1, 0], [2, 0], [2, 1]]) grid[c][r] = 'NORTHSTAR';
  grid[3][1] = WILD;
  const star = evaluateClusters(m, grid, 25).find(w => w.symbol === 'NORTHSTAR');
  assert.ok(star, 'NORTHSTAR cluster of 5 with a wild');
  assert.deepEqual([star.size, star.band, star.amount], [5, 0, m.pays.NORTHSTAR[0] * 25]);
  assert.deepEqual(star.cells, [0, 5, 10, 11, 16]);
  grid[3][1] = 'PRISM';
  assert.equal(evaluateClusters(m, grid, 25).find(w => w.symbol === 'NORTHSTAR'), undefined, 'four touching do not pay');
}

// ---- Aurora: cascades, gravity, ladder and the voyage -----------------------------
{
  const c = counts.aurora = { cascades: 0, voyages: 0, constellations: 0, retriggers: 0 };
  for (let seed = 1; seed < 8000; seed++) {
    const round = playRound('aurora', 25, seeded(seed));
    round.steps.forEach((step, i) => {
      assert.equal(step.multiplier, AURORA_LADDER[Math.min(i, AURORA_LADDER.length - 1)]);
      const next = round.steps[i + 1];
      if (!step.wins.length) { assert.equal(next, undefined, 'cascades stop on a step without wins'); return; }
      c.cascades++;
      // Gravity: in every column the surviving symbols keep their order and settle at the bottom.
      step.grid.forEach((column, reel) => {
        const kept = column.filter((_, row) => !step.cleared.includes(reel * 5 + row));
        assert.deepEqual(next.grid[reel].slice(5 - kept.length), kept);
      });
    });
    const comets = round.steps.at(-1).grid.flat().filter(s => s === 'COMET').length;
    assert.equal(!!round.voyage, comets >= 4, 'voyage iff 4+ comets after the cascades');
    const base = round.steps.reduce((a, s) => a + s.win, 0);
    if (!round.voyage) { assert.equal(round.win, Math.min(Math.floor(base + 1e-9), 25 * MACHINES.aurora.maxWinX)); continue; }
    c.voyages++;
    const v = round.voyage;
    assert.equal(v.awarded, VOYAGE_SPINS + v.spins.reduce((a, s) => a + s.added, 0));
    assert.equal(v.spins.length, v.awarded);
    assert.ok(v.awarded <= VOYAGE_MAX);
    v.spins.forEach(s => assert.equal(s.added > 0, s.comets >= 3 && v.awarded <= VOYAGE_MAX));
    if (v.spins.some(s => s.added)) c.retriggers++;
    // The multiplier climbs with every winning cascade across spins and never resets.
    let level = 0, stars = 0;
    for (const spin of v.spins) for (const step of spin.steps) {
      assert.equal(step.multiplier, VOYAGE_LADDER[Math.min(level, VOYAGE_LADDER.length - 1)]);
      if (step.wins.length) { level++; if (stars < CONSTELLATION_STARS) { assert.equal(step.star, stars); stars++; } }
    }
    assert.equal(v.stars, stars);
    assert.equal(v.constellationWin, stars === CONSTELLATION_STARS ? CONSTELLATION_X * 25 : 0);
    if (v.constellationWin) c.constellations++;
    assert.equal(v.win, v.spins.reduce((a, s) => a + s.win, 0) + v.constellationWin);
    assert.equal(round.win, Math.min(Math.floor(base + v.win + 1e-9), 25 * MACHINES.aurora.maxWinX));
  }
  assert.ok(c.cascades > 200 && c.voyages > 20 && c.retriggers > 0, JSON.stringify(c));
  assert.equal(VOYAGE_RETRIGGER, 3);
}

// ---- Lantern: lines, hold & spin, dragons and the chamber ---------------------------
{
  const m = MACHINES.lantern;
  const grid = Array.from({ length: 5 }, (_, reel) => Array.from({ length: 4 }, (_, row) => ['JADE', 'FAN', 'LOTUS', 'BLOSSOM'][(reel + row) % 4]));
  for (let reel = 0; reel < 4; reel++) grid[reel][0] = reel === 2 ? WILD : 'KOI';
  const topLine = LINES.findIndex(l => l.every(r => r === 0));
  const top = evaluateLines(m, grid, 40).find(w => w.line === topLine);
  assert.ok(top && top.symbol === 'KOI', 'top straight line pays KOI through a WILD');
  assert.deepEqual([top.count, top.amount], [4, m.pays.KOI[1]], 'line bet is bet / 40');
  assert.deepEqual(top.cells, [0, 1, 2, 3].map(reel => cellId(m, reel, 0)));

  const c = counts.lantern = { holds: 0, grands: 0, dragons: 0, chambers: 0, doubles: 0 };
  for (let seed = 1; seed < 40000; seed++) {
    const round = playRound('lantern', 20, seeded(seed));
    const coins = round.grid.flat().filter(s => s === 'LANTERN').length;
    assert.equal(!!round.hold, coins >= 6, 'hold iff 6+ lanterns');
    const pearls = round.grid.flat().filter(s => s === 'PEARL').length;
    assert.equal(!!round.chamber, pearls >= 3, 'chamber iff 3 pearls');
    let total = round.steps[0].win;
    if (round.hold) {
      c.holds++;
      let respins = 3, prev = round.steps[0].values;
      for (const h of round.hold) {
        respins = h.landed.length ? 3 : respins - 1;
        assert.equal(h.respins, respins, 'respins reset to 3 on any new lantern');
        if (h.dragons.length === 1) {
          const i = h.dragons[0];
          const others = h.values.reduce((a, v, j) => a + (v && j !== i ? v.x : 0), 0);
          assert.ok(Math.abs(h.values[i].x - (1 + others)) < 1e-9, 'a dragon lantern collects every other locked value');
        }
        c.dragons += h.dragons.length;
        h.values.forEach((v, i) => { if (prev[i]) assert.ok(v, 'locked lanterns stay'); });
        prev = h.values;
      }
      const last = round.hold.at(-1).values;
      assert.equal(round.grand, last.every(Boolean));
      if (round.grand) c.grands++;
      assert.ok(Math.abs(round.holdWin - (last.reduce((a, v) => a + (v ? v.x : 0), 0) + (round.grand ? LANTERN_GRAND_X : 0)) * 20) < 1e-6);
      total += round.holdWin;
    }
    if (round.chamber) {
      c.chambers++;
      const picks = round.chamber.picks;
      assert.equal(picks.at(-1).type, 'collect');
      assert.ok(picks.length <= CHESTS, 'never more picks than chests');
      assert.ok(picks.filter(p => p.type === 'prize').length >= 3, 'at least three prizes before collect');
      assert.ok(picks.filter(p => p.type === 'double').length <= 1);
      if (round.chamber.doubled) c.doubles++;
      const sumX = picks.reduce((a, p) => a + (p.type === 'prize' ? p.x : 0), 0);
      assert.equal(round.chamber.win, sumX * (round.chamber.doubled ? 2 : 1) * 20);
      total += round.chamber.win;
    }
    assert.equal(round.win, Math.min(Math.floor(total + 1e-9), 20 * m.maxWinX));
  }
  assert.ok(c.holds > 100 && c.dragons > 10 && c.chambers > 100 && c.doubles > 5, JSON.stringify(c));
}

// ---- Carousel: curved ways, ticket under wild, wheel ladder and the ride --------------
{
  const m = MACHINES.carousel;
  // Ways: HORSE on reels 1–3 only, one cell each: 1 way of 3.
  const grid = [['HORSE', 'RIBBON', 'CHIME'], ['HORSE', 'CLOVER', 'CLOVER', 'BALLOON'], ['BALLOON', 'HORSE', 'CHIME', 'CHIME', 'RIBBON'], ['CLOVER', 'CLOVER', 'CHIME', 'RIBBON'], ['BALLOON', 'BALLOON', 'CLOVER']];
  const horse = evaluateWays(m, grid, 50).find(w => w.symbol === 'HORSE');
  assert.deepEqual([horse.count, horse.ways, horse.amount], [3, 1, m.pays.HORSE[0]]);
  const c = counts.carousel = { expands: 0, ticketsUnderWild: 0, wheels: 0, upgrades: 0, jackpots: 0, rides: 0 };
  for (let seed = 1; seed < 60000; seed++) {
    const round = playRound('carousel', 20, seeded(seed));
    const step = round.steps[0];
    for (const reel of step.wildReels) {
      assert.ok([1, 2, 3].includes(reel));
      // Corrected rule: a TICKET on an expanding reel stays a TICKET; every other cell turns WILD.
      assert.deepEqual(step.expanded[reel], round.grid[reel].map(s => (s === 'TICKET' ? s : WILD)));
      if (round.grid[reel].includes('TICKET')) c.ticketsUnderWild++;
      c.expands++;
    }
    const tickets = round.grid.flat().filter(s => s === 'TICKET').length;
    assert.equal(!!round.chain, tickets >= 3, 'wheel iff 3+ tickets');
    let total = step.win;
    if (round.chain) {
      c.wheels++;
      assert.equal(round.chain[0].wheel, tickets >= 4 ? 'golden' : 'prize');
      round.chain.forEach((link, i) => {
        const s = WHEELS[link.wheel][link.segment], next = round.chain[i + 1];
        if (s.kind === 'upgrade') { assert.equal(next.wheel, 'golden'); c.upgrades++; }
        else if (s.kind === 'jackpot') { assert.equal(next.wheel, 'jackpot'); c.jackpots++; }
        else { assert.equal(next, undefined, 'a value or RIDE ends the ladder'); if (!s.kind) assert.equal(round.wheelWin, s.x * 20); }
      });
      if (round.ride) {
        c.rides++;
        assert.equal(WHEELS[round.chain.at(-1).wheel][round.chain.at(-1).segment].kind, 'ride');
        assert.equal(round.ride.spins.length, RIDE_SPINS);
        const sticky = new Set([round.ride.first]);
        for (const spin of round.ride.spins) {
          spin.fresh.forEach(r => sticky.add(r));
          assert.deepEqual(spin.sticky, [...sticky].sort(), 'sticky wild reels only accumulate');
          for (const r of spin.sticky) assert.deepEqual(spin.expanded[r], spin.grid[r].map(s => (s === 'TICKET' ? s : WILD)));
          assert.deepEqual(spin.wins, evaluateWays(m, spin.expanded, 20));
        }
        total += round.ride.win;
      }
      total += round.wheelWin;
    }
    assert.equal(round.win, Math.min(Math.floor(total + 1e-9), 20 * m.maxWinX));
  }
  assert.ok(c.expands > 1000 && c.ticketsUnderWild > 100 && c.wheels > 200 && c.upgrades > 10 && c.rides > 20, JSON.stringify(c));
}
console.log('feature counts', JSON.stringify(counts));

// ---- In-machine paytables -----------------------------------------------------------
{
  assert.deepEqual(paytable('lantern', 40).rows.find(r => r.symbol === 'KOI').pays, MACHINES.lantern.pays.KOI, 'line pays at bet 40 equal the table');
  assert.deepEqual(paytable('carousel', 50).rows.find(r => r.symbol === 'HORSE').pays, MACHINES.carousel.pays.HORSE, 'way pays at bet 50 equal the table');
  assert.deepEqual(paytable('aurora', 1).rows.find(r => r.symbol === 'NORTHSTAR').pays, MACHINES.aurora.pays.NORTHSTAR);
  assert.deepEqual(paytable('aurora').columns, ['5–6', '7–8', '9–11', '12–15', '16+']);
  for (const id of Object.keys(MACHINES)) {
    const p = paytable(id);
    assert.equal(p.rows.length, Object.keys(MACHINES[id].pays).length);
    assert.ok(p.rows.every(r => r.pays.length === p.columns.length));
    assert.ok(p.features.length >= 3 && p.note === PRACTICE_NOTE && /practice credits/i.test(p.note));
    assert.ok(p.maxWin.includes(MACHINES[id].maxWinX.toLocaleString('en-US') + '×'));
  }
  assert.ok(paytable('carousel').features.some(f => /TICKET on that reel stays/.test(f)), 'carousel rules explain the ticket under an expanding wild');
  assert.ok(paytable('lantern').features.some(f => /decided when you spin/.test(f)), 'chamber rules say picks cannot change prizes');
}

// Pending-round validation uses each machine's maximum.
assert.equal(validPendingWin('aurora', 25, 25 * MACHINES.aurora.maxWinX), true);
assert.equal(validPendingWin('aurora', 25, 25 * MACHINES.aurora.maxWinX + 1), false);
assert.equal(validPendingWin('lantern', 20, 20 * MACHINES.lantern.maxWinX + 1), false);
assert.equal(validPendingWin('nope', 25, 0), false);
assert.equal(validPendingWin('lantern', 20, 1.5), false);

// Return to player and feature frequency: each machine must land in a fair practice band.
const SPINS = Number(process.env.SALON_SPINS || 400000);
const report = {};
for (const id of Object.keys(MACHINES)) {
  const rng = seeded(4242 + id.length);
  const bet = MACHINES[id].bet;
  let paid = 0, hits = 0, max = 0;
  const features = {};
  for (let i = 0; i < SPINS; i++) {
    const r = playRound(id, bet, rng);
    paid += r.win; if (r.win > 0) hits++;
    for (const f of (r.feature || '').split('+')) if (f && f !== 'expand' && f !== 'cascade') features[f] = (features[f] || 0) + 1;
    max = Math.max(max, r.win / bet);
  }
  report[id] = { rtp: +(paid / (bet * SPINS) * 100).toFixed(2), hitRate: +(hits / SPINS * 100).toFixed(1),
    featureEvery: Object.fromEntries(Object.entries(features).map(([k, v]) => [k, Math.round(SPINS / v)])), maxX: +max.toFixed(1), capX: MACHINES[id].maxWinX };
}
console.log(JSON.stringify(report, null, 2));
for (const [id, r] of Object.entries(report)) {
  assert.ok(r.rtp >= 92 && r.rtp <= 98, `${id} return ${r.rtp}% outside 92–98%`);
  assert.ok(r.hitRate >= 18, `${id} hit rate ${r.hitRate}% too low`);
  for (const [f, every] of Object.entries(r.featureEvery)) if (f !== 'ride') assert.ok(every >= 40 && every <= 400, `${id} ${f} every ${every} spins`);
}
console.log('salon slot rules: pass');

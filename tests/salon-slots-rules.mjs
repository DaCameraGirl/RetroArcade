// Grand Salon slot rules: deterministic rule checks plus a Monte Carlo return check.
// Pure Node (no browser), so it is safe to run while the machine is short on memory.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

// The repository package is CommonJS; the browser module is ES, so load it as such.
const source = await readFile(new URL('../arcade/js/lounge/salon-slots.js', import.meta.url), 'utf8');
const { MACHINES, LINES, WILD, ROWS, COLS, CASCADE_LADDER, LANTERN_GRAND_X, MAX_WIN_X,
  evaluateWays, evaluateLines, playRound, windowAt, validPendingWin, paytable, PRACTICE_NOTE } = await import('data:text/javascript;base64,' + Buffer.from(source).toString('base64'));

const seeded = seed => { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); };
const col = (...rows) => rows;

// Strips: fixed, built from the weights, three rows visible.
for (const m of Object.values(MACHINES)) {
  assert.equal(m.strips.length, COLS);
  m.strips.forEach((strip, reel) => assert.equal(strip.length, Object.values(m.weights[reel]).reduce((a, b) => a + b, 0)));
  const grid = windowAt(m, [0, 0, 0, 0, 0]);
  assert.ok(grid.every(column => column.length === ROWS));
}
assert.equal(new Set(LINES.map(l => l.join())).size, 20, '20 distinct paylines');

// Ways: 2 × 1 × 1 ways of NORTHSTAR on three reels, WILD substitutes.
{
  const m = MACHINES.aurora;
  const grid = [col('NORTHSTAR', 'NORTHSTAR', 'CRESCENT'), col('PRISM', WILD, 'CRESCENT'), col('NORTHSTAR', 'PRISM', 'PRISM'),
    col('SNOWFLAKE', 'SNOWFLAKE', 'SNOWFLAKE'), col('TOURMALINE', 'TOURMALINE', 'TOURMALINE')];
  const wins = evaluateWays(m, grid, 25);
  const star = wins.find(w => w.symbol === 'NORTHSTAR');
  assert.deepEqual([star.count, star.ways, star.amount], [3, 2, m.pays.NORTHSTAR[0] * 2]);
  assert.deepEqual(star.cells.sort((a, b) => a - b), [0, 1, 4, 6], 'NORTHSTAR cells: reel 1 rows 0–1, reel 2 wild, reel 3 row 0');
  assert.equal(wins.find(w => w.symbol === 'PRISM'), undefined, 'PRISM must start on reel 1');
  const crescent = wins.find(w => w.symbol === 'CRESCENT');
  assert.equal(crescent, undefined, 'CRESCENT stops at reel 3');
}

// Cascades: removed cells refill from above and the ladder multiplies each step.
{
  let checked = 0;
  for (let seed = 1; seed < 4000 && checked < 25; seed++) {
    const round = playRound('aurora', 25, seeded(seed));
    if (round.steps.length < 3) continue;
    checked++;
    round.steps.forEach((step, i) => {
      assert.equal(step.multiplier, CASCADE_LADDER[Math.min(i, CASCADE_LADDER.length - 1)]);
      const base = step.wins.reduce((a, w) => a + w.amount, 0);
      assert.ok(Math.abs(step.win - base * step.multiplier) < 1e-9);
      if (i < round.steps.length - 1) {
        const cleared = new Set(step.wins.flatMap(w => w.cells));
        const next = round.steps[i + 1].grid;
        for (let reel = 0; reel < COLS; reel++) {
          const kept = step.grid[reel].filter((_, row) => !cleared.has(reel * ROWS + row));
          assert.deepEqual(next[reel].slice(ROWS - kept.length), kept, 'surviving symbols settle to the bottom in order');
          assert.ok(step.falls[reel].every(d => d >= 0 && d <= ROWS));
        }
      }
    });
    assert.equal(round.steps.at(-1).wins.length, 0, 'a cascade sequence ends on a non-winning grid');
  }
  assert.ok(checked >= 10, 'found multi-step cascades to check');
}

// Lines: WILD substitutes, scatter/coin symbols never pay on a line, best of wild-run vs symbol-run.
{
  const m = MACHINES.lantern;
  const grid = [col('KOI', 'JADE', 'FAN'), col(WILD, 'JADE', 'FAN'), col('KOI', 'LANTERN', 'FAN'), col('LOTUS', 'JADE', 'BLOSSOM'), col('FAN', 'JADE', 'BLOSSOM')];
  const wins = evaluateLines(m, grid, 20);
  const top = wins.find(w => w.line === 1);
  assert.deepEqual([top.symbol, top.count, top.amount], ['KOI', 3, m.pays.KOI[0] * 1]);
  const bottom = wins.find(w => w.line === 2);
  assert.deepEqual([bottom.symbol, bottom.count], ['FAN', 3]);
  assert.equal(wins.find(w => w.line === 0), undefined, 'middle line broken by the lantern coin');
  const allWild = [WILD, WILD, WILD, 'KOI', 'JADE'].map(s => col(s, s, s));
  const w2 = evaluateLines(m, allWild, 20).find(w => w.line === 0);
  assert.deepEqual([w2.symbol, w2.count], ['KOI', 4], 'KOI 4 beats WILD 3');
}

// Lantern Hold & Spin: respins reset to 3 on a new lantern and the sequence ends correctly.
{
  let holds = 0;
  for (let seed = 1; seed < 60000 && holds < 20; seed++) {
    const round = playRound('lantern', 20, seeded(seed));
    if (round.feature !== 'hold') continue;
    holds++;
    assert.ok(round.steps[0].values.filter(Boolean).length >= 6);
    let held = round.steps[0].values.filter(Boolean).length;
    for (const step of round.hold) {
      assert.equal(step.respins, step.landed.length ? 3 : step.respins);
      const now = step.values.filter(Boolean).length;
      assert.equal(now, held + step.landed.length, 'held lanterns never disappear');
      held = now;
    }
    const last = round.hold.at(-1);
    assert.ok(last.respins === 0 || last.values.every(Boolean));
    const total = last.values.reduce((a, v) => a + (v ? v.x : 0), 0) + (round.grand ? LANTERN_GRAND_X : 0);
    assert.ok(Math.abs(round.holdWin - total * 20) < 1e-9);
  }
  assert.ok(holds >= 10, 'Hold & Spin reachable');
}

// Carousel: wilds expand to the full reel before lines are evaluated; 3 tickets spin the wheel.
{
  let expands = 0, wheels = 0;
  for (let seed = 1; seed < 20000; seed++) {
    const round = playRound('carousel', 20, seeded(seed));
    const step = round.steps[0];
    for (const reel of step.wildReels) { assert.ok([1, 2, 3].includes(reel)); assert.deepEqual(step.expanded[reel], round.grid[reel].map(s => (s === 'TICKET' ? s : WILD))); expands++; }
    const tickets = round.grid.flat().filter(s => s === 'TICKET').length;
    assert.equal(round.feature === 'wheel', tickets >= 3);
    if (round.wheel) { wheels++; assert.equal(round.wheelWin, round.wheel.x * 20); }
  }
  assert.ok(expands > 100 && wheels > 10);
}

// In-machine paytable: pays are practice credits at the chosen bet and match the evaluators.
{
  const lantern = paytable('lantern', 20);
  assert.deepEqual(lantern.rows.find(r => r.symbol === 'KOI').pays, [14, 56, 220], 'line pays at a 20-credit bet on 20 lines');
  assert.deepEqual(paytable('carousel', 20).rows.find(r => r.symbol === 'HORSESHOE').pays, [20, 60, 196]);
  assert.deepEqual(paytable('aurora', 50).rows.find(r => r.symbol === 'NORTHSTAR').pays, [6.4, 20, 64], 'ways pays scale with the bet');
  for (const id of Object.keys(MACHINES)) {
    const p = paytable(id);
    assert.equal(p.rows.length, Object.keys(MACHINES[id].pays).length);
    assert.ok(p.features.length >= 3 && p.note === PRACTICE_NOTE && /practice credits/i.test(p.note));
  }
  assert.ok(paytable('carousel').features.some(f => /TICKET on that reel stays/.test(f)), 'carousel rules explain the ticket under an expanding wild');
}

// Pending-round validation.
assert.equal(validPendingWin('aurora', 25, 100), true);
assert.equal(validPendingWin('aurora', 25, 25 * MAX_WIN_X + 1), false);
assert.equal(validPendingWin('nope', 25, 0), false);
assert.equal(validPendingWin('lantern', 20, 1.5), false);

// Return to player and feature frequency: each machine must land in a fair practice band.
const SPINS = Number(process.env.SALON_SPINS || 400000);
const report = {};
for (const id of Object.keys(MACHINES)) {
  const rng = seeded(424242 + id.length);
  const bet = MACHINES[id].bet;
  let paid = 0, hits = 0, features = 0, max = 0;
  for (let i = 0; i < SPINS; i++) {
    const r = playRound(id, bet, rng);
    paid += r.win; if (r.win > 0) hits++;
    if (r.feature && r.feature !== 'expand') features++;
    max = Math.max(max, r.win / bet);
  }
  report[id] = { rtp: +(paid / (bet * SPINS) * 100).toFixed(2), hitRate: +(hits / SPINS * 100).toFixed(1), featureEvery: Math.round(SPINS / Math.max(1, features)), maxX: +max.toFixed(1) };
}
console.log(JSON.stringify(report, null, 2));
for (const [id, r] of Object.entries(report)) {
  assert.ok(r.rtp >= 92 && r.rtp <= 98, `${id} return ${r.rtp}% outside 92–98%`);
  assert.ok(r.hitRate >= 18, `${id} hit rate ${r.hitRate}% too low`);
}
console.log('salon slot rules: pass');

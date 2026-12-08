// The Observatory specialty games: rules, payouts and long-run returns (pure Node, no browser).
// Grand Hold'em hand ranking and settlement, Grand Craps roll resolution, Starfall exact odds,
// and the saved-state validators that guard reload recovery.
import assert from 'node:assert/strict';
import { mkdtemp, copyFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

const lounge = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'arcade', 'js', 'lounge');
const dir = await mkdtemp(path.join(tmpdir(), 'observatory-'));
await writeFile(path.join(dir, 'package.json'), '{"type":"module"}');
for (const f of ['holdem.js', 'craps.js', 'starfall.js']) await copyFile(path.join(lounge, f), path.join(dir, f));
const N = Number(process.env.OBSERVATORY_HANDS || 200000);
const seeded = seed => { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); };

try {
  const H = await import(pathToFileURL(path.join(dir, 'holdem.js')));
  const C = await import(pathToFileURL(path.join(dir, 'craps.js')));
  const S = await import(pathToFileURL(path.join(dir, 'starfall.js')));
  const report = {};

  // ---- Hold'em ranking ----
  const card = text => { const rank = text.slice(0, -1), suit = text.slice(-1); return '♠♥♦♣'.indexOf(suit) * 13 + H.RANKS.indexOf(rank); };
  const hand = s => s.split(' ').map(card);
  const cat = s => H.evaluate(hand(s)).name;
  assert.equal(cat('A♠ K♠ Q♠ J♠ 10♠ 2♥ 3♦'), 'Royal flush');
  assert.equal(cat('9♥ 8♥ 7♥ 6♥ 5♥ A♣ A♦'), 'Straight flush');
  assert.equal(cat('5♣ 4♣ 3♣ 2♣ A♣ K♦ K♥'), 'Straight flush', 'wheel straight flush');
  assert.equal(cat('7♠ 7♥ 7♦ 7♣ K♦ 2♥ 3♠'), 'Four of a kind');
  assert.equal(cat('Q♠ Q♥ Q♦ 4♣ 4♦ 4♥ 2♠'), 'Full house', 'two trips make a full house');
  assert.equal(cat('A♦ 9♦ 6♦ 4♦ 2♦ K♠ Q♣'), 'Flush');
  assert.equal(cat('A♠ 2♥ 3♦ 4♣ 5♠ 9♥ J♦'), 'Straight', 'wheel straight');
  assert.equal(cat('10♠ J♥ Q♦ K♣ A♠ 2♥ 3♦'), 'Straight');
  assert.equal(cat('8♠ 8♥ 8♦ K♣ 2♠ 5♥ J♦'), 'Three of a kind');
  assert.equal(cat('8♠ 8♥ K♦ K♣ 2♠ 2♥ J♦'), 'Two pair');
  assert.equal(cat('8♠ 8♥ K♦ Q♣ 2♠ 5♥ J♦'), 'Pair');
  assert.equal(cat('8♠ 3♥ K♦ Q♣ 2♠ 5♥ J♦'), 'High card');
  const score = s => H.evaluate(hand(s)).score;
  assert.ok(score('A♠ A♥ K♦ 7♣ 5♠') > score('A♦ A♣ Q♦ J♣ 10♠'), 'kicker decides equal pairs');
  assert.ok(score('6♠ 5♥ 4♦ 3♣ 2♠') > score('5♠ 4♥ 3♦ 2♣ A♠'), 'six-high straight beats the wheel');
  assert.ok(score('2♠ 2♥ 2♦ 3♣ 3♠') > score('A♠ K♠ Q♠ J♠ 9♠'), 'full house beats flush');
  assert.equal(score('A♠ K♥ Q♦ J♣ 9♠'), score('A♥ K♦ Q♣ J♠ 9♥'), 'suits never break ties');
  // Dealer qualification: pair of fours or better.
  assert.equal(H.dealerQualifies(H.evaluate(hand('4♠ 4♥ K♦ 9♣ 2♠'))), true);
  assert.equal(H.dealerQualifies(H.evaluate(hand('3♠ 3♥ A♦ K♣ Q♠'))), false);
  assert.equal(H.dealerQualifies(H.evaluate(hand('A♠ K♥ Q♦ J♣ 9♠'))), false);

  // ---- Hold'em settlement on fixed decks (guest 0-1, dealer 2-3, flop 4-6, turn 7, river 8) ----
  const deck = s => hand(s);
  // Guest flush vs dealer pair of kings (qualifies): ante 2:1 + call 1:1 => 1 + 2 + 2 + 2 = 7 per ante.
  let r = H.resolve(deck('A♥ 9♥ K♠ K♣ 2♥ 5♥ J♥ 3♦ 8♣'), 10, true);
  assert.deepEqual([r.outcome, r.paid], ['win', 70]);
  // Dealer does not qualify (ace high): ante pays 1:1, call returned => 1 + 1 + 2 = 4 per ante.
  r = H.resolve(deck('8♠ 8♥ A♣ 7♦ K♣ 2♥ 5♣ J♦ 3♠'), 10, true);
  assert.deepEqual([r.outcome, r.paid], ['noqualify', 40]);
  // Dealer qualifies and wins: nothing back.
  r = H.resolve(deck('2♠ 7♥ Q♣ Q♦ K♣ 9♥ 5♣ J♦ 3♠'), 10, true);
  assert.deepEqual([r.outcome, r.paid], ['lose', 0]);
  // Board plays for both: push returns ante and call.
  r = H.resolve(deck('2♠ 3♥ 2♣ 3♦ A♠ K♠ Q♠ J♠ 10♠'), 10, true);
  assert.deepEqual([r.outcome, r.paid], ['push', 30], 'a royal flush on the board plays for both hands: push');
  // Guest royal with the hole cards against a dealer without a qualifying hand: ante 100:1, call back.
  r = H.resolve(deck('A♠ K♠ 2♣ 7♦ Q♠ J♠ 10♠ 3♥ 9♦'), 10, true);
  assert.deepEqual([r.outcome, r.paid], ['noqualify', 10 + 1000 + 20]);
  r = H.resolve(deck('2♠ 3♥ 2♣ 3♦ 9♠ 9♥ K♦ K♣ 7♠'), 10, true);
  assert.deepEqual([r.outcome, r.paid], ['push', 30], 'identical two pair from the board pushes');
  r = H.resolve(deck('2♠ 3♥ 2♣ 3♦ 9♠ 9♥ K♦ K♣ 7♠'), 10, false);
  assert.deepEqual([r.outcome, r.paid], ['fold', 0]);
  assert.ok(H.validPendingHand({ id: 'hd1', ante: 10, deck: deck('2♠ 3♥ 2♣ 3♦ 9♠ 9♥ K♦ K♣ 7♠'), phase: 'decide' }));
  assert.ok(!H.validPendingHand({ id: 'hd1', ante: 10, deck: deck('2♠ 2♠ 2♣ 3♦ 9♠ 9♥ K♦ K♣ 7♠'), phase: 'decide' }), 'duplicate cards are rejected');
  assert.ok(!H.validPendingHand({ id: 'hd1', ante: 7, deck: deck('2♠ 3♥ 2♣ 3♦ 9♠ 9♥ K♦ K♣ 7♠'), phase: 'decide' }), 'unknown ante is rejected');

  // ---- Hold'em long run with the suggested play ----
  {
    const rng = seeded(2026);
    let staked = 0, back = 0, folds = 0, max = 0;
    for (let i = 0; i < N; i++) {
      const d = H.shuffledDeck(rng).slice(0, 9);
      assert.equal(new Set(d).size, 9);
      const call = H.suggest(d) === 'call';
      if (!call) folds++;
      staked += call ? 3 : 1;
      const res = H.resolve(d, 1, call);
      back += res.paid; max = Math.max(max, res.paid);
    }
    const rtp = back / staked;
    report.holdem = { rtp: +(rtp * 100).toFixed(2), foldRate: +(folds / N).toFixed(3), maxPerAnte: max };
    assert.ok(rtp > .96 && rtp < .995, 'Hold\'em return with the suggested play ' + rtp);
    assert.ok(max <= H.MAX_WIN_X, 'max paid per ante within ' + H.MAX_WIN_X);
  }

  // ---- Craps ----
  const t0 = C.emptyTable();
  const bet = (t, bets) => ({ ...t, bets: { ...bets } });
  let x = C.roll(bet(t0, { pass: 10, dontpass: 10 }), [3, 4]);
  assert.deepEqual([x.event, x.paid, x.table.point, Object.keys(x.table.bets).length], ['natural', 20, 0, 0], 'come-out 7: pass wins, dont pass loses');
  x = C.roll(bet(t0, { pass: 10, dontpass: 10 }), [6, 6]);
  assert.deepEqual([x.event, x.paid, x.table.bets], ['craps', 0, { dontpass: 10 }], 'come-out 12: pass loses, dont pass stands');
  x = C.roll(bet(t0, { pass: 10, dontpass: 10 }), [1, 2]);
  assert.deepEqual([x.paid, x.table.bets], [20, {}], 'come-out 3: dont pass wins');
  x = C.roll(bet(t0, { pass: 10, big6: 10 }), [2, 4]);
  assert.deepEqual([x.event, x.table.point, x.paid, x.table.bets], ['point', 6, 20, { pass: 10 }], 'point 6 set, Big 6 wins at once');
  let y = C.roll(x.table, [5, 3]);
  assert.deepEqual([y.event, y.table.point], ['roll', 6]);
  y = C.roll(y.table, [3, 3]);
  assert.deepEqual([y.event, y.paid, y.table.point], ['hit', 20, 0], 'point made pays pass');
  y = C.roll(bet({ ...t0, point: 9 }, { pass: 10, dontpass: 5, big8: 10 }), [4, 3]);
  assert.deepEqual([y.event, y.paid, y.table.bets, y.table.point], ['sevenout', 10, {}, 0], 'seven out: dont pass paid, pass and Big 8 lose');
  assert.equal(C.roll(bet(t0, { field: 10 }), [1, 1]).paid, 30, 'field 2 pays 2:1');
  assert.equal(C.roll(bet(t0, { field: 10 }), [6, 6]).paid, 40, 'field 12 pays 3:1');
  assert.equal(C.roll(bet(t0, { field: 10 }), [4, 5]).paid, 20, 'field 9 pays 1:1');
  assert.equal(C.roll(bet(t0, { field: 10 }), [3, 4]).paid, 0, 'field 7 loses');
  assert.equal(C.roll(bet(t0, { seven: 10 }), [2, 5]).paid, 50, 'any seven pays 4:1');
  assert.equal(C.roll(bet(t0, { seven: 10 }), [2, 4]).paid, 0);
  assert.ok(!C.canRemove({ point: 6, bets: { pass: 10 } }, 'pass'), 'pass cannot come down after a point');
  assert.ok(C.canRemove({ point: 6, bets: { field: 10 } }, 'field'));
  assert.ok(C.validTable({ point: 8, bets: { pass: 10, big6: 25 }, rolls: 3 }));
  assert.ok(!C.validTable({ point: 7, bets: {} }), 'seven is never a point');
  assert.ok(!C.validTable({ point: 0, bets: { hardway: 10 } }), 'unknown bets are rejected');
  assert.ok(!C.validTable({ point: 0, bets: { pass: 2000 } }), 'over the table max is rejected');
  {
    const rng = seeded(77);
    report.craps = {};
    for (const [key, lo, hi] of [['pass', .975, .995], ['dontpass', .975, .995], ['field', .96, .985], ['big6', .89, .93], ['seven', .80, .87]]) {
      let t = C.emptyTable(), st = 0, bk = 0;
      for (let i = 0; i < N * 2; i++) {
        if (!t.bets[key] && (t.point === 0 || !['pass', 'dontpass'].includes(key))) { t = bet(t, { ...t.bets, [key]: 10 }); st += 10; }
        if (!C.staked(t)) { t = C.roll(t, C.rollDice(rng)).table; continue; }
        const res = C.roll(t, C.rollDice(rng)); bk += res.paid; t = res.table;
      }
      bk += C.staked(t);
      report.craps[key] = +(bk / st * 100).toFixed(2);
      assert.ok(bk / st > lo && bk / st < hi, `craps ${key} return ${bk / st}`);
    }
  }

  // ---- Starfall ----
  const odds = Array.from({ length: 13 }, (_, k) => S.pocketOdds(k));
  assert.ok(Math.abs(odds.reduce((a, b) => a + b, 0) - 1) < 1e-12, 'pocket odds sum to 1');
  report.starfall = {};
  for (const level of Object.keys(S.LEVELS)) {
    const pays = S.LEVELS[level].pays;
    assert.equal(pays.length, 13);
    assert.deepEqual(pays, [...pays].reverse(), level + ' pays are symmetric');
    for (const b of S.BETS) {
      const exact = S.rtp(level, b);
      assert.ok(exact > .93 && exact < .97, `${level} at ${b}: ${exact}`);
      for (const p of pays) assert.ok(Number.isInteger(Math.round(b * p * 1e6) / 1e6), `${level} ${p}× of ${b} is whole credits`);
    }
    // Monte Carlo agrees with the exact figure.
    const rng = seeded(level.length * 31);
    let won = 0; const counts = new Array(13).fill(0);
    for (let i = 0; i < N; i++) { const d = S.drop(level, 10, rng); counts[d.pocket]++; won += d.win;
      assert.equal(d.steps.reduce((a, b) => a + b, 0), d.pocket); }
    const mc = won / (N * 10);
    // Allow five standard errors: the Supernova edges (200×, 1 in 4,096) make it very volatile.
    const sd = Math.sqrt(pays.reduce((a, p, k) => a + odds[k] * p * p, 0) - S.rtp(level, 10) ** 2);
    assert.ok(Math.abs(mc - S.rtp(level, 10)) < 5 * sd / Math.sqrt(N), `${level} Monte Carlo ${mc} vs exact ${S.rtp(level, 10)}`);
    report.starfall[level] = { rtp: +(S.rtp(level, 10) * 100).toFixed(2), montecarlo: +(mc * 100).toFixed(2), max: Math.max(...pays) };
  }
  assert.equal(Math.max(...Object.values(S.LEVELS).flatMap(l => l.pays)), S.MAX_WIN_X);
  // The replay path starts above the board, passes every row and ends in the decided pocket.
  {
    const steps = [1, 1, 0, 1, 0, 0, 1, 1, 1, 0, 1, 1];
    const end = S.ballAt(steps, 1), start = S.ballAt(steps, 0);
    assert.ok(start.y < 0, 'starts above the first row');
    assert.equal(end.x, steps.reduce((a, b) => a + (b ? .5 : -.5), 0), 'ends over the pocket');
    let prevY = -Infinity;
    for (let u = 0; u <= 1; u += .01) { const p = S.ballAt(steps, u); assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y)); if (u > .1) assert.ok(p.y > prevY - .3); prevY = p.y; }
  }
  assert.ok(S.validPendingDrop({ level: 'bright', wager: 20, win: 520 }));
  assert.ok(!S.validPendingDrop({ level: 'bright', wager: 20, win: 4001 }));
  console.log(JSON.stringify(report));
  console.log('observatory rules: pass');
} finally {
  await rm(dir, { recursive: true, force: true });
}

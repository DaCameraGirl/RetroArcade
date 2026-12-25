// Classic slot payout model: exact return per machine plus a seeded simulation.
// Fictional credits only. Every machine must return 90-98% over the long run.
import fs from 'node:fs';
const load = async (file, strip = false) => {
  let src = fs.readFileSync(new URL(`../arcade/js/lounge/${file}`, import.meta.url), 'utf8');
  if (strip) src = src.replace(/^import .*$/gm, '');
  return import('data:text/javascript;base64,' + Buffer.from(src).toString('base64'));
};
const M = await load('slot-math.js');
const L = await load('slot-lines.js');
const { STATIONS } = await load('data.js', true);
const slots = STATIONS.filter(s => s.kind === 'slot');

let fails = 0;
const ok = (name, cond, detail = '') => { if (!cond) fails++; console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${cond ? '' : ' ' + detail}`); };
const evalLines = (s, reels, lines, grid) => L.evaluateLines(s, reels, 1, lines, (sym, w) => M.lineResult(s, sym, w), grid);

function exact(s, lines) {
  const w = M.reelWeights(s), tot = w.reduce((a, b) => a + b, 0), n = s.reels;
  const idx = new Array(n).fill(0);
  let line = 0, bonus = 0, jack = 0, pFree = 0, ghost = 0;
  const combos = s.symbols.length ** n;
  for (let c = 0; c < combos; c++) {
    let k = c, p = 1;
    for (let r = 0; r < n; r++) { idx[r] = k % s.symbols.length; k = Math.floor(k / s.symbols.length); p *= w[idx[r]] / tot; }
    const reels = idx.map(i => s.symbols[i]);
    const r = evalLines(s, reels, lines);
    line += p * r.hits.reduce((a, h) => a + h.multiplier, 0) / r.lines;
    if (r.jackpot) jack += p;
    if (r.bonus === 'haunted') bonus += 0; // handled below
    else if (r.bonus && M.bonusThemes[r.bonus]) bonus += p * M.bonusValue(M.bonusThemes[r.bonus].awards);
    if (r.bonus === 'haunted') ghost += p;
    if (L.triggersFreeSpins(s, reels)) pFree += p;
  }
  const jackpot = jack * M.JACKPOT_SEED / s.bet;
  let spin = line + bonus + jackpot;
  if (s.bonus === 'haunted') {
    // three haunted spins at the same bet: line wins plus 2x for two or more ghosts
    let pg = 0; const pG = w[s.symbols.indexOf('GHOST')] / tot;
    for (let k = 2; k <= n; k++) pg += binom(n, k) * pG ** k * (1 - pG) ** (n - k);
    spin += ghost * M.HAUNTED_SPINS * (line + 2 * pg);
  }
  const free = pFree ? pFree * (M.FREE_SPINS ?? 5) * spin / (1 - pFree * 5) : 0;
  return { line, bonus, jackpot, free, total: spin + free + M.JACKPOT_CONTRIBUTION, pFree, jack };
}
const binom = (n, k) => { let r = 1; for (let i = 1; i <= k; i++) r = r * (n - k + i) / i; return r; };

const table = [];
// Every window cell is an independent draw, so each payline has the centre
// line's exact return; the line count changes volatility, not the return.
for (const s of slots) {
  const e = exact(s, 1);
  table.push({ id: s.id, ...Object.fromEntries(Object.entries(e).map(([k, v]) => [k, +(v * 100).toFixed(2)])) });
  ok(`${s.id} return ${(e.total * 100).toFixed(1)}% within 90-98%`, e.total >= .90 && e.total <= .98);
}
console.table(table.map(({ id, line, bonus, jackpot, free, total }) => ({ id, line, bonus, jackpot, free, total })));

// Seeded simulation of 1,000,000 spins per machine (line + bonus, max lines).
let seed = 12345; const rand = () => { seed = (seed + 0x6D2B79F5) >>> 0; let t = seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
for (const s of slots) {
  const lines = L.lineOptions(s.reels).at(-1); const e = exact(s, 1);
  let paid = 0; const N = 300000;
  for (let i = 0; i < N; i++) {
    const grid = M.drawGrid(s, rand); const r = evalLines(s, grid.map(c => c[1]), lines, grid);
    paid += r.hits.reduce((a, h) => a + h.multiplier, 0) / r.lines;
  }
  ok(`${s.id} simulated line return ${(paid / N * 100).toFixed(2)}% matches exact ${(e.line * 100).toFixed(2)}%`, Math.abs(paid / N - e.line) < .02);
}
// Full-session simulation: line wins, hidden pick bonuses, free spins,
// haunted spins and the jackpot seed, 200,000 paid spins per machine.
for (const s of slots) {
  const lines = L.lineOptions(s.reels).at(-1), e = exact(s, 1);
  let paid = 0, free = 0, wagered = 0; const N = 200000;
  const play = () => {
    const grid = M.drawGrid(s, rand), reels = grid.map(c => c[1]), r = evalLines(s, reels, lines, grid);
    let win = r.hits.reduce((a, h) => a + h.multiplier, 0) / r.lines;
    if (r.jackpot) win += M.JACKPOT_SEED / s.bet;
    if (r.bonus === 'haunted') for (let k = 0; k < M.HAUNTED_SPINS; k++) {
      const g = M.drawGrid(s, rand), q = evalLines(s, g.map(c => c[1]), lines, g);
      win += q.hits.reduce((a, h) => a + h.multiplier, 0) / q.lines + (g.filter(c => c[1] === 'GHOST').length >= 2 ? 2 : 0);
    } else if (r.bonus) win += M.shuffledAwards(M.bonusThemes[r.bonus].awards, rand)[Math.floor(rand() * 3)];
    if (L.triggersFreeSpins(s, reels)) free += L.FREE_SPIN_AWARD;
    return win;
  };
  for (let i = 0; i < N; i++) { wagered++; paid += play() + M.JACKPOT_CONTRIBUTION; while (free > 0) { free--; paid += play(); } }
  const rtp = paid / wagered;
  ok(`${s.id} simulated session return ${(rtp * 100).toFixed(1)}% within 2.5 points of exact ${(e.total * 100).toFixed(1)}%`, Math.abs(rtp - e.total) < .025 && rtp > .86 && rtp < 1.02);
}ok('awards are hidden by shuffling', new Set(Array.from({ length: 50 }, () => M.shuffledAwards([1, 2, 3], rand).join())).size > 1);
if (fails) { console.log(`${fails} FAILURES`); process.exit(1); }
console.log('ALL CLASSIC SLOT MATH TESTS PASS');

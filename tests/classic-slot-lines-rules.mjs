// Classic slot paylines: rules and simulated return for every classic machine.
// The single-line rule (lineResult) and the bonus awards are read from games.js;
// the line engine is the real slot-lines.js module.
import fs from 'node:fs';
const linesSrc = fs.readFileSync(new URL('../arcade/js/lounge/slot-lines.js', import.meta.url), 'utf8');
const { evaluateLines, lineOptions, gridFor, triggersFreeSpins, FREE_SPIN_AWARD } = await import('data:text/javascript;base64,' + Buffer.from(linesSrc).toString('base64'));

const games = fs.readFileSync(new URL('../arcade/js/lounge/games.js', import.meta.url), 'utf8');
const dataSrc = fs.readFileSync(new URL('../arcade/js/lounge/data.js', import.meta.url), 'utf8');
function extract(src, sig) {
  const start = src.indexOf(sig); let depth = 0, end = src.indexOf('{', start);
  for (let i = end; i < src.length; i++) { if (src[i] === '{') depth++; else if (src[i] === '}' && --depth === 0) return src.slice(start, i + 1); }
}
const lineResult = new Function(`${extract(games, 'function lineResult')}; return lineResult;`)();
const bonusThemes = new Function(`return ${extract(games, 'const bonusThemes = {').replace('const bonusThemes = ', '')};`)();
const STATIONS = (await import('data:text/javascript;base64,' + Buffer.from(dataSrc.replace(/^import .*$/gm, '')).toString('base64'))).STATIONS;
const slots = STATIONS.filter(s => s.kind === 'slot');

let fails = 0;
const ok = (name, cond, detail = '') => { if (!cond) fails++; console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${cond ? '' : ' ' + detail}`); };
const evalLines = (s, reels, wager, lines) => evaluateLines(s, reels, wager, lines, (sym, w) => lineResult(s, sym, w));

// 1. One line equals the original single-line rule exactly (old saves pay as before).
let same = true;
for (const s of slots) for (let k = 0; k < 400; k++) {
  const reels = Array.from({ length: s.reels }, (_, i) => s.symbols[(k * 7 + i * 3 + (k >> 2)) % s.symbols.length]);
  if (evalLines(s, reels, 20, 1).win !== lineResult(s, reels, 20).win) { same = false; break; }
}
ok('one line matches the original rule on every classic machine', same);

// 2. Window and line geometry.
const egypt = slots.find(s => s.id === 'egypt');
const g = gridFor(egypt, ['ANKH', 'ANKH', 'ANKH', 'ANKH', 'ANKH']);
ok('window is above / stop / below from the strip', g[0].join() === 'SCARAB,ANKH,SUN');
ok('line options', lineOptions(3).join() === '1,3,5' && lineOptions(5).join() === '1,5,10');
const ten = evalLines(egypt, ['ANKH', 'ANKH', 'ANKH', 'ANKH', 'ANKH'], 100, 10);
ok('top, centre and bottom rows all pay on a uniform stop', [1, 2, 3].every(l => ten.hits.some(h => h.line === l)), JSON.stringify(ten.hits.map(h => h.line)));
ok('wager is split across lines', ten.win === Math.floor(ten.hits.reduce((a, h) => a + h.multiplier, 0) * 100 / 10));
ok('invalid line count falls back to one line', evalLines(egypt, ['ANKH', 'SUN', 'GEM', 'CROWN', 'WILD'], 20, 7).lines === 1);
const v = evalLines(egypt, ['ANKH', 'SUN', 'CROWN', 'SUN', 'ANKH'], 50, 10); // V line: rows 0,1,2,1,0 -> SCARAB? check below
ok('bonus only from the centre line', evalLines(egypt, ['ANKH', 'ANKH', 'ANKH', 'GEM', 'GEM'], 20, 10).bonus === null);
ok('free spins trigger: WILD on centre of reels 2-4', triggersFreeSpins(egypt, ['GEM', 'WILD', 'WILD', 'WILD', 'SUN']) && !triggersFreeSpins(egypt, ['GEM', 'WILD', 'WILD', 'SUN', 'WILD']));
ok('Midnight Manor keeps its own haunted spins', !triggersFreeSpins(slots.find(s => s.id === 'haunt'), ['GHOST', 'WILD', 'WILD', 'WILD', 'BAT']));
ok('3-reel machines have no WILD free spins', !triggersFreeSpins(slots.find(s => s.id === 'fruit'), ['CHERRY', 'CHERRY', 'CHERRY']));
void v;

// 3. Exact return per machine by enumerating every stop combination.
// Line wins are averaged per line; bonus rounds, the jackpot (at its 5,000 floor,
// for a 20-credit bet) and free spins depend only on the centre line.
const report = [];
for (const s of slots) {
  const k = s.symbols.length, n = s.reels, total = k ** n, maxLines = lineOptions(n).at(-1);
  const bonusMean = s.bonus && bonusThemes[s.bonus] && s.bonus !== 'haunted' ? bonusThemes[s.bonus].awards.reduce((a, b) => a + b, 0) / bonusThemes[s.bonus].awards.length : 0;
  let one = 0, many = 0, extras = 0, fsHits = 0;
  for (let a = 0; a < total; a++) {
    const reels = []; let x = a; for (let i = 0; i < n; i++) { reels.push(s.symbols[x % k]); x = Math.floor(x / k); }
    one += evalLines(s, reels, 1, 1).win === 0 ? 0 : evaluateLines(s, reels, 1, 1, (sym, w) => lineResult(s, sym, w)).hits.reduce((t, h) => t + h.multiplier, 0);
    many += evaluateLines(s, reels, 1, maxLines, (sym, w) => lineResult(s, sym, w)).hits.reduce((t, h) => t + h.multiplier, 0) / maxLines;
    const c = lineResult(s, reels, 1);
    extras += (c.jackpot ? 5000 / 20 : 0) + (c.bonus && bonusThemes[c.bonus] && c.bonus !== 'haunted' ? bonusMean : 0);
    if (triggersFreeSpins(s, reels)) fsHits++;
  }
  const base = (one + extras) / total, fs = fsHits / total * FREE_SPIN_AWARD;
  report.push({ id: s.id, reels: n, lineRtp1: +(one / total * 100).toFixed(2), lineRtpMax: +(many / total * 100).toFixed(2), totalRtp: +(base * (1 + fs) * 100).toFixed(1), freeSpinsPer1000: +(fsHits / total * 1000).toFixed(2) });
}
console.table(report);
ok('line count never changes the long-run line return (exact)', report.every(r => Math.abs(r.lineRtp1 - r.lineRtpMax) < 0.01), JSON.stringify(report.filter(r => Math.abs(r.lineRtp1 - r.lineRtpMax) >= 0.01)));
ok('free spins are rare (under 5 triggers per 1,000 spins)', report.every(r => r.freeSpinsPer1000 < 5));
console.log('NOTE: totalRtp above 100% reflects the existing classic paytables, bonus awards and jackpot, unchanged by paylines.');
console.log(fails ? `${fails} FAILED` : 'ALL CLASSIC SLOT LINE TESTS PASS');
process.exitCode = fails ? 1 : 0;
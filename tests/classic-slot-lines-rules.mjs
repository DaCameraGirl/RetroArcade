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
const mathSrc = fs.readFileSync(new URL('../arcade/js/lounge/slot-math.js', import.meta.url), 'utf8');
const { lineResult, bonusThemes } = await import('data:text/javascript;base64,' + Buffer.from(mathSrc).toString('base64'));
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

// 3. The weighted payout model and its exact/simulated return live in
//    tests/classic-slot-math-rules.mjs.
console.log(fails ? `${fails} FAILED` : 'ALL CLASSIC SLOT LINE TESTS PASS');
process.exitCode = fails ? 1 : 0;

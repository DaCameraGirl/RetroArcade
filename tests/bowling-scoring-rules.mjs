// Unit tests for Championship Bowling frame scoring (computeBowlingScores).
// The function is read straight from the game module, so this checks the real code.
import fs from 'node:fs';
const src = fs.readFileSync(new URL('../arcade/js/games/neon_bowling.js', import.meta.url), 'utf8');
const start = src.indexOf('function computeBowlingScores');
let depth = 0, end = src.indexOf('{', start);
for (let i = end; i < src.length; i++) { if (src[i] === '{') depth++; else if (src[i] === '}' && --depth === 0) { end = i + 1; break; } }
const score = new Function(`${src.slice(start, end)}; return computeBowlingScores;`)();

let fails = 0;
const eq = (name, got, want) => { const ok = JSON.stringify(got) === JSON.stringify(want); if (!ok) fails++; console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${ok ? '' : `: got ${JSON.stringify(got)} want ${JSON.stringify(want)}`}`); };
const totals = r => score(r).frames.map(f => f.total);
const marks = r => score(r).frames.map(f => [f.r1, f.r2, f.r3].filter(x => x !== undefined).join(''));

eq('perfect game', score(Array(12).fill(10)).total, 300);
eq('gutter game', score(Array(20).fill(0)).total, 0);
eq('all nines', score(Array(10).fill([9, 0]).flat()).total, 90);
eq('all 5/5 spares', score([...Array(10).fill([5, 5]).flat(), 5]).total, 150);
eq('classic sample game', score([10, 7, 3, 9, 0, 10, 0, 8, 8, 2, 0, 6, 10, 10, 10, 8, 1]).total, 167);
eq('running totals', totals([10, 7, 3, 9, 0, 10, 0, 8, 8, 2, 0, 6, 10, 10, 10, 8, 1]), [20, 39, 48, 66, 74, 84, 90, 120, 148, 167]);
eq('pending strike hides later totals', totals([10, 3, 4].slice(0, 1).concat([3])), [null, null, null, null, null, null, null, null, null, null]);
eq('pending strike then open frame resolves', totals([10, 3, 4]).slice(0, 3), [17, 24, null]);
eq('pending spare blocks later frame totals', totals([5, 5]).slice(0, 2), [null, null]);
eq('10th frame strike then spare marks', marks([...Array(18).fill(0), 10, 7, 3]).at(-1), 'X7/');
eq('10th frame spare then strike marks', marks([...Array(18).fill(0), 6, 4, 10]).at(-1), '6/X');
eq('10th frame turkey marks', marks([...Array(18).fill(0), 10, 10, 10]).at(-1), 'XXX');
eq('10th frame open frame complete without third ball', totals([...Array(18).fill(0), 3, 4]).at(-1), 7);
eq('gutter marks', marks([0, 0]).at(0), '--');

console.log(fails ? `${fails} FAILED` : 'ALL BOWLING SCORING TESTS PASS');
process.exitCode = fails ? 1 : 0;

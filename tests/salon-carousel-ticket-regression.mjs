// Lucky Carousel regression: a TICKET on a reel where a WILD expands.
// Before the fix the screen kept showing the TICKET, while the rules engine treated that cell as a
// WILD and paid a line through it. This pins one exact round and checks the rules and the painted
// screen together. Pure Node (no browser or GPU).
import assert from 'node:assert/strict';
import { mkdtemp, copyFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

const lounge = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'arcade', 'js', 'lounge');
const dir = await mkdtemp(path.join(tmpdir(), 'salon-ticket-'));
await writeFile(path.join(dir, 'package.json'), '{"type":"module"}');
for (const f of ['salon-slots.js', 'salon-view.js']) await copyFile(path.join(lounge, f), path.join(dir, f));
// Stub sprites that carry their symbol name, so every drawImage call says what was painted.
await writeFile(path.join(dir, 'salon-symbols.js'), 'export function salonSymbol(name) { return { symbol: name }; }\n');

let draws = [];
const gradient = { addColorStop() {} };
const ctx = new Proxy({}, {
  get(target, key) {
    if (key in target) return target[key];
    if (key === 'drawImage') return (img, x, y, w, h) => { if (img?.symbol) draws.push({ symbol: img.symbol, cx: x + w / 2, cy: y + h / 2 }); };
    if (/^create(Linear|Radial)Gradient$/.test(key)) return () => gradient;
    if (key === 'measureText') return () => ({ width: 10 });
    return () => {};
  },
  set(target, key, value) { target[key] = value; return true; },
});
globalThis.OffscreenCanvas = class { constructor(w, h) { this.width = w; this.height = h; } getContext() { return ctx; } };
globalThis.Path2D = class { moveTo() {} lineTo() {} arc() {} ellipse() {} rect() {} bezierCurveTo() {} quadraticCurveTo() {} closePath() {} };

try {
  const { MACHINES, WILD, ROWS, playRound, evaluateLines } = await import(pathToFileURL(path.join(dir, 'salon-slots.js')));
  const { buildTimeline, paintSalon, shownWin } = await import(pathToFileURL(path.join(dir, 'salon-view.js')));
  const machine = MACHINES.carousel, bet = 20;

  // Pinned reel stops: reel 3 shows CLOVER / TICKET / WILD. The middle-row line runs through the TICKET.
  const STOPS = [0, 3, 9, 7, 11];
  const queue = values => { let i = 0; return () => values[i++] ?? 0; };
  const round = playRound('carousel', bet, queue(STOPS.map((s, reel) => (s + .5) / machine.strips[reel].length)));
  const TICKET_CELL = 2 * ROWS + 1;

  assert.deepEqual(round.stops, STOPS, 'pinned stops reproduce');
  assert.deepEqual(round.grid[2], ['CLOVER', 'TICKET', WILD], 'reel 3 lands a WILD with a TICKET');
  const step = round.steps[0];
  assert.deepEqual(step.wildReels, [2, 3]);
  assert.deepEqual(step.expanded[2], [WILD, 'TICKET', WILD], 'the WILD expands around the TICKET; the TICKET stays');
  assert.deepEqual(step.expanded[3], [WILD, WILD, WILD]);
  assert.ok(step.wins.every(w => !w.cells.includes(TICKET_CELL)), 'no paying line runs through the TICKET');
  assert.deepEqual(step.wins.map(w => [w.line, w.symbol, w.count, w.amount]), [[1, 'HORSESHOE', 4, 60]]);
  assert.equal(round.win, 60, 'corrected payout');
  // The old behaviour, filling the whole reel with WILD, paid 120 for the same screen.
  const oldGrid = round.grid.map(c => (c.includes(WILD) ? [WILD, WILD, WILD] : c));
  assert.equal(Math.floor(evaluateLines(machine, oldGrid, bet).reduce((a, w) => a + w.amount, 0)), 120, 'old payout differed');

  // Screen: every phase after the expansion must show the TICKET in that cell, and the shown win must match.
  const W = 960, H = 600;
  const top = H * .17, side = W * .045, cw = (W - side * 2) / 5, ch = (H - top - H * .13) / ROWS;
  const tl = buildTimeline(round, [0, 0, 0, 0, 0]);
  const scene = { machine, round, tl, start: 0, bet, idleStops: round.stops };
  const painted = t => {
    draws = [];
    paintSalon(ctx, W, H, scene, t);
    const last = {};
    for (const d of draws) {
      const reel = Math.floor((d.cx - side) / cw), row = Math.floor((d.cy - top) / ch);
      if (reel >= 0 && reel < 5 && row >= 0 && row < ROWS) last[reel * ROWS + row] = d.symbol;
    }
    return last;
  };
  const checked = [];
  for (const type of ['expand', 'wins', 'result']) {
    const seg = tl.segments.find(s => s.type === type);
    assert.ok(seg, 'timeline has phase ' + type);
    const t = Number.isFinite(seg.end) ? seg.end - 1 : seg.start + 500;
    const cells = painted(t);
    assert.equal(cells[TICKET_CELL], 'TICKET', `${type}: the TICKET cell shows a TICKET`);
    for (const row of [0, 2]) assert.equal(cells[2 * ROWS + row], WILD, `${type}: reel 3 row ${row + 1} shows a WILD`);
    for (let row = 0; row < ROWS; row++) assert.equal(cells[3 * ROWS + row], WILD, `${type}: reel 4 is all WILD`);
    checked.push(type);
  }
  assert.equal(shownWin(tl, round, tl.duration + 1), 60, 'the screen shows the credited win');
  console.log(JSON.stringify({ stops: STOPS, win: round.win, oldWin: 120, phases: checked }));
  console.log('carousel ticket/wild regression: pass');
} finally {
  await rm(dir, { recursive: true, force: true });
}

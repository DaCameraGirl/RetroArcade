// Lucky Carousel regression: a TICKET on a reel where a WILD expands.
// The corrected rule: the WILD covers its reel except the TICKET, which stays visible and keeps
// counting toward the wheel. The original bug painted a TICKET while the rules paid it as a WILD.
// This pins one exact round on the curved 3-4-5-4-3 reels and checks the rules and the painted
// screen together. Pure Node (no browser or GPU).
import assert from 'node:assert/strict';
import { mkdtemp, copyFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

const lounge = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'arcade', 'js', 'lounge');
const dir = await mkdtemp(path.join(tmpdir(), 'salon-ticket-'));
await writeFile(path.join(dir, 'package.json'), '{"type":"module"}');
for (const f of ['salon-slots.js', 'salon-view.js', 'salon-fx.js', 'salon-aurora.js', 'salon-lantern.js', 'salon-carousel.js']) await copyFile(path.join(lounge, f), path.join(dir, f));
// Stub sprites that carry their symbol name, so every drawImage call says what was painted.
await writeFile(path.join(dir, 'salon-symbols.js'), 'export function salonSymbol(name) { return { symbol: name }; }\n');

// A mock 2D context that tracks translate/scale, so a symbol's drawn centre is in screen pixels.
let draws = [];
let tf = { x: 0, y: 0, sx: 1, sy: 1 };
const stack = [];
const gradient = { addColorStop() {} };
const ctx = new Proxy({}, {
  get(target, key) {
    if (key in target) return target[key];
    if (key === 'save') return () => stack.push({ ...tf });
    if (key === 'restore') return () => { tf = stack.pop() || { x: 0, y: 0, sx: 1, sy: 1 }; };
    if (key === 'translate') return (x, y) => { tf.x += x * tf.sx; tf.y += y * tf.sy; };
    if (key === 'scale') return (a, b) => { tf.sx *= a; tf.sy *= b; };
    if (key === 'setTransform' || key === 'resetTransform') return () => { tf = { x: 0, y: 0, sx: 1, sy: 1 }; };
    if (key === 'drawImage') return (img, ...a) => {
      if (!img?.symbol) return;
      const [x, y, w, h] = a.length >= 8 ? a.slice(4) : a;
      draws.push({ symbol: img.symbol, cx: tf.x + (x + (w || 0) / 2) * tf.sx, cy: tf.y + (y + (h || 0) / 2) * tf.sy });
    };
    if (/^create(Linear|Radial|Conic)Gradient$/.test(key)) return () => gradient;
    if (key === 'createPattern') return () => ({});
    if (key === 'measureText') return () => ({ width: 10 });
    if (key === 'getImageData') return () => ({ data: new Uint8ClampedArray(4) });
    return () => {};
  },
  set(target, key, value) { target[key] = value; return true; },
});
globalThis.OffscreenCanvas = class { constructor(w, h) { this.width = w; this.height = h; } getContext() { return ctx; } };
globalThis.Path2D = class { moveTo() {} lineTo() {} arc() {} ellipse() {} rect() {} bezierCurveTo() {} quadraticCurveTo() {} closePath() {} };

try {
  const { MACHINES, WILD, playRound, evaluateWays, cellId } = await import(pathToFileURL(path.join(dir, 'salon-slots.js')));
  const { buildTimeline, paintSalon, shownWin, SCREEN } = await import(pathToFileURL(path.join(dir, 'salon-view.js')));
  const { geometry } = await import(pathToFileURL(path.join(dir, 'salon-carousel.js')));
  const machine = MACHINES.carousel, bet = 20;

  // Pinned stops: the centre reel shows RIBBON / CHIME / WILD / CLOVER / TICKET.
  const STOPS = [0, 2, 29, 19, 0];
  const queue = values => { let i = 0; return () => values[i++] ?? 0; };
  const round = playRound('carousel', bet, queue(STOPS.map((s, reel) => (s + .5) / machine.strips[reel].length)));
  const TICKET_CELL = cellId(machine, 2, 4);

  assert.deepEqual(round.stops, STOPS, 'pinned stops reproduce');
  assert.deepEqual(round.grid[2], ['RIBBON', 'CHIME', WILD, 'CLOVER', 'TICKET'], 'centre reel lands a WILD with a TICKET');
  assert.equal(round.chain, undefined, 'no wheel: fewer than 3 tickets');
  const step = round.steps[0];
  assert.deepEqual(step.wildReels, [2]);
  assert.deepEqual(step.expanded[2], [WILD, WILD, WILD, WILD, 'TICKET'], 'the WILD expands around the TICKET; the TICKET stays');
  assert.ok(step.wins.every(w => !w.cells.includes(TICKET_CELL)), 'no paying way runs through the TICKET');
  assert.equal(round.win, 22, 'corrected payout');
  // The old behaviour, filling the whole reel with WILD, paid more for the same screen.
  const oldGrid = round.grid.map(c => (c.includes(WILD) ? c.map(() => WILD) : c));
  const oldWin = Math.floor(evaluateWays(machine, oldGrid, bet).reduce((a, w) => a + w.amount, 0));
  assert.equal(oldWin, 27, 'old payout differed');

  // Screen: every phase after the expansion shows the TICKET in that cell, and WILD in the others.
  const [W, H] = SCREEN.carousel;
  const G = geometry(W, H);
  const cellAt = (cx, cy) => {
    for (const [reel, r] of G.reels.entries()) {
      if (Math.abs(cx - r.cx) > r.pw / 2) continue;
      const row = Math.floor((cy - r.top) / G.ch);
      if (row >= 0 && row < r.rows) return cellId(machine, reel, row);
    }
    return -1;
  };
  const tl = buildTimeline(round, [0, 0, 0, 0, 0]);
  const scene = { machine, round, tl, start: 0, bet, idleStops: round.stops, gatesDone: 0, choices: [], reduced: false };
  const painted = t => {
    draws = []; tf = { x: 0, y: 0, sx: 1, sy: 1 }; stack.length = 0;
    paintSalon(ctx, W, H, scene, t);
    const last = {};
    for (const d of draws) { const id = cellAt(d.cx, d.cy); if (id >= 0) last[id] = d.symbol; }
    return last;
  };
  const checked = [];
  for (const type of ['wins', 'result']) {
    const seg = tl.segments.find(s => s.type === type);
    assert.ok(seg, 'timeline has phase ' + type);
    const t = Number.isFinite(seg.end) && seg.end > seg.start ? seg.end - 1 : seg.start + 500;
    const cells = painted(t);
    assert.equal(cells[TICKET_CELL], 'TICKET', `${type}: the TICKET cell shows a TICKET`);
    for (const row of [0, 1, 2, 3]) assert.equal(cells[cellId(machine, 2, row)], WILD, `${type}: centre reel row ${row + 1} shows a WILD`);
    checked.push(type);
  }
  // During the expansion itself the TICKET never turns into a WILD.
  const expand = tl.segments.find(s => s.type === 'expand');
  assert.ok(expand, 'timeline has an expand phase');
  for (const f of [.25, .6, .99]) assert.notEqual(painted(expand.start + (expand.end - expand.start) * f)[TICKET_CELL], WILD, 'expand never paints the TICKET as WILD');
  checked.push('expand');
  assert.equal(shownWin(tl, round, tl.duration + 1), 22, 'the screen shows the credited win');
  console.log(JSON.stringify({ stops: STOPS, win: round.win, oldWin, phases: checked }));
  console.log('carousel ticket/wild regression: pass');
} finally {
  await rm(dir, { recursive: true, force: true });
}

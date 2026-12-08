// Grand Salon presentation smoke test (pure Node, no browser or GPU).
// Paints every timeline phase of many real rounds onto a recording mock 2D context,
// so runtime errors in any phase (cascade, hold & spin, wheel, skip) surface cheaply.
import assert from 'node:assert/strict';
import { mkdtemp, copyFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

const lounge = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'arcade', 'js', 'lounge');
const dir = await mkdtemp(path.join(tmpdir(), 'salon-'));
await writeFile(path.join(dir, 'package.json'), '{"type":"module"}');
for (const f of ['salon-slots.js', 'salon-symbols.js', 'salon-view.js']) await copyFile(path.join(lounge, f), path.join(dir, f));

let calls = 0;
const gradient = { addColorStop() {} };
const ctx = new Proxy({}, {
  get(target, key) {
    if (key in target) return target[key];
    if (/^create(Linear|Radial)Gradient$/.test(key)) return () => gradient;
    if (key === 'measureText') return () => ({ width: 10 });
    return (...args) => { calls++; for (const a of args) if (typeof a === 'number') assert.ok(Number.isFinite(a), `non-finite argument to ${String(key)}`); };
  },
  set(target, key, value) { target[key] = value; return true; },
});
globalThis.OffscreenCanvas = class { constructor(w, h) { this.width = w; this.height = h; } getContext() { return ctx; } };
globalThis.Path2D = class { moveTo() {} lineTo() {} arc() {} ellipse() {} rect() {} bezierCurveTo() {} quadraticCurveTo() {} closePath() {} };

try {
  const { playRound, MACHINES } = await import(pathToFileURL(path.join(dir, 'salon-slots.js')));
  const { buildTimeline, paintSalon, shownWin, wheelAngle } = await import(pathToFileURL(path.join(dir, 'salon-view.js')));
  const seeded = seed => { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); };
  const seen = {};
  for (const id of Object.keys(MACHINES)) {
    const machine = MACHINES[id];
    paintSalon(ctx, 960, 600, { machine, round: null, bet: machine.bet, idleStops: [0, 0, 0, 0, 0] }, 0);
    const rng = seeded(99 + id.length);
    let painted = 0;
    for (let n = 0; n < 6000; n++) {
      const round = playRound(id, machine.bet, rng);
      const interesting = round.feature || round.win > 0 || n < 20;
      if (!interesting) continue;
      const tl = buildTimeline(round, machine.strips.map(() => 0), n % 7 === 0);
      assert.ok(Number.isFinite(tl.duration) && tl.duration > 0);
      assert.equal(tl.segments.at(-1).type, 'result');
      for (let i = 1; i < tl.segments.length; i++) assert.ok(tl.segments[i].start >= tl.segments[i - 1].start - 1e-6, 'segments ordered');
      assert.ok(tl.events.every((e, i) => !i || e.t >= tl.events[i - 1].t), 'events sorted');
      assert.equal(shownWin(tl, round, tl.duration + 1), round.win, 'final shown win equals the credited win');
      assert.ok(shownWin(tl, round, tl.duration / 2) <= round.win, 'running win never exceeds the total');
      const scene = { machine, round, tl, start: 0, bet: round.bet, idleStops: round.stops };
      const types = new Set();
      for (const seg of tl.segments) {
        const end = Number.isFinite(seg.end) ? seg.end : seg.start + 4000;
        for (const f of [0, .3, .6, .99]) {
          const t = seg.start + (end - seg.start) * f;
          paintSalon(ctx, 960, 600, scene, t);
          paintSalon(ctx, 512, 320, scene, t);
          if (id === 'carousel') { const a = wheelAngle(scene, t); assert.ok(a == null || Number.isFinite(a)); }
        }
        types.add(seg.type);
      }
      for (const t of types) seen[`${id}:${t}`] = (seen[`${id}:${t}`] || 0) + 1;
      if (++painted >= 160) break;
    }
  }
  const required = ['aurora:spin', 'aurora:wins', 'aurora:shatter', 'aurora:fall', 'aurora:result',
    'lantern:wins', 'lantern:holdIntro', 'lantern:respin', 'lantern:collect',
    'carousel:expand', 'carousel:wins', 'carousel:wheelIntro', 'carousel:wheel', 'carousel:wheelWin'];
  for (const key of required) assert.ok(seen[key], 'phase painted: ' + key);
  console.log(JSON.stringify({ phases: seen, drawCalls: calls }, null, 1));
  console.log('salon view smoke: pass');
} finally {
  await rm(dir, { recursive: true, force: true });
}

// Grand Salon presentation smoke test (pure Node, no browser or GPU).
// Paints every timeline phase of many real rounds of all three machines onto a recording mock 2D
// context, at full and reduced effects, plus the cabinet upper displays. It also walks the
// interaction gates (launch, chest picks, wheel pulls) and the skip path, so runtime errors in any
// stage surface cheaply.
import assert from 'node:assert/strict';
import { mkdtemp, copyFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

const lounge = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'arcade', 'js', 'lounge');
const dir = await mkdtemp(path.join(tmpdir(), 'salon-'));
await writeFile(path.join(dir, 'package.json'), '{"type":"module"}');
for (const f of ['salon-slots.js', 'salon-symbols.js', 'salon-view.js', 'salon-fx.js', 'salon-aurora.js', 'salon-lantern.js', 'salon-carousel.js']) await copyFile(path.join(lounge, f), path.join(dir, f));

let calls = 0;
const gradient = { addColorStop(o) { assert.ok(o >= 0 && o <= 1, 'gradient stop out of range: ' + o); } };
const ctx = new Proxy({}, {
  get(target, key) {
    if (key in target) return target[key];
    if (/^create(Linear|Radial|Conic)Gradient$/.test(key)) return (...a) => { for (const v of a) assert.ok(Number.isFinite(v), 'non-finite gradient argument'); return gradient; };
    if (key === 'measureText') return () => ({ width: 10 });
    if (key === 'getImageData') return () => ({ data: new Uint8ClampedArray(4) });
    if (key === 'createPattern') return () => ({});
    return (...args) => {
      calls++;
      for (const a of args) if (typeof a === 'number') assert.ok(Number.isFinite(a), `non-finite argument to ${String(key)}`);
      if ((key === 'arc' || key === 'ellipse') && args.length > 2) assert.ok(args[2] >= 0 && (key === 'arc' || args[3] >= 0), `negative radius in ${key}`);
    };
  },
  set(target, key, value) { target[key] = value; return true; },
});
globalThis.OffscreenCanvas = class { constructor(w, h) { this.width = w; this.height = h; } getContext() { return ctx; } };
globalThis.Path2D = class { moveTo() {} lineTo() {} arc() {} ellipse() {} rect() {} roundRect() {} bezierCurveTo() {} quadraticCurveTo() {} closePath() {} };

try {
  const { playRound, MACHINES } = await import(pathToFileURL(path.join(dir, 'salon-slots.js')));
  const V = await import(pathToFileURL(path.join(dir, 'salon-view.js')));
  const { buildTimeline, paintSalon, paintTopper, shownWin, stageInfo, holdAtGate, passGate, finishScene, pendingGate, wheelAngles, SCREEN } = V;
  const seeded = seed => { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); };
  const REQUIRED = {
    aurora: ['drop', 'wins', 'shatter', 'fall', 'comets', 'warp', 'constellation', 'voyageEnd', 'result'],
    lantern: ['spin', 'wins', 'holdIntro', 'doors', 'respin', 'collect', 'courtEnd', 'chamberIntro', 'chest', 'chamberEnd', 'result'],
    carousel: ['spin', 'expand', 'wins', 'tickets', 'wheelSpin', 'wheelLand', 'rideIntro', 'rspin', 'rexpand', 'rwins', 'rideEnd', 'result'],
  };
  const GATES = { aurora: ['launch'], lantern: ['pick'], carousel: ['pull'] };
  const report = {};
  for (const id of Object.keys(MACHINES)) {
    const machine = MACHINES[id];
    const [W, H] = SCREEN[id];
    assert.ok(W > 0 && H > 0, 'screen size for ' + id);
    const idle = { machine, round: null, bet: machine.bet, idleStops: machine.strips.map(() => 0) };
    paintSalon(ctx, W, H, idle, 0);
    paintTopper(ctx, 384, 180, idle, 0);
    const rng = seeded(99 + id.length);
    const seen = new Set(), gateKinds = new Set(), features = new Set();
    let painted = 0, stages = 0, see3d = 0;
    for (let n = 0; n < 40000; n++) {
      const round = playRound(id, machine.bet, rng);
      const interesting = round.feature && !features.has(round.feature) || round.voyage?.constellationWin || round.grand || round.chamber?.doubled || round.ride || n < 25;
      if (!interesting) continue;
      if (round.feature) features.add(round.feature);
      for (const reduced of [false, true]) {
        const tl = buildTimeline(round, machine.strips.map(() => 0), false);
        assert.ok(tl.duration > 0 && tl.duration < 600000, `${id} timeline length ${tl.duration}`);
        assert.ok(tl.segments.every((s, i) => s.end >= s.start && (i === 0 || s.start >= tl.segments[i - 1].start)), `${id} segments are ordered`);
        const marks = tl.marks.map(m => m.total);
        assert.ok(marks.every((v, i) => i === 0 || v >= marks[i - 1]), `${id} win marks never go down`);
        assert.ok(tl.gates.every(g => g.t >= 0 && g.t <= tl.duration), `${id} gates inside the timeline`);
        // Walk the round through its gates the way the controller does, painting as we go.
        const scene = { machine, round, tl, start: 0, bet: machine.bet, idleStops: round.stops, gatesDone: 0, choices: [], reduced };
        let now = 0, guard = 0;
        while (now - scene.start < tl.duration || pendingGate(scene)) {
          assert.ok(guard++ < 4000, `${id} replay stalls`);
          const gate = holdAtGate(scene, now);
          if (gate) {
            gateKinds.add(gate.kind);
            paintSalon(ctx, W, H, scene, now);
            passGate(scene, gate.kind === 'pick' ? (scene.choices.length * 5) % (gate.of || 12) : undefined);
          }
          const info = stageInfo(scene, now);
          seen.add(info.segment);
          if (info.stage) stages++;
          if (info.see3d) see3d++;
          assert.ok(['seat', 'screen', 'topper'].includes(info.shot), 'known camera shot ' + info.shot);
          paintSalon(ctx, W, H, scene, now);
          if (n % 3 === 0) paintTopper(ctx, 384, 180, scene, now);
          if (id === 'carousel') { const a = wheelAngles(scene, now); for (const k of ['prize', 'golden', 'jackpot']) assert.ok(Number.isFinite(a[k]), 'wheel angle ' + k); }
          const shown = shownWin(tl, round, now - scene.start);
          assert.ok(shown >= 0 && shown <= round.win, `${id} shown win ${shown} within ${round.win}`);
          painted++;
          now += reduced ? 450 : 170;
        }
        // The settled frame (the result card stays up until the next spin).
        seen.add(stageInfo(scene, now + 600).segment);
        paintSalon(ctx, W, H, scene, now + 600);
        if (round.chamber) assert.equal(new Set(scene.choices).size, scene.choices.length, 'each chest opened once');
        assert.equal(shownWin(tl, round, tl.duration + 1), round.win, `${id} final shown win equals the round win`);
        // Skip: from the first frame, fast-forward past every gate to the end.
        const skip = { ...scene, start: 0, gatesDone: 0, choices: [], waiting: null };
        finishScene(skip, 1000);
        assert.equal(pendingGate(skip), null, 'skip passes every gate');
        assert.equal(shownWin(tl, round, 1000 - skip.start), round.win, 'skip shows the full win');
        paintSalon(ctx, W, H, skip, 1000);
      }
    }
    for (const type of REQUIRED[id]) assert.ok(seen.has(type), `${id}: phase ${type} was painted`);
    for (const kind of GATES[id]) assert.ok(gateKinds.has(kind), `${id}: gate ${kind} was reached`);
    assert.ok(stages > 0, `${id} has full-screen stages`);
    if (id === 'carousel') assert.ok(see3d > 0, 'the carousel wheel stage shows the 3D wheel');
    report[id] = { painted, phases: seen.size, gates: [...gateKinds], features: [...features] };
  }
  assert.ok(calls > 100000, 'painters drew');
  console.log(JSON.stringify(report));
  console.log('salon view smoke: pass');
} finally {
  await rm(dir, { recursive: true, force: true });
}

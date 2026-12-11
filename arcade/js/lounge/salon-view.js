// Grand Salon presentation: turns a decided round into a timeline and paints any moment of it.
// Each machine has its own module with its own screen shape, scenery and bonus stages:
//   salon-aurora.js (portrait celestial field), salon-lantern.js (palace facade, lantern court,
//   treasure chamber) and salon-carousel.js (curved carnival drum and the three-tier wheel).
// The seated panel and the 3D cabinet screens share these painters, so the cabinet always
// shows what the player sees.
//
// Interaction gates: some bonus moments wait for the guest (launch the voyage, open a chest,
// pull the wheel). A gate freezes the replay clock at a fixed time until it is passed. The round's
// outcome is already decided, so a gate never changes a payout, and every gate passes on its own
// after a short wait, so an idle guest or the cabinet attract loop never stalls.
import * as aurora from './salon-aurora.js';
import * as lantern from './salon-lantern.js';
import * as carousel from './salon-carousel.js';
import { MACHINES } from './salon-slots.js';

const VIEWS = { aurora, lantern, carousel };
export const SCREEN = Object.fromEntries(Object.entries(VIEWS).map(([id, v]) => [id, v.SIZE]));
export const GATE_AUTO_MS = 9000;

export function buildTimeline(round, fromStops, fast = false) {
  const tl = VIEWS[round.id].timeline(round, fromStops, fast);
  tl.machine = MACHINES[round.id];
  tl.gates ||= [];
  return tl;
}

export const segmentAt = (tl, t) => tl.segments.find(s => t >= s.start && t < s.end) || tl.segments.at(-1);

export function shownWin(tl, round, t) {
  let total = 0;
  for (const m of tl.marks) if (t >= m.t) total = m.total;
  return t >= tl.duration ? round.win : Math.min(round.win, Math.floor(total));
}

// scene: { machine, round, tl, start, idleStops, bet, gatesDone, choices, waiting, reduced, message }
export function paintSalon(g, W, H, scene, now) {
  g.save();
  g.clearRect(0, 0, W, H);
  VIEWS[scene.machine.id].paint(g, W, H, scene, now);
  g.restore();
}

// Upper (topper) display for dual-screen cabinets; returns false when the machine has none.
export function paintTopper(g, W, H, scene, now) {
  const view = VIEWS[scene.machine.id];
  if (!view.paintTopper) return false;
  g.save(); g.clearRect(0, 0, W, H); view.paintTopper(g, W, H, scene, now); g.restore();
  return true;
}

// ---- Gates (pure: the controller and the cabinets call these with the shared scene) ----
export const pendingGate = scene => scene.tl?.gates?.[scene.gatesDone || 0] || null;

// Hold the clock at the next gate once it is reached. Returns the gate being waited on, or null.
export function holdAtGate(scene, now) {
  const gate = pendingGate(scene);
  if (!gate || now - scene.start < gate.t) { scene.waiting = null; return null; }
  scene.start = now - gate.t;
  scene.waitingSince ??= now;
  scene.waiting = gate;
  return gate;
}

// Pass the next gate. For a chest pick, `choice` is the chest index; otherwise ignored.
export function passGate(scene, choice) {
  const gate = pendingGate(scene);
  if (!gate) return false;
  scene.choices ||= [];
  if (gate.kind === 'pick') {
    const open = new Set(scene.choices);
    const pick = Number.isInteger(choice) && choice >= 0 && choice < gate.of && !open.has(choice) ? choice : autoChoice(scene, open, gate.of);
    if (pick == null) return false;
    scene.choices.push(pick);
  }
  scene.gatesDone = (scene.gatesDone || 0) + 1;
  scene.waiting = null; scene.waitingSince = null;
  return true;
}

// An unopened chest chosen from the round's stops, so automatic picks are stable.
function autoChoice(scene, open, of) {
  const seed = (scene.round?.stops || [0]).reduce((a, s, i) => a + s * (i + 3), 7) + scene.choices.length * 5;
  for (let k = 0; k < of; k++) { const i = (seed + k * 7) % of; if (!open.has(i)) return i; }
  return null;
}

// Fast-forward: pass every gate and jump to the end of the presentation.
export function finishScene(scene, now) {
  while (pendingGate(scene)) passGate(scene);
  scene.start = now - scene.tl.duration;
}

// Stage, camera shot and gate for the current moment, for the seated panel and the camera.
export function stageInfo(scene, now) {
  if (!scene?.round || !scene.tl) return { stage: false, see3d: false, shot: 'seat', gate: null, segment: null };
  const seg = segmentAt(scene.tl, now - scene.start);
  return { stage: !!seg.stage, see3d: !!seg.see3d && !scene.reduced3d, shot: seg.shot || 'seat', gate: scene.waiting || null, segment: seg.type };
}

// Wheel ring angles for the Lucky Carousel's physical topper wheel (radians).
export function wheelAngles(scene, now) {
  return carousel.wheelAngles(scene, now);
}

// Lucky Carousel presentation: an extravagant mechanical carnival. Five curved reels of 3-4-5-4-3
// symbols are mounted around a carousel drum under a striped big-top canopy; expanding wilds roll
// down as gilded banners; tickets ride up to the three-ring prize wheel (Prize, Golden, Jackpot),
// which the cabinet's physical wheel mirrors; RIDE starts the Carousel Ride with sticky wild reels.
import { MACHINES, WHEELS, WHEEL_NAMES, RIDE_SPINS, WILD, windowAt, cellId } from './salon-slots.js';
import { TAU, clamp, ease, easeInOut, back, fmt, hash, text, glow, gilt, layer, banner, winPlate, drawSymbol, vignette, SERIF } from './salon-fx.js';

const M = MACHINES.carousel;
const C = M.cols, ROWS = M.rows;
export const SIZE = [1280, 800];
const GOLD = ['#fff3d6', '#ffe08a', '#b37b2c', '#ffe7a6'];
const RINGS = ['prize', 'golden', 'jackpot'];

export function geometry(W, H) {
  const ch = H * .118, cy = H * .525, radius = W * .55, base = W * .17;
  const reels = Array.from({ length: C }, (_, reel) => {
    const theta = (reel - 2) * .4;
    const cx = W / 2 + radius * Math.sin(theta), squash = Math.cos(theta), pw = base * squash;
    const h = ROWS[reel] * ch;
    return { theta, cx, squash, pw, top: cy - h / 2, h, rows: ROWS[reel] };
  });
  return { W, H, ch, cy, reels, center: (reel, row) => { const r = reels[reel]; return [r.cx, r.top + (row + .5) * ch]; } };
}

// ---- Timeline ---------------------------------------------------------------------
const turnsFor = ring => (ring === 'jackpot' ? 3 : ring === 'golden' ? 4 : 5);
function wheelTargets(round) {
  const at = { prize: 0, golden: 0, jackpot: 0 };
  return (round.chain || []).map(({ wheel, segment }) => {
    const n = WHEELS[wheel].length, seg = TAU / n;
    const final = (TAU - (segment + .5) * seg) % TAU;
    const from = at[wheel];
    const delta = ((final - from) % TAU + TAU) % TAU;
    const target = from + turnsFor(wheel) * TAU + delta;
    at[wheel] = target;
    return { wheel, segment, from, target };
  });
}

export function timeline(round, fromStops, fast) {
  const k = fast ? .55 : 1;
  const segments = [], events = [], marks = [], gates = [];
  const add = (type, start, length, data = {}) => { segments.push({ type, start, end: start + length * k, ...data }); return start + length * k; };
  const reelSpin = (stops, from, startT, tease = false) => {
    const stopAt = stops.map((_, reel) => startT + (520 + reel * 170 + (tease && reel === C - 1 ? 1000 : 0)) * k);
    stopAt.forEach((t, reel) => events.push({ t, sfx: reel === C - 1 && tease ? 'salonTease' : 'carouselStop', rate: 1 + reel * .05 }));
    if (tease) events.push({ t: stopAt[C - 2] + 60, sfx: 'salonTeaseRise' });
    return { stopAt: stopAt.map(x => x - startT), end: (stopAt.at(-1) - startT) / k + 160 };
  };
  const tease = round.grid[0].includes('TICKET') && round.grid[2].includes('TICKET');
  const first = reelSpin(round.stops, fromStops, 0, tease);
  events.push({ t: 0, sfx: 'carouselOrgan' });
  let t = add('spin', 0, first.end, { stopAt: first.stopAt, from: fromStops, tease, stops: round.stops });
  let running = 0;
  const step = round.steps[0];
  if (step.wildReels.length) { events.push({ t, sfx: 'salonExpand' }); t = add('expand', t, 800); }
  if (step.wins.length) { events.push({ t, sfx: 'carouselWin' }); t = add('wins', t, 1050); running += step.win; marks.push({ t, total: running }); }
  if (round.chain) {
    events.push({ t, sfx: 'salonFeature' });
    t = add('tickets', t, 1600, { shot: 'topper' });
    const targets = wheelTargets(round);
    targets.forEach((w, i) => {
      gates.push({ t, kind: 'pull', label: `SPIN THE ${WHEEL_NAMES[w.wheel]}`, wheel: w.wheel });
      const spinStart = t;
      t = add('wheelSpin', t, w.wheel === 'jackpot' ? 3600 : 4300, { stage: true, see3d: true, shot: 'topper', ring: w.wheel, chainIndex: i, from: w.from, target: w.target });
      const n = 48;
      for (let c = 0; c < n; c++) events.push({ t: spinStart + (t - spinStart) * (1 - (1 - c / n) ** .45), sfx: 'salonClick', vol: .5, rate: w.wheel === 'jackpot' ? 1.3 : w.wheel === 'golden' ? 1.15 : 1 });
      const s = WHEELS[w.wheel][w.segment];
      events.push({ t, sfx: s.kind ? 'salonFeature' : s.label ? 'salonJackpot' : 'carouselWin' });
      t = add('wheelLand', t, 1400, { stage: true, see3d: true, shot: 'topper', ring: w.wheel, chainIndex: i });
      if (!s.kind) { running += s.x * round.bet; marks.push({ t, total: running }); }
    });
    if (round.ride) {
      const ride = round.ride;
      events.push({ t, sfx: 'carouselOrgan', rate: .9 });
      t = add('rideIntro', t, 1700, { stage: true, shot: 'screen' });
      ride.spins.forEach((spin, n) => {
        const prevStops = n ? ride.spins[n - 1].stops : round.stops;
        const r = reelSpin(spin.stops, prevStops, t);
        t = add('rspin', t, r.end, { stage: true, ride: n, stopAt: r.stopAt, from: prevStops, stops: spin.stops });
        if (spin.fresh.length) { events.push({ t, sfx: 'salonExpand' }); t = add('rexpand', t, 750, { stage: true, ride: n }); }
        if (spin.wins.length) { events.push({ t, sfx: 'carouselWin', rate: 1 + n * .03 }); t = add('rwins', t, 900, { stage: true, ride: n }); running += spin.win; marks.push({ t, total: running }); }
      });
      t = add('rideEnd', t, 1700, { stage: true, ride: ride.spins.length - 1 });
    }
  }
  if (round.win >= round.bet * 20) events.push({ t, sfx: 'salonJackpot' });
  else if (round.win > 0) events.push({ t, sfx: 'salonResult' });
  segments.push({ type: 'result', start: t, end: Infinity });
  return { segments, events: events.sort((a, b) => a.t - b.t), duration: t, marks, gates };
}

// Ring angles at a moment of the round (radians). The cabinet's physical wheel uses these.
export function wheelAngles(scene, now) {
  const out = { prize: 0, golden: 0, jackpot: 0, active: null, spinning: false };
  if (!scene?.round?.chain || !scene.tl) return out;
  const t = now - scene.start;
  for (const s of scene.tl.segments) {
    if (s.type !== 'wheelSpin') continue;
    if (t < s.start) { if (out.active == null) out[s.ring] = s.from; continue; }
    const q = clamp((t - s.start) / (s.end - s.start));
    out[s.ring] = s.from + (s.target - s.from) * (1 - (1 - q) ** 3.2);
    out.active = s.ring; out.spinning = q < 1;
  }
  return out;
}

// ---- Scenery ----------------------------------------------------------------------
function fairground(W, H, ride) {
  return layer(ride ? 'carousel-ride' : 'carousel-fair', W, H, (g) => {
    const sky = g.createLinearGradient(0, 0, 0, H);
    if (ride) { sky.addColorStop(0, '#3b0a2e'); sky.addColorStop(.6, '#7a2a3a'); sky.addColorStop(1, '#e0905a'); }
    else { sky.addColorStop(0, '#12041f'); sky.addColorStop(.6, '#3a0d3e'); sky.addColorStop(1, '#5a1a40'); }
    g.fillStyle = sky; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 140; i++) { g.fillStyle = `rgba(255,240,220,${hash(i) * .7})`; g.beginPath(); g.arc(hash(i + 1) * W, hash(i + 2) * H * .5, hash(i + 3) * 1.5 + .3, 0, TAU); g.fill(); }
    // Big-top tent on the left, booths along the horizon.
    const tx = W * .1, ty = H * .78;
    for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? '#f6dfe9' : '#b8285e'; g.beginPath(); g.moveTo(tx, ty - H * .36); g.lineTo(tx - W * .12 + i * W * .03, ty); g.lineTo(tx - W * .12 + (i + 1) * W * .03, ty); g.fill(); }
    g.fillStyle = '#ffd36b'; g.beginPath(); g.arc(tx, ty - H * .37, W * .008, 0, TAU); g.fill();
    g.fillStyle = 'rgba(20,4,24,.8)'; g.fillRect(0, H * .78, W, H * .22);
    for (let i = 0; i < 12; i++) { const x = W * (i / 11), h = H * (.04 + hash(i + 20) * .05); g.fillStyle = i % 2 ? '#3a0d3e' : '#2a0a2e'; g.fillRect(x - W * .03, H * .78 - h, W * .06, h); }
    // Floor: polished boards with a reflection band.
    const floor = g.createLinearGradient(0, H * .85, 0, H);
    floor.addColorStop(0, ride ? '#6a2a1a' : '#2a0a24'); floor.addColorStop(1, '#0c0310');
    g.fillStyle = floor; g.fillRect(0, H * .86, W, H * .14);
  });
}

function ferris(g, W, H, now, reduced) {
  const cx = W * .9, cy = H * .5, r = H * .3, a = (reduced ? now * .2 : now) / 9000;
  g.save(); g.strokeStyle = 'rgba(255,200,240,.25)'; g.lineWidth = 2;
  g.beginPath(); g.arc(cx, cy, r, 0, TAU); g.stroke();
  for (let i = 0; i < 12; i++) {
    const b = a + i / 12 * TAU, x = cx + Math.cos(b) * r, y = cy + Math.sin(b) * r;
    g.beginPath(); g.moveTo(cx, cy); g.lineTo(x, y); g.stroke();
    g.fillStyle = (Math.floor(now / 300) + i) % 3 ? '#ffd36b' : '#ff6aa8'; g.beginPath(); g.arc(x, y, H * .008, 0, TAU); g.fill();
  }
  g.beginPath(); g.moveTo(cx - r * .3, H * .86); g.lineTo(cx, cy); g.lineTo(cx + r * .3, H * .86); g.stroke();
  g.restore();
}

function canopy(g, W, H, now) {
  const stripes = 18, depth = H * .13;
  for (let i = 0; i < stripes; i++) {
    const x0 = i / stripes * W, x1 = (i + 1) / stripes * W;
    g.fillStyle = i % 2 ? '#fff0f6' : '#d93f86';
    g.beginPath(); g.moveTo(W / 2, -H * .2); g.lineTo(x0, depth); g.lineTo(x1, depth); g.fill();
    g.beginPath(); g.arc((x0 + x1) / 2, depth, (x1 - x0) / 2, 0, Math.PI); g.fill();
  }
  g.fillStyle = gilt(g, depth - 4, depth + 6, GOLD); g.fillRect(0, depth - 3, W, 6);
  for (let i = 0; i < stripes * 2; i++) {
    const x = (i + .5) / (stripes * 2) * W, on = (Math.floor(now / 160) + i) % 4 < 2;
    if (on) glow(g, x, depth + 2, H * .025, 'rgba(255,230,150,.9)', .6);
    g.fillStyle = on ? '#fff6d6' : '#a0705a'; g.beginPath(); g.arc(x, depth + 2, H * .006, 0, TAU); g.fill();
  }
  // Title plaque on the canopy.
  g.fillStyle = 'rgba(60,10,50,.92)'; g.beginPath(); g.roundRect(W * .3, H * .02, W * .4, H * .09, H * .03); g.fill();
  g.lineWidth = 3; g.strokeStyle = gilt(g, H * .02, H * .11, GOLD); g.stroke();
  text(g, 'LUCKY CAROUSEL', W / 2, H * .066, { size: H * .055, weight: 700, font: SERIF, fill: gilt(g, H * .04, H * .09, GOLD), glow: '#ff8fc8', blur: 16, maxW: W * .38 });
}

function stringLights(g, W, H, now) {
  for (const [y0, sag, off] of [[H * .17, H * .05, 0], [H * .2, H * .04, 7]]) {
    g.strokeStyle = 'rgba(40,10,30,.8)'; g.lineWidth = 1.5;
    g.beginPath(); g.moveTo(0, y0); g.quadraticCurveTo(W / 2, y0 + sag * 2, W, y0); g.stroke();
    for (let i = 0; i < 26; i++) {
      const u = i / 25, x = u * W, y = y0 + sag * 2 * 2 * u * (1 - u);
      const c = ['#ffd36b', '#ff6aa8', '#7ff2ff', '#b7ff8a'][(i + off) % 4], on = (Math.floor(now / 220) + i) % 5 !== 0;
      if (on) glow(g, x, y, H * .018, c, .5);
      g.fillStyle = on ? c : '#553'; g.beginPath(); g.arc(x, y + 3, H * .005, 0, TAU); g.fill();
    }
  }
}

function horses(g, G, now, reduced, front) {
  // A ring of carousel horses galloping round behind (or in front of) the drum.
  const { W, H } = G;
  const s = (reduced ? now * .25 : now) / 4200;
  for (let i = 0; i < 8; i++) {
    const a = s + i / 8 * TAU, depth = Math.sin(a);
    if ((depth > 0) !== front) continue;
    const x = W / 2 + Math.cos(a) * W * .46, y = H * .62 + depth * H * .04 + Math.sin(now / 300 + i) * H * .02;
    const size = H * (.13 + depth * .03);
    g.strokeStyle = gilt(g, H * .15, H * .9, GOLD); g.lineWidth = 2; g.beginPath(); g.moveTo(x, H * .16); g.lineTo(x, H * .86); g.stroke();
    drawSymbol(g, 'carousel', 'HORSE', x, y, { size, t: now, seed: i, alpha: front ? .95 : .55, still: true });
  }
}

// ---- Reels ------------------------------------------------------------------------
function drum(g, G, now, sticky = []) {
  const { reels, ch, W, H } = G;
  // Brass drum rails above and below the panels show the carousel's curve.
  for (const [y, bulge, w] of [[H * .2, H * .05, H * .012], [H * .855, H * .045, H * .018]]) {
    g.strokeStyle = gilt(g, y - w, y + bulge + w, GOLD); g.lineWidth = w;
    g.beginPath(); g.moveTo(W * .02, y); g.quadraticCurveTo(W / 2, y + bulge * 2, W * .98, y); g.stroke();
    g.strokeStyle = 'rgba(255,240,200,.35)'; g.lineWidth = 1.5; g.stroke();
  }
  g.fillStyle = 'rgba(30,6,30,.55)';
  g.beginPath(); g.moveTo(W * .02, H * .855); g.quadraticCurveTo(W / 2, H * .855 + H * .09, W * .98, H * .855); g.lineTo(W * .98, H); g.lineTo(W * .02, H); g.fill();
  reels.forEach((r, reel) => {
    const x = r.cx - r.pw / 2;
    const mirror = g.createLinearGradient(x, 0, x + r.pw, 0);
    mirror.addColorStop(0, '#2a0a2a'); mirror.addColorStop(.5, '#4a1848'); mirror.addColorStop(1, '#22061f');
    g.fillStyle = mirror; g.beginPath(); g.roundRect(x - r.pw * .04, r.top - ch * .12, r.pw * 1.08, r.h + ch * .24, r.pw * .08); g.fill();
    const sheen = g.createLinearGradient(x, 0, x + r.pw, 0); sheen.addColorStop(0, 'rgba(255,255,255,0)'); sheen.addColorStop(.3 + .2 * Math.sin(r.theta), 'rgba(255,230,250,.10)'); sheen.addColorStop(1, 'rgba(255,255,255,0)');
    g.save(); g.fillStyle = sheen; g.fill(); g.restore();
    if (sticky.includes(reel)) { g.fillStyle = 'rgba(255,210,110,.28)'; g.fill(); }
    g.lineWidth = Math.max(2, r.pw * .025); g.strokeStyle = gilt(g, r.top, r.top + r.h, GOLD); g.stroke();
    // Bulbs around each mirrored panel.
    const n = r.rows * 3 + 2;
    for (let i = 0; i < n; i++) {
      const y = r.top - ch * .05 + i / (n - 1) * (r.h + ch * .1);
      for (const side of [-1, 1]) {
        const on = (Math.floor(now / 140) + i + reel) % 3 !== 0;
        g.fillStyle = on ? '#fff3c9' : '#7a4a3a'; g.beginPath(); g.arc(r.cx + side * r.pw * .54, y, Math.max(1.5, ch * .03), 0, TAU); g.fill();
      }
    }
  });
  // Twisted brass poles between the panels, from canopy to floor.
  for (let i = 0; i < C - 1; i++) {
    const x = (reels[i].cx + reels[i].pw * .62 + reels[i + 1].cx - reels[i + 1].pw * .62) / 2;
    g.fillStyle = gilt(g, 0, G.H, GOLD); g.fillRect(x - G.W * .004, G.H * .14, G.W * .008, G.H * .74);
    g.strokeStyle = 'rgba(217,63,134,.85)'; g.lineWidth = G.W * .003;
    for (let y = G.H * .14 + ((now / 30) % 24); y < G.H * .88; y += 24) { g.beginPath(); g.moveTo(x - G.W * .004, y); g.lineTo(x + G.W * .004, y + 8); g.stroke(); }
  }
}

function clipReel(g, r, ch) { g.save(); g.beginPath(); g.rect(r.cx - r.pw / 2, r.top, r.pw, r.h); g.clip(); void ch; }

function sym(g, G, reel, name, y, opts) {
  const r = G.reels[reel];
  g.save(); g.translate(r.cx, y); g.scale(r.squash, 1);
  drawSymbol(g, 'carousel', name, 0, 0, { size: G.ch * .92, ...opts });
  g.restore();
}

function paintSpin(g, G, seg, t, stops, now) {
  G.reels.forEach((r, reel) => {
    const strip = M.strips[reel], len = strip.length;
    const stop = stops[reel], from = seg.from?.[reel] ?? stop;
    const p = clamp(t / seg.stopAt[reel]);
    const travel = len * 2 + ((from - stop) % len + len) % len;
    const posn = from - travel * ease(p), base = Math.floor(posn), frac = posn - base;
    const settle = t > seg.stopAt[reel] ? Math.sin(clamp((t - seg.stopAt[reel]) / 150) * Math.PI) * G.ch * .08 : 0;
    const fast = p < .82;
    clipReel(g, r, G.ch);
    for (let j = -1; j <= r.rows; j++) sym(g, G, reel, strip[(((base + j) % len) + len) % len], r.top + (j - frac + .5) * G.ch + settle, { t: now, seed: j + reel * 7, alpha: fast ? .85 : 1, stretch: fast ? 1.2 : 1, still: fast });
    g.restore();
    if (seg.tease && reel === C - 1 && p < 1 && t > seg.stopAt[C - 2]) { g.fillStyle = `rgba(255,214,120,${.3 + .2 * Math.sin(t / 70)})`; g.fillRect(r.cx - r.pw / 2, r.top, r.pw, r.h); }
  });
}

function paintGrid(g, G, grid, now, { lit, dim, banners = [], bannerP = 1 } = {}) {
  G.reels.forEach((r, reel) => {
    clipReel(g, r, G.ch);
    if (banners.includes(reel)) {
      // The gilded wild banner unrolls from the top of the reel.
      const h = r.h * ease(bannerP);
      const cloth = g.createLinearGradient(0, r.top, 0, r.top + r.h);
      cloth.addColorStop(0, '#ffe3a1'); cloth.addColorStop(1, '#c0397a');
      g.fillStyle = cloth; g.globalAlpha = .9; g.fillRect(r.cx - r.pw * .46, r.top, r.pw * .92, h); g.globalAlpha = 1;
    }
    for (let row = 0; row < r.rows; row++) {
      const id = cellId(M, reel, row), on = lit?.has(id);
      const name = grid[reel][row];
      const [, y] = G.center(reel, row);
      sym(g, G, reel, name, y, { t: now, seed: id, lit: on, alpha: dim && !on ? .38 : 1, scale: banners.includes(reel) && name === WILD ? .6 + .4 * ease(bannerP) : 1 });
    }
    g.restore();
  });
}

// ---- Wheel (canvas) --------------------------------------------------------------
function ringPaint(g, ring, r0, r1, angle, highlight, now, dim) {
  const segs = WHEELS[ring], n = segs.length, seg = TAU / n;
  const palette = ring === 'prize' ? ['#fff0f6', '#d93f86'] : ring === 'golden' ? ['#ffe7a6', '#c98b2a'] : ['#2a0a3a', '#7a1d6a'];
  g.save(); g.rotate(angle);
  segs.forEach((s, i) => {
    g.beginPath(); g.arc(0, 0, r1, -Math.PI / 2 + i * seg, -Math.PI / 2 + (i + 1) * seg); g.arc(0, 0, r0, -Math.PI / 2 + (i + 1) * seg, -Math.PI / 2 + i * seg, true); g.closePath();
    let fill = s.kind ? (s.kind === 'ride' ? '#6a3cff' : s.kind === 'jackpot' ? '#1a0a2a' : '#1f9a7a') : s.label === 'GRAND' ? '#ffd36b' : palette[i % 2];
    if (highlight === i) fill = Math.sin(now / 80) > 0 ? '#ffffff' : '#ffe08a';
    g.fillStyle = fill; g.fill(); g.strokeStyle = '#a77a2e'; g.lineWidth = 2; g.stroke();
    g.save(); g.rotate(-Math.PI / 2 + (i + .5) * seg); g.translate((r0 + r1) / 2, 0); g.rotate(Math.PI / 2);
    const label = s.kind ? s.kind.toUpperCase() : s.label || s.x + '×';
    const dark = !s.kind && (palette[i % 2] === '#fff0f6' || palette[i % 2] === '#ffe7a6' || s.label === 'GRAND');
    text(g, label, 0, 0, { size: (r1 - r0) * (label.length > 5 ? .2 : .3), weight: 800, fill: highlight === i ? '#5a1238' : dark ? '#5a1238' : '#fff6e0', maxW: (r1 + r0) / 2 * seg * .9 });
    g.restore();
  });
  g.restore();
  if (dim) { g.fillStyle = 'rgba(0,0,0,.45)'; g.beginPath(); g.arc(0, 0, r1, 0, TAU); g.arc(0, 0, r0, 0, TAU, true); g.fill(); }
  g.lineWidth = (r1 - r0) * .06; g.strokeStyle = gilt(g, -r1, r1, GOLD); g.beginPath(); g.arc(0, 0, r1, 0, TAU); g.stroke();
}

function paintWheel(g, W, H, angles, active, landed, now) {
  const cx = W / 2, cy = H * .52, R = H * .355;
  g.save(); g.translate(cx, cy);
  glow(g, 0, 0, R * 1.3, 'rgba(255,200,240,.5)', .5);
  ringPaint(g, 'prize', R * .64, R, angles.prize, active === 'prize' ? landed : null, now, active && active !== 'prize');
  ringPaint(g, 'golden', R * .37, R * .64, angles.golden, active === 'golden' ? landed : null, now, active && active !== 'golden');
  ringPaint(g, 'jackpot', R * .15, R * .37, angles.jackpot, active === 'jackpot' ? landed : null, now, active && active !== 'jackpot');
  for (let i = 0; i < 32; i++) { const a = i / 32 * TAU; g.fillStyle = (Math.floor(now / 120) + i) % 2 ? '#fff6d6' : '#ffb347'; g.beginPath(); g.arc(Math.cos(a) * R * 1.03, Math.sin(a) * R * 1.03, R * .022, 0, TAU); g.fill(); }
  const hub = g.createRadialGradient(-4, -4, 2, 0, 0, R * .16); hub.addColorStop(0, '#fff3d6'); hub.addColorStop(1, '#a68246');
  g.fillStyle = hub; g.beginPath(); g.arc(0, 0, R * .15, 0, TAU); g.fill();
  g.fillStyle = '#ffffff'; g.strokeStyle = '#a68246'; g.lineWidth = 2;
  g.beginPath(); g.moveTo(0, -R * .14); g.lineTo(-R * .05, -R * 1.1); g.lineTo(R * .05, -R * 1.1); g.closePath(); g.fill(); g.stroke();
  g.restore();
}

// ---- Paint --------------------------------------------------------------------------
const segAt = (tl, t) => tl.segments.find(s => t >= s.start && t < s.end) || tl.segments.at(-1);
const shown = (tl, round, t) => { let v = 0; for (const m of tl.marks) if (t >= m.t) v = m.total; return t >= tl.duration ? round.win : Math.min(round.win, Math.floor(v)); };

export function paint(g, W, H, scene, now) {
  const G = geometry(W, H), round = scene.round, reduced = !!scene.reduced;
  const tl = scene.tl, t = round ? now - scene.start : 0;
  const seg = round ? segAt(tl, t) : null, p = seg ? clamp((t - seg.start) / (seg.end - seg.start)) : 0;
  const ride = seg && seg.ride != null ? round.ride.spins[seg.ride] : null;
  const riding = !!seg && (ride != null || seg.type === 'rideIntro');
  g.drawImage(fairground(W, H, riding), 0, 0, W, H);
  ferris(g, W, H, now, reduced);
  if (riding) horses(g, G, now, reduced, false);
  stringLights(g, W, H, now);
  if (!round) {
    drum(g, G, now);
    paintGrid(g, G, windowAt(M, scene.idleStops), now);
    canopy(g, W, H, now);
    footer(g, G, { msg: scene.message || `BET ${fmt(scene.bet)}  ·  PRACTICE CREDITS  ·  PRESS SPIN`, bet: scene.bet, win: 0 });
    vignette(g, W, H, .4);
    return;
  }
  const wheelPhase = ['wheelSpin', 'wheelLand'].includes(seg.type);
  if (wheelPhase || seg.type === 'tickets' && p > .6) {
    // The wheel stage. In the seated view the canvas steps aside for the physical 3D wheel;
    // this painted wheel serves the cabinet screen and any view without the 3D scene.
    const angles = wheelAngles(scene, now);
    const landedSeg = seg.type === 'wheelLand' ? round.chain[seg.chainIndex].segment : null;
    g.fillStyle = 'rgba(14,2,20,.55)'; g.fillRect(0, 0, W, H);
    paintWheel(g, W, H, angles, seg.ring || 'prize', landedSeg, now);
    canopy(g, W, H, now);
    const ringName = WHEEL_NAMES[seg.ring || round.chain[0].wheel];
    const s = landedSeg != null ? WHEELS[seg.ring][landedSeg] : null;
    const landedText = !s ? '' : s.kind === 'ride' ? 'CAROUSEL RIDE!' : s.kind === 'upgrade' ? 'UPGRADE TO THE GOLDEN WHEEL' : s.kind === 'jackpot' ? 'JACKPOT RING!' : s.label ? `${s.label} · ${fmt(s.x * round.bet)}` : fmt(s.x * round.bet);
    if (seg.type === 'wheelLand') banner(g, W, H, landedText, ringName, p, { tones: GOLD, accent: '#ff8fc8', y: .5 });
    footer(g, G, { msg: scene.waiting?.kind === 'pull' ? `PULL TO SPIN THE ${ringName}` : seg.type === 'wheelSpin' ? `THE ${ringName} IS TURNING…` : ringName, bet: round.bet, win: shown(tl, round, t) });
    vignette(g, W, H, .35);
    return;
  }
  const step = round.steps[0];
  drum(g, G, now, ride ? ride.sticky : []);
  if (seg.type === 'spin') paintSpin(g, G, seg, t - seg.start, round.stops, now);
  else if (seg.type === 'rspin') paintSpin(g, G, seg, t - seg.start, seg.stops, now);
  else if (ride) {
    const before = seg.ride ? round.ride.spins[seg.ride - 1].sticky : [round.ride.first];
    const grid = seg.type === 'rexpand' ? ride.grid : ride.expanded;
    const lit = seg.type === 'rwins' || seg.type === 'rideEnd' ? new Set(ride.wins.flatMap(w => w.cells)) : null;
    if (seg.type === 'rexpand') paintGrid(g, G, ride.expanded, now, { banners: ride.fresh, bannerP: p });
    else paintGrid(g, G, grid, now, { lit, dim: !!lit, banners: ride.sticky });
    void before;
  } else if (seg.type === 'rideIntro') {
    paintGrid(g, G, step.expanded, now, { banners: [round.ride.first], bannerP: p });
    banner(g, W, H, 'CAROUSEL RIDE', `${RIDE_SPINS} FREE SPINS · WILD REELS STAY`, p, { tones: GOLD, accent: '#ff8fc8' });
  } else if (seg.type === 'expand') {
    paintGrid(g, G, step.expanded, now, { banners: step.wildReels, bannerP: p });
  } else {
    const wins = step.wins;
    const showing = seg.type === 'wins' || (seg.type === 'result' && wins.length && !round.chain);
    const tickets = new Set(round.grid.flatMap((col, reel) => col.map((s, row) => (s === 'TICKET' ? cellId(M, reel, row) : -1))).filter(i => i >= 0));
    const lit = seg.type === 'tickets' ? tickets : showing ? new Set(wins.flatMap(w => w.cells)) : null;
    paintGrid(g, G, step.expanded, now, { lit, dim: !!lit, banners: step.wildReels });
    if (seg.type === 'tickets') banner(g, W, H, 'ALL ABOARD!', `${round.tickets} TICKETS RIDE THE PRIZE WHEEL`, p, { tones: GOLD, accent: '#ff8fc8' });
  }
  if (riding) horses(g, G, now, reduced, true);
  canopy(g, W, H, now);
  if (seg.type === 'rideEnd') banner(g, W, H, 'RIDE COMPLETE', `${fmt(round.ride.win)} PRACTICE CREDITS`, p, { tones: GOLD, accent: '#ff8fc8' });
  const best = seg.type === 'wins' || (seg.type === 'result' && step.wins.length) ? step.wins.reduce((a, w) => (w.amount > a.amount ? w : a), step.wins[0]) : null;
  const msg = seg.type === 'spin' ? (seg.tease && t > seg.stopAt[C - 2] ? 'ONE MORE TICKET…' : 'ROUND AND ROUND!')
    : seg.type === 'expand' ? 'WILD BANNERS UNROLL!'
    : ride ? `RIDE SPIN ${seg.ride + 1} OF ${RIDE_SPINS}  ·  WILD REELS ${ride.sticky.length}`
    : best ? `${best.count} ${best.symbol} × ${best.ways} WAYS${step.wins.length > 1 ? ` +${step.wins.length - 1}` : ''}`
    : seg.type === 'result' ? (round.win ? `WIN ${fmt(round.win)}` : 'NO WIN  ·  PRESS SPIN') : '';
  footer(g, G, { msg, bet: round.bet, win: shown(tl, round, t), big: seg.type === 'result' && round.win > 0 });
  vignette(g, W, H, .35);
}

function footer(g, G, { msg, bet, win, big }) {
  const { W, H } = G;
  const y = H * .93;
  winPlate(g, W / 2, y, W * .26, H * .1, 'WIN', fmt(win || 0), { tones: GOLD, edge: '#ffe08a', ink: 'rgba(40,6,36,.85)', big });
  winPlate(g, W * .2, y, W * .17, H * .075, 'BET', fmt(bet), { tones: GOLD, edge: 'rgba(255,224,138,.6)', ink: 'rgba(40,6,36,.85)' });
  winPlate(g, W * .8, y, W * .17, H * .075, '3 TICKETS', 'PRIZE WHEEL', { tones: GOLD, edge: 'rgba(255,224,138,.6)', ink: 'rgba(40,6,36,.85)' });
  if (msg) text(g, msg, W / 2, H * .845, { size: H * .032, weight: 700, fill: '#fff0f6', glow: 'rgba(0,0,0,.9)', blur: 6, maxW: W * .7 });
}

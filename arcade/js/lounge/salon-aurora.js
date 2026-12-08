// Aurora Cascade presentation: a portrait celestial observatory. No reels and no lines:
// crystals fall from the sky into a 6×5 field, touching groups light up as constellations,
// shatter into stardust that feeds the multiplier orbit, and four comets warp the guest
// into Celestial Voyage, where every win lights a star of the Wanderer constellation.
import { MACHINES, AURORA_LADDER, VOYAGE_LADDER, VOYAGE_SPINS, CONSTELLATION_STARS, CONSTELLATION_X, windowAt } from './salon-slots.js';
import { TAU, clamp, ease, easeIn, easeInOut, back, fmt, hash, text, glow, gilt, layer, banner, winPlate, drawSymbol, sparkles, vignette, SERIF } from './salon-fx.js';

const M = MACHINES.aurora;
const C = M.cols, R = M.rows[0];
export const SIZE = [1000, 1120];
const TONES = ['#ffffff', '#cfe9ff', '#7f8bab', '#eef3fa'];

// The Wanderer: an original ten-star figure drawn across the top of the voyage screen.
const STARS = [[.1, .62], [.2, .4], [.31, .52], [.4, .28], [.5, .45], [.6, .22], [.69, .48], [.79, .3], [.86, .58], [.93, .38]];
const LINKS = [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 7], [7, 8], [7, 9], [2, 4], [4, 6]];

export function geometry(W, H) {
  const cell = Math.min(W * .86 / C, H * .565 / R);
  const gw = cell * C, gh = cell * R;
  const gx = (W - gw) / 2, gy = H * .235;
  return { W, H, cell, gw, gh, gx, gy, center: (reel, row) => [gx + (reel + .5) * cell, gy + (row + .5) * cell] };
}
const pos = (G, id) => G.center(Math.floor(id / R), id % R);

// ---- Timeline ---------------------------------------------------------------------
export function timeline(round, fromStops, fast) {
  const k = fast ? .55 : 1;
  const segments = [], events = [], marks = [], gates = [];
  const add = (type, start, length, data = {}) => { segments.push({ type, start, end: start + length * k, ...data }); return start + length * k; };
  let t = 0, running = 0;
  const from = fromStops ? windowAt(M, fromStops) : null;
  events.push({ t: 0, sfx: 'auroraDrop' });
  for (let c = 0; c < C; c++) events.push({ t: (330 + c * 90) * k, sfx: 'auroraLand', rate: 1 + c * .06 });
  t = add('drop', t, 1150, { grid: round.grid, from });
  const playSteps = (steps, voyageSpin = null) => {
    steps.forEach((step, i) => {
      if (!step.wins.length) return;
      events.push({ t, sfx: i ? 'auroraCascade' : 'auroraWin', rate: 1 + Math.min(i, 6) * .07 });
      t = add('wins', t, 900, { steps, step: i, voyageSpin });
      running += step.win; marks.push({ t, total: running });
      if (step.star != null) events.push({ t: t - 300 * k, sfx: 'auroraStar', rate: 1 + step.star * .05 });
      if (!steps[i + 1]) return;
      events.push({ t, sfx: 'auroraShatter' });
      t = add('shatter', t, 380, { steps, step: i, voyageSpin });
      t = add('fall', t, 520, { steps, step: i, voyageSpin });
      events.push({ t: t - 90 * k, sfx: 'auroraLand', rate: 1.2 });
    });
  };
  playSteps(round.steps);
  const v = round.voyage;
  if (v) {
    events.push({ t, sfx: 'auroraComets' });
    t = add('comets', t, 1300, { shot: 'screen' });
    gates.push({ t, kind: 'launch', label: 'LAUNCH THE VOYAGE' });
    events.push({ t, sfx: 'auroraWarp' });
    t = add('warp', t, 1400, { stage: true, shot: 'screen' });
    v.spins.forEach((spin, n) => {
      events.push({ t, sfx: 'auroraDrop', rate: 1.1 });
      t = add('drop', t, 950, { grid: spin.steps[0].grid, from: n ? v.spins[n - 1].steps.at(-1).grid : null, voyageSpin: n, stage: true });
      playSteps(spin.steps, n);
      if (v.constellationAt?.spin === n) {
        events.push({ t, sfx: 'salonJackpot' });
        t = add('constellation', t, 2200, { voyageSpin: n, stage: true });
        running += v.constellationWin; marks.push({ t, total: running });
      }
      if (spin.added) { events.push({ t, sfx: 'auroraComets' }); t = add('plus', t, 1100, { voyageSpin: n, stage: true }); }
    });
    for (const s of segments) if (s.voyageSpin != null) s.stage = true;
    events.push({ t, sfx: 'salonFeature' });
    t = add('voyageEnd', t, 2000, { stage: true, voyageSpin: v.spins.length - 1 });
  }
  if (round.win >= round.bet * 20) events.push({ t, sfx: 'salonJackpot' });
  else if (round.win > 0) events.push({ t, sfx: 'salonResult' });
  segments.push({ type: 'result', start: t, end: Infinity });
  return { segments, events: events.sort((a, b) => a.t - b.t), duration: t, marks, gates };
}

// ---- Painting ---------------------------------------------------------------------
function sky(W, H, voyage) {
  return layer(voyage ? 'aurora-voyage' : 'aurora-sky', W, H, (g) => {
    const grad = g.createLinearGradient(0, 0, 0, H);
    if (voyage) { grad.addColorStop(0, '#05021a'); grad.addColorStop(.5, '#1b0b3d'); grad.addColorStop(1, '#071a30'); }
    else { grad.addColorStop(0, '#020616'); grad.addColorStop(.55, '#0a1838'); grad.addColorStop(1, '#13284d'); }
    g.fillStyle = grad; g.fillRect(0, 0, W, H);
    if (voyage) {
      // Nebula clouds and a ringed giant.
      for (let i = 0; i < 9; i++) {
        const x = hash(i + 3) * W, y = hash(i + 11) * H * .8, r = W * (.18 + hash(i + 5) * .25);
        const c = i % 3 ? 'rgba(150,80,255,.16)' : 'rgba(60,220,210,.13)';
        const n = g.createRadialGradient(x, y, 0, x, y, r); n.addColorStop(0, c); n.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = n; g.fillRect(x - r, y - r, r * 2, r * 2);
      }
      const px = W * .84, py = H * .86, pr = W * .2;
      const planet = g.createRadialGradient(px - pr * .4, py - pr * .4, pr * .1, px, py, pr);
      planet.addColorStop(0, '#ffd9f2'); planet.addColorStop(.4, '#9c5bd8'); planet.addColorStop(1, '#1c0b3a');
      g.fillStyle = planet; g.beginPath(); g.arc(px, py, pr, 0, TAU); g.fill();
      g.strokeStyle = 'rgba(255,220,250,.55)'; g.lineWidth = W * .008;
      g.beginPath(); g.ellipse(px, py, pr * 1.7, pr * .32, -.35, 0, TAU); g.stroke();
      g.strokeStyle = 'rgba(160,240,255,.3)'; g.lineWidth = W * .004;
      g.beginPath(); g.ellipse(px, py, pr * 1.95, pr * .4, -.35, 0, TAU); g.stroke();
      const moon = g.createRadialGradient(W * .12, H * .78, 2, W * .12, H * .78, W * .05); moon.addColorStop(0, '#e8fbff'); moon.addColorStop(1, '#3d6c92');
      g.fillStyle = moon; g.beginPath(); g.arc(W * .12, H * .78, W * .05, 0, TAU); g.fill();
    }
    for (let i = 0; i < 260; i++) {
      const x = hash(i) * W, y = hash(i + 400) * H * (voyage ? 1 : .7), r = hash(i + 800) ** 3 * 2.2 + .4;
      g.fillStyle = `rgba(255,255,255,${.25 + hash(i + 90) * .7})`; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
    }
    if (!voyage) {
      // Far ice ridge, near crystal spires, frozen lake.
      g.fillStyle = '#0d1d3e';
      g.beginPath(); g.moveTo(0, H * .8);
      for (let i = 0; i <= 20; i++) g.lineTo(i / 20 * W, H * (.7 + .07 * Math.sin(i * 1.9) + .04 * hash(i)));
      g.lineTo(W, H); g.lineTo(0, H); g.fill();
      const ice = g.createLinearGradient(0, H * .82, 0, H);
      ice.addColorStop(0, '#1d3a66'); ice.addColorStop(1, '#0a1630');
      g.fillStyle = ice; g.fillRect(0, H * .86, W, H * .14);
      for (const side of [0, 1]) for (let i = 0; i < 6; i++) {
        const bx = side ? W - W * (.02 + i * .03) : W * (.02 + i * .03), h = H * (.18 + hash(i + side * 9) * .2), w = W * .028;
        const sp = g.createLinearGradient(bx - w, 0, bx + w, 0);
        sp.addColorStop(0, 'rgba(120,200,255,.25)'); sp.addColorStop(.5, 'rgba(220,250,255,.55)'); sp.addColorStop(1, 'rgba(80,120,220,.25)');
        g.fillStyle = sp; g.beginPath(); g.moveTo(bx - w, H * .88); g.lineTo(bx, H * .88 - h); g.lineTo(bx + w, H * .88); g.fill();
      }
    }
  });
}

function curtains(g, W, H, t, strength, voyage) {
  g.save(); g.globalCompositeOperation = 'lighter';
  const bands = voyage ? [['#ff7ae0', '#7a5cff', .0], ['#5ff2ff', '#3a6cff', 2.1]] : [['#62ffcf', '#2a6bff', 0], ['#b48cff', '#3b2d9a', 1.9], ['#57d8ff', '#1d4fa8', 3.7]];
  const s = t / 1000;
  bands.forEach(([top, bottom, ph], b) => {
    const grad = g.createLinearGradient(0, 0, 0, H * .34);
    grad.addColorStop(0, 'rgba(0,0,0,0)'); grad.addColorStop(.35, top); grad.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grad;
    const strips = 46;
    for (let i = 0; i < strips; i++) {
      const u = i / strips, x = u * W;
      const y = H * (.02 + .07 * Math.sin(u * 5 + s * .35 + ph) + .03 * Math.sin(u * 13 - s * .6 + ph));
      const a = (.05 + .09 * (.5 + .5 * Math.sin(u * 9 + s * .9 + ph * 2))) * strength;
      g.globalAlpha = a;
      g.setTransform(1, 0, 0, 1 + .25 * Math.sin(u * 4 + s * .5 + b), x, y);
      g.fillRect(0, 0, W / strips + 1, H * .34);
    }
    g.setTransform(1, 0, 0, 1, 0, 0);
    void bottom;
  });
  g.restore();
}

function field(g, G, voyage, t) {
  // Frosted crystal arch behind the field; each cell is a faceted ice socket, not a reel.
  const { gx, gy, gw, gh, cell } = G;
  g.save();
  const pad = cell * .22;
  g.beginPath();
  g.moveTo(gx - pad, gy + gh + pad); g.lineTo(gx - pad, gy + cell * .5);
  g.quadraticCurveTo(gx + gw / 2, gy - cell * 1.1, gx + gw + pad, gy + cell * .5);
  g.lineTo(gx + gw + pad, gy + gh + pad); g.closePath();
  const glass = g.createLinearGradient(0, gy - cell, 0, gy + gh);
  glass.addColorStop(0, voyage ? 'rgba(80,30,140,.38)' : 'rgba(40,90,160,.32)'); glass.addColorStop(1, 'rgba(6,12,32,.72)');
  g.fillStyle = glass; g.fill();
  g.lineWidth = cell * .045; g.strokeStyle = gilt(g, gy - cell, gy + gh, voyage ? ['#ffe6ff', '#d6a6ff', '#7a5cb8', '#f6e6ff'] : TONES); g.stroke();
  g.lineWidth = 1.5; g.strokeStyle = 'rgba(200,240,255,.35)'; g.stroke();
  for (let c = 0; c < C; c++) for (let r = 0; r < R; r++) {
    const [x, y] = G.center(c, r), s = cell * .44;
    g.beginPath();
    for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + Math.PI / 6; g[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * s, y + Math.sin(a) * s); }
    g.closePath();
    g.fillStyle = `rgba(160,220,255,${.05 + .03 * Math.sin(t / 900 + c + r * 2)})`; g.fill();
    g.strokeStyle = 'rgba(190,235,255,.16)'; g.lineWidth = 1; g.stroke();
  }
  g.restore();
}

function orbit(g, G, level, ladder, t, voyage) {
  const { W, H } = G;
  const n = ladder.length, y0 = H * .165;
  g.save();
  g.strokeStyle = 'rgba(190,230,255,.35)'; g.lineWidth = 1.5;
  g.beginPath(); g.ellipse(W / 2, y0 - H * .02, W * .36, H * .035, 0, 0, Math.PI); g.stroke();
  for (let i = 0; i < n; i++) {
    const a = Math.PI - (i / (n - 1)) * Math.PI;
    const x = W / 2 + Math.cos(a) * W * .36, y = y0 - H * .02 + Math.sin(a) * H * .035;
    const lit = i <= level, current = i === level;
    const r = H * (current ? .028 : .019);
    if (lit) glow(g, x, y, r * 3, current ? 'rgba(160,255,230,.9)' : 'rgba(150,200,255,.55)', current ? .8 + .2 * Math.sin(t / 140) : .5);
    const ball = g.createRadialGradient(x - r * .3, y - r * .3, 1, x, y, r);
    ball.addColorStop(0, lit ? '#ffffff' : '#7b8aa8'); ball.addColorStop(1, lit ? (voyage ? '#b06cff' : '#2fd3b0') : '#202a44');
    g.fillStyle = ball; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
    text(g, '×' + ladder[i], x, y + r + H * .018, { size: H * (current ? .024 : .017), weight: 700, fill: lit ? '#eafffb' : 'rgba(255,255,255,.45)' });
  }
  g.restore();
}

function constellation(g, G, lit, t, flash = 0) {
  const { W, H } = G;
  const box = [W * .22, H * .03, W * .74, H * .15];
  const P = STARS.map(([x, y]) => [box[0] + x * box[2], box[1] + y * box[3]]);
  g.save();
  for (const [a, b] of LINKS) {
    const on = a < lit && b < lit;
    g.strokeStyle = on ? `rgba(200,255,250,${.75 + .25 * Math.sin(t / 200)})` : 'rgba(180,200,255,.16)';
    g.lineWidth = on ? 2.5 : 1; g.setLineDash(on ? [] : [4, 6]);
    g.beginPath(); g.moveTo(...P[a]); g.lineTo(...P[b]); g.stroke();
  }
  g.setLineDash([]);
  P.forEach(([x, y], i) => {
    const on = i < lit;
    if (on) glow(g, x, y, H * .04, 'rgba(180,255,240,.95)', .8 + flash);
    g.fillStyle = on ? '#ffffff' : 'rgba(200,210,255,.35)';
    g.beginPath();
    for (let k = 0; k < 8; k++) { const r = k % 2 ? H * .006 : H * (on ? .018 : .011), a = k / 8 * TAU - Math.PI / 2; g[k ? 'lineTo' : 'moveTo'](x + Math.cos(a) * r, y + Math.sin(a) * r); }
    g.closePath(); g.fill();
  });
  g.restore();
}

function threads(g, G, wins, t) {
  // Each winning cluster becomes a constellation: light threads between touching crystals.
  g.save(); g.lineCap = 'round';
  for (const w of wins) {
    const set = new Set(w.cells);
    g.strokeStyle = `rgba(200,255,245,${.55 + .35 * Math.sin(t / 120)})`; g.lineWidth = G.cell * .04;
    g.shadowColor = '#7df2d0'; g.shadowBlur = 10;
    for (const id of w.cells) {
      const c = Math.floor(id / R), r = id % R;
      for (const nb of [c < C - 1 ? id + R : -1, r < R - 1 ? id + 1 : -1]) {
        if (nb < 0 || !set.has(nb)) continue;
        g.beginPath(); g.moveTo(...pos(G, id)); g.lineTo(...pos(G, nb)); g.stroke();
      }
    }
    g.shadowBlur = 0;
  }
  g.restore();
}

function paintGrid(g, G, grid, t, opts = {}) {
  const { lit, alphaOf, scaleOf, offsetOf, dim } = opts;
  for (let c = 0; c < C; c++) for (let r = 0; r < R; r++) {
    const id = c * R + r, name = grid[c][r];
    if (!name) continue;
    const [x, y] = G.center(c, r);
    const on = lit?.has(id);
    drawSymbol(g, 'aurora', name, x, y + (offsetOf?.(id) || 0), { size: G.cell * .86, t, seed: id, alpha: (alphaOf?.(id) ?? 1) * (dim && !on ? .38 : 1), scale: scaleOf?.(id) ?? 1, lit: on });
  }
}

function shards(g, G, cells, p, target) {
  for (const id of cells) {
    const [x, y] = pos(G, id);
    for (let k = 0; k < 7; k++) {
      const a = k / 7 * TAU + id, burst = G.cell * .55 * ease(p * 1.6);
      const fly = easeIn(clamp((p - .25) / .75));
      const px = x + Math.cos(a) * burst + (target[0] - x) * fly, py = y + Math.sin(a) * burst + (target[1] - y) * fly;
      g.fillStyle = `rgba(${k % 2 ? '190,255,235' : '220,200,255'},${1 - p * .7})`;
      g.save(); g.translate(px, py); g.rotate(a + p * 8);
      g.beginPath(); g.moveTo(0, -G.cell * .07); g.lineTo(G.cell * .045, G.cell * .05); g.lineTo(-G.cell * .045, G.cell * .05); g.fill(); g.restore();
    }
  }
}

function warp(g, W, H, p, t) {
  g.save();
  g.fillStyle = `rgba(4,2,16,${ease(p * 2) * .85})`; g.fillRect(0, 0, W, H);
  g.globalCompositeOperation = 'lighter';
  const cx = W / 2, cy = H * .48;
  for (let i = 0; i < 140; i++) {
    const a = hash(i) * TAU, d0 = (hash(i + 7) + p * 2.2 * (.6 + hash(i + 3))) % 1.2;
    const r0 = d0 * W * .8, r1 = r0 + W * (.05 + .25 * easeIn(p));
    g.strokeStyle = i % 3 ? 'rgba(160,240,255,.55)' : 'rgba(220,170,255,.6)'; g.lineWidth = 1 + hash(i + 5) * 2.5;
    g.beginPath(); g.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0); g.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1); g.stroke();
  }
  g.restore();
  glow(g, W / 2, H * .48, W * .35 * ease(p), 'rgba(220,250,255,.9)', clamp((p - .6) * 2.5));
  void t;
}

const segAt = (tl, t) => tl.segments.find(s => t >= s.start && t < s.end) || tl.segments.at(-1);
const shown = (tl, round, t) => { let v = 0; for (const m of tl.marks) if (t >= m.t) v = m.total; return t >= tl.duration ? round.win : Math.min(round.win, Math.floor(v)); };

export function paint(g, W, H, scene, now) {
  const G = geometry(W, H);
  const reduced = !!scene.reduced, round = scene.round;
  if (!round) {
    g.drawImage(sky(W, H, false), 0, 0, W, H);
    curtains(g, W, H, reduced ? now * .15 : now, 1, false);
    field(g, G, false, now);
    header(g, G, -1, now, false);
    paintGrid(g, G, windowAt(M, scene.idleStops), now);
    footer(g, G, { msg: scene.message || `BET ${fmt(scene.bet)}  ·  PRACTICE CREDITS  ·  PRESS SPIN`, bet: scene.bet });
    vignette(g, W, H, .4);
    return;
  }
  const tl = scene.tl, t = now - scene.start, seg = segAt(tl, t), p = clamp((t - seg.start) / (seg.end - seg.start));
  const v = round.voyage, vs = seg.voyageSpin;
  const inVoyage = vs != null || (seg.type === 'warp' && p > .55) || seg.type === 'voyageEnd';
  g.drawImage(sky(W, H, inVoyage), 0, 0, W, H);
  curtains(g, W, H, reduced ? now * .15 : now, inVoyage ? .8 : 1, inVoyage);
  if (inVoyage && !reduced) sparkles(g, 0, 0, W, H * .9, 40, now, '220,200,255', 2);
  field(g, G, inVoyage, now);
  const spin = vs != null ? v.spins[vs] : null;
  const steps = seg.steps || (spin ? spin.steps : round.steps);
  const step = seg.step != null ? steps[seg.step] : null;
  // Header: base orbit, or the constellation chart during the voyage.
  if (inVoyage) {
    const litNow = spin ? litStars(v, vs, seg) : v?.stars ?? 0;
    constellation(g, G, litNow, now, seg.type === 'constellation' ? .4 * Math.sin(p * Math.PI) : 0);
    const level = spin ? levelAt(v, vs, seg) : 0;
    const mx = W * .11, my = H * .1, mr = H * .062;
    glow(g, mx, my, mr * 2, 'rgba(190,120,255,.8)', .6);
    g.fillStyle = 'rgba(30,10,60,.85)'; g.beginPath(); g.arc(mx, my, mr, 0, TAU); g.fill();
    g.lineWidth = 3; g.strokeStyle = gilt(g, my - mr, my + mr, ['#ffffff', '#ffd6ff', '#a56cff', '#fff0ff']); g.stroke();
    text(g, 'MULTIPLIER', mx, my - mr * .45, { size: mr * .22, weight: 700, fill: '#e6d0ff' });
    text(g, '×' + VOYAGE_LADDER[Math.min(level, VOYAGE_LADDER.length - 1)], mx, my + mr * .12, { size: mr * .7, weight: 700, font: SERIF, fill: '#ffffff', glow: '#b06cff', blur: 14 });
  } else {
    const level = seg.type === 'result' || seg.type === 'comets' ? Math.min(round.steps.length - 2, AURORA_LADDER.length - 1) : step ? Math.min(seg.step, AURORA_LADDER.length - 1) : -1;
    header(g, G, level, now, false);
  }
  const grid = seg.type === 'drop' ? seg.grid : step ? step.grid : (spin ? spin.steps.at(-1).grid : round.steps.at(-1).grid);
  if (seg.type === 'drop') {
    // Old crystals fall away, new ones drop in reel by reel, bottom row first.
    const local = t - seg.start, k = (seg.end - seg.start) / 1150;
    if (seg.from && local < 420 * k) paintGrid(g, G, seg.from, now, { offsetOf: () => G.cell * 5 * easeIn(local / (420 * k)), alphaOf: () => 1 - local / (420 * k) });
    g.save(); g.beginPath(); g.rect(G.gx - G.cell, G.gy - G.cell * .2, G.gw + G.cell * 2, G.gh + G.cell * 1.2); g.clip();
    paintGrid(g, G, seg.grid, now, { offsetOf: id => {
      const c = Math.floor(id / R), r = id % R;
      const q = clamp((local - (300 + c * 90 + (R - 1 - r) * 30) * k) / (420 * k));
      return -(G.gy + G.cell * (r + 1.2)) * (1 - back(q));
    } });
    g.restore();
  } else if (seg.type === 'wins') {
    const cells = new Set(step.wins.flatMap(w => w.cells));
    paintGrid(g, G, step.grid, now, { lit: cells, dim: true });
    threads(g, G, step.wins, now);
    const best = step.wins.reduce((a, w) => (w.amount > a.amount ? w : a), step.wins[0]);
    const mult = step.multiplier > 1 ? `  ·  ×${step.multiplier}` : '';
    footer(g, G, { msg: `${best.size} ${best.symbol}${step.wins.length > 1 ? ` +${step.wins.length - 1} more` : ''}${mult}`, win: shown(tl, round, t), bet: round.bet, voyage: inVoyage, spin: vs, v, awarded: v && vs != null ? awardedBy(v, vs, seg) : 0 });
    vignette(g, W, H, .35);
    return;
  } else if (seg.type === 'shatter') {
    const cells = new Set(step.cleared);
    paintGrid(g, G, step.grid, now, { scaleOf: id => (cells.has(id) ? 1 + p * .45 : 1), alphaOf: id => (cells.has(id) ? 1 - p : 1) });
    shards(g, G, cells, p, [W / 2, H * .15]);
  } else if (seg.type === 'fall') {
    const next = steps[seg.step + 1].grid;
    paintGrid(g, G, next, now, { offsetOf: id => -step.falls[Math.floor(id / R)][id % R] * G.cell * (1 - back(p)) });
  } else {
    paintGrid(g, G, grid, now, { lit: seg.type === 'comets' ? new Set(grid.flatMap((col, c) => col.map((s, r) => (s === 'COMET' ? c * R + r : -1))).filter(i => i >= 0)) : null, dim: seg.type === 'comets' });
  }
  if (seg.type === 'comets') banner(g, W, H, 'CELESTIAL VOYAGE', `${round.comets} COMETS · ${VOYAGE_SPINS} FREE SPINS`, p, { tones: TONES, accent: '#7df2d0', y: .55 });
  if (seg.type === 'warp') warp(g, W, H, p, now);
  if (seg.type === 'constellation') banner(g, W, H, 'CONSTELLATION', `THE WANDERER IS COMPLETE · ${CONSTELLATION_X}× THE BET`, p, { tones: TONES, accent: '#b06cff', y: .55 });
  if (seg.type === 'plus') banner(g, W, H, `+${spin.added} SPINS`, `${spin.comets} COMETS IN ONE SPIN`, p, { tones: TONES, accent: '#7df2d0', y: .55 });
  if (seg.type === 'voyageEnd') banner(g, W, H, 'VOYAGE COMPLETE', `${fmt(v.win)} PRACTICE CREDITS`, p, { tones: TONES, accent: '#b06cff', y: .55 });
  const waiting = scene.waiting?.kind === 'launch';
  if (waiting) {
    const pulse = .5 + .5 * Math.sin(now / 160);
    glow(g, W / 2, H * .55, W * .3, 'rgba(160,255,240,.7)', .4 + .3 * pulse);
    banner(g, W, H, 'TOUCH TO LAUNCH', 'THE COMETS ARE WAITING', .5, { tones: TONES, accent: '#7df2d0', y: .55 });
  }
  const msg = seg.type === 'drop' ? (inVoyage ? `FREE SPIN ${vs + 1} OF ${awardedBy(v, vs, seg)}` : 'CRYSTALS FALLING…')
    : seg.type === 'fall' ? (inVoyage ? 'CASCADE  ·  THE MULTIPLIER CLIMBS' : `CASCADE  ·  ×${AURORA_LADDER[Math.min(seg.step + 1, AURORA_LADDER.length - 1)]}`)
    : seg.type === 'result' ? (round.win ? `WIN ${fmt(round.win)}` : 'NO CLUSTER  ·  PRESS SPIN') : '';
  footer(g, G, { msg, win: shown(tl, round, t), bet: round.bet, voyage: inVoyage, spin: vs, v, awarded: v ? awardedBy(v, vs ?? v.spins.length - 1, seg) : 0, big: seg.type === 'result' && round.win > 0 });
  vignette(g, W, H, .35);
}

// Stars lit and the voyage multiplier level at the current point of the voyage.
function progress(seg) {
  if (seg.type === 'drop') return -1;
  if (seg.step == null) return Infinity;
  return seg.type === 'wins' ? seg.step - 1 : seg.step;
}
// Free spins known so far: the opening award plus retriggers already shown.
function awardedBy(v, n, seg) {
  let total = VOYAGE_SPINS;
  v.spins.forEach((spin, i) => { if (i < n || (i === n && ['plus', 'voyageEnd'].includes(seg.type))) total += spin.added; });
  return total;
}
function litStars(v, n, seg) {
  let lit = 0;
  const upto = progress(seg);
  v.spins.slice(0, n + 1).forEach((spin, i) => spin.steps.forEach((s, k) => {
    if (s.star != null && (i < n || k <= upto || (seg.type === 'wins' && k === seg.step))) lit = s.star + 1;
  }));
  return Math.min(lit, CONSTELLATION_STARS);
}
function levelAt(v, n, seg) {
  const upto = progress(seg);
  let level = 0;
  v.spins.slice(0, n + 1).forEach((spin, i) => spin.steps.forEach((s, k) => { if (s.wins.length && (i < n || k <= upto)) level++; }));
  return level;
}

function header(g, G, level, t) {
  const { W, H } = G;
  text(g, 'AURORA CASCADE', W / 2, H * .055, { size: H * .056, weight: 600, font: SERIF, fill: gilt(g, H * .03, H * .08, TONES), glow: '#7df2d0', blur: 22, maxW: W * .8 });
  orbit(g, G, level, AURORA_LADDER, t, false);
}

function footer(g, G, { msg, win, bet, voyage, spin, v, awarded, big }) {
  const { W, H } = G;
  const y = H * .925;
  winPlate(g, W / 2, y, W * .36, H * .08, 'WIN', fmt(win || 0), { tones: TONES, edge: voyage ? '#d6a6ff' : '#9fd8ff', big });
  winPlate(g, W * .17, y, W * .22, H * .062, 'BET', fmt(bet), { tones: TONES, edge: 'rgba(190,220,255,.6)' });
  if (voyage && v) winPlate(g, W * .83, y, W * .22, H * .062, 'FREE SPIN', `${Math.min((spin ?? v.spins.length - 1) + 1, awarded)} / ${awarded}`, { tones: TONES, edge: '#d6a6ff' });
  else winPlate(g, W * .83, y, W * .22, H * .062, 'COMETS', '4 = VOYAGE', { tones: TONES, edge: 'rgba(190,220,255,.6)' });
  if (msg) text(g, msg, W / 2, H * .858, { size: H * .027, weight: 600, fill: '#eaf6ff', glow: 'rgba(0,0,0,.8)', blur: 6, maxW: W * .9 });
}

// Upper display on the cabinet's arched topper: aurora sky, the Wanderer and the multiplier.
export function paintTopper(g, W, H, scene, now) {
  const round = scene.round, tl = scene.tl;
  const seg = round ? segAt(tl, now - scene.start) : null;
  const v = round?.voyage, vs = seg?.voyageSpin;
  const voyage = vs != null || seg?.type === 'warp' || seg?.type === 'voyageEnd';
  g.drawImage(sky(W, H * 3, voyage), 0, 0, W, H * 3);
  curtains(g, W, H * 2.2, scene.reduced ? now * .15 : now, 1.2, voyage);
  const lit = voyage && vs != null ? litStars(v, vs, seg) : voyage ? (v?.stars ?? 0) : Math.floor((now / 600) % (CONSTELLATION_STARS + 4));
  constellation(g, { W, H: H * 3.2 }, Math.min(lit, CONSTELLATION_STARS), now);
  const level = voyage && vs != null ? VOYAGE_LADDER[Math.min(levelAt(v, vs, seg), VOYAGE_LADDER.length - 1)]
    : seg?.step != null ? AURORA_LADDER[Math.min(seg.step, AURORA_LADDER.length - 1)] : 1;
  text(g, voyage ? `VOYAGE  ×${level}` : 'CELESTIAL VOYAGE', W / 2, H * .78, { size: H * .14, weight: 700, font: SERIF, fill: gilt(g, H * .7, H * .86, TONES), glow: voyage ? '#b06cff' : '#7df2d0', blur: 16, maxW: W * .8 });
}

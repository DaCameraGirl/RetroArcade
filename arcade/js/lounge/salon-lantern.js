// Lantern Festival presentation: an illuminated palace. The 5×4 reels spin inside lacquered
// palace windows under a golden roof with hanging jackpot plaques; golden dragons fly over the
// facade; the doors open onto the Lantern Court (Hold & Spin on 20 hooks) and the torch-lit
// Treasure Chamber, where the guest opens chests one at a time.
import { MACHINES, LINES, LANTERN_GRAND_X, CHESTS, windowAt, cellId, cellPos } from './salon-slots.js';
import { TAU, clamp, ease, easeIn, easeInOut, back, fmt, hash, text, glow, gilt, layer, banner, winPlate, drawSymbol, vignette, SERIF } from './salon-fx.js';

const M = MACHINES.lantern;
const C = M.cols, R = M.rows[0];
export const SIZE = [1120, 900];
const GOLD = ['#fff3d6', '#ffd27a', '#b37b2c', '#ffe7a6'];
const LINE_COLORS = ['#ffd36e', '#ff7a5a', '#ffb3c8', '#ffe9a8', '#ff9f43', '#f7d9ff', '#9fe6c8', '#ffcf7a'];

export function geometry(W, H) {
  const x0 = W * .095, x1 = W * .905, y0 = H * .27, y1 = H * .83;
  const cw = (x1 - x0) / C, ch = (y1 - y0) / R;
  return { W, H, x0, y0, cw, ch, gw: x1 - x0, gh: y1 - y0, center: (reel, row) => [x0 + (reel + .5) * cw, y0 + (row + .5) * ch] };
}
const cpos = (G, id) => { const [reel, row] = cellPos(M, id); return G.center(reel, row); };

// Treasure chamber chest layout in normalized screen coordinates (also used for the tap targets).
export const CHEST_LAYOUT = Array.from({ length: CHESTS }, (_, i) => {
  const row = Math.floor(i / 4), col = i % 4;
  const depth = [.82, .92, 1][row];
  return { x: .5 + (col - 1.5) * .2 * depth, y: .4 + row * .17, s: .13 * depth };
});

// ---- Timeline ---------------------------------------------------------------------
export function timeline(round, fromStops, fast) {
  const k = fast ? .55 : 1;
  const segments = [], events = [], marks = [], gates = [];
  const add = (type, start, length, data = {}) => { segments.push({ type, start, end: start + length * k, ...data }); return start + length * k; };
  const coins = reel => round.grid.slice(0, reel).flat().filter(s => s === 'LANTERN').length;
  const tease = coins(4) >= 4 || round.grid.filter((c, r) => r % 2 === 0 && r < 4 && c.includes('PEARL')).length >= 2;
  const stopAt = round.stops.map((_, reel) => (540 + reel * 180 + (tease && reel === C - 1 ? 1000 : 0)) * k);
  stopAt.forEach((t, reel) => events.push({ t, sfx: reel === C - 1 && tease ? 'salonTease' : 'lanternStop', rate: 1 + reel * .04 }));
  if (tease) events.push({ t: stopAt[C - 2] + 60, sfx: 'salonTeaseRise' });
  let t = add('spin', 0, stopAt.at(-1) / k + 160, { stopAt, from: fromStops, tease });
  let running = 0;
  const step = round.steps[0];
  if (step.wins.length) {
    events.push({ t, sfx: 'lanternWin' });
    t = add('wins', t, 1050);
    running += step.win; marks.push({ t, total: running });
  }
  if (round.hold) {
    events.push({ t, sfx: 'lanternDragon' });
    t = add('holdIntro', t, 1700, { shot: 'screen' });
    events.push({ t, sfx: 'lanternDoors' });
    t = add('doors', t, 1000, { stage: true, to: 'court' });
    round.hold.forEach((h, i) => {
      events.push({ t, sfx: 'lanternGong', rate: 1 + i * .02 });
      if (h.landed.length) events.push({ t: t + 560 * k, sfx: 'salonLock' });
      if (h.dragons.length) events.push({ t: t + 640 * k, sfx: 'lanternDragon' });
      t = add('respin', t, h.dragons.length ? 1700 : 980, { index: i, stage: true });
    });
    const values = round.hold.at(-1).values;
    const order = values.map((v, i) => (v ? i : -1)).filter(i => i >= 0).sort((a, b) => cellPos(M, a)[1] - cellPos(M, b)[1] || a - b);
    const per = Math.min(150, 2400 / order.length);
    order.forEach((_, n) => events.push({ t: t + n * per * k, sfx: 'salonCollect', rate: 1 + n * .025 }));
    if (round.grand) events.push({ t: t + order.length * per * k, sfx: 'salonJackpot' });
    t = add('collect', t, order.length * per + 600 + (round.grand ? 1100 : 0), { order, per: per * k, stage: true });
    running += round.holdWin; marks.push({ t, total: running });
    t = add('courtEnd', t, 1200, { stage: true });
  }
  if (round.chamber) {
    events.push({ t, sfx: 'lanternDragon', rate: .9 });
    t = add('chamberIntro', t, 1600, { shot: 'screen' });
    events.push({ t, sfx: 'lanternDoors' });
    t = add('doors', t, 1000, { stage: true, to: 'chamber' });
    let total = 0, doubled = false;
    round.chamber.picks.forEach((pick, i) => {
      gates.push({ t, kind: 'pick', of: CHESTS, label: 'CHOOSE A CHEST', index: i });
      events.push({ t, sfx: pick.type === 'collect' ? 'lanternGong' : pick.type === 'double' ? 'salonJackpot' : 'lanternChest' });
      t = add('chest', t, 950, { index: i, stage: true });
      if (pick.type === 'prize') total += pick.x;
      if (pick.type === 'double') doubled = true;
      marks.push({ t, total: running + total * (doubled ? 2 : 1) * round.bet });
    });
    running += round.chamber.win; marks.push({ t, total: running });
    t = add('chamberEnd', t, 1700, { stage: true });
  }
  if (round.win >= round.bet * 20) events.push({ t, sfx: 'salonJackpot' });
  else if (round.win > 0) events.push({ t, sfx: 'salonResult' });
  segments.push({ type: 'result', start: t, end: Infinity });
  return { segments, events: events.sort((a, b) => a.t - b.t), duration: t, marks, gates };
}

// ---- Scenery ----------------------------------------------------------------------
function palace(W, H) {
  return layer('lantern-palace', W, H, (g) => {
    const sky = g.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, '#12051c'); sky.addColorStop(.55, '#3a0b1e'); sky.addColorStop(1, '#5a1414');
    g.fillStyle = sky; g.fillRect(0, 0, W, H);
    const moon = g.createRadialGradient(W * .86, H * .12, 2, W * .86, H * .12, W * .07);
    moon.addColorStop(0, '#fff4d6'); moon.addColorStop(.7, '#ffd9a0'); moon.addColorStop(1, 'rgba(255,200,120,0)');
    g.fillStyle = moon; g.beginPath(); g.arc(W * .86, H * .12, W * .07, 0, TAU); g.fill();
    // Distant pagodas and hall roofs.
    g.fillStyle = '#1e0712';
    for (let i = 0; i < 7; i++) {
      const cx = W * (i / 6), w = W * (.08 + hash(i) * .06), h = H * (.2 + hash(i + 4) * .18), base = H * .62;
      g.fillRect(cx - w * .35, base - h, w * .7, h);
      for (let tier = 0; tier < 3; tier++) {
        const ty = base - h + tier * h * .3, tw = w * (1 - tier * .12);
        g.beginPath(); g.moveTo(cx - tw / 2 - w * .1, ty + h * .06); g.quadraticCurveTo(cx, ty - h * .1, cx + tw / 2 + w * .1, ty + h * .06); g.lineTo(cx + tw / 2, ty + h * .1); g.lineTo(cx - tw / 2, ty + h * .1); g.fill();
      }
    }
    // Palace facade: lacquer wall behind the windows.
    const wall = g.createLinearGradient(0, H * .2, 0, H);
    wall.addColorStop(0, '#6d0f16'); wall.addColorStop(1, '#2a0508');
    g.fillStyle = wall; g.fillRect(W * .04, H * .2, W * .92, H * .7);
    // Roof: two tiers of golden tiles with upturned eaves.
    for (const [y, inset, th] of [[H * .02, W * .12, H * .07], [H * .1, W * .015, H * .095]]) {
      g.beginPath();
      g.moveTo(inset - W * .02, y + th * 1.05); g.quadraticCurveTo(inset + W * .02, y + th * .5, inset + W * .07, y + th * .35);
      g.lineTo(W - inset - W * .07, y + th * .35); g.quadraticCurveTo(W - inset - W * .02, y + th * .5, W - inset + W * .02, y + th * 1.05);
      g.lineTo(W - inset - W * .03, y + th); g.lineTo(inset + W * .03, y + th); g.closePath();
      g.fillStyle = gilt(g, y, y + th, ['#ffe39a', '#c98b2a', '#7a4a10', '#e8b85a']); g.fill();
      g.strokeStyle = 'rgba(90,40,0,.6)'; g.lineWidth = 1.2;
      for (let x = inset + W * .07; x < W - inset - W * .07; x += W * .018) { g.beginPath(); g.moveTo(x, y + th * .4); g.lineTo(x, y + th * .95); g.stroke(); }
    }
    g.fillStyle = '#7a1018'; g.fillRect(W * .03, H * .195, W * .94, H * .04);
    g.fillStyle = gilt(g, H * .195, H * .235, GOLD); g.fillRect(W * .03, H * .232, W * .94, H * .008); g.fillRect(W * .03, H * .195, W * .94, H * .006);
    // Terrace and balustrade below the windows.
    const step = g.createLinearGradient(0, H * .85, 0, H);
    step.addColorStop(0, '#3b0d10'); step.addColorStop(1, '#120305');
    g.fillStyle = step; g.fillRect(0, H * .85, W, H * .15);
    g.fillStyle = gilt(g, H * .845, H * .86, GOLD); g.fillRect(W * .03, H * .845, W * .94, H * .01);
  });
}

function windows(g, G, t) {
  const { x0, y0, cw, ch, gw, gh, W, H } = G;
  g.save();
  // Rice-paper glow behind each reel window, lattice crown above it.
  for (let c = 0; c < C; c++) {
    const x = x0 + c * cw;
    const paper = g.createLinearGradient(0, y0, 0, y0 + gh);
    paper.addColorStop(0, '#fff1d2'); paper.addColorStop(.5, '#ffd9a0'); paper.addColorStop(1, '#f3b56b');
    g.fillStyle = paper; g.fillRect(x + cw * .06, y0, cw * .88, gh);
    g.fillStyle = `rgba(255,160,60,${.08 + .05 * Math.sin(t / 700 + c)})`; g.fillRect(x + cw * .06, y0, cw * .88, gh);
    g.strokeStyle = 'rgba(150,70,20,.12)'; g.lineWidth = 1;
    for (let k = 1; k < 8; k++) { g.beginPath(); g.moveTo(x + cw * .06, y0 + gh * k / 8); g.lineTo(x + cw * .94, y0 + gh * k / 8); g.stroke(); }
    // Arched lattice crown.
    g.strokeStyle = gilt(g, y0 - ch * .35, y0, GOLD); g.lineWidth = 3;
    g.beginPath(); g.moveTo(x + cw * .06, y0); g.quadraticCurveTo(x + cw / 2, y0 - ch * .38, x + cw * .94, y0); g.stroke();
    g.lineWidth = 1.2; for (let k = 1; k < 6; k++) { g.beginPath(); g.moveTo(x + cw * (.06 + k * .147), y0); g.lineTo(x + cw / 2, y0 - ch * .26); g.stroke(); }
  }
  // Lacquered pillars with gold capitals between and around the windows.
  for (let c = 0; c <= C; c++) {
    const x = x0 + c * cw, w = cw * .11;
    const pillar = g.createLinearGradient(x - w / 2, 0, x + w / 2, 0);
    pillar.addColorStop(0, '#5a0a10'); pillar.addColorStop(.4, '#c2232b'); pillar.addColorStop(1, '#4a070c');
    g.fillStyle = pillar; g.fillRect(x - w / 2, y0 - ch * .42, w, gh + ch * .5);
    g.fillStyle = gilt(g, y0 - ch * .45, y0 - ch * .3, GOLD);
    g.fillRect(x - w * .75, y0 - ch * .46, w * 1.5, ch * .1); g.fillRect(x - w * .75, y0 + gh + ch * .02, w * 1.5, ch * .07);
    g.fillRect(x - w * .6, y0 + gh * .5 - ch * .02, w * 1.2, ch * .04);
  }
  g.restore();
  void W; void H;
}

const PLAQUES = [['MINI', '10×'], ['MINOR', '25×'], ['MAJOR', '100×'], ['GRAND', `${LANTERN_GRAND_X}×`]];
function plaques(g, W, H, t, flash = -1) {
  PLAQUES.forEach(([name, x], i) => {
    const cx = W * (.2 + i * .2), swing = Math.sin(t / 900 + i * 1.3) * .03, w = W * .15, h = H * .06;
    g.save(); g.translate(cx, H * .155); g.rotate(swing);
    g.strokeStyle = '#d7b77a'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(-w * .3, -H * .03); g.lineTo(-w * .3, 0); g.moveTo(w * .3, -H * .03); g.lineTo(w * .3, 0); g.stroke();
    const lit = flash === i && Math.sin(t / 90) > 0;
    g.fillStyle = i === 3 ? '#7a0710' : '#3a0508'; g.beginPath(); g.roundRect(-w / 2, 0, w, h, h * .2); g.fill();
    g.lineWidth = 2.5; g.strokeStyle = gilt(g, 0, h, GOLD); g.stroke();
    if (lit) glow(g, 0, h / 2, w * .7, 'rgba(255,220,120,.9)', .8);
    text(g, name, 0, h * .33, { size: h * .32, weight: 800, fill: i === 3 ? '#ffe7a6' : '#ffd27a' });
    text(g, x, 0, h * .73, { size: h * .34, weight: 700, font: SERIF, fill: '#fff3d6' });
    g.restore();
  });
}

function skyLanterns(g, W, H, t, n, reduced) {
  const s = reduced ? t * .25 : t;
  for (let i = 0; i < n; i++) {
    const x = (hash(i) * W + Math.sin(s / 2400 + i) * W * .02), y = H - ((s * (.012 + hash(i + 3) * .015) + hash(i + 8) * H) % (H * 1.1));
    const size = W * (.008 + hash(i + 5) * .012);
    glow(g, x, y, size * 3.5, 'rgba(255,170,70,.7)', .5);
    g.fillStyle = '#ffb25a'; g.beginPath(); g.roundRect(x - size * .6, y - size, size * 1.2, size * 1.7, size * .4); g.fill();
    g.fillStyle = '#fff0c0'; g.fillRect(x - size * .3, y - size * .4, size * .6, size * .7);
  }
}

// An original golden dragon: a scaled serpentine body following a flight path across the screen.
function dragon(g, W, H, p, { y = .32, dir = 1, scale = 1, alpha = 1 } = {}) {
  if (p <= 0 || p >= 1) return;
  const segs = 34, len = W * .75 * scale;
  const headX = dir > 0 ? -W * .2 + (W * 1.5) * easeInOut(p) : W * 1.2 - W * 1.5 * easeInOut(p);
  const pts = [];
  for (let i = 0; i < segs; i++) {
    const u = i / segs, x = headX - dir * u * len;
    pts.push([x, H * y + Math.sin(u * 7 - p * 14) * H * .06 * scale + Math.sin(u * 3 + p * 4) * H * .02]);
  }
  g.save(); g.globalAlpha = alpha; g.lineCap = 'round'; g.lineJoin = 'round';
  for (let i = segs - 1; i > 0; i--) {
    const w = H * .045 * scale * (1 - i / segs * .75);
    g.strokeStyle = i % 2 ? '#c98b2a' : '#ffd36b'; g.lineWidth = w;
    g.beginPath(); g.moveTo(...pts[i]); g.lineTo(...pts[i - 1]); g.stroke();
    if (i % 3 === 0) { g.fillStyle = '#ff6a3a'; g.beginPath(); g.moveTo(pts[i][0], pts[i][1] - w * .45); g.lineTo(pts[i][0] - dir * w * .4, pts[i][1] - w * 1.1); g.lineTo(pts[i][0] - dir * w * .8, pts[i][1] - w * .4); g.fill(); }
  }
  // Head with horns and whiskers.
  const [hx, hy] = pts[0], hs = H * .05 * scale;
  glow(g, hx, hy, hs * 3, 'rgba(255,200,90,.7)', .6);
  g.fillStyle = gilt(g, hy - hs, hy + hs, GOLD);
  g.beginPath(); g.ellipse(hx + dir * hs * .4, hy, hs * 1.1, hs * .7, 0, 0, TAU); g.fill();
  g.strokeStyle = '#fff3c9'; g.lineWidth = hs * .14;
  g.beginPath(); g.moveTo(hx, hy - hs * .5); g.quadraticCurveTo(hx - dir * hs * .5, hy - hs * 1.6, hx - dir * hs * 1.2, hy - hs * 1.4); g.stroke();
  g.strokeStyle = '#ffdc7a'; g.lineWidth = hs * .07;
  g.beginPath(); g.moveTo(hx + dir * hs * 1.3, hy + hs * .2); g.quadraticCurveTo(hx + dir * hs * 2.2, hy + hs * .9, hx + dir * hs * 1.6, hy + hs * 1.5); g.stroke();
  g.fillStyle = '#c1121f'; g.beginPath(); g.arc(hx + dir * hs * .7, hy - hs * .2, hs * .14, 0, TAU); g.fill();
  g.restore();
}

// ---- Reels ------------------------------------------------------------------------
function clipWindows(g, G) { g.save(); g.beginPath(); for (let c = 0; c < C; c++) g.rect(G.x0 + c * G.cw + G.cw * .06, G.y0, G.cw * .88, G.gh); g.clip(); }

function paintSpin(g, G, seg, t, round, now) {
  clipWindows(g, G);
  for (let reel = 0; reel < C; reel++) {
    const strip = M.strips[reel], len = strip.length;
    const stop = round.stops[reel], from = seg.from?.[reel] ?? stop;
    const p = clamp(t / seg.stopAt[reel]);
    const travel = len * 2 + ((from - stop) % len + len) % len;
    const posn = from - travel * ease(p), base = Math.floor(posn), frac = posn - base;
    const settle = t > seg.stopAt[reel] ? Math.sin(clamp((t - seg.stopAt[reel]) / 160) * Math.PI) * G.ch * .08 : 0;
    const fast = p < .82;
    const x = G.x0 + (reel + .5) * G.cw;
    for (let j = -1; j <= R; j++) {
      const name = strip[(((base + j) % len) + len) % len];
      drawSymbol(g, 'lantern', name, x, G.y0 + (j - frac + .5) * G.ch + settle, { size: G.ch * .9, t: now, seed: j + reel * 9, alpha: fast ? .85 : 1, stretch: fast ? 1.2 : 1, still: fast });
    }
    if (seg.tease && reel === C - 1 && p < 1 && t > seg.stopAt[C - 2]) { g.fillStyle = `rgba(255,190,90,${.3 + .2 * Math.sin(t / 70)})`; g.fillRect(G.x0 + reel * G.cw, G.y0, G.cw, G.gh); }
  }
  g.restore();
}

function paintGrid(g, G, grid, now, { lit, dim } = {}) {
  clipWindows(g, G);
  for (let reel = 0; reel < C; reel++) for (let row = 0; row < R; row++) {
    const id = cellId(M, reel, row), [x, y] = G.center(reel, row), on = lit?.has(id);
    drawSymbol(g, 'lantern', grid[reel][row], x, y, { size: G.ch * .9, t: now, seed: id, lit: on, alpha: dim && !on ? .4 : 1 });
  }
  g.restore();
}

function lanternValue(g, x, y, v, bet, size) {
  const label = v.dragon ? fmt(v.x * bet) : v.label || fmt(v.x * bet);
  text(g, label, x, y + size * .1, { size: size * .2, weight: 800, fill: v.label || v.dragon ? '#fff0a8' : '#ffffff', stroke: '#3a0508', strokeWidth: size * .045 });
}

function paintLines(g, G, wins, now, only) {
  g.save(); g.lineJoin = 'round'; g.lineCap = 'round';
  wins.forEach((w, n) => {
    if (only != null && n !== only) return;
    const line = LINES[w.line];
    const color = LINE_COLORS[w.line % LINE_COLORS.length];
    g.strokeStyle = color; g.lineWidth = G.ch * .05; g.shadowColor = color; g.shadowBlur = 10; g.globalAlpha = .85;
    g.beginPath();
    line.forEach((row, reel) => { const [x, y] = G.center(reel, row); reel ? g.lineTo(x, y) : g.moveTo(G.x0 - 10, y); });
    g.lineTo(G.x0 + G.gw + 10, G.center(C - 1, line[C - 1])[1]); g.stroke();
  });
  g.restore();
  void now;
}

// ---- Bonus stages -------------------------------------------------------------------
function court(W, H) {
  return layer('lantern-court', W, H, (g) => {
    const bg = g.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#0c0412'); bg.addColorStop(.6, '#2a0712'); bg.addColorStop(1, '#4a0f12');
    g.fillStyle = bg; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 120; i++) { g.fillStyle = `rgba(255,230,200,${hash(i) * .6})`; g.beginPath(); g.arc(hash(i + 1) * W, hash(i + 2) * H * .4, hash(i + 3) * 1.6 + .3, 0, TAU); g.fill(); }
    // Courtyard walls, beams and the hanging rails.
    g.fillStyle = '#5c0d14'; g.fillRect(0, H * .72, W, H * .28);
    g.fillStyle = gilt(g, H * .72, H * .74, GOLD); g.fillRect(0, H * .72, W, H * .01);
    for (let r = 0; r < 4; r++) {
      const y = H * (.2 + r * .14);
      g.fillStyle = '#3b0a10'; g.fillRect(W * .06, y - H * .012, W * .88, H * .016);
      g.fillStyle = 'rgba(255,210,120,.35)'; g.fillRect(W * .06, y - H * .012, W * .88, H * .003);
    }
    for (const sx of [.04, .96]) { g.fillStyle = '#8e1a1f'; g.fillRect(W * sx - W * .02, H * .12, W * .04, H * .62); g.fillStyle = gilt(g, H * .1, H * .14, GOLD); g.fillRect(W * sx - W * .03, H * .1, W * .06, H * .03); }
    // Roof beam at the top.
    g.fillStyle = gilt(g, 0, H * .1, ['#ffe39a', '#c98b2a', '#7a4a10', '#e8b85a']);
    g.beginPath(); g.moveTo(0, H * .11); g.quadraticCurveTo(W * .06, H * .05, W * .14, H * .04); g.lineTo(W * .86, H * .04); g.quadraticCurveTo(W * .94, H * .05, W, H * .11); g.lineTo(W, H * .03); g.lineTo(0, H * .03); g.fill();
  });
}
function courtSpot(W, H, id) { const [reel, row] = cellPos(M, id); return [W * (.17 + reel * .165), H * (.255 + row * .14)]; }

function chamber(W, H) {
  return layer('lantern-chamber', W, H, (g) => {
    const bg = g.createRadialGradient(W / 2, H * .55, 10, W / 2, H * .55, W * .75);
    bg.addColorStop(0, '#4a2a12'); bg.addColorStop(.6, '#22120a'); bg.addColorStop(1, '#080403');
    g.fillStyle = bg; g.fillRect(0, 0, W, H);
    // Stone courses and a vaulted arch.
    g.strokeStyle = 'rgba(255,200,140,.08)'; g.lineWidth = 2;
    for (let y = 0; y < H; y += H * .06) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); for (let x = (y / (H * .06)) % 2 ? 0 : W * .05; x < W; x += W * .1) { g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + H * .06); g.stroke(); } }
    g.strokeStyle = gilt(g, 0, H * .3, GOLD); g.lineWidth = W * .012;
    g.beginPath(); g.moveTo(W * .08, H); g.lineTo(W * .08, H * .32); g.quadraticCurveTo(W / 2, -H * .08, W * .92, H * .32); g.lineTo(W * .92, H); g.stroke();
    // Gold heaped on the floor.
    for (let i = 0; i < 160; i++) {
      const x = W * (.1 + hash(i) * .8), y = H * (.9 + hash(i + 4) * .08);
      g.fillStyle = hash(i + 2) > .5 ? '#ffd36b' : '#c98b2a'; g.beginPath(); g.ellipse(x, y, W * .008, H * .006, 0, 0, TAU); g.fill();
    }
  });
}

function chest(g, x, y, s, openP, t) {
  const w = s, h = s * .7;
  g.save(); g.translate(x, y);
  g.fillStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.ellipse(0, h * .55, w * .6, h * .12, 0, 0, TAU); g.fill();
  const wood = g.createLinearGradient(0, -h * .1, 0, h * .5);
  wood.addColorStop(0, '#8a2a14'); wood.addColorStop(1, '#3e0f08');
  g.fillStyle = wood; g.beginPath(); g.roundRect(-w / 2, -h * .05, w, h * .55, w * .05); g.fill();
  g.fillStyle = gilt(g, -h * .1, h * .5, GOLD);
  g.fillRect(-w / 2, -h * .05, w, h * .06); g.fillRect(-w * .35, -h * .05, w * .06, h * .55); g.fillRect(w * .29, -h * .05, w * .06, h * .55);
  if (openP > 0) glow(g, 0, -h * .05, w * .9 * ease(openP), 'rgba(255,220,120,.95)', ease(openP));
  // Lid hinges back as it opens.
  g.save(); g.translate(0, -h * .05); g.scale(1, Math.cos(ease(openP) * Math.PI * .85) || .01);
  const lid = g.createLinearGradient(0, -h * .45, 0, 0); lid.addColorStop(0, '#a8361a'); lid.addColorStop(1, '#5a170c');
  g.fillStyle = lid; g.beginPath(); g.moveTo(-w / 2, 0); g.lineTo(-w / 2, -h * .2); g.quadraticCurveTo(0, -h * .55, w / 2, -h * .2); g.lineTo(w / 2, 0); g.closePath(); g.fill();
  g.strokeStyle = gilt(g, -h * .5, 0, GOLD); g.lineWidth = w * .045; g.stroke();
  g.restore();
  g.fillStyle = gilt(g, 0, h * .2, GOLD); g.beginPath(); g.roundRect(-w * .07, -h * .02, w * .14, h * .2, w * .02); g.fill();
  g.restore();
  void t;
}

// ---- Paint --------------------------------------------------------------------------
const segAt = (tl, t) => tl.segments.find(s => t >= s.start && t < s.end) || tl.segments.at(-1);
const shown = (tl, round, t) => { let v = 0; for (const m of tl.marks) if (t >= m.t) v = m.total; return t >= tl.duration ? round.win : Math.min(round.win, Math.floor(v)); };

export function paint(g, W, H, scene, now) {
  const G = geometry(W, H), round = scene.round, reduced = !!scene.reduced;
  if (!round) {
    facade(g, G, now, reduced);
    paintGrid(g, G, windowAt(M, scene.idleStops), now);
    footer(g, G, { msg: scene.message || `BET ${fmt(scene.bet)}  ·  PRACTICE CREDITS  ·  PRESS SPIN`, bet: scene.bet, win: 0 });
    vignette(g, W, H, .4);
    return;
  }
  const tl = scene.tl, t = now - scene.start, seg = segAt(tl, t), p = clamp((t - seg.start) / (seg.end - seg.start));
  const step = round.steps[0];
  if (seg.stage && seg.type !== 'doors') {
    if (['respin', 'collect', 'courtEnd'].includes(seg.type)) paintCourt(g, W, H, scene, round, seg, t, p, now, reduced);
    else paintChamber(g, W, H, scene, round, seg, t, p, now, reduced);
  } else if (seg.type === 'doors') {
    // Palace doors close over the facade, then open onto the next stage.
    if (p < .5) { facade(g, G, now, reduced); paintGrid(g, G, round.grid, now); }
    else if (seg.to === 'court') paintCourt(g, W, H, scene, round, { type: 'respin', index: -1 }, t, 0, now, reduced);
    else paintChamber(g, W, H, scene, round, { type: 'chest', index: -1 }, t, 0, now, reduced);
    doors(g, W, H, 1 - Math.abs(p - .5) * 2);
  } else {
    facade(g, G, now, reduced, seg.type === 'result' && round.grand ? 3 : -1);
    if (seg.type === 'spin') paintSpin(g, G, seg, t, round, now);
    else {
      const wins = step.wins;
      const showing = seg.type === 'wins' || (seg.type === 'result' && wins.length && !round.hold && !round.chamber);
      const only = seg.type === 'result' && showing ? Math.floor((t - seg.start) / 1100) % wins.length : null;
      const lanterns = new Set(step.values.map((v, i) => (v ? i : -1)).filter(i => i >= 0));
      const pearls = new Set(round.grid.flatMap((col, reel) => col.map((s, row) => (s === 'PEARL' ? cellId(M, reel, row) : -1))).filter(i => i >= 0));
      const lit = seg.type === 'holdIntro' ? lanterns : seg.type === 'chamberIntro' ? pearls : showing ? new Set((only != null ? [wins[only]] : wins).flatMap(w => w.cells)) : null;
      paintGrid(g, G, round.grid, now, { lit, dim: !!lit });
      step.values.forEach((v, i) => { if (v) { const [x, y] = cpos(G, i); lanternValue(g, x, y, v, round.bet, G.ch); } });
      if (showing) paintLines(g, G, wins, now, only);
      if (seg.type === 'holdIntro') { dragon(g, W, H, p, { y: .4, dir: 1, scale: 1.1 }); banner(g, W, H, 'HOLD & SPIN', `${lanterns.size} LANTERNS LIGHT THE COURT`, p, { tones: GOLD, accent: '#ff8a3a' }); }
      if (seg.type === 'chamberIntro') { dragon(g, W, H, p, { y: .36, dir: -1 }); banner(g, W, H, 'TREASURE CHAMBER', 'THREE PEARLS OPEN THE VAULT', p, { tones: GOLD, accent: '#ffcf5a' }); }
      if (seg.type === 'wins' && step.win >= round.bet * 5 && !reduced) dragon(g, W, H, p, { y: .25, dir: 1, scale: .7, alpha: .85 });
      if (seg.type === 'result' && only != null) footer(g, G, { msg: `LINE ${wins[only].line + 1}: ${wins[only].count} ${wins[only].symbol}`, bet: round.bet, win: round.win, big: true });
      else footer(g, G, { msg: seg.type === 'result' ? (round.win ? `WIN ${fmt(round.win)}` : 'NO WIN  ·  PRESS SPIN') : seg.type === 'wins' ? `${wins.length} WINNING LINE${wins.length > 1 ? 'S' : ''}` : '', bet: round.bet, win: shown(tl, round, t), big: seg.type === 'result' && round.win > 0 });
      vignette(g, W, H, .35);
      return;
    }
    footer(g, G, { msg: seg.tease && t > seg.stopAt[C - 2] ? 'ONE MORE…' : 'GOOD FORTUNE', bet: round.bet, win: 0 });
  }
  vignette(g, W, H, .35);
}

function facade(g, G, now, reduced, flash = -1) {
  const { W, H } = G;
  g.drawImage(palace(W, H), 0, 0, W, H);
  skyLanterns(g, W, H, now, reduced ? 6 : 14, reduced);
  text(g, 'LANTERN FESTIVAL', W / 2, H * .085, { size: H * .055, weight: 700, font: SERIF, fill: gilt(g, H * .06, H * .11, GOLD), glow: '#ff6b5a', blur: 20, stroke: '#3a0508', strokeWidth: 5, maxW: W * .6 });
  plaques(g, W, H, now, flash);
  windows(g, G, now);
}

function doors(g, W, H, closed) {
  if (closed <= 0) return;
  const w = W / 2 * ease(closed);
  for (const side of [0, 1]) {
    const x = side ? W - w : 0;
    const wood = g.createLinearGradient(x, 0, x + w, 0);
    wood.addColorStop(0, '#5a0a10'); wood.addColorStop(.5, '#b01e26'); wood.addColorStop(1, '#5a0a10');
    g.fillStyle = wood; g.fillRect(x, 0, w, H);
    g.fillStyle = '#ffd36b';
    for (let r = 0; r < 7; r++) for (let c = 0; c < 5; c++) { const sx = x + w * (.15 + c * .18), sy = H * (.12 + r * .12); g.beginPath(); g.arc(sx, sy, W * .007, 0, TAU); g.fill(); }
    g.fillStyle = gilt(g, H * .45, H * .55, GOLD); g.beginPath(); g.arc(side ? x + w * .1 : x + w * .9, H * .5, W * .025, 0, TAU); g.fill();
  }
}

function paintCourt(g, W, H, scene, round, seg, t, p, now, reduced) {
  g.drawImage(court(W, H), 0, 0, W, H);
  skyLanterns(g, W, H, now, reduced ? 4 : 10, reduced);
  const hold = round.hold, base = round.steps[0].values;
  const idx = seg.type === 'respin' ? seg.index : hold.length - 1;
  const before = idx <= 0 ? base : hold[idx - 1].values;
  const after = idx < 0 ? base : hold[idx].values;
  const settled = seg.type !== 'respin' || p >= .58;
  const current = settled ? after : before;
  const respins = idx < 0 ? 3 : settled ? hold[idx].respins : idx ? hold[idx - 1].respins : 3;
  text(g, 'THE LANTERN COURT', W / 2, H * .085, { size: H * .05, weight: 700, font: SERIF, fill: gilt(g, H * .06, H * .11, GOLD), glow: '#ff6b5a', blur: 18 });
  // Respin gongs.
  for (let i = 0; i < 3; i++) {
    const x = W * (.42 + i * .08), y = H * .155, on = i < respins;
    g.fillStyle = on ? gilt(g, y - H * .025, y + H * .025, GOLD) : 'rgba(120,80,40,.4)';
    g.beginPath(); g.arc(x, y, H * .022, 0, TAU); g.fill();
    if (on) glow(g, x, y, H * .05, 'rgba(255,210,120,.8)', .4);
  }
  text(g, 'RESPINS', W * .3, H * .155, { size: H * .022, weight: 700, fill: '#ffd27a' });
  text(g, `GRAND ${LANTERN_GRAND_X}×`, W * .72, H * .155, { size: H * .026, weight: 700, font: SERIF, fill: '#ffe7a6' });
  const landed = seg.type === 'respin' && idx >= 0 ? hold[idx].landed : [];
  const dragons = seg.type === 'respin' && idx >= 0 ? hold[idx].dragons : [];
  const collecting = seg.type === 'collect';
  for (let i = 0; i < M.cells; i++) {
    const [x, y] = courtSpot(W, H, i), size = H * .13;
    g.strokeStyle = 'rgba(255,210,120,.4)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(x, y - size * .62); g.lineTo(x, y - size * .42); g.stroke();
    const v = current[i];
    if (!v) {
      g.strokeStyle = 'rgba(255,190,120,.28)'; g.lineWidth = 2; g.beginPath(); g.ellipse(x, y, size * .32, size * .38, 0, 0, TAU); g.stroke();
      if (seg.type === 'respin' && !settled && !reduced) { g.fillStyle = `rgba(255,150,80,${.1 + .1 * Math.sin(t / 40 + i)})`; g.beginPath(); g.ellipse(x, y, size * .3, size * .36, 0, 0, TAU); g.fill(); }
      continue;
    }
    const isNew = landed.includes(i) && settled;
    const pop = isNew ? 1 + .45 * (1 - ease((p - .58) / .42)) : 1;
    const order = collecting ? seg.order.indexOf(i) : -1;
    const taken = collecting && order >= 0 && t - seg.start >= order * seg.per;
    drawSymbol(g, 'lantern', v.dragon ? 'DRAGON' : 'LANTERN', x, y, { size: size * pop, t: now, seed: i, alpha: taken ? .5 : 1, lit: isNew || taken });
    lanternValue(g, x, y + size * .18, v, round.bet, size);
  }
  if (dragons.length && seg.type === 'respin' && p > .5) dragon(g, W, H, (p - .5) * 2, { y: .45, dir: 1, scale: .9 });
  if (seg.type === 'respin' && idx >= 0 && !hold[idx].landed.length && settled) text(g, 'NO NEW LANTERN', W / 2, H * .8, { size: H * .035, weight: 700, fill: '#ffd27a' });
  let tally = 0;
  if (collecting) {
    const n = Math.min(seg.order.length, Math.floor((t - seg.start) / seg.per) + 1);
    tally = seg.order.slice(0, n).reduce((a, i) => a + after[i].x, 0) * round.bet;
    if (round.grand && t - seg.start > seg.order.length * seg.per) { tally += LANTERN_GRAND_X * round.bet; banner(g, W, H, 'GRAND', `ALL TWENTY LANTERNS · ${LANTERN_GRAND_X}× THE BET`, clamp((t - seg.start - seg.order.length * seg.per) / 1100), { tones: GOLD, accent: '#ffcf5a' }); }
  }
  if (seg.type === 'courtEnd') banner(g, W, H, 'COURT COLLECTED', `${fmt(round.holdWin)} PRACTICE CREDITS`, p, { tones: GOLD, accent: '#ff8a3a' });
  winPlate(g, W / 2, H * .9, W * .32, H * .1, collecting ? 'COLLECT' : 'HOLD & SPIN', fmt(collecting ? tally + round.steps[0].win : shown(scene.tl, round, t)), { tones: GOLD, edge: '#ffd27a' });
}

function paintChamber(g, W, H, scene, round, seg, t, p, now, reduced) {
  g.drawImage(chamber(W, H), 0, 0, W, H);
  // Torches.
  for (const sx of [.05, .95]) {
    const x = W * sx, y = H * .36, f = reduced ? .8 : .8 + .2 * Math.sin(now / 60 + sx * 9) * Math.sin(now / 97);
    glow(g, x, y, W * .12 * f, 'rgba(255,160,60,.8)', .7);
    g.fillStyle = '#ffcf5a'; g.beginPath(); g.moveTo(x - W * .012, y); g.quadraticCurveTo(x, y - H * .07 * f, x + W * .012, y); g.fill();
    g.fillStyle = '#5a3010'; g.fillRect(x - W * .006, y, W * .012, H * .08);
  }
  const picks = round.chamber.picks, choices = scene.choices || [];
  const done = seg.type === 'chest' ? seg.index : seg.type === 'chamberEnd' || seg.type === 'result' ? picks.length : 0;
  let total = 0, doubled = false;
  text(g, 'THE TREASURE CHAMBER', W / 2, H * .085, { size: H * .05, weight: 700, font: SERIF, fill: gilt(g, H * .06, H * .11, GOLD), glow: '#ffcf5a', blur: 18 });
  CHEST_LAYOUT.forEach((c, i) => {
    const k = choices.indexOf(i);
    const opened = k >= 0 && (k < done || (k === done && seg.type === 'chest'));
    const openP = !opened ? 0 : k < done ? 1 : p;
    const x = c.x * W, y = c.y * H, s = c.s * W;
    const waitingHere = scene.waiting?.kind === 'pick' && k < 0;
    if (waitingHere && !reduced) glow(g, x, y, s * .8, 'rgba(255,220,140,.6)', .25 + .2 * Math.sin(now / 200 + i));
    chest(g, x, y, s, openP, now);
    if (opened) {
      const pick = picks[k];
      const label = pick.type === 'prize' ? fmt(pick.x * round.bet) : pick.type === 'double' ? 'DOUBLE' : 'COLLECT';
      const rise = ease(clamp(openP * 1.4)) * s * .45;
      if (pick.type === 'double') drawSymbol(g, 'lantern', 'PEARL', x, y - rise - s * .2, { size: s * .55, t: now, seed: i });
      text(g, label, x, y - rise, { size: s * (pick.type === 'prize' ? .26 : .2), weight: 800, fill: pick.type === 'collect' ? '#ffb3a0' : '#fff0a8', stroke: '#2a0a04', strokeWidth: s * .04 });
    }
  });
  picks.slice(0, done + (seg.type === 'chest' && p > .5 ? 1 : 0)).forEach(pick => { if (pick.type === 'prize') total += pick.x; if (pick.type === 'double') doubled = true; });
  const value = total * (doubled ? 2 : 1) * round.bet;
  if (scene.waiting?.kind === 'pick') text(g, 'CHOOSE A CHEST', W / 2, H * .17, { size: H * .036, weight: 800, fill: '#fff0c0', glow: '#ffcf5a', blur: 14 });
  else text(g, doubled ? 'THE DRAGON PEARL DOUBLES THE CHAMBER' : 'FIND COLLECT TO LEAVE THE VAULT', W / 2, H * .17, { size: H * .028, weight: 700, fill: '#ffd9a0' });
  if (seg.type === 'chamberEnd') banner(g, W, H, 'TREASURE COLLECTED', `${fmt(round.chamber.win)} PRACTICE CREDITS${round.chamber.doubled ? ' · DOUBLED' : ''}`, p, { tones: GOLD, accent: '#ffcf5a' });
  winPlate(g, W / 2, H * .92, W * .32, H * .09, doubled ? 'CHAMBER ×2' : 'CHAMBER', fmt(value), { tones: GOLD, edge: '#ffd27a' });
}

function footer(g, G, { msg, bet, win, big }) {
  const { W, H } = G;
  const y = H * .925;
  winPlate(g, W / 2, y, W * .3, H * .1, 'WIN', fmt(win || 0), { tones: GOLD, edge: '#ffd27a', ink: 'rgba(40,6,10,.82)', big });
  winPlate(g, W * .17, y, W * .2, H * .075, 'BET', fmt(bet), { tones: GOLD, edge: 'rgba(255,210,122,.6)', ink: 'rgba(40,6,10,.82)' });
  winPlate(g, W * .83, y, W * .2, H * .075, '40 LINES', '6 = HOLD', { tones: GOLD, edge: 'rgba(255,210,122,.6)', ink: 'rgba(40,6,10,.82)' });
  if (msg) text(g, msg, W / 2, H * .245, { size: H * .028, weight: 700, fill: '#fff0d0', glow: 'rgba(0,0,0,.9)', blur: 6, maxW: W * .8 });
}

// Upper display above the main screen: the palace sky with a golden dragon circling the jackpots.
export function paintTopper(g, W, H, scene, now) {
  const round = scene.round;
  const seg = round ? segAt(scene.tl, now - scene.start) : null;
  const sky = g.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, '#12051c'); sky.addColorStop(1, '#5a1414');
  g.fillStyle = sky; g.fillRect(0, 0, W, H);
  skyLanterns(g, W, H, now, scene.reduced ? 4 : 9, scene.reduced);
  const loop = scene.reduced ? .5 : ((now / 7000) % 1.3);
  dragon(g, W, H * 1.6, loop, { y: .32, dir: Math.floor(now / 9100) % 2 ? -1 : 1, scale: .55, alpha: .9 });
  const mode = seg && ['doors', 'respin', 'collect', 'courtEnd'].includes(seg.type) && round.hold && !['chest', 'chamberEnd'].includes(seg.type) ? 'HOLD & SPIN'
    : seg && ['chamberIntro', 'chest', 'chamberEnd'].includes(seg.type) ? 'TREASURE CHAMBER' : null;
  if (mode) text(g, mode, W / 2, H * .5, { size: H * .26, weight: 800, font: SERIF, fill: gilt(g, H * .35, H * .65, GOLD), glow: '#ff6b5a', blur: 18, stroke: '#3a0508', strokeWidth: 4 });
  else PLAQUES.forEach(([name, x], i) => {
    const cx = W * (.14 + i * .24), w = W * .2, h = H * .5, y = H * .25;
    g.fillStyle = i === 3 ? '#7a0710' : 'rgba(58,5,8,.92)'; g.beginPath(); g.roundRect(cx - w / 2, y, w, h, h * .18); g.fill();
    g.lineWidth = 2; g.strokeStyle = gilt(g, y, y + h, GOLD); g.stroke();
    text(g, name, cx, y + h * .3, { size: h * .26, weight: 800, fill: '#ffd27a' });
    text(g, x, cx, y + h * .7, { size: h * .32, weight: 700, font: SERIF, fill: '#fff3d6' });
  });
}

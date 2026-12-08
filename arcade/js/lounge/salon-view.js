// Grand Salon presentation: turns a decided round into a timeline and paints any
// moment of it onto a 16:10 canvas. The seated panel and the 3D cabinet screen
// share this painter, so the cabinet always shows what the player sees.
import { MACHINES, ROWS, COLS, LINES, WILD, CASCADE_LADDER, WHEEL, LANTERN_GRAND_X, windowAt } from './salon-slots.js';
import { salonSymbol } from './salon-symbols.js';

const TAU = Math.PI * 2;
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const ease = t => 1 - (1 - clamp(t)) ** 3;
const fmt = n => Math.floor(n).toLocaleString('en-US');
const LINE_COLORS = ['#ffd36e', '#7df2d0', '#ff8fc8', '#9fb7ff', '#ffa86b', '#c6f27d', '#e7a7ff', '#7fd6ff', '#ff7a7a', '#fff1a8'];

// ---- Timeline -------------------------------------------------------------------
export function buildTimeline(round, fromStops, fast = false) {
  const machine = MACHINES[round.id];
  const k = fast ? .55 : 1;
  const segments = [], events = [];
  const add = (type, start, length, data = {}) => { segments.push({ type, start, end: start + length * k, ...data }); return start + length * k; };
  // Anticipation: a slower final reel when the feature is one symbol away.
  const flat = reel => round.grid[reel];
  let tease = false;
  if (machine.id === 'carousel') tease = flat(0).includes('TICKET') && flat(2).includes('TICKET');
  if (machine.id === 'lantern') tease = round.grid.slice(0, 4).flat().filter(s => s === 'LANTERN').length >= 4;
  const stopAt = round.stops.map((_, reel) => (520 + reel * 170 + (tease && reel === COLS - 1 ? 950 : 0)) * k);
  stopAt.forEach((t, reel) => events.push({ t, sfx: reel === COLS - 1 && tease ? 'salonTease' : 'salonStop', rate: 1 + reel * .05 }));
  if (tease) events.push({ t: stopAt[COLS - 2] + 60, sfx: 'salonTeaseRise' });
  let t = add('spin', 0, stopAt.at(-1) / k + 140, { stopAt, from: fromStops, tease });
  let running = 0;
  const marks = [];
  if (machine.id === 'aurora') {
    round.steps.forEach((step, i) => {
      if (!step.wins.length) return;
      events.push({ t, sfx: i ? 'salonCascadeWin' : 'salonWin', rate: 1 + Math.min(i, 5) * .08 });
      t = add('wins', t, 720, { step: i });
      running += step.win; marks.push({ t, total: running });
      if (!round.steps[i + 1]) return; // cascade cap reached: nothing left to drop in
      events.push({ t, sfx: 'salonShatter' });
      t = add('shatter', t, 320, { step: i });
      t = add('fall', t, 430, { step: i });
      events.push({ t: t - 80 * k, sfx: 'salonLand' });
    });
  } else {
    const step = round.steps[0];
    if (machine.id === 'carousel' && step.wildReels.length) {
      events.push({ t, sfx: 'salonExpand' });
      t = add('expand', t, 700);
    }
    if (step.wins.length) {
      events.push({ t, sfx: 'salonWin' });
      t = add('wins', t, 950, { step: 0 });
      running += step.win; marks.push({ t, total: running });
    }
    if (round.hold) {
      events.push({ t, sfx: 'salonFeature' });
      t = add('holdIntro', t, 1300);
      round.hold.forEach((h, i) => {
        events.push({ t, sfx: 'salonRespin' });
        if (h.landed.length) events.push({ t: t + 560 * k, sfx: 'salonLock' });
        t = add('respin', t, 960, { index: i });
      });
      const values = round.hold.at(-1).values;
      const order = values.map((v, i) => (v ? i : -1)).filter(i => i >= 0).sort((a, b) => (a % ROWS) - (b % ROWS) || a - b);
      const per = Math.min(160, 2200 / order.length);
      order.forEach((_, n) => events.push({ t: t + n * per * k, sfx: 'salonCollect', rate: 1 + n * .03 }));
      const collectLength = order.length * per + 500 + (round.grand ? 900 : 0);
      if (round.grand) events.push({ t: t + order.length * per * k, sfx: 'salonJackpot' });
      t = add('collect', t, collectLength, { order, per: per * k });
      running += round.holdWin; marks.push({ t, total: running });
    }
    if (round.wheel) {
      events.push({ t, sfx: 'salonFeature' });
      t = add('wheelIntro', t, 900);
      const turns = 5;
      const segAngle = TAU / WHEEL.length;
      const target = turns * TAU + (WHEEL.length - round.wheel.segment - .5) * segAngle;
      const wheelStart = t;
      t = add('wheel', t, 4200, { target });
      for (let n = 0; n < 46; n++) events.push({ t: wheelStart + 4200 * k * (1 - (1 - n / 46) ** .45), sfx: 'salonClick', vol: .5 });
      events.push({ t, sfx: 'salonWin' });
      t = add('wheelWin', t, 1100);
      running += round.wheelWin; marks.push({ t, total: running });
    }
  }
  if (round.win >= round.bet * 20) events.push({ t, sfx: 'salonJackpot' });
  else if (round.win > 0) events.push({ t, sfx: 'salonResult' });
  segments.push({ type: 'result', start: t, end: Infinity });
  return { segments, events: events.sort((a, b) => a.t - b.t), duration: t, marks, machine };
}

const segmentAt = (tl, t) => tl.segments.find(s => t >= s.start && t < s.end) || tl.segments.at(-1);
export function shownWin(tl, round, t) {
  let total = 0;
  for (const m of tl.marks) if (t >= m.t) total = m.total;
  return t >= tl.duration ? round.win : Math.min(round.win, Math.floor(total));
}

// ---- Painting ---------------------------------------------------------------------
function layout(W, H) {
  const top = H * .17, bottom = H * .13, side = W * .045;
  const gw = W - side * 2, gh = H - top - bottom;
  return { top, bottom, side, gw, gh, cw: gw / COLS, ch: gh / ROWS };
}
const center = (L, reel, row) => [L.side + (reel + .5) * L.cw, L.top + (row + .5) * L.ch];

function background(g, W, H, machine, now) {
  const s = now / 1000;
  if (machine.id === 'aurora') {
    const sky = g.createLinearGradient(0, 0, 0, H); sky.addColorStop(0, '#070b22'); sky.addColorStop(1, '#101a3a');
    g.fillStyle = sky; g.fillRect(0, 0, W, H);
    g.globalCompositeOperation = 'lighter';
    for (const [c, off, amp] of [['rgba(90,255,200,.16)', 0, .1], ['rgba(160,120,255,.14)', 2, .14], ['rgba(80,200,255,.12)', 4, .08]]) {
      g.fillStyle = c; g.beginPath(); g.moveTo(0, H * .1);
      for (let x = 0; x <= W; x += W / 24) g.lineTo(x, H * (.12 + amp * Math.sin(x / W * 6 + s * .7 + off)));
      for (let x = W; x >= 0; x -= W / 24) g.lineTo(x, H * (.42 + amp * Math.sin(x / W * 5 + s * .5 + off)));
      g.fill();
    }
    g.globalCompositeOperation = 'source-over';
  } else if (machine.id === 'lantern') {
    const bg = g.createRadialGradient(W / 2, H * .45, 10, W / 2, H / 2, W * .7); bg.addColorStop(0, '#3a0c12'); bg.addColorStop(1, '#0d0406');
    g.fillStyle = bg; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 14; i++) {
      const x = ((i * 97.3) % 1) * W + (i * 71) % W, y = H - ((s * 14 + i * 53) % (H + 40));
      const glow = g.createRadialGradient(x % W, y, 0, x % W, y, W * .025);
      glow.addColorStop(0, 'rgba(255,190,90,.55)'); glow.addColorStop(1, 'rgba(255,120,40,0)');
      g.fillStyle = glow; g.fillRect(x % W - W * .03, y - W * .03, W * .06, W * .06);
    }
  } else {
    const bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#2a0d2c'); bg.addColorStop(1, '#12061a');
    g.fillStyle = bg; g.fillRect(0, 0, W, H);
    const stripes = 16;
    for (let i = 0; i < stripes; i++) {
      g.fillStyle = i % 2 ? '#ffe7f3' : '#d93f86';
      g.beginPath(); g.moveTo(i * W / stripes, 0); g.lineTo((i + 1) * W / stripes, 0);
      g.lineTo((i + 1) * W / stripes, H * .055); g.arc((i + .5) * W / stripes, H * .055, W / stripes / 2, 0, Math.PI); g.fill();
    }
    g.fillStyle = 'rgba(255,220,150,.08)';
    for (let i = 0; i < 9; i++) { g.beginPath(); g.arc(W * (i + .5) / 9, H * .085, 2 + Math.sin(s * 4 + i) * 1.2 + 1.5, 0, TAU); g.fillStyle = `rgba(255,226,150,${.5 + .5 * Math.sin(s * 5 + i * 1.7)})`; g.fill(); }
  }
}

function gilt(g, y0, y1) {
  const grad = g.createLinearGradient(0, y0, 0, y1);
  grad.addColorStop(0, '#fff3d6'); grad.addColorStop(.5, '#d7b77a'); grad.addColorStop(.55, '#a68246'); grad.addColorStop(1, '#f0d9a6');
  return grad;
}

function header(g, W, H, machine, state) {
  const L = layout(W, H);
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = `600 ${Math.round(H * .062)}px Didot, 'Bodoni MT', Georgia, serif`;
  g.fillStyle = gilt(g, H * .05, H * .12);
  g.shadowColor = machine.a; g.shadowBlur = H * .03;
  g.fillText(machine.title, W / 2, H * .075, W * .62); g.shadowBlur = 0;
  g.font = `600 ${Math.round(H * .03)}px 'Segoe UI', system-ui, sans-serif`;
  if (machine.id === 'aurora') {
    const w = W * .07;
    CASCADE_LADDER.forEach((m, i) => {
      const x = W / 2 + (i - 2) * w * 1.08, y = L.top - H * .033, lit = state.ladder >= i;
      g.fillStyle = lit ? 'rgba(125,242,208,.9)' : 'rgba(255,255,255,.08)';
      g.strokeStyle = lit ? '#fff' : 'rgba(255,255,255,.25)'; g.lineWidth = 1;
      g.beginPath(); g.roundRect(x - w / 2, y - H * .022, w, H * .044, H * .02); g.fill(); g.stroke();
      g.fillStyle = lit ? '#08122a' : 'rgba(255,255,255,.55)'; g.fillText('×' + m, x, y + 1);
    });
  } else if (machine.id === 'lantern') {
    g.fillStyle = '#ffd27a';
    const text = state.respins != null ? `HOLD & SPIN  ·  RESPINS ${'●'.repeat(state.respins)}${'○'.repeat(3 - state.respins)}`
      : `GRAND ${LANTERN_GRAND_X}×  ·  MAJOR 100×  ·  MINOR 25×  ·  MINI 10×`;
    g.fillText(text, W / 2, L.top - H * .033, W * .9);
  } else {
    g.fillStyle = '#ffe08a';
    g.fillText('EXPANDING WILDS  ·  3 TICKETS SPIN THE PRIZE WHEEL', W / 2, L.top - H * .033, W * .9);
  }
}

function frameCells(g, L, machine) {
  for (let reel = 0; reel < COLS; reel++) {
    const x = L.side + reel * L.cw;
    const shade = g.createLinearGradient(0, L.top, 0, L.top + L.gh);
    shade.addColorStop(0, 'rgba(255,255,255,.10)'); shade.addColorStop(.5, 'rgba(255,255,255,.04)'); shade.addColorStop(1, 'rgba(0,0,0,.25)');
    g.fillStyle = shade; g.fillRect(x + 2, L.top, L.cw - 4, L.gh);
  }
  g.strokeStyle = gilt(g, L.top, L.top + L.gh); g.lineWidth = Math.max(2, L.cw * .02);
  g.strokeRect(L.side - 2, L.top - 2, L.gw + 4, L.gh + 4);
  g.strokeStyle = 'rgba(255,236,190,.22)'; g.lineWidth = 1;
  for (let reel = 1; reel < COLS; reel++) { g.beginPath(); g.moveTo(L.side + reel * L.cw, L.top); g.lineTo(L.side + reel * L.cw, L.top + L.gh); g.stroke(); }
}

function drawSymbol(g, L, machine, name, cx, cy, scale = 1, alpha = 1, stretch = 1) {
  const size = Math.min(L.cw, L.ch) * .84 * scale;
  const img = salonSymbol(name, machine.id, size > 90 ? 192 : 128);
  g.globalAlpha = alpha;
  g.drawImage(img, cx - size / 2, cy - size * stretch / 2, size, size * stretch);
  g.globalAlpha = 1;
}

function clipGrid(g, L) { g.save(); g.beginPath(); g.rect(L.side, L.top, L.gw, L.gh); g.clip(); }

function paintSpin(g, L, machine, seg, t, round) {
  clipGrid(g, L);
  for (let reel = 0; reel < COLS; reel++) {
    const strip = machine.strips[reel], len = strip.length;
    const stop = round.stops[reel], from = seg.from?.[reel] ?? stop;
    const p = clamp(t / seg.stopAt[reel]);
    const travel = len * 2 + ((from - stop) % len + len) % len;
    const pos = from - travel * ease(p);
    const base = Math.floor(pos), frac = pos - base;
    const settle = t > seg.stopAt[reel] ? Math.sin(clamp((t - seg.stopAt[reel]) / 140) * Math.PI) * L.ch * .07 : 0;
    const fast = p < .82;
    const x = L.side + (reel + .5) * L.cw;
    for (let j = -1; j <= ROWS; j++) {
      const name = strip[(((base + j) % len) + len) % len];
      const y = L.top + (j - frac + .5) * L.ch + settle;
      drawSymbol(g, L, machine, name, x, y, 1, fast ? .82 : 1, fast ? 1.18 : 1);
    }
    if (seg.tease && reel === COLS - 1 && p < 1 && t > seg.stopAt[COLS - 2]) {
      const pulse = .35 + .25 * Math.sin(t / 70);
      g.fillStyle = `rgba(255,214,120,${pulse})`; g.fillRect(L.side + reel * L.cw, L.top, L.cw, L.gh);
    }
  }
  g.restore();
}

function paintGrid(g, L, machine, grid, opts = {}) {
  const { win, dim, scaleOf, alphaOf, offsetOf, now = 0 } = opts;
  clipGrid(g, L);
  for (let reel = 0; reel < COLS; reel++) for (let row = 0; row < ROWS; row++) {
    const i = reel * ROWS + row;
    const [x, y] = center(L, reel, row);
    const name = grid[reel][row];
    if (!name) continue;
    const lit = win?.has(i);
    if (lit) {
      const pulse = .55 + .45 * Math.sin(now / 110);
      const glow = g.createRadialGradient(x, y, 2, x, y, L.cw * .62);
      glow.addColorStop(0, `rgba(255,236,170,${.55 * pulse})`); glow.addColorStop(1, 'rgba(255,200,90,0)');
      g.fillStyle = glow; g.fillRect(x - L.cw / 2, y - L.ch / 2, L.cw, L.ch);
    }
    drawSymbol(g, L, machine, name, x, y + (offsetOf?.(i) || 0), (scaleOf?.(i) ?? 1) * (lit ? 1 + .05 * Math.sin(now / 120) : 1), alphaOf?.(i) ?? 1);
    if (dim && !lit) { g.fillStyle = 'rgba(4,4,10,.52)'; g.fillRect(x - L.cw / 2, y - L.ch / 2, L.cw, L.ch); }
  }
  g.restore();
}

function paintLines(g, L, wins, now, only) {
  wins.forEach((w, n) => {
    if (only != null && n !== only) return;
    if (w.line == null) return;
    const line = LINES[w.line];
    g.strokeStyle = LINE_COLORS[w.line % LINE_COLORS.length]; g.lineWidth = Math.max(2.5, L.ch * .035);
    g.shadowColor = g.strokeStyle; g.shadowBlur = 8; g.lineJoin = 'round';
    g.beginPath();
    line.forEach((row, reel) => { const [x, y] = center(L, reel, row); reel ? g.lineTo(x, y) : g.moveTo(L.side - 6, y); });
    g.lineTo(L.side + L.gw + 6, center(L, COLS - 1, line[COLS - 1])[1]);
    g.stroke(); g.shadowBlur = 0;
  });
  for (const w of wins) {
    if (only != null && wins[only] !== w) continue;
    for (const i of w.cells) {
      const [x, y] = center(L, Math.floor(i / ROWS), i % ROWS);
      g.strokeStyle = `rgba(255,238,180,${.6 + .4 * Math.sin(now / 90)})`; g.lineWidth = 2.5;
      g.beginPath(); g.roundRect(x - L.cw / 2 + 4, y - L.ch / 2 + 4, L.cw - 8, L.ch - 8, 10); g.stroke();
    }
  }
}

function shards(g, L, cells, p) {
  for (const i of cells) {
    const [x, y] = center(L, Math.floor(i / ROWS), i % ROWS);
    for (let k = 0; k < 9; k++) {
      const a = k / 9 * TAU + i, r = L.cw * .5 * ease(p);
      g.fillStyle = `rgba(${k % 2 ? '190,255,235' : '220,200,255'},${1 - p})`;
      g.save(); g.translate(x + Math.cos(a) * r, y + Math.sin(a) * r + p * p * L.ch * .4); g.rotate(a + p * 6);
      g.beginPath(); g.moveTo(0, -L.cw * .06); g.lineTo(L.cw * .04, L.cw * .05); g.lineTo(-L.cw * .04, L.cw * .05); g.fill(); g.restore();
    }
  }
}

function lanternValue(g, L, i, v, bet, scale = 1) {
  const [x, y] = center(L, Math.floor(i / ROWS), i % ROWS);
  const label = v.label || fmt(v.x * bet);
  g.font = `800 ${Math.round(L.ch * .2 * scale)}px 'Segoe UI', system-ui, sans-serif`;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.lineWidth = 4; g.strokeStyle = '#3a0508'; g.strokeText(label, x, y + L.ch * .06);
  g.fillStyle = v.label ? '#fff0a8' : '#ffffff'; g.fillText(label, x, y + L.ch * .06);
}

function paintWheel(g, W, H, angle, highlight, now) {
  const cx = W / 2, cy = H * .56, r = H * .36, seg = TAU / WHEEL.length;
  g.fillStyle = 'rgba(8,2,12,.72)'; g.fillRect(0, 0, W, H);
  g.save(); g.translate(cx, cy); g.rotate(angle);
  WHEEL.forEach((s, i) => {
    g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, r, -Math.PI / 2 + i * seg, -Math.PI / 2 + (i + 1) * seg); g.closePath();
    g.fillStyle = s.x >= 100 ? '#ffd36b' : i % 2 ? '#d93f86' : '#fff0f6';
    if (highlight === i) g.fillStyle = Math.sin(now / 80) > 0 ? '#ffffff' : '#ffe08a';
    g.fill(); g.strokeStyle = '#a77a2e'; g.lineWidth = 2; g.stroke();
    g.save(); g.rotate(-Math.PI / 2 + (i + .5) * seg); g.translate(r * .7, 0); g.rotate(Math.PI / 2);
    g.fillStyle = s.x >= 100 ? '#5a1238' : i % 2 ? '#fff6e0' : '#7a1d4a';
    g.font = `800 ${Math.round(r * .14)}px 'Segoe UI', system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(s.x + '×', 0, 0); g.restore();
  });
  g.restore();
  g.lineWidth = r * .06; g.strokeStyle = gilt(g, cy - r, cy + r); g.beginPath(); g.arc(cx, cy, r, 0, TAU); g.stroke();
  for (let i = 0; i < 24; i++) { const a = i / 24 * TAU; g.fillStyle = (Math.floor(now / 120) + i) % 2 ? '#fff6d6' : '#ffb347'; g.beginPath(); g.arc(cx + Math.cos(a) * r, cy + Math.sin(a) * r, r * .025, 0, TAU); g.fill(); }
  const hub = g.createRadialGradient(cx - 4, cy - 4, 2, cx, cy, r * .16); hub.addColorStop(0, '#fff3d6'); hub.addColorStop(1, '#a68246');
  g.fillStyle = hub; g.beginPath(); g.arc(cx, cy, r * .15, 0, TAU); g.fill();
  g.fillStyle = '#ffffff'; g.strokeStyle = '#a68246'; g.lineWidth = 2;
  g.beginPath(); g.moveTo(cx, cy - r + r * .14); g.lineTo(cx - r * .07, cy - r - r * .08); g.lineTo(cx + r * .07, cy - r - r * .08); g.closePath(); g.fill(); g.stroke();
}

function footer(g, W, H, text, big) {
  g.textAlign = 'center'; g.textBaseline = 'middle';
  if (big) {
    g.fillStyle = 'rgba(215,183,122,.16)'; g.fillRect(W * .25, H * .885, W * .5, H * .09);
    g.strokeStyle = '#d7b77a'; g.lineWidth = 1.5; g.strokeRect(W * .25, H * .885, W * .5, H * .09);
    g.font = `600 ${Math.round(H * .055)}px Didot, 'Bodoni MT', Georgia, serif`; g.fillStyle = gilt(g, H * .9, H * .96);
  } else {
    g.font = `500 ${Math.round(H * .04)}px 'Segoe UI', system-ui, sans-serif`; g.fillStyle = '#e8e0cf';
  }
  g.fillText(text, W / 2, H * .932, W * .9);
}

function banner(g, W, H, text, sub, p) {
  const a = clamp(Math.min(p * 4, (1 - p) * 4));
  g.fillStyle = `rgba(6,4,12,${.6 * a})`; g.fillRect(0, H * .36, W, H * .28);
  g.globalAlpha = a; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = `700 ${Math.round(H * .09 * (1 + .08 * Math.sin(p * Math.PI)))}px Didot, 'Bodoni MT', Georgia, serif`;
  g.fillStyle = gilt(g, H * .42, H * .52); g.fillText(text, W / 2, H * .47, W * .9);
  if (sub) { g.font = `600 ${Math.round(H * .04)}px 'Segoe UI', system-ui, sans-serif`; g.fillStyle = '#fff'; g.fillText(sub, W / 2, H * .565, W * .9); }
  g.globalAlpha = 1;
}

// scene: { machine, round, tl, start, idleStops, bet }
export function paintSalon(g, W, H, scene, now) {
  const { machine } = scene;
  const L = layout(W, H);
  g.clearRect(0, 0, W, H);
  background(g, W, H, machine, now);
  const round = scene.round;
  if (!round) {
    header(g, W, H, machine, { ladder: -1 });
    frameCells(g, L, machine);
    paintGrid(g, L, machine, windowAt(machine, scene.idleStops));
    footer(g, W, H, scene.message || `BET ${fmt(scene.bet)}  ·  PRACTICE CREDITS  ·  PRESS SPIN`);
    return;
  }
  const t = now - scene.start, tl = scene.tl, seg = segmentAt(tl, t), p = clamp((t - seg.start) / (seg.end - seg.start));
  const state = { ladder: -1, respins: null };
  frameCells(g, L, machine);
  const finalGrid = machine.id === 'aurora' ? round.steps.at(-1).grid : machine.id === 'carousel' ? round.steps[0].expanded : round.grid;
  if (seg.type === 'spin') {
    header(g, W, H, machine, state);
    paintSpin(g, L, machine, seg, t, round);
    footer(g, W, H, seg.tease && t > seg.stopAt[COLS - 2] ? 'ONE MORE…' : 'GOOD LUCK');
    return;
  }
  if (machine.id === 'aurora') {
    const stepIndex = seg.step ?? round.steps.length - 1;
    const step = round.steps[stepIndex];
    state.ladder = seg.type === 'result' ? round.steps.length - 2 : stepIndex;
    header(g, W, H, machine, state);
    if (seg.type === 'wins') {
      const cells = new Set(step.wins.flatMap(w => w.cells));
      paintGrid(g, L, machine, step.grid, { win: cells, dim: true, now });
      footer(g, W, H, `${step.wins.map(w => `${w.count} ${w.symbol} × ${w.ways} WAYS`).join('  ·  ')}${step.multiplier > 1 ? `  ·  ×${step.multiplier}` : ''}`, false);
    } else if (seg.type === 'shatter') {
      const cells = new Set(step.wins.flatMap(w => w.cells));
      paintGrid(g, L, machine, step.grid, { scaleOf: i => (cells.has(i) ? 1 + p * .5 : 1), alphaOf: i => (cells.has(i) ? 1 - p : 1) });
      clipGrid(g, L); shards(g, L, cells, p); g.restore();
      footer(g, W, H, `WIN ${fmt(shownWin(tl, round, t))}`, true);
    } else if (seg.type === 'fall') {
      const next = round.steps[stepIndex + 1].grid;
      paintGrid(g, L, machine, next, { offsetOf: i => -step.falls[Math.floor(i / ROWS)][i % ROWS] * L.ch * (1 - ease(p)) });
      footer(g, W, H, `CASCADE ×${CASCADE_LADDER[Math.min(stepIndex + 1, CASCADE_LADDER.length - 1)]}`, true);
    } else {
      const wins = round.steps.flatMap(s => s.wins);
      paintGrid(g, L, machine, finalGrid, { now });
      if (round.win) footer(g, W, H, `WIN ${fmt(round.win)}`, true);
      else footer(g, W, H, 'NO WIN  ·  PRESS SPIN', false);
      if (wins.length && t - seg.start < 1600 && round.steps.length > 2) banner(g, W, H, `${round.steps.length - 1} CASCADES`, `×${CASCADE_LADDER[Math.min(round.steps.length - 2, 4)]} MULTIPLIER REACHED`, clamp((t - seg.start) / 1600));
    }
    return;
  }
  if (machine.id === 'lantern') {
    const values = round.steps[0].values;
    if (seg.type === 'holdIntro' || seg.type === 'respin' || seg.type === 'collect' || (seg.type === 'result' && round.hold)) {
      const hold = round.hold;
      const idx = seg.type === 'respin' ? seg.index : seg.type === 'holdIntro' ? -1 : hold.length - 1;
      const current = idx < 0 ? values : seg.type === 'respin' && p < .58 ? (idx ? hold[idx - 1].values : values) : hold[idx].values;
      state.respins = idx < 0 ? 3 : seg.type === 'respin' && p < .58 ? (idx ? hold[idx - 1].respins : 3) : hold[idx].respins;
      header(g, W, H, machine, state);
      clipGrid(g, L);
      for (let i = 0; i < COLS * ROWS; i++) {
        const [x, y] = center(L, Math.floor(i / ROWS), i % ROWS);
        const v = current[i];
        if (!v) {
          g.fillStyle = 'rgba(10,2,4,.72)'; g.fillRect(x - L.cw / 2 + 3, y - L.ch / 2 + 3, L.cw - 6, L.ch - 6);
          if (seg.type === 'respin' && p < .58) {
            g.fillStyle = `rgba(255,150,80,${.12 + .1 * Math.sin(t / 40 + i)})`;
            for (let k = 0; k < 3; k++) g.fillRect(x - L.cw * .3, y - L.ch / 2 + ((t / 2 + k * L.ch / 3 + i * 17) % L.ch), L.cw * .6, 3);
          }
          continue;
        }
        const landed = seg.type === 'respin' && hold[idx].landed.includes(i) && p >= .58;
        const pop = landed ? 1 + .45 * (1 - ease((p - .58) / .42)) : 1;
        const collecting = seg.type === 'collect' && seg.order.indexOf(i) >= 0 && t - seg.start >= seg.order.indexOf(i) * seg.per;
        if (landed || collecting) { const glow = g.createRadialGradient(x, y, 0, x, y, L.cw * .6); glow.addColorStop(0, 'rgba(255,220,120,.7)'); glow.addColorStop(1, 'rgba(255,120,40,0)'); g.fillStyle = glow; g.fillRect(x - L.cw / 2, y - L.ch / 2, L.cw, L.ch); }
        drawSymbol(g, L, machine, 'LANTERN', x, y, pop, collecting ? .55 : 1);
        lanternValue(g, L, i, v, round.bet, pop);
      }
      g.restore();
      if (seg.type === 'holdIntro') banner(g, W, H, 'HOLD & SPIN', `${values.filter(Boolean).length} LANTERNS LOCKED · 3 RESPINS`, p);
      if (seg.type === 'collect') {
        const n = Math.min(seg.order.length, Math.floor((t - seg.start) / seg.per) + 1);
        const final = hold.at(-1).values;
        const tally = seg.order.slice(0, n).reduce((a, i) => a + final[i].x, 0) * round.bet;
        footer(g, W, H, `COLLECT ${fmt(tally + (round.steps[0].win || 0))}`, true);
        if (round.grand && t - seg.start > seg.order.length * seg.per) banner(g, W, H, 'GRAND', `${LANTERN_GRAND_X}× THE BET`, clamp((t - seg.start - seg.order.length * seg.per) / 900));
      } else if (seg.type === 'result') footer(g, W, H, `WIN ${fmt(round.win)}`, true);
      else footer(g, W, H, seg.type === 'respin' ? `RESPIN ${seg.index + 1}` : 'LANTERNS LOCK IN PLACE', false);
      return;
    }
    header(g, W, H, machine, state);
    const wins = round.steps[0].wins;
    const showing = seg.type === 'wins' || (seg.type === 'result' && wins.length);
    const only = seg.type === 'result' && wins.length ? Math.floor((t - seg.start) / 1100) % wins.length : null;
    const cells = showing ? new Set((only != null ? [wins[only]] : wins).flatMap(w => w.cells)) : null;
    paintGrid(g, L, machine, round.grid, { win: cells, dim: showing, now });
    clipGrid(g, L); values.forEach((v, i) => v && lanternValue(g, L, i, v, round.bet)); g.restore();
    if (showing) paintLines(g, L, wins, now, only);
    footer(g, W, H, round.win ? `WIN ${fmt(shownWin(tl, round, t))}${only != null ? `  ·  LINE ${wins[only].line + 1}: ${wins[only].count} ${wins[only].symbol}` : ''}` : 'NO WIN  ·  PRESS SPIN', !!round.win && only == null);
    return;
  }
  // Carousel.
  header(g, W, H, machine, state);
  const step = round.steps[0];
  if (seg.type === 'expand') {
    paintGrid(g, L, machine, round.grid);
    clipGrid(g, L);
    for (const reel of step.wildReels) {
      const x = L.side + reel * L.cw, h = L.gh * ease(p);
      const curtain = g.createLinearGradient(0, L.top, 0, L.top + L.gh);
      curtain.addColorStop(0, '#ffe3a1'); curtain.addColorStop(1, '#c0397a');
      g.fillStyle = curtain; g.globalAlpha = .85; g.fillRect(x + 3, L.top + (L.gh - h) / 2, L.cw - 6, h); g.globalAlpha = 1;
      for (let row = 0; row < ROWS; row++) drawSymbol(g, L, machine, WILD, x + L.cw / 2, L.top + (row + .5) * L.ch, ease(p));
    }
    g.restore();
    footer(g, W, H, 'WILD EXPANDS!', true);
    return;
  }
  const wins = step.wins;
  const wheelPhase = seg.type === 'wheelIntro' || seg.type === 'wheel' || seg.type === 'wheelWin';
  const showing = seg.type === 'wins' || (seg.type === 'result' && wins.length);
  const only = seg.type === 'result' && wins.length ? Math.floor((t - seg.start) / 1100) % wins.length : null;
  const ticketCells = new Set(round.grid.flatMap((c, reel) => c.map((s, row) => (s === 'TICKET' ? reel * ROWS + row : -1))).filter(i => i >= 0));
  const cells = showing ? new Set((only != null ? [wins[only]] : wins).flatMap(w => w.cells)) : wheelPhase ? ticketCells : null;
  const grid = finalGrid.map((column, reel) => column.map((s, row) => (round.grid[reel][row] === 'TICKET' ? 'TICKET' : s)));
  paintGrid(g, L, machine, grid, { win: cells, dim: !!cells, now });
  if (showing) paintLines(g, L, wins, now, only);
  if (seg.type === 'wheelIntro') banner(g, W, H, 'PRIZE WHEEL', 'THREE TICKETS · ONE RIDE', p);
  if (seg.type === 'wheel' || seg.type === 'wheelWin') {
    const wheelSeg = tl.segments.find(s => s.type === 'wheel');
    const angle = seg.type === 'wheel' ? wheelSeg.target * (1 - (1 - p) ** 3.2) : wheelSeg.target;
    paintWheel(g, W, H, angle, seg.type === 'wheelWin' ? round.wheel.segment : null, now);
  }
  const shown = shownWin(tl, round, t);
  footer(g, W, H, seg.type === 'wheel' ? 'THE WHEEL IS TURNING…' : round.win ? `WIN ${fmt(shown)}${only != null ? `  ·  LINE ${wins[only].line + 1}: ${wins[only].count} ${wins[only].symbol}` : ''}` : 'NO WIN  ·  PRESS SPIN', !!round.win && only == null && seg.type !== 'wheel');
}

// Wheel angle for the 3D topper wheel (radians), or null outside the wheel feature.
export function wheelAngle(scene, now) {
  if (!scene.round?.wheel) return null;
  const t = now - scene.start;
  const seg = scene.tl.segments.find(s => s.type === 'wheel');
  if (t < seg.start) return 0;
  return seg.target * (1 - (1 - clamp((t - seg.start) / (seg.end - seg.start))) ** 3.2);
}

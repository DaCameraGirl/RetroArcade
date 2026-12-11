// Grand Salon shared painting helpers: easing, gilt text, glows, banners, cached layers and
// the animated symbol blitter. Pure canvas 2D, so the same code paints the seated screen,
// the 3D cabinet screens and the Node smoke tests.
import { salonSymbol } from './salon-symbols.js';

export const TAU = Math.PI * 2;
export const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
export const ease = t => 1 - (1 - clamp(t)) ** 3;
export const easeIn = t => clamp(t) ** 2;
export const easeInOut = t => { t = clamp(t); return t < .5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2; };
export const back = t => { t = clamp(t); const c = 1.7; return 1 + (c + 1) * (t - 1) ** 3 + c * (t - 1) ** 2; };
export const fmt = n => Math.floor(n).toLocaleString('en-US');
export const hash = n => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
export const mix = (a, b, t) => a + (b - a) * t;

export const SERIF = "Didot, 'Bodoni MT', 'Playfair Display', Georgia, serif";
export const SANS = "'Segoe UI', system-ui, sans-serif";

export function gilt(g, y0, y1, tones = ['#fff3d6', '#d7b77a', '#a68246', '#f0d9a6']) {
  const grad = g.createLinearGradient(0, y0, 0, y1);
  grad.addColorStop(0, tones[0]); grad.addColorStop(.5, tones[1]); grad.addColorStop(.55, tones[2]); grad.addColorStop(1, tones[3]);
  return grad;
}

// Text with optional glow and outline. size in px.
export function text(g, str, x, y, { size = 24, weight = 600, font = SANS, fill = '#fff', stroke = null, strokeWidth = 4, glow = null, blur = 12, align = 'center', baseline = 'middle', maxW } = {}) {
  g.font = `${weight} ${Math.round(size)}px ${font}`;
  g.textAlign = align; g.textBaseline = baseline;
  if (stroke) { g.lineJoin = 'round'; g.lineWidth = strokeWidth; g.strokeStyle = stroke; g.strokeText(str, x, y, maxW); }
  if (glow) { g.shadowColor = glow; g.shadowBlur = blur; }
  g.fillStyle = fill; g.fillText(str, x, y, maxW);
  g.shadowBlur = 0;
}

export function glow(g, x, y, r, color, alpha = 1) {
  if (r <= 0 || alpha <= 0) return;
  const grad = g.createRadialGradient(x, y, 0, x, y, r);
  grad.addColorStop(0, color); grad.addColorStop(1, 'rgba(0,0,0,0)');
  g.globalAlpha = clamp(alpha); g.fillStyle = grad; g.fillRect(x - r, y - r, r * 2, r * 2); g.globalAlpha = 1;
}

export function vignette(g, W, H, strength = .55) {
  const v = g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * .35, W / 2, H / 2, Math.max(W, H) * .75);
  v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, `rgba(0,0,0,${strength})`);
  g.fillStyle = v; g.fillRect(0, 0, W, H);
}

// Static artwork is drawn once per size into an offscreen bitmap and blitted afterwards.
const layers = new Map();
export function makeCanvas(w, h) {
  if (typeof OffscreenCanvas === 'function') return new OffscreenCanvas(w, h);
  return Object.assign(document.createElement('canvas'), { width: w, height: h });
}
export function layer(key, W, H, draw) {
  const id = `${key}:${W}x${H}`;
  let c = layers.get(id);
  if (!c) {
    c = makeCanvas(Math.max(1, Math.round(W)), Math.max(1, Math.round(H)));
    const g = c.getContext('2d');
    draw(g, W, H);
    if (layers.size > 64) layers.delete(layers.keys().next().value);
    layers.set(id, c);
  }
  return c;
}

// A centred title card that fades in and out over the progress p (0..1).
export function banner(g, W, H, title, sub, p, { y = .5, tones, accent = '#ffe7a6', band = 'rgba(6,4,12,.62)' } = {}) {
  const a = clamp(Math.min(p * 5, (1 - p) * 5));
  if (a <= 0) return;
  g.save(); g.globalAlpha = a;
  const bh = H * .24, by = H * y - bh / 2;
  const grad = g.createLinearGradient(0, by, 0, by + bh);
  grad.addColorStop(0, 'rgba(0,0,0,0)'); grad.addColorStop(.25, band); grad.addColorStop(.75, band); grad.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grad; g.fillRect(0, by, W, bh);
  const pop = 1 + .06 * Math.sin(clamp(p * 2) * Math.PI);
  text(g, title, W / 2, H * y - (sub ? H * .025 : 0), { size: Math.min(W * .1, H * .1) * pop, weight: 700, font: SERIF, fill: gilt(g, H * y - H * .07, H * y + H * .02, tones), glow: accent, blur: 24, maxW: W * .92 });
  if (sub) text(g, sub, W / 2, H * y + H * .06, { size: Math.min(W * .04, H * .042), weight: 600, fill: '#fff8e8', maxW: W * .9 });
  g.restore();
}

// Rising, settling win counter on a plate.
export function winPlate(g, x, y, w, h, label, value, { tones, ink = 'rgba(8,8,16,.72)', edge = '#d7b77a', big = false } = {}) {
  g.save();
  g.fillStyle = ink; g.beginPath(); g.roundRect(x - w / 2, y - h / 2, w, h, h * .3); g.fill();
  g.lineWidth = Math.max(1.5, h * .04); g.strokeStyle = edge; g.stroke();
  if (label) text(g, label, x, y - h * .2, { size: h * .2, weight: 700, fill: edge });
  text(g, value, x, y + (label ? h * .14 : 0), { size: h * (label ? .42 : .55) * (big ? 1.1 : 1), weight: 700, font: SERIF, fill: gilt(g, y - h * .1, y + h * .35, tones), maxW: w * .92 });
  g.restore();
}

// Per-symbol idle motion, so symbols feel alive without redrawing their art.
export function symbolMotion(name, t, seed) {
  const s = t / 1000, k = seed * 1.37;
  switch (name) {
    case 'LANTERN': return { dy: Math.sin(s * 1.6 + k) * .03, rot: Math.sin(s * 1.3 + k) * .06, glow: .55 + .25 * Math.sin(s * 7 + k) };
    case 'DRAGON': return { rot: Math.sin(s * 1.1 + k) * .05, scale: 1 + .03 * Math.sin(s * 2.2 + k), glow: .3 };
    case 'PEARL': return { scale: 1 + .04 * Math.sin(s * 2.5 + k), glow: .5 + .3 * Math.sin(s * 3 + k) };
    case 'COMET': return { rot: s * .8 + k, glow: .6 + .3 * Math.sin(s * 4 + k) };
    case 'NORTHSTAR': return { rot: Math.sin(s * .9 + k) * .08, glow: .25 + .2 * Math.sin(s * 3 + k) };
    case 'HORSE': return { dy: Math.sin(s * 2.4 + k) * .05 };
    case 'TICKET': return { rot: Math.sin(s * 1.8 + k) * .05, glow: .35 };
    case 'WILD': return { scale: 1 + .035 * Math.sin(s * 3 + k), glow: .45 + .2 * Math.sin(s * 5 + k) };
    case 'BALLOON': return { dy: Math.sin(s * 1.7 + k) * .04, rot: Math.sin(s * 1.2 + k) * .05 };
    case 'KOI': return { rot: Math.sin(s * 1.9 + k) * .07 };
    default: return { scale: 1 + .015 * Math.sin(s * 2 + k) };
  }
}

const GLOWS = { LANTERN: 'rgba(255,170,70,.9)', DRAGON: 'rgba(255,214,110,.8)', PEARL: 'rgba(210,240,255,.9)', COMET: 'rgba(140,230,255,.9)',
  NORTHSTAR: 'rgba(255,240,180,.9)', TICKET: 'rgba(255,220,120,.8)', WILD: 'rgba(255,255,255,.85)' };

// Draw a symbol bitmap centred at (cx, cy) with idle motion. opts: { size, t, seed, alpha, scale, stretch, still, lit }
export function drawSymbol(g, machineId, name, cx, cy, opts = {}) {
  const { size = 100, t = 0, seed = 0, alpha = 1, scale = 1, stretch = 1, still = false, lit = false } = opts;
  if (!name || alpha <= 0) return;
  const m = still ? {} : symbolMotion(name, t, seed);
  const s = size * scale * (m.scale || 1) * (lit ? 1.06 + .04 * Math.sin(t / 110) : 1);
  const y = cy + (m.dy || 0) * size;
  const glowAmt = (m.glow || 0) + (lit ? .6 : 0);
  if (glowAmt > 0 && GLOWS[name]) glow(g, cx, y, s * .62, GLOWS[name], glowAmt * alpha * .6);
  else if (lit) glow(g, cx, y, s * .62, 'rgba(255,236,170,.9)', .55 * alpha);
  const img = salonSymbol(name, machineId, s > 90 ? 192 : 128);
  g.save(); g.globalAlpha = alpha; g.translate(cx, y);
  if (m.rot) g.rotate(m.rot);
  g.drawImage(img, -s / 2, -s * stretch / 2, s, s * stretch);
  g.restore();
}

// Light particles: deterministic per index, so every frame is a pure function of time.
export function sparkles(g, x, y, w, h, n, t, color = '255,240,200', speed = 1) {
  for (let i = 0; i < n; i++) {
    const px = x + hash(i) * w, py = y + ((hash(i + 50) * h - t * .02 * speed * (.5 + hash(i + 9))) % h + h) % h;
    const tw = .4 + .6 * Math.abs(Math.sin(t / 300 * (1 + hash(i + 3)) + i));
    g.fillStyle = `rgba(${color},${tw})`;
    g.beginPath(); g.arc(px, py, 1 + hash(i + 7) * 2.2, 0, TAU); g.fill();
  }
}

// Original canvas artwork for the arcade: blacklight carpet, cabinet marquees,
// side art, control panels, bezels and animated attract screens.
import { canvasTexture } from '../core/assets.js';
import * as THREE from 'three';

const PX = "'Pixel', monospace";
const rnd = (s => () => ((s = (s * 16807) % 2147483647) / 2147483647))(4242);

// Screen lettering: the colour with a soft dark drop shadow and a light
// ivory face. (Formerly a coloured glow halo; the Grand look has no neon.)
export function neonText(g, text, x, y, size, color, blur = 18, font = PX) {
  g.font = `${size}px ${font}`; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.shadowColor = 'rgba(0,0,0,.6)'; g.shadowBlur = Math.min(4, blur * .25); g.shadowOffsetY = Math.max(1, size * .06);
  g.fillStyle = color; g.fillText(text, x, y);
  g.shadowBlur = 0; g.shadowOffsetY = 0; g.fillStyle = '#f6f0e2'; g.globalAlpha = 0.35; g.fillText(text, x, y); g.globalAlpha = 1;
}

// Blacklight carpet: confetti of neon shapes on deep navy. Doubles as the
// emissive map so it glows like UV reactive carpet.
export function carpetTextures() {
  const draw = (g, w, h, glowOnly) => {
    g.fillStyle = glowOnly ? '#000' : '#0b0a24'; g.fillRect(0, 0, w, h);
    const cols = ['#b86a82', '#8fb3d9', '#e3c886', '#8d88c9', '#6fae8c'];
    const r = (s => () => ((s = (s * 16807) % 2147483647) / 2147483647))(99);
    for (let i = 0; i < 170; i++) {
      const x = r() * w, y = r() * h, c = cols[Math.floor(r() * cols.length)], s = 14 + r() * 30, rot = r() * Math.PI * 2, kind = Math.floor(r() * 6);
      g.save(); g.translate(x, y); g.rotate(rot); g.strokeStyle = c; g.fillStyle = c; g.lineWidth = 5; g.lineCap = 'round'; g.lineJoin = 'round';
      g.globalAlpha = glowOnly ? 0.9 : 0.85;
      g.beginPath();
      if (kind === 0) { g.moveTo(-s, 0); for (let k = 0; k < 4; k++) g.lineTo(-s + (k + 1) * s / 2, (k % 2 ? -1 : 1) * s / 3); g.stroke(); }
      else if (kind === 1) { g.arc(0, 0, s / 2.2, 0, Math.PI * 2); g.stroke(); }
      else if (kind === 2) { g.moveTo(0, -s / 2); g.lineTo(s / 2, s / 2); g.lineTo(-s / 2, s / 2); g.closePath(); g.stroke(); }
      else if (kind === 3) { g.moveTo(-s / 2, 0); g.bezierCurveTo(-s / 4, -s / 2, s / 4, s / 2, s / 2, 0); g.stroke(); }
      else if (kind === 4) { for (let k = 0; k < 5; k++) { const a = k * Math.PI * 0.8; g.lineTo(Math.cos(a) * s / 2.4, Math.sin(a) * s / 2.4); } g.closePath(); g.fill(); }
      else { g.fillRect(-s / 6, -s / 6, s / 3, s / 3); }
      g.restore();
    }
    // Tiny speckles
    for (let i = 0; i < 1600; i++) { g.fillStyle = glowOnly ? 'rgba(120,120,255,.25)' : 'rgba(150,140,255,.18)'; g.fillRect(r() * w, r() * h, 2, 2); }
  };
  const map = canvasTexture(1024, 1024, (g, w, h) => draw(g, w, h, false));
  const glow = canvasTexture(1024, 1024, (g, w, h) => draw(g, w, h, true));
  for (const t of [map, glow]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(5, 4); }
  return { map, glow };
}

// ---------- Per game motif painters ----------
// draw(g, cx, cy, s, t) paints the game's hero art centered at cx,cy at scale s.
export const MOTIFS = {
  'spore-runner'(g, x, y, s, t = 0) {
    for (let i = -2; i <= 2; i++) { // mushrooms
      const mx = x + i * s * 0.55, my = y + s * 0.35 + Math.abs(i) * s * 0.04;
      g.fillStyle = '#f2e3c6'; g.fillRect(mx - s * 0.05, my - s * 0.1, s * 0.1, s * 0.22);
      g.fillStyle = i % 2 ? '#c48b9f' : '#6fae8c'; g.shadowColor = g.fillStyle; g.shadowBlur = s * 0.2;
      g.beginPath(); g.ellipse(mx, my - s * 0.1, s * 0.2, s * 0.13, 0, Math.PI, 0); g.fill(); g.shadowBlur = 0;
    }
    const fx = x + Math.sin(t * 2) * s * 0.3, fy = y - s * 0.15 + Math.cos(t * 3) * s * 0.05;
    g.fillStyle = 'rgba(255,255,170,.25)'; g.beginPath(); g.arc(fx, fy, s * 0.32, 0, 7); g.fill();
    g.fillStyle = '#c9f7ff'; g.globalAlpha = 0.7; g.beginPath(); g.ellipse(fx - s * 0.13, fy - s * 0.08, s * 0.14, s * 0.07, -0.5 + Math.sin(t * 20) * 0.3, 0, 7); g.ellipse(fx + s * 0.13, fy - s * 0.08, s * 0.14, s * 0.07, 0.5 - Math.sin(t * 20) * 0.3, 0, 7); g.fill(); g.globalAlpha = 1;
    g.fillStyle = '#ffef5a'; g.shadowColor = '#ffef5a'; g.shadowBlur = s * 0.4; g.beginPath(); g.arc(fx, fy, s * 0.12, 0, 7); g.fill(); g.shadowBlur = 0;
    g.fillStyle = '#222'; g.beginPath(); g.arc(fx - s * 0.04, fy - s * 0.02, s * 0.02, 0, 7); g.arc(fx + s * 0.04, fy - s * 0.02, s * 0.02, 0, 7); g.fill();
  },
  'brick-blitz'(g, x, y, s, t = 0) {
    const cols = ['#b86a82', '#d4a25e', '#e3c886', '#8fb3d9', '#8d88c9'];
    for (let r = 0; r < 4; r++) for (let c = -3; c <= 3; c++) {
      if ((r + c + Math.floor(t)) % 7 === 0) continue;
      g.fillStyle = cols[r]; g.shadowColor = cols[r]; g.shadowBlur = s * 0.08;
      g.fillRect(x + c * s * 0.26 - s * 0.12, y - s * 0.55 + r * s * 0.13, s * 0.24, s * 0.1);
    }
    g.shadowBlur = 0;
    const bx = x + Math.sin(t * 1.7) * s * 0.6, by = y + Math.abs(Math.cos(t * 2.3)) * s * 0.4 - s * 0.05;
    g.fillStyle = '#fff'; g.shadowColor = '#8fb3d9'; g.shadowBlur = s * 0.2; g.beginPath(); g.arc(bx, by, s * 0.05, 0, 7); g.fill();
    g.fillStyle = '#8fb3d9'; g.fillRect(x + Math.sin(t * 1.7) * s * 0.5 - s * 0.22, y + s * 0.45, s * 0.44, s * 0.06); g.shadowBlur = 0;
  },
  'rock-drift'(g, x, y, s, t = 0) {
    const rock = (rx, ry, rr, seed) => {
      g.strokeStyle = '#d8b36a'; g.fillStyle = '#3a2614'; g.lineWidth = Math.max(2, s * 0.02); g.beginPath();
      for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2 + t * 0.2 * seed; const k = 0.75 + 0.25 * Math.sin(seed * 7 + i * 2.3); g.lineTo(rx + Math.cos(a) * rr * k, ry + Math.sin(a) * rr * k); }
      g.closePath(); g.fill(); g.stroke();
    };
    rock(x - s * 0.45, y - s * 0.2, s * 0.22, 1); rock(x + s * 0.5, y + s * 0.15, s * 0.3, 2); rock(x + s * 0.05, y - s * 0.45, s * 0.12, 3);
    g.save(); g.translate(x - s * 0.05, y + s * 0.2); g.rotate(-0.6 + Math.sin(t) * 0.2);
    g.strokeStyle = '#fff'; g.lineWidth = Math.max(2, s * 0.02); g.shadowColor = '#8d88c9'; g.shadowBlur = s * 0.15;
    g.beginPath(); g.moveTo(0, -s * 0.13); g.lineTo(s * 0.08, s * 0.09); g.lineTo(0, s * 0.05); g.lineTo(-s * 0.08, s * 0.09); g.closePath(); g.stroke();
    g.fillStyle = '#ff9a3f'; g.beginPath(); g.moveTo(-s * 0.03, s * 0.08); g.lineTo(0, s * (0.15 + 0.05 * Math.sin(t * 30))); g.lineTo(s * 0.03, s * 0.08); g.fill();
    g.restore(); g.shadowBlur = 0;
  },
  'orbit-siege'(g, x, y, s, t = 0) {
    const step = Math.floor(t * 2) % 2;
    for (let r = 0; r < 3; r++) for (let c = -2; c <= 2; c++) {
      const dx = x + c * s * 0.3 + Math.sin(t * 0.8) * s * 0.1, dy = y - s * 0.45 + r * s * 0.2;
      g.fillStyle = ['#74b3a5', '#c4776a', '#c48bff'][r]; g.shadowColor = g.fillStyle; g.shadowBlur = s * 0.1;
      g.beginPath(); g.moveTo(dx, dy - s * 0.07); g.lineTo(dx + s * 0.08, dy); g.lineTo(dx, dy + s * 0.07); g.lineTo(dx - s * 0.08, dy); g.fill();
      g.fillRect(dx - s * 0.11, dy + (step ? -s * 0.02 : 0), s * 0.03, s * 0.04); g.fillRect(dx + s * 0.08, dy + (step ? 0 : -s * 0.02), s * 0.03, s * 0.04);
    }
    g.shadowBlur = 0; g.fillStyle = '#6a6a7a'; g.beginPath(); g.ellipse(x, y + s * 0.75, s * 0.9, s * 0.2, 0, Math.PI, 0); g.fill();
    g.fillStyle = '#8fb3d9'; g.fillRect(x - s * 0.1 + Math.sin(t) * s * 0.3, y + s * 0.4, s * 0.2, s * 0.08); g.fillRect(x - s * 0.02 + Math.sin(t) * s * 0.3, y + s * 0.34, s * 0.04, s * 0.06);
  },
  'swarm-strike'(g, x, y, s, t = 0) {
    for (let i = 0; i < 7; i++) {
      const a = t * 0.9 + i * 0.9, bx = x + Math.cos(a) * s * (0.25 + i * 0.07), by = y - s * 0.2 + Math.sin(a * 1.3) * s * 0.3;
      g.fillStyle = i % 2 ? '#e3c886' : '#c06a78'; g.shadowColor = g.fillStyle; g.shadowBlur = s * 0.1;
      g.beginPath(); g.ellipse(bx, by, s * 0.06, s * 0.08, 0, 0, 7); g.fill();
      g.globalAlpha = 0.6; g.beginPath(); g.ellipse(bx - s * 0.07, by - s * 0.02, s * 0.06, s * 0.03, 0.6 + Math.sin(t * 25) * 0.4, 0, 7); g.ellipse(bx + s * 0.07, by - s * 0.02, s * 0.06, s * 0.03, -0.6 - Math.sin(t * 25) * 0.4, 0, 7); g.fill(); g.globalAlpha = 1;
    }
    g.shadowBlur = 0; g.fillStyle = '#fff';
    g.beginPath(); g.moveTo(x, y + s * 0.3); g.lineTo(x + s * 0.1, y + s * 0.5); g.lineTo(x - s * 0.1, y + s * 0.5); g.fill();
    g.fillStyle = '#c06a78'; g.fillRect(x - s * 0.015, y + s * 0.18 - (t * s) % (s * 0.4), s * 0.03, s * 0.07);
  },
  'sky-shield'(g, x, y, s, t = 0) {
    g.fillStyle = '#0b1830'; for (let i = -4; i <= 4; i++) { const h = s * (0.15 + ((i * 37) % 5) * 0.06); g.fillRect(x + i * s * 0.18 - s * 0.08, y + s * 0.6 - h, s * 0.16, h); }
    g.fillStyle = '#ffcf3f'; for (let i = -4; i <= 4; i++) for (let k = 0; k < 3; k++) if ((i + k) % 2) g.fillRect(x + i * s * 0.18 - s * 0.04, y + s * 0.5 - k * s * 0.06, s * 0.02, s * 0.03);
    for (let m = 0; m < 3; m++) {
      const p = ((t * 0.35 + m * 0.33) % 1), sx = x + (m - 1) * s * 0.5, ex = x + (m - 1) * s * 0.2;
      g.strokeStyle = '#ff5a5a'; g.lineWidth = Math.max(1.5, s * 0.012); g.beginPath(); g.moveTo(sx, y - s * 0.7); g.lineTo(sx + (ex - sx) * p, y - s * 0.7 + p * s * 1.1); g.stroke();
      if (p > 0.6) { g.fillStyle = `rgba(255,220,120,${(1 - p) * 2})`; g.beginPath(); g.arc(ex, y + s * 0.15, s * 0.2 * (p - 0.5) * 2, 0, 7); g.fill(); }
    }
  },
  'critter-crossing'(g, x, y, s, t = 0) {
    g.fillStyle = '#1a1a26'; g.fillRect(x - s, y - s * 0.2, s * 2, s * 0.55);
    g.fillStyle = '#e3c886'; for (let i = -5; i <= 5; i++) g.fillRect(x + i * s * 0.2 - s * 0.05, y + s * 0.07, s * 0.1, s * 0.015);
    const cx = x + ((t * 0.5) % 2 - 1) * s * 1.2;
    g.fillStyle = '#3f9aff'; g.fillRect(cx - s * 0.2, y - s * 0.12, s * 0.4, s * 0.14); g.fillStyle = '#fffbd0'; g.shadowColor = '#fff'; g.shadowBlur = s * 0.15; g.fillRect(cx + s * 0.18, y - s * 0.09, s * 0.04, s * 0.04); g.shadowBlur = 0;
    // Raccoon face
    const rx = x, ry = y - s * 0.5 - Math.abs(Math.sin(t * 3)) * s * 0.1;
    g.fillStyle = '#8b8b96'; g.beginPath(); g.ellipse(rx, ry, s * 0.2, s * 0.16, 0, 0, 7); g.fill();
    g.beginPath(); g.moveTo(rx - s * 0.18, ry - s * 0.05); g.lineTo(rx - s * 0.16, ry - s * 0.22); g.lineTo(rx - s * 0.06, ry - s * 0.12); g.fill();
    g.beginPath(); g.moveTo(rx + s * 0.18, ry - s * 0.05); g.lineTo(rx + s * 0.16, ry - s * 0.22); g.lineTo(rx + s * 0.06, ry - s * 0.12); g.fill();
    g.fillStyle = '#2a2a33'; g.beginPath(); g.ellipse(rx, ry - s * 0.01, s * 0.17, s * 0.06, 0, 0, 7); g.fill();
    g.fillStyle = '#fff'; g.beginPath(); g.arc(rx - s * 0.07, ry - s * 0.01, s * 0.03, 0, 7); g.arc(rx + s * 0.07, ry - s * 0.01, s * 0.03, 0, 7); g.fill();
    g.fillStyle = '#111'; g.beginPath(); g.arc(rx, ry + s * 0.07, s * 0.025, 0, 7); g.fill();
  },
  'garden-wyrm'(g, x, y, s, t = 0) {
    for (let i = 0; i < 9; i++) {
      const sx = x - s * 0.7 + i * s * 0.16, sy = y - s * 0.3 + Math.sin(t * 3 + i * 0.7) * s * 0.08;
      g.fillStyle = i === 0 ? '#c13fff' : (i % 2 ? '#9aff3f' : '#6ad12a'); g.shadowColor = g.fillStyle; g.shadowBlur = s * 0.08;
      g.beginPath(); g.arc(sx, sy, s * 0.085, 0, 7); g.fill();
    }
    g.shadowBlur = 0;
    g.fillStyle = '#fff'; g.beginPath(); g.arc(x - s * 0.72, y - s * 0.33, s * 0.025, 0, 7); g.fill();
    for (let i = 0; i < 6; i++) { const mx = x - s * 0.6 + i * s * 0.25, my = y + s * 0.1 + (i % 2) * s * 0.1; g.fillStyle = '#ffb3e6'; g.beginPath(); g.arc(mx, my, s * 0.06, Math.PI, 0); g.fill(); g.fillStyle = '#eee'; g.fillRect(mx - s * 0.02, my, s * 0.04, s * 0.05); }
    g.fillStyle = '#ff3f3f'; g.beginPath(); g.moveTo(x, y + s * 0.3); g.lineTo(x + s * 0.09, y + s * 0.5); g.lineTo(x - s * 0.09, y + s * 0.5); g.fill();
    g.fillStyle = '#f2d2b0'; g.beginPath(); g.arc(x, y + s * 0.54, s * 0.06, 0, 7); g.fill();
    g.fillStyle = '#fff'; g.beginPath(); g.moveTo(x - s * 0.06, y + s * 0.56); g.lineTo(x + s * 0.06, y + s * 0.56); g.lineTo(x, y + s * 0.68); g.fill();
  },
  'pyramid-pogo'(g, x, y, s, t = 0) {
    const cs = s * 0.18;
    for (let r = 0; r < 4; r++) for (let c = 0; c <= r; c++) {
      const cx = x + (c - r / 2) * cs * 1.7, cy = y - s * 0.45 + r * cs * 1.3;
      const lit = (r * 3 + c + Math.floor(t * 1.5)) % 3 === 0;
      g.fillStyle = lit ? '#ff6af0' : '#3fe1ff'; g.beginPath(); g.moveTo(cx, cy - cs * 0.5); g.lineTo(cx + cs * 0.85, cy); g.lineTo(cx, cy + cs * 0.5); g.lineTo(cx - cs * 0.85, cy); g.fill();
      g.fillStyle = '#3a2a8a'; g.beginPath(); g.moveTo(cx - cs * 0.85, cy); g.lineTo(cx, cy + cs * 0.5); g.lineTo(cx, cy + cs * 1.3); g.lineTo(cx - cs * 0.85, cy + cs * 0.8); g.fill();
      g.fillStyle = '#2a1a5a'; g.beginPath(); g.moveTo(cx + cs * 0.85, cy); g.lineTo(cx, cy + cs * 0.5); g.lineTo(cx, cy + cs * 1.3); g.lineTo(cx + cs * 0.85, cy + cs * 0.8); g.fill();
    }
    const by = y - s * 0.62 - Math.abs(Math.sin(t * 4)) * s * 0.18;
    g.fillStyle = '#e3c886'; g.shadowColor = '#e3c886'; g.shadowBlur = s * 0.1; g.beginPath(); g.arc(x, by, s * 0.08, 0, 7); g.fill(); g.shadowBlur = 0;
    g.strokeStyle = '#ccc'; g.lineWidth = Math.max(1.5, s * 0.015); g.beginPath(); for (let k = 0; k < 5; k++) g.lineTo(x + (k % 2 ? 1 : -1) * s * 0.03, by + s * 0.08 + k * s * 0.025); g.stroke();
    g.fillStyle = '#111'; g.beginPath(); g.arc(x - s * 0.03, by - s * 0.01, s * 0.015, 0, 7); g.arc(x + s * 0.03, by - s * 0.01, s * 0.015, 0, 7); g.fill();
  },
  'burrow-blaster'(g, x, y, s, t = 0) {
    const layers = ['#d98a3f', '#b8642a', '#8a4420', '#5e2a16'];
    layers.forEach((c, i) => { g.fillStyle = c; g.fillRect(x - s, y - s * 0.4 + i * s * 0.25, s * 2, s * 0.26); });
    g.fillStyle = '#120a06'; g.fillRect(x - s * 0.8, y - s * 0.05, s * 1.3, s * 0.14); g.fillRect(x - s * 0.1, y - s * 0.4, s * 0.14, s * 0.4);
    const inflate = 1 + Math.abs(Math.sin(t * 2)) * 0.6;
    g.fillStyle = '#c4776a'; g.beginPath(); g.arc(x + s * 0.4, y + s * 0.02, s * 0.08 * inflate, 0, 7); g.fill();
    g.fillStyle = '#fff'; g.fillRect(x + s * 0.33, y - s * 0.02, s * 0.14 * inflate, s * 0.04);
    g.fillStyle = '#7a5a4a'; g.beginPath(); g.arc(x - s * 0.1, y + s * 0.02, s * 0.08, 0, 7); g.fill();
    g.fillStyle = '#ffd3c0'; g.beginPath(); g.arc(x - s * 0.04, y + s * 0.03, s * 0.03, 0, 7); g.fill();
    g.fillStyle = '#e3c886'; g.fillRect(x - s * 0.17, y - s * 0.07, s * 0.14, s * 0.04);
    g.strokeStyle = '#fff'; g.lineWidth = Math.max(1, s * 0.01); g.beginPath(); g.moveTo(x - s * 0.02, y + s * 0.03); g.lineTo(x + s * 0.33, y + s * 0.02); g.stroke();
  },
  'girder-gauntlet'(g, x, y, s, t = 0) {
    for (let i = 0; i < 4; i++) {
      const gy = y + s * 0.55 - i * s * 0.33, tilt = (i % 2 ? 1 : -1) * s * 0.05;
      g.strokeStyle = '#ff4a3f'; g.lineWidth = Math.max(2, s * 0.04); g.beginPath(); g.moveTo(x - s * 0.8, gy + tilt); g.lineTo(x + s * 0.8, gy - tilt); g.stroke();
      g.strokeStyle = '#a82a20'; g.lineWidth = Math.max(1, s * 0.012);
      for (let k = -8; k < 8; k++) { g.beginPath(); g.moveTo(x + k * s * 0.1, gy + tilt * (-k / 8) - s * 0.02); g.lineTo(x + (k + 1) * s * 0.1, gy + tilt * (-(k + 1) / 8) + s * 0.02); g.stroke(); }
      const lx = x + (i % 2 ? -1 : 1) * s * 0.5; g.strokeStyle = '#8fb3d9'; g.lineWidth = Math.max(1, s * 0.012);
      if (i < 3) { g.beginPath(); g.moveTo(lx - s * 0.03, gy); g.lineTo(lx - s * 0.03, gy - s * 0.33); g.moveTo(lx + s * 0.03, gy); g.lineTo(lx + s * 0.03, gy - s * 0.33); for (let k = 1; k < 4; k++) { g.moveTo(lx - s * 0.03, gy - k * s * 0.08); g.lineTo(lx + s * 0.03, gy - k * s * 0.08); } g.stroke(); }
    }
    const dx = x + Math.sin(t * 1.5) * s * 0.6; g.fillStyle = '#3a3a3a'; g.strokeStyle = '#e3c886'; g.lineWidth = Math.max(1, s * 0.01);
    g.beginPath(); g.arc(dx, y + s * 0.15, s * 0.06, 0, 7); g.fill(); g.stroke();
    g.fillStyle = '#c9d6e8'; g.fillRect(x - s * 0.65, y + s * 0.38, s * 0.1, s * 0.12); g.fillStyle = '#8fb3d9'; g.fillRect(x - s * 0.63, y + s * 0.4, s * 0.06, s * 0.03);
  },
  'feather-fury'(g, x, y, s, t = 0) {
    // Slingshot & flying bird + wooden tower
    g.fillStyle = '#45b44e'; g.fillRect(x - s, y + s * 0.35, s * 2, s * 0.25);
    g.strokeStyle = '#7c4824'; g.lineWidth = Math.max(3, s * 0.04);
    g.beginPath(); g.moveTo(x - s * 0.45, y + s * 0.35); g.lineTo(x - s * 0.45, y + s * 0.05); g.lineTo(x - s * 0.55, y - s * 0.12); g.moveTo(x - s * 0.45, y + s * 0.05); g.lineTo(x - s * 0.35, y - s * 0.12); g.stroke();
    // Tower blocks
    g.fillStyle = '#b8763e'; g.fillRect(x + s * 0.18, y + s * 0.05, s * 0.1, s * 0.3); g.fillRect(x + s * 0.42, y + s * 0.05, s * 0.1, s * 0.3); g.fillRect(x + s * 0.14, y - s * 0.03, s * 0.42, s * 0.09);
    g.fillStyle = '#5be255'; g.beginPath(); g.arc(x + s * 0.35, y + s * 0.24, s * 0.09, 0, 7); g.fill();
    // Flying bird
    const bx = x - s * 0.1 + Math.sin(t * 2.5) * s * 0.12, by = y - s * 0.22 - Math.cos(t * 2.5) * s * 0.08;
    g.fillStyle = '#ff3b52'; g.beginPath(); g.arc(bx, by, s * 0.1, 0, 7); g.fill();
    g.fillStyle = '#ffb838'; g.beginPath(); g.moveTo(bx + s * 0.08, by - s * 0.03); g.lineTo(bx + s * 0.18, by); g.lineTo(bx + s * 0.08, by + s * 0.03); g.fill();
  },
  'sky-joust'(g, x, y, s, t = 0) {
    // Lava horizon
    g.fillStyle = '#dd4820'; g.fillRect(x - s, y + s * 0.42, s * 2, s * 0.25);
    // Floating platform
    g.fillStyle = '#5a4878'; g.fillRect(x - s * 0.45, y + s * 0.2, s * 0.9, s * 0.08);
    g.fillStyle = '#ffe478'; g.fillRect(x - s * 0.45, y + s * 0.19, s * 0.9, s * 0.02);
    // Flapping bird-knight
    const by = y - s * 0.12 + Math.sin(t * 4) * s * 0.08;
    g.fillStyle = '#62c8ff'; g.beginPath(); g.ellipse(x, by, s * 0.18, s * 0.13, 0, 0, 7); g.fill();
    const flap = Math.sin(t * 10) * s * 0.12;
    g.fillStyle = '#3fa8ff'; g.beginPath(); g.moveTo(x - s * 0.05, by); g.lineTo(x - s * 0.35, by - s * 0.12 + flap); g.lineTo(x - s * 0.15, by + s * 0.08); g.fill();
    g.fillStyle = '#62c8ff'; g.beginPath(); g.arc(x + s * 0.14, by - s * 0.14, s * 0.08, 0, 7); g.fill();
    g.fillStyle = '#ff4a6a'; g.beginPath(); g.moveTo(x + s * 0.1, by - s * 0.21); g.lineTo(x + s * 0.15, by - s * 0.32); g.lineTo(x + s * 0.2, by - s * 0.21); g.fill();
    g.fillStyle = '#ffb84a'; g.beginPath(); g.moveTo(x + s * 0.21, by - s * 0.15); g.lineTo(x + s * 0.32, by - s * 0.12); g.lineTo(x + s * 0.21, by - s * 0.09); g.fill();
    g.strokeStyle = '#e4e8ff'; g.lineWidth = Math.max(2, s * 0.02); g.beginPath(); g.moveTo(x - s * 0.05, by); g.lineTo(x + s * 0.48, by - s * 0.03); g.stroke();
  },
  'garden-of-doom'(g, x, y, s, t = 0) {
    // Soil + lane lines
    g.fillStyle = '#3ea84a'; g.fillRect(x - s, y - s * 0.25, s * 2, s * 0.8);
    g.strokeStyle = '#78ff9a'; g.lineWidth = Math.max(1.5, s * 0.015);
    for (let i = -1; i <= 1; i++) { g.beginPath(); g.moveTo(x - s, y + i * s * 0.22); g.lineTo(x + s, y + i * s * 0.22); g.stroke(); }
    // Seed turret
    g.fillStyle = '#b5684a'; g.fillRect(x - s * 0.42, y + s * 0.02, s * 0.16, s * 0.16);
    g.fillStyle = '#3bbb48'; g.fillRect(x - s * 0.36, y - s * 0.12, s * 0.04, s * 0.14);
    g.fillStyle = '#ff6a8a'; g.beginPath(); g.arc(x - s * 0.34, y - s * 0.16, s * 0.1, 0, 7); g.fill();
    // Flying seed
    const sx = x - s * 0.15 + ((t * 0.6) % 0.4) * s;
    g.fillStyle = '#ffe478'; g.beginPath(); g.arc(sx, y - s * 0.14, s * 0.04, 0, 7); g.fill();
    // Doom bug
    const bx = x + s * 0.35 - Math.sin(t * 2) * s * 0.08;
    g.fillStyle = '#c858ff'; g.beginPath(); g.ellipse(bx, y + s * 0.05, s * 0.15, s * 0.11, 0, 0, 7); g.fill();
    g.fillStyle = '#ffe478'; g.beginPath(); g.arc(bx - s * 0.08, y + s * 0.01, s * 0.025, 0, 7); g.fill();
  },
  'whack-a-bot'(g, x, y, s, t = 0) {
    // 3x3 hole grid + popping robot + mallet
    g.fillStyle = '#2b1b4a'; g.fillRect(x - s * 0.65, y - s * 0.1, s * 1.3, s * 0.55);
    g.fillStyle = '#05020a'; g.strokeStyle = '#8fb3d9'; g.lineWidth = Math.max(2, s * 0.02);
    for (const ox of [-0.35, 0, 0.35]) {
      g.beginPath(); g.ellipse(x + ox * s, y + s * 0.18, s * 0.12, s * 0.06, 0, 0, 7); g.fill(); g.stroke();
    }
    const pop = Math.abs(Math.sin(t * 3.5)) * s * 0.22;
    g.fillStyle = '#48d8ff'; g.fillRect(x - s * 0.08, y - pop, s * 0.16, s * 0.18);
    g.fillStyle = '#ffe048'; g.fillRect(x - s * 0.14, y - s * 0.35, s * 0.22, s * 0.14);
    g.strokeStyle = '#c48b9f'; g.lineWidth = Math.max(3, s * 0.035);
    g.beginPath(); g.moveTo(x + s * 0.08, y - s * 0.28); g.lineTo(x + s * 0.42, y - s * 0.45); g.stroke();
  },
  'neon-pool': (g, x, y, s, t) => {
    g.fillStyle = '#126b48'; g.fillRect(x - s * 0.6, y - s * 0.35, s * 1.2, s * 0.7);
    g.strokeStyle = '#8fb3d9'; g.lineWidth = Math.max(2, s * 0.03); g.strokeRect(x - s * 0.6, y - s * 0.35, s * 1.2, s * 0.7);
    for (const [bx, by, col] of [[-0.25, 0, '#ffffff'], [0.1, -0.08, '#ffe048'], [0.22, 0.06, '#ff3b52'], [0.22, -0.1, '#2a6bff']]) {
      g.fillStyle = col; g.beginPath(); g.arc(x + bx * s + Math.sin(t * 2) * 3, y + by * s, s * 0.08, 0, 7); g.fill();
    }
  },
  'neon-pong': (g, x, y, s, t) => {
    g.fillStyle = '#164a8a'; g.fillRect(x - s * 0.6, y - s * 0.32, s * 1.2, s * 0.64);
    g.strokeStyle = '#fff'; g.lineWidth = Math.max(2, s * 0.02);
    g.beginPath(); g.moveTo(x, y - s * 0.32); g.lineTo(x, y + s * 0.32); g.stroke();
    g.fillStyle = '#8fb3d9'; g.beginPath(); g.arc(x - s * 0.42, y + Math.sin(t * 3) * s * 0.15, s * 0.1, 0, 7); g.fill();
    g.fillStyle = '#c48b9f'; g.beginPath(); g.arc(x + s * 0.42, y - Math.sin(t * 3) * s * 0.15, s * 0.1, 0, 7); g.fill();
    g.fillStyle = '#d8bd72'; g.beginPath(); g.arc(x + Math.sin(t * 4) * s * 0.3, y, s * 0.05, 0, 7); g.fill();
  },
  'neon-air-hockey'(g, x, y, s, t) {
    g.strokeStyle = '#8fb3d9'; g.lineWidth = 4; g.strokeRect(x - s * .34, y - s * .42, s * .68, s * .84);
    g.strokeStyle = '#c48b9f'; g.beginPath(); g.arc(x, y, s * .18, 0, 7); g.stroke();
    g.fillStyle = '#d8bd72'; g.beginPath(); g.arc(x + Math.sin(t * 4) * s * .18, y + Math.cos(t * 3) * s * .22, s * .08, 0, 7); g.fill();
  },
  'cosmic-pinball'(g, x, y, s, t) {
    for (const [ox, oy, c] of [[0, -.18, '#8fb3d9'], [-.18, .02, '#c48b9f'], [.18, .02, '#d8bd72']]) {
      g.fillStyle = c; g.beginPath(); g.arc(x + ox * s, y + oy * s, s * .11, 0, 7); g.fill();
    }
    g.fillStyle = '#e2e8f0'; g.beginPath(); g.arc(x + Math.sin(t * 5) * s * .15, y + s * .16, s * .06, 0, 7); g.fill();
  },
  'skee-roll-blitz'(g, x, y, s, t) {
    for (const [r, c] of [[.36, '#8fb3d9'], [.24, '#c48b9f'], [.12, '#d8bd72']]) {
      g.strokeStyle = c; g.lineWidth = 4; g.beginPath(); g.arc(x, y - s * .06, s * r, 0, 7); g.stroke();
    }
    g.fillStyle = '#d8bd72'; g.beginPath(); g.arc(x, y + s * (.25 - (t % 1) * .3), s * .07, 0, 7); g.fill();
  },
  'claw-crane-mania'(g, x, y, s, t) {
    g.strokeStyle = '#8fb3d9'; g.lineWidth = 4;
    g.beginPath(); g.moveTo(x, y - s * .4); g.lineTo(x, y - s * .1); g.lineTo(x - s * .18, y + s * .08);
    g.moveTo(x, y - s * .1); g.lineTo(x + s * .18, y + s * .08); g.stroke();
    g.fillStyle = '#ff6af0'; g.beginPath(); g.arc(x + Math.sin(t * 2) * s * .06, y + s * .22, s * .14, 0, 7); g.fill();
  },
  'memory-matrix'(g, x, y, s, t) {
    const lit = Math.floor(t * 2) % 9;
    for (let i = 0; i < 9; i++) {
      g.fillStyle = i === lit ? '#d8bd72' : '#2b4a8f';
      g.fillRect(x + ((i % 3) - 1.5) * s * .2 + s * .01, y + (Math.floor(i / 3) - 1.5) * s * .2 + s * .01, s * .18, s * .18);
    }
  },
  'turbo-drift-gp'(g, x, y, s, t) {
    g.strokeStyle = '#8fb3d9'; g.lineWidth = 3;
    g.beginPath(); g.moveTo(x - s * .4, y + s * .35); g.lineTo(x - s * .12, y - s * .3); g.moveTo(x + s * .4, y + s * .35); g.lineTo(x + s * .12, y - s * .3); g.stroke();
    g.fillStyle = '#b86a82'; g.fillRect(x - s * .18 + Math.sin(t * 3) * s * .08, y + s * .05, s * .36, s * .18);
  },
  'rhythm-beatdown'(g, x, y, s, t) {
    const cols = ['#8fb3d9', '#c48b9f', '#d8bd72', '#6fae8c'];
    for (let i = 0; i < 4; i++) {
      g.fillStyle = cols[i];
      const bx = x + (i - 1.5) * s * .2;
      g.beginPath(); g.arc(bx, y + Math.sin(t * 5 + i) * s * .16, s * .08, 0, 7); g.fill();
    }
  },
  'target-gallery'(g, x, y, s, t) {
    g.strokeStyle = '#8fb3d9'; g.lineWidth = 3; g.beginPath(); g.arc(x, y, s * .28, 0, 7); g.stroke();
    g.fillStyle = '#ff4a3f'; g.beginPath(); g.arc(x + Math.sin(t * 3) * s * .12, y, s * .1, 0, 7); g.fill();
  },
  'neon-bowling'(g, x, y, s, t) {
    g.fillStyle = '#f8fafc';
    for (const [px, py] of [[0, -.2], [-.14, -.08], [.14, -.08]]) { g.beginPath(); g.arc(x + px * s, y + py * s, s * .06, 0, 7); g.fill(); }
    g.fillStyle = '#c48b9f'; g.beginPath(); g.arc(x, y + s * (.24 - (t % 1) * .24), s * .11, 0, 7); g.fill();
  },
  'neon-shuffleboard'(g, x, y, s, t) {
    g.strokeStyle = '#d8bd72'; g.lineWidth = 4; g.strokeRect(x - s * .18, y - s * .4, s * .36, s * .8);
    g.fillStyle = '#8fb3d9'; g.beginPath(); g.arc(x, y + s * (.25 - (t % 1) * .45), s * .09, 0, 7); g.fill();
  },
};

function grad(g, w, h, a, b) {
  const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, a); gr.addColorStop(1, b); return gr;
}

export function marqueeTexture(game) {
  return canvasTexture(1024, 256, (g, w, h) => {
    // Backlit lacquer sign: ivory serif title with a gilded fill, a double
    // champagne frame and the game's motif in quiet relief at either end.
    g.fillStyle = grad(g, w, h, '#1b2232', '#0b0f18'); g.fillRect(0, 0, w, h);
    g.save(); g.globalAlpha = 0.32; const mFn = MOTIFS[game.id] || MOTIFS['brick-blitz']; mFn(g, 120, h / 2 + 6, 150, 1.3); mFn(g, w - 120, h / 2 + 6, 150, 2.6); g.restore();
    g.strokeStyle = '#c9ab6e'; g.lineWidth = 5; g.strokeRect(10, 10, w - 20, h - 20);
    g.strokeStyle = 'rgba(201,171,110,.55)'; g.lineWidth = 1.5; g.strokeRect(24, 24, w - 48, h - 48);
    const size = game.title.length > 16 ? 56 : game.title.length > 12 ? 64 : 74;
    g.font = `600 ${size}px Georgia, 'Times New Roman', serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
    const gold = g.createLinearGradient(0, h / 2 - size / 2 - 14, 0, h / 2 + size / 2 - 14);
    gold.addColorStop(0, '#f6ecd2'); gold.addColorStop(.55, '#e2c98f'); gold.addColorStop(1, '#b8924f');
    g.shadowColor = 'rgba(0,0,0,.55)'; g.shadowOffsetY = 3; g.shadowBlur = 4;
    g.fillStyle = gold; g.fillText(game.title, w / 2, h / 2 - 16, w - 300);
    g.shadowBlur = 0; g.shadowOffsetY = 0;
    g.fillStyle = 'rgba(201,171,110,.7)'; g.fillRect(w / 2 - 150, h / 2 + 30, 300, 1.5);
    g.font = `500 21px system-ui, 'Segoe UI', sans-serif`; g.fillStyle = '#cdd6e4';
    if ('letterSpacing' in g) g.letterSpacing = '4px';
    g.fillText(game.tag.toUpperCase(), w / 2, h - 50, w - 260);
    if ('letterSpacing' in g) g.letterSpacing = '0px';
    g.textBaseline = 'alphabetic';
  });
}

// Resort art direction: game accent colours are muted further on cabinet side
// art so the floor reads as a lounge.
function muted(hex, amount = .5) {
  const c = new THREE.Color(hex);
  const hsl = {};
  c.getHSL(hsl);
  c.setHSL(hsl.h, hsl.s * (1 - amount), THREE.MathUtils.clamp(hsl.l, .38, .6));
  return '#' + c.getHexString();
}

export function sideArtTexture(game) {
  const t = canvasTexture(512, 1024, (g, w, h) => {
    g.fillStyle = grad(g, w, h, '#10141e', '#1c2232'); g.fillRect(0, 0, w, h);
    // Sweeping color bands
    for (let i = 0; i < 5; i++) {
      g.strokeStyle = muted(i % 2 ? game.a : game.b); g.globalAlpha = 0.42; g.lineWidth = 26 - i * 4;
      g.beginPath(); g.moveTo(-40, h * (0.95 - i * 0.05)); g.bezierCurveTo(w * 0.4, h * (0.75 - i * 0.07), w * 0.6, h * (0.45 - i * 0.03), w + 40, h * (0.35 - i * 0.05)); g.stroke();
    }
    g.globalAlpha = 1;
    (MOTIFS[game.id] || MOTIFS['brick-blitz'])(g, w * 0.5, h * 0.45, 300, 0.7);
    g.fillStyle = 'rgba(255,255,255,.05)'; for (let i = 0; i < 40; i++) g.fillRect((i * 97) % w, (i * 211) % h, 3, 3);
  });
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function panelTexture(game) {
  return canvasTexture(512, 256, (g, w, h) => {
    g.fillStyle = grad(g, w, h, '#1a2030', '#0c1018'); g.fillRect(0, 0, w, h);
    g.strokeStyle = muted(game.a); g.lineWidth = 4; g.globalAlpha = .55;
    for (let i = 0; i < 6; i++) { g.beginPath(); g.moveTo(0, h * 0.15 + i * 32); g.lineTo(w, h * 0.05 + i * 32 + 30); g.stroke(); }
    g.globalAlpha = 1;
    g.fillStyle = '#05010a'; g.beginPath(); g.arc(w * 0.27, h * 0.52, 56, 0, 7); g.fill();
    g.strokeStyle = game.b; g.lineWidth = 3; g.stroke();
    g.font = `14px ${PX}`; g.fillStyle = '#fff'; g.textAlign = 'center';
    g.fillText('1 PLAYER', w * 0.68, h * 0.18);
    g.fillStyle = game.b; g.fillText('PUSH', w * 0.68, h * 0.9);
  });
}

export function bezelTexture(game) {
  return canvasTexture(512, 512, (g, w, h) => {
    g.fillStyle = '#0a0d14'; g.fillRect(0, 0, w, h);
    g.strokeStyle = muted(game.a, .35); g.lineWidth = 5; g.globalAlpha = .75; g.strokeRect(14, 14, w - 28, h - 28); g.globalAlpha = 1;
    g.font = `16px ${PX}`; g.fillStyle = game.b; g.textAlign = 'center';
    g.fillText('INSERT COIN', w / 2, h - 26); g.fillText(game.title, w / 2, 38);
  });
}

// ---------- Attract screens ----------
const BOOTED = new Map();
export function drawAttract(g, game, t, w, h, hi) {
  const phase = Math.floor(t / 6) % 3;
  g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
  // Subtle starfield background
  g.fillStyle = '#ffffff22';
  for (let i = 0; i < 30; i++) g.fillRect((i * 53 + t * 8 * (i % 3 + 1)) % w, (i * 37) % h, 1.5, 1.5);
  if (phase === 2) {
    neonText(g, 'HIGH SCORE', w / 2, h * 0.3, 14, game.b, 6);
    neonText(g, hi.toLocaleString(), w / 2, h * 0.5, 22, '#e8cf8a', 8);
    if (Math.floor(t * 2) % 2) neonText(g, 'INSERT COIN', w / 2, h * 0.8, 12, '#ffffff', 4);
  } else {
    (MOTIFS[game.id] || MOTIFS['brick-blitz'])(g, w / 2, h * 0.52, h * 0.55, t);
    neonText(g, game.title, w / 2, h * 0.12, game.title.length > 13 ? 11 : 14, game.a, 6);
    if (Math.floor(t * 2) % 2) neonText(g, 'PRESS START', w / 2, h * 0.92, 10, '#ffffff', 4);
  }
}

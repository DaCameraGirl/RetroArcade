// Procedural symbol art for the Grand Salon slots. Each symbol is drawn with
// layered gradients, facets and a gilt rim, then cached as a bitmap so spinning
// reels only blit images.
const TAU = Math.PI * 2;
const cache = new Map();

function gem(g, path, light, mid, dark, facets) {
  const grad = g.createLinearGradient(-40, -45, 40, 45);
  grad.addColorStop(0, light); grad.addColorStop(.45, mid); grad.addColorStop(1, dark);
  g.fillStyle = grad; g.fill(path);
  if (facets) { g.save(); g.clip(path); facets(); g.restore(); }
  g.lineWidth = 2.4; g.strokeStyle = '#fff6df'; g.stroke(path);
  g.lineWidth = 1; g.strokeStyle = 'rgba(40,30,10,.55)'; g.stroke(path);
}
function poly(points) { const p = new Path2D(); points.forEach(([x, y], i) => (i ? p.lineTo(x, y) : p.moveTo(x, y))); p.closePath(); return p; }
function star(points, outer, inner, rot = -Math.PI / 2) {
  return poly(Array.from({ length: points * 2 }, (_, i) => { const r = i % 2 ? inner : outer, a = rot + i * Math.PI / points; return [Math.cos(a) * r, Math.sin(a) * r]; }));
}
function shine(g, x, y, r) {
  const s = g.createRadialGradient(x, y, 0, x, y, r);
  s.addColorStop(0, 'rgba(255,255,255,.95)'); s.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = s; g.fillRect(x - r, y - r, r * 2, r * 2);
}
function facetLines(g, lines, alpha = .35) {
  g.strokeStyle = `rgba(255,255,255,${alpha})`; g.lineWidth = 1.4;
  for (const [a, b, c, d] of lines) { g.beginPath(); g.moveTo(a, b); g.lineTo(c, d); g.stroke(); }
}
function gilt(g) {
  const grad = g.createLinearGradient(0, -40, 0, 40);
  grad.addColorStop(0, '#fff1c9'); grad.addColorStop(.48, '#d9b36a'); grad.addColorStop(.52, '#9c7633'); grad.addColorStop(1, '#f3d999');
  return grad;
}
function badge(g, title, ring, core, text = '#fff') {
  const disc = new Path2D(); disc.arc(0, 0, 44, 0, TAU);
  g.fillStyle = gilt(g); g.fill(disc);
  const inner = new Path2D(); inner.arc(0, 0, 37, 0, TAU);
  const grad = g.createRadialGradient(-10, -14, 4, 0, 0, 40);
  grad.addColorStop(0, ring); grad.addColorStop(1, core);
  g.fillStyle = grad; g.fill(inner);
  g.fillStyle = text; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = `700 ${title.length > 4 ? 17 : 22}px Didot, 'Bodoni MT', Georgia, serif`;
  g.shadowColor = 'rgba(0,0,0,.6)'; g.shadowBlur = 4; g.fillText(title, 0, 1); g.shadowBlur = 0;
}

const ART = {
  // ---- Aurora Cascade: cut crystals and celestial forms -------------------------
  NORTHSTAR(g) {
    gem(g, star(8, 46, 17), '#ffffff', '#ffe9a6', '#c99a3a', () => facetLines(g, Array.from({ length: 8 }, (_, i) => [0, 0, Math.cos(i * Math.PI / 4 - Math.PI / 2) * 46, Math.sin(i * Math.PI / 4 - Math.PI / 2) * 46])));
    shine(g, -8, -10, 16);
  },
  PRISM(g) {
    const p = poly([[0, -44], [42, 34], [-42, 34]]);
    gem(g, p, '#f3e6ff', '#a27bff', '#3e2290', () => { facetLines(g, [[0, -44, 0, 34], [0, 6, 42, 34], [0, 6, -42, 34]]); g.fillStyle = 'rgba(120,255,230,.35)'; g.fill(poly([[0, 6], [42, 34], [0, 34]])); });
    shine(g, -9, -6, 12);
  },
  MOONSTONE(g) {
    const p = new Path2D(); p.ellipse(0, 0, 34, 43, 0, 0, TAU);
    g.save(); g.lineWidth = 9; g.strokeStyle = gilt(g); g.stroke(p); g.restore();
    gem(g, p, '#ffffff', '#bfe3ff', '#5d7fb8', () => { const sheen = g.createLinearGradient(-30, 20, 30, -20); sheen.addColorStop(0, 'rgba(120,200,255,0)'); sheen.addColorStop(.5, 'rgba(160,255,240,.55)'); sheen.addColorStop(1, 'rgba(200,170,255,0)'); g.fillStyle = sheen; g.fillRect(-40, -50, 80, 100); });
    shine(g, -10, -16, 15);
  },
  SNOWFLAKE(g) {
    g.lineCap = 'round';
    for (const [w, c] of [[11, '#ffffff'], [6, '#7fd8ff']]) {
      g.lineWidth = w; g.strokeStyle = c;
      for (let i = 0; i < 6; i++) {
        g.save(); g.rotate(i * Math.PI / 3);
        g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -44);
        g.moveTo(0, -26); g.lineTo(-12, -36); g.moveTo(0, -26); g.lineTo(12, -36);
        g.moveTo(0, -12); g.lineTo(-9, -19); g.moveTo(0, -12); g.lineTo(9, -19);
        g.stroke(); g.restore();
      }
    }
    shine(g, 0, 0, 12);
  },
  TOURMALINE(g) {
    const p = poly([[-16, -46], [16, -46], [30, -22], [30, 22], [16, 46], [-16, 46], [-30, 22], [-30, -22]]);
    gem(g, p, '#ffd7ea', '#ff6fae', '#1f8f6a', () => { const band = g.createLinearGradient(0, -46, 0, 46); band.addColorStop(0, 'rgba(255,120,180,0)'); band.addColorStop(.62, 'rgba(60,220,150,.0)'); band.addColorStop(.7, 'rgba(60,220,150,.75)'); band.addColorStop(1, 'rgba(20,120,90,.9)'); g.fillStyle = band; g.fillRect(-32, -48, 64, 96); facetLines(g, [[-16, -46, -10, 40], [16, -46, 10, 40], [-30, -22, 30, 22]], .25); });
    shine(g, -10, -24, 11);
  },
  CRESCENT(g) {
    const p = new Path2D(); p.arc(0, 0, 42, 0, TAU); p.arc(16, -10, 34, 0, TAU, true);
    gem(g, p, '#e3fffb', '#56e2c6', '#11665f');
    g.fillStyle = '#fff8d8'; g.fill(star(4, 9, 3)); g.translate(24, 22); g.fill(star(4, 6, 2));
  },
  'WILD:aurora'(g) {
    badge(g, 'WILD', '#6ff3d2', '#2a1d5a');
    g.globalCompositeOperation = 'screen';
    for (const [c, y] of [['rgba(120,255,210,.45)', -18], ['rgba(170,130,255,.45)', 16]]) {
      g.fillStyle = c; g.beginPath(); g.moveTo(-36, y); g.bezierCurveTo(-12, y - 18, 12, y + 18, 36, y - 4); g.lineTo(36, y + 6); g.bezierCurveTo(12, y + 26, -12, y - 8, -36, y + 10); g.fill();
    }
    g.globalCompositeOperation = 'source-over';
  },

  // ---- Lantern Festival: lacquer, jade and paper light ---------------------------
  KOI(g) {
    const body = new Path2D(); body.moveTo(-36, 0); body.bezierCurveTo(-20, -26, 18, -24, 30, -2); body.bezierCurveTo(18, 22, -20, 22, -36, 0);
    const tail = poly([[26, -2], [46, -24], [40, -2], [46, 22]]);
    gem(g, tail, '#fff0e0', '#ff7a3d', '#a52a14');
    gem(g, body, '#ffffff', '#ff8a4c', '#b8321a', () => { g.fillStyle = '#ffffff'; for (const [x, y, r] of [[-6, -8, 9], [10, 6, 7], [-18, 8, 6]]) { g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); } });
    g.fillStyle = '#20120c'; g.beginPath(); g.arc(-25, -5, 3.2, 0, TAU); g.fill();
    g.strokeStyle = '#ffd39a'; g.lineWidth = 2; g.beginPath(); g.moveTo(-34, 4); g.quadraticCurveTo(-44, 14, -40, 22); g.stroke();
  },
  LOTUS(g) {
    for (const [a, l, c] of [[-1.05, 40, '#ffb3cf'], [1.05, 40, '#ffb3cf'], [-.5, 44, '#ff8fb8'], [.5, 44, '#ff8fb8'], [0, 46, '#ffd6e6']]) {
      g.save(); g.translate(0, 26); g.rotate(a);
      const p = new Path2D(); p.moveTo(0, 0); p.bezierCurveTo(-16, -l * .45, -10, -l * .85, 0, -l); p.bezierCurveTo(10, -l * .85, 16, -l * .45, 0, 0);
      gem(g, p, '#ffffff', c, '#c2457a'); g.restore();
    }
    g.fillStyle = gilt(g); g.beginPath(); g.ellipse(0, 28, 30, 7, 0, 0, TAU); g.fill();
  },
  FAN(g) {
    g.save(); g.translate(0, 30);
    const p = new Path2D(); p.moveTo(0, 0); p.arc(0, 0, 62, -Math.PI * .86, -Math.PI * .14); p.closePath();
    gem(g, p, '#fff2d0', '#e8445a', '#7a1426', () => { g.strokeStyle = 'rgba(255,230,170,.75)'; g.lineWidth = 1.6; for (let i = 0; i <= 10; i++) { const a = -Math.PI * .86 + i * Math.PI * .072; g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(a) * 62, Math.sin(a) * 62); g.stroke(); } g.fillStyle = 'rgba(255,220,140,.6)'; g.beginPath(); g.arc(0, -40, 9, 0, TAU); g.fill(); });
    g.fillStyle = gilt(g); g.beginPath(); g.arc(0, 0, 6, 0, TAU); g.fill(); g.restore();
  },
  JADE(g) {
    const p = new Path2D(); p.arc(0, 0, 42, 0, TAU); p.rect(-11, -11, 22, 22);
    gem(g, p, '#d9ffe8', '#36b67a', '#0d4f34', () => { g.strokeStyle = 'rgba(220,255,235,.45)'; g.lineWidth = 2; g.beginPath(); g.arc(0, 0, 30, 0, TAU); g.stroke(); });
    g.fillStyle = 'rgba(255,240,200,.9)'; g.font = "700 11px Georgia, serif"; g.textAlign = 'center';
    for (let i = 0; i < 4; i++) { g.save(); g.rotate(i * Math.PI / 2); g.fillText('◆', 0, -20); g.restore(); }
  },
  BLOSSOM(g) {
    g.strokeStyle = '#5b3420'; g.lineWidth = 6; g.lineCap = 'round'; g.beginPath(); g.moveTo(-42, 38); g.quadraticCurveTo(-8, 12, 30, -36); g.stroke();
    for (const [x, y, r] of [[-6, 8, 19], [22, -22, 14], [-30, 30, 10]]) {
      g.save(); g.translate(x, y);
      for (let i = 0; i < 5; i++) { g.save(); g.rotate(i * TAU / 5); const p = new Path2D(); p.ellipse(0, -r * .6, r * .52, r * .62, 0, 0, TAU); gem(g, p, '#ffffff', '#ffc2d6', '#d8608d'); g.restore(); }
      g.fillStyle = '#ffd56a'; g.beginPath(); g.arc(0, 0, r * .25, 0, TAU); g.fill(); g.restore();
    }
  },
  LANTERN(g) {
    g.strokeStyle = gilt(g); g.lineWidth = 3; g.beginPath(); g.moveTo(0, -48); g.lineTo(0, -38); g.stroke();
    const body = new Path2D(); body.ellipse(0, 0, 34, 36, 0, 0, TAU);
    gem(g, body, '#fff3c4', '#ff4b3a', '#8c0f12', () => { const glow = g.createRadialGradient(0, 0, 2, 0, 0, 34); glow.addColorStop(0, 'rgba(255,240,170,.95)'); glow.addColorStop(1, 'rgba(255,90,40,0)'); g.fillStyle = glow; g.fillRect(-36, -36, 72, 72); g.strokeStyle = 'rgba(120,20,10,.55)'; g.lineWidth = 1.6; for (const x of [-20, -8, 8, 20]) { g.beginPath(); g.ellipse(0, 0, Math.abs(x) * 1.2, 36, 0, x < 0 ? Math.PI / 2 : -Math.PI / 2, x < 0 ? Math.PI * 1.5 : Math.PI / 2); g.stroke(); } });
    g.fillStyle = gilt(g); g.fillRect(-18, -40, 36, 7); g.fillRect(-18, 33, 36, 7);
    g.strokeStyle = '#ffcf5a'; g.lineWidth = 2; for (const x of [-4, 0, 4]) { g.beginPath(); g.moveTo(x, 40); g.lineTo(x * 1.6, 54); g.stroke(); }
  },
  'WILD:lantern'(g) { badge(g, 'WILD', '#ff6b4a', '#4a0a12', '#ffe9b0'); },

  // ---- Lucky Carousel: polished charms ------------------------------------------
  HORSESHOE(g) {
    const p = new Path2D(); p.arc(0, -4, 40, Math.PI * .82, Math.PI * .18, false); p.lineTo(Math.cos(Math.PI * .18) * 24 + 2, Math.sin(Math.PI * .18) * 24 - 2); p.arc(0, -4, 24, Math.PI * .18, Math.PI * .82, true); p.closePath();
    gem(g, p, '#ffffff', '#cfd7e6', '#5d6676', () => { g.fillStyle = '#2c3240'; for (let i = 0; i < 7; i++) { const a = Math.PI * .9 + i * Math.PI * .2; g.beginPath(); g.arc(Math.cos(a) * 32, -4 + Math.sin(a) * 32, 2.6, 0, TAU); g.fill(); } });
  },
  CLOVER(g) {
    g.strokeStyle = '#1d6b35'; g.lineWidth = 6; g.lineCap = 'round'; g.beginPath(); g.moveTo(0, 6); g.quadraticCurveTo(8, 30, 22, 46); g.stroke();
    for (let i = 0; i < 4; i++) {
      g.save(); g.rotate(i * Math.PI / 2 + Math.PI / 4);
      const p = new Path2D(); p.moveTo(0, 0); p.bezierCurveTo(-26, -10, -24, -40, -6, -36); p.bezierCurveTo(0, -34, 0, -28, 0, -26); p.bezierCurveTo(0, -28, 0, -34, 6, -36); p.bezierCurveTo(24, -40, 26, -10, 0, 0);
      gem(g, p, '#dcffd6', '#3fc45a', '#145c27'); g.restore();
    }
  },
  BALLOON(g) {
    g.strokeStyle = '#f3e6c8'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(0, 30); g.bezierCurveTo(-8, 40, 8, 44, 0, 52); g.stroke();
    const p = new Path2D(); p.moveTo(0, 30); p.bezierCurveTo(-40, 12, -36, -46, 0, -46); p.bezierCurveTo(36, -46, 40, 12, 0, 30);
    gem(g, p, '#ffe3f0', '#ff5aa0', '#8c1050');
    g.fillStyle = '#ff5aa0'; g.fill(poly([[-5, 34], [5, 34], [0, 28]])); shine(g, -12, -24, 13);
  },
  CHIME(g) {
    const p = new Path2D(); p.moveTo(-34, 26); p.bezierCurveTo(-30, 4, -24, -34, 0, -36); p.bezierCurveTo(24, -34, 30, 4, 34, 26); p.closePath();
    gem(g, p, '#fff7dc', '#f2c14e', '#8a5a12', () => facetLines(g, [[-18, -24, -24, 26], [14, -28, 20, 26]], .3));
    g.fillStyle = gilt(g); g.fillRect(-38, 24, 76, 7); g.beginPath(); g.arc(0, 36, 7, 0, TAU); g.fill();
    g.strokeStyle = gilt(g); g.lineWidth = 4; g.beginPath(); g.arc(0, -40, 6, 0, TAU); g.stroke();
  },
  RIBBON(g) {
    for (const s of [-1, 1]) { const tail = poly([[s * 6, 10], [s * 22, 46], [s * 12, 40], [s * 4, 48]]); gem(g, tail, '#d7e8ff', '#4f7dff', '#1b2f8a'); }
    for (const s of [-1, 1]) { const loop = new Path2D(); loop.moveTo(0, 0); loop.bezierCurveTo(s * 20, -34, s * 46, -22, s * 40, -2); loop.bezierCurveTo(s * 36, 14, s * 14, 10, 0, 0); gem(g, loop, '#e6f0ff', '#5a86ff', '#1d2f8f'); }
    const knot = new Path2D(); knot.ellipse(0, 0, 9, 11, 0, 0, TAU); gem(g, knot, '#ffffff', '#86a6ff', '#25399a');
  },
  TICKET(g) {
    const p = new Path2D(); p.moveTo(-44, -24); p.lineTo(44, -24); p.lineTo(44, -8); p.arc(44, 0, 8, -Math.PI / 2, Math.PI / 2, true); p.lineTo(44, 24); p.lineTo(-44, 24); p.lineTo(-44, 8); p.arc(-44, 0, 8, Math.PI / 2, -Math.PI / 2, true); p.closePath();
    g.rotate(-.18);
    gem(g, p, '#fff8e6', '#ffd36b', '#c97a1c', () => { g.setLineDash([3, 4]); g.strokeStyle = 'rgba(120,60,10,.6)'; g.beginPath(); g.moveTo(22, -24); g.lineTo(22, 24); g.stroke(); g.setLineDash([]); });
    g.fillStyle = '#7a2340'; g.font = "700 15px Didot, 'Bodoni MT', Georgia, serif"; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('ADMIT', -10, -6); g.font = "700 11px Georgia, serif"; g.fillText('ONE RIDE', -10, 10);
  },
  // ---- Redesign additions -----------------------------------------------------------
  COMET(g) {
    // An ice-blue comet head with a long violet tail sweeping to the upper left.
    for (let i = 0; i < 5; i++) {
      const tail = new Path2D(); tail.moveTo(8, 8); tail.quadraticCurveTo(-18 - i * 4, -4 + i * 6, -50 + i * 3, -44 + i * 10); tail.quadraticCurveTo(-14, -16 + i * 2, 12 - i, -4 + i * 2); tail.closePath();
      const tg = g.createLinearGradient(10, 8, -50, -44); tg.addColorStop(0, i % 2 ? 'rgba(160,240,255,.85)' : 'rgba(200,160,255,.8)'); tg.addColorStop(1, 'rgba(120,80,255,0)');
      g.fillStyle = tg; g.fill(tail);
    }
    const head = new Path2D(); head.arc(14, 14, 20, 0, TAU);
    gem(g, head, '#ffffff', '#9ff0ff', '#2a6fc9', () => facetLines(g, [[-6, 14, 34, 14], [14, -6, 14, 34], [0, 0, 28, 28]], .4));
    shine(g, 8, 6, 14);
    g.fillStyle = '#fff'; g.fill(star(4, 9, 2.5)); g.save(); g.translate(30, -24); g.fill(star(4, 6, 1.6)); g.restore();
  },
  DRAGON(g) {
    // An original coiled golden dragon: S-shaped scaled body, horned head and pearl.
    const body = new Path2D();
    body.moveTo(-40, 34); body.bezierCurveTo(-52, 8, -18, 4, -20, -12); body.bezierCurveTo(-22, -30, 4, -38, 14, -22);
    body.bezierCurveTo(20, -12, 8, -2, 18, 8); body.bezierCurveTo(28, 18, 44, 10, 46, 30);
    g.lineCap = 'round'; g.lineJoin = 'round';
    g.lineWidth = 17; g.strokeStyle = '#6e3a07'; g.stroke(body);
    g.lineWidth = 13; g.strokeStyle = gilt(g); g.stroke(body);
    g.setLineDash([3, 5]); g.lineWidth = 9; g.strokeStyle = 'rgba(140,80,10,.55)'; g.stroke(body); g.setLineDash([]);
    g.lineWidth = 3; g.strokeStyle = '#ff6a3a'; g.beginPath(); g.moveTo(-14, -30); g.lineTo(-20, -44); g.moveTo(2, -36); g.lineTo(4, -48); g.stroke();
    const head = new Path2D(); head.moveTo(10, -30); head.bezierCurveTo(30, -44, 46, -34, 44, -20); head.lineTo(30, -16); head.bezierCurveTo(22, -14, 14, -18, 10, -30); head.closePath();
    gem(g, head, '#fff3c9', '#f2b740', '#8a5a12');
    g.strokeStyle = '#fff3c9'; g.lineWidth = 2.4; g.beginPath(); g.moveTo(16, -36); g.quadraticCurveTo(10, -50, 22, -50); g.moveTo(26, -38); g.quadraticCurveTo(26, -52, 36, -48); g.stroke();
    g.strokeStyle = '#ffdc7a'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(40, -18); g.quadraticCurveTo(52, -10, 48, 0); g.stroke();
    g.fillStyle = '#c1121f'; g.beginPath(); g.arc(30, -28, 3.2, 0, TAU); g.fill();
    const pearl = new Path2D(); pearl.arc(-34, -30, 10, 0, TAU);
    gem(g, pearl, '#ffffff', '#ffe6f0', '#c9a0c0'); shine(g, -37, -33, 6);
    g.fillStyle = 'rgba(255,120,40,.85)'; for (const [x, y] of [[-24, -38], [-44, -22], [-26, -20]]) { g.beginPath(); g.arc(x, y, 2.2, 0, TAU); g.fill(); }
  },
  PEARL(g) {
    // The dragon pearl in a gilt lotus cradle, wrapped in a flame halo.
    for (let i = 0; i < 10; i++) {
      const a = i / 10 * TAU, f = new Path2D();
      f.moveTo(Math.cos(a - .2) * 26, Math.sin(a - .2) * 26); f.quadraticCurveTo(Math.cos(a) * 52, Math.sin(a) * 52, Math.cos(a + .25) * 28, Math.sin(a + .25) * 28);
      g.fillStyle = i % 2 ? 'rgba(255,170,60,.75)' : 'rgba(255,90,60,.7)'; g.fill(f);
    }
    g.fillStyle = gilt(g);
    for (const s of [-1, 1]) { const petal = new Path2D(); petal.moveTo(0, 36); petal.quadraticCurveTo(s * 40, 30, s * 30, 6); petal.quadraticCurveTo(s * 10, 22, 0, 36); g.fill(petal); }
    const p = new Path2D(); p.arc(0, 0, 27, 0, TAU);
    gem(g, p, '#ffffff', '#f4ecff', '#a99ac9', () => { const sh = g.createLinearGradient(-20, 20, 20, -20); sh.addColorStop(0, 'rgba(255,190,230,0)'); sh.addColorStop(.5, 'rgba(180,240,255,.5)'); sh.addColorStop(1, 'rgba(255,230,180,0)'); g.fillStyle = sh; g.fillRect(-30, -30, 60, 60); });
    shine(g, -9, -10, 12);
  },
  HORSE(g) {
    // A carved carousel horse on a twisted brass pole, mid-gallop.
    g.fillStyle = gilt(g); g.fillRect(-3, -50, 6, 100);
    g.strokeStyle = 'rgba(120,70,20,.6)'; g.lineWidth = 1.2; for (let y = -46; y < 50; y += 7) { g.beginPath(); g.moveTo(-3, y); g.lineTo(3, y + 4); g.stroke(); }
    const horse = new Path2D();
    horse.moveTo(-34, 8); horse.bezierCurveTo(-36, -4, -26, -12, -12, -12); horse.lineTo(14, -12);
    horse.bezierCurveTo(18, -24, 24, -36, 34, -38); horse.lineTo(42, -30); horse.lineTo(38, -24); horse.bezierCurveTo(30, -22, 28, -14, 26, -6);
    horse.bezierCurveTo(24, 8, 16, 14, 6, 14); horse.lineTo(14, 32); horse.lineTo(8, 34); horse.lineTo(-2, 16);
    horse.lineTo(-20, 16); horse.lineTo(-30, 34); horse.lineTo(-36, 30); horse.lineTo(-28, 12); horse.closePath();
    gem(g, horse, '#ffffff', '#f6e7f0', '#b98aa6');
    g.fillStyle = '#ff6aa8'; g.beginPath(); g.ellipse(-6, -10, 14, 6, 0, 0, TAU); g.fill();
    g.strokeStyle = gilt(g); g.lineWidth = 3; g.beginPath(); g.moveTo(-20, -10); g.quadraticCurveTo(-6, -2, 8, -10); g.stroke();
    g.fillStyle = '#ffd36b'; for (let i = 0; i < 5; i++) { g.beginPath(); g.arc(20 + i * 3, -30 + i * 4, 4, 0, TAU); g.fill(); }
    g.fillStyle = '#3a1030'; g.beginPath(); g.arc(34, -31, 2, 0, TAU); g.fill();
    g.strokeStyle = '#ffd36b'; g.lineWidth = 3; g.beginPath(); g.moveTo(-34, 6); g.quadraticCurveTo(-48, 10, -44, 26); g.stroke();
  },
  'WILD:carousel'(g) {
    badge(g, 'WILD', '#ff9ccf', '#4b1240', '#fff3c9');
    g.fillStyle = gilt(g); g.fill(poly([[-22, -30], [-12, -46], [0, -32], [12, -46], [22, -30]]));
  },
};

export function salonSymbol(name, machineId, size = 128) {
  const key = `${machineId}:${name}:${size}`;
  let canvas = cache.get(key);
  if (canvas) return canvas;
  canvas = typeof OffscreenCanvas === 'function' ? new OffscreenCanvas(size, size) : Object.assign(document.createElement('canvas'), { width: size, height: size });
  const g = canvas.getContext('2d');
  g.translate(size / 2, size / 2); g.scale(size / 110, size / 110);
  const art = ART[name === 'WILD' ? `WILD:${machineId}` : name];
  if (art) { g.save(); art(g); g.restore(); }
  else { g.fillStyle = '#fff'; g.font = '700 20px sans-serif'; g.textAlign = 'center'; g.fillText(name, 0, 6); }
  cache.set(key, canvas);
  return canvas;
}

export const SYMBOL_NAMES = Object.keys(ART).filter(k => !k.startsWith('WILD:'));

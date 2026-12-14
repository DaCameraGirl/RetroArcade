// The Observatory: the casino's east wing of specialty games (x = 11..23, z = -9..9).
// Lapis silk walls, gilded sunburst panels, a painted night-sky ceiling and a slowly turning brass
// orrery. It holds three original stations: the Grand Hold'em table, the Grand Craps table and the
// Starfall Peg Board, each of which mirrors its game state in 3D.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { canvasTexture } from '../core/assets.js';
import { Finishes, plaque, wallSconce, mouldedPanel } from './interiors.js';
import { buildDiceTray } from './dice.js';
import { paintGrandCard } from './card-art.js';
import { cardOf } from './holdem.js';
import { ROWS, LEVELS, ballAt } from './starfall.js';

export const WING = { minX: 11, maxX: 23, minZ: -9, maxZ: 9, archMinZ: -2.8, archMaxZ: 2.8 };
export const LAYOUT = {
  holdem: [16.2, -5.3, 0],
  craps: [16.2, 5.3, Math.PI],
  starfall: [21.75, 0, -Math.PI / 2],
};

function box(parent, size, at, material) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), material);
  mesh.position.set(...at); mesh.receiveShadow = true; parent.add(mesh); return mesh;
}

function starCeiling() {
  const tex = canvasTexture(1024, 1024, (g, w, h) => {
    const sky = g.createRadialGradient(w / 2, h / 2, 40, w / 2, h / 2, w * .72);
    sky.addColorStop(0, '#1d2a56'); sky.addColorStop(1, '#070a18');
    g.fillStyle = sky; g.fillRect(0, 0, w, h);
    let s = 7;
    const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 900; i++) {
      const x = r() * w, y = r() * h, size = r() ** 3 * 2.4 + .4;
      g.fillStyle = `rgba(255,${230 + r() * 25 | 0},${190 + r() * 60 | 0},${.35 + r() * .65})`;
      g.beginPath(); g.arc(x, y, size, 0, Math.PI * 2); g.fill();
    }
    // Gilded constellation lines (original figures).
    g.strokeStyle = 'rgba(230,196,120,.55)'; g.lineWidth = 2;
    for (let c = 0; c < 9; c++) {
      g.beginPath();
      let x = 80 + r() * (w - 160), y = 80 + r() * (h - 160);
      g.moveTo(x, y);
      for (let k = 0; k < 4; k++) {
        x += (r() - .5) * 180; y += (r() - .5) * 180; g.lineTo(x, y);
        g.fillStyle = '#ffe9b0'; g.fillRect(x - 2, y - 2, 4, 4);
      }
      g.stroke();
    }
  });
  return new THREE.MeshBasicMaterial({ map: tex });
}

function sunburstPanel(width, height) {
  const tex = canvasTexture(512, 768, (g, w, h) => {
    g.fillStyle = '#10204a'; g.fillRect(0, 0, w, h);
    g.translate(w / 2, h * .92);
    for (let i = 0; i < 23; i++) {
      const a = Math.PI + (i + .5) * Math.PI / 23;
      g.fillStyle = i % 2 ? 'rgba(214,176,98,.85)' : 'rgba(132,104,52,.55)';
      g.beginPath(); g.moveTo(0, 0);
      g.lineTo(Math.cos(a - .045) * h, Math.sin(a - .045) * h);
      g.lineTo(Math.cos(a + .045) * h, Math.sin(a + .045) * h);
      g.closePath(); g.fill();
    }
    g.fillStyle = '#e8c97e'; g.beginPath(); g.arc(0, 0, 70, Math.PI, 0); g.fill();
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.strokeStyle = '#d6b062'; g.lineWidth = 10; g.strokeRect(10, 10, w - 20, h - 20);
  });
  return new THREE.Mesh(new THREE.PlaneGeometry(width, height),
    new THREE.MeshStandardMaterial({ map: tex, roughness: .42, metalness: .35 }));
}

function orrery() {
  const group = new THREE.Group(); group.name = 'Observatory orrery';
  const brass = Finishes.polishedBrass();
  const sun = new THREE.Mesh(new THREE.SphereGeometry(.26, 32, 16),
    new THREE.MeshStandardMaterial({ color: '#ffd889', emissive: '#ffb347', emissiveIntensity: 1.4 }));
  group.add(sun);
  const light = new THREE.PointLight('#ffd7a0', 14, 9, 1.6); group.add(light);
  const rings = [];
  for (const [r, tilt, color, size] of [[.8, .25, '#7fb6ff', .09], [1.25, -.18, '#ff9a7a', .12], [1.7, .1, '#b4f0c8', .1]]) {
    const ring = new THREE.Group(); ring.rotation.x = tilt;
    const hoop = new THREE.Mesh(new THREE.TorusGeometry(r, .016, 8, 96), brass); hoop.rotation.x = Math.PI / 2; ring.add(hoop);
    const planet = new THREE.Mesh(new THREE.SphereGeometry(size, 24, 12), new THREE.MeshStandardMaterial({ color, roughness: .35, metalness: .2 }));
    planet.position.x = r; ring.add(planet);
    group.add(ring); rings.push(ring);
  }
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(.02, .02, 1.1, 8), brass); rod.position.y = .7; group.add(rod);
  group.userData.rings = rings;
  return group;
}

function stool(parent, x, z, material, brass) {
  const g = new THREE.Group();
  const cushion = new THREE.Mesh(new RoundedBoxGeometry(.5, .12, .46, 4, .05), material); cushion.position.y = .56; g.add(cushion);
  const back = new THREE.Mesh(new RoundedBoxGeometry(.48, .44, .09, 4, .04), material); back.position.set(0, .86, .22); g.add(back);
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(.04, .05, .5, 16), brass); stem.position.y = .27; g.add(stem);
  const foot = new THREE.Mesh(new THREE.CylinderGeometry(.21, .25, .04, 24), brass); foot.position.y = .02; g.add(foot);
  g.position.set(x, 0, z); parent.add(g); return g;
}

function feltTexture(paint) { return new THREE.MeshStandardMaterial({ map: canvasTexture(1024, 512, paint), roughness: .92 }); }

// Card meshes whose faces repaint when the hand changes.
function cardSlot(parent) {
  const canvas = document.createElement('canvas'); canvas.width = 140; canvas.height = 196;
  const g = canvas.getContext('2d');
  const tex = new THREE.CanvasTexture(canvas); tex.colorSpace = THREE.SRGBColorSpace;
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(.11, .002, .154), [
    ...Array(2).fill(new THREE.MeshStandardMaterial({ color: '#efe6d2' })),
    new THREE.MeshStandardMaterial({ map: tex, roughness: .5 }),
    new THREE.MeshStandardMaterial({ color: '#e9e0cc' }),
    ...Array(2).fill(new THREE.MeshStandardMaterial({ color: '#efe6d2' })),
  ]);
  mesh.visible = false; parent.add(mesh);
  let shown = null;
  return {
    mesh,
    set(card, faceUp) {
      const key = card == null ? null : faceUp ? card : 'back';
      mesh.visible = card != null;
      if (key === shown || key == null) { shown = key; return; }
      shown = key;
      g.save(); g.scale(140 / 280, 196 / 392);
      if (faceUp) { const { rank, suit } = cardOf(card); paintGrandCard(g, rank, suit); } else paintGrandCard(g);
      g.restore(); tex.needsUpdate = true;
    },
  };
}

function holdemTable(station) {
  const group = new THREE.Group(); group.name = 'table:holdem';
  const dark = Finishes.lacquer('#0d1226', .3), brass = Finishes.polishedBrass();
  const shape = new THREE.Shape();
  shape.absellipse(0, 0, 1.45, .82, 0, Math.PI * 2, false, 0);
  const body = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: .16, bevelEnabled: true, bevelSize: .05, bevelThickness: .05, curveSegments: 64 }), dark);
  body.rotation.x = -Math.PI / 2; body.position.y = .86; group.add(body);
  const felt = feltTexture((g, w, h) => {
    g.fillStyle = '#123a6b'; g.fillRect(0, 0, w, h);
    const glow = g.createRadialGradient(w / 2, h / 2, 30, w / 2, h / 2, w / 2); glow.addColorStop(0, '#1d5294'); glow.addColorStop(1, '#0d2950');
    g.fillStyle = glow; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#d8b56a'; g.lineWidth = 4;
    g.beginPath(); g.ellipse(w / 2, h / 2, w * .4, h * .36, 0, 0, Math.PI * 2); g.stroke();
    for (let i = 0; i < 5; i++) g.strokeRect(w / 2 - 285 + i * 116, h / 2 - 68, 104, 136);
    g.fillStyle = '#e6cb87'; g.font = 'italic 34px Georgia'; g.textAlign = 'center';
    g.fillText('Grand Hold’em', w / 2, 70);
    g.font = '22px Georgia';
    g.fillText('DEALER QUALIFIES WITH A PAIR OF FOURS OR BETTER', w / 2, h - 52);
    g.fillText('ANTE · CALL 2×', w / 2, h - 22);
  });
  const top = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape(new THREE.EllipseCurve(0, 0, 1.3, .7).getPoints(80)), 1), felt);
  top.geometry.computeBoundingBox();
  const uv = top.geometry.attributes.uv, pos = top.geometry.attributes.position;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, pos.getX(i) / 2.6 + .5, pos.getY(i) / 1.4 + .5);
  top.rotation.x = -Math.PI / 2; top.position.y = 1.075; group.add(top);
  const rail = new THREE.Mesh(new THREE.TorusGeometry(1, .07, 14, 96), Finishes.leather('#1a1410'));
  rail.scale.set(1.38, .78, 1); rail.rotation.x = Math.PI / 2; rail.position.y = 1.09; group.add(rail);
  const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(.28, .45, .8, 32), dark); pedestal.position.y = .42; group.add(pedestal);
  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(.6, .66, .06, 32), brass); plinth.position.y = .03; group.add(plinth);
  const seat = Finishes.velvet('#22305e');
  stool(group, 0, 1.36, seat, brass);
  stool(group, -1.02, 1.08, seat, brass).rotation.y = -.5;
  stool(group, 1.02, 1.08, seat, brass).rotation.y = .5;
  const cards = {
    guest: [0, 1].map(() => cardSlot(group)),
    dealer: [0, 1].map(() => cardSlot(group)),
    board: [0, 1, 2, 3, 4].map(() => cardSlot(group)),
  };
  cards.guest.forEach((c, i) => c.mesh.position.set(-.07 + i * .14, 1.083, .52));
  cards.dealer.forEach((c, i) => c.mesh.position.set(-.07 + i * .14, 1.083, -.52));
  cards.board.forEach((c, i) => c.mesh.position.set(-.29 + i * .145, 1.083, 0));
  const chips = new THREE.Group(); group.add(chips);
  const chipGeo = new THREE.CylinderGeometry(.045, .045, .014, 22);
  const chipMat = [new THREE.MeshStandardMaterial({ color: '#d8b56a', metalness: .4, roughness: .3 }), new THREE.MeshStandardMaterial({ color: '#5a7fd6', roughness: .3 })];
  const stack = (n, x, z) => { for (let i = 0; i < n; i++) { const c = new THREE.Mesh(chipGeo, chipMat[i % 2]); c.position.set(x, 1.09 + i * .015, z); chips.add(c); } };
  const sign = plaque("Grand Hold'em", { width: 1.7, height: .36, sub: 'Heads-up against the house' });
  sign.position.set(0, 2.3, -1.25); group.add(sign);
  return {
    group, station, kind: 'holdem', dealerPost: { dx: 0, dz: -1.12, facing: 0 },
    show(view) {
      const v = view || {};
      cards.guest.forEach((c, i) => c.set(v.guest?.[i], true));
      cards.dealer.forEach((c, i) => c.set(v.dealer?.[i], !!v.dealerUp));
      cards.board.forEach((c, i) => c.set(i < (v.boardShown || 0) ? v.board?.[i] : null, true));
      chips.clear();
      if (v.ante) stack(Math.min(8, 2 + Math.round(Math.log2(v.ante))), -.36, .38);
      if (v.called) stack(Math.min(10, 3 + Math.round(Math.log2(v.ante))), .36, .38);
    },
  };
}

function crapsTable(station) {
  const group = new THREE.Group(); group.name = 'table:craps';
  const dark = Finishes.lacquer('#1a0f0b', .28), brass = Finishes.polishedBrass();
  box(group, [3.0, .82, 1.5], [0, .41, 0], dark);
  for (const [w, d, x, z] of [[3.16, .12, 0, .79], [3.16, .12, 0, -.79], [.12, 1.7, 1.56, 0], [.12, 1.7, -1.56, 0]]) {
    box(group, [w, .3, d], [x, 1.0, z], Finishes.leather('#2a1810'));
    box(group, [w, .02, d], [x, 1.155, z], brass);
  }
  let feltCanvas;
  const layout = canvasTexture(1024, 512, (g, w, h) => {
    feltCanvas = g;
    g.fillStyle = '#7a1424'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#f1dca8'; g.lineWidth = 4; g.fillStyle = '#f6e7c1'; g.textAlign = 'center'; g.textBaseline = 'middle';
    const zone = (x, y, ww, hh, label, size = 30) => { g.strokeRect(x, y, ww, hh); g.font = `600 ${size}px Georgia`; g.fillText(label, x + ww / 2, y + hh / 2); };
    zone(40, 380, 944, 92, 'PASS LINE', 38);
    zone(40, 300, 944, 70, "DON'T PASS BAR 12", 28);
    zone(40, 160, 560, 130, 'FIELD  2 · 3 · 4 · 9 · 10 · 11 · 12', 26);
    zone(620, 160, 170, 130, 'BIG 6', 34);
    zone(810, 160, 174, 130, 'BIG 8', 34);
    zone(330, 40, 360, 100, 'ANY SEVEN 4 TO 1', 28);
    g.font = 'italic 34px Georgia'; g.fillText('Grand Craps', 170, 90); g.fillText('Observatory', 850, 90);
  });
  const felt = new THREE.Mesh(new THREE.PlaneGeometry(2.9, 1.42), new THREE.MeshStandardMaterial({ map: layout, roughness: .93 }));
  felt.rotation.x = -Math.PI / 2; felt.position.y = .83; group.add(felt);
  void feltCanvas;
  const dice = buildDiceTray(2);
  dice.group.position.set(.15, .83, -.2); dice.group.scale.setScalar(.9);
  dice.set([3, 4], false);
  group.add(dice.group);
  const puck = new THREE.Mesh(new THREE.CylinderGeometry(.07, .07, .025, 28), new THREE.MeshStandardMaterial({ color: '#f4f1ea', roughness: .4 }));
  const puckLabel = canvasTexture(128, 128, g => { g.fillStyle = '#111'; g.fillRect(0, 0, 128, 128); g.fillStyle = '#fff'; g.font = 'bold 46px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('OFF', 64, 64); });
  const puckTop = new THREE.Mesh(new THREE.CircleGeometry(.068, 28), new THREE.MeshBasicMaterial({ map: puckLabel }));
  puckTop.rotation.x = -Math.PI / 2; puckTop.position.y = .014; puck.add(puckTop);
  puck.position.set(-1.25, .845, -.5); group.add(puck);
  const puckCanvas = puckLabel.image.getContext?.('2d');
  const chipGroup = new THREE.Group(); group.add(chipGroup);
  const chipGeo = new THREE.CylinderGeometry(.05, .05, .015, 22);
  const chipMat = new THREE.MeshStandardMaterial({ color: '#e2c27a', metalness: .35, roughness: .32 });
  const SPOTS = { pass: [-.6, .55], dontpass: [-.6, .32], field: [-.4, 0], big6: [.55, 0], big8: [1.0, 0], seven: [0, -.35] };
  const seat = Finishes.velvet('#5a1726');
  for (const x of [-.9, 0, .9]) stool(group, x, 1.28, seat, brass);
  const sign = plaque('Grand Craps', { width: 1.7, height: .36, sub: 'Pass · Field · Big 6 & 8' });
  sign.position.set(0, 2.3, -1.15); group.add(sign);
  let lastPoint = -1;
  return {
    group, station, kind: 'craps', dice, dealerPost: { dx: 0, dz: -1.12, facing: 0 },
    show(table) {
      chipGroup.clear();
      for (const [key, amount] of Object.entries(table?.bets || {})) {
        const at = SPOTS[key]; if (!at) continue;
        for (let i = 0; i < Math.min(9, 1 + Math.floor(Math.log2(amount / 5 + 1))); i++) {
          const c = new THREE.Mesh(chipGeo, chipMat); c.position.set(at[0], .84 + i * .016, at[1]); chipGroup.add(c);
        }
      }
      const point = table?.point || 0;
      if (point !== lastPoint && puckCanvas) {
        lastPoint = point;
        puckCanvas.fillStyle = point ? '#f4f1ea' : '#111'; puckCanvas.fillRect(0, 0, 128, 128);
        puckCanvas.fillStyle = point ? '#111' : '#fff'; puckCanvas.font = 'bold 46px Arial'; puckCanvas.textAlign = 'center'; puckCanvas.textBaseline = 'middle';
        puckCanvas.fillText(point ? 'ON ' + point : 'OFF', 64, 64);
        puckLabel.needsUpdate = true;
        puck.position.set(point ? -1.0 + [4, 5, 6, 8, 9, 10].indexOf(point) * .36 : -1.25, .845, -.5);
      }
    },
  };
}

function starfallBoard(station) {
  const group = new THREE.Group(); group.name = 'cabinet:starfall';
  const dark = Finishes.lacquer('#0b1024', .25), brass = Finishes.polishedBrass();
  const W = 1.5, H = 2.2, base = .7;
  box(group, [W + .24, base, .7], [0, base / 2, 0], dark);
  box(group, [W + .24, H + .2, .16], [0, base + H / 2, -.27], dark);
  for (const s of [-1, 1]) box(group, [.08, H + .25, .3], [s * (W / 2 + .1), base + H / 2, -.15], brass);
  box(group, [W + .36, .14, .42], [0, base + H + .14, -.15], brass);
  const back = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshStandardMaterial({
    map: canvasTexture(512, 768, (g, w, h) => {
      const sky = g.createLinearGradient(0, 0, 0, h); sky.addColorStop(0, '#0a1330'); sky.addColorStop(1, '#2a1848');
      g.fillStyle = sky; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(255,245,220,${Math.random() * .7})`; g.fillRect(Math.random() * w, Math.random() * h, 1.6, 1.6); }
    }), roughness: .6 }));
  back.position.set(0, base + H / 2, -.18); group.add(back);
  const top = base + H - .28, rowH = (H - .62) / ROWS, pegGap = W / (ROWS + 2.2);
  const pegGeo = new THREE.CylinderGeometry(.012, .012, .07, 10); pegGeo.rotateX(Math.PI / 2);
  let pegCount = 0; for (let r = 0; r < ROWS; r++) pegCount += r + 3;
  const pegs = new THREE.InstancedMesh(pegGeo, brass, pegCount);
  const m = new THREE.Matrix4(); let n = 0;
  for (let r = 0; r < ROWS; r++) for (let k = 0; k < r + 3; k++) {
    m.makeTranslation((k - (r + 2) / 2) * pegGap, top - r * rowH, -.14); pegs.setMatrixAt(n++, m);
  }
  pegs.name = 'Starfall pegs'; group.add(pegs);
  // Pocket row: thirteen labelled pockets; the labels follow the selected level.
  const pocketCanvas = document.createElement('canvas'); pocketCanvas.width = 1024; pocketCanvas.height = 96;
  const pocketTex = new THREE.CanvasTexture(pocketCanvas); pocketTex.colorSpace = THREE.SRGBColorSpace;
  const pockets = new THREE.Mesh(new THREE.PlaneGeometry(pegGap * 13, .2), new THREE.MeshBasicMaterial({ map: pocketTex }));
  const pocketY = top - ROWS * rowH - .02;
  pockets.position.set(0, pocketY, -.13); group.add(pockets);
  const paintPockets = (level, lit = -1) => {
    const g = pocketCanvas.getContext('2d'), pays = LEVELS[level].pays, cw = 1024 / 13;
    g.clearRect(0, 0, 1024, 96);
    pays.forEach((x, k) => {
      const hot = x >= 3 ? '#ff7a59' : x >= 1 ? '#e8c46e' : '#5d6e9a';
      g.fillStyle = k === lit ? '#fff3c4' : hot; g.fillRect(k * cw + 3, 4, cw - 6, 88);
      g.fillStyle = '#10142a'; g.font = `bold ${x >= 100 ? 28 : 32}px Arial`; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(x + '×', k * cw + cw / 2, 48);
    });
    pocketTex.needsUpdate = true;
  };
  paintPockets('bright');
  const ball = new THREE.Mesh(new THREE.SphereGeometry(.034, 20, 12), new THREE.MeshStandardMaterial({ color: '#fff4cf', emissive: '#ffd36b', emissiveIntensity: 1.6 }));
  ball.name = 'Starfall star'; ball.position.set(0, top + .12, -.12); group.add(ball);
  const trail = new THREE.PointLight('#ffd27a', 2.2, 1.1, 1.8); ball.add(trail);
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(W, H), Finishes.glass()); glass.position.set(0, base + H / 2, -.08); group.add(glass);
  const sign = plaque('Starfall', { width: 1.5, height: .4, sub: 'Peg board · twelve rows' }); sign.position.set(0, base + H + .55, -.1); group.add(sign);
  box(group, [W + .1, .06, .5], [0, base + .02, .1], brass);
  stool(group, 0, 1.0, Finishes.velvet('#2b2460'), brass);
  let level = 'bright', litPocket = -1;
  return {
    group, station, kind: 'starfall', ball,
    seat: { dist: 1.05, camDist: 2.6, camY: 1.95, lookY: 1.75 },
    show(view) {
      const v = view || {};
      if ((v.level && v.level !== level) || (v.lit ?? -1) !== litPocket) { level = v.level || level; litPocket = v.lit ?? -1; paintPockets(level, litPocket); }
      if (!v.steps) { ball.position.set(0, top + .12, -.12); return; }
      const p = ballAt(v.steps, v.u);
      ball.position.set(p.x * pegGap, Math.min(top + .06, Math.max(pocketY + .06, top - p.y * rowH - rowH * .5)), -.12);
    },
  };
}

export function buildObservatory(scene, { wall, nero, brass, polished }) {
  const wing = new THREE.Group(); wing.name = 'The Observatory'; scene.add(wing);
  const cx = (WING.minX + WING.maxX) / 2, w = WING.maxX - WING.minX, d = WING.maxZ - WING.minZ;
  box(wing, [w, .18, d], [cx, -.09, 0], Finishes.blackMarble(3, 4));
  const inlay = new THREE.Mesh(new THREE.RingGeometry(2.2, 2.32, 96), new THREE.MeshStandardMaterial({ color: '#d6b062', metalness: .8, roughness: .3 }));
  inlay.rotation.x = -Math.PI / 2; inlay.position.set(cx + .6, .006, 0); wing.add(inlay);
  const rug = new THREE.Mesh(new THREE.CircleGeometry(2.2, 96), Finishes.velvet('#101d44')); rug.rotation.x = -Math.PI / 2; rug.position.set(cx + .6, .004, 0); wing.add(rug);
  const lapis = Finishes.silk('#16254f'); lapis.map.repeat.set(5, 2);
  box(wing, [w, 5.4, .26], [cx, 2.7, WING.minZ], lapis);
  box(wing, [w, 5.4, .26], [cx, 2.7, WING.maxZ], lapis);
  box(wing, [.26, 5.4, d], [WING.maxX, 2.7, 0], lapis);
  const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(w, d), starCeiling());
  ceiling.rotation.x = Math.PI / 2; ceiling.position.set(cx, 5.4, 0); ceiling.name = 'Observatory sky'; wing.add(ceiling);
  for (const side of [-1, 1]) {
    for (const x of [13.6, 17, 20.4]) {
      const z = side * (WING.maxZ - .14);
      box(wing, [2.9, .82, .07], [x, .44, z], nero);
      const panel = sunburstPanel(2.6, 2.6); panel.position.set(x, 2.35, z); panel.rotation.y = side > 0 ? Math.PI : 0; wing.add(panel);
      box(wing, [2.9, .05, .09], [x, 3.72, z], brass);
      const sconce = wallSconce(); sconce.position.set(x + 1.45, 2.8, z); if (side > 0) sconce.rotation.y = Math.PI; wing.add(sconce);
    }
  }
  for (const z of [-6, 6]) {
    const panel = mouldedPanel(4.2, 2.4, '#1a2c5c'); panel.position.set(WING.maxX - .14, 2.35, z); panel.rotation.y = -Math.PI / 2; wing.add(panel);
  }
  const model = orrery(); model.position.set(cx + .6, 3.7, 0); wing.add(model);
  const lights = [];
  for (const [x, z] of [[16.2, -5.3], [16.2, 5.3], [21, 0]]) {
    const spot = new THREE.SpotLight('#ffe1b8', 30, 9, .55, .7, 1.4); spot.position.set(x - .6, 5.2, z); spot.target.position.set(x, 0, z);
    wing.add(spot, spot.target); lights.push(spot);
  }
  const sign = plaque('The Observatory', { width: 4, height: .56, sub: "Specialty games · Hold'em · Craps · Starfall" });
  sign.position.set(WING.minX + .2, 4.45, 0); sign.rotation.y = -Math.PI / 2; wing.add(sign);
  // Brass archway casing from the atrium.
  box(wing, [.42, 3.9, .26], [WING.minX, 1.95, WING.archMinZ - .2], polished);
  box(wing, [.42, 3.9, .26], [WING.minX, 1.95, WING.archMaxZ + .2], polished);
  box(wing, [.42, .26, 6.26], [WING.minX, 3.9, 0], polished);
  void brass;
  return {
    wing, lights,
    stations: { holdem: holdemTable, craps: crapsTable, starfall: starfallBoard },
    update(time) { model.rotation.y = time * .05; model.userData.rings.forEach((r, i) => { r.rotation.y = time * (.25 - i * .07); }); },
  };
}

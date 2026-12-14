import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { canvasTexture } from '../core/assets.js';
import { glowSprite } from '../core/fx.js';

// Shared interior finishes for the Grand casino. Everything here is procedural
// so the casino keeps working offline and without external texture requests.
// Palette: ivory Calacatta and Nero Marquina marble, champagne brass, deep
// lacquer (ink, emerald, sapphire, garnet) and warm 2700-3000 K light.

export const PALETTE = {
  ink: '#0d1016',
  ivory: '#ece6da',
  champagne: '#d7b77a',
  brass: '#c9a467',
  emerald: '#0f4a3d',
  sapphire: '#16325e',
  garnet: '#5d1830',
  warm: '#ffd9a6',
};

function rng(seed) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

function veins(g, w, h, rand, color, count, width, alpha) {
  g.save();
  g.globalAlpha = alpha;
  g.strokeStyle = color;
  g.lineCap = 'round';
  for (let i = 0; i < count; i++) {
    let x = rand() * w, y = rand() * h;
    const heading = rand() * Math.PI * 2;
    g.lineWidth = width * (.35 + rand());
    g.beginPath(); g.moveTo(x, y);
    for (let s = 0; s < 26; s++) {
      const a = heading + Math.sin(s * .45 + i) * .7 + (rand() - .5) * .6;
      x += Math.cos(a) * w * .03; y += Math.sin(a) * h * .03;
      g.lineTo(x, y);
    }
    g.stroke();
  }
  g.restore();
}

function marbleTexture({ base, shade, vein, gold, seed, tile = 0, size = 1024 }) {
  return canvasTexture(size, size, (g, w, h) => {
    const rand = rng(seed);
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 60; i++) {
      const r = (.08 + rand() * .22) * w;
      const grd = g.createRadialGradient(rand() * w, rand() * h, 0, rand() * w, rand() * h, r);
      grd.addColorStop(0, shade); grd.addColorStop(1, 'rgba(0,0,0,0)');
      g.globalAlpha = .14; g.fillStyle = grd; g.fillRect(0, 0, w, h);
    }
    g.globalAlpha = 1;
    g.filter = 'blur(6px)';
    veins(g, w, h, rand, vein, 14, 9, .18);
    g.filter = 'blur(1.2px)';
    veins(g, w, h, rand, vein, 16, 1.4, .3);
    if (gold) veins(g, w, h, rand, gold, 6, 1.2, .42);
    g.filter = 'none';
    if (tile) {
      g.strokeStyle = 'rgba(20,18,16,.35)'; g.lineWidth = 2;
      for (let i = 0; i <= tile; i++) {
        g.beginPath(); g.moveTo(i * w / tile, 0); g.lineTo(i * w / tile, h); g.stroke();
        g.beginPath(); g.moveTo(0, i * h / tile); g.lineTo(w, i * h / tile); g.stroke();
      }
    }
  });
}

const cache = new Map();
function once(key, make) {
  if (!cache.has(key)) cache.set(key, make());
  return cache.get(key);
}

export const Finishes = {
  // Textures share one canvas source; three uploads a source once per image,
  // so repeat variants are cheap. Materials are cached per repeat.
  ivoryMarble(repeatX = 4, repeatY = 4) {
    return once(`ivory-${repeatX}-${repeatY}`, () => {
      const map = once('ivory-map', () => marbleTexture({ base: '#ebe5d9', shade: '#cfc6b6', vein: '#8d8a86', gold: '#b8924c', seed: 11, tile: 2 })).clone();
      map.wrapS = map.wrapT = THREE.RepeatWrapping; map.repeat.set(repeatX, repeatY); map.needsUpdate = true;
      return new THREE.MeshPhysicalMaterial({ map, roughness: .14, metalness: 0, clearcoat: .8, clearcoatRoughness: .08, envMapIntensity: .9 });
    });
  },
  blackMarble(repeatX = 2, repeatY = 2) {
    return once(`nero-${repeatX}-${repeatY}`, () => {
      const map = once('nero-map', () => marbleTexture({ base: '#121315', shade: '#26282c', vein: '#e9e6df', gold: '#a88752', seed: 29, size: 512 })).clone();
      map.wrapS = map.wrapT = THREE.RepeatWrapping; map.repeat.set(repeatX, repeatY); map.needsUpdate = true;
      return new THREE.MeshPhysicalMaterial({ map, roughness: .12, metalness: 0, clearcoat: 1, clearcoatRoughness: .05, envMapIntensity: 1 });
    });
  },
  brass: () => once('brass', () => new THREE.MeshStandardMaterial({ color: PALETTE.brass, metalness: 1, roughness: .3, envMapIntensity: 1.25 })),
  polishedBrass: () => once('polished-brass', () => new THREE.MeshStandardMaterial({ color: '#e0c084', metalness: 1, roughness: .14, envMapIntensity: 1.4 })),
  chrome: () => once('chrome', () => new THREE.MeshStandardMaterial({ color: '#d9dee6', metalness: 1, roughness: .16, envMapIntensity: 1.1 })),
  lacquer(color, roughness = .32) {
    return once('lacquer' + color + roughness, () => new THREE.MeshPhysicalMaterial({ color, metalness: .05, roughness, clearcoat: 1, clearcoatRoughness: .06, envMapIntensity: 1.1 }));
  },
  velvet(color) {
    return once('velvet' + color, () => new THREE.MeshPhysicalMaterial({ color, roughness: .82, metalness: 0, sheen: 1, sheenRoughness: .45, sheenColor: new THREE.Color(color).lerp(new THREE.Color('#ffffff'), .35) }));
  },
  leather(color) {
    return once('leather' + color, () => new THREE.MeshPhysicalMaterial({ color, roughness: .48, metalness: 0, clearcoat: .35, clearcoatRoughness: .4 }));
  },
  glass: () => once('glass', () => new THREE.MeshPhysicalMaterial({ color: '#0b0d12', metalness: 0, roughness: .04, transparent: true, opacity: .16, clearcoat: 1, envMapIntensity: 1.6, depthWrite: false })),
  crystal: () => once('crystal', () => new THREE.MeshPhysicalMaterial({ color: '#fff8ea', metalness: .1, roughness: .02, clearcoat: 1, iridescence: .6, emissive: '#ffe3b8', emissiveIntensity: .35, envMapIntensity: 2 })),
  bulb: () => once('bulb', () => new THREE.MeshBasicMaterial({ color: '#fff0d2', toneMapped: false })),
  carpet() {
    return once('carpet', () => {
      const map = canvasTexture(512, 512, (g, w, h) => {
        g.fillStyle = '#103a32'; g.fillRect(0, 0, w, h);
        const tile = 128;
        for (let y = 0; y < h; y += tile) for (let x = 0; x < w; x += tile) {
          const cx = x + tile / 2, cy = y + tile / 2;
          g.strokeStyle = 'rgba(206,176,112,.38)'; g.lineWidth = 2;
          g.beginPath();
          for (let k = 0; k < 4; k++) {
            const a = k * Math.PI / 2;
            g.moveTo(cx, cy);
            g.quadraticCurveTo(cx + Math.cos(a + .6) * 46, cy + Math.sin(a + .6) * 46, cx + Math.cos(a) * 58, cy + Math.sin(a) * 58);
            g.quadraticCurveTo(cx + Math.cos(a - .6) * 46, cy + Math.sin(a - .6) * 46, cx, cy);
          }
          g.stroke();
          g.fillStyle = 'rgba(236,224,196,.75)';
          g.beginPath(); g.arc(cx, cy, 5, 0, Math.PI * 2); g.fill();
          g.strokeStyle = 'rgba(8,30,26,.8)'; g.lineWidth = 5;
          g.strokeRect(x + 3, y + 3, tile - 6, tile - 6);
        }
      });
      map.wrapS = map.wrapT = THREE.RepeatWrapping; map.repeat.set(3, 9);
      return new THREE.MeshStandardMaterial({ map, roughness: .96, metalness: 0 });
    });
  },
  silk(color = '#d9d1c1') {
    return once('silk' + color, () => {
      const map = canvasTexture(256, 512, (g, w, h) => {
        g.fillStyle = color; g.fillRect(0, 0, w, h);
        g.strokeStyle = 'rgba(215,183,122,.22)'; g.lineWidth = 2;
        for (let y = 0; y < h; y += 128) {
          g.beginPath();
          g.moveTo(w / 2, y + 8);
          g.bezierCurveTo(w * .95, y + 40, w * .95, y + 88, w / 2, y + 120);
          g.bezierCurveTo(w * .05, y + 88, w * .05, y + 40, w / 2, y + 8);
          g.stroke();
        }
        g.fillStyle = 'rgba(0,0,0,.05)';
        for (let x = 0; x < w; x += 3) g.fillRect(x, 0, 1, h);
      });
      map.wrapS = map.wrapT = THREE.RepeatWrapping;
      return new THREE.MeshPhysicalMaterial({ map, roughness: .55, sheen: .6, sheenRoughness: .4, sheenColor: new THREE.Color(color).lerp(new THREE.Color('#d7c7a6'), .45) });
    });
  },
};

// Warm reflection environment: an ink room lit by chandelier-colored panels,
// brass-toned bounce and a soft cool fill, rendered once into a PMREM map.
export function casinoEnvironment(renderer) {
  const env = new THREE.Scene();
  const room = new THREE.Mesh(new THREE.BoxGeometry(20, 8, 20), new THREE.MeshBasicMaterial({ color: '#191a1f', side: THREE.BackSide }));
  env.add(room);
  const panel = (color, intensity, w, h, x, y, z, rx = 0, ry = 0) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(intensity), side: THREE.DoubleSide }));
    m.position.set(x, y, z); m.rotation.set(rx, ry, 0); env.add(m);
  };
  for (const [x, z] of [[-4, -4], [4, -4], [-4, 4], [4, 4], [0, 0]]) panel('#ffd9a6', 6, 2.2, 2.2, x, 3.9, z, Math.PI / 2);
  panel('#ffe7c4', 2.2, 18, .6, 0, 3.2, -9.8);
  panel('#ffe7c4', 2.2, 18, .6, 0, 3.2, 9.8, 0, Math.PI);
  panel('#c8a467', 1.4, 18, 1.2, 0, -3.6, 0, -Math.PI / 2);
  panel('#9fb7d9', .9, .6, 10, -9.8, 1, 0, 0, Math.PI / 2);
  panel('#9fd9c3', .6, .6, 10, 9.8, 1, 0, 0, -Math.PI / 2);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const map = pmrem.fromScene(env, .03).texture;
  pmrem.dispose();
  env.traverse(o => { o.geometry?.dispose(); o.material?.dispose(); });
  return map;
}

function add(parent, mesh, x, y, z) {
  mesh.position.set(x, y, z);
  mesh.castShadow = mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

// Fluted column: a 24-flute shaft with a torus-moulded brass base and capital.
export function flutedColumn(height = 5, radius = .19) {
  const group = new THREE.Group();
  const shaft = new THREE.CylinderGeometry(radius, radius * 1.04, height - .7, 72, 1, true);
  const pos = shaft.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    const a = Math.atan2(z, x);
    const r = Math.hypot(x, z) * (1 - .055 * Math.pow(Math.max(0, Math.cos(a * 24)), 2));
    pos.setXYZ(i, Math.cos(a) * r, pos.getY(i), Math.sin(a) * r);
  }
  shaft.computeVertexNormals();
  add(group, new THREE.Mesh(shaft, Finishes.lacquer('#e9e2d4', .38)), 0, height / 2, 0);
  const brass = Finishes.polishedBrass();
  add(group, new THREE.Mesh(new THREE.CylinderGeometry(radius * 1.7, radius * 1.8, .16, 40), Finishes.blackMarble(1, 1)), 0, .08, 0);
  add(group, new THREE.Mesh(new THREE.TorusGeometry(radius * 1.32, .045, 12, 40), brass), 0, .22, 0).rotation.x = Math.PI / 2;
  add(group, new THREE.Mesh(new THREE.TorusGeometry(radius * 1.18, .03, 10, 40), brass), 0, .3, 0).rotation.x = Math.PI / 2;
  add(group, new THREE.Mesh(new THREE.CylinderGeometry(radius * 1.65, radius * 1.15, .3, 40), brass), 0, height - .2, 0);
  add(group, new THREE.Mesh(new THREE.BoxGeometry(radius * 3.6, .1, radius * 3.6), brass), 0, height - .02, 0);
  return group;
}

// Tiered crystal chandelier: brass hoops with candle arms and instanced drops.
export function crystalChandelier(scale = 1, { light = true } = {}) {
  const group = new THREE.Group(); group.name = 'Crystal chandelier';
  group.scale.setScalar(scale);
  const brass = Finishes.polishedBrass();
  const drop = new THREE.OctahedronGeometry(.05, 0); drop.scale(1, 2.1, 1);
  const tiers = [[1.05, 0, 28], [.74, -.32, 20], [.42, -.62, 14]];
  const total = tiers.reduce((n, t) => n + t[2] * 2, 0) + 22;
  const drops = new THREE.InstancedMesh(drop, Finishes.crystal(), total);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(1, 1, 1), p = new THREE.Vector3();
  let n = 0;
  add(group, new THREE.Mesh(new THREE.CylinderGeometry(.025, .025, 1.1, 8), brass), 0, .55, 0);
  add(group, new THREE.Mesh(new THREE.SphereGeometry(.12, 20, 14), brass), 0, .05, 0);
  const cupGeo = new THREE.CylinderGeometry(.035, .02, .07, 10);
  const bulbGeo = new THREE.SphereGeometry(.03, 10, 8);
  const maxCandles = tiers.reduce((c, t) => c + Math.ceil(t[2] / 4), 0);
  const cups = new THREE.InstancedMesh(cupGeo, brass, maxCandles);
  const bulbsMesh = new THREE.InstancedMesh(bulbGeo, Finishes.bulb(), maxCandles);
  cups.castShadow = false; cups.receiveShadow = false;
  bulbsMesh.castShadow = false; bulbsMesh.receiveShadow = false;
  const bulbScale = new THREE.Vector3(1, 1.6, 1);
  let cn = 0;
  for (const [r, y, count] of tiers) {
    add(group, new THREE.Mesh(new THREE.TorusGeometry(r, .022, 8, 64), brass), 0, y, 0).rotation.x = Math.PI / 2;
    for (let i = 0; i < count; i++) {
      const a = i / count * Math.PI * 2;
      for (const [dy, k] of [[-.12, 1], [-.26, .82]]) {
        p.set(Math.cos(a) * r * k, y + dy, Math.sin(a) * r * k);
        s.setScalar(k);
        drops.setMatrixAt(n++, m.compose(p, q, s));
      }
      if (i % 4 === 0) {
        p.set(Math.cos(a) * r, y + .05, Math.sin(a) * r);
        cups.setMatrixAt(cn, m.compose(p, q, s.setScalar(1)));
        p.set(Math.cos(a) * r, y + .12, Math.sin(a) * r);
        bulbsMesh.setMatrixAt(cn++, m.compose(p, q, bulbScale));
      }
    }
  }
  cups.count = cn; cups.instanceMatrix.needsUpdate = true;
  bulbsMesh.count = cn; bulbsMesh.instanceMatrix.needsUpdate = true;
  group.add(cups, bulbsMesh);
  for (let i = 0; i < 22; i++) {
    p.set(0, -.15 - i * .045, 0); s.setScalar(.7 + (i % 3) * .1);
    drops.setMatrixAt(n++, m.compose(p, q, s));
  }
  drops.count = n;
  drops.instanceMatrix.needsUpdate = true;
  group.add(drops);
  group.add(glowSprite('#ffd9a6', 3.1, .32));
  if (light) {
    const point = new THREE.PointLight('#ffd7a1', 14, 9, 1.7);
    point.position.y = -.4;
    group.add(point);
  }
  group.userData.drops = drops;
  return group;
}

// Alabaster wall sconce on a brass back plate.
export function wallSconce() {
  const group = new THREE.Group();
  const brass = Finishes.polishedBrass();
  add(group, new THREE.Mesh(new THREE.BoxGeometry(.18, .42, .03), brass), 0, 0, 0);
  add(group, new THREE.Mesh(new THREE.CylinderGeometry(.015, .015, .16, 8), brass), 0, -.06, .08).rotation.x = Math.PI / 2;
  const shade = new THREE.Mesh(new THREE.CylinderGeometry(.09, .12, .22, 24, 1, true),
    new THREE.MeshStandardMaterial({ color: '#fff4e2', emissive: '#ffd59c', emissiveIntensity: 1.25, roughness: .6, side: THREE.DoubleSide }));
  add(group, shade, 0, .02, .16);
  const halo = glowSprite('#ffcf8f', 1.2, .34); halo.position.set(0, .05, .2); group.add(halo);
  return group;
}

// Engraved gilt lettering on a black lacquer plaque with a brass frame.
export function plaque(text, { width = 3, height = .6, accent = PALETTE.champagne, sub = '' } = {}) {
  const group = new THREE.Group(); group.name = 'Plaque:' + text;
  const W = 1024, H = Math.round(W * height / width);
  const tex = canvasTexture(W, H, (g, w, h) => {
    const bg = g.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#16181e'); bg.addColorStop(1, '#0b0c10');
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(215,183,122,.55)'; g.lineWidth = 3; g.strokeRect(18, 18, w - 36, h - 36);
    const gold = g.createLinearGradient(0, h * .2, 0, h * .8);
    gold.addColorStop(0, '#fff1cf'); gold.addColorStop(.45, accent); gold.addColorStop(.55, '#a9844a'); gold.addColorStop(1, '#f1d9a4');
    const size = Math.min(h * (sub ? .42 : .5), (w * .86) / Math.max(6, text.length * .62));
    g.font = `500 ${size}px Didot, 'Bodoni MT', 'Playfair Display', Georgia, serif`;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    if ('letterSpacing' in g) g.letterSpacing = `${Math.round(size * .14)}px`;
    g.shadowColor = 'rgba(0,0,0,.8)'; g.shadowOffsetY = 3; g.shadowBlur = 6;
    g.fillStyle = gold; g.fillText(text.toUpperCase(), w / 2, h * (sub ? .43 : .52), w * .9);
    if (sub) {
      g.font = `400 ${size * .34}px 'Segoe UI', system-ui, sans-serif`;
      if ('letterSpacing' in g) g.letterSpacing = `${Math.round(size * .12)}px`;
      g.fillStyle = '#cdbf9f'; g.fillText(sub.toUpperCase(), w / 2, h * .76, w * .8);
    }
  });
  const face = new THREE.Mesh(new THREE.PlaneGeometry(width, height),
    new THREE.MeshStandardMaterial({ map: tex, roughness: .35, metalness: .4, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: .35 }));
  face.position.z = .031;
  group.add(face);
  const brass = Finishes.polishedBrass();
  add(group, new THREE.Mesh(new THREE.BoxGeometry(width + .08, height + .08, .05), brass), 0, 0, 0);
  return group;
}

// Coffered ceiling: lacquered beams with brass inlay over warm recessed coves.
export function cofferedCeiling(width, depth, cell = 2.6, y = 5.4) {
  const group = new THREE.Group(); group.name = 'Coffered ceiling';
  const beam = Finishes.lacquer('#151a24', .4), brass = Finishes.brass();
  const cove = new THREE.MeshBasicMaterial({ color: '#ffe0b3', toneMapped: true });
  const nx = Math.max(1, Math.round(width / cell)), nz = Math.max(1, Math.round(depth / cell));
  const cw = width / nx, cd = depth / nz;
  const slab = new THREE.Mesh(new THREE.BoxGeometry(width, .12, depth), Finishes.lacquer('#161a22', .5));
  slab.position.y = y + .12; group.add(slab);
  const beamsX = new THREE.InstancedMesh(new THREE.BoxGeometry(width, .26, .22), beam, nz + 1);
  const inlayX = new THREE.InstancedMesh(new THREE.BoxGeometry(width, .02, .05), brass, nz + 1);
  const beamsZ = new THREE.InstancedMesh(new THREE.BoxGeometry(.22, .26, depth), beam, nx + 1);
  const inlayZ = new THREE.InstancedMesh(new THREE.BoxGeometry(.05, .02, depth), brass, nx + 1);
  const m = new THREE.Matrix4();
  for (let i = 0; i <= nz; i++) {
    const z = -depth / 2 + i * cd;
    beamsX.setMatrixAt(i, m.makeTranslation(0, y - .07, z));
    inlayX.setMatrixAt(i, m.makeTranslation(0, y - .205, z));
  }
  for (let i = 0; i <= nx; i++) {
    const x = -width / 2 + i * cw;
    beamsZ.setMatrixAt(i, m.makeTranslation(x, y - .07, 0));
    inlayZ.setMatrixAt(i, m.makeTranslation(x, y - .205, 0));
  }
  const coves = new THREE.InstancedMesh(new THREE.PlaneGeometry(cw - .5, cd - .5), cove, nx * nz);
  let k = 0;
  const r = new THREE.Matrix4().makeRotationX(Math.PI / 2);
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
    coves.setMatrixAt(k++, new THREE.Matrix4().makeTranslation(-width / 2 + (i + .5) * cw, y + .055, -depth / 2 + (j + .5) * cd).multiply(r));
  }
  coves.name = 'Ceiling coves';
  for (const mesh of [beamsX, inlayX, beamsZ, inlayZ, coves]) group.add(mesh);
  coves.material.color.multiplyScalar(.13);
  return group;
}

// Velvet rope on a catenary between two brass stanchions.
export function velvetRope(a, b, color = '#0f4a3d') {
  const group = new THREE.Group();
  const brass = Finishes.polishedBrass();
  for (const [x, z] of [a, b]) {
    add(group, new THREE.Mesh(new THREE.CylinderGeometry(.035, .05, .9, 14), brass), x, .45, z);
    add(group, new THREE.Mesh(new THREE.SphereGeometry(.06, 14, 10), brass), x, .93, z);
    add(group, new THREE.Mesh(new THREE.CylinderGeometry(.16, .18, .04, 24), brass), x, .02, z);
  }
  const mid = new THREE.Vector3((a[0] + b[0]) / 2, .58, (a[1] + b[1]) / 2);
  const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(a[0], .86, a[1]), mid, new THREE.Vector3(b[0], .86, b[1]));
  add(group, new THREE.Mesh(new THREE.TubeGeometry(curve, 24, .03, 8), Finishes.velvet(color)), 0, 0, 0);
  return group;
}

// Lacquered wall panel with a raised brass inner moulding (merged brass trim = 1 draw call per panel).
export function mouldedPanel(width, height, color) {
  const group = new THREE.Group();
  const face = new THREE.Mesh(new THREE.BoxGeometry(width, height, .05), Finishes.lacquer(color, .42));
  group.add(face);
  const brass = Finishes.brass();
  const inset = .16, t = .022;
  const trimGeos = [];
  for (const [w, h, x, y] of [
    [width - inset * 2, t, 0, height / 2 - inset], [width - inset * 2, t, 0, -height / 2 + inset],
    [t, height - inset * 2, -width / 2 + inset, 0], [t, height - inset * 2, width / 2 - inset, 0],
  ]) {
    const g = new THREE.BoxGeometry(w, h, .02);
    g.translate(x, y, .035);
    trimGeos.push(g);
  }
  const medallion = new THREE.TorusGeometry(Math.min(width, height) * .16, .012, 8, 48);
  medallion.translate(0, 0, .035);
  trimGeos.push(medallion);
  const diamond = new THREE.TorusGeometry(Math.min(width, height) * .1, .01, 4, 4);
  diamond.translate(0, 0, .035);
  trimGeos.push(diamond);
  const merged = mergeGeometries(trimGeos, false);
  trimGeos.forEach(g => g.dispose());
  if (merged) group.add(new THREE.Mesh(merged, brass));
  return group;
}

// Low preset (phones, software rendering): swap clearcoat, sheen and
// iridescence materials for standard ones so the first frame links far fewer,
// lighter shader programs. Clearcoat is approximated by lower roughness.
const KEEP = ['color', 'map', 'emissive', 'emissiveMap', 'emissiveIntensity', 'roughness', 'metalness', 'transparent',
  'opacity', 'side', 'flatShading', 'depthWrite', 'envMapIntensity', 'normalMap', 'roughnessMap', 'vertexColors', 'name'];
export function simplifyMaterials(root) {
  const swapped = new Map();
  const swap = material => {
    if (!material?.isMeshPhysicalMaterial) return material;
    if (!swapped.has(material)) {
      const lite = new THREE.MeshStandardMaterial();
      for (const key of KEEP) if (material[key] !== undefined) lite[key] = material[key]?.isColor ? material[key].clone() : material[key];
      if (material.clearcoat > .5) lite.roughness = Math.min(lite.roughness, .2);
      if (material.sheen > 0) lite.roughness = Math.max(lite.roughness, .7);
      swapped.set(material, lite);
    }
    return swapped.get(material);
  };
  root.traverse(o => {
    if (!o.material) return;
    o.material = Array.isArray(o.material) ? o.material.map(swap) : swap(o.material);
  });
  return swapped.size;
}

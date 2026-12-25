import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { canvasTexture } from '../core/assets.js';
import { glowSprite } from '../core/fx.js';
import { paintSlotSymbol } from './symbols.js';
import { Finishes } from './interiors.js';
import { EXOTIC_PROFILES, EXOTIC_CHROME, EXOTIC_TOPPERS, EXOTIC_STOOL_VELVET } from './exotic-cabinets.js';

// Each slot keeps its individually measured housing outline (the regression
// compares these), finished in jewel lacquer with metal trim, a chasing bulb
// marquee and a sculpted, animated topper that reacts to spins and wins.
export const cabinetProfiles = {
  fruit: ['#5d1830', 'CHERRY', [[.04, .64], [.37, .73], [.85, .78], [1.22, .77], [1.87, .77], [2.25, .69], [2.50, .49], [2.57, .26]]],
  egypt: ['#14171d', 'SCARAB', [[.04, .86], [.21, .86], [.77, .65], [1.15, .73], [1.84, .74], [2.23, .61], [2.46, .55]]],
  ocean: ['#0f3550', 'SHELL', [[.04, .59], [.43, .61], [.86, .79], [1.27, .88], [1.86, .84], [2.24, .67], [2.45, .41], [2.52, .23]]],
  wild: ['#0f3b2e', 'FERN', [[.04, .87], [.36, .83], [.78, .68], [1.25, .76], [1.81, .82], [2.16, .89], [2.40, .73], [2.54, .48]]],
  cosmic: ['#221d45', 'PLANET', [[.05, .64], [.31, .57], [.80, .67], [1.25, .84], [1.76, .91], [2.14, .83], [2.41, .58], [2.49, .35]]],
  dragon: ['#4a1020', 'DRAGON', [[.05, .73], [.24, .84], [.76, .72], [1.22, .74], [1.91, .76], [2.21, .83], [2.45, .95]]],
  diamond: ['#1d2a3c', 'DIAMOND', [[.04, .76], [.48, .70], [.88, .62], [1.13, .78], [1.79, .91], [2.22, .74], [2.45, .48], [2.58, .23]]],
  neon: ['#18191f', 'SEVEN', [[.05, .83], [.23, .83], [.78, .57], [1.17, .72], [1.93, .76], [2.26, .88], [2.40, .88]]],
  haunt: ['#241833', 'MOON', [[.04, .74], [.31, .68], [.83, .75], [1.18, .75], [1.85, .75], [2.17, .77], [2.48, .62], [2.69, .30], [2.75, .07]]],
  garden: ['#0c3a2c', 'LOTUS', [[.04, .78], [.34, .74], [.80, .68], [1.20, .77], [1.88, .80], [2.24, .68], [2.52, .48], [2.64, .24]]],
  paradise: ['#13444b', 'PALM', [[.04, .72], [.38, .69], [.84, .76], [1.22, .81], [1.84, .79], [2.20, .69], [2.48, .50], [2.58, .30]]],
  sovereign: ['#101c34', 'CHRONO', [[.04, .82], [.28, .78], [.78, .66], [1.18, .74], [1.90, .78], [2.26, .84], [2.48, .64], [2.56, .38]]],
  ...EXOTIC_PROFILES,
};
const CHROME_TRIM = new Set(['diamond', 'cosmic', 'neon', ...EXOTIC_CHROME]);

function fasciaEngraving(g, id, width, height) {
  for (let i = 0; i < 6; i++) {
    const t = i * 11;
    g.beginPath();
    if (id === 'ocean' || id === 'dragon') {
      g.moveTo(27, height * .25 + t * 2);
      g.bezierCurveTo(140, -t * .4, 356, height + t, width - 27, height * .42 + t);
    } else if (id === 'cosmic') {
      g.ellipse(width / 2, height / 2, 98 + t * 2.1, 36 + t * .9, -.31 + i * .09, 0, Math.PI * 2);
    } else if (id === 'haunt') {
      g.moveTo(53 + t, height - 24);
      g.quadraticCurveTo(46 + t, 52 + t, width / 2, 23 + t);
      g.quadraticCurveTo(width - 46 - t, 52 + t, width - 53 - t, height - 24);
    } else if (id === 'wild' || id === 'fruit' || id === 'garden' || id === 'paradise') {
      g.moveTo(29 + t, height - 24);
      g.quadraticCurveTo(width / 2, -47 + t * 2, width - 29 - t, height - 24);
    } else if (id === 'sovereign') {
      g.ellipse(width / 2, height / 2, 72 + t * 2.2, 54 + t * .8, 0, 0, Math.PI * 2);
    } else {
      g.moveTo(27 + t, height - 26);
      g.lineTo(id === 'neon' ? width - 145 + t : width / 2, 31 + t);
      g.lineTo(width - 27 - t, height - 26);
    }
    g.stroke();
  }
}

function mesh(parent, geometry, material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geometry, material);
  m.position.set(x, y, z); m.castShadow = m.receiveShadow = true;
  parent.add(m); return m;
}

function marqueePlate(station, trim) {
  const tex = canvasTexture(768, 225, (g, w, h) => {
    const bg = g.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#15161c'); bg.addColorStop(1, '#07080b');
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    const glow = g.createRadialGradient(w / 2, h / 2, 10, w / 2, h / 2, w * .55);
    glow.addColorStop(0, station.a + '55'); glow.addColorStop(1, 'transparent');
    g.fillStyle = glow; g.fillRect(0, 0, w, h);
    const metal = g.createLinearGradient(0, h * .22, 0, h * .78);
    const light = trim === 'chrome' ? ['#ffffff', '#cfd8e4', '#7f8b9b', '#eef3fa'] : ['#fff3d6', '#d7b77a', '#a07a3c', '#f6e0ad'];
    metal.addColorStop(0, light[0]); metal.addColorStop(.48, light[1]); metal.addColorStop(.54, light[2]); metal.addColorStop(1, light[3]);
    const size = Math.min(88, 675 / (station.title.length * .62));
    g.font = `600 ${size}px Didot, 'Bodoni MT', Georgia, serif`;
    if ('letterSpacing' in g) g.letterSpacing = `${Math.round(size * .06)}px`;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.shadowColor = station.a; g.shadowBlur = 18;
    g.fillStyle = metal; g.fillText(station.title, w / 2, h / 2 + 4, w * .9);
  });
  return new THREE.MeshStandardMaterial({ map: tex, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: .7, roughness: .3, metalness: .2 });
}

// Chasing bulbs around a rounded rectangle.
function bulbRing(width, height, count) {
  const geo = new THREE.SphereGeometry(.022, 10, 8);
  const ring = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false }), count);
  ring.name = 'Marquee bulbs';
  const perimeter = 2 * (width + height);
  const m = new THREE.Matrix4();
  for (let i = 0; i < count; i++) {
    let d = i / count * perimeter, x, y;
    if (d < width) { x = -width / 2 + d; y = height / 2; }
    else if ((d -= width) < height) { x = width / 2; y = height / 2 - d; }
    else if ((d -= height) < width) { x = width / 2 - d; y = -height / 2; }
    else { d -= width; x = -width / 2; y = -height / 2 + d; }
    ring.setMatrixAt(i, m.makeTranslation(x, y, 0));
    ring.setColorAt(i, new THREE.Color('#ffe8c2'));
  }
  return ring;
}

const warm = new THREE.Color('#ffd9a0'), dim = new THREE.Color('#3a2e22'), _c = new THREE.Color();
function chase(ring, time, state, accent) {
  const n = ring.count;
  const spinning = state?.spinning, win = !spinning && state?.win > 0;
  const speed = spinning ? 26 : 7;
  for (let i = 0; i < n; i++) {
    let k;
    if (win) k = Math.sin(time * 14) > 0 ? 1 : .15;
    else k = ((i + time * speed) % 6) < 2 ? 1 : .18;
    _c.copy(dim).lerp(win && i % 2 ? accent : warm, k);
    ring.setColorAt(i, _c);
  }
  ring.instanceColor.needsUpdate = true;
}

// ---- Themed toppers ---------------------------------------------------------

function egyptTopper(group, station, trim) {
  const top = new THREE.Group(); top.position.set(0, 2.5, .05); group.add(top);
  const nero = Finishes.blackMarble(1, 1);
  [[.9, .08, .5], [.74, .08, .42], [.58, .08, .34]].forEach(([w, h, d], i) => mesh(top, new RoundedBoxGeometry(w, h, d, 2, .012), i % 2 ? nero : trim, 0, .04 + i * .08, 0));
  const pyramid = mesh(top, new THREE.ConeGeometry(.34, .44, 4), Finishes.lacquer('#0c0d10', .2), 0, .46, 0); pyramid.rotation.y = Math.PI / 4;
  const cap = mesh(top, new THREE.ConeGeometry(.09, .115, 4), Finishes.polishedBrass(), 0, .73, 0); cap.rotation.y = Math.PI / 4;
  const sun = new THREE.Group(); sun.position.set(0, .5, -.12); top.add(sun);
  mesh(sun, new THREE.CircleGeometry(.3, 48), new THREE.MeshBasicMaterial({ color: '#f6c86b' }));
  const rays = new THREE.InstancedMesh(new THREE.BoxGeometry(.02, .18, .01), Finishes.polishedBrass(), 16);
  for (let i = 0; i < 16; i++) {
    const a = i / 16 * Math.PI * 2;
    rays.setMatrixAt(i, new THREE.Matrix4().makeRotationZ(a - Math.PI / 2).premultiply(new THREE.Matrix4().makeTranslation(Math.cos(a) * .42, Math.sin(a) * .42, 0)));
  }
  sun.add(rays);
  const scarab = new THREE.Group(); scarab.position.set(0, .36, .3); top.add(scarab);
  const shellMat = new THREE.MeshPhysicalMaterial({ color: '#17604f', metalness: .7, roughness: .18, clearcoat: 1, iridescence: .8, iridescenceIOR: 1.6 });
  const body = mesh(scarab, new THREE.SphereGeometry(.11, 24, 16), shellMat); body.scale.set(.85, 1.1, .45);
  mesh(scarab, new THREE.SphereGeometry(.05, 16, 12), Finishes.polishedBrass(), 0, .12, .01).scale.set(1, .8, .6);
  const wingShape = new THREE.Shape();
  wingShape.moveTo(0, 0); wingShape.bezierCurveTo(.12, .12, .32, .1, .38, -.02); wingShape.bezierCurveTo(.26, -.08, .1, -.08, 0, 0);
  const wingGeo = new THREE.ShapeGeometry(wingShape, 10);
  const wingMat = new THREE.MeshStandardMaterial({ color: '#e8c27a', metalness: .9, roughness: .25, side: THREE.DoubleSide });
  const wings = [-1, 1].map(side => {
    const pivot = new THREE.Group(); pivot.position.set(side * .05, .03, .02); pivot.scale.x = side; scarab.add(pivot);
    mesh(pivot, wingGeo, wingMat); return pivot;
  });
  for (const sx of [-1, 1]) {
    const obelisk = mesh(group, new THREE.CylinderGeometry(.06, .11, 2.15, 4), nero, sx * .84, 1.2, .3); obelisk.rotation.y = Math.PI / 4;
    const tip = mesh(group, new THREE.ConeGeometry(.075, .14, 4), Finishes.polishedBrass(), sx * .84, 2.35, .3); tip.rotation.y = Math.PI / 4;
  }
  return (t, active) => {
    sun.rotation.z = t * (active ? 1.4 : .25);
    const flap = Math.sin(t * (active ? 22 : 3)) * (active ? .6 : .18);
    wings.forEach((w, i) => { w.rotation.y = (i ? -1 : 1) * flap; w.rotation.z = .35; });
    scarab.position.y = .36 + Math.sin(t * 1.6) * .025;
  };
}

function oceanTopper(group, station, trim) {
  const top = new THREE.Group(); top.position.set(0, 2.52, .05); group.add(top);
  mesh(top, new THREE.CylinderGeometry(.46, .5, .1, 48), trim, 0, .05, 0);
  mesh(top, new THREE.CylinderGeometry(.44, .44, .02, 48), new THREE.MeshStandardMaterial({ color: '#d9c7a1', roughness: .95 }), 0, .11, 0);
  const dome = mesh(top, new THREE.SphereGeometry(.44, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2),
    new THREE.MeshPhysicalMaterial({ color: '#bfefff', metalness: 0, roughness: .03, transparent: true, opacity: .2, clearcoat: 1, envMapIntensity: 2, depthWrite: false }), 0, .1, 0);
  dome.castShadow = false;
  const water = mesh(top, new THREE.SphereGeometry(.43, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: '#1c6f8c', transparent: true, opacity: .22, depthWrite: false }), 0, .1, 0);
  water.castShadow = false;
  for (const [x, z, h, c] of [[-.22, -.1, .24, '#e2797a'], [-.12, -.2, .17, '#f0a07c'], [.2, -.14, .2, '#d9688a'], [.27, .02, .13, '#f3b28a']]) {
    mesh(top, new THREE.ConeGeometry(.035, h, 6), new THREE.MeshStandardMaterial({ color: c, roughness: .7 }), x, .12 + h / 2, z);
  }
  const clam = new THREE.Group(); clam.position.set(0, .13, .05); top.add(clam);
  const shellMat = new THREE.MeshPhysicalMaterial({ color: '#f2e5d4', roughness: .35, clearcoat: .8, iridescence: .5, side: THREE.DoubleSide });
  mesh(clam, new THREE.SphereGeometry(.11, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2), shellMat).scale.y = -.45;
  const lid = new THREE.Group(); lid.position.z = -.1; clam.add(lid);
  mesh(lid, new THREE.SphereGeometry(.11, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2), shellMat, 0, 0, .1).scale.y = .45;
  mesh(clam, new THREE.SphereGeometry(.045, 24, 16), new THREE.MeshPhysicalMaterial({ color: '#fffaf2', roughness: .05, clearcoat: 1, iridescence: 1, emissive: '#fff0e0', emissiveIntensity: .25 }), 0, .03, 0);
  const fishGeo = new THREE.ConeGeometry(.03, .1, 8); fishGeo.rotateZ(-Math.PI / 2);
  const tailGeo = new THREE.ConeGeometry(.025, .04, 3); tailGeo.rotateZ(Math.PI / 2); tailGeo.translate(-.065, 0, 0);
  const fish = ['#ffb347', '#f3e6c8', '#5ec7e6', '#ffd36e', '#e88aa0'].map((color, i) => {
    const pivot = new THREE.Group(); pivot.position.y = .2 + i * .045; top.add(pivot);
    const f = new THREE.Group(); f.position.x = .2 + (i % 3) * .05; pivot.add(f);
    const material = new THREE.MeshStandardMaterial({ color, metalness: .3, roughness: .35 });
    const b = mesh(f, fishGeo, material); b.scale.set(1, 1, .55); b.rotation.y = Math.PI / 2;
    const tl = mesh(f, tailGeo, material); tl.rotation.y = Math.PI / 2;
    pivot.userData.speed = (.6 + i * .17) * (i % 2 ? 1 : -1);
    return pivot;
  });
  const bubbles = new THREE.InstancedMesh(new THREE.SphereGeometry(.012, 8, 6),
    new THREE.MeshPhysicalMaterial({ color: '#eaffff', transparent: true, opacity: .55, roughness: 0, depthWrite: false }), 14);
  top.add(bubbles);
  const m = new THREE.Matrix4();
  for (const sx of [-1, 1]) {
    const fin = mesh(group, new THREE.ConeGeometry(.2, .85, 3), new THREE.MeshPhysicalMaterial({ color: '#7fd6e8', metalness: .1, roughness: .08, transparent: true, opacity: .55, clearcoat: 1 }), sx * .82, 1.78, .1);
    fin.rotation.z = sx * .42;
  }
  return (t, active) => {
    fish.forEach(p => { p.rotation.y = t * p.userData.speed * (active ? 2.4 : 1); });
    lid.rotation.x = -(.12 + (Math.sin(t * (active ? 4 : .9)) * .5 + .5) * .55);
    for (let i = 0; i < 14; i++) {
      const life = (t * (.18 + (i % 4) * .05) + i / 14) % 1;
      m.makeTranslation(Math.sin(i * 7.3) * .26 + Math.sin(t * 2 + i) * .015, .14 + life * .36, Math.cos(i * 3.1) * .2);
      bubbles.setMatrixAt(i, m);
    }
    bubbles.instanceMatrix.needsUpdate = true;
  };
}

function wildTopper(group, station, trim) {
  const top = new THREE.Group(); top.position.set(0, 2.55, .05); group.add(top);
  mesh(top, new THREE.CylinderGeometry(.34, .4, .12, 6), trim, 0, .06, 0);
  const jade = new THREE.MeshPhysicalMaterial({ color: '#2f8f6a', roughness: .2, clearcoat: 1, metalness: .05, sheen: .3, sheenColor: new THREE.Color('#bff5d9') });
  const mask = mesh(top, new THREE.IcosahedronGeometry(.25, 2), jade, 0, .42, .05); mask.scale.set(.9, 1.15, .5);
  const eyeMat = new THREE.MeshBasicMaterial({ color: '#ffd66b' });
  const eyes = [-1, 1].map(sx => { const e = mesh(top, new THREE.SphereGeometry(.035, 16, 10), eyeMat, sx * .085, .47, .17); e.scale.set(1.5, .7, .5); return e; });
  mesh(top, new THREE.ConeGeometry(.04, .12, 4), Finishes.polishedBrass(), 0, .38, .18).rotation.x = Math.PI / 2;
  for (let i = 0; i < 9; i++) {
    const a = (i - 4) * .26;
    const feather = mesh(top, new THREE.ConeGeometry(.035, .32, 5), i % 2 ? Finishes.polishedBrass() : jade, Math.sin(a) * .3, .62 + Math.cos(a) * .2, 0);
    feather.rotation.z = -a;
  }
  const leaf = new THREE.Shape();
  leaf.moveTo(0, 0); leaf.quadraticCurveTo(.12, .3, 0, .7); leaf.quadraticCurveTo(-.12, .3, 0, 0);
  const leafGeo = new THREE.ShapeGeometry(leaf, 10);
  const leafMat = new THREE.MeshPhysicalMaterial({ color: '#1f6b47', roughness: .45, clearcoat: .6, side: THREE.DoubleSide });
  const fronds = [];
  for (const sx of [-1, 1]) for (let i = 0; i < 4; i++) {
    const pivot = new THREE.Group(); pivot.position.set(sx * .78, 1.75 + i * .14, .38); group.add(pivot);
    mesh(pivot, leafGeo, leafMat);
    pivot.userData = { base: sx * (-.35 - i * .22), phase: i + (sx > 0 ? 1.5 : 0) };
    fronds.push(pivot);
  }
  const petal = new THREE.SphereGeometry(.04, 12, 8); petal.scale(1, .4, 1.8);
  const orchidMat = new THREE.MeshPhysicalMaterial({ color: '#e6b3d2', roughness: .4, sheen: .8, sheenColor: new THREE.Color('#ffffff') });
  for (const sx of [-1, 1]) {
    const orchid = new THREE.Group(); orchid.position.set(sx * .62, 2.32, .42); group.add(orchid);
    for (let k = 0; k < 5; k++) { const p = mesh(orchid, petal, orchidMat); p.rotation.y = k / 5 * Math.PI * 2; p.translateZ(.05); }
    mesh(orchid, new THREE.SphereGeometry(.022, 10, 8), Finishes.polishedBrass());
    orchid.rotation.x = Math.PI / 2.4;
  }
  return (t, active) => {
    fronds.forEach(f => { f.rotation.z = f.userData.base + Math.sin(t * (active ? 4 : 1.2) + f.userData.phase) * .12; });
    const blink = (t % 4) < .12 ? .15 : 1;
    eyes.forEach(e => { e.scale.y = .7 * blink; });
    eyeMat.color.setHSL(.12, 1, active ? .55 + Math.sin(t * 10) * .15 : .6);
  };
}

function cosmicTopper(group, station, trim) {
  const top = new THREE.Group(); top.position.set(0, 2.56, .05); group.add(top);
  mesh(top, new THREE.CylinderGeometry(.08, .22, .3, 24), trim, 0, .15, 0);
  const bands = canvasTexture(512, 256, (g, w, h) => {
    const grd = g.createLinearGradient(0, 0, 0, h);
    ['#2b2364', '#6a58c8', '#c2b2f4', '#4b6fd1', '#1f2a6a', '#8f7ae0', '#2b2364'].forEach((c, i, a) => grd.addColorStop(i / (a.length - 1), c));
    g.fillStyle = grd; g.fillRect(0, 0, w, h);
    g.globalAlpha = .25;
    for (let i = 0; i < 40; i++) { g.fillStyle = i % 2 ? '#ffffff' : '#0b0f2a'; g.fillRect(0, Math.random() * h, w, 1 + Math.random() * 4); }
  });
  const planet = mesh(top, new THREE.SphereGeometry(.28, 40, 24), new THREE.MeshPhysicalMaterial({ map: bands, roughness: .45, clearcoat: .5 }), 0, .55, 0);
  const ringTex = canvasTexture(256, 8, (g, w) => {
    const grd = g.createLinearGradient(0, 0, w, 0);
    grd.addColorStop(0, 'rgba(255,255,255,0)'); grd.addColorStop(.2, 'rgba(214,201,255,.8)'); grd.addColorStop(.5, 'rgba(255,236,200,.5)');
    grd.addColorStop(.75, 'rgba(170,200,255,.8)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grd; g.fillRect(0, 0, w, 8);
  });
  const ringGeo = new THREE.RingGeometry(.36, .58, 64, 1);
  const uv = ringGeo.attributes.uv, pos = ringGeo.attributes.position;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (Math.hypot(pos.getX(i), pos.getY(i)) - .36) / .22, .5);
  const ring = mesh(top, ringGeo, new THREE.MeshBasicMaterial({ map: ringTex, transparent: true, side: THREE.DoubleSide, depthWrite: false }), 0, .55, 0);
  ring.rotation.set(-Math.PI / 2 + .45, 0, .3);
  const moons = [[.48, .045, '#e9e6f6', .9], [.62, .03, '#9fd2ff', -.6], [.7, .025, '#ffd8a8', .45]].map(([r, size, c, speed]) => {
    const pivot = new THREE.Group(); pivot.position.y = .55; pivot.rotation.x = .3; top.add(pivot);
    mesh(pivot, new THREE.SphereGeometry(size, 16, 12), new THREE.MeshStandardMaterial({ color: c, roughness: .6 }), r, 0, 0);
    pivot.userData.speed = speed; return pivot;
  });
  const stars = new THREE.InstancedMesh(new THREE.OctahedronGeometry(.014, 0), new THREE.MeshBasicMaterial({ color: '#ffffff' }), 24);
  for (let i = 0; i < 24; i++) {
    const a = i * 2.39996, r = .55 + (i % 5) * .06;
    stars.setMatrixAt(i, new THREE.Matrix4().makeTranslation(Math.cos(a) * r, .2 + (i * .37 % 1) * .8, Math.sin(a) * r * .4 - .1));
  }
  top.add(stars);
  return (t, active) => {
    planet.rotation.y = t * .4;
    moons.forEach(p => { p.rotation.y = t * p.userData.speed * (active ? 3 : 1); });
    stars.rotation.y = Math.sin(t * .2) * .2;
    stars.material.color.setScalar(.6 + Math.sin(t * (active ? 12 : 3)) * .4);
  };
}

function dragonTopper(group, station, trim) {
  const top = new THREE.Group(); top.position.set(0, 2.6, .05); group.add(top);
  mesh(top, new THREE.CylinderGeometry(.3, .36, .1, 8), trim, 0, .05, 0);
  const pearlMat = new THREE.MeshPhysicalMaterial({ color: '#fff3e6', roughness: .05, clearcoat: 1, iridescence: 1, emissive: '#ff9f6b', emissiveIntensity: .4 });
  const pearl = mesh(top, new THREE.SphereGeometry(.13, 32, 20), pearlMat, 0, .45, 0);
  const pts = [];
  for (let i = 0; i <= 60; i++) {
    const u = i / 60, a = u * Math.PI * 3.6;
    pts.push(new THREE.Vector3(Math.cos(a) * (.28 - u * .06), .14 + u * .52, Math.sin(a) * (.28 - u * .06)));
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  const tube = new THREE.TubeGeometry(curve, 160, .055, 12, false);
  const p = tube.attributes.position, centre = new THREE.Vector3(), v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    const ringIndex = Math.floor(i / 13), u = ringIndex / 160;
    curve.getPointAt(Math.min(1, u), centre);
    v.fromBufferAttribute(p, i).sub(centre).multiplyScalar(.35 + .65 * Math.sin(Math.min(1, u * 1.15) * Math.PI * .85 + .25));
    p.setXYZ(i, centre.x + v.x, centre.y + v.y, centre.z + v.z);
  }
  tube.computeVertexNormals();
  const coil = new THREE.Group(); top.add(coil);
  const scale = new THREE.MeshPhysicalMaterial({ color: '#7a1626', metalness: .55, roughness: .28, clearcoat: 1, clearcoatRoughness: .1 });
  mesh(coil, tube, scale);
  const spines = new THREE.InstancedMesh(new THREE.ConeGeometry(.018, .07, 5), Finishes.polishedBrass(), 30);
  const up = new THREE.Vector3(0, 1, 0), q = new THREE.Quaternion(), tangent = new THREE.Vector3(), out = new THREE.Vector3();
  for (let i = 0; i < 30; i++) {
    const u = .05 + i / 30 * .88;
    curve.getPointAt(u, centre); curve.getTangentAt(u, tangent);
    out.set(centre.x, 0, centre.z).normalize().cross(tangent).normalize().multiplyScalar(-1);
    if (out.y < 0) out.negate();
    q.setFromUnitVectors(up, out.lerp(up, .5).normalize());
    spines.setMatrixAt(i, new THREE.Matrix4().compose(centre.clone().addScaledVector(out, .04), q, new THREE.Vector3(1, 1, 1)));
  }
  coil.add(spines);
  const head = new THREE.Group(); curve.getPointAt(1, centre); head.position.copy(centre); coil.add(head);
  curve.getTangentAt(1, tangent); head.lookAt(centre.clone().add(tangent));
  const skull = mesh(head, new THREE.SphereGeometry(.07, 20, 14), scale); skull.scale.set(1, .8, 1.3);
  mesh(head, new THREE.ConeGeometry(.045, .12, 10), scale, 0, -.01, .1).rotation.x = Math.PI / 2;
  for (const sx of [-1, 1]) {
    const horn = mesh(head, new THREE.ConeGeometry(.014, .12, 6), Finishes.polishedBrass(), sx * .04, .06, -.05); horn.rotation.x = -.9;
    mesh(head, new THREE.SphereGeometry(.013, 8, 6), new THREE.MeshBasicMaterial({ color: '#ffcf5a' }), sx * .04, .025, .06);
  }
  const eggs = [-1, 1].map(sx => {
    mesh(group, new THREE.CylinderGeometry(.08, .05, .06, 16), trim, sx * .79, 1.93, .45);
    const egg = mesh(group, new THREE.SphereGeometry(.09, 24, 16), new THREE.MeshPhysicalMaterial({ color: sx < 0 ? '#9f2a3a' : '#3d2a6e', metalness: .4, roughness: .2, clearcoat: 1, iridescence: .7 }), sx * .79, 2.06, .45);
    egg.scale.y = 1.3; return egg;
  });
  return (t, active) => {
    coil.rotation.y = t * (active ? 1.6 : .35);
    head.rotation.z = Math.sin(t * 2) * .15;
    pearlMat.emissiveIntensity = active ? .6 + Math.sin(t * 12) * .35 : .3 + Math.sin(t * 1.5) * .1;
    eggs.forEach((e, i) => { e.rotation.z = Math.sin(t * (active ? 9 : 1.4) + i) * (active ? .2 : .05); });
  };
}

function diamondTopper(group, station, trim) {
  const top = new THREE.Group(); top.position.set(0, 2.55, .05); group.add(top);
  mesh(top, new THREE.CylinderGeometry(.16, .3, .14, 8), trim, 0, .07, 0);
  for (let i = 0; i < 6; i++) {
    const a = i / 6 * Math.PI * 2;
    const prong = mesh(top, new THREE.CylinderGeometry(.01, .014, .26, 6), trim, Math.cos(a) * .17, .24, Math.sin(a) * .17);
    prong.rotation.set(Math.sin(a) * .35, 0, -Math.cos(a) * .35);
  }
  const profile = [new THREE.Vector2(0, -.22), new THREE.Vector2(.31, .06), new THREE.Vector2(.33, .09), new THREE.Vector2(.21, .2), new THREE.Vector2(0, .2)];
  const gem = mesh(top, new THREE.LatheGeometry(profile, 16), new THREE.MeshPhysicalMaterial({
    color: '#eef8ff', metalness: .25, roughness: 0, clearcoat: 1, iridescence: 1, iridescenceIOR: 2.2, envMapIntensity: 3.2, flatShading: true,
  }), 0, .56, 0);
  const sparkles = [0, 1, 2, 3, 4, 5].map(i => {
    const s = glowSprite(i % 2 ? '#dff6ff' : '#ffffff', .18, .9);
    const a = i * 1.7; s.position.set(Math.cos(a) * .28, .45 + (i % 3) * .14, Math.sin(a) * .18 + .1); top.add(s); return s;
  });
  const gems = [[-.79, 2.25, .15], [.79, 2.25, .15], [-.79, 1.7, .1], [.79, 1.7, .1]].map(([x, y, r]) => {
    const g = mesh(group, new THREE.OctahedronGeometry(r), new THREE.MeshPhysicalMaterial({ color: '#cfe8ff', metalness: .3, roughness: .03, clearcoat: 1, iridescence: .8, flatShading: true }), x, y, .45);
    return g;
  });
  return (t, active) => {
    gem.rotation.y = t * (active ? 2.2 : .45);
    sparkles.forEach((s, i) => { const k = Math.max(0, Math.sin(t * (active ? 9 : 2.4) + i * 1.3)); s.scale.setScalar(.04 + k * .22); });
    gems.forEach((g, i) => { g.rotation.y = t * .6 + i; });
  };
}

function fruitTopper(group, station, trim) {
  const top = new THREE.Group(); top.position.set(0, 2.6, .05); group.add(top);
  mesh(top, new THREE.CylinderGeometry(.26, .32, .1, 32), trim, 0, .05, 0);
  const stem = new THREE.Group(); stem.position.y = .78; top.add(stem);
  const leafShape = new THREE.Shape(); leafShape.moveTo(0, 0); leafShape.quadraticCurveTo(.12, .08, .26, 0); leafShape.quadraticCurveTo(.12, -.08, 0, 0);
  mesh(stem, new THREE.ShapeGeometry(leafShape, 8), new THREE.MeshStandardMaterial({ color: '#d7b77a', metalness: 1, roughness: .25, side: THREE.DoubleSide }), 0, .02, 0).rotation.z = .4;
  const cherryMat = new THREE.MeshPhysicalMaterial({ color: '#a3122b', roughness: .12, clearcoat: 1, clearcoatRoughness: .05 });
  const cherries = [-1, 0, 1].map(i => {
    const pivot = new THREE.Group(); pivot.rotation.z = i * .32; stem.add(pivot);
    const path = new THREE.QuadraticBezierCurve3(new THREE.Vector3(0, 0, 0), new THREE.Vector3(i * .06, -.12, .02), new THREE.Vector3(i * .02, -.42, 0));
    mesh(pivot, new THREE.TubeGeometry(path, 12, .008, 6), Finishes.polishedBrass());
    mesh(pivot, new THREE.SphereGeometry(.1, 28, 18), cherryMat, i * .02, -.5, 0);
    return pivot;
  });
  for (const sx of [-1, 1]) mesh(group, new THREE.CylinderGeometry(.045, .05, 2.1, 16), trim, sx * .74, 1.24, .4);
  return (t, active) => {
    cherries.forEach((c, i) => { c.rotation.z = (i - 1) * .32 + Math.sin(t * (active ? 7 : 1.5) + i) * (active ? .2 : .06); });
  };
}

function sevenShape() {
  const s = new THREE.Shape();
  s.moveTo(-.12, .15); s.lineTo(.13, .15); s.lineTo(.13, .1); s.lineTo(-.01, -.16); s.lineTo(-.07, -.16); s.lineTo(.06, .09); s.lineTo(-.12, .09); s.closePath();
  return s;
}

function sevensTopper(group, station, trim) {
  const top = new THREE.Group(); top.position.set(0, 2.5, .05); group.add(top);
  mesh(top, new RoundedBoxGeometry(1, .1, .4, 2, .03), trim, 0, .05, 0);
  const geo = new THREE.ExtrudeGeometry(sevenShape(), { depth: .06, bevelEnabled: true, bevelThickness: .015, bevelSize: .012, bevelSegments: 3 });
  geo.center();
  const ruby = new THREE.MeshPhysicalMaterial({ color: '#b3122e', metalness: .2, roughness: .08, clearcoat: 1, iridescence: .3 });
  const sevens = [-1, 0, 1].map(i => { const s = mesh(top, geo, ruby, i * .3, .32, 0); s.scale.setScalar(1.25); return s; });
  for (const sx of [-1, 1]) {
    const wing = mesh(group, new RoundedBoxGeometry(.1, 1.6, .14, 2, .03), trim, sx * .86, 1.42, .13); wing.rotation.z = sx * .2;
  }
  return (t, active) => {
    sevens.forEach((s, i) => { s.rotation.y = active ? t * 6 + i : Math.sin(t * .8 + i * .9) * .5; s.position.y = .32 + Math.sin(t * 2 + i) * .02; });
  };
}

function hauntTopper(group, station, trim) {
  const top = new THREE.Group(); top.position.set(0, 2.42, .45); group.add(top);
  const arch = new THREE.Shape();
  arch.moveTo(-.55, 0); arch.lineTo(-.55, .35); arch.quadraticCurveTo(-.5, .8, 0, 1); arch.quadraticCurveTo(.5, .8, .55, .35); arch.lineTo(.55, 0);
  arch.lineTo(.47, 0); arch.lineTo(.47, .35); arch.quadraticCurveTo(.42, .72, 0, .9); arch.quadraticCurveTo(-.42, .72, -.47, .35); arch.lineTo(-.47, 0); arch.closePath();
  mesh(top, new THREE.ExtrudeGeometry(arch, { depth: .06, bevelEnabled: true, bevelThickness: .01, bevelSize: .01, bevelSegments: 2 }), trim, 0, 0, -.05);
  const moonTex = canvasTexture(256, 256, (g, w, h) => {
    const grd = g.createRadialGradient(w * .45, h * .42, 8, w / 2, h / 2, w / 2);
    grd.addColorStop(0, '#fffbea'); grd.addColorStop(.7, '#e9dcb5'); grd.addColorStop(1, '#b9a77d');
    g.fillStyle = grd; g.beginPath(); g.arc(w / 2, h / 2, w / 2 - 2, 0, Math.PI * 2); g.fill();
    g.fillStyle = 'rgba(120,100,70,.25)';
    for (const [x, y, r] of [[90, 100, 18], [160, 150, 26], [120, 180, 12], [170, 80, 10]]) { g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); }
  });
  const moon = mesh(top, new THREE.CircleGeometry(.26, 48), new THREE.MeshBasicMaterial({ map: moonTex, transparent: true }), 0, .56, -.06);
  const tracery = mesh(top, new THREE.TorusGeometry(.3, .012, 8, 48), trim, 0, .56, -.02);
  for (let i = 0; i < 6; i++) { const bar = mesh(top, new THREE.BoxGeometry(.008, .6, .008), trim, 0, .56, -.02); bar.rotation.z = i / 6 * Math.PI; }
  tracery.castShadow = false;
  const flames = [-1, 1].map(sx => {
    mesh(top, new THREE.CylinderGeometry(.03, .03, .2, 12), new THREE.MeshStandardMaterial({ color: '#efe6d0', roughness: .7 }), sx * .66, .1, 0);
    const f = glowSprite('#ffb35d', .26, .8); f.position.set(sx * .66, .25, 0); top.add(f); return f;
  });
  const batWing = new THREE.Shape(); batWing.moveTo(0, 0); batWing.lineTo(.08, .03); batWing.lineTo(.1, -.01); batWing.lineTo(.07, -.02); batWing.lineTo(.05, -.04); batWing.lineTo(0, -.01);
  const batGeo = new THREE.ShapeGeometry(batWing);
  const batMat = new THREE.MeshStandardMaterial({ color: '#16121f', roughness: .6, side: THREE.DoubleSide });
  const bats = [0, 1, 2].map(i => {
    const pivot = new THREE.Group(); pivot.position.set(0, .6 + i * .08, -.1); top.add(pivot);
    const bat = new THREE.Group(); bat.position.x = .45 + i * .08; pivot.add(bat);
    const wings = [-1, 1].map(sx => { const w = new THREE.Group(); w.scale.x = sx; bat.add(w); mesh(w, batGeo, batMat); return w; });
    pivot.userData = { speed: .7 + i * .25, wings };
    return pivot;
  });
  return (t, active) => {
    flames.forEach((f, i) => { const k = .2 + Math.sin(t * 17 + i * 3) * .03 + Math.sin(t * 7.3 + i) * .03; f.scale.set(k, k * 1.5, 1); });
    bats.forEach((b, i) => {
      b.rotation.y = t * b.userData.speed * (active ? 2.5 : 1) + i * 2;
      const flap = Math.sin(t * 18 + i) * .9; b.userData.wings.forEach((w, k) => { w.rotation.y = (k ? -1 : 1) * flap; });
    });
    moon.material.color.setScalar(active ? 1.15 + Math.sin(t * 6) * .1 : 1);
  };
}

function gardenTopper(group, station, trim) {
  const top = new THREE.Group(); top.position.set(0, 2.58, .04); group.add(top);
  mesh(top, new THREE.CylinderGeometry(.38, .44, .1, 24), trim, 0, .05, 0);
  const domeMat = new THREE.MeshPhysicalMaterial({ color: '#c8f2e0', roughness: .08, metalness: .05, transparent: true, opacity: .34, clearcoat: 1 });
  mesh(top, new THREE.SphereGeometry(.42, 24, 16, 0, Math.PI * 2, 0, Math.PI * .58), domeMat, 0, .12, 0).castShadow = false;
  for (let i = 0; i < 6; i++) {
    const a = i / 6 * Math.PI * 2;
    const rib = mesh(top, new THREE.TorusGeometry(.42, .012, 6, 20, Math.PI * .58), trim, 0, .12, 0);
    rib.rotation.set(0, a, 0);
  }
  const lotusMat = new THREE.MeshPhysicalMaterial({ color: '#38c790', roughness: .22, clearcoat: .8, metalness: .15 });
  const petals = [];
  for (let i = 0; i < 8; i++) {
    const a = i / 8 * Math.PI * 2;
    const p = mesh(top, new THREE.ConeGeometry(.07, .24, 5), i % 2 ? lotusMat : Finishes.polishedBrass(), Math.cos(a) * .12, .22, Math.sin(a) * .12);
    p.rotation.set(Math.sin(a) * .65, 0, -Math.cos(a) * .65);
    petals.push(p);
  }
  const gem = mesh(top, new THREE.OctahedronGeometry(.09, 0), new THREE.MeshPhysicalMaterial({ color: '#6ef5c2', emissive: '#1e8c66', emissiveIntensity: .55, roughness: .1, clearcoat: 1 }), 0, .34, 0);
  const finial = mesh(top, new THREE.OctahedronGeometry(.06, 0), trim, 0, .62, 0);
  const fireflies = [0, 1, 2, 3].map(i => {
    const f = glowSprite('#f5df88', .18, .75);
    f.userData = { angle: i * Math.PI * .5, radius: .24 + (i % 2) * .08, y: .22 + (i % 3) * .08 };
    top.add(f); return f;
  });
  return (t, active) => {
    gem.rotation.y = t * (active ? 2.6 : .8);
    finial.rotation.y = -t * .6;
    fireflies.forEach((f, i) => {
      const a = f.userData.angle + t * (active ? 2.2 : .8) + i * .3;
      f.position.set(Math.cos(a) * f.userData.radius, f.userData.y + Math.sin(t * 2.5 + i) * .05, Math.sin(a) * f.userData.radius);
    });
  };
}

function paradiseTopper(group, station, trim) {
  const top = new THREE.Group(); top.position.set(0, 2.56, .04); group.add(top);
  mesh(top, new THREE.CylinderGeometry(.32, .42, .12, 20), trim, 0, .06, 0);
  const sunMat = new THREE.MeshPhysicalMaterial({ color: '#f6d184', emissive: '#c88c28', emissiveIntensity: .45, metalness: .65, roughness: .22 });
  const pearl = mesh(top, new THREE.SphereGeometry(.2, 28, 18), new THREE.MeshPhysicalMaterial({ color: '#45d4ce', emissive: '#117c7a', emissiveIntensity: .45, roughness: .12, clearcoat: 1 }), 0, .42, 0);
  const halo = mesh(top, new THREE.TorusGeometry(.32, .02, 10, 48), sunMat, 0, .42, 0);
  const rays = [];
  for (let i = 0; i < 12; i++) {
    const a = i / 12 * Math.PI * 2;
    const ray = mesh(top, new THREE.ConeGeometry(.028, .18, 6), i % 2 ? sunMat : trim, Math.cos(a) * .42, .42 + Math.sin(a) * .42, 0);
    ray.rotation.z = a - Math.PI / 2;
    rays.push(ray);
  }
  const leaf = new THREE.Shape();
  leaf.moveTo(0, 0); leaf.quadraticCurveTo(.1, .28, 0, .62); leaf.quadraticCurveTo(-.1, .28, 0, 0);
  const leafGeo = new THREE.ShapeGeometry(leaf, 8);
  const leafMat = new THREE.MeshPhysicalMaterial({ color: '#2b9c84', roughness: .35, clearcoat: .6, metalness: .2, side: THREE.DoubleSide });
  const fronds = [];
  for (const sx of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const p = new THREE.Group(); p.position.set(sx * .52, .12, -.04); top.add(p);
      mesh(p, leafGeo, leafMat);
      p.userData = { base: sx * (-.48 - i * .26), phase: i + (sx > 0 ? 1.4 : 0) };
      fronds.push(p);
    }
  }
  return (t, active) => {
    halo.rotation.z = t * (active ? 1.6 : .35);
    pearl.scale.setScalar(1 + Math.sin(t * (active ? 6 : 2)) * .05);
    fronds.forEach(f => { f.rotation.z = f.userData.base + Math.sin(t * (active ? 3.6 : 1.1) + f.userData.phase) * .08; });
  };
}

function sovereignTopper(group, station, trim) {
  const top = new THREE.Group(); top.position.set(0, 2.55, .04); group.add(top);
  mesh(top, new THREE.CylinderGeometry(.36, .46, .12, 32), Finishes.lacquer('#0e172a', .2), 0, .06, 0);
  const sapphire = new THREE.MeshPhysicalMaterial({ color: '#4f82e6', emissive: '#1e3c82', emissiveIntensity: .55, roughness: .1, metalness: .2, clearcoat: 1 });
  const core = mesh(top, new THREE.OctahedronGeometry(.14, 0), sapphire, 0, .5, 0);
  const outer = mesh(top, new THREE.TorusGeometry(.4, .024, 12, 64), trim, 0, .5, 0);
  const mid = mesh(top, new THREE.TorusGeometry(.3, .018, 10, 48), Finishes.chrome(), 0, .5, 0);
  const inner = mesh(top, new THREE.TorusGeometry(.21, .014, 8, 36), trim, 0, .5, 0);
  for (let i = 0; i < 12; i++) {
    const a = i / 12 * Math.PI * 2;
    mesh(outer, new THREE.BoxGeometry(.02, .055, .03), trim, Math.cos(a) * .4, Math.sin(a) * .4, 0).rotation.z = a + Math.PI / 2;
  }
  return (t, active) => {
    const sp = active ? 2.4 : .65;
    outer.rotation.y = t * sp * .45;
    mid.rotation.x = t * sp * .75;
    mid.rotation.z = t * sp * .3;
    inner.rotation.y = -t * sp * 1.1;
    core.rotation.y = t * sp * 1.4;
    core.rotation.x = Math.sin(t * 1.3) * .35;
  };
}

const TOPPERS = { egypt: egyptTopper, ocean: oceanTopper, wild: wildTopper, cosmic: cosmicTopper, dragon: dragonTopper, diamond: diamondTopper, fruit: fruitTopper, neon: sevensTopper, haunt: hauntTopper, garden: gardenTopper, paradise: paradiseTopper, sovereign: sovereignTopper, ...EXOTIC_TOPPERS };

export function display() {
  const canvas = document.createElement('canvas'); canvas.width = 512; canvas.height = 320;
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(1.15, .72), new THREE.MeshBasicMaterial({ map: texture, toneMapped: false }));
  screen.position.set(0, 1.42, .536);
  return { canvas, texture, screen };
}

export function slotCabinet(station) {
  const group = new THREE.Group(); group.name = 'slot:' + station.id;
  const [finish, motif, shoulders] = cabinetProfiles[station.id];
  const trimKind = CHROME_TRIM.has(station.id) ? 'chrome' : 'brass';
  const trim = trimKind === 'chrome' ? Finishes.chrome() : Finishes.polishedBrass();
  const lacquer = Finishes.lacquer(finish, .22);
  const accentLacquer = new THREE.MeshPhysicalMaterial({ color: station.a, metalness: .35, roughness: .22, clearcoat: 1, clearcoatRoughness: .05 });
  const shell = (dimensions, at, material, radius) => {
    const m = new THREE.Mesh(new RoundedBoxGeometry(...dimensions, 3, radius), material);
    m.position.set(...at); m.castShadow = m.receiveShadow = true;
    group.add(m); return m;
  };
  const outline = new THREE.Shape();
  const [bottom, baseWidth] = shoulders[0];
  outline.moveTo(-baseWidth, bottom);
  outline.lineTo(baseWidth, bottom);
  for (const [side, points] of [[1, shoulders.slice(1)], [-1, [...shoulders].reverse()]]) {
    for (const [height, halfWidth] of points) outline.lineTo(halfWidth * side, height);
  }
  outline.closePath();
  const housing = new THREE.Mesh(new THREE.ExtrudeGeometry(outline, {
    depth: .79, bevelEnabled: true, bevelThickness: .045, bevelSize: .042, bevelSegments: 4,
  }), lacquer);
  housing.name = 'Cabinet housing';
  housing.position.z = -.42;
  housing.castShadow = housing.receiveShadow = true;
  group.add(housing);
  // Marble plinth with a metal kick plate.
  shell([baseWidth * 2 + .14, .1, 1.0], [0, .05, 0], Finishes.blackMarble(1, 1), .02);
  shell([baseWidth * 2 + .06, .05, .02], [0, .13, .48], trim, .008);
  // Screen surround: metal bezel, black glass and a reflective glass front.
  shell([1.35, .96, .09], [0, 1.42, .447], trim, .03);
  shell([1.27, .89, .06], [0, 1.42, .49], Finishes.lacquer('#07080b', .1), .028);
  const front = new THREE.Mesh(new THREE.PlaneGeometry(1.17, .74), Finishes.glass());
  front.position.set(0, 1.42, .545); front.renderOrder = 2; group.add(front);
  // Angled button deck with metal-ringed, backlit buttons.
  shell([1.37, .105, .26], [0, .926, .48], accentLacquer, .045);
  shell([1.39, .02, .28], [0, .985, .48], trim, .008);
  const fascia = canvasTexture(512, 276, (g, w, h) => {
    const shade = g.createLinearGradient(0, 0, w, h);
    shade.addColorStop(0, finish); shade.addColorStop(1, '#08090c');
    g.fillStyle = shade; g.fillRect(0, 0, w, h);
    g.strokeStyle = trimKind === 'chrome' ? '#d5dde8' : '#d7b77a'; g.lineWidth = 3;
    g.strokeRect(12, 12, w - 24, h - 24); g.strokeRect(20, 20, w - 40, h - 40);
    g.globalAlpha = .3; fasciaEngraving(g, station.id, w, h); g.globalAlpha = 1;
    paintSlotSymbol(g, motif, w / 2, h / 2, 112);
  });
  shell([1.10, .58, .076], [0, .492, .434], lacquer, .026);
  const emblem = new THREE.Mesh(new THREE.PlaneGeometry(1.04, .52), new THREE.MeshPhysicalMaterial({ map: fascia, roughness: .25, metalness: .2, clearcoat: 1 }));
  emblem.position.set(0, .492, .476); group.add(emblem);
  for (const sx of [-1, 1]) {
    const edgePath = new THREE.CurvePath();
    for (let i = 1; i < shoulders.length; i++) {
      const [[y0, x0], [y1, x1]] = shoulders.slice(i - 1, i + 1);
      edgePath.add(new THREE.LineCurve3(new THREE.Vector3(sx * x0, y0, .424), new THREE.Vector3(sx * x1, y1, .424)));
    }
    group.add(new THREE.Mesh(new THREE.TubeGeometry(edgePath, 48, .02, 8, false), trim));
  }
  // Marquee with chasing bulbs.
  const marquee = new THREE.Mesh(new THREE.PlaneGeometry(1.3, .32), marqueePlate(station, trimKind));
  marquee.position.set(0, 2.2, .5); group.add(marquee);
  shell([1.42, .44, .04], [0, 2.2, .465], trim, .015);
  const bulbs = bulbRing(1.36, .38, 34); bulbs.position.set(0, 2.2, .51); group.add(bulbs);
  const { canvas, texture, screen } = display(station); group.add(screen);
  // Card reader, bill validator and the button bank.
  shell([.16, .1, .05], [-.52, 1.12, .42], trim, .01);
  shell([.18, .12, .06], [.52, 1.12, .42], trim, .012);
  mesh(group, new THREE.BoxGeometry(.12, .01, .01), new THREE.MeshBasicMaterial({ color: '#7fe0b0' }), .52, 1.12, .455);
  const controls = new THREE.Group(); controls.position.set(0, .83, .57); group.add(controls);
  for (let i = 0; i < 3; i++) {
    const main = i === 1;
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(main ? .1 : .075, main ? .1 : .075, .025, 32), trim);
    ring.rotation.x = Math.PI / 2; ring.position.x = (i - 1) * .29; controls.add(ring);
    const btn = new THREE.Mesh(new THREE.CylinderGeometry(main ? .078 : .058, main ? .078 : .058, .045, 32),
      new THREE.MeshPhysicalMaterial({ color: main ? '#c2203a' : '#f3e6c8', emissive: main ? '#ff5a6a' : '#ffd9a0', emissiveIntensity: .45, roughness: .15, clearcoat: 1 }));
    btn.rotation.x = Math.PI / 2; btn.position.set((i - 1) * .29, 0, .025); controls.add(btn);
  }
  const animateTopper = (TOPPERS[station.id] || fruitTopper)(group, station, trim);
  // Tufted velvet stool with a metal column and foot ring.
  const velvet = Finishes.velvet(EXOTIC_STOOL_VELVET[station.id] || (station.id === 'dragon' || station.id === 'fruit' ? '#5d1830' : station.id === 'ocean' || station.id === 'diamond' || station.id === 'sovereign' ? '#16325e' : station.id === 'haunt' || station.id === 'cosmic' ? '#33224f' : station.id === 'paradise' ? '#104a4f' : '#123f36'));
  const seat = mesh(group, new THREE.CylinderGeometry(.27, .25, .13, 32), velvet, 0, .54, 1.2);
  const tufts = new THREE.InstancedMesh(new THREE.SphereGeometry(.012, 8, 6), trim, 7);
  for (let i = 0; i < 7; i++) { const a = i / 6 * Math.PI * 2; tufts.setMatrixAt(i, new THREE.Matrix4().makeTranslation(i === 6 ? 0 : Math.cos(a) * .15, .61, 1.2 + (i === 6 ? 0 : Math.sin(a) * .15))); }
  group.add(tufts);
  const back = mesh(group, new THREE.CylinderGeometry(.28, .28, .3, 32, 1, true, -Math.PI * .32, Math.PI * .64), velvet, 0, .78, 1.2);
  velvet.side = THREE.DoubleSide;
  mesh(group, new THREE.TorusGeometry(.27, .014, 8, 40), trim, 0, .475, 1.2).rotation.x = Math.PI / 2;
  mesh(group, new THREE.CylinderGeometry(.045, .055, .46, 16), trim, 0, .25, 1.21);
  mesh(group, new THREE.TorusGeometry(.18, .012, 8, 32), trim, 0, .24, 1.21).rotation.x = Math.PI / 2;
  mesh(group, new THREE.CylinderGeometry(.25, .28, .035, 32), trim, 0, .018, 1.19);
  seat.name = 'Slot stool';
  // Chrome lever with a ruby knob.
  const leverArm = new THREE.Mesh(new THREE.CylinderGeometry(.026, .03, .72, 14), Finishes.chrome());
  leverArm.position.set(.84, 1.38, .18); leverArm.rotation.x = .22; group.add(leverArm);
  mesh(group, new THREE.CylinderGeometry(.07, .07, .12, 20), trim, .84, 1.06, .18).rotation.z = Math.PI / 2;
  const leverBall = new THREE.Mesh(new THREE.SphereGeometry(.085, 24, 16), new THREE.MeshPhysicalMaterial({ color: '#b3122e', roughness: .08, clearcoat: 1 }));
  leverBall.position.set(.84, 1.74, .26); group.add(leverBall);
  const accent = new THREE.Color(station.a);
  const animate = (time, state) => {
    const active = !!(state?.spinning || (state?.win > 0));
    animateTopper(time, active);
    chase(bulbs, time, state, accent);
    marquee.material.emissiveIntensity = state?.win > 0 && !state.spinning ? .9 + Math.sin(time * 14) * .25 : .7;
  };
  return { group, station, canvas, texture, displayState: null, kind: 'slot', leverArm, leverBall, animate, bulbs };
}

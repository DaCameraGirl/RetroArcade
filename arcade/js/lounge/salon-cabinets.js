// Grand Salon cabinets: three original silhouettes, separate from the nine classic cabinets in
// cabinets.js (which stay exactly as they are). Each has a large display shaped to its game:
//   aurora   – pearl-lacquer arched tower with a tall curved portrait screen and an arched
//              upper display (aurora sky, the Wanderer constellation, the multiplier).
//   lantern  – vermilion pagoda with a dual-screen front: the palace reels below and an upper
//              palace display where a golden dragon circles the jackpot plaques.
//   carousel – plum and gilt carousel cabinet with a curved panoramic screen under an enormous
//              three-ring prize wheel (Prize, Golden, Jackpot) that turns with every wheel bonus.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { canvasTexture } from '../core/assets.js';
import { Finishes } from './interiors.js';
import { MACHINES, WHEELS } from './salon-slots.js';
import { paintSalon, paintTopper, wheelAngles, SCREEN } from './salon-view.js';

const TAU = Math.PI * 2;

function mesh(parent, geometry, material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geometry, material);
  m.position.set(x, y, z); m.castShadow = m.receiveShadow = true;
  parent.add(m); return m;
}
const rounded = (parent, size, at, material, r = .03) => mesh(parent, new RoundedBoxGeometry(...size, 3, r), material, ...at);

function liveCanvas(w, h) {
  const canvas = document.createElement('canvas'); canvas.width = w; canvas.height = h;
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
  return { canvas, texture, g: canvas.getContext('2d') };
}

// A display bent into a shallow concave curve: its edges come toward the guest.
function curvedPlane(width, height, bend) {
  const geo = new THREE.PlaneGeometry(width, height, 32, 1);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) pos.setZ(i, bend * (pos.getX(i) / (width / 2)) ** 2);
  geo.computeVertexNormals();
  return geo;
}

function screen(group, { width, height, y, z = .54, bend = 0, texW, texH, trim }) {
  const display = liveCanvas(texW, texH);
  const plane = new THREE.Mesh(curvedPlane(width, height, bend), new THREE.MeshBasicMaterial({ map: display.texture, toneMapped: false }));
  plane.position.set(0, y, z); plane.name = 'Salon screen'; group.add(plane);
  const glass = new THREE.Mesh(curvedPlane(width + .02, height + .02, bend), Finishes.glass());
  glass.position.set(0, y, z + .008); glass.renderOrder = 2; group.add(glass);
  // Bezel: the same curve, larger, behind the screen.
  const bezel = new THREE.Mesh(curvedPlane(width + .09, height + .09, bend), trim);
  bezel.position.set(0, y, z - .012); group.add(bezel);
  return display;
}

function buttonDeck(group, deckMaterial, trim, accent) {
  rounded(group, [1.3, .1, .26], [0, .926, .48], deckMaterial, .04);
  rounded(group, [1.32, .02, .28], [0, .985, .48], trim, .008);
  const controls = new THREE.Group(); controls.position.set(0, .83, .57); group.add(controls);
  const buttons = [];
  for (let i = 0; i < 4; i++) {
    const main = i === 3, x = main ? .38 : -.42 + i * .2;
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(main ? .095 : .06, main ? .095 : .06, .022, 28), trim);
    ring.rotation.x = Math.PI / 2; ring.position.x = x; controls.add(ring);
    const b = new THREE.Mesh(new THREE.CylinderGeometry(main ? .074 : .045, main ? .074 : .045, .04, 28),
      new THREE.MeshPhysicalMaterial({ color: main ? accent : '#f3e9d2', emissive: main ? accent : '#ffd9a0', emissiveIntensity: .45, roughness: .15, clearcoat: 1 }));
    b.rotation.x = Math.PI / 2; b.position.set(x, 0, .022); controls.add(b); buttons.push(b);
  }
  return buttons;
}

function stool(group, velvetColor, trim) {
  const velvet = Finishes.velvet(velvetColor); velvet.side = THREE.DoubleSide;
  const seat = mesh(group, new THREE.CylinderGeometry(.27, .25, .13, 32), velvet, 0, .54, 1.2); seat.name = 'Slot stool';
  mesh(group, new THREE.CylinderGeometry(.28, .28, .3, 32, 1, true, -Math.PI * .32, Math.PI * .64), velvet, 0, .78, 1.2);
  mesh(group, new THREE.TorusGeometry(.27, .014, 8, 40), trim, 0, .475, 1.2).rotation.x = Math.PI / 2;
  mesh(group, new THREE.CylinderGeometry(.045, .055, .46, 16), trim, 0, .25, 1.21);
  mesh(group, new THREE.TorusGeometry(.18, .012, 8, 32), trim, 0, .24, 1.21).rotation.x = Math.PI / 2;
  mesh(group, new THREE.CylinderGeometry(.25, .28, .035, 32), trim, 0, .018, 1.19);
}

function bulbArc(parent, radius, count, y, z, arc = TAU, start = 0) {
  const ring = new THREE.InstancedMesh(new THREE.SphereGeometry(.02, 10, 8), new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false }), count);
  ring.name = 'Marquee bulbs';
  const m = new THREE.Matrix4();
  for (let i = 0; i < count; i++) {
    const a = start + (count === 1 ? 0 : i / (arc === TAU ? count : count - 1)) * arc;
    ring.setMatrixAt(i, m.makeTranslation(Math.cos(a) * radius, y + Math.sin(a) * radius, z));
    ring.setColorAt(i, new THREE.Color('#ffe8c2'));
  }
  parent.add(ring);
  return ring;
}
const _c = new THREE.Color(), warm = new THREE.Color('#ffdca8'), dim = new THREE.Color('#3a2e22');
function chase(ring, time, active, accent) {
  for (let i = 0; i < ring.count; i++) {
    const k = active ? (((i + time * 24) % 5) < 2 ? 1 : .2) : (.55 + .45 * Math.sin(time * 1.6 + i * .5));
    ring.setColorAt(i, _c.copy(dim).lerp(active && i % 2 ? accent : warm, k));
  }
  ring.instanceColor.needsUpdate = true;
}


function marqueePlate(station, metal, ground) {
  const tex = canvasTexture(768, 128, (g, w, h) => {
    g.fillStyle = ground; g.fillRect(0, 0, w, h);
    const grad = g.createLinearGradient(0, h * .2, 0, h * .8);
    grad.addColorStop(0, metal[0]); grad.addColorStop(.48, metal[1]); grad.addColorStop(.54, metal[2]); grad.addColorStop(1, metal[3]);
    g.font = "600 70px Didot, 'Bodoni MT', Georgia, serif"; g.textAlign = 'center'; g.textBaseline = 'middle';
    if ('letterSpacing' in g) g.letterSpacing = '6px';
    g.shadowColor = station.a; g.shadowBlur = 16; g.fillStyle = grad; g.fillText(station.title, w / 2, h / 2 + 3, w * .92);
  });
  return new THREE.MeshStandardMaterial({ map: tex, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: .75, roughness: .3, metalness: .2 });
}


function bulbRow(parent, x0, x1, y, z, count) {
  const ring = new THREE.InstancedMesh(new THREE.SphereGeometry(.018, 10, 8), new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false }), count);
  ring.name = 'Marquee bulbs';
  const m = new THREE.Matrix4();
  for (let i = 0; i < count; i++) { ring.setMatrixAt(i, m.makeTranslation(x0 + (x1 - x0) * i / (count - 1), y, z)); ring.setColorAt(i, new THREE.Color('#ffe8c2')); }
  parent.add(ring);
  return ring;
}

// ---- Aurora: arched pearl tower with a tall curved screen ------------------------------
function aurora(group, station) {
  const pearl = new THREE.MeshPhysicalMaterial({ color: '#eef2f7', roughness: .22, metalness: .05, clearcoat: 1, clearcoatRoughness: .06, iridescence: .45, iridescenceIOR: 1.4, sheen: .4, sheenColor: new THREE.Color('#bff6ff') });
  const trim = Finishes.chrome();
  const outline = new THREE.Shape();
  outline.moveTo(-.64, .04); outline.lineTo(.64, .04); outline.lineTo(.68, 1.0); outline.lineTo(.64, 2.3);
  outline.absarc(0, 2.3, .64, 0, Math.PI, false); outline.lineTo(-.68, 1.0); outline.closePath();
  const housing = new THREE.Mesh(new THREE.ExtrudeGeometry(outline, { depth: .78, bevelEnabled: true, bevelThickness: .05, bevelSize: .04, bevelSegments: 5, curveSegments: 28 }), pearl);
  housing.position.z = -.42; housing.castShadow = housing.receiveShadow = true; housing.name = 'Salon housing'; group.add(housing);
  rounded(group, [1.46, .1, 1.0], [0, .05, 0], Finishes.blackMarble(1, 1), .02);
  const [sw, sh] = SCREEN.aurora;
  const main = screen(group, { width: .96, height: .96 * sh / sw, y: 1.53, bend: .07, texW: 448, texH: Math.round(448 * sh / sw), trim });
  // Arched upper display: aurora sky and the Wanderer, with UVs normalised to the arch.
  const top = liveCanvas(384, 256);
  const arch = new THREE.Shape(); arch.moveTo(-.5, 0); arch.lineTo(.5, 0); arch.lineTo(.5, .16); arch.absarc(0, .16, .5, 0, Math.PI, false); arch.closePath();
  const archGeo = new THREE.ShapeGeometry(arch, 28);
  const uv = archGeo.attributes.uv, ap = archGeo.attributes.position;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (ap.getX(i) + .5), ap.getY(i) / .66);
  const archMesh = mesh(group, archGeo, new THREE.MeshBasicMaterial({ map: top.texture, toneMapped: false }), 0, 2.16, .43);
  archMesh.name = 'Aurora upper display';
  const archRim = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 25 }, (_, i) => {
    const a = i / 24 * Math.PI; return new THREE.Vector3(Math.cos(a) * .52, 2.32 + Math.sin(a) * .52, .44);
  })), 40, .022, 8, false), trim); group.add(archRim);
  const crystal = mesh(group, new THREE.OctahedronGeometry(.14, 0), Finishes.crystal(), 0, 3.12, .05); crystal.scale.set(.8, 1.35, .8);
  const halo = mesh(group, new THREE.TorusGeometry(.22, .012, 8, 48), trim, 0, 3.12, .05);
  for (const sx of [-1, 1]) mesh(group, new THREE.CylinderGeometry(.018, .018, 2.1, 10), trim, sx * .7, 1.1, .38);
  const bulbs = bulbArc(group, .57, 28, 2.32, .445, Math.PI, 0);
  const buttons = buttonDeck(group, pearl, trim, '#2fd3b0');
  stool(group, '#1b2a55', trim);
  const accent = new THREE.Color(station.a);
  return { bulbs, buttons, main, top, animate(time, active) {
    crystal.rotation.y = time * (active ? 2.4 : .6);
    halo.rotation.x = Math.PI / 2 + Math.sin(time * .8) * .25;
    chase(bulbs, time, active, accent);
  } };
}

// ---- Lantern: vermilion pagoda with a dual-screen front ---------------------------------
function lantern(group, station) {
  const lac = Finishes.lacquer('#8e1a1f', .2);
  const black = Finishes.lacquer('#140708', .18);
  const gold = Finishes.polishedBrass();
  const outline = new THREE.Shape();
  outline.moveTo(-.8, .04); outline.lineTo(.8, .04); outline.lineTo(.74, .9); outline.lineTo(.8, 1.05); outline.lineTo(.76, 2.42); outline.lineTo(-.76, 2.42); outline.lineTo(-.8, 1.05); outline.lineTo(-.74, .9); outline.closePath();
  const housing = new THREE.Mesh(new THREE.ExtrudeGeometry(outline, { depth: .78, bevelEnabled: true, bevelThickness: .04, bevelSize: .035, bevelSegments: 3 }), lac);
  housing.position.z = -.42; housing.castShadow = housing.receiveShadow = true; housing.name = 'Salon housing'; group.add(housing);
  rounded(group, [1.74, .12, 1.04], [0, .06, 0], Finishes.blackMarble(1, 1), .02);
  const [sw, sh] = SCREEN.lantern;
  const main = screen(group, { width: 1.16, height: 1.16 * sh / sw, y: 1.49, texW: 512, texH: Math.round(512 * sh / sw), trim: gold });
  // Upper palace display.
  const top = liveCanvas(512, 180);
  const upper = mesh(group, new THREE.PlaneGeometry(1.2, .42), new THREE.MeshBasicMaterial({ map: top.texture, toneMapped: false }), 0, 2.2, .5);
  upper.name = 'Lantern upper display'; upper.castShadow = false;
  rounded(group, [1.3, .52, .05], [0, 2.2, .47], gold, .02);
  for (const sx of [-1, 1]) {
    mesh(group, new THREE.CylinderGeometry(.06, .07, 2.4, 18), lac, sx * .9, 1.24, .34);
    for (const y of [.12, 1.02, 2.38]) mesh(group, new THREE.TorusGeometry(.07, .014, 8, 24), gold, sx * .9, y, .34).rotation.x = Math.PI / 2;
  }
  const roofMat = black.clone(); roofMat.side = THREE.DoubleSide;
  const roof = new THREE.Group(); roof.position.set(0, 2.48, 0); group.add(roof);
  [[1.2, .32, 0], [.8, .26, .34]].forEach(([r, h, y]) => {
    const tier = mesh(roof, new THREE.ConeGeometry(r, h, 4, 1, true), roofMat, 0, y + h / 2, 0); tier.rotation.y = Math.PI / 4; tier.scale.z = .62;
    const eave = mesh(roof, new THREE.TorusGeometry(r * .72, .02, 6, 4), gold, 0, y + .02, 0); eave.rotation.set(Math.PI / 2, 0, Math.PI / 4); eave.scale.y = .62;
    for (const sx of [-1, 1]) { const tip = mesh(roof, new THREE.ConeGeometry(.035, .14, 8), gold, sx * r * .72, y + .07, 0); tip.rotation.z = -sx * .9; }
  });
  mesh(roof, new THREE.SphereGeometry(.06, 16, 12), gold, 0, .68, 0);
  mesh(roof, new THREE.ConeGeometry(.03, .16, 10), gold, 0, .8, 0);
  const paper = () => new THREE.MeshStandardMaterial({ color: '#ff5a3c', emissive: '#ff7a2a', emissiveIntensity: .6, roughness: .6 });
  const lanterns = [-1.0, 1.0].map((x, i) => {
    const pivot = new THREE.Group(); pivot.position.set(x, 2.52, .1); group.add(pivot);
    mesh(pivot, new THREE.CylinderGeometry(.004, .004, .16, 4), gold, 0, -.08, 0);
    const body = mesh(pivot, new THREE.SphereGeometry(.11, 20, 14), paper(), 0, -.28, 0); body.scale.y = .85; body.castShadow = false;
    for (const y of [-.19, -.37]) mesh(pivot, new THREE.CylinderGeometry(.055, .055, .02, 16), gold, 0, y, 0);
    mesh(pivot, new THREE.CylinderGeometry(.006, .014, .12, 6), new THREE.MeshBasicMaterial({ color: '#ffcf5a' }), 0, -.45, 0);
    return { pivot, body, phase: i * 1.3 };
  });
  const bulbs = bulbRow(group, -.6, .6, 2.47, .5, 16);
  const buttons = buttonDeck(group, lac, gold, '#ffb43a');
  stool(group, '#5d1830', gold);
  const accent = new THREE.Color(station.b);
  return { bulbs, buttons, main, top, animate(time, active, scene) {
    const holding = scene?.round?.hold && performance.now() - scene.start < scene.tl.duration;
    for (const l of lanterns) {
      l.pivot.rotation.z = Math.sin(time * 1.3 + l.phase) * (active ? .14 : .06);
      l.pivot.rotation.x = Math.sin(time * .9 + l.phase) * .04;
      l.body.material.emissiveIntensity = holding ? 1.2 + .4 * Math.sin(time * 9 + l.phase) : active ? .9 : .55 + .1 * Math.sin(time * 2 + l.phase);
    }
    chase(bulbs, time, active, accent);
  } };
}

// ---- Carousel: curved panoramic screen and the three-ring prize wheel ---------------------
function ringTexture(ring, inner, outer) {
  const segs = WHEELS[ring], n = segs.length, step = TAU / n;
  const palette = ring === 'prize' ? ['#fff0f6', '#d93f86'] : ring === 'golden' ? ['#ffe7a6', '#c98b2a'] : ['#2a0a3a', '#7a1d6a'];
  return canvasTexture(512, 512, (g, w) => {
    const c = w / 2, r1 = c * .98, r0 = r1 * inner / outer;
    segs.forEach((s, i) => {
      g.beginPath(); g.arc(c, c, r1, -Math.PI / 2 + i * step, -Math.PI / 2 + (i + 1) * step); g.arc(c, c, r0, -Math.PI / 2 + (i + 1) * step, -Math.PI / 2 + i * step, true); g.closePath();
      g.fillStyle = s.kind ? (s.kind === 'ride' ? '#6a3cff' : s.kind === 'jackpot' ? '#1a0a2a' : '#1f9a7a') : s.label === 'GRAND' ? '#ffd36b' : palette[i % 2];
      g.fill(); g.strokeStyle = '#a77a2e'; g.lineWidth = 4; g.stroke();
      g.save(); g.translate(c, c); g.rotate(-Math.PI / 2 + (i + .5) * step); g.translate((r0 + r1) / 2, 0); g.rotate(Math.PI / 2);
      const label = s.kind ? s.kind.toUpperCase() : s.label || s.x + '×';
      const dark = !s.kind && (i % 2 === 0 || s.label === 'GRAND') && ring !== 'jackpot';
      g.fillStyle = dark ? '#5a1238' : '#fff6e0';
      g.font = `800 ${Math.round((r1 - r0) * (label.length > 5 ? .2 : .3))}px system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(label, 0, 0, (r0 + r1) / 2 * step * .9); g.restore();
    });
  });
}

function carousel(group, station) {
  const plum = Finishes.lacquer('#3c1240', .2);
  const cream = new THREE.MeshPhysicalMaterial({ color: '#f6eadb', roughness: .3, clearcoat: 1, clearcoatRoughness: .1 });
  const gold = Finishes.polishedBrass();
  const outline = new THREE.Shape();
  outline.moveTo(-.74, .04); outline.lineTo(.74, .04);
  outline.bezierCurveTo(.86, .5, .68, .8, .78, 1.1); outline.lineTo(.74, 1.98); outline.lineTo(-.74, 1.98); outline.lineTo(-.78, 1.1);
  outline.bezierCurveTo(-.68, .8, -.86, .5, -.74, .04);
  const housing = new THREE.Mesh(new THREE.ExtrudeGeometry(outline, { depth: .78, bevelEnabled: true, bevelThickness: .045, bevelSize: .04, bevelSegments: 4, curveSegments: 20 }), plum);
  housing.position.z = -.42; housing.castShadow = housing.receiveShadow = true; housing.name = 'Salon housing'; group.add(housing);
  rounded(group, [1.66, .1, 1.02], [0, .05, 0], Finishes.blackMarble(1, 1), .02);
  const [sw, sh] = SCREEN.carousel;
  const main = screen(group, { width: 1.38, height: 1.38 * sh / sw, y: 1.47, bend: .1, texW: 576, texH: Math.round(576 * sh / sw), trim: gold });
  for (const sx of [-1, 1]) {
    const pole = mesh(group, new THREE.CylinderGeometry(.03, .03, 1.95, 12), gold, sx * .86, 1.0, .36);
    pole.name = 'Carousel pole';
    for (let i = 0; i < 9; i++) mesh(group, new THREE.TorusGeometry(.04, .01, 6, 16), cream, sx * .86, .2 + i * .2, .36).rotation.x = Math.PI / 2;
  }
  const marquee = new THREE.Mesh(new THREE.PlaneGeometry(1.2, .17), marqueePlate(station, ['#fff3d6', '#ffe08a', '#b37b2c', '#ffe7a6'], '#2a0d2c'));
  marquee.position.set(0, 2.06, .44); group.add(marquee);
  // The enormous three-ring wheel stands on a gilt yoke above the cabinet.
  const R = .8, wheelY = 3.02;
  for (const sx of [-1, 1]) mesh(group, new THREE.CylinderGeometry(.035, .045, 1.2, 12), gold, sx * .34, 2.5, .08).rotation.z = -sx * .12;
  const wheelGroup = new THREE.Group(); wheelGroup.position.set(0, wheelY, .24); group.add(wheelGroup);
  mesh(wheelGroup, new THREE.CylinderGeometry(R + .05, R + .05, .08, 64), plum, 0, 0, -.02).rotation.x = Math.PI / 2;
  const rings = {};
  [['prize', .64, 1, 'Prize wheel', .03], ['golden', .37, .64, 'Golden wheel', .036], ['jackpot', .15, .37, 'Jackpot wheel', .042]].forEach(([ring, inner, outer, name, z]) => {
    const m = mesh(wheelGroup, new THREE.RingGeometry(R * inner, R * outer, 72, 1), new THREE.MeshStandardMaterial({ map: ringTexture(ring, inner, outer), roughness: .35, metalness: .1, emissive: '#ffffff', emissiveIntensity: .08 }), 0, 0, z);
    m.name = name; m.castShadow = false; rings[ring] = m;
    mesh(wheelGroup, new THREE.TorusGeometry(R * outer, .012 + outer * .02, 10, 72), gold, 0, 0, z + .004);
  });
  mesh(wheelGroup, new THREE.SphereGeometry(R * .14, 20, 14), gold, 0, 0, .05);
  const pointer = mesh(wheelGroup, new THREE.ConeGeometry(.06, R * .95, 3), new THREE.MeshPhysicalMaterial({ color: '#ffffff', metalness: .3, roughness: .2, clearcoat: 1 }), 0, R * .62, .09);
  pointer.rotation.z = Math.PI; pointer.name = 'Wheel pointer';
  const wheelBulbs = bulbArc(wheelGroup, R + .035, 36, 0, .06);
  // Striped canopy with a gilt finial above the wheel.
  const stripes = canvasTexture(512, 64, (g, w, h) => { for (let i = 0; i < 16; i++) { g.fillStyle = i % 2 ? '#fff0f6' : '#c8346f'; g.fillRect(i * w / 16, 0, w / 16, h); } });
  const canopy = mesh(group, new THREE.ConeGeometry(.92, .42, 32, 1, true), new THREE.MeshStandardMaterial({ map: stripes, roughness: .55, side: THREE.DoubleSide }), 0, 4.12, .05);
  const scallop = mesh(group, new THREE.TorusGeometry(.92, .03, 8, 48), gold, 0, 3.91, .05); scallop.rotation.x = Math.PI / 2;
  mesh(group, new THREE.SphereGeometry(.07, 16, 12), gold, 0, 4.37, .05);
  mesh(group, new THREE.CylinderGeometry(.02, .02, .3, 8), gold, 0, 3.8, -.1);
  const buttons = buttonDeck(group, cream, gold, '#e0407e');
  stool(group, '#4b1240', gold);
  const accent = new THREE.Color(station.a);
  // Each ring eases out of its last resting angle into its bonus spin, so it never snaps.
  const rest = { prize: 0, golden: 0, jackpot: 0 }, from = { prize: 0, golden: 0, jackpot: 0 }, finalOf = {};
  let lastRound = null;
  return { bulbs: wheelBulbs, buttons, main, animate(time, active, scene) {
    if (scene?.round?.chain) {
      if (scene.round !== lastRound) {
        lastRound = scene.round;
        for (const k of Object.keys(rest)) { from[k] = rest[k] % TAU; finalOf[k] = 0; }
        for (const s of scene.tl.segments) if (s.type === 'wheelSpin') finalOf[s.ring] = s.target;
      }
      const a = wheelAngles(scene, performance.now());
      for (const k of Object.keys(rest)) if (finalOf[k]) rest[k] = a[k] + from[k] * (1 - Math.min(1, a[k] / finalOf[k]));
    }
    for (const [k, m] of Object.entries(rings)) m.rotation.z = -rest[k];
    canopy.rotation.y = time * (active ? .9 : .25);
    chase(wheelBulbs, time, active, accent);
  } };
}

const BUILDERS = { aurora, lantern, carousel };

export function salonCabinet(station) {
  const machine = MACHINES[station.id];
  const group = new THREE.Group(); group.name = 'salon:' + station.id;
  const parts = BUILDERS[station.id](group, station);
  const idle = { machine, round: null, bet: machine.bet, idleStops: machine.strips.map((strip, reel) => (reel * 7 + 3) % strip.length) };
  let lastPaint = -1;
  const item = { group, station, kind: 'grand-slot', displayState: null, salonScene: null, salonShot: null, bulbs: parts.bulbs,
    // Repaint the cabinet displays at 24 fps during a round, 4 fps when idle (2 on the Low preset).
    update(time, lite) {
      const scene = item.salonScene || idle;
      const now = performance.now();
      const live = scene.round && (!scene.settled || now - scene.start < scene.tl.duration + 2500);
      const interval = live ? 1 / 24 : lite ? 1 / 2 : 1 / 4;
      if (time - lastPaint >= interval || lastPaint < 0) {
        paintSalon(parts.main.g, parts.main.canvas.width, parts.main.canvas.height, scene, now);
        parts.main.texture.needsUpdate = true;
        if (parts.top && paintTopper(parts.top.g, parts.top.canvas.width, parts.top.canvas.height, scene, now)) parts.top.texture.needsUpdate = true;
        lastPaint = time;
      }
      const active = !!(live && (now - scene.start < scene.tl.duration || scene.round.win > 0));
      parts.animate(time, active, scene.round ? scene : null);
      const pressed = live && now - scene.start < 200;
      parts.buttons.at(-1).position.z = pressed ? .008 : .022;
    },
  };
  return item;
}

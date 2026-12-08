// Grand Salon cabinets: three original silhouettes, separate from the nine
// classic cabinets in cabinets.js (which stay exactly as they are).
//   aurora   – pearl-lacquer arched tower, flowing aurora ribbons and a turning crystal star.
//   lantern  – vermilion pagoda cabinet with lacquered columns and swaying paper lanterns.
//   carousel – plum and gilt carousel cabinet whose topper prize wheel turns with the bonus.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { canvasTexture } from '../core/assets.js';
import { Finishes } from './interiors.js';
import { MACHINES, WHEEL } from './salon-slots.js';
import { paintSalon, wheelAngle } from './salon-view.js';

const TAU = Math.PI * 2;

function mesh(parent, geometry, material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geometry, material);
  m.position.set(x, y, z); m.castShadow = m.receiveShadow = true;
  parent.add(m); return m;
}
const rounded = (parent, size, at, material, r = .03) => mesh(parent, new RoundedBoxGeometry(...size, 3, r), material, ...at);

function screen(group, width = 1.15, height = .72, y = 1.42, z = .536) {
  const canvas = document.createElement('canvas'); canvas.width = 512; canvas.height = 320;
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(width, height), new THREE.MeshBasicMaterial({ map: texture, toneMapped: false }));
  plane.position.set(0, y, z); plane.name = 'Salon screen'; group.add(plane);
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(width + .02, height + .02), Finishes.glass());
  glass.position.set(0, y, z + .008); glass.renderOrder = 2; group.add(glass);
  return { canvas, texture, g: canvas.getContext('2d') };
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

// ---- Aurora: arched pearl tower ------------------------------------------------
function aurora(group, station) {
  const pearl = new THREE.MeshPhysicalMaterial({ color: '#eef2f7', roughness: .22, metalness: .05, clearcoat: 1, clearcoatRoughness: .06, iridescence: .45, iridescenceIOR: 1.4, sheen: .4, sheenColor: new THREE.Color('#bff6ff') });
  const trim = Finishes.chrome();
  const ink = Finishes.lacquer('#0b1030', .18);
  const outline = new THREE.Shape();
  outline.moveTo(-.6, .04); outline.lineTo(.6, .04); outline.lineTo(.64, 1.0); outline.lineTo(.6, 2.1);
  outline.absarc(0, 2.1, .6, 0, Math.PI, false); outline.lineTo(-.64, 1.0); outline.closePath();
  const housing = new THREE.Mesh(new THREE.ExtrudeGeometry(outline, { depth: .78, bevelEnabled: true, bevelThickness: .05, bevelSize: .04, bevelSegments: 5, curveSegments: 28 }), pearl);
  housing.position.z = -.42; housing.castShadow = housing.receiveShadow = true; housing.name = 'Salon housing'; group.add(housing);
  rounded(group, [1.42, .1, 1.0], [0, .05, 0], Finishes.blackMarble(1, 1), .02);
  rounded(group, [1.3, .9, .08], [0, 1.42, .45], trim, .04);
  rounded(group, [1.22, .84, .06], [0, 1.42, .49], ink, .03);
  // Arched topper window with aurora ribbons and stars behind glass.
  const arch = new THREE.Shape(); arch.moveTo(-.46, 0); arch.lineTo(.46, 0); arch.lineTo(.46, .2); arch.absarc(0, .2, .46, 0, Math.PI, false); arch.closePath();
  const windowMesh = mesh(group, new THREE.ShapeGeometry(arch, 24), new THREE.MeshBasicMaterial({ color: '#070b22' }), 0, 2.0, .42);
  windowMesh.name = 'Aurora window';
  const archRim = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 25 }, (_, i) => {
    const a = i / 24 * Math.PI; return new THREE.Vector3(Math.cos(a) * .48, 2.2 + Math.sin(a) * .48, .43);
  })), 40, .022, 8, false), trim); group.add(archRim);
  const ribbons = [['#62ffd0', .0], ['#9d84ff', 1.7], ['#59c8ff', 3.1]].map(([color, phase], k) => {
    const geo = new THREE.PlaneGeometry(.8, .15, 28, 1);
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: .55, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    m.position.set(0, 2.22 + k * .09, .425 + k * .002); group.add(m);
    return { m, base: Float32Array.from(geo.attributes.position.array), phase };
  });
  const stars = new THREE.InstancedMesh(new THREE.OctahedronGeometry(.012), new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false }), 18);
  for (let i = 0; i < 18; i++) { const a = (i * 2.39) % Math.PI, r = .12 + (i * .137) % .36; stars.setMatrixAt(i, new THREE.Matrix4().makeTranslation(Math.cos(a) * r * .95, 2.2 + Math.sin(a) * r * .9, .423)); }
  group.add(stars);
  const crystal = mesh(group, new THREE.OctahedronGeometry(.13, 0), Finishes.crystal(), 0, 2.9, .05); crystal.scale.set(.8, 1.35, .8);
  const halo = mesh(group, new THREE.TorusGeometry(.2, .012, 8, 48), trim, 0, 2.9, .05);
  // Chrome ribs running up the arch sides.
  for (const sx of [-1, 1]) mesh(group, new THREE.CylinderGeometry(.018, .018, 1.85, 10), trim, sx * .66, 1.0, .38);
  const marquee = new THREE.Mesh(new THREE.PlaneGeometry(.92, .12), marqueePlate(station, ['#ffffff', '#cfe9ff', '#7f8bab', '#eef3fa'], '#0b1030'));
  marquee.position.set(0, 1.935, .43); group.add(marquee);
  const bulbs = bulbArc(group, .53, 26, 2.2, .435, Math.PI, 0);
  const buttons = buttonDeck(group, pearl, trim, '#2fd3b0');
  stool(group, '#1b2a55', trim);
  const accent = new THREE.Color(station.a);
  return { bulbs, buttons, animate(time, active) {
    for (const r of ribbons) {
      const pos = r.m.geometry.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const x = r.base[i * 3];
        pos.array[i * 3 + 1] = r.base[i * 3 + 1] + Math.sin(x * 6 + time * (active ? 2.6 : 1.1) + r.phase) * .07 + Math.sin(x * 11 - time * .7) * .02;
      }
      pos.needsUpdate = true;
      r.m.material.opacity = active ? .75 + .2 * Math.sin(time * 5 + r.phase) : .5;
    }
    crystal.rotation.y = time * (active ? 2.4 : .6);
    halo.rotation.x = Math.PI / 2 + Math.sin(time * .8) * .25;
    chase(bulbs, time, active, accent);
  } };
}

// ---- Lantern: vermilion pagoda --------------------------------------------------
function lantern(group, station) {
  const lac = Finishes.lacquer('#8e1a1f', .2);
  const black = Finishes.lacquer('#140708', .18);
  const gold = Finishes.polishedBrass();
  const outline = new THREE.Shape();
  outline.moveTo(-.76, .04); outline.lineTo(.76, .04); outline.lineTo(.7, .9); outline.lineTo(.76, 1.05); outline.lineTo(.72, 2.02); outline.lineTo(-.72, 2.02); outline.lineTo(-.76, 1.05); outline.lineTo(-.7, .9); outline.closePath();
  const housing = new THREE.Mesh(new THREE.ExtrudeGeometry(outline, { depth: .78, bevelEnabled: true, bevelThickness: .04, bevelSize: .035, bevelSegments: 3 }), lac);
  housing.position.z = -.42; housing.castShadow = housing.receiveShadow = true; housing.name = 'Salon housing'; group.add(housing);
  rounded(group, [1.7, .12, 1.04], [0, .06, 0], Finishes.blackMarble(1, 1), .02);
  rounded(group, [1.34, .94, .08], [0, 1.42, .45], gold, .03);
  rounded(group, [1.26, .88, .06], [0, 1.42, .49], black, .028);
  // Lacquered columns with gold rings.
  for (const sx of [-1, 1]) {
    mesh(group, new THREE.CylinderGeometry(.06, .07, 2.0, 18), lac, sx * .86, 1.04, .34);
    for (const y of [.12, 1.02, 1.98]) mesh(group, new THREE.TorusGeometry(.07, .014, 8, 24), gold, sx * .86, y, .34).rotation.x = Math.PI / 2;
  }
  // Two-tier pagoda roof with upturned gilt eaves.
  const roofMat = black.clone(); roofMat.side = THREE.DoubleSide;
  const roof = new THREE.Group(); roof.position.set(0, 2.08, 0); group.add(roof);
  [[1.18, .32, 0], [.78, .26, .34]].forEach(([r, h, y]) => {
    const tier = mesh(roof, new THREE.ConeGeometry(r, h, 4, 1, true), roofMat, 0, y + h / 2, 0); tier.rotation.y = Math.PI / 4; tier.scale.z = .62;
    const eave = mesh(roof, new THREE.TorusGeometry(r * .72, .02, 6, 4), gold, 0, y + .02, 0); eave.rotation.set(Math.PI / 2, 0, Math.PI / 4); eave.scale.y = .62;
    for (const sx of [-1, 1]) { const tip = mesh(roof, new THREE.ConeGeometry(.035, .14, 8), gold, sx * r * .72, y + .07, 0); tip.rotation.z = -sx * .9; }
  });
  mesh(roof, new THREE.SphereGeometry(.06, 16, 12), gold, 0, .68, 0);
  mesh(roof, new THREE.ConeGeometry(.03, .16, 10), gold, 0, .8, 0);
  // Gilt signboard and hanging lanterns.
  const marquee = new THREE.Mesh(new THREE.PlaneGeometry(1.2, .22), marqueePlate(station, ['#fff3d6', '#ffd27a', '#b37b2c', '#ffe7a6'], '#3a0508'));
  marquee.position.set(0, 2.0, .46); group.add(marquee);
  const paper = () => new THREE.MeshStandardMaterial({ color: '#ff5a3c', emissive: '#ff7a2a', emissiveIntensity: .6, roughness: .6 });
  // Lanterns hang from the upturned eave tips, clear of the screen and signboard.
  const lanterns = [-.98, .98].map((x, i) => {
    const pivot = new THREE.Group(); pivot.position.set(x, 2.12, .1); group.add(pivot);
    mesh(pivot, new THREE.CylinderGeometry(.004, .004, .16, 4), gold, 0, -.08, 0);
    const body = mesh(pivot, new THREE.SphereGeometry(.11, 20, 14), paper(), 0, -.28, 0); body.scale.y = .85; body.castShadow = false;
    for (const y of [-.19, -.37]) mesh(pivot, new THREE.CylinderGeometry(.055, .055, .02, 16), gold, 0, y, 0);
    mesh(pivot, new THREE.CylinderGeometry(.006, .014, .12, 6), new THREE.MeshBasicMaterial({ color: '#ffcf5a' }), 0, -.45, 0);
    return { pivot, body, phase: i * 1.3 };
  });
  const bulbs = bulbArc(group, .62, 12, 2.0, .47, Math.PI * .7, Math.PI * .15);
  const buttons = buttonDeck(group, lac, gold, '#ffb43a');
  stool(group, '#5d1830', gold);
  const accent = new THREE.Color(station.b);
  return { bulbs, buttons, animate(time, active, scene) {
    const holding = scene?.round?.hold && performance.now() - scene.start < scene.tl.duration;
    for (const l of lanterns) {
      l.pivot.rotation.z = Math.sin(time * 1.3 + l.phase) * (active ? .14 : .06);
      l.pivot.rotation.x = Math.sin(time * .9 + l.phase) * .04;
      l.body.material.emissiveIntensity = holding ? 1.2 + .4 * Math.sin(time * 9 + l.phase) : active ? .9 : .55 + .1 * Math.sin(time * 2 + l.phase);
    }
    chase(bulbs, time, active, accent);
  } };
}

// ---- Carousel: plum and gilt with a real prize wheel -----------------------------
function carousel(group, station) {
  const plum = Finishes.lacquer('#3c1240', .2);
  const cream = new THREE.MeshPhysicalMaterial({ color: '#f6eadb', roughness: .3, clearcoat: 1, clearcoatRoughness: .1 });
  const gold = Finishes.polishedBrass();
  const outline = new THREE.Shape();
  outline.moveTo(-.68, .04); outline.lineTo(.68, .04);
  outline.bezierCurveTo(.8, .5, .62, .8, .7, 1.1); outline.lineTo(.66, 1.92); outline.lineTo(-.66, 1.92); outline.lineTo(-.7, 1.1);
  outline.bezierCurveTo(-.62, .8, -.8, .5, -.68, .04);
  const housing = new THREE.Mesh(new THREE.ExtrudeGeometry(outline, { depth: .78, bevelEnabled: true, bevelThickness: .045, bevelSize: .04, bevelSegments: 4, curveSegments: 20 }), plum);
  housing.position.z = -.42; housing.castShadow = housing.receiveShadow = true; housing.name = 'Salon housing'; group.add(housing);
  rounded(group, [1.56, .1, 1.02], [0, .05, 0], Finishes.blackMarble(1, 1), .02);
  rounded(group, [1.3, .92, .08], [0, 1.42, .45], gold, .035);
  rounded(group, [1.22, .86, .06], [0, 1.42, .49], Finishes.lacquer('#12061a', .15), .03);
  // Twisted gilt carousel poles at the sides.
  for (const sx of [-1, 1]) {
    const pole = mesh(group, new THREE.CylinderGeometry(.03, .03, 1.9, 12), gold, sx * .78, 1.0, .36);
    pole.name = 'Carousel pole';
    for (let i = 0; i < 9; i++) mesh(group, new THREE.TorusGeometry(.04, .01, 6, 16), cream, sx * .78, .2 + i * .2, .36).rotation.x = Math.PI / 2;
  }
  // Prize wheel topper: the same twelve segments as the bonus.
  const wheelTex = canvasTexture(512, 512, (g, w) => {
    const c = w / 2, r = w * .48, seg = TAU / WHEEL.length;
    WHEEL.forEach((s, i) => {
      g.beginPath(); g.moveTo(c, c); g.arc(c, c, r, -Math.PI / 2 + i * seg, -Math.PI / 2 + (i + 1) * seg); g.closePath();
      g.fillStyle = s.x >= 100 ? '#ffd36b' : i % 2 ? '#d93f86' : '#fff0f6'; g.fill();
      g.strokeStyle = '#a77a2e'; g.lineWidth = 4; g.stroke();
      g.save(); g.translate(c, c); g.rotate(-Math.PI / 2 + (i + .5) * seg); g.translate(r * .68, 0); g.rotate(Math.PI / 2);
      g.fillStyle = s.x >= 100 ? '#5a1238' : i % 2 ? '#fff6e0' : '#7a1d4a';
      g.font = '800 44px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(s.x + '×', 0, 0); g.restore();
    });
  });
  rounded(group, [.34, .14, .24], [0, 1.99, .24], gold, .03);
  const wheelGroup = new THREE.Group(); wheelGroup.position.set(0, 2.47, .3); group.add(wheelGroup);
  const wheel = mesh(wheelGroup, new THREE.CircleGeometry(.44, 48), new THREE.MeshStandardMaterial({ map: wheelTex, roughness: .35, metalness: .1 }), 0, 0, .03);
  wheel.name = 'Prize wheel';
  mesh(wheelGroup, new THREE.TorusGeometry(.45, .032, 12, 64), gold, 0, 0, .03);
  mesh(wheelGroup, new THREE.CylinderGeometry(.48, .48, .06, 48), plum, 0, 0, -.01).rotation.x = Math.PI / 2;
  mesh(wheelGroup, new THREE.SphereGeometry(.06, 16, 12), gold, 0, 0, .06);
  const pointer = mesh(wheelGroup, new THREE.ConeGeometry(.05, .13, 3), new THREE.MeshPhysicalMaterial({ color: '#ffffff', metalness: .3, roughness: .2, clearcoat: 1 }), 0, .5, .08);
  pointer.rotation.z = Math.PI;
  const wheelBulbs = bulbArc(wheelGroup, .49, 24, 0, .07);
  // Striped turning canopy with a gilt finial.
  const stripes = canvasTexture(512, 64, (g, w, h) => { for (let i = 0; i < 16; i++) { g.fillStyle = i % 2 ? '#fff0f6' : '#c8346f'; g.fillRect(i * w / 16, 0, w / 16, h); } });
  const canopy = mesh(group, new THREE.ConeGeometry(.78, .42, 32, 1, true), new THREE.MeshStandardMaterial({ map: stripes, roughness: .55, side: THREE.DoubleSide }), 0, 3.27, .05);
  const scallop = mesh(group, new THREE.TorusGeometry(.78, .03, 8, 48), gold, 0, 3.06, .05); scallop.rotation.x = Math.PI / 2;
  mesh(group, new THREE.SphereGeometry(.07, 16, 12), gold, 0, 3.51, .05);
  mesh(group, new THREE.CylinderGeometry(.02, .02, 1.2, 8), gold, 0, 2.5, -.12);
  const marquee = new THREE.Mesh(new THREE.PlaneGeometry(1.12, .2), marqueePlate(station, ['#fff3d6', '#ffe08a', '#b37b2c', '#ffe7a6'], '#2a0d2c'));
  marquee.position.set(0, 1.95, .44); group.add(marquee);
  const buttons = buttonDeck(group, cream, gold, '#e0407e');
  stool(group, '#4b1240', gold);
  const accent = new THREE.Color(station.a);
  // The wheel eases out of its last resting angle into the bonus spin, so it never snaps.
  let rest = 0, from = 0, lastRound = null;
  return { bulbs: wheelBulbs, buttons, animate(time, active, scene) {
    const angle = scene ? wheelAngle(scene, performance.now()) : null;
    if (angle != null) {
      if (scene.round !== lastRound) { lastRound = scene.round; from = rest % TAU; }
      const target = scene.tl.segments.find(s => s.type === 'wheel')?.target || 1;
      rest = angle + from * (1 - Math.min(1, angle / target));
    }
    wheel.rotation.z = -rest;
    canopy.rotation.y = time * (active ? .9 : .25);
    chase(wheelBulbs, time, active, accent);
  } };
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

const BUILDERS = { aurora, lantern, carousel };

export function salonCabinet(station) {
  const machine = MACHINES[station.id];
  const group = new THREE.Group(); group.name = 'salon:' + station.id;
  const parts = BUILDERS[station.id](group, station);
  const display = screen(group);
  const idle = { machine, round: null, bet: machine.bet, idleStops: machine.strips.map((strip, reel) => (reel * 7 + 3) % strip.length) };
  let lastPaint = -1;
  const item = { group, station, kind: 'grand-slot', displayState: null, salonScene: null, bulbs: parts.bulbs,
    // Repaint the cabinet screen at 24 fps during a round, 4 fps when idle (ambient background motion).
    update(time, lite) {
      const scene = item.salonScene || idle;
      const now = performance.now();
      const live = scene.round && now - scene.start < scene.tl.duration + 2500;
      const interval = live ? 1 / 24 : lite ? 1 / 2 : 1 / 4;
      if (time - lastPaint >= interval || lastPaint < 0) {
        paintSalon(display.g, 512, 320, scene, now);
        display.texture.needsUpdate = true;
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

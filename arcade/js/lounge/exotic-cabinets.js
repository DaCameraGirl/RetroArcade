import * as THREE from 'three';
import { glowSprite } from '../core/fx.js';
import { Finishes } from './interiors.js';

// Dedicated Exotic 3D Slot Salon: 9 original cabinet silhouettes & sculpted animated toppers.
export const EXOTIC_PROFILES = {
  pharaoh:    ['#181510', 'ANUBIS',    [[.04, .88], [.28, .82], [.76, .66], [1.14, .71], [1.80, .72], [2.22, .60], [2.50, .44], [2.62, .22]]],
  atlantis:   ['#0b2c3c', 'TRIDENT',   [[.04, .66], [.36, .70], [.82, .82], [1.24, .86], [1.86, .80], [2.26, .62], [2.52, .38], [2.60, .18]]],
  nebula:     ['#141836', 'ORRERY',    [[.04, .70], [.34, .66], [.80, .74], [1.22, .84], [1.84, .86], [2.24, .70], [2.50, .44], [2.62, .24]]],
  caldera:    ['#261412', 'VOLCANO',   [[.04, .90], [.26, .86], [.78, .74], [1.20, .72], [1.84, .68], [2.26, .58], [2.54, .42], [2.66, .20]]],
  imperial:   ['#4c1016', 'EMPEROR',   [[.04, .80], [.30, .82], [.80, .72], [1.20, .78], [1.88, .82], [2.24, .92], [2.44, .78]]],
  glacier:    ['#1f3044', 'GLACIER',   [[.04, .74], [.36, .68], [.82, .78], [1.24, .88], [1.86, .82], [2.26, .64], [2.56, .34], [2.72, .12]]],
  rainforest: ['#0e3824', 'TOUCAN',    [[.04, .84], [.32, .80], [.78, .70], [1.22, .78], [1.82, .84], [2.20, .88], [2.48, .66], [2.58, .38]]],
  crown:      ['#361228', 'CROWN',     [[.04, .78], [.34, .74], [.82, .72], [1.20, .82], [1.86, .88], [2.22, .74], [2.52, .52], [2.64, .30]]],
  deco:       ['#16171d', 'SUNBURST',  [[.04, .86], [.24, .84], [.78, .74], [1.18, .74], [1.88, .74], [2.24, .66], [2.48, .50], [2.66, .30], [2.76, .12]]],
};

export const EXOTIC_CHROME = new Set(['nebula', 'glacier']);

function mesh(parent, geometry, material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geometry, material);
  m.position.set(x, y, z);
  m.castShadow = false;
  m.receiveShadow = false;
  parent.add(m);
  return m;
}

function pharaohTopper(group, station, trim) {
  const top = new THREE.Group(); top.position.set(0, 2.58, .04); group.add(top);
  mesh(top, new THREE.CylinderGeometry(.38, .48, .12, 4), Finishes.lacquer('#14100b', .25), 0, .06, 0).rotation.y = Math.PI / 4;
  const sun = mesh(top, new THREE.SphereGeometry(.18, 28, 18), new THREE.MeshPhysicalMaterial({ color: '#f4c868', emissive: '#b87c18', emissiveIntensity: .5, metalness: .8, roughness: .2 }), 0, .42, 0);
  const discRing = mesh(top, new THREE.TorusGeometry(.27, .022, 10, 40), trim, 0, .42, 0);
  const wings = [];
  for (const sx of [-1, 1]) {
    const wing = new THREE.Group(); wing.position.set(sx * .24, .42, 0); top.add(wing);
    for (let i = 0; i < 4; i++) {
      const feather = mesh(wing, new THREE.BoxGeometry(.34 - i * .05, .045, .03), i % 2 ? trim : new THREE.MeshStandardMaterial({ color: '#2ea89c', metalness: .4, roughness: .28 }), sx * (.16 + i * .03), .08 - i * .065, 0);
      feather.rotation.z = sx * (-.18 + i * .12);
    }
    wings.push(wing);
  }
  const pyramid = mesh(top, new THREE.ConeGeometry(.11, .22, 4), trim, 0, .74, 0); pyramid.rotation.y = Math.PI / 4;
  return (t, active) => {
    const sp = active ? 2.4 : .55;
    discRing.rotation.z = t * sp;
    pyramid.rotation.y = Math.PI / 4 + t * sp * .8;
    const flap = Math.sin(t * (active ? 6 : 1.4)) * .06;
    wings.forEach((w, i) => { w.rotation.z = (i ? -1 : 1) * flap; });
    sun.scale.setScalar(1 + Math.sin(t * (active ? 8 : 2.2)) * .05);
  };
}

function atlantisTopper(group, station, trim) {
  const top = new THREE.Group(); top.position.set(0, 2.56, .04); group.add(top);
  mesh(top, new THREE.CylinderGeometry(.32, .42, .12, 24), Finishes.lacquer('#0e3242', .2), 0, .06, 0);
  const aqua = new THREE.MeshPhysicalMaterial({ color: '#58dce8', emissive: '#10788c', emissiveIntensity: .5, roughness: .08, clearcoat: 1 });
  const shaft = mesh(top, new THREE.CylinderGeometry(.024, .03, .64, 12), trim, 0, .4, 0);
  mesh(top, new THREE.BoxGeometry(.38, .045, .045), trim, 0, .58, 0);
  for (const sx of [-1, 0, 1]) {
    mesh(top, new THREE.ConeGeometry(.032, sx === 0 ? .24 : .18, 6), trim, sx * .18, sx === 0 ? .78 : .69, 0);
  }
  const pearl = mesh(top, new THREE.SphereGeometry(.11, 24, 16), aqua, 0, .42, .08);
  const bubbles = [0, 1, 2, 3].map(i => {
    const b = mesh(top, new THREE.SphereGeometry(.032 + (i % 2) * .014, 14, 10), aqua, Math.cos(i * 1.6) * .28, .22 + i * .12, Math.sin(i * 1.6) * .16);
    b.userData = { angle: i * 1.6, base: .18 + i * .12 };
    return b;
  });
  return (t, active) => {
    const sp = active ? 2.5 : .7;
    shaft.rotation.y = t * sp * .4;
    pearl.scale.setScalar(1 + Math.sin(t * 4) * .06);
    bubbles.forEach((b, i) => {
      b.position.y = .18 + ((t * (active ? .45 : .18) + i * .22) % .72);
      const a = b.userData.angle + t * .6;
      b.position.set(Math.cos(a) * .3, b.position.y, Math.sin(a) * .18);
    });
  };
}

function nebulaTopper(group, station, trim) {
  const top = new THREE.Group(); top.position.set(0, 2.58, .04); group.add(top);
  mesh(top, new THREE.CylinderGeometry(.26, .4, .14, 24), Finishes.lacquer('#141830', .2), 0, .07, 0);
  const star = mesh(top, new THREE.IcosahedronGeometry(.11, 1), new THREE.MeshPhysicalMaterial({ color: '#c8d8ff', emissive: '#6482f0', emissiveIntensity: .65, roughness: .1, clearcoat: 1 }), 0, .5, 0);
  const r1 = mesh(top, new THREE.TorusGeometry(.38, .018, 10, 48), trim, 0, .5, 0);
  const r2 = mesh(top, new THREE.TorusGeometry(.3, .016, 10, 44), Finishes.polishedBrass(), 0, .5, 0);
  const r3 = mesh(top, new THREE.TorusGeometry(.22, .014, 8, 36), trim, 0, .5, 0);
  const orb = mesh(r2, new THREE.SphereGeometry(.04, 14, 10), Finishes.polishedBrass(), .3, 0, 0);
  return (t, active) => {
    const sp = active ? 2.4 : .65;
    r1.rotation.set(t * sp * .5, t * sp * .35, 0);
    r2.rotation.set(-t * sp * .4, t * sp * .8, .5);
    r3.rotation.set(t * sp * .9, 0, -t * sp * .5);
    star.rotation.y = t * sp;
    orb.scale.setScalar(1 + Math.sin(t * 5) * .1);
  };
}

function calderaTopper(group, station, trim) {
  const top = new THREE.Group(); top.position.set(0, 2.56, .04); group.add(top);
  const basalt = new THREE.MeshStandardMaterial({ color: '#241a1a', roughness: .78, metalness: .18 });
  mesh(top, new THREE.CylinderGeometry(.22, .48, .38, 10), basalt, 0, .19, 0);
  const magmaMat = new THREE.MeshPhysicalMaterial({ color: '#f08c48', emissive: '#d84a18', emissiveIntensity: .85, roughness: .18, clearcoat: .8 });
  const core = mesh(top, new THREE.OctahedronGeometry(.14, 0), magmaMat, 0, .52, 0);
  const ring = mesh(top, new THREE.TorusGeometry(.26, .02, 8, 32), trim, 0, .4, 0); ring.rotation.x = Math.PI / 2;
  const embers = [0, 1, 2, 3].map(i => {
    const f = glowSprite('#ffaa55', .16, .8);
    f.userData = { phase: i * 1.57, r: .12 + (i % 2) * .08 };
    top.add(f); return f;
  });
  return (t, active) => {
    const sp = active ? 2.6 : .7;
    core.rotation.y = t * sp;
    core.position.y = .5 + Math.sin(t * (active ? 6 : 2)) * .04;
    magmaMat.emissiveIntensity = active ? 1.1 + Math.sin(t * 10) * .25 : .75 + Math.sin(t * 2.5) * .1;
    embers.forEach((f, i) => {
      const cycle = ((t * (active ? .8 : .35) + i * .25) % 1);
      const a = f.userData.phase + t * 1.2;
      f.position.set(Math.cos(a) * f.userData.r * (1 + cycle * .8), .36 + cycle * .58, Math.sin(a) * f.userData.r);
    });
  };
}

function imperialTopper(group, station, trim) {
  const top = new THREE.Group(); top.position.set(0, 2.52, .04); group.add(top);
  const crimson = Finishes.lacquer('#7a1218', .2);
  mesh(top, new THREE.CylinderGeometry(.42, .48, .1, 8), crimson, 0, .05, 0);
  const eave = mesh(top, new THREE.ConeGeometry(.62, .18, 4), crimson, 0, .19, 0); eave.rotation.y = Math.PI / 4;
  mesh(top, new THREE.TorusGeometry(.44, .018, 6, 4), trim, 0, .12, 0).rotation.set(Math.PI / 2, 0, Math.PI / 4);
  const dragonRing = mesh(top, new THREE.TorusGeometry(.28, .036, 12, 40), trim, 0, .54, 0);
  const jadeOrb = mesh(top, new THREE.SphereGeometry(.12, 24, 16), new THREE.MeshPhysicalMaterial({ color: '#4ad49a', emissive: '#147a52', emissiveIntensity: .45, roughness: .12, clearcoat: 1 }), 0, .54, 0);
  return (t, active) => {
    const sp = active ? 2.2 : .55;
    dragonRing.rotation.y = t * sp;
    dragonRing.rotation.x = Math.sin(t * .9) * .25;
    jadeOrb.scale.setScalar(1 + Math.sin(t * (active ? 6 : 2)) * .05);
  };
}

function glacierTopper(group, station, trim) {
  const top = new THREE.Group(); top.position.set(0, 2.6, .04); group.add(top);
  const ice = new THREE.MeshPhysicalMaterial({ color: '#cdeaff', emissive: '#2e6ca8', emissiveIntensity: .38, roughness: .06, metalness: .1, transparent: true, opacity: .88, clearcoat: 1 });
  mesh(top, new THREE.CylinderGeometry(.32, .4, .1, 6), trim, 0, .05, 0);
  const cluster = new THREE.Group(); cluster.position.y = .1; top.add(cluster);
  mesh(cluster, new THREE.ConeGeometry(.12, .62, 6), ice, 0, .31, 0);
  for (let i = 0; i < 4; i++) {
    const a = i / 4 * Math.PI * 2;
    const spire = mesh(cluster, new THREE.ConeGeometry(.075, .38, 5), ice, Math.cos(a) * .16, .18, Math.sin(a) * .16);
    spire.rotation.set(Math.sin(a) * .35, 0, -Math.cos(a) * .35);
  }
  const halo = mesh(top, new THREE.TorusGeometry(.32, .012, 8, 48), trim, 0, .52, 0);
  return (t, active) => {
    const sp = active ? 2.0 : .45;
    cluster.rotation.y = t * sp * .5;
    halo.rotation.x = Math.PI / 2 + Math.sin(t * 1.1) * .3;
    halo.rotation.z = t * sp;
  };
}

function rainforestTopper(group, station, trim) {
  const top = new THREE.Group(); top.position.set(0, 2.58, .04); group.add(top);
  mesh(top, new THREE.CylinderGeometry(.34, .42, .12, 8), Finishes.lacquer('#0c301e', .25), 0, .06, 0);
  const emerald = new THREE.MeshPhysicalMaterial({ color: '#38c882', emissive: '#126e44', emissiveIntensity: .45, roughness: .14, clearcoat: 1 });
  const gem = mesh(top, new THREE.OctahedronGeometry(.15, 0), emerald, 0, .44, 0);
  const leafShape = new THREE.Shape();
  leafShape.moveTo(0, 0); leafShape.quadraticCurveTo(.11, .28, 0, .58); leafShape.quadraticCurveTo(-.11, .28, 0, 0);
  const leafGeo = new THREE.ShapeGeometry(leafShape, 8);
  const leafMat = new THREE.MeshPhysicalMaterial({ color: '#24945e', roughness: .4, clearcoat: .5, side: THREE.DoubleSide });
  const fronds = [];
  for (let i = 0; i < 6; i++) {
    const a = i / 6 * Math.PI * 2;
    const p = new THREE.Group(); p.position.set(Math.cos(a) * .22, .14, Math.sin(a) * .22); p.rotation.y = -a; top.add(p);
    mesh(p, leafGeo, i % 2 ? leafMat : trim);
    p.userData = { phase: i * 1.05 };
    fronds.push(p);
  }
  return (t, active) => {
    gem.rotation.y = t * (active ? 2.5 : .7);
    fronds.forEach(f => { f.rotation.z = -.65 + Math.sin(t * (active ? 3.8 : 1.2) + f.userData.phase) * .09; });
  };
}

function crownTopper(group, station, trim) {
  const top = new THREE.Group(); top.position.set(0, 2.58, .04); group.add(top);
  const velvet = Finishes.velvet('#5a1432');
  mesh(top, new THREE.CylinderGeometry(.36, .42, .14, 24), velvet, 0, .07, 0);
  const crown = new THREE.Group(); crown.position.y = .34; top.add(crown);
  mesh(crown, new THREE.CylinderGeometry(.26, .21, .2, 16, 1, true), trim, 0, 0, 0);
  mesh(crown, new THREE.TorusGeometry(.22, .022, 10, 32), trim, 0, -.09, 0).rotation.x = Math.PI / 2;
  const ruby = new THREE.MeshPhysicalMaterial({ color: '#d82c52', emissive: '#6e0d24', emissiveIntensity: .4, roughness: .08, clearcoat: 1 });
  for (let i = 0; i < 8; i++) {
    const a = i / 8 * Math.PI * 2;
    mesh(crown, new THREE.ConeGeometry(.038, .16, 5), trim, Math.cos(a) * .24, .16, Math.sin(a) * .24);
    mesh(crown, new THREE.SphereGeometry(.028, 12, 10), i % 2 ? ruby : trim, Math.cos(a) * .25, .02, Math.sin(a) * .25);
  }
  const orb = mesh(crown, new THREE.SphereGeometry(.11, 20, 14), ruby, 0, .04, 0);
  return (t, active) => {
    crown.rotation.y = t * (active ? 2.1 : .48);
    orb.scale.setScalar(1 + Math.sin(t * 4) * .04);
  };
}

function decoTopper(group, station, trim) {
  const top = new THREE.Group(); top.position.set(0, 2.58, .04); group.add(top);
  mesh(top, new THREE.BoxGeometry(.76, .1, .28), Finishes.lacquer('#14161c', .2), 0, .05, 0);
  const fan = new THREE.Group(); fan.position.y = .12; top.add(fan);
  const rays = [];
  for (let i = -4; i <= 4; i++) {
    const a = i * .22;
    const h = .58 - Math.abs(i) * .065;
    const ray = mesh(fan, new THREE.BoxGeometry(.055, h, .04), i % 2 === 0 ? trim : Finishes.lacquer('#222838', .25), Math.sin(a) * (h * .42), Math.cos(a) * (h * .42), 0);
    ray.rotation.z = -a;
    rays.push(ray);
  }
  const crest = mesh(top, new THREE.OctahedronGeometry(.11, 0), new THREE.MeshPhysicalMaterial({ color: '#f0d88c', emissive: '#b48a28', emissiveIntensity: .48, metalness: .7, roughness: .18 }), 0, .42, .05);
  return (t, active) => {
    crest.rotation.y = t * (active ? 2.6 : .7);
    const pulse = active ? 1 + Math.sin(t * 8) * .08 : 1;
    fan.scale.setScalar(pulse);
  };
}

export const EXOTIC_TOPPERS = {
  pharaoh: pharaohTopper,
  atlantis: atlantisTopper,
  nebula: nebulaTopper,
  caldera: calderaTopper,
  imperial: imperialTopper,
  glacier: glacierTopper,
  rainforest: rainforestTopper,
  crown: crownTopper,
  deco: decoTopper,
};

export const EXOTIC_STOOL_VELVET = {
  pharaoh: '#1c1812',
  atlantis: '#0f3f52',
  nebula: '#1d224a',
  caldera: '#4a1b18',
  imperial: '#5d1822',
  glacier: '#1b3854',
  rainforest: '#123f2c',
  crown: '#4f1430',
  deco: '#1b2236',
};

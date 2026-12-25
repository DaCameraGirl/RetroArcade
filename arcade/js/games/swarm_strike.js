import * as THREE from 'three';
import { Input } from '../core/input.js';
import { Audio } from '../core/audio.js';
import { Save } from '../core/save.js';
import { Fx, glowSprite } from '../core/fx.js';
import { model, disposeTree, canvasTexture, Animator } from '../core/assets.js';
import { attachArcadePlayerAvatar } from '../lobby/avatar.js';

const clamp = THREE.MathUtils.clamp;

// Six sectors of three stages each: two swarm stages (the second is a
// no-fire challenge stage in even sectors) and a Hive Queen boss stage.
const SECTORS = [
  { name: 'Ringworld Approach', species: 'drone', bg: '#0d1324', planet: [0x3d5580, 0x152a4e], ring: 0xd7b77a, nebula: ['#4a78c2', '#c48b9f'], debris: 'rock', palette: [[0x8fb3d9, 0xd7b77a], [0xc48b9f, 0x8fb3d9], [0xd7b77a, 0xc97070]] },
  { name: 'Frost Nebula', species: 'mantis', bg: '#0c1828', planet: [0x7fb8d8, 0x123c55], ring: 0xcbd5e1, nebula: ['#4a78c2', '#8fb3d9'], debris: 'ice', palette: [[0xbfe8ff, 0x6ba8d6], [0x8fb3d9, 0xe2e8f0], [0x4a78c2, 0xbfe8ff]] },
  { name: 'Ember Belt', species: 'hornet', bg: '#191218', planet: [0xc86438, 0x541a10], ring: 0xd7b77a, nebula: ['#d47a42', '#d7b77a'], debris: 'lava', palette: [[0xd7b77a, 0x252028], [0xc97b4b, 0x352520], [0xe6c17a, 0x3a2a24]] },
  { name: 'Derelict Fleet', species: 'scarab', bg: '#0e171e', planet: [0x4b7868, 0x142a24], ring: 0x9fd8b0, nebula: ['#3c8c6e', '#c9a467'], debris: 'wreck', palette: [[0x3d9978, 0xd7b77a], [0x5f9a84, 0xcbd5e1], [0x6fa882, 0x386654]] },
  { name: 'Void Core', species: 'wraith', bg: '#100d20', planet: [0x36245c, 0x6a4ba8], ring: 0xb896e0, nebula: ['#6a4ba8', '#b85b7a'], debris: 'shard', palette: [[0xb896e0, 0xd990b8], [0x8c74cc, 0xe2e8f0], [0xc878a0, 0xb896e0]] },
  { name: 'Solar Citadel', species: 'titan', bg: '#15131c', planet: [0xd7b77a, 0x4a3418], ring: 0xe2e8f0, nebula: ['#d7b77a', '#4a78c2'], debris: 'wreck', palette: [[0xd7b77a, 0xf2e4c4], [0xc9a467, 0x8fb3d9], [0x7c9ed9, 0xd7b77a]] },
];
const sectorIndexOf = level => Math.floor((level - 1) / 3) % SECTORS.length;
const sectorOf = level => SECTORS[sectorIndexOf(level)];
const stageKind = level => {
  const k = (level - 1) % 3, sector = Math.floor((level - 1) / 3);
  return k === 2 ? 'boss' : k === 1 && sector % 2 === 1 ? 'challenge' : 'swarm';
};

const WEAPONS = {
  spread: { color: 0xd7b77a, hex: '#d7b77a', label: 'SPREAD' },
  pierce: { color: 0x6fa8e8, hex: '#6fa8e8', label: 'PIERCE' },
  seeker: { color: 0x3d9978, hex: '#3d9978', label: 'SEEKER' },
  shield: { color: 0x8fb3d9, hex: '#8fb3d9', label: 'SHIELD' },
};
const WEAPON_KEYS = Object.keys(WEAPONS);

const _alienMatCache = new Map();
function alienMats(species, tier, color, accent) {
  const key = `${species}:${tier}`;
  if (!_alienMatCache.has(key)) {
    const body = new THREE.MeshPhysicalMaterial({ color, emissive: color, emissiveIntensity: .12, metalness: .45, roughness: .32, clearcoat: .4 });
    const wing = new THREE.MeshPhysicalMaterial({ color: accent, emissive: accent, emissiveIntensity: .35, metalness: .2, roughness: .25, transparent: species === 'mantis' || species === 'wraith', opacity: .8, side: THREE.DoubleSide });
    body.userData.shared = true;
    wing.userData.shared = true;
    _alienMatCache.set(key, { body, wing });
  }
  return _alienMatCache.get(key);
}

function buildAlien(tier, species, palette) {
  const g = new THREE.Group();
  const [color, accent] = palette[tier];
  const { body: sharedBody, wing: wingMat } = alienMats(species, tier, color, accent);
  // Tier 0 elites get a cloned body material so damage tinting stays per-enemy.
  const bodyMat = tier === 0 ? sharedBody.clone() : sharedBody;
  if (tier === 0) bodyMat.userData.shared = false;
  g.userData.bodyMat = bodyMat; g.userData.baseColor = color;
  const size = tier === 0 ? 1.2 : 1;
  const wings = [];
  if (species === 'drone') {
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(.22 * size, 1), bodyMat); core.scale.set(1.1, .6, 1.3); g.add(core);
    for (const sx of [-1, 1]) {
      const w = new THREE.Mesh(new THREE.BoxGeometry(.28 * size, .05, .2 * size), wingMat);
      w.position.set(sx * .24, 0, .02); w.rotation.y = sx * -.35; g.add(w); wings.push(w);
    }
  } else if (species === 'mantis') {
    const thorax = new THREE.Mesh(new THREE.CapsuleGeometry(.09 * size, .34 * size, 4, 10), bodyMat); thorax.rotation.x = Math.PI / 2; g.add(thorax);
    const head = new THREE.Mesh(new THREE.ConeGeometry(.1 * size, .16, 3), bodyMat); head.rotation.x = Math.PI / 2; head.position.z = .28 * size; g.add(head);
    for (const sx of [-1, 1]) {
      const scythe = new THREE.Mesh(new THREE.ConeGeometry(.03, .34 * size, 5), wingMat); scythe.rotation.set(Math.PI / 2, 0, sx * .6); scythe.position.set(sx * .12, 0, .26); g.add(scythe);
      const w = new THREE.Mesh(new THREE.PlaneGeometry(.42 * size, .16 * size), wingMat); w.rotation.x = -Math.PI / 2; w.position.set(sx * .26, .03, -.04); g.add(w); wings.push(w);
    }
  } else if (species === 'hornet') {
    for (let i = 0; i < 3; i++) {
      const seg = new THREE.Mesh(new THREE.SphereGeometry((.13 - i * .02) * size, 12, 8), i % 2 ? new THREE.MeshStandardMaterial({ color: accent, roughness: .5 }) : bodyMat);
      seg.position.z = (.14 - i * .16) * size; seg.scale.set(1, .85, 1.1); g.add(seg);
    }
    const sting = new THREE.Mesh(new THREE.ConeGeometry(.04, .16, 6), wingMat); sting.rotation.x = -Math.PI / 2; sting.position.z = -.38 * size; g.add(sting);
    for (const sx of [-1, 1]) {
      const w = new THREE.Mesh(new THREE.CircleGeometry(.17 * size, 12), new THREE.MeshBasicMaterial({ color: 0xfff3d0, transparent: true, opacity: .45, side: THREE.DoubleSide }));
      w.rotation.x = -Math.PI / 2; w.scale.set(1.5, 1, 1); w.position.set(sx * .24, .1, .02); g.add(w); wings.push(w);
    }
  } else if (species === 'scarab') {
    const shell = new THREE.Mesh(new THREE.SphereGeometry(.24 * size, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), bodyMat); shell.scale.set(1, .6, 1.25); g.add(shell);
    const seam = new THREE.Mesh(new THREE.BoxGeometry(.015, .1, .58 * size), wingMat); seam.position.y = .1; g.add(seam);
    for (const sx of [-1, 1]) for (const z of [-.12, 0, .12]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(.012, .012, .18, 4), wingMat); leg.rotation.z = sx * 1.1; leg.position.set(sx * .24, -.02, z); g.add(leg);
    }
    // Curved frontal armor plate (chipped on first non-pierce frontal hit).
    const armorMat = new THREE.MeshStandardMaterial({ color: 0xd7b77a, emissive: 0x4a78c2, emissiveIntensity: .3, metalness: .8, roughness: .22 });
    const armor = new THREE.Mesh(new THREE.BoxGeometry(.44 * size, .14 * size, .07), armorMat);
    armor.position.set(0, .02, .29 * size);
    g.add(armor);
    g.userData.armorMesh = armor;
    for (const sx of [-1, 1]) { const w = new THREE.Object3D(); g.add(w); wings.push(w); }
  } else if (species === 'titan') {
    const hull = new THREE.Mesh(new THREE.OctahedronGeometry(.26 * size, 0), bodyMat); hull.scale.set(1.25, .52, 1.35); g.add(hull);
    const halo = new THREE.Mesh(new THREE.TorusGeometry(.28 * size, .035, 6, 18), wingMat); halo.rotation.x = Math.PI / 2; g.add(halo);
    for (const sx of [-1, 1]) {
      const pod = new THREE.Mesh(new THREE.BoxGeometry(.16 * size, .08, .36 * size), wingMat);
      pod.position.set(sx * .28 * size, .02, -.02); g.add(pod); wings.push(pod);
    }
  } else {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(.2 * size, .045, 8, 24), bodyMat); ring.rotation.x = Math.PI / 2; g.add(ring);
    const core = new THREE.Mesh(new THREE.SphereGeometry(.1 * size, 12, 10), new THREE.MeshBasicMaterial({ color: accent, toneMapped: false })); g.add(core);
    for (const sx of [-1, 1]) {
      const w = new THREE.Mesh(new THREE.ConeGeometry(.07, .3 * size, 4), wingMat); w.rotation.z = sx * Math.PI / 2; w.position.x = sx * .3; g.add(w); wings.push(w);
    }
  }
  if (tier === 0) {
    for (const sx of [-1, 1]) {
      const horn = new THREE.Mesh(new THREE.ConeGeometry(.06, .22, 6), wingMat);
      horn.rotation.x = Math.PI / 2; horn.position.set(sx * .14, .07, .26); g.add(horn);
    }
  }
  g.userData.wings = wings;
  return g;
}

function buildQueen(sector, sectorIdx) {
  const [color, accent] = sector.palette[0];
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshPhysicalMaterial({ color, emissive: color, emissiveIntensity: .18, metalness: .5, roughness: .3, clearcoat: .6 });
  const accentMat = new THREE.MeshPhysicalMaterial({ color: accent, emissive: accent, emissiveIntensity: .5, metalness: .3, roughness: .25, side: THREE.DoubleSide });
  g.userData.bodyMat = bodyMat; g.userData.baseColor = color;
  const abdomen = new THREE.Mesh(new THREE.SphereGeometry(.7, 24, 16), bodyMat); abdomen.scale.set(1, .6, 1.35); abdomen.position.z = -.5; g.add(abdomen);
  const thorax = new THREE.Mesh(new THREE.SphereGeometry(.48, 20, 14), bodyMat); thorax.position.z = .35; thorax.scale.set(1, .7, 1); g.add(thorax);
  const eye = new THREE.Mesh(new THREE.SphereGeometry(.16, 14, 10), new THREE.MeshBasicMaterial({ color: 0xf4e4bc, toneMapped: false })); eye.position.set(0, .12, .78); g.add(eye);
  for (let i = 0; i < 5; i++) {
    const spike = new THREE.Mesh(new THREE.ConeGeometry(.07, .42, 6), accentMat);
    spike.position.set((i - 2) * .17, .42, .35 - Math.abs(i - 2) * .05); spike.rotation.x = -.3; g.add(spike);
  }
  const wings = [];
  for (const sx of [-1, 1]) {
    const shape = new THREE.Shape(); shape.moveTo(0, 0); shape.quadraticCurveTo(sx * 1.4, .9, sx * 2.1, .1); shape.quadraticCurveTo(sx * 1.3, -.5, 0, -.2);
    const w = new THREE.Mesh(new THREE.ShapeGeometry(shape), accentMat); w.rotation.x = -Math.PI / 2; w.position.set(sx * .3, .1, 0); g.add(w); wings.push(w);
  }
  const bar = new THREE.Mesh(new THREE.BoxGeometry(2.2, .06, .06), new THREE.MeshBasicMaterial({ color: 0xd7b77a, toneMapped: false }));
  bar.position.set(0, 1.0, 0); g.add(bar);

  // Sector-specific Queen superstructure & mechanics hooks
  if (sectorIdx === 0) {
    // Sector 0: Ringworld Carrier Queen with twin orbital gyro rings
    const rings = [];
    for (const r of [.95, 1.25]) {
      const halo = new THREE.Mesh(new THREE.TorusGeometry(r, .035, 8, 32), accentMat);
      halo.rotation.x = Math.PI / 2; halo.position.y = .15; g.add(halo); rings.push(halo);
    }
    g.userData.queenRings = rings;
  } else if (sectorIdx === 1) {
    // Sector 1: Frost Nebula Cryo Matriarch with 2 orbiting ice barrier shields
    const barriers = [];
    const iceMat = new THREE.MeshPhysicalMaterial({ color: 0xbfe8ff, emissive: 0x4a78c2, emissiveIntensity: .55, roughness: .12, metalness: .2, transparent: true, opacity: .78 });
    for (let i = 0; i < 2; i++) {
      const shield = new THREE.Mesh(new THREE.BoxGeometry(.75, .42, .12), iceMat.clone());
      shield.position.set(i === 0 ? -.95 : .95, .1, 1.05);
      g.add(shield);
      barriers.push({ mesh: shield, angle: i * Math.PI, hp: 3, maxHp: 3, alive: true });
    }
    g.userData.barriers = barriers;
  } else if (sectorIdx === 2) {
    // Sector 2: Ember Belt Cinder Brood Queen with flank wasp brood pods
    const podMat = new THREE.MeshStandardMaterial({ color: 0xc86438, emissive: 0xd7b77a, emissiveIntensity: .5, metalness: .4, roughness: .35 });
    for (const sx of [-1, 1]) {
      const pod = new THREE.Mesh(new THREE.SphereGeometry(.26, 12, 10), podMat);
      pod.scale.set(.85, .8, 1.4); pod.position.set(sx * .82, .05, .1); g.add(pod);
    }
  } else if (sectorIdx === 3) {
    // Sector 3: Derelict Scarab Dreadnought with 3 armored carapace segments
    const carapace = [];
    const plateMat = new THREE.MeshStandardMaterial({ color: 0xc9a467, emissive: 0x26483d, emissiveIntensity: .35, metalness: .82, roughness: .24 });
    for (let i = -1; i <= 1; i++) {
      const seg = new THREE.Mesh(new THREE.BoxGeometry(.64, .34, .22), plateMat.clone());
      seg.position.set(i * .7, .05, 1.0);
      g.add(seg);
      carapace.push({ mesh: seg, offsetX: i * .7, hp: 4, maxHp: 4, alive: true });
    }
    g.userData.carapace = carapace;
  } else if (sectorIdx === 4) {
    // Sector 4: Void Core Wraith Queen with phase-blink halo + twin telegraph lasers
    const voidHalo = new THREE.Mesh(new THREE.TorusGeometry(1.05, .045, 10, 36), new THREE.MeshBasicMaterial({ color: 0xb896e0, transparent: true, opacity: .75, toneMapped: false }));
    voidHalo.rotation.x = Math.PI / 2; g.add(voidHalo);
    const sights = [];
    const sightMat = new THREE.MeshBasicMaterial({ color: 0xd990b8, transparent: true, opacity: 0, toneMapped: false });
    for (const sx of [-.55, .55]) {
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(.025, .025, 13, 8), sightMat);
      beam.rotation.x = Math.PI / 2; beam.position.set(sx, -.1, 6.8);
      g.add(beam); sights.push(beam);
    }
    g.userData.voidHalo = voidHalo; g.userData.sights = sights; g.userData.sightMat = sightMat;
  } else {
    // Sector 5: Solar Citadel Sovereign with twin articulated flank turrets & sweeping solar beam
    const turretMat = new THREE.MeshStandardMaterial({ color: 0xd7b77a, metalness: .78, roughness: .22 });
    const turrets = [];
    for (const sx of [-1, 1]) {
      const tGroup = new THREE.Group();
      tGroup.position.set(sx * 1.15, .14, .35);
      const base = new THREE.Mesh(new THREE.CylinderGeometry(.18, .22, .2, 12), turretMat); tGroup.add(base);
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(.045, .06, .65, 8), turretMat);
      barrel.rotation.x = Math.PI / 2; barrel.position.z = .36; tGroup.add(barrel);
      g.add(tGroup); turrets.push(tGroup);
    }
    const beamMat = new THREE.MeshBasicMaterial({ color: 0xf4e4bc, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
    const solarBeam = new THREE.Mesh(new THREE.ConeGeometry(.42, 14, 16, 1, true), beamMat);
    solarBeam.rotation.x = -Math.PI / 2; solarBeam.position.set(0, -.12, 7.2);
    g.add(solarBeam);
    g.userData.turrets = turrets; g.userData.solarBeam = solarBeam; g.userData.beamMat = beamMat;
  }

  g.userData.wings = wings; g.userData.bar = bar;
  return g;
}

export function createSwarmStrike(ctx) {
  const id = 'swarm-strike';
  const scene = new THREE.Scene(); scene.background = new THREE.Color('#0d1324');
  scene.fog = new THREE.Fog('#0d1324', 22, 52);
  scene.add(new THREE.HemisphereLight(0xd9e0e8, 0x2a3248, 1.64));
  const sun = new THREE.DirectionalLight(0xffe1c2, 1.85); sun.position.set(-6, 10, 5); scene.add(sun);
  const camera = new THREE.PerspectiveCamera(53, innerWidth / innerHeight, .1, 80);
  camera.position.set(0, 9.8, 15.8); camera.lookAt(0, .2, 0);

  // Sleek lower-deck command seat & flight console with visor and dual flight sticks.
  const cockpit = new THREE.Group();
  cockpit.position.set(-7.1, -.48, 8.15);
  cockpit.rotation.y = .46;
  scene.add(cockpit);
  const podNavy = new THREE.MeshStandardMaterial({ color: 0x152a4e, metalness: .65, roughness: .32 });
  const podSilver = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: .82, roughness: .26 });
  const podGold = new THREE.MeshStandardMaterial({ color: 0xd7b77a, metalness: .78, roughness: .24 });
  const podBase = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.32, .22, 12), podNavy);
  podBase.position.y = .08; cockpit.add(podBase);
  const podRim = new THREE.Mesh(new THREE.TorusGeometry(1.16, .04, 8, 24), podGold);
  podRim.rotation.x = Math.PI / 2; podRim.position.y = .19; cockpit.add(podRim);
  const seatBack = new THREE.Mesh(new THREE.BoxGeometry(.72, 1.12, .16), podNavy);
  seatBack.position.set(0, .74, -.42); seatBack.rotation.x = -.14; cockpit.add(seatBack);
  const headRest = new THREE.Mesh(new THREE.BoxGeometry(.42, .24, .14), podSilver);
  headRest.position.set(0, 1.36, -.5); cockpit.add(headRest);
  const consoleDash = new THREE.Mesh(new THREE.BoxGeometry(1.24, .26, .34), podNavy);
  consoleDash.position.set(0, .72, .68); consoleDash.rotation.x = .32; cockpit.add(consoleDash);
  const visorMat = new THREE.MeshBasicMaterial({ color: 0x4a78c2, transparent: true, opacity: .28, side: THREE.DoubleSide, toneMapped: false });
  const flightVisor = new THREE.Mesh(new THREE.CylinderGeometry(.72, .78, .38, 16, 1, true, -Math.PI * .34, Math.PI * .68), visorMat);
  flightVisor.position.set(0, 1.06, .36); flightVisor.rotation.y = Math.PI; cockpit.add(flightVisor);
  const novaBarMat = new THREE.MeshBasicMaterial({ color: 0xd7b77a, toneMapped: false });
  const novaBar = new THREE.Mesh(new THREE.BoxGeometry(.88, .05, .05), novaBarMat);
  novaBar.position.set(0, .89, .58); cockpit.add(novaBar);
  const flightSticks = [];
  for (const sx of [-1, 1]) {
    const bolster = new THREE.Mesh(new THREE.BoxGeometry(.18, .28, .66), podSilver);
    bolster.position.set(sx * .56, .62, .18); cockpit.add(bolster);
    const stickPivot = new THREE.Group(); stickPivot.position.set(sx * .56, .76, .42); cockpit.add(stickPivot);
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(.028, .034, .28, 8), podSilver);
    shaft.position.y = .13; stickPivot.add(shaft);
    const tipMat = new THREE.MeshBasicMaterial({ color: sx < 0 ? 0x8fb3d9 : 0xd7b77a, toneMapped: false });
    const gripCap = new THREE.Mesh(new THREE.SphereGeometry(.045, 8, 8), tipMat);
    gripCap.position.y = .28; stickPivot.add(gripCap);
    flightSticks.push({ pivot: stickPivot, tipMat, side: sx });
  }

  const playerAv = attachArcadePlayerAvatar(scene, Save.settings.avatar, {
    name: 'Swarm Strike player', position: [-7.1, -.3, 8.15], rotationY: Math.PI - .46, scale: 1.38, grip: 'blaster',
  });

  // Sector backdrop: planet with ring, nebula clouds, starfield and a debris field.
  const planetMat = new THREE.MeshStandardMaterial({ roughness: .9, fog: false });
  const planet = new THREE.Mesh(new THREE.SphereGeometry(5.2, 32, 20), planetMat);
  planet.position.set(0, -4.5, -22); scene.add(planet);
  const ringMat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, transparent: true, opacity: .4, fog: false });
  const ring = new THREE.Mesh(new THREE.RingGeometry(6.1, 7.6, 64), ringMat);
  ring.position.copy(planet.position); ring.rotation.x = -.62; scene.add(ring);
  const nebulaTex = canvasTexture(256, 256, (g, w) => {
    const grad = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
    grad.addColorStop(0, 'rgba(255,255,255,.55)'); grad.addColorStop(.5, 'rgba(255,255,255,.18)'); grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad; g.fillRect(0, 0, w, w);
  });
  const nebulae = [[-12, 4, -26, 16], [11, 6, -28, 20], [-3, 9, -30, 14], [16, -1, -24, 11]].map(([x, y, z, s], i) => {
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: nebulaTex, transparent: true, opacity: .55, depthWrite: false, fog: false }));
    sprite.position.set(x, y, z); sprite.scale.set(s, s * .7, 1); sprite.userData.index = i; scene.add(sprite);
    return sprite;
  });
  const starCount = 450, starPos = new Float32Array(starCount * 3);
  for (let i = 0; i < starCount; i++) { starPos[i * 3] = Math.random() * 28 - 14; starPos[i * 3 + 1] = Math.random() * 8 - 3; starPos[i * 3 + 2] = Math.random() * 26 - 15; }
  const starGeo = new THREE.BufferGeometry(); starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  scene.add(new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xcbd5e1, size: .075 })));
  const DEBRIS = 26;
  const debrisGeos = { rock: new THREE.DodecahedronGeometry(.4, 0), ice: new THREE.OctahedronGeometry(.42, 0), lava: new THREE.DodecahedronGeometry(.38, 0), wreck: new THREE.BoxGeometry(.9, .2, .5), shard: new THREE.TetrahedronGeometry(.45, 0) };
  const debrisMats = {
    rock: new THREE.MeshStandardMaterial({ color: 0x5a5a66, roughness: .95 }),
    ice: new THREE.MeshPhysicalMaterial({ color: 0xcfeeff, roughness: .1, transmission: .2, metalness: .1 }),
    lava: new THREE.MeshStandardMaterial({ color: 0x3a1a12, emissive: 0xc86438, emissiveIntensity: .45, roughness: .8 }),
    wreck: new THREE.MeshStandardMaterial({ color: 0x6a7480, metalness: .8, roughness: .45 }),
    shard: new THREE.MeshStandardMaterial({ color: 0x3a2060, emissive: 0x6a4ba8, emissiveIntensity: .5, roughness: .3 }),
  };
  let debris = new THREE.InstancedMesh(debrisGeos.rock, debrisMats.rock, DEBRIS);
  const debrisState = Array.from({ length: DEBRIS }, () => ({ x: (Math.random() < .5 ? -1 : 1) * (8 + Math.random() * 6), y: -1.5 - Math.random() * 3, z: Math.random() * 30 - 22, s: .5 + Math.random() * 1.2, r: Math.random() * 6, spin: Math.random() - .5 }));
  scene.add(debris);
  const dummy = new THREE.Object3D();
  let sectorIndex = -1;
  function applySector(level) {
    const index = sectorIndexOf(level);
    if (index === sectorIndex) return;
    sectorIndex = index;
    const s = SECTORS[index];
    scene.background.set(s.bg); scene.fog.color.set(s.bg);
    planetMat.color.setHex(s.planet[0]); planetMat.emissive.setHex(s.planet[1]); planetMat.emissiveIntensity = .55;
    ringMat.color.setHex(s.ring);
    nebulae.forEach((n, i) => n.material.color.set(s.nebula[i % 2]));
    scene.remove(debris);
    debris = new THREE.InstancedMesh(debrisGeos[s.debris], debrisMats[s.debris], DEBRIS);
    scene.add(debris);
  }

  const fx = new Fx(scene, ctx.renderer.preset.particles, 700);
  const fighter = new THREE.Group(); fighter.position.set(0, .4, 5.8); scene.add(fighter);
  const hull = new THREE.Mesh(new THREE.ConeGeometry(.38, .9, 6), new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: .6, roughness: .22 }));
  hull.rotation.x = -Math.PI / 2; fighter.add(hull);
  const wingman = new THREE.Group(); wingman.position.set(.68, 0, 0); wingman.visible = false; fighter.add(wingman);
  const fighterGlow = glowSprite('#d7b77a', 1.4, .4); fighterGlow.position.z = .35; fighter.add(fighterGlow);
  const fighterShield = new THREE.Mesh(new THREE.SphereGeometry(.72, 16, 12), new THREE.MeshBasicMaterial({ color: 0x8fb3d9, transparent: true, opacity: .28, wireframe: true }));
  fighterShield.visible = false; fighter.add(fighterShield);
  // Protective sapphire energy ring for the 'shield' weapon core pickup.
  const coreShieldRing = new THREE.Mesh(new THREE.TorusGeometry(.76, .035, 10, 36), new THREE.MeshBasicMaterial({ color: 0x4a78c2, transparent: true, opacity: .88, toneMapped: false }));
  coreShieldRing.rotation.x = Math.PI / 2; coreShieldRing.visible = false; fighter.add(coreShieldRing);

  let disposed = false;
  model('ship_b', { height: .65 }).then(fig => {
    if (disposed) return; fig.traverse(o => { o.userData.sharedAsset = true; });
    fig.position.y = -.32; fighter.add(fig); hull.visible = false;
  }).catch(() => {});
  model('ship_b', { height: .52 }).then(fig => {
    if (disposed) return; fig.traverse(o => { o.userData.sharedAsset = true; });
    fig.position.y = -.26; wingman.add(fig);
  }).catch(() => {});

  const boltGeo = new THREE.BoxGeometry(.09, .09, .42);
  const pierceGeo = new THREE.BoxGeometry(.1, .1, .92);
  const seekerGeo = new THREE.OctahedronGeometry(.11, 0);
  const heavyBoltGeo = new THREE.SphereGeometry(.13, 10, 8);
  const pickupCoreGeo = new THREE.OctahedronGeometry(.22, 0);
  const pickupRingGeo = new THREE.TorusGeometry(.32, .022, 6, 20);

  const boltMat = new THREE.MeshBasicMaterial({ color: 0xe2e8f0, toneMapped: false });
  const spreadBoltMat = new THREE.MeshBasicMaterial({ color: 0xd7b77a, toneMapped: false });
  const pierceBoltMat = new THREE.MeshBasicMaterial({ color: 0x8fb3d9, toneMapped: false });
  const seekerBoltMat = new THREE.MeshBasicMaterial({ color: 0x5ec49e, toneMapped: false });
  const enemyBoltMat = new THREE.MeshBasicMaterial({ color: 0xd9687a, toneMapped: false });
  const heavyEnemyMat = new THREE.MeshBasicMaterial({ color: 0xd7b77a, toneMapped: false });
  const iceEnemyMat = new THREE.MeshBasicMaterial({ color: 0xbfe8ff, toneMapped: false });
  const beamGeo = new THREE.ConeGeometry(.85, 3.2, 24), beamMat = new THREE.MeshBasicMaterial({ color: 0x8fb3d9, transparent: true, opacity: .18, depthWrite: false, side: THREE.DoubleSide });

  const banner = document.createElement('div');
  banner.style.cssText = 'position:fixed;left:50%;top:30%;transform:translateX(-50%);pointer-events:none;z-index:24;text-align:center;font:800 clamp(20px,4.4vw,40px) system-ui;color:#fff;text-shadow:0 2px 14px #000;opacity:0;transition:opacity .4s';
  document.body.appendChild(banner);
  let bannerTimer = 0;

  let drones = [], shots = [], enemyShots = [], pickups = [], waveToken = 0, lionAnims = [];
  let score = 0, lives = 3, level = 1, state = 'ready', elapsed = 0, fireCooldown = 0, enemyCooldown = 1.2, formationX = 0, invulnerable = 0, shotsFired = 0, diveTimer = 2.6, twin = false, captured = false;
  let challengeHits = 0, challengeTotal = 0, challengePatternIdx = 0;
  let weapon = null, weaponTime = 0, shield = false, novaCharge = 100, novaFlash = 0, grazeCount = 0;

  function clearArray(a) { for (const x of a) scene.remove(x.mesh); a.length = 0; }
  function hudLine() {
    const kind = stageKind(level), sector = sectorOf(level);
    const boss = drones.find(d => d.boss && d.alive);
    const weapTxt = weapon ? ` · ${WEAPONS[weapon].label} ${Math.ceil(weaponTime)}s` : '';
    const shieldTxt = shield ? ' · SHIELD' : '';
    const novaTxt = novaCharge >= 100 ? ' · NOVA READY [X]' : ` · NOVA ${Math.floor(novaCharge)}%`;
    ctx.hud({ score, hi: Save.hi(id), lives: '♥'.repeat(Math.max(lives, 0)), title: 'SWARM STRIKE',
      level: `STAGE ${level} · ${sector.name}${kind === 'challenge' ? ' · CHALLENGE' : kind === 'boss' ? ` · HIVE QUEEN${boss ? ` ${Math.ceil(boss.hp / boss.maxHp * 100)}%` : ''}` : ''}${weapTxt}${shieldTxt}${novaTxt}` });
  }
  function spawnWeaponCore(pos, forcedType = null) {
    const type = forcedType || WEAPON_KEYS[Math.floor(Math.random() * WEAPON_KEYS.length)];
    const cfg = WEAPONS[type];
    const mesh = new THREE.Group();
    const core = new THREE.Mesh(pickupCoreGeo, new THREE.MeshStandardMaterial({ color: cfg.color, emissive: cfg.color, emissiveIntensity: .65, metalness: .45, roughness: .22 }));
    const gyro = new THREE.Mesh(pickupRingGeo, new THREE.MeshBasicMaterial({ color: 0xe2e8f0, transparent: true, opacity: .75, toneMapped: false }));
    gyro.rotation.x = Math.PI / 3;
    mesh.add(core, gyro, glowSprite(cfg.hex, .95, .45));
    mesh.position.set(clamp(pos.x, -5.8, 5.8), .5, clamp(pos.z, -5.5, 2.5));
    scene.add(mesh);
    pickups.push({ mesh, gyro, type });
  }
  function spawnBomberWasp(origin, side) {
    const sector = sectorOf(level);
    const mesh = buildAlien(1, 'hornet', sector.palette);
    mesh.position.set(origin.x + side * .9, .58, origin.z + .4);
    scene.add(mesh);
    drones.push({
      mesh, tier: 1, hp: 1, maxHp: 1, x: origin.x + side * .9, z: origin.z + .4, row: 1, alive: true,
      entryT: 1, entrySide: side, diving: 3.4, divePhase: 0, diveX: mesh.position.x,
      captor: false, beam: null, captive: null, flash: 0, armor: 0, blinked: false, strafeT: 0,
    });
  }
  function newWave() {
    const token = ++waveToken;
    lionAnims.length = 0;
    clearArray(drones); clearArray(shots); clearArray(enemyShots); clearArray(pickups);
    formationX = 0; enemyCooldown = 1.1; diveTimer = 2.1; captured = false; challengePatternIdx = 0;
    applySector(level);
    const sIdx = sectorIndexOf(level), sector = SECTORS[sIdx], kind = stageKind(level), loop = Math.floor((level - 1) / 18);
    const rows = kind === 'boss' ? 2 : 4, cols = 8, form = (level - 1) % 4;
    for (let row = 0; row < rows; row++) for (let col = 0; col < cols; col++) {
      if (kind === 'boss' && (col === 0 || col === 7)) continue;
      if (kind !== 'boss') {
        if (form === 1 && (col === 3 || col === 4) && row > 0) continue;
        if (form === 2 && Math.abs(col - 3.5) + row > 5) continue;
        if (form === 3 && (row + col) % 2 === 1 && row > 0) continue;
      }
      const tier = row === 0 ? 0 : row === 1 ? 1 : 2;
      const mesh = buildAlien(tier, sector.species, sector.palette);
      const baseX = (col - (cols - 1) / 2) * 1.18, baseZ = (kind === 'boss' ? -2.8 : -5.4) + row * .84;
      const entrySide = col < cols / 2 ? -1 : 1;
      const delay = (row * cols + (entrySide < 0 ? col : cols - 1 - col)) * .05;
      mesh.position.set(entrySide * 9, .8, -8);
      scene.add(mesh);
      const captor = row === 0 && col === 3 && kind !== 'boss';
      const hp = (tier === 0 ? 2 : 1) + (sector.species === 'titan' && tier === 0 ? 1 : 0) + (loop > 0 && tier === 0 ? 1 : 0);
      const armor = sector.species === 'scarab' ? (tier === 0 ? 2 : 1) : 0;
      const drone = {
        mesh, tier, hp, maxHp: hp, x: baseX, z: baseZ, row, alive: true, entryT: -delay, entrySide,
        diving: 0, divePhase: 0, diveX: baseX, captor, beam: null, captive: null, flash: 0,
        armor, blinked: false, strafeT: 0, challengeMode: null,
      };
      if (captor) {
        const beam = new THREE.Mesh(beamGeo, beamMat);
        beam.rotation.x = Math.PI / 2; beam.position.z = 1.6; beam.visible = false;
        mesh.add(beam); drone.beam = beam;
      }
      if (row === 0 && kind !== 'boss') {
        // Lionfish emblem rides the boss row with animated head, tail, and fins.
        model('lionfish', { height: .92 }).then(fig => {
          if (disposed || token !== waveToken) return;
          fig.traverse(o => { o.userData.sharedAsset = true; });
          fig.position.set(0, .22, 0); mesh.add(fig);
          const a = new Animator(fig); a.play('Walk'); lionAnims.push(a);
        }).catch(() => {});
      }
      drones.push(drone);
    }
    if (kind === 'boss') {
      const mesh = buildQueen(sector, sIdx);
      mesh.position.set(0, .9, -9);
      mesh.scale.setScalar(1.45);
      scene.add(mesh);
      const hp = 28 + Math.floor((level - 1) / 3) * 7;
      drones.push({
        mesh, tier: 0, hp, maxHp: hp, x: 0, z: -5.4, row: -1, alive: true, entryT: 0, entrySide: 0,
        diving: 0, divePhase: 0, diveX: 0, boss: true, sectorIdx: sIdx, flash: 0, volley: 1.8,
        specialTimer: 3.2, blinkPhase: 0, beamCharge: 0, beamSweep: 0, beamX: 0,
      });
    }
    challengeHits = 0; challengeTotal = kind === 'challenge' ? drones.length : 0;
    showBanner(kind === 'boss' ? `HIVE QUEEN<br><small style="font-size:.5em">${sector.name}</small>` : kind === 'challenge' ? `CHALLENGE STAGE<br><small style="font-size:.5em">No return fire · hit them all</small>` : `STAGE ${level}<br><small style="font-size:.5em">${sector.name}</small>`);
    Audio.sfx('levelup');
    hudLine();
  }
  function showBanner(html) { banner.innerHTML = html; banner.style.opacity = '1'; bannerTimer = 2.2; }
  function fire() {
    const cap = weapon === 'spread' ? (twin ? 12 : 9) : weapon === 'pierce' ? (twin ? 6 : 4) : (twin ? 8 : 4);
    if (fireCooldown > 0 || shots.length >= cap) return;
    fireCooldown = weapon === 'pierce' ? .26 : weapon === 'seeker' ? .22 : .17;
    shotsFired++;
    Audio.sfx(weapon === 'pierce' ? 'zap' : 'laser', { vol: .2 });
    const origins = twin ? [-.22, .68] : [0];
    for (const off of origins) {
      if (weapon === 'spread') {
        for (const vx of [-2.6, 0, 2.6]) {
          const mesh = new THREE.Mesh(boltGeo, spreadBoltMat);
          mesh.position.set(fighter.position.x + off, .45, fighter.position.z - .5);
          mesh.rotation.y = -Math.atan2(vx, 13.5);
          scene.add(mesh); shots.push({ mesh, vx, speed: 13.5, kind: 'spread', pierce: 0, hitSet: null });
        }
      } else if (weapon === 'pierce') {
        const mesh = new THREE.Mesh(pierceGeo, pierceBoltMat);
        mesh.position.set(fighter.position.x + off, .45, fighter.position.z - .65);
        scene.add(mesh); shots.push({ mesh, vx: 0, speed: 19.5, kind: 'pierce', pierce: 3, hitSet: new Set() });
      } else if (weapon === 'seeker') {
        const mesh = new THREE.Mesh(seekerGeo, seekerBoltMat);
        mesh.position.set(fighter.position.x + off, .45, fighter.position.z - .5);
        scene.add(mesh); shots.push({ mesh, vx: off < 0 ? -1.4 : 1.4, speed: 12.2, kind: 'seeker', pierce: 0, hitSet: null });
      } else {
        const mesh = new THREE.Mesh(boltGeo, boltMat);
        mesh.position.set(fighter.position.x + off, .45, fighter.position.z - .5);
        scene.add(mesh); shots.push({ mesh, vx: 0, speed: 13.5, kind: 'std', pierce: 0, hitSet: null });
      }
    }
  }
  function triggerSolarNova() {
    if (novaCharge < 100 || state !== 'playing') return false;
    novaCharge = 0; novaFlash = .65;
    invulnerable = Math.max(invulnerable, .9);
    fx.ring(fighter.position, 0xd7b77a, 11.5, .55);
    fx.ring(fighter.position, 0x8fb3d9, 7.8, .42);
    fx.burst(fighter.position, 0xd7b77a, 40, { speed: 10, size: .72, life: .75 });
    fx.shake(.35);
    Audio.sfx('bigExplode'); Audio.sfx('zap');
    for (let i = enemyShots.length - 1; i >= 0; i--) {
      const s = enemyShots[i];
      score += 25;
      fx.burst(s.mesh.position, 0x8fb3d9, 5, { speed: 2, size: .35, life: .3 });
      scene.remove(s.mesh); enemyShots.splice(i, 1);
    }
    const alive = drones.filter(d => d.alive);
    for (const d of alive) {
      if (d.mesh.position.distanceTo(fighter.position) < 9.5 || d.boss) {
        if (d.armor > 0) {
          d.armor = 0;
          if (d.mesh.userData.armorMesh) d.mesh.userData.armorMesh.visible = false;
        }
        damageDrone(d, d.boss ? 5 : 4, true, fighter.position);
      }
    }
    hudLine();
    return true;
  }
  function enemyBolt(from, vx, speedBonus = 0, opts = {}) {
    const geo = opts.heavy ? heavyBoltGeo : boltGeo;
    const mat = opts.ice ? iceEnemyMat : opts.heavy ? heavyEnemyMat : enemyBoltMat;
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(from); mesh.position.y = .45; scene.add(mesh);
    enemyShots.push({ mesh, vx, speed: speedBonus, grazed: false });
  }
  function hurt() {
    if (invulnerable > 0) return;
    if (shield) {
      shield = false; invulnerable = 1.25;
      fx.ring(fighter.position, 0x4a78c2, 2.2, .4);
      fx.burst(fighter.position, 0x8fb3d9, 18, { speed: 3.5 });
      Audio.sfx('bounce'); hudLine(); return;
    }
    if (twin) { twin = false; wingman.visible = false; invulnerable = 1.6; fx.explosion(fighter.position, 0xd7b77a, .6); Audio.sfx('hit'); return; }
    lives--; invulnerable = 2; weapon = null; weaponTime = 0;
    fx.explosion(fighter.position, 0xc48b9f, .8); Audio.sfx('die');
    hudLine();
    if (lives <= 0) { state = 'over'; ctx.gameOver(score); }
  }
  function capture(drone) {
    if (captured || !drone?.alive || state !== 'playing') return false;
    if (lives <= 1) { hurt(); return false; }
    lives--; captured = true; twin = false; wingman.visible = false; invulnerable = 2;
    Audio.sfx('capture'); fx.ring(fighter.position, 0x8fb3d9, 1.3);
    hudLine(); ctx.achieve('swarm-strike:captured');
    const captive = new THREE.Group(); captive.position.set(0, .05, .62); drone.mesh.add(captive); drone.captive = captive;
    const token = waveToken;
    model('ship_b', { height: .36 }).then(fig => {
      if (disposed || token !== waveToken || !drone.alive || !captured) return;
      fig.traverse(o => { o.userData.sharedAsset = true; }); captive.add(fig);
    }).catch(() => {});
    return true;
  }
  function damageDrone(hit, dmg, ignoreArmor, hitPos) {
    if (!hit.alive) return;
    const kind = stageKind(level);
    if (hit.armor > 0 && !ignoreArmor) {
      hit.armor--;
      fx.burst(hitPos, 0xd7b77a, 8, { speed: 2.4 });
      Audio.sfx('bounce', { vol: .4 });
      if (hit.armor <= 0 && hit.mesh.userData.armorMesh) hit.mesh.userData.armorMesh.visible = false;
      return;
    }
    hit.hp -= dmg;
    novaCharge = Math.min(100, novaCharge + 6);
    if (hit.hp > 0) {
      hit.flash = .12;
      if (!hit.boss && hit.tier === 0) { hit.mesh.userData.bodyMat.color.setHex(0xc95a72); hit.mesh.userData.bodyMat.emissive.setHex(0x882438); }
      fx.burst(hitPos, 0xd7b77a, hit.boss ? 6 : 10, { speed: 2 }); Audio.sfx('hit');
      hudLine();
      return;
    }
    hit.alive = false; hit.mesh.visible = false;
    novaCharge = Math.min(100, novaCharge + 10);
    if (hit.boss) {
      const bonus = 5000 + level * 200;
      score += bonus;
      fx.explosion(hit.mesh.position, hit.mesh.userData.baseColor, 2.2); Audio.sfx('explode'); Audio.sfx('cheer');
      showBanner(`QUEEN DOWN<br><small style="font-size:.5em">+${bonus}</small>`);
      ctx.achieve('swarm-strike:queen');
      spawnWeaponCore(hit.mesh.position);
      for (const d of drones) if (d.alive) { d.alive = false; d.mesh.visible = false; fx.burst(d.mesh.position, d.mesh.userData.baseColor, 10, { speed: 3 }); }
    } else {
      score += (hit.diving > 0 ? 2 : 1) * (100 + (3 - hit.row) * 40);
      if (kind === 'challenge') challengeHits++;
      if ((hit.tier === 0 && (Math.random() < .32 || (!weapon && !shield))) || (hit.diving > 0 && Math.random() < .14)) {
        spawnWeaponCore(hit.mesh.position);
      }
    }
    if (hit.captor) {
      if (captured) { captured = false; ctx.achieve('swarm-strike:rescue'); }
      twin = true; wingman.visible = true; ctx.achieve('swarm-strike:twin'); Audio.sfx('cheer');
    }
    fx.burst(hit.mesh.position, hit.mesh.userData.baseColor, 18, { speed: 3 }); Audio.sfx('hit'); hudLine();
    if (score >= 25000) ctx.achieve('swarm-strike:score');
  }
  function updateBoss(d, dt) {
    const sIdx = d.sectorIdx;
    d.mesh.position.z = Math.min(d.z, d.mesh.position.z + dt * 2.2);
    const speedMul = sIdx === 4 ? .95 : .7;
    if (sIdx !== 4 || d.blinkPhase <= 0) {
      d.mesh.position.x = Math.sin(elapsed * speedMul) * 4.1;
    }
    d.mesh.position.y = .9 + Math.sin(elapsed * 2) * .12;
    d.mesh.rotation.z = -Math.cos(elapsed * speedMul) * .16;
    d.mesh.userData.wings.forEach((w, wi) => { w.rotation.y = (wi ? 1 : -1) * Math.sin(elapsed * 9) * .25; });
    d.mesh.userData.bar.scale.x = Math.max(.001, d.hp / d.maxHp);

    // Per-sector visual & mechanical boss behavior
    if (sIdx === 0 && d.mesh.userData.queenRings) {
      d.mesh.userData.queenRings[0].rotation.z += dt * 1.4;
      d.mesh.userData.queenRings[1].rotation.z -= dt * 1.1;
    } else if (sIdx === 1 && d.mesh.userData.barriers) {
      for (const b of d.mesh.userData.barriers) {
        if (!b.alive) continue;
        b.angle += dt * 1.5;
        b.mesh.position.set(Math.sin(b.angle) * 1.15, .08, Math.cos(b.angle) * .45 + .85);
        b.mesh.rotation.y = b.angle;
      }
    } else if (sIdx === 4 && d.mesh.userData.voidHalo) {
      d.mesh.userData.voidHalo.rotation.z += dt * 2.4;
      if (d.blinkPhase > 0) {
        d.blinkPhase -= dt;
        d.mesh.userData.sightMat.opacity = .45 + Math.sin(elapsed * 28) * .25;
        if (d.blinkPhase <= 0) {
          d.mesh.userData.sightMat.opacity = 0;
          for (const sx of [-.8, .8]) enemyBolt(new THREE.Vector3(d.mesh.position.x + sx, .45, d.mesh.position.z + .9), 0, 4.4);
          Audio.sfx('zap', { vol: .35 });
        }
      }
    } else if (sIdx === 5 && d.mesh.userData.turrets) {
      for (const t of d.mesh.userData.turrets) {
        const dx = fighter.position.x - (d.mesh.position.x + t.position.x * 1.45);
        t.rotation.y = clamp(dx * .12, -.65, .65);
      }
      if (d.beamCharge > 0) {
        d.beamCharge -= dt;
        d.mesh.userData.beamMat.opacity = .22 + Math.sin(elapsed * 30) * .1;
        d.mesh.userData.solarBeam.scale.set(.35, 1, .35);
        if (d.beamCharge <= 0) { d.beamSweep = 1.25; Audio.sfx('zap', { vol: .45 }); }
      } else if (d.beamSweep > 0) {
        d.beamSweep -= dt;
        const p = 1 - d.beamSweep / 1.25;
        const ang = (p - .5) * .9;
        d.mesh.userData.solarBeam.rotation.z = ang;
        d.mesh.userData.solarBeam.scale.set(1.1, 1, 1.1);
        d.mesh.userData.beamMat.opacity = .52;
        const beamHitX = d.mesh.position.x - Math.sin(ang) * (fighter.position.z - d.mesh.position.z);
        if (Math.abs(fighter.position.x - beamHitX) < .65) hurt();
        if (d.beamSweep <= 0) d.mesh.userData.beamMat.opacity = 0;
      }
    }

    if (d.mesh.position.z < d.z - .02) return;
    d.volley -= dt;
    if (d.volley <= 0) {
      const enraged = d.hp / d.maxHp < .5;
      if (sIdx === 1) {
        // Cryo radial ice burst
        for (const vx of (enraged ? [-2.8, -1.4, 0, 1.4, 2.8] : [-2.0, -.7, .7, 2.0])) {
          enemyBolt(d.mesh.position, vx, 1.2, { ice: true });
        }
      } else if (sIdx === 3 || sIdx === 5) {
        for (const sx of [-1.2, 0, 1.2]) enemyBolt(new THREE.Vector3(d.mesh.position.x + sx, .45, d.mesh.position.z + .5), (fighter.position.x - d.mesh.position.x) * .12, .8, { heavy: true });
      } else {
        const spread = enraged ? [-2.4, -1.2, 0, 1.2, 2.4] : [-1.6, 0, 1.6];
        for (const vx of spread) enemyBolt(d.mesh.position, vx + (fighter.position.x - d.mesh.position.x) * .1, 1);
      }
      d.volley = Math.max(.88, 1.75 - level * .03);
      Audio.sfx('pew', { vol: .48 });
    }
    d.specialTimer -= dt;
    if (d.specialTimer <= 0) {
      if (sIdx === 2) {
        // Ember Belt Queen launches bomber wasps
        spawnBomberWasp(d.mesh.position, -1);
        spawnBomberWasp(d.mesh.position, 1);
        Audio.sfx('dive', { vol: .45 });
        d.specialTimer = 4.6;
      } else if (sIdx === 4) {
        // Void Core Queen phase-blinks & telegraphs twin phase lances
        fx.ring(d.mesh.position, 0xb896e0, 2.1, .35);
        d.mesh.position.x = clamp((Math.random() < .5 ? -1 : 1) * (1.8 + Math.random() * 2.4), -4.4, 4.4);
        fx.ring(d.mesh.position, 0xd990b8, 2.1, .35);
        d.blinkPhase = .55;
        d.specialTimer = 3.8;
      } else if (sIdx === 5) {
        // Solar Citadel sweeping beam
        d.beamCharge = .85;
        Audio.sfx('warn', { vol: .35 });
        d.specialTimer = 5.2;
      } else {
        d.specialTimer = 4.5;
      }
    }
  }
  function update(dt) {
    if (state !== 'playing') return;
    dt = Math.min(dt, .05); elapsed += dt; fireCooldown -= dt; enemyCooldown -= dt; invulnerable -= dt; diveTimer -= dt;
    if (novaFlash > 0) novaFlash = Math.max(0, novaFlash - dt);
    if (weapon) { weaponTime -= dt; if (weaponTime <= 0) { weapon = null; hudLine(); } }
    for (const a of lionAnims) a.update(dt);
    if (bannerTimer > 0) { bannerTimer -= dt; if (bannerTimer <= 0) banner.style.opacity = '0'; }
    for (let i = 0; i < starCount; i++) {
      starPos[i * 3 + 2] += dt * 4.5;
      if (starPos[i * 3 + 2] > 11) starPos[i * 3 + 2] = -15;
    }
    starGeo.attributes.position.needsUpdate = true;
    debrisState.forEach((d, i) => {
      d.z += dt * 2.2; d.r += dt * d.spin;
      if (d.z > 12) d.z = -22;
      dummy.position.set(d.x, d.y, d.z); dummy.rotation.set(d.r, d.r * .7, 0); dummy.scale.setScalar(d.s); dummy.updateMatrix();
      debris.setMatrixAt(i, dummy.matrix);
    });
    debris.instanceMatrix.needsUpdate = true;
    planet.rotation.y += dt * .03;
    nebulae.forEach((n, i) => { n.material.opacity = .45 + Math.sin(elapsed * .4 + i) * .1; });

    const axis = Input.axis();
    const ax = axis.x;
    fighter.position.x = clamp(fighter.position.x + ax * dt * 6.8, -6.3, twin ? 5.6 : 6.3);
    fighter.rotation.z = -ax * .28;
    wingman.visible = twin;
    fighterShield.visible = invulnerable > 0;
    coreShieldRing.visible = shield;
    if (shield) { coreShieldRing.rotation.z += dt * 2.6; coreShieldRing.scale.setScalar(1 + Math.sin(elapsed * 6) * .04); }
    fighter.visible = invulnerable <= 0 || Math.floor(elapsed * 12) % 2 === 0;
    const firingNow = Input.down('fire') || Input.pointer.clicked;
    if (firingNow) fire();
    if (Input.pressed('alt')) triggerSolarNova();

    // Update cockpit flight sticks, visor & diegetic Nova meter bar
    const novaReady = novaCharge >= 100;
    novaBar.scale.x = Math.max(.02, novaCharge / 100);
    novaBarMat.color.setHex(novaFlash > 0 ? 0xf4e4bc : novaReady ? 0xd7b77a : 0x4a78c2);
    visorMat.opacity = .25 + (novaFlash > 0 ? .35 : firingNow ? .08 : 0);
    flightSticks.forEach(s => {
      s.pivot.rotation.z = -ax * .35;
      s.pivot.rotation.x = (firingNow ? -.22 : 0) - novaFlash * .25;
      s.tipMat.color.setHex(novaFlash > 0 ? 0xf4e4bc : firingNow ? 0xd7b77a : s.side < 0 ? 0x8fb3d9 : 0xcbd5e1);
    });

    // Collect drifting weapon cores
    for (let i = pickups.length - 1; i >= 0; i--) {
      const pk = pickups[i];
      pk.mesh.position.z += dt * 2.5;
      pk.mesh.rotation.y += dt * 2.8;
      pk.gyro.rotation.z += dt * 3.5;
      if (pk.mesh.position.z > 7.4) { scene.remove(pk.mesh); pickups.splice(i, 1); continue; }
      if (Math.abs(pk.mesh.position.x - fighter.position.x) < .82 && Math.abs(pk.mesh.position.z - fighter.position.z) < .75) {
        if (pk.type === 'shield') shield = true;
        else { weapon = pk.type; weaponTime = 14; }
        score += 150;
        Audio.sfx('power');
        fx.burst(pk.mesh.position, WEAPONS[pk.type].color, 16, { speed: 2.5 });
        scene.remove(pk.mesh); pickups.splice(i, 1); hudLine();
      }
    }

    const sector = sectorOf(level), kind = stageKind(level);
    formationX = Math.sin(elapsed * 1.1) * 1.25;
    const alive = drones.filter(d => d.alive);
    const inFormation = alive.filter(d => d.entryT >= 1 && d.diving <= 0 && !d.boss);
    if (diveTimer <= 0 && inFormation.length) {
      if (kind === 'challenge') {
        const mode = challengePatternIdx++ % 2 === 0 ? 'figure8' : 'spiral';
        const count = Math.min(2, inFormation.length);
        for (let k = 0; k < count; k++) {
          const diver = inFormation[k];
          diver.diving = 3.8; diver.diveX = diver.mesh.position.x; diver.divePhase = -k * .28; diver.challengeMode = mode;
        }
        diveTimer = .55;
      } else {
        const diver = (!captured && inFormation.find(d => d.captor)) || inFormation[Math.floor(Math.random() * inFormation.length)];
        diver.diving = 3.2; diver.diveX = diver.mesh.position.x; diver.divePhase = 0; diver.blinked = false; diver.strafeT = 0; diver.challengeMode = null;
        diveTimer = Math.max(.85, 2.2 - level * .08);
      }
      Audio.sfx('dive');
    }
    const zigzag = sector.species === 'wraith' ? 3.4 : sector.species === 'mantis' ? 2.9 : 2.2;
    for (const d of alive) {
      if (d.flash > 0) {
        d.flash -= dt;
        d.mesh.userData.bodyMat.emissiveIntensity = d.flash > 0 ? 1.2 : .12;
      }
      if (d.boss) { updateBoss(d, dt); continue; }
      if (d.entryT < 1) {
        d.entryT += dt * 1.15;
        if (d.entryT >= 0) {
          const t = clamp(d.entryT, 0, 1), e = t * t * (3 - 2 * t);
          const loopX = Math.sin(t * Math.PI * 2) * 2.4 * d.entrySide;
          const sx = d.entrySide * 8.5, sz = -7.5;
          d.mesh.position.x = THREE.MathUtils.lerp(sx, d.x + formationX, e) + loopX * (1 - e);
          d.mesh.position.z = THREE.MathUtils.lerp(sz, d.z, e) + Math.sin(t * Math.PI) * 3.5 * (1 - e);
          d.mesh.rotation.z = -loopX * .2;
        }
      } else if (d.diving > 0) {
        d.diving -= dt;
        if (d.challengeMode === 'figure8') {
          d.divePhase += dt * 1.35;
          const p = Math.max(0, d.divePhase);
          d.mesh.position.x = Math.sin(p * 2.2) * 5.2 * d.entrySide;
          d.mesh.position.z = d.z + p * 3.4 + Math.sin(p * 4.4) * .85;
          d.mesh.rotation.z = -Math.cos(p * 2.2) * .45 * d.entrySide;
        } else if (d.challengeMode === 'spiral') {
          d.divePhase += dt * 1.5;
          const p = Math.max(0, d.divePhase);
          const r = Math.max(1.2, 4.8 - p * .95);
          d.mesh.position.x = Math.cos(p * 2.8 * d.entrySide) * r;
          d.mesh.position.z = -1.6 + Math.sin(p * 2.8) * 2.7 + p * 1.1;
          d.mesh.rotation.z = Math.sin(p * 2.8) * .5;
        } else if (sector.species === 'hornet' && d.strafeT > 0) {
          d.strafeT -= dt;
          d.mesh.position.x = clamp(d.mesh.position.x + d.entrySide * dt * 4.8, -5.8, 5.8);
          d.mesh.rotation.z = -d.entrySide * .4;
        } else {
          d.divePhase += dt * (sector.species === 'mantis' ? 2.85 : 2.5);
          if (sector.species === 'wraith' && !d.blinked && d.mesh.position.z > -1.0) {
            d.blinked = true;
            fx.ring(d.mesh.position, 0xb896e0, .95, .26);
            d.diveX = clamp(fighter.position.x + (d.mesh.position.x < fighter.position.x ? -1.8 : 1.8), -5.2, 5.2);
            fx.ring(new THREE.Vector3(d.diveX, .56, d.mesh.position.z), 0xd990b8, .95, .26);
          }
          if (sector.species === 'hornet' && d.strafeT === 0 && d.mesh.position.z > .15 && d.mesh.position.z < .6) {
            d.strafeT = .65;
            for (const vx of [-1.2, 0, 1.2]) enemyBolt(d.mesh.position, vx, .5);
            Audio.sfx('pew', { vol: .3 });
          }
          const swoop = Math.sin(d.divePhase * 2.3) * zigzag;
          d.mesh.position.x = d.diveX + swoop + Math.sin(d.divePhase * .9) * (fighter.position.x - d.diveX) * .42;
          d.mesh.position.z = d.z + d.divePhase * 4.4;
          d.mesh.rotation.z = -Math.cos(d.divePhase * 2.3) * .45;
        }
        if (d.mesh.position.z > 5.2) {
          if (Math.abs(d.mesh.position.x - fighter.position.x) < .68) {
            if (d.captor && !captured) capture(d); else hurt();
          }
          d.diving = 0; d.mesh.position.z = d.z; d.mesh.rotation.z = 0; d.challengeMode = null;
        }
      } else {
        d.mesh.position.x = d.x + formationX;
        d.mesh.position.z = d.z;
        d.mesh.rotation.z = 0;
      }
      if (d.beam) d.beam.visible = d.diving > 0 && d.mesh.position.z > 1.2 && !captured;
      d.mesh.position.y = .56 + Math.sin(elapsed * 4 + d.x) * .06;
      if (sector.species === 'wraith') d.mesh.rotation.y = elapsed * 2 + d.x;
      d.mesh.userData.wings?.forEach((w, wi) => { w.rotation.z = (wi ? 1 : -1) * Math.sin(elapsed * (sector.species === 'hornet' ? 30 : 14) + d.x) * .22; });
    }
    if (enemyCooldown <= 0 && alive.length && kind !== 'challenge') {
      const shooters = alive.filter(d => !d.boss);
      const shooter = shooters[Math.floor(Math.random() * shooters.length)];
      if (shooter && shooter.entryT >= 1) {
        const aim = (fighter.position.x - shooter.mesh.position.x) * .12;
        const speed = sector.species === 'mantis' ? 1.7 : sector.species === 'titan' ? .7 : 0;
        if (sector.species === 'hornet') for (const vx of [-1.1, 0, 1.1]) enemyBolt(shooter.mesh.position, aim + vx, speed);
        else if (sector.species === 'titan') for (const sx of [-.28, .28]) enemyBolt(new THREE.Vector3(shooter.mesh.position.x + sx, .45, shooter.mesh.position.z), aim, speed, { heavy: true });
        else enemyBolt(shooter.mesh.position, aim, speed);
        Audio.sfx('pew', { vol: .35 });
      }
      enemyCooldown = Math.max(.35, 1.45 - level * .06) * (kind === 'boss' ? 1.6 : 1);
    }
    for (let i = shots.length - 1; i >= 0; i--) {
      const shot = shots[i];
      if (shot.kind === 'seeker' && alive.length) {
        let nearest = null, bestDist = 99;
        for (const d of alive) {
          if (d.mesh.position.z < shot.mesh.position.z + .5) {
            const dist = shot.mesh.position.distanceTo(d.mesh.position);
            if (dist < bestDist) { bestDist = dist; nearest = d; }
          }
        }
        if (nearest) {
          const desiredVx = clamp((nearest.mesh.position.x - shot.mesh.position.x) * 3.8, -8, 8);
          shot.vx = THREE.MathUtils.lerp(shot.vx, desiredVx, dt * 7.5);
        }
        shot.mesh.rotation.y += dt * 10;
      }
      shot.mesh.position.z -= dt * shot.speed;
      shot.mesh.position.x += dt * shot.vx;
      if (shot.mesh.position.z < -9 || Math.abs(shot.mesh.position.x) > 8.5) { scene.remove(shot.mesh); shots.splice(i, 1); continue; }

      // Check Sector 1 Frost Queen Cryo Barriers & Sector 3 Scarab Carapace first
      const boss = alive.find(d => d.boss);
      let blocked = false;
      if (boss?.mesh.userData.barriers) {
        for (const b of boss.mesh.userData.barriers) {
          if (!b.alive) continue;
          const wp = b.mesh.getWorldPosition(new THREE.Vector3());
          if (shot.mesh.position.distanceTo(wp) < .58) {
            b.hp -= shot.kind === 'pierce' ? 2 : 1;
            fx.burst(wp, 0xbfe8ff, 8, { speed: 2.2 }); Audio.sfx('bounce', { vol: .4 });
            if (b.hp <= 0) { b.alive = false; b.mesh.visible = false; fx.explosion(wp, 0xbfe8ff, .55); }
            blocked = true; break;
          }
        }
      }
      if (!blocked && boss?.mesh.userData.carapace) {
        for (const c of boss.mesh.userData.carapace) {
          if (!c.alive) continue;
          const wp = c.mesh.getWorldPosition(new THREE.Vector3());
          if (Math.abs(shot.mesh.position.x - wp.x) < .55 && Math.abs(shot.mesh.position.z - wp.z) < .55) {
            c.hp -= shot.kind === 'pierce' ? 2 : 1;
            fx.burst(wp, 0xd7b77a, 8, { speed: 2.2 }); Audio.sfx('bounce', { vol: .4 });
            if (c.hp <= 0) { c.alive = false; c.mesh.visible = false; fx.explosion(wp, 0xd7b77a, .6); }
            blocked = true; break;
          }
        }
      }
      if (blocked) { scene.remove(shot.mesh); shots.splice(i, 1); continue; }

      const hit = alive.find(d => d.alive && (!shot.hitSet || !shot.hitSet.has(d)) && shot.mesh.position.distanceTo(d.mesh.position) < (d.boss ? 1.6 : .48));
      if (hit) {
        const dmg = shot.kind === 'pierce' ? 2 : 1;
        damageDrone(hit, dmg, shot.kind === 'pierce', shot.mesh.position);
        if (shot.hitSet && shot.pierce > 1) {
          shot.hitSet.add(hit);
          shot.pierce--;
        } else {
          scene.remove(shot.mesh); shots.splice(i, 1);
        }
      }
    }
    for (let i = enemyShots.length - 1; i >= 0; i--) {
      const shot = enemyShots[i]; shot.mesh.position.z += dt * (4.4 + Math.min(level, 15) * .3 + (shot.speed || 0)); shot.mesh.position.x += shot.vx * dt;
      if (shot.mesh.position.z > 7.2) { scene.remove(shot.mesh); enemyShots.splice(i, 1); continue; }
      const dist = shot.mesh.position.distanceTo(fighter.position);
      if (dist < .48) { hurt(); scene.remove(shot.mesh); enemyShots.splice(i, 1); continue; }
      if (!shot.grazed && dist < 1.32) {
        shot.grazed = true;
        grazeCount++;
        score += 75;
        novaCharge = Math.min(100, novaCharge + 18);
        fx.burst(shot.mesh.position, 0xd7b77a, 6, { speed: 2.2, size: .35, life: .28 });
        Audio.sfx('tick', { vol: .4 });
        hudLine();
      }
    }
    if (drones.every(d => !d.alive)) {
      if (kind === 'challenge') {
        const perfect = challengeHits >= challengeTotal;
        const bonus = challengeHits * 100 + (perfect ? 10000 : 0);
        score += bonus;
        showBanner(`${perfect ? 'PERFECT!' : `${challengeHits}/${challengeTotal} HIT`}<br><small style="font-size:.5em">BONUS +${bonus}</small>`);
      }
      level++; newWave();
    }
    playerAv.update(dt, axis, firingNow, Input.down('alt') || novaFlash > 0);
    fx.update(dt, camera);
  }
  return { id, title: 'SWARM STRIKE', scene, camera,
    start() { state = 'playing'; Save.countPlay(id); ctx.achieve(`${id}:play`); newWave(); },
    update, render() {}, pause() { state = 'paused'; banner.hidden = true; }, resume() { if (state === 'paused') state = 'playing'; banner.hidden = false; },
    restart() {
      score = 0; lives = 3; level = 1; shotsFired = 0; twin = false; captured = false;
      weapon = null; weaponTime = 0; shield = false; novaCharge = 100; novaFlash = 0; grazeCount = 0;
      state = 'playing'; newWave();
    },
    dispose() {
      disposed = true; waveToken++; banner.remove(); playerAv.dispose(); fx.dispose(); disposeTree(scene);
      clearArray(drones); clearArray(shots); clearArray(enemyShots); clearArray(pickups);
      boltGeo.dispose(); pierceGeo.dispose(); seekerGeo.dispose(); heavyBoltGeo.dispose(); pickupCoreGeo.dispose(); pickupRingGeo.dispose();
      boltMat.dispose(); spreadBoltMat.dispose(); pierceBoltMat.dispose(); seekerBoltMat.dispose();
      enemyBoltMat.dispose(); heavyEnemyMat.dispose(); iceEnemyMat.dispose(); beamGeo.dispose(); beamMat.dispose();
      Object.values(debrisGeos).forEach(g => g.dispose()); Object.values(debrisMats).forEach(m => m.dispose());
    },
    qaCapture() { return capture(drones.find(d => d.captor && d.alive)); },
    qaStage(n) { level = n; newWave(); },
    qa() {
      const boss = drones.find(d => d.boss);
      return { id, score, lives, level, state, enemies: drones.filter(d => d.alive).length, bullets: shots.length, enemyBullets: enemyShots.length, shotsFired, twin, captured,
        captiveVisible: drones.some(d => d.captive?.children.length > 0), diving: drones.filter(d => d.alive && d.diving > 0).length,
        leadModels: drones.filter(d => d.row === 0 && d.mesh.children.some(c => c.userData.sharedAsset)).length, player: fighter.position.toArray(), elapsed,
        sector: sectorOf(level).name, species: sectorOf(level).species, stageKind: stageKind(level), bossHp: boss?.alive ? boss.hp : 0,
        weapon, shield, novaCharge: Math.floor(novaCharge), grazeCount, pickups: pickups.length };
    },
  };
}

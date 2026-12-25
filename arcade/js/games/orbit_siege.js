import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Input } from '../core/input.js';
import { Audio } from '../core/audio.js';
import { Save } from '../core/save.js';
import { Fx, glowSprite } from '../core/fx.js';
import { model, pbr, canvasTexture, disposeTree } from '../core/assets.js';
import { attachArcadePlayerAvatar } from '../lobby/avatar.js';

const clamp = THREE.MathUtils.clamp;

function buildInvaderGeo(rows) {
  const parts = [];
  const h = rows.length, w = rows[0].length, s = .078;
  for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) {
    if (rows[r][c] !== '#') continue;
    const g = new THREE.BoxGeometry(s * .95, s * 1.15, s * 1.3);
    g.translate((c - (w - 1) / 2) * s, ((h - 1) / 2 - r) * s, 0);
    parts.push(g);
  }
  const merged = mergeGeometries(parts, false);
  parts.forEach(p => p.dispose());
  return merged;
}

// 3 classic silhouette voxel patterns (Squid, Crab, Octopus) in 2 march poses.
const PATTERNS = [
  [
    ['...##...', '..####..', '.######.', '##.##.##', '########', '..#..#..', '.#.##.#.', '#.#..#.#'],
    ['...##...', '..####..', '.######.', '##.##.##', '########', '.#.##.#.', '#......#', '.#....#.'],
  ],
  [
    ['..#.....#..', '...#...#...', '..#######..', '.##.###.##.', '###########', '#.#######.#', '#.#.....#.#', '...##.##...'],
    ['..#.....#..', '#..#...#..#', '#.#######.#', '###.###.###', '###########', '.#########.', '..#.....#..', '.#.......#.'],
  ],
  [
    ['....####....', '.##########.', '############', '###..##..###', '############', '...##..##...', '..##.##.##..', '##........##'],
    ['....####....', '.##########.', '############', '###..##..###', '############', '..###..###..', '.##..##..##.', '..##....##..'],
  ],
];

const BAY_CENTERS = [-4.8, -1.6, 1.6, 4.8];
const BUNKER_SLOTS = [];
for (let bay = 0; bay < BAY_CENTERS.length; bay++) {
  for (let row = 0; row < 3; row++) for (let col = 0; col < 7; col++) {
    if (row === 0 && (col === 0 || col === 6)) continue;
    if (row === 2 && col >= 2 && col <= 4) continue;
    BUNKER_SLOTS.push({ bay, row, col, x: BAY_CENTERS[bay] + (col - 3) * .27, y: .22 + row * .26, z: 3.6, key: `${bay}:${row}:${col}` });
  }
}

export function createOrbitSiege(ctx) {
  const id = 'orbit-siege';
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#0d1324');
  scene.fog = new THREE.Fog('#0d1324', 18, 44);
  scene.add(new THREE.HemisphereLight(0xe2e8f0, 0x2b344e, 1.6));
  const moon = new THREE.DirectionalLight(0xcbd5e1, 2.2); moon.position.set(-6, 10, 4); scene.add(moon);
  const camera = new THREE.PerspectiveCamera(53, innerWidth / innerHeight, .1, 80);
  camera.position.set(0, 9.5, 15.8); camera.lookAt(0, .3, 0);

  // Elevated commander platform at the rear parapet with an articulated turret-yoke console.
  const cmdNavy = new THREE.MeshStandardMaterial({ color: 0x152a4e, metalness: .62, roughness: .34 });
  const deckSteel = new THREE.MeshStandardMaterial({ color: 0x8a95aa, metalness: .85, roughness: .28 });
  const brassTrimMat = new THREE.MeshStandardMaterial({ color: 0xc9a467, metalness: .78, roughness: .26 });
  const cmdPlatform = new THREE.Group();
  cmdPlatform.position.set(-4.6, 0, 8.05);
  scene.add(cmdPlatform);
  const riser = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.18, .3, 8), cmdNavy);
  riser.position.y = .13; cmdPlatform.add(riser);
  const riserTrim = new THREE.Mesh(new THREE.TorusGeometry(1.06, .035, 8, 24), brassTrimMat);
  riserTrim.rotation.x = Math.PI / 2; riserTrim.position.y = .28; cmdPlatform.add(riserTrim);
  for (const sx of [-.82, .82]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(.06, .62, .75), deckSteel);
    rail.position.set(sx, .58, -.05); cmdPlatform.add(rail);
  }
  const yokeConsole = new THREE.Group();
  yokeConsole.position.set(0, .28, -.55);
  cmdPlatform.add(yokeConsole);
  const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(.14, .2, .68, 10), cmdNavy);
  pedestal.position.y = .34; yokeConsole.add(pedestal);
  const screenMat = new THREE.MeshBasicMaterial({ color: 0x4a78c2, transparent: true, opacity: .65, toneMapped: false });
  const screen = new THREE.Mesh(new THREE.BoxGeometry(.64, .28, .08), screenMat);
  screen.position.set(0, .74, -.04); screen.rotation.x = -.45; yokeConsole.add(screen);
  const yokePivot = new THREE.Group();
  yokePivot.position.set(0, .72, .14);
  yokeConsole.add(yokePivot);
  const yokeBar = new THREE.Mesh(new THREE.BoxGeometry(.48, .05, .05), brassTrimMat);
  yokePivot.add(yokeBar);
  for (const sx of [-.22, .22]) {
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(.032, .032, .22, 8), deckSteel);
    grip.position.set(sx, .09, 0); yokePivot.add(grip);
  }

  const playerAv = attachArcadePlayerAvatar(scene, Save.settings.avatar, {
    name: 'Orbit Siege player', position: [-4.6, .28, 8.05], rotationY: Math.PI - .16, scale: 1.32, grip: 'blaster',
  });

  // Lunar regolith beyond the base, and a plated defence deck under the cannon.
  const ground = new THREE.Mesh(new THREE.BoxGeometry(30, .25, 30), pbr('rock', { repeat: 10, color: 0x7c869c, roughness: .95 }));
  ground.position.set(0, -.22, -4); scene.add(ground);
  const deckTex = canvasTexture(512, 256, (g, w, h) => {
    g.fillStyle = '#192238'; g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 64) for (let x = 0; x < w; x += 64) {
      const v = 30 + ((x * 7 + y * 13) % 5) * 4;
      g.fillStyle = `rgb(${v},${v + 10},${v + 28})`; g.fillRect(x + 2, y + 2, 60, 60);
      g.fillStyle = 'rgba(0,0,0,.35)'; for (const [dx, dy] of [[8, 8], [54, 8], [8, 54], [54, 54]]) g.fillRect(x + dx, y + dy, 3, 3);
    }
    g.fillStyle = '#c9a467';
    for (let x = 0; x < w; x += 32) { g.save(); g.translate(x, 0); g.transform(1, 0, -.6, 1, 0, 0); g.fillRect(0, 0, 14, 10); g.fillRect(0, h - 10, 14, 10); g.restore(); }
  });
  deckTex.wrapS = deckTex.wrapT = THREE.RepeatWrapping; deckTex.repeat.set(4, 1);
  const deck = new THREE.Mesh(new THREE.BoxGeometry(16, .18, 3.4), new THREE.MeshStandardMaterial({ map: deckTex, metalness: .55, roughness: .42 }));
  deck.position.set(0, -.02, 5.9); scene.add(deck);
  const parapet = new THREE.Mesh(new THREE.BoxGeometry(16, .22, .16), deckSteel);
  parapet.position.set(0, .14, 7.55); scene.add(parapet);
  // Lower deck defensive brass front trim (Repulsor Pulse emitter rail at z = 4.22)
  const frontTrimMat = new THREE.MeshStandardMaterial({ color: 0xc9a467, emissive: 0x4a78c2, emissiveIntensity: .15, metalness: .78, roughness: .28 });
  const frontTrim = new THREE.Mesh(new THREE.BoxGeometry(16.05, .07, .14), frontTrimMat);
  frontTrim.position.set(0, .09, 4.22); scene.add(frontTrim);
  const repulsorMat = new THREE.MeshBasicMaterial({ color: 0x8fb3d9, transparent: true, opacity: 0, side: THREE.DoubleSide, toneMapped: false });
  const repulsorWave = new THREE.Mesh(new THREE.BoxGeometry(15.6, .58, .18), repulsorMat);
  repulsorWave.position.set(0, .42, 4.22); repulsorWave.visible = false; scene.add(repulsorWave);
  for (const px of [-5.2, -1.8, 1.8, 5.2]) {
    const pylon = new THREE.Mesh(new THREE.CylinderGeometry(.09, .13, .62, 8), deckSteel);
    pylon.position.set(px, .28, 7.35); scene.add(pylon);
    const cap = new THREE.Mesh(new THREE.SphereGeometry(.10, 8, 8), new THREE.MeshBasicMaterial({ color: 0x8fb3d9, toneMapped: false }));
    cap.position.set(px, .64, 7.35); scene.add(cap);
  }
  // Embedded lane lights that run along the front edge of the deck.
  const laneLights = [];
  for (let i = 0; i < 24; i++) {
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(.32, .03, .07), new THREE.MeshBasicMaterial({ color: 0x8fb3d9, toneMapped: false }));
    lamp.position.set(-7.6 + i * .66, .085, 4.3); scene.add(lamp); laneLights.push(lamp.material);
  }
  // Base structures flanking the deck: radar dish and fuel silos.
  const silos = new THREE.Group(); scene.add(silos);
  for (const sx of [-7.6, 7.6]) {
    const silo = new THREE.Mesh(new THREE.CylinderGeometry(.42, .48, 1.5, 18), deckSteel); silo.position.set(sx, .65, 6.2); silos.add(silo);
    const cap = new THREE.Mesh(new THREE.SphereGeometry(.42, 18, 8, 0, Math.PI * 2, 0, Math.PI / 2), deckSteel); cap.position.set(sx, 1.4, 6.2); silos.add(cap);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(.43, .43, .1, 18), brassTrimMat);
    band.position.set(sx, .9, 6.2); silos.add(band);
  }
  const radar = new THREE.Group(); radar.position.set(-6.2, .2, 7.0); scene.add(radar);
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(.05, .07, 1.2, 8), deckSteel); mast.position.y = .6; radar.add(mast);
  const dish = new THREE.Mesh(new THREE.SphereGeometry(.5, 20, 10, 0, Math.PI * 2, 0, Math.PI / 3.2), new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: .5, roughness: .35, side: THREE.DoubleSide }));
  dish.rotation.x = -Math.PI / 2.4; dish.position.y = 1.25; radar.add(dish);
  const radarBeaconMat = new THREE.MeshBasicMaterial({ color: 0x8fb3d9, toneMapped: false });
  const radarBeacon = new THREE.Mesh(new THREE.SphereGeometry(.09, 10, 8), radarBeaconMat);
  radarBeacon.position.set(0, 1.42, -.16); radar.add(radarBeacon);

  // Scattered craters on the regolith between the deck and the shields.
  for (const [cx, cz, cr] of [[-5.5, 1.6, .7], [-1.2, 2.4, .45], [2.8, 1.2, .6], [6.1, 2.6, .5], [-3.4, -1.4, .8], [4.4, -2.6, .9]]) {
    const rim = new THREE.Mesh(new THREE.TorusGeometry(cr, cr * .18, 6, 20), pbr('rock', { color: 0x626b82, roughness: 1 }));
    rim.rotation.x = Math.PI / 2; rim.scale.z = .5; rim.position.set(cx, -.08, cz); scene.add(rim);
  }
  // Distant ringed moon & lunar crater ridges
  const lunarMoon = new THREE.Mesh(new THREE.SphereGeometry(2.8, 24, 16), pbr('rock', { color: 0x8ea4c8 }));
  lunarMoon.position.set(6.5, 5.2, -22); scene.add(lunarMoon);
  for (const [cx, cz, cr] of [[-7.5, -8.5, 1.4], [-3, -9.2, 1.1], [3.5, -9, 1.3], [7.8, -8.6, 1.5]]) {
    const ridge = new THREE.Mesh(new THREE.ConeGeometry(cr, cr * .9, 6), pbr('rock', { color: 0x26324d }));
    ridge.position.set(cx, cr * .35, cz); scene.add(ridge);
  }
  const stars = new Float32Array(1200);
  for (let i = 0; i < stars.length; i += 3) { stars[i] = Math.random() * 40 - 20; stars[i + 1] = Math.random() * 14 + 2; stars[i + 2] = Math.random() * 44 - 22; }
  const starGeo = new THREE.BufferGeometry(); starGeo.setAttribute('position', new THREE.BufferAttribute(stars, 3));
  scene.add(new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xcbd5e1, size: .055 })));

  const fx = new Fx(scene, ctx.renderer.preset.particles, 650);
  const tank = new THREE.Group(); tank.position.set(0, .36, 5.8); scene.add(tank);
  const hull = new THREE.Mesh(new THREE.BoxGeometry(.8, .3, .62), new THREE.MeshStandardMaterial({ color: 0x4a78c2, metalness: .7, roughness: .25 })); tank.add(hull);
  const tankGlow = glowSprite('#8fb3d9', 1.0, .28); tankGlow.position.y = .15; tank.add(tankGlow);
  // Hover-thruster glow disc beneath the player turret.
  const thrusterMat = new THREE.MeshBasicMaterial({ color: 0x4a78c2, transparent: true, opacity: .62, side: THREE.DoubleSide, toneMapped: false });
  const thrusterDisc = new THREE.Mesh(new THREE.RingGeometry(.22, .48, 28), thrusterMat);
  thrusterDisc.rotation.x = -Math.PI / 2; thrusterDisc.position.y = -.24; tank.add(thrusterDisc);
  const thrusterSprite = glowSprite('#8fb3d9', 1.3, .45);
  thrusterSprite.position.y = -.22; tank.add(thrusterSprite);

  // Twin-barrel cannon on top of the speeder, with alternating recoil and muzzle flashes.
  const turret = new THREE.Group(); turret.position.set(0, .3, -.05); tank.add(turret);
  const turretBase = new THREE.Mesh(new THREE.CylinderGeometry(.2, .26, .14, 16), deckSteel); turret.add(turretBase);
  const barrelL = new THREE.Mesh(new THREE.CylinderGeometry(.035, .045, .56, 10), deckSteel);
  barrelL.rotation.x = Math.PI / 2; barrelL.position.set(-.07, .05, -.28); turret.add(barrelL);
  const barrelR = new THREE.Mesh(new THREE.CylinderGeometry(.035, .045, .56, 10), deckSteel);
  barrelR.rotation.x = Math.PI / 2; barrelR.position.set(.07, .05, -.28); turret.add(barrelR);
  const muzzleL = glowSprite('#f4e4bc', .72, 0); muzzleL.position.set(-.07, .05, -.6); turret.add(muzzleL);
  const muzzleR = glowSprite('#f4e4bc', .72, 0); muzzleR.position.set(.07, .05, -.6); turret.add(muzzleR);
  const shieldRing = new THREE.Mesh(new THREE.TorusGeometry(.62, .025, 8, 40), new THREE.MeshBasicMaterial({ color: 0x8fb3d9, transparent: true, opacity: .8, toneMapped: false }));
  shieldRing.rotation.x = Math.PI / 2; shieldRing.visible = false; tank.add(shieldRing);

  // Scaled speeder reserve hulls parked on the rear deck showing remaining lives.
  let disposed = false;
  const reserves = [0, 1, 2, 3].map(i => {
    const r = new THREE.Group();
    r.position.set(4.85 + i * .74, .09, 7.05);
    scene.add(r);
    model('speeder', { height: .34 }).then(fig => {
      if (disposed) return;
      fig.traverse(o => { o.userData.sharedAsset = true; });
      r.add(fig);
    }).catch(() => {});
    return r;
  });
  model('speeder', { height: .68 }).then(figure => {
    if (disposed) return;
    figure.traverse(o => { o.userData.sharedAsset = true; });
    figure.position.y = -.36; tank.add(figure); hull.visible = false;
  }).catch(() => {});

  const invaderGeos = PATTERNS.map(([a, b]) => [buildInvaderGeo(a), buildInvaderGeo(b)]);
  const rowColors = ['#c95a72', '#d78f4a', '#d7b77a', '#4fa382', '#6fa8e8'];
  const rowMats = rowColors.map(c => new THREE.MeshPhysicalMaterial({ color: c, emissive: c, emissiveIntensity: .45, metalness: .3, roughness: .22, clearcoat: .8 }));
  const bunkerGeo = new THREE.CylinderGeometry(.15, .15, .24, 6);
  bunkerGeo.rotateX(Math.PI / 2);
  const bunkerMat = new THREE.MeshPhysicalMaterial({ color: 0x8fb3d9, emissive: 0x152a4e, emissiveIntensity: .55, metalness: .15, roughness: .15, transparent: true, opacity: .8, clearcoat: 1 });
  const crackedMat = new THREE.MeshPhysicalMaterial({ color: 0xd7b77a, emissive: 0x6a4318, emissiveIntensity: .55, metalness: .15, roughness: .3, transparent: true, opacity: .72 });
  bunkerMat.userData.shared = true;
  crackedMat.userData.shared = true;

  // Live Sapphire Shield Generator Pylons with pulsing orbs and horizontal link beams.
  const pylons = [];
  for (const cx of BAY_CENTERS) {
    const pylon = new THREE.Group(); pylon.position.set(cx, 0, 3.6); scene.add(pylon);
    const base = new THREE.Mesh(new THREE.BoxGeometry(2.15, .12, .52), cmdNavy); base.position.y = -.02; pylon.add(base);
    const emitterMat = new THREE.MeshBasicMaterial({ color: 0x8fb3d9, toneMapped: false });
    const orbs = [];
    for (const px of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(.055, .078, 1.05, 8), deckSteel); post.position.set(px * 1.05, .5, 0); pylon.add(post);
      const collar = new THREE.Mesh(new THREE.CylinderGeometry(.08, .08, .08, 8), brassTrimMat); collar.position.set(px * 1.05, .92, 0); pylon.add(collar);
      const emitter = new THREE.Mesh(new THREE.SphereGeometry(.095, 10, 8), emitterMat); emitter.position.set(px * 1.05, 1.06, 0); pylon.add(emitter);
      const halo = glowSprite('#8fb3d9', .65, .55); halo.position.copy(emitter.position); pylon.add(halo);
      orbs.push(halo);
    }
    const linkBeamMat = new THREE.MeshBasicMaterial({ color: 0x4a78c2, transparent: true, opacity: .55, toneMapped: false });
    const linkBeam = new THREE.Mesh(new THREE.CylinderGeometry(.024, .024, 2.1, 8), linkBeamMat);
    linkBeam.rotation.z = Math.PI / 2; linkBeam.position.set(0, 1.06, 0); pylon.add(linkBeam);
    const curtainMat = new THREE.MeshBasicMaterial({ color: 0x4a78c2, transparent: true, opacity: .12, side: THREE.DoubleSide, depthWrite: false });
    const curtain = new THREE.Mesh(new THREE.PlaneGeometry(2.05, .92), curtainMat);
    curtain.position.set(0, .58, 0); pylon.add(curtain);
    pylons.push({ group: pylon, emitterMat, linkBeamMat, curtainMat, orbs });
  }

  const boltGeo = new THREE.BoxGeometry(.09, .09, .38);
  const railGeo = new THREE.BoxGeometry(.11, .11, .95);
  const boltMat = new THREE.MeshBasicMaterial({ color: 0xe2e8f0, toneMapped: false });
  const railMat = new THREE.MeshBasicMaterial({ color: 0x8fb3d9, toneMapped: false });
  const enemyBoltMat = new THREE.MeshBasicMaterial({ color: 0xd9687a, toneMapped: false });

  let drones = [], bunkers = [], shots = [], enemyShots = [], mystery = null, pickups = [];
  let power = null, powerTime = 0, shield = false, combo = 0, recoilL = 0, recoilR = 0, barrelParity = 0;
  let pulseCooldown = 0, pulseWaveTimer = 0, mysteryAlerted = false, bunkersRestored = 0;
  const POWERS = {
    rapid: { color: '#d7b77a', label: 'RAPID' },
    spread: { color: '#c48b9f', label: 'SPREAD' },
    shield: { color: '#8fb3d9', label: 'SHIELD' },
    rail: { color: '#4a78c2', label: 'RAIL' },
    repair: { color: '#3d9978', label: 'REPAIR' },
  };
  const POWER_KEYS = Object.keys(POWERS);
  const pickupGeo = new THREE.OctahedronGeometry(.22, 0);
  const multiplier = () => 1 + Math.min(3, Math.floor(combo / 6));
  function hud() {
    const pulseTxt = pulseCooldown <= 0 ? ' · PULSE READY [X]' : ` · PULSE ${Math.ceil(pulseCooldown)}s`;
    ctx.hud({ score, hi: Save.hi(id), lives: '♥'.repeat(Math.max(lives, 0)), title: 'ORBIT SIEGE',
      level: `WAVE ${level}${multiplier() > 1 ? ` · x${multiplier()} CHAIN` : ''}${power ? ` · ${POWERS[power].label} ${Math.ceil(powerTime)}s` : ''}${shield ? ' · SHIELD' : ''}${pulseTxt}` });
  }
  function dropPickup(position, kind) {
    const type = kind || POWER_KEYS[Math.floor(Math.random() * POWER_KEYS.length)];
    const mesh = new THREE.Mesh(pickupGeo, new THREE.MeshStandardMaterial({ color: POWERS[type].color, emissive: POWERS[type].color, emissiveIntensity: .6, metalness: .4, roughness: .25 }));
    mesh.add(glowSprite(POWERS[type].color, .9, .45));
    mesh.position.set(position.x, .5, position.z); scene.add(mesh);
    pickups.push({ mesh, type });
  }
  let score = 0, lives = 3, level = 1, state = 'ready', elapsed = 0, fireCooldown = 0, enemyCooldown = 1.2, formationX = 0, formationZ = 0, formationDir = 1, mysteryTimer = 11, invulnerable = 0, shotsFired = 0, marchBeat = 0, lastMarch = 0;

  function clearArray(array) { for (const item of array) scene.remove(item.mesh); array.length = 0; }
  function spawnBunkerCell(slot) {
    const mesh = new THREE.Mesh(bunkerGeo, bunkerMat);
    mesh.position.set(slot.x, slot.y, slot.z);
    scene.add(mesh);
    bunkers.push({ mesh, hp: 2, bay: slot.bay, key: slot.key });
  }
  function addBunkers() {
    clearArray(bunkers);
    for (const slot of BUNKER_SLOTS) spawnBunkerCell(slot);
  }
  function regenerateBunkers(maxPerBay) {
    // Heal surviving damaged cells and partially restore missing cells per bay.
    const existing = new Set();
    for (const b of bunkers) {
      existing.add(b.key);
      if (b.hp < 2) {
        b.hp = 2; b.mesh.material = bunkerMat; b.mesh.scale.setScalar(1);
        fx.burst(b.mesh.position, 0x8fb3d9, 5, { speed: 1.2 });
      }
    }
    const restoredPerBay = [0, 0, 0, 0];
    for (const slot of BUNKER_SLOTS) {
      if (existing.has(slot.key) || restoredPerBay[slot.bay] >= maxPerBay) continue;
      spawnBunkerCell(slot);
      restoredPerBay[slot.bay]++;
      bunkersRestored++;
      fx.burst(new THREE.Vector3(slot.x, slot.y, slot.z), 0x4a78c2, 6, { speed: 1.4 });
    }
  }
  function newWave() {
    clearArray(drones); clearArray(shots); clearArray(enemyShots); clearArray(pickups);
    if (mystery) { scene.remove(mystery.mesh); mystery = null; }
    formationX = 0; formationZ = 0; formationDir = 1; mysteryTimer = 10; enemyCooldown = 1; marchBeat = 0; mysteryAlerted = false;
    const rows = 5, cols = 9, form = (level - 1) % 4;
    for (let row = 0; row < rows; row++) {
      const type = row === 0 ? 0 : row < 3 ? 1 : 2;
      for (let col = 0; col < cols; col++) {
        if (form === 1 && row > 2 && Math.abs(col - 4) > 4 - (row - 2)) continue;
        if (form === 2 && col === 4) continue;
        if (form === 3 && Math.abs(col - 4) + Math.abs(row - 2) > 4) continue;
        const mesh = new THREE.Mesh(invaderGeos[type][0], rowMats[row]);
        const baseX = (col - (cols - 1) / 2) * 1.15;
        mesh.position.set(baseX, .58, -5.6 + row * .8);
        mesh.rotation.x = -.32;
        scene.add(mesh);
        drones.push({ mesh, type, x: baseX, z: -5.6 + row * .8, row, alive: true });
      }
    }
    if (level === 1 || bunkers.length === 0) addBunkers();
    else regenerateBunkers(4);
    Audio.sfx('levelup');
    reserves.forEach((r, i) => { r.visible = i < lives - 1; });
    hud();
  }
  function fire() {
    const cap = power === 'rapid' ? 7 : power === 'spread' ? 9 : power === 'rail' ? 4 : 4;
    if (fireCooldown > 0 || shots.length >= cap) return;
    fireCooldown = power === 'rapid' ? .09 : power === 'rail' ? .26 : .19;
    shotsFired++;
    Audio.sfx(power === 'rail' ? 'zap' : 'laser', { vol: .2 });
    const parity = barrelParity;
    barrelParity = 1 - barrelParity;
    const muzzleOffX = power === 'spread' ? 0 : (parity === 0 ? -.07 : .07);
    if (power === 'spread') {
      recoilL = 1; recoilR = 1;
      for (const vx of [-2.2, 0, 2.2]) {
        const mesh = new THREE.Mesh(boltGeo, boltMat);
        mesh.position.set(tank.position.x, .66, tank.position.z - .75);
        mesh.rotation.y = -Math.atan2(vx, 13);
        scene.add(mesh); shots.push({ mesh, vx, speed: 13, pierce: 0, hitSet: null });
      }
    } else if (power === 'rail') {
      if (parity === 0) recoilL = 1; else recoilR = 1;
      const mesh = new THREE.Mesh(railGeo, railMat);
      mesh.position.set(tank.position.x + muzzleOffX, .66, tank.position.z - .85);
      scene.add(mesh); shots.push({ mesh, vx: 0, speed: 19.5, pierce: 3, hitSet: new Set() });
    } else {
      if (parity === 0) recoilL = 1; else recoilR = 1;
      const mesh = new THREE.Mesh(boltGeo, boltMat);
      mesh.position.set(tank.position.x + muzzleOffX, .66, tank.position.z - .75);
      scene.add(mesh); shots.push({ mesh, vx: 0, speed: 13, pierce: 0, hitSet: null });
    }
  }
  function triggerRepulsorPulse() {
    if (pulseCooldown > 0 || state !== 'playing') return false;
    pulseCooldown = 4.5;
    pulseWaveTimer = .38;
    repulsorWave.visible = true;
    repulsorWave.position.z = 4.22;
    repulsorMat.opacity = .85;
    Audio.sfx('zap');
    fx.shake(.16);
    for (const bx of BAY_CENTERS) fx.ring(new THREE.Vector3(bx, .25, 4.22), 0xd7b77a, 1.5, .36);
    for (let i = enemyShots.length - 1; i >= 0; i--) {
      const s = enemyShots[i];
      if (s.mesh.position.z >= .8 && s.mesh.position.z <= 6.5) {
        score += 30;
        fx.burst(s.mesh.position, 0x8fb3d9, 8, { speed: 2.2 });
        scene.remove(s.mesh); enemyShots.splice(i, 1);
      }
    }
    hud();
    return true;
  }
  function enemyFire() {
    const alive = drones.filter(d => d.alive); if (!alive.length) return;
    const drone = alive[Math.floor(Math.random() * alive.length)];
    const mesh = new THREE.Mesh(boltGeo, enemyBoltMat);
    mesh.position.copy(drone.mesh.position); scene.add(mesh); enemyShots.push({ mesh, phase: Math.random() * 6 });
    Audio.sfx('pew', { vol: .35 });
  }
  function damagedBunker(shot) {
    for (let j = bunkers.length - 1; j >= 0; j--) {
      const bunker = bunkers[j];
      if (Math.abs(shot.mesh.position.x - bunker.mesh.position.x) < .2 && Math.abs(shot.mesh.position.z - bunker.mesh.position.z) < .24) {
        bunker.hp--; fx.burst(bunker.mesh.position, 0x8fb3d9, 6, { speed: 1.6 });
        if (bunker.hp <= 0) { scene.remove(bunker.mesh); bunkers.splice(j, 1); }
        else { bunker.mesh.material = crackedMat; bunker.mesh.scale.setScalar(.82); }
        return true;
      }
    }
    return false;
  }
  function hurt() {
    if (invulnerable > 0) return;
    if (shield) { shield = false; invulnerable = 1; fx.burst(tank.position, 0x8fb3d9, 20, { speed: 3 }); Audio.sfx('bounce'); hud(); return; }
    lives--; invulnerable = 2; combo = 0; power = null; fx.explosion(tank.position, 0xd7b77a, .8); Audio.sfx('die');
    reserves.forEach((r, i) => { r.visible = i < lives - 1; });
    hud();
    if (lives <= 0) { state = 'over'; ctx.gameOver(score); }
  }
  function update(dt) {
    if (state !== 'playing') return;
    dt = Math.min(dt, .05); elapsed += dt; fireCooldown -= dt; enemyCooldown -= dt; mysteryTimer -= dt; invulnerable -= dt;
    if (pulseCooldown > 0) pulseCooldown = Math.max(0, pulseCooldown - dt);

    const ax = Input.axis().x;
    tank.position.x = clamp(tank.position.x + ax * dt * 6.5, -6.4, 6.4);
    tank.rotation.z = -ax * .22;
    tank.visible = invulnerable <= 0 || Math.floor(elapsed * 12) % 2 === 0;
    const firingNow = Input.down('fire') || Input.pointer.clicked;
    if (firingNow) fire();
    if (Input.pressed('alt')) triggerRepulsorPulse();

    // Alternating twin-barrel recoil & muzzle flashes
    recoilL = Math.max(0, recoilL - dt * 10);
    recoilR = Math.max(0, recoilR - dt * 10);
    barrelL.position.z = -.28 + recoilL * .14;
    barrelR.position.z = -.28 + recoilR * .14;
    muzzleL.material.opacity = recoilL > .55 ? recoilL : 0;
    muzzleR.material.opacity = recoilR > .55 ? recoilR : 0;

    // Hover-thruster glow disc pulsing beneath turret
    const thrustPulse = .55 + Math.sin(elapsed * 14) * .12 + Math.abs(ax) * .22;
    thrusterMat.opacity = thrustPulse;
    thrusterDisc.scale.setScalar(.95 + Math.sin(elapsed * 10) * .06);
    thrusterSprite.material.opacity = .36 + Math.abs(ax) * .2;

    // Commander yoke console articulation
    yokePivot.rotation.z = -ax * .42;
    yokePivot.rotation.x = firingNow ? -.18 : 0;
    screenMat.color.setHex(pulseWaveTimer > 0 ? 0xd7b77a : 0x4a78c2);

    // Repulsor Pulse wave sweep along brass front trim
    if (pulseWaveTimer > 0) {
      pulseWaveTimer = Math.max(0, pulseWaveTimer - dt);
      const p = 1 - pulseWaveTimer / .38;
      repulsorWave.position.z = 4.22 - p * 2.5;
      repulsorMat.opacity = (1 - p) * .85;
      frontTrimMat.emissive.setHex(0xd7b77a);
      frontTrimMat.emissiveIntensity = (1 - p) * 1.4;
      if (pulseWaveTimer <= 0) { repulsorWave.visible = false; frontTrimMat.emissive.setHex(0x4a78c2); frontTrimMat.emissiveIntensity = .15; }
    }

    shieldRing.visible = shield || invulnerable > 0;
    shieldRing.rotation.z += dt * 2; shieldRing.scale.setScalar(1 + Math.sin(elapsed * 6) * .05);
    shieldRing.material.color.set(shield ? 0x8fb3d9 : 0xd7b77a);

    // Radar telemetry tied to Mystery Cruiser incoming alert lock
    const mysteryAlert = Boolean(mystery) || mysteryTimer <= 2.6;
    if (mysteryAlert && !mysteryAlerted) { mysteryAlerted = true; Audio.sfx('warn', { vol: .18 }); }
    if (!mysteryAlert) mysteryAlerted = false;
    if (mysteryAlert) {
      const targetX = mystery ? mystery.mesh.position.x : -7;
      const targetYaw = Math.atan2(targetX - radar.position.x, -6.3 - radar.position.z);
      radar.rotation.y = THREE.MathUtils.lerp(radar.rotation.y, targetYaw, dt * 4.5);
      const alertBlink = Math.floor(elapsed * 10) % 2 === 0;
      radarBeaconMat.color.setHex(alertBlink ? 0xd95a72 : 0xd7b77a);
    } else {
      radar.rotation.y += dt * .85;
      radarBeaconMat.color.setHex(0x8fb3d9);
    }

    laneLights.forEach((m, i) => {
      if (pulseWaveTimer > 0) { m.color.setHex(0xd7b77a); return; }
      const d = Math.abs(-7.6 + i * .66 - tank.position.x);
      m.color.setHex(d < .9 ? 0xd7b77a : mysteryAlert ? 0xc95a72 : 0x4a78c2);
    });

    // Update live Sapphire Shield Generator Pylons per bay
    const bayCounts = [0, 0, 0, 0];
    for (const b of bunkers) bayCounts[b.bay]++;
    pylons.forEach((py, bi) => {
      const ratio = bayCounts[bi] / 16;
      const pulse = .75 + Math.sin(elapsed * 5 + bi * 1.3) * .25;
      if (ratio > 0) {
        py.emitterMat.color.setHex(0x8fb3d9);
        py.linkBeamMat.opacity = (.22 + ratio * .48) * pulse;
        py.curtainMat.opacity = .05 + ratio * .1;
        py.orbs.forEach(o => { o.material.opacity = .45 * pulse; o.material.color.setHex(0x8fb3d9); });
      } else {
        py.emitterMat.color.setHex(0x7a6242);
        py.linkBeamMat.opacity = .04;
        py.curtainMat.opacity = 0;
        py.orbs.forEach(o => { o.material.opacity = .12; o.material.color.setHex(0xd7b77a); });
      }
    });

    if (power) { powerTime -= dt; if (powerTime <= 0) { power = null; hud(); } }
    for (let i = pickups.length - 1; i >= 0; i--) {
      const pk = pickups[i];
      pk.mesh.position.z += dt * 2.4; pk.mesh.rotation.y += dt * 3;
      if (pk.mesh.position.z > 7.2) { scene.remove(pk.mesh); pickups.splice(i, 1); continue; }
      if (Math.abs(pk.mesh.position.x - tank.position.x) < .68 && Math.abs(pk.mesh.position.z - tank.position.z) < .65) {
        if (pk.type === 'shield') shield = true;
        else if (pk.type === 'repair') { regenerateBunkers(3); score += 50; }
        else { power = pk.type; powerTime = pk.type === 'rail' ? 8 : 9; }
        score += 100; Audio.sfx('power'); fx.burst(pk.mesh.position, POWERS[pk.type].color, 14, { speed: 2 });
        scene.remove(pk.mesh); pickups.splice(i, 1); hud();
      }
    }
    const alive = drones.filter(d => d.alive);
    const speed = .42 + level * .08 + (45 - alive.length) * .04;
    formationX += formationDir * speed * dt;
    const maxCol = alive.length ? Math.max(...alive.map(d => Math.abs(d.x))) : 0;
    if (Math.abs(formationX) > Math.max(.5, 6.2 - maxCol)) {
      formationDir *= -1; formationZ += .2;
      Audio.sfx(`march${marchBeat++ % 4}`, { vol: .28 });
    }
    const pose = Math.floor(elapsed * (1.8 + (45 - alive.length) * .06)) % 2;
    if (pose !== lastMarch) {
      lastMarch = pose;
      for (const d of alive) d.mesh.geometry = invaderGeos[d.type][pose];
    }
    for (const d of alive) {
      d.mesh.position.x = d.x + formationX;
      d.mesh.position.z = d.z + formationZ;
      d.mesh.position.y = .58 + Math.sin(elapsed * 3 + d.x) * .04;
      if (d.mesh.position.z > 3.25) { state = 'over'; ctx.gameOver(score); return; }
    }
    if (enemyCooldown <= 0 && alive.length) {
      enemyFire();
      enemyCooldown = Math.max(.28, 1.5 - level * .1 - alive.length * .004) * (Math.random() * .7 + .65);
    }
    if (mysteryTimer <= 0 && !mystery) {
      const mesh = new THREE.Group();
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(.52, .65, .16, 16), new THREE.MeshStandardMaterial({ color: 0xc95a72, emissive: 0x821e38, emissiveIntensity: .85, metalness: .5 }));
      const dome = new THREE.Mesh(new THREE.SphereGeometry(.3, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xd7b77a, toneMapped: false }));
      dome.position.y = .08; mesh.add(disc); mesh.add(dome);
      mesh.add(glowSprite('#d7b77a', 1.4, .55));
      mesh.position.set(-7, .78, -6.3); scene.add(mesh); mystery = { mesh }; Audio.sfx('ufo');
    }
    if (mystery) {
      mystery.mesh.position.x += dt * 3.8; mystery.mesh.rotation.y += dt * 5;
      if (mystery.mesh.position.x > 7) { scene.remove(mystery.mesh); mystery = null; mysteryTimer = 10 + Math.random() * 8; }
    }
    for (let i = shots.length - 1; i >= 0; i--) {
      const shot = shots[i]; shot.mesh.position.z -= dt * shot.speed; shot.mesh.position.x += dt * (shot.vx || 0);
      if (shot.mesh.position.z < -7 || Math.abs(shot.mesh.position.x) > 8) { combo = 0; scene.remove(shot.mesh); shots.splice(i, 1); hud(); continue; }
      // Friendly bolts (standard, spread, rapid, rail) pass cleanly through friendly sapphire bunkers!
      if (mystery && shot.mesh.position.distanceTo(mystery.mesh.position) < .7) {
        score += 500; ctx.achieve('orbit-siege:mystery'); fx.explosion(mystery.mesh.position, 0xd7b77a, .75);
        dropPickup(mystery.mesh.position);
        scene.remove(mystery.mesh); mystery = null; mysteryTimer = 12;
        if (!shot.hitSet || shot.pierce <= 1) { scene.remove(shot.mesh); shots.splice(i, 1); }
        else shot.pierce--;
        Audio.sfx('explode'); continue;
      }
      const hit = alive.find(d => d.alive && (!shot.hitSet || !shot.hitSet.has(d)) && shot.mesh.position.distanceTo(d.mesh.position) < .46);
      if (hit) {
        hit.alive = false; hit.mesh.visible = false;
        combo++;
        score += (50 + (4 - hit.row) * 15) * multiplier();
        if (Math.random() < .06 + (level > 2 ? .02 : 0)) dropPickup(hit.mesh.position);
        fx.burst(hit.mesh.position, hit.mesh.material.color, 16, { speed: 3 }); Audio.sfx('hit'); hud();
        if (score >= 8000) ctx.achieve('orbit-siege:score');
        if (shot.hitSet && shot.pierce > 1) {
          shot.hitSet.add(hit);
          shot.pierce--;
        } else {
          scene.remove(shot.mesh); shots.splice(i, 1);
        }
      }
    }
    for (let i = enemyShots.length - 1; i >= 0; i--) {
      const shot = enemyShots[i]; shot.mesh.position.z += dt * (4.2 + level * .45);
      shot.mesh.rotation.z = Math.sin(elapsed * 20 + shot.phase) * .5;
      if (shot.mesh.position.z > 7 || damagedBunker(shot)) { scene.remove(shot.mesh); enemyShots.splice(i, 1); continue; }
      if (shot.mesh.position.distanceTo(tank.position) < .48) { hurt(); scene.remove(shot.mesh); enemyShots.splice(i, 1); }
    }
    if (drones.every(d => !d.alive)) { level++; newWave(); }
    playerAv.update(dt, Input.axis(), firingNow, Input.down('alt') || pulseWaveTimer > 0);
    fx.update(dt, camera);
  }
  return { id, title: 'ORBIT SIEGE', scene, camera,
    start() { state = 'playing'; Save.countPlay(id); ctx.achieve(`${id}:play`); newWave(); },
    update, render() {}, pause() { state = 'paused'; }, resume() { if (state === 'paused') state = 'playing'; },
    restart() {
      score = 0; lives = 3; level = 1; shotsFired = 0; combo = 0; power = null; shield = false;
      pulseCooldown = 0; pulseWaveTimer = 0; bunkersRestored = 0;
      state = 'playing'; newWave();
    },
    dispose() {
      disposed = true; playerAv.dispose(); fx.dispose(); disposeTree(scene);
      clearArray(drones); clearArray(shots); clearArray(enemyShots); clearArray(bunkers); clearArray(pickups);
      pickupGeo.dispose(); crackedMat.dispose(); bunkerMat.dispose();
      if (mystery) scene.remove(mystery.mesh);
      invaderGeos.flat().forEach(g => g.dispose()); rowMats.forEach(m => m.dispose());
      bunkerGeo.dispose(); boltGeo.dispose(); railGeo.dispose(); boltMat.dispose(); railMat.dispose(); enemyBoltMat.dispose();
    },
    qa() {
      return {
        id, score, lives, level, state, enemies: drones.filter(d => d.alive).length, bunkers: bunkers.length,
        bullets: shots.length, enemyBullets: enemyShots.length, shotsFired, player: tank.position.toArray(),
        elapsed, combo, power, shield, pickups: pickups.length,
        pulseCooldown: Number(pulseCooldown.toFixed(2)), mysteryAlert: Boolean(mystery) || mysteryTimer <= 2.6, bunkersRestored,
      };
    },
  };
}

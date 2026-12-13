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

export function createOrbitSiege(ctx) {
  const id = 'orbit-siege';
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#10151e');
  scene.fog = new THREE.Fog('#10151e', 18, 44);
  scene.add(new THREE.HemisphereLight(0xe5eaff, 0x4b4853, 1.6));
  const moon = new THREE.DirectionalLight(0xc5e8ff, 2.2); moon.position.set(-6, 10, 4); scene.add(moon);
  const camera = new THREE.PerspectiveCamera(53, innerWidth / innerHeight, .1, 80);
  camera.position.set(0, 9.5, 15.8); camera.lookAt(0, .3, 0);
  const playerAv = attachArcadePlayerAvatar(scene, Save.settings.avatar, { name: 'Orbit Siege player', position: [-7.8, -0.5, 8.2], rotationY: Math.PI - 0.5, scale: 1.45, grip: 'blaster' });

  // Lunar regolith beyond the base, and a plated defence deck under the cannon.
  const ground = new THREE.Mesh(new THREE.BoxGeometry(30, .25, 30), pbr('rock', { repeat: 10, color: 0x8a90a0, roughness: .95 }));
  ground.position.set(0, -.22, -4); scene.add(ground);
  const deckTex = canvasTexture(512, 256, (g, w, h) => {
    g.fillStyle = '#2b3240'; g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 64) for (let x = 0; x < w; x += 64) {
      const v = 44 + ((x * 7 + y * 13) % 5) * 3;
      g.fillStyle = `rgb(${v},${v + 6},${v + 16})`; g.fillRect(x + 2, y + 2, 60, 60);
      g.fillStyle = 'rgba(0,0,0,.35)'; for (const [dx, dy] of [[8, 8], [54, 8], [8, 54], [54, 54]]) g.fillRect(x + dx, y + dy, 3, 3);
    }
    g.fillStyle = '#c9a548';
    for (let x = 0; x < w; x += 32) { g.save(); g.translate(x, 0); g.transform(1, 0, -.6, 1, 0, 0); g.fillRect(0, 0, 14, 10); g.fillRect(0, h - 10, 14, 10); g.restore(); }
  });
  deckTex.wrapS = deckTex.wrapT = THREE.RepeatWrapping; deckTex.repeat.set(4, 1);
  const deck = new THREE.Mesh(new THREE.BoxGeometry(16, .18, 3.4), new THREE.MeshStandardMaterial({ map: deckTex, metalness: .55, roughness: .45 }));
  deck.position.set(0, -.02, 5.9); scene.add(deck);
  const deckSteel = new THREE.MeshStandardMaterial({ color: 0x8a93a6, metalness: .85, roughness: .3 });
  const parapet = new THREE.Mesh(new THREE.BoxGeometry(16, .22, .16), deckSteel);
  parapet.position.set(0, .14, 7.55); scene.add(parapet);
  // Lower deck defensive energy pylons and illuminated gold trim
  const brassTrimMat = new THREE.MeshStandardMaterial({ color: 0xc9a95c, metalness: .78, roughness: .28 });
  const frontTrim = new THREE.Mesh(new THREE.BoxGeometry(16.05, .06, .12), brassTrimMat);
  frontTrim.position.set(0, .09, 4.22); scene.add(frontTrim);
  for (const px of [-5.2, -1.8, 1.8, 5.2]) {
    const pylon = new THREE.Mesh(new THREE.CylinderGeometry(.09, .13, .62, 8), deckSteel);
    pylon.position.set(px, .28, 7.35); scene.add(pylon);
    const cap = new THREE.Mesh(new THREE.SphereGeometry(.10, 8, 8), new THREE.MeshBasicMaterial({ color: 0x9fd8ff, toneMapped: false }));
    cap.position.set(px, .64, 7.35); scene.add(cap);
  }
  // Embedded lane lights that run along the front edge of the deck.
  const laneLights = [];
  for (let i = 0; i < 24; i++) {
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(.32, .03, .07), new THREE.MeshBasicMaterial({ color: 0x9fd8ff, toneMapped: false }));
    lamp.position.set(-7.6 + i * .66, .085, 4.3); scene.add(lamp); laneLights.push(lamp.material);
  }
  // Base structures flanking the deck: radar dish and fuel silos.
  const silos = new THREE.Group(); scene.add(silos);
  for (const sx of [-7.6, 7.6]) {
    const silo = new THREE.Mesh(new THREE.CylinderGeometry(.42, .48, 1.5, 18), deckSteel); silo.position.set(sx, .65, 6.2); silos.add(silo);
    const cap = new THREE.Mesh(new THREE.SphereGeometry(.42, 18, 8, 0, Math.PI * 2, 0, Math.PI / 2), deckSteel); cap.position.set(sx, 1.4, 6.2); silos.add(cap);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(.43, .43, .1, 18), new THREE.MeshStandardMaterial({ color: 0xc9a548, metalness: .6, roughness: .35 }));
    band.position.set(sx, .9, 6.2); silos.add(band);
  }
  const radar = new THREE.Group(); radar.position.set(-6.2, .2, 7.0); scene.add(radar);
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(.05, .07, 1.2, 8), deckSteel); mast.position.y = .6; radar.add(mast);
  const dish = new THREE.Mesh(new THREE.SphereGeometry(.5, 20, 10, 0, Math.PI * 2, 0, Math.PI / 3.2), new THREE.MeshStandardMaterial({ color: 0xdfe5ee, metalness: .5, roughness: .35, side: THREE.DoubleSide }));
  dish.rotation.x = -Math.PI / 2.4; dish.position.y = 1.25; radar.add(dish);
  // Scattered craters on the regolith between the deck and the shields.
  for (const [cx, cz, cr] of [[-5.5, 1.6, .7], [-1.2, 2.4, .45], [2.8, 1.2, .6], [6.1, 2.6, .5], [-3.4, -1.4, .8], [4.4, -2.6, .9]]) {
    const rim = new THREE.Mesh(new THREE.TorusGeometry(cr, cr * .18, 6, 20), pbr('rock', { color: 0x6a7082, roughness: 1 }));
    rim.rotation.x = Math.PI / 2; rim.scale.z = .5; rim.position.set(cx, -.08, cz); scene.add(rim);
  }
  // Distant ringed moon & lunar crater ridges
  const lunarMoon = new THREE.Mesh(new THREE.SphereGeometry(2.8, 24, 16), pbr('rock', { color: 0x8ea4c8 }));
  lunarMoon.position.set(6.5, 5.2, -22); scene.add(lunarMoon);
  for (const [cx, cz, cr] of [[-7.5, -8.5, 1.4], [-3, -9.2, 1.1], [3.5, -9, 1.3], [7.8, -8.6, 1.5]]) {
    const ridge = new THREE.Mesh(new THREE.ConeGeometry(cr, cr * .9, 6), pbr('rock', { color: 0x343d5c }));
    ridge.position.set(cx, cr * .35, cz); scene.add(ridge);
  }
  const stars = new Float32Array(1200);
  for (let i = 0; i < stars.length; i += 3) { stars[i] = Math.random() * 40 - 20; stars[i + 1] = Math.random() * 14 + 2; stars[i + 2] = Math.random() * 44 - 22; }
  const starGeo = new THREE.BufferGeometry(); starGeo.setAttribute('position', new THREE.BufferAttribute(stars, 3));
  scene.add(new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xaadfff, size: .055 })));

  const fx = new Fx(scene, ctx.renderer.preset.particles, 650);
  const tank = new THREE.Group(); tank.position.set(0, .36, 5.8); scene.add(tank);
  const hull = new THREE.Mesh(new THREE.BoxGeometry(.8, .3, .62), new THREE.MeshStandardMaterial({ color: 0x388d9e, metalness: .7, roughness: .25 })); tank.add(hull);
  const tankGlow = glowSprite('#9fd8ff', 1.0, .28); tankGlow.position.y = .15; tank.add(tankGlow);
  // Twin-barrel cannon on top of the speeder, with recoil and a muzzle flash.
  const turret = new THREE.Group(); turret.position.set(0, .3, -.05); tank.add(turret);
  const turretBase = new THREE.Mesh(new THREE.CylinderGeometry(.2, .26, .14, 16), deckSteel); turret.add(turretBase);
  const barrels = new THREE.Group(); turret.add(barrels);
  for (const bx of [-.07, .07]) {
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(.035, .045, .56, 10), deckSteel);
    barrel.rotation.x = Math.PI / 2; barrel.position.set(bx, .05, -.28); barrels.add(barrel);
  }
  const muzzle = glowSprite('#fff2c4', .7, 0); muzzle.position.set(0, .05, -.6); turret.add(muzzle);
  const shieldRing = new THREE.Mesh(new THREE.TorusGeometry(.62, .025, 8, 40), new THREE.MeshBasicMaterial({ color: 0x9fd8ff, transparent: true, opacity: .8, toneMapped: false }));
  shieldRing.rotation.x = Math.PI / 2; shieldRing.visible = false; tank.add(shieldRing);
  // Reserve cannons parked on the deck show the remaining lives.
  const reserves = [0, 1, 2, 3].map(i => {
    const r = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(.42, .14, .3), deckSteel); r.add(body);
    const gun = new THREE.Mesh(new THREE.CylinderGeometry(.03, .03, .3, 8), deckSteel); gun.rotation.x = Math.PI / 2; gun.position.set(0, .1, -.12); r.add(gun);
    r.position.set(5.2 + i * .6, .15, 7.05); scene.add(r);
    return r;
  });
  let disposed = false;
  model('speeder', { height: .68 }).then(figure => {
    if (disposed) return;
    figure.traverse(o => { o.userData.sharedAsset = true; });
    figure.position.y = -.36; tank.add(figure); hull.visible = false;
  }).catch(() => {});

  const invaderGeos = PATTERNS.map(([a, b]) => [buildInvaderGeo(a), buildInvaderGeo(b)]);
  const rowColors = ['#ff5278', '#ff9d42', '#ffe652', '#70ff9c', '#cc62ff'];
  const rowMats = rowColors.map(c => new THREE.MeshPhysicalMaterial({ color: c, emissive: c, emissiveIntensity: .45, metalness: .3, roughness: .22, clearcoat: .8 }));
  const bunkerGeo = new THREE.CylinderGeometry(.15, .15, .24, 6);
  bunkerGeo.rotateX(Math.PI / 2);
  const bunkerMat = new THREE.MeshPhysicalMaterial({ color: 0x8fc8ff, emissive: 0x1d4e7a, emissiveIntensity: .5, metalness: .1, roughness: .15, transparent: true, opacity: .78, clearcoat: 1 });
  const crackedMat = new THREE.MeshPhysicalMaterial({ color: 0xffb27a, emissive: 0x7a2e10, emissiveIntensity: .55, metalness: .1, roughness: .3, transparent: true, opacity: .7 });
  const pylons = [];
  for (const cx of [-4.8, -1.6, 1.6, 4.8]) {
    const pylon = new THREE.Group(); pylon.position.set(cx, 0, 3.6); scene.add(pylon); pylons.push(pylon);
    const base = new THREE.Mesh(new THREE.BoxGeometry(2.1, .12, .5), deckSteel); base.position.y = -.02; pylon.add(base);
    for (const px of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(.05, .07, 1.05, 8), deckSteel); post.position.set(px * 1.05, .5, 0); pylon.add(post);
      const emitter = new THREE.Mesh(new THREE.SphereGeometry(.08, 10, 8), new THREE.MeshBasicMaterial({ color: 0x9fd8ff, toneMapped: false })); emitter.position.set(px * 1.05, 1.06, 0); pylon.add(emitter);
    }
  }
  const boltGeo = new THREE.BoxGeometry(.09, .09, .38);
  const boltMat = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
  const enemyBoltMat = new THREE.MeshBasicMaterial({ color: 0xff7055, toneMapped: false });

  let drones = [], bunkers = [], shots = [], enemyShots = [], mystery = null, pickups = [];
  let power = null, powerTime = 0, shield = false, combo = 0, recoil = 0;
  const POWERS = { rapid: { color: '#ffd36a', label: 'RAPID' }, spread: { color: '#ff8ad8', label: 'SPREAD' }, shield: { color: '#9fd8ff', label: 'SHIELD' } };
  const pickupGeo = new THREE.OctahedronGeometry(.22, 0);
  const multiplier = () => 1 + Math.min(3, Math.floor(combo / 6));
  function hud() {
    ctx.hud({ score, hi: Save.hi(id), lives: '♥'.repeat(Math.max(lives, 0)), title: 'ORBIT SIEGE',
      level: `WAVE ${level}${multiplier() > 1 ? ` · x${multiplier()} CHAIN` : ''}${power ? ` · ${POWERS[power].label} ${Math.ceil(powerTime)}s` : ''}${shield ? ' · SHIELD' : ''}` });
  }
  function dropPickup(position, kind) {
    const type = kind || ['rapid', 'spread', 'shield'][Math.floor(Math.random() * 3)];
    const mesh = new THREE.Mesh(pickupGeo, new THREE.MeshStandardMaterial({ color: POWERS[type].color, emissive: POWERS[type].color, emissiveIntensity: .6, metalness: .4, roughness: .25 }));
    mesh.add(glowSprite(POWERS[type].color, .9, .45));
    mesh.position.set(position.x, .5, position.z); scene.add(mesh);
    pickups.push({ mesh, type });
  }
  let score = 0, lives = 3, level = 1, state = 'ready', elapsed = 0, fireCooldown = 0, enemyCooldown = 1.2, formationX = 0, formationZ = 0, formationDir = 1, mysteryTimer = 11, invulnerable = 0, shotsFired = 0, marchBeat = 0, lastMarch = 0;

  function clearArray(array) { for (const item of array) scene.remove(item.mesh); array.length = 0; }
  function addBunkers() {
    clearArray(bunkers);
    for (const cx of [-4.8, -1.6, 1.6, 4.8]) for (let row = 0; row < 3; row++) for (let col = 0; col < 7; col++) {
      if (row === 0 && (col === 0 || col === 6)) continue;
      if (row === 2 && col >= 2 && col <= 4) continue;
      const mesh = new THREE.Mesh(bunkerGeo, bunkerMat);
      mesh.position.set(cx + (col - 3) * .27, .22 + row * .26, 3.6);
      scene.add(mesh);
      bunkers.push({ mesh, hp: 2 });
    }
  }
  function newWave() {
    clearArray(drones); clearArray(shots); clearArray(enemyShots); clearArray(pickups);
    if (mystery) { scene.remove(mystery.mesh); mystery = null; }
    formationX = 0; formationZ = 0; formationDir = 1; mysteryTimer = 10; enemyCooldown = 1; marchBeat = 0;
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
    addBunkers();
    Audio.sfx('levelup');
    reserves.forEach((r, i) => { r.visible = i < lives - 1; });
    hud();
  }
  function fire() {
    const cap = power === 'rapid' ? 6 : power === 'spread' ? 9 : 3;
    if (fireCooldown > 0 || shots.length >= cap) return;
    fireCooldown = power === 'rapid' ? .09 : .2; shotsFired++; Audio.sfx('laser');
    for (const vx of power === 'spread' ? [-2.2, 0, 2.2] : [0]) {
      const mesh = new THREE.Mesh(boltGeo, boltMat);
      mesh.position.set(tank.position.x, .66, tank.position.z - .75);
      mesh.rotation.y = -Math.atan2(vx, 13);
      scene.add(mesh); shots.push({ mesh, vx });
    }
    recoil = 1;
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
        bunker.hp--; fx.burst(bunker.mesh.position, 0x9fd8ff, 6, { speed: 1.6 });
        if (bunker.hp <= 0) { scene.remove(bunker.mesh); bunkers.splice(j, 1); }
        else { bunker.mesh.material = crackedMat; bunker.mesh.scale.setScalar(.82); }
        return true;
      }
    }
    return false;
  }
  function hurt() {
    if (invulnerable > 0) return;
    if (shield) { shield = false; invulnerable = 1; fx.burst(tank.position, 0x9fd8ff, 20, { speed: 3 }); Audio.sfx('bounce'); hud(); return; }
    lives--; invulnerable = 2; combo = 0; power = null; fx.explosion(tank.position, 0xffb27a, .8); Audio.sfx('die');
    reserves.forEach((r, i) => { r.visible = i < lives - 1; });
    hud();
    if (lives <= 0) { state = 'over'; ctx.gameOver(score); }
  }
  function update(dt) {
    if (state !== 'playing') return;
    dt = Math.min(dt, .05); elapsed += dt; fireCooldown -= dt; enemyCooldown -= dt; mysteryTimer -= dt; invulnerable -= dt;
    tank.position.x = clamp(tank.position.x + Input.axis().x * dt * 6.5, -6.4, 6.4);
    tank.rotation.z = -Input.axis().x * .22;
    tank.visible = invulnerable <= 0 || Math.floor(elapsed * 12) % 2 === 0;
    if (Input.down('fire') || Input.pointer.clicked) fire();
    recoil = Math.max(0, recoil - dt * 9);
    barrels.position.z = recoil * .12;
    muzzle.material.opacity = recoil > .6 ? recoil : 0;
    shieldRing.visible = shield || invulnerable > 0;
    shieldRing.rotation.z += dt * 2; shieldRing.scale.setScalar(1 + Math.sin(elapsed * 6) * .05);
    shieldRing.material.color.set(shield ? 0x9fd8ff : 0xffb27a);
    radar.rotation.y += dt * .8;
    laneLights.forEach((m, i) => { const d = Math.abs(-7.6 + i * .66 - tank.position.x); m.color.setHex(d < .9 ? 0xffe3a0 : 0x5f8fb8); });
    if (power) { powerTime -= dt; if (powerTime <= 0) { power = null; hud(); } }
    for (let i = pickups.length - 1; i >= 0; i--) {
      const pk = pickups[i];
      pk.mesh.position.z += dt * 2.4; pk.mesh.rotation.y += dt * 3;
      if (pk.mesh.position.z > 7.2) { scene.remove(pk.mesh); pickups.splice(i, 1); continue; }
      if (Math.abs(pk.mesh.position.x - tank.position.x) < .65 && Math.abs(pk.mesh.position.z - tank.position.z) < .6) {
        if (pk.type === 'shield') shield = true; else { power = pk.type; powerTime = 9; }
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
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(.52, .65, .16, 16), new THREE.MeshStandardMaterial({ color: 0xff3b5c, emissive: 0xc01032, emissiveIntensity: .9, metalness: .5 }));
      const dome = new THREE.Mesh(new THREE.SphereGeometry(.3, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffe478, toneMapped: false }));
      dome.position.y = .08; mesh.add(disc); mesh.add(dome);
      mesh.add(glowSprite('#ff5a7a', 1.4, .55));
      mesh.position.set(-7, .78, -6.3); scene.add(mesh); mystery = { mesh }; Audio.sfx('ufo');
    }
    if (mystery) {
      mystery.mesh.position.x += dt * 3.8; mystery.mesh.rotation.y += dt * 5;
      if (mystery.mesh.position.x > 7) { scene.remove(mystery.mesh); mystery = null; mysteryTimer = 10 + Math.random() * 8; }
    }
    for (let i = shots.length - 1; i >= 0; i--) {
      const shot = shots[i]; shot.mesh.position.z -= dt * 13; shot.mesh.position.x += dt * (shot.vx || 0);
      if (shot.mesh.position.z < -7 || Math.abs(shot.mesh.position.x) > 8) { combo = 0; scene.remove(shot.mesh); shots.splice(i, 1); hud(); continue; }
      if (damagedBunker(shot)) { scene.remove(shot.mesh); shots.splice(i, 1); continue; }
      if (mystery && shot.mesh.position.distanceTo(mystery.mesh.position) < .7) {
        score += 500; ctx.achieve('orbit-siege:mystery'); fx.explosion(mystery.mesh.position, 0xffd45a, .75);
        dropPickup(mystery.mesh.position);
        scene.remove(mystery.mesh); mystery = null; mysteryTimer = 12; scene.remove(shot.mesh); shots.splice(i, 1); Audio.sfx('explode'); continue;
      }
      const hit = alive.find(d => d.alive && shot.mesh.position.distanceTo(d.mesh.position) < .46);
      if (hit) {
        hit.alive = false; hit.mesh.visible = false;
        combo++;
        score += (50 + (4 - hit.row) * 15) * multiplier();
        if (Math.random() < .05 + (level > 2 ? .02 : 0)) dropPickup(hit.mesh.position);
        fx.burst(hit.mesh.position, hit.mesh.material.color, 16, { speed: 3 }); Audio.sfx('hit'); hud();
        if (score >= 8000) ctx.achieve('orbit-siege:score');
        scene.remove(shot.mesh); shots.splice(i, 1);
      }
    }
    for (let i = enemyShots.length - 1; i >= 0; i--) {
      const shot = enemyShots[i]; shot.mesh.position.z += dt * (4.2 + level * .45);
      shot.mesh.rotation.z = Math.sin(elapsed * 20 + shot.phase) * .5;
      if (shot.mesh.position.z > 7 || damagedBunker(shot)) { scene.remove(shot.mesh); enemyShots.splice(i, 1); continue; }
      if (shot.mesh.position.distanceTo(tank.position) < .48) { hurt(); scene.remove(shot.mesh); enemyShots.splice(i, 1); }
    }
    if (drones.every(d => !d.alive)) { level++; newWave(); }
    playerAv.update(dt, Input.axis(), Input.down('fire'), Input.down('alt'));
    fx.update(dt, camera);
  }
  return { id, title: 'ORBIT SIEGE', scene, camera,
    start() { state = 'playing'; Save.countPlay(id); ctx.achieve(`${id}:play`); newWave(); },
    update, render() {}, pause() { state = 'paused'; }, resume() { if (state === 'paused') state = 'playing'; },
    restart() { score = 0; lives = 3; level = 1; shotsFired = 0; combo = 0; power = null; shield = false; state = 'playing'; newWave(); },
    dispose() {
      disposed = true; playerAv.dispose(); fx.dispose(); disposeTree(scene);
      clearArray(drones); clearArray(shots); clearArray(enemyShots); clearArray(bunkers); clearArray(pickups); pickupGeo.dispose(); crackedMat.dispose();
      if (mystery) scene.remove(mystery.mesh);
      invaderGeos.flat().forEach(g => g.dispose()); rowMats.forEach(m => m.dispose());
      bunkerGeo.dispose(); bunkerMat.dispose(); boltGeo.dispose(); boltMat.dispose(); enemyBoltMat.dispose();
    },
    qa() { return { id, score, lives, level, state, enemies: drones.filter(d => d.alive).length, bunkers: bunkers.length, bullets: shots.length, enemyBullets: enemyShots.length, shotsFired, player: tank.position.toArray(), elapsed, combo, power, shield, pickups: pickups.length }; },
  };
}

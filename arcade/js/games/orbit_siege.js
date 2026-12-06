import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Input } from '../core/input.js';
import { Audio } from '../core/audio.js';
import { Save } from '../core/save.js';
import { Fx, glowSprite } from '../core/fx.js';
import { model, pbr, disposeTree } from '../core/assets.js';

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

  const ground = new THREE.Mesh(new THREE.BoxGeometry(18, .25, 16), pbr('rock', { repeat: 6, color: 0x77757a, roughness: .92 }));
  ground.position.y = -.2; scene.add(ground);
  const horizonBar = new THREE.Mesh(new THREE.BoxGeometry(15, .05, .08), new THREE.MeshBasicMaterial({ color: 0x3fffd2, toneMapped: false }));
  horizonBar.position.set(0, -.05, 6.4); scene.add(horizonBar);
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
  const tankGlow = glowSprite('#39ffe0', 1.25, .35); tankGlow.position.y = .15; tank.add(tankGlow);
  let disposed = false;
  model('speeder', { height: .68 }).then(figure => {
    if (disposed) return;
    figure.traverse(o => { o.userData.sharedAsset = true; });
    figure.position.y = -.36; tank.add(figure); hull.visible = false;
  }).catch(() => {});

  const invaderGeos = PATTERNS.map(([a, b]) => [buildInvaderGeo(a), buildInvaderGeo(b)]);
  const rowColors = ['#ff5278', '#ff9d42', '#ffe652', '#70ff9c', '#cc62ff'];
  const rowMats = rowColors.map(c => new THREE.MeshPhysicalMaterial({ color: c, emissive: c, emissiveIntensity: .45, metalness: .3, roughness: .22, clearcoat: .8 }));
  const bunkerGeo = new THREE.BoxGeometry(.25, .25, .28);
  const bunkerMat = new THREE.MeshStandardMaterial({ color: 0x62f5a8, emissive: 0x16784a, emissiveIntensity: .55, metalness: .25, roughness: .28 });
  const boltGeo = new THREE.BoxGeometry(.09, .09, .38);
  const boltMat = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
  const enemyBoltMat = new THREE.MeshBasicMaterial({ color: 0xff7055, toneMapped: false });

  let drones = [], bunkers = [], shots = [], enemyShots = [], mystery = null;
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
    clearArray(drones); clearArray(shots); clearArray(enemyShots);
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
    ctx.hud({ score, hi: Save.hi(id), level: `WAVE ${level}`, lives: '♥'.repeat(lives), title: 'ORBIT SIEGE' });
  }
  function fire() {
    if (fireCooldown > 0 || shots.length >= 3) return;
    fireCooldown = .2; shotsFired++; Audio.sfx('laser');
    const mesh = new THREE.Mesh(boltGeo, boltMat);
    mesh.position.set(tank.position.x, .42, tank.position.z - .55);
    scene.add(mesh); shots.push({ mesh });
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
        bunker.hp--; fx.burst(bunker.mesh.position, 0x74ffe0, 6, { speed: 1.6 });
        if (bunker.hp <= 0) { scene.remove(bunker.mesh); bunkers.splice(j, 1); }
        else bunker.mesh.scale.setScalar(.72);
        return true;
      }
    }
    return false;
  }
  function hurt() {
    if (invulnerable > 0) return;
    lives--; invulnerable = 2; fx.explosion(tank.position, 0x75fce5, .8); Audio.sfx('die');
    ctx.hud({ lives: '♥'.repeat(Math.max(lives, 0)) });
    if (lives <= 0) { state = 'over'; ctx.gameOver(score); }
  }
  function update(dt) {
    if (state !== 'playing') return;
    dt = Math.min(dt, .05); elapsed += dt; fireCooldown -= dt; enemyCooldown -= dt; mysteryTimer -= dt; invulnerable -= dt;
    tank.position.x = clamp(tank.position.x + Input.axis().x * dt * 6.5, -6.4, 6.4);
    tank.rotation.z = -Input.axis().x * .22;
    tank.visible = invulnerable <= 0 || Math.floor(elapsed * 12) % 2 === 0;
    if (Input.down('fire') || Input.pointer.clicked) fire();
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
      const shot = shots[i]; shot.mesh.position.z -= dt * 13;
      if (shot.mesh.position.z < -7 || damagedBunker(shot)) { scene.remove(shot.mesh); shots.splice(i, 1); continue; }
      if (mystery && shot.mesh.position.distanceTo(mystery.mesh.position) < .7) {
        score += 500; ctx.achieve('orbit-siege:mystery'); fx.explosion(mystery.mesh.position, 0xffd45a, .75);
        scene.remove(mystery.mesh); mystery = null; mysteryTimer = 12; scene.remove(shot.mesh); shots.splice(i, 1); Audio.sfx('explode'); continue;
      }
      const hit = alive.find(d => d.alive && shot.mesh.position.distanceTo(d.mesh.position) < .46);
      if (hit) {
        hit.alive = false; hit.mesh.visible = false;
        score += 50 + (4 - hit.row) * 15;
        fx.burst(hit.mesh.position, hit.mesh.material.color, 16, { speed: 3 }); Audio.sfx('hit'); ctx.hud({ score });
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
    fx.update(dt, camera);
  }
  return { id, title: 'ORBIT SIEGE', scene, camera,
    start() { state = 'playing'; Save.countPlay(id); ctx.achieve(`${id}:play`); newWave(); },
    update, render() {}, pause() { state = 'paused'; }, resume() { if (state === 'paused') state = 'playing'; },
    restart() { score = 0; lives = 3; level = 1; shotsFired = 0; state = 'playing'; newWave(); },
    dispose() {
      disposed = true; fx.dispose(); disposeTree(scene);
      clearArray(drones); clearArray(shots); clearArray(enemyShots); clearArray(bunkers);
      if (mystery) scene.remove(mystery.mesh);
      invaderGeos.flat().forEach(g => g.dispose()); rowMats.forEach(m => m.dispose());
      bunkerGeo.dispose(); bunkerMat.dispose(); boltGeo.dispose(); boltMat.dispose(); enemyBoltMat.dispose();
    },
    qa() { return { id, score, lives, level, state, enemies: drones.filter(d => d.alive).length, bunkers: bunkers.length, bullets: shots.length, enemyBullets: enemyShots.length, shotsFired, player: tank.position.toArray(), elapsed }; },
  };
}

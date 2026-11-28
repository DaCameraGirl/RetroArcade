import * as THREE from 'three';
import { Input } from '../core/input.js';
import { Audio } from '../core/audio.js';
import { Save } from '../core/save.js';
import { Fx, glowSprite } from '../core/fx.js';
import { model, pbr, disposeTree } from '../core/assets.js';

const clamp = THREE.MathUtils.clamp;
const LANES = 5, COLS = 9, TILE = 1.32;
const laneZ = lane => -3.2 + lane * TILE;
const colX = col => -5.2 + col * TILE;

// Tower-defense garden: plant seed turrets along lanes to stop waves of
// marching doom bugs from reaching the garden shed.

function buildSeedTurret(color) {
  const g = new THREE.Group();
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(.22, .32, .36, 10), new THREE.MeshStandardMaterial({ color: 0xb5684a, roughness: .65 }));
  pot.position.y = .18; g.add(pot);
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(.04, .06, .52, 6), new THREE.MeshStandardMaterial({ color: 0x3bbb48 }));
  stem.position.y = .55; g.add(stem);
  const bloom = new THREE.Mesh(new THREE.SphereGeometry(.18, 12, 8), new THREE.MeshPhysicalMaterial({ color, emissive: color, emissiveIntensity: .4, roughness: .22, clearcoat: .8 }));
  bloom.position.y = .82; g.add(bloom);
  for (let i = 0; i < 5; i++) {
    const a = i * Math.PI * 2 / 5;
    const petal = new THREE.Mesh(new THREE.SphereGeometry(.08, 8, 6), new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: .2 }));
    petal.position.set(Math.cos(a) * .15, .82, Math.sin(a) * .15); g.add(petal);
  }
  return g;
}

function buildDoomBug(tier) {
  const g = new THREE.Group();
  const colors = [0x8b48c8, 0xc83870, 0x38c868, 0xff8838][tier % 4];
  const bodyMat = new THREE.MeshPhysicalMaterial({ color: colors, emissive: colors, emissiveIntensity: .35, roughness: .25, clearcoat: .7 });
  const body = new THREE.Mesh(new THREE.SphereGeometry(.28, 12, 10), bodyMat);
  body.scale.set(1, .7, 1.2); body.position.y = .24; g.add(body);
  const shell = new THREE.Mesh(new THREE.SphereGeometry(.26, 10, 8, 0, Math.PI * 2, 0, Math.PI * .55), new THREE.MeshStandardMaterial({ color: colors, metalness: .3, roughness: .3 }));
  shell.position.y = .32; g.add(shell);
  for (const sx of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(.06, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffe478 }));
    eye.position.set(sx * .12, .34, -.22); g.add(eye);
    for (let i = 0; i < 3; i++) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(.02, .02, .22, 6), new THREE.MeshStandardMaterial({ color: 0x444444 }));
      leg.position.set(sx * .22, .08, -.12 + i * .12); leg.rotation.z = sx * .6; g.add(leg);
    }
  }
  const antenna = [];
  for (const sx of [-1, 1]) {
    const a = new THREE.Mesh(new THREE.CylinderGeometry(.012, .012, .22, 6), new THREE.MeshStandardMaterial({ color: 0x444444 }));
    a.position.set(sx * .08, .48, -.18); a.rotation.x = -.6; g.add(a); antenna.push(a);
  }
  g.userData.antenna = antenna;
  g.userData.bodyMat = bodyMat;
  return g;
}

export function createGardenOfDoom(ctx) {
  const id = 'garden-of-doom';
  const scene = new THREE.Scene(); scene.background = new THREE.Color('#081818'); scene.fog = new THREE.Fog('#081818', 18, 40);
  scene.add(new THREE.HemisphereLight(0xa0d8b0, 0x142c18, 2.2));
  const sun = new THREE.DirectionalLight(0xffe8c0, 1.8); sun.position.set(-6, 10, 5); scene.add(sun);
  const camera = new THREE.PerspectiveCamera(51, innerWidth / innerHeight, .1, 70);
  camera.position.set(0, 10, 14.5); camera.lookAt(0, 0, 0);

  // Garden grid ground with lane markings.
  const ground = new THREE.Mesh(new THREE.BoxGeometry(14, .2, 9.2), pbr('grass', { repeat: 5, color: 0x3ea84a }));
  ground.position.y = -.12; scene.add(ground);
  const path = new THREE.Mesh(new THREE.BoxGeometry(14, .04, 9.2), pbr('soil', { repeat: 4, color: 0x5e4a38 }));
  path.position.y = -.01; scene.add(path);
  for (let lane = 0; lane < LANES; lane++) {
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(13.5, .01, .04), new THREE.MeshBasicMaterial({ color: 0x68c478, toneMapped: false }));
    stripe.position.set(0, .02, laneZ(lane) + TILE / 2); scene.add(stripe);
  }
  // Garden shed at left side (goal to protect)
  const shed = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.6, 8.5), pbr('wood', { repeat: 2, color: 0x8b5e38 }));
  shed.position.set(-6.5, .7, 0); scene.add(shed);
  const roof = new THREE.Mesh(new THREE.ConeGeometry(1.3, .8, 4), new THREE.MeshStandardMaterial({ color: 0xc83838, roughness: .6 }));
  roof.rotation.y = Math.PI / 4; roof.position.set(-6.5, 1.65, 0); roof.scale.z = 3.3; scene.add(roof);
  const shedSign = glowSprite('#ffe478', 1.5, .4); shedSign.position.set(-6.5, 2.2, 0); scene.add(shedSign);
  // Doom portal at right edge
  for (let lane = 0; lane < LANES; lane++) {
    const portal = new THREE.Mesh(new THREE.TorusGeometry(.42, .06, 8, 18, Math.PI), new THREE.MeshBasicMaterial({ color: 0xc858ff, toneMapped: false }));
    portal.rotation.z = Math.PI / 2; portal.rotation.y = Math.PI / 2; portal.position.set(6.3, .4, laneZ(lane)); scene.add(portal);
  }

  const fx = new Fx(scene, ctx.renderer.preset.particles, 600);

  // Cursor for plant placement
  const cursor = new THREE.Mesh(new THREE.BoxGeometry(TILE * .9, .06, TILE * .9), new THREE.MeshBasicMaterial({ color: 0x78ff9a, transparent: true, opacity: .35 }));
  cursor.position.y = .05; scene.add(cursor);
  let cursorLane = 2, cursorCol = 2;

  const seedGeo = new THREE.SphereGeometry(.1, 8, 6), seedMat = new THREE.MeshBasicMaterial({ color: 0xffe478, toneMapped: false });

  let plants = [], bugs = [], seeds = [], score = 0, lives = 5, level = 1, state = 'ready', elapsed = 0, sun_energy = 50, spawnTimer = 2, sunTimer = 5, invuln = 0, shotsFired = 0, bugsKilled = 0, disposed = false;
  const PLANT_COST = 25;
  const TURRET_TYPES = [
    { color: 0xff6a8a, rate: 1.1, damage: 1, name: 'Rose' },
    { color: 0x62c8ff, rate: 1.8, damage: 2, name: 'Frost' },
    { color: 0xffe458, rate: .8, damage: 1, name: 'Sunbloom' },
  ];
  let turretType = 0;

  function hud() { ctx.hud({ score, hi: Save.hi(id), level: `WAVE ${level} · ☀${sun_energy}`, lives: '♥'.repeat(Math.max(0, lives)), title: 'GARDEN OF DOOM' }); }

  function placePlant() {
    if (sun_energy < PLANT_COST) return;
    const key = `${cursorCol},${cursorLane}`;
    if (plants.some(p => p.col === cursorCol && p.lane === cursorLane)) return;
    sun_energy -= PLANT_COST;
    const type = TURRET_TYPES[turretType % TURRET_TYPES.length];
    const mesh = buildSeedTurret(type.color);
    mesh.position.set(colX(cursorCol), 0, laneZ(cursorLane)); scene.add(mesh);
    plants.push({ mesh, col: cursorCol, lane: cursorLane, cooldown: type.rate, rate: type.rate, damage: type.damage, hp: 3 });
    shotsFired++; Audio.sfx('power'); fx.ring(mesh.position, type.color, .6); hud();
  }
  function spawnBug() {
    const lane = Math.floor(Math.random() * LANES);
    const tier = Math.min(3, Math.floor(level / 3) + (Math.random() < .2 ? 1 : 0));
    const mesh = buildDoomBug(tier);
    mesh.position.set(6.6, .02, laneZ(lane)); scene.add(mesh);
    bugs.push({ mesh, lane, hp: 2 + tier, speed: .65 + level * .04 + Math.random() * .15, tier, alive: true, eatTimer: 0 });
  }
  function build() {
    for (const p of plants) scene.remove(p.mesh); plants = [];
    for (const b of bugs) scene.remove(b.mesh); bugs = [];
    for (const s of seeds) scene.remove(s.mesh); seeds = [];
    sun_energy = 50; spawnTimer = 2.5; sunTimer = 5; hud();
    Audio.sfx('levelup');
  }
  function update(dt) {
    if (state !== 'playing') return;
    dt = Math.min(dt, .05); elapsed += dt; spawnTimer -= dt; sunTimer -= dt; invuln -= dt;

    // Cursor movement
    const dir = Input.dir4();
    if (dir && Input.pressed('up')) cursorLane = Math.max(0, cursorLane - 1);
    if (dir && Input.pressed('down')) cursorLane = Math.min(LANES - 1, cursorLane + 1);
    // Also handle axis for smoother movement
    if (Input.pressed('left')) cursorCol = Math.max(0, cursorCol - 1);
    if (Input.pressed('right')) cursorCol = Math.min(COLS - 1, cursorCol + 1);
    cursor.position.set(colX(cursorCol), .05, laneZ(cursorLane));

    if (Input.pressed('fire')) placePlant();
    if (Input.pressed('alt')) turretType = (turretType + 1) % TURRET_TYPES.length;

    // Sun energy generation
    if (sunTimer <= 0) {
      sun_energy += 15; sunTimer = 7 - Math.min(3, level * .3);
      fx.burst(new THREE.Vector3(0, 3, 0), 0xffe478, 10); hud();
    }

    // Spawn bugs
    if (spawnTimer <= 0) {
      spawnBug();
      spawnTimer = Math.max(.6, 2.8 - level * .15);
    }

    // Plant shooting
    for (const plant of plants) {
      plant.cooldown -= dt;
      plant.mesh.children[2].rotation.y += dt * 2; // spin bloom
      if (plant.cooldown <= 0) {
        // Find nearest bug in this lane
        const target = bugs.filter(b => b.alive && b.lane === plant.lane && b.mesh.position.x > colX(plant.col))
          .sort((a, b) => a.mesh.position.x - b.mesh.position.x)[0];
        if (target) {
          plant.cooldown = plant.rate;
          const mesh = new THREE.Mesh(seedGeo, seedMat);
          mesh.position.set(colX(plant.col), .5, laneZ(plant.lane)); scene.add(mesh);
          seeds.push({ mesh, lane: plant.lane, damage: plant.damage });
          Audio.sfx('pew', { vol: .3 });
        }
      }
    }

    // Seed movement
    for (let i = seeds.length - 1; i >= 0; i--) {
      const s = seeds[i]; s.mesh.position.x += dt * 8;
      if (s.mesh.position.x > 7) { scene.remove(s.mesh); seeds.splice(i, 1); continue; }
      const hit = bugs.find(b => b.alive && b.lane === s.lane && Math.abs(b.mesh.position.x - s.mesh.position.x) < .4);
      if (hit) {
        hit.hp -= s.damage;
        fx.burst(s.mesh.position, 0xffe478, 6); Audio.sfx('hit');
        scene.remove(s.mesh); seeds.splice(i, 1);
        if (hit.hp <= 0) {
          hit.alive = false; hit.mesh.visible = false;
          score += 50 + hit.tier * 25; bugsKilled++;
          fx.explosion(hit.mesh.position, hit.mesh.userData.bodyMat?.color || 0xc858ff, .5);
          Audio.sfx('pop'); ctx.hud({ score });
          if (score >= 10000) ctx.achieve(`${id}:score`);
        }
      }
    }

    // Bug movement
    for (const b of bugs) {
      if (!b.alive) continue;
      // Check if eating a plant
      const plant = plants.find(p => p.lane === b.lane && Math.abs(colX(p.col) - b.mesh.position.x) < .45);
      if (plant) {
        b.eatTimer += dt;
        if (b.eatTimer > .8) {
          plant.hp--;
          b.eatTimer = 0;
          fx.burst(plant.mesh.position, 0xff6a8a, 5);
          if (plant.hp <= 0) {
            scene.remove(plant.mesh); plants.splice(plants.indexOf(plant), 1);
            Audio.sfx('explode');
          }
        }
      } else {
        b.mesh.position.x -= b.speed * dt;
        b.eatTimer = 0;
      }
      b.mesh.position.y = .02 + Math.abs(Math.sin(elapsed * 6 + b.mesh.position.x)) * .06;
      b.mesh.userData.antenna?.forEach((a, i) => { a.rotation.z = Math.sin(elapsed * 8 + i) * .25; });

      // Bug reached the shed
      if (b.mesh.position.x < -5.6) {
        b.alive = false; b.mesh.visible = false;
        lives--; Audio.sfx('die'); fx.explosion(shed.position, 0xff5858, .5);
        hud();
        if (lives <= 0) { state = 'over'; ctx.gameOver(score); }
      }
    }

    // Clear dead bugs
    for (let i = bugs.length - 1; i >= 0; i--) {
      if (!bugs[i].alive) { scene.remove(bugs[i].mesh); bugs.splice(i, 1); }
    }

    // Wave complete: no more bugs alive and spawn timer won't create more this wave
    const waveBugs = 6 + level * 2;
    if (bugsKilled >= waveBugs && bugs.length === 0) {
      level++; bugsKilled = 0;
      ctx.achieve(`${id}:wave`);
      build();
    }

    fx.update(dt, camera);
  }
  return { id, title: 'GARDEN OF DOOM', scene, camera,
    start() { state = 'playing'; Save.countPlay(id); ctx.achieve(`${id}:play`); build(); },
    update, render() {}, pause() { state = 'paused'; }, resume() { if (state === 'paused') state = 'playing'; },
    restart() { score = 0; lives = 5; level = 1; elapsed = 0; shotsFired = bugsKilled = 0; turretType = 0; cursorLane = 2; cursorCol = 2; state = 'playing'; build(); },
    dispose() { disposed = true; fx.dispose(); disposeTree(scene); seedGeo.dispose(); seedMat.dispose(); },
    qa() { return { id, score, lives, level, state, enemies: bugs.filter(b => b.alive).length, plants: plants.length, seeds: seeds.length, shotsFired, bullets: seeds.length, bugsKilled, sun_energy, player: cursor.position.toArray(), elapsed }; },
  };
}

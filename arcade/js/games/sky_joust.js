import * as THREE from 'three';
import { Input } from '../core/input.js';
import { Audio } from '../core/audio.js';
import { Save } from '../core/save.js';
import { Fx, glowSprite } from '../core/fx.js';
import { pbr, disposeTree } from '../core/assets.js';
import { attachArcadePlayerAvatar } from '../lobby/avatar.js';

const clamp = THREE.MathUtils.clamp;

// Armored knight riding a large articulated feathered bird.
function buildKnightRider(birdColor, armorColor, plumeColor) {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshPhysicalMaterial({ color: birdColor, roughness: .62, clearcoat: .16 });
  const featherMat = new THREE.MeshStandardMaterial({ color: birdColor, roughness: .45 });
  const armorMat = new THREE.MeshStandardMaterial({ color: armorColor, metalness: .78, roughness: .24 });
  const plumeMat = new THREE.MeshStandardMaterial({ color: plumeColor, emissive: plumeColor, emissiveIntensity: .25 });

  // Bird torso, neck, head, beak
  const torso = new THREE.Mesh(new THREE.SphereGeometry(.3, 16, 12), bodyMat);
  torso.scale.set(1.35, .88, .92); torso.position.y = .14; g.add(torso);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(.08, .12, .26, 10), bodyMat);
  neck.position.set(.26, .34, 0); neck.rotation.z = -.35; g.add(neck);
  const bHead = new THREE.Mesh(new THREE.SphereGeometry(.14, 12, 10), bodyMat);
  bHead.position.set(.34, .47, 0); g.add(bHead);
  const beak = new THREE.Mesh(new THREE.ConeGeometry(.055, .2, 6), new THREE.MeshStandardMaterial({ color: 0xffb838, roughness: .4 }));
  beak.rotation.z = -Math.PI / 2; beak.position.set(.5, .45, 0); g.add(beak);
  for (const sz of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(.032, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffffff }));
    eye.position.set(.38, .51, sz * .09); g.add(eye);
    const pup = new THREE.Mesh(new THREE.SphereGeometry(.018, 6, 4), new THREE.MeshBasicMaterial({ color: 0x111 }));
    pup.position.set(.4, .51, sz * .1); g.add(pup);
  }

  // Articulated feathered wings
  const wings = [];
  for (const sz of [-1, 1]) {
    const wPivot = new THREE.Group();
    wPivot.position.set(0, .2, sz * .24);
    for (let f = 0; f < 4; f++) {
      const feather = new THREE.Mesh(new THREE.BoxGeometry(.22 - f * .03, .04, .48 - f * .04), featherMat);
      feather.position.set(-f * .08, 0, sz * (.24 - f * .02));
      feather.rotation.y = sz * (-0.12 * f);
      wPivot.add(feather);
    }
    g.add(wPivot); wings.push(wPivot);
  }

  // Fanned tail feathers
  const tail = new THREE.Group(); tail.position.set(-.38, .14, 0);
  for (let i = -2; i <= 2; i++) {
    const tf = new THREE.Mesh(new THREE.BoxGeometry(.28, .035, .09), featherMat);
    tf.position.set(-.12, 0, i * .065); tf.rotation.y = i * .16; tail.add(tf);
  }
  g.add(tail);

  // Armored Knight Rider
  const rider = new THREE.Group(); rider.position.set(-.02, .38, 0); g.add(rider);
  const cuirass = new THREE.Mesh(new THREE.CylinderGeometry(.13, .11, .28, 10), armorMat);
  cuirass.position.y = .14; rider.add(cuirass);
  const helm = new THREE.Mesh(new THREE.SphereGeometry(.12, 12, 10), armorMat);
  helm.position.y = .36; rider.add(helm);
  const visor = new THREE.Mesh(new THREE.BoxGeometry(.1, .04, .14), new THREE.MeshStandardMaterial({ color: 0x1a1e28, metalness: .9 }));
  visor.position.set(.07, .36, 0); rider.add(visor);
  const plume = new THREE.Mesh(new THREE.ConeGeometry(.05, .22, 6), plumeMat);
  plume.position.set(-.02, .52, 0); plume.rotation.z = .35; rider.add(plume);
  const shield = new THREE.Mesh(new THREE.CylinderGeometry(.14, .14, .03, 6), plumeMat);
  shield.rotation.x = Math.PI / 2; shield.position.set(.04, .16, .16); rider.add(shield);

  // Jousting lance
  const lance = new THREE.Mesh(new THREE.CylinderGeometry(.018, .042, .95, 8), new THREE.MeshStandardMaterial({ color: 0xe6ecff, metalness: .88, roughness: .18 }));
  lance.rotation.z = -Math.PI / 2; lance.position.set(.56, .18, -.12); rider.add(lance);

  g.userData.wings = wings;
  g.userData.tail = tail;
  g.userData.rider = rider;
  g.scale.setScalar(1.28);
  return g;
}

function buildStoneIsland(w, rockMat, grassMat, hasWaterfall = false) {
  const g = new THREE.Group();
  const top = new THREE.Mesh(new THREE.BoxGeometry(w, .16, 1.5), grassMat);
  top.position.y = .04; g.add(top);
  const rock = new THREE.Mesh(new THREE.BoxGeometry(w * .94, .34, 1.38), rockMat);
  rock.position.y = -.2; g.add(rock);
  const crag = new THREE.Mesh(new THREE.ConeGeometry(w * .42, .65, 5), rockMat);
  crag.rotation.x = Math.PI; crag.scale.set(1, 1, .45); crag.position.y = -.65; g.add(crag);
  if (hasWaterfall) {
    const fall = new THREE.Mesh(new THREE.BoxGeometry(.35, 3.2, .12), new THREE.MeshBasicMaterial({ color: 0x6ce2ff, transparent: true, opacity: .68 }));
    fall.position.set(0, -1.6, .68); g.add(fall);
  }
  return g;
}

function buildCastleTower(x, y, z, scale = 1) {
  const g = new THREE.Group();
  const stone = new THREE.MeshStandardMaterial({ color: 0x1b2b48, roughness: .72 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x7c2944, roughness: .48 });
  const body = new THREE.Mesh(new THREE.CylinderGeometry(.7, .85, 3.8, 10), stone);
  body.position.y = 1.9; g.add(body);
  const roof = new THREE.Mesh(new THREE.ConeGeometry(.95, 1.5, 10), roofMat);
  roof.position.y = 4.55; g.add(roof);
  const win = new THREE.Mesh(new THREE.BoxGeometry(.25, .4, .1), new THREE.MeshBasicMaterial({ color: 0xd7b77a }));
  win.position.set(0, 2.5, .75); g.add(win);
  g.position.set(x, y, z); g.scale.setScalar(scale);
  return g;
}

export function createSkyJoust(ctx) {
  const id = 'sky-joust';
  const scene = new THREE.Scene(); scene.background = new THREE.Color('#0d162c'); scene.fog = new THREE.Fog('#132242', 16, 46);
  scene.add(new THREE.HemisphereLight(0xcbd5e1, 0x152a4e, 1.9));
  const sun = new THREE.DirectionalLight(0xeef4ff, 2.1); sun.position.set(-6, 12, 8); scene.add(sun);
  const camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, .1, 80);
  camera.position.set(0, 4.5, 15.6);
  const playerAv = attachArcadePlayerAvatar(scene, Save.settings.avatar, { name: 'Sky Joust player', position: [-7.6, -0.5, 7.8], rotationY: Math.PI - 0.5, scale: 1.45, grip: 'racket' }); camera.lookAt(0, 1.5, 0);

  // Moonlight backdrop & castle skyline + clouds
  const sunDisc = new THREE.Mesh(new THREE.SphereGeometry(2.6, 20, 16), new THREE.MeshBasicMaterial({ color: 0xd7b77a }));
  sunDisc.position.set(0, 3.5, -24); scene.add(sunDisc);
  scene.add(buildCastleTower(-8.5, -2.5, -14, 1.3));
  scene.add(buildCastleTower(8.8, -2.8, -15, 1.4));
  scene.add(buildCastleTower(-3.5, -3.2, -18, 1.1));
  const cloudMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: .88 });
  for (const [cx, cy, cz] of [[-6, 5.2, -9], [5.5, 5.8, -10], [0, 6.4, -12], [-9, 1.5, -11], [9, 2.2, -12]]) {
    const cl = new THREE.Group(); cl.position.set(cx, cy, cz);
    for (let k = -1; k <= 1; k++) {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(.75 - Math.abs(k) * .18, 10, 8), cloudMat);
      puff.position.set(k * .65, Math.abs(k) * -.12, 0); puff.scale.set(1.3, .75, .8); cl.add(puff);
    }
    scene.add(cl);
  }

  // Molten lava sea below with glowing surface
  const lavaFloor = new THREE.Mesh(new THREE.BoxGeometry(22, .25, 16), pbr('rock', { repeat: 4, color: 0xff4a1c, emissive: 0xaa2008, emissiveIntensity: .85 }));
  lavaFloor.position.y = -2.2; scene.add(lavaFloor);
  for (const [lx, lz] of [[-4, -3], [3, -5], [0, 2], [-5, 4], [5, 1]]) {
    const bubble = glowSprite('#ff7830', 3.0, .26); bubble.position.set(lx, -1.8, lz); scene.add(bubble);
  }

  const fx = new Fx(scene, ctx.renderer.preset.particles, 700);
  const hero = buildKnightRider(0x4a78c2, 0xe2e8f0, 0xd7b77a);
  hero.position.set(-4, 2, 0); scene.add(hero);
  const heroGlow = glowSprite('#8fb3d9', 1.1, .28); heroGlow.position.y = .15; hero.add(heroGlow);

  const rockMat = pbr('rock', { repeat: 2, color: 0x2a3c63 });
  const grassMat = pbr('grass', { repeat: 2, color: 0x2f7550 });
  const WAVE_LAYOUTS = [
    [{ x: -4, y: .4, w: 3.3 }, { x: 3.6, y: .4, w: 3.1 }, { x: 0, y: 2.6, w: 2.9, fall: true }, { x: -3.2, y: 4.5, w: 2.5 }, { x: 4.1, y: 4.3, w: 2.7 }, { x: 0, y: -1.1, w: 4.2 }],
    [{ x: 0, y: 3.8, w: 3.2, fall: true }, { x: -4.4, y: 1.8, w: 3.0 }, { x: 4.4, y: 1.8, w: 3.0 }, { x: -2.2, y: -.4, w: 2.6 }, { x: 2.2, y: -.4, w: 2.6 }],
    [{ x: -4.8, y: 3.6, w: 2.8 }, { x: 4.8, y: 3.6, w: 2.8 }, { x: 0, y: 1.5, w: 4.4, fall: true }, { x: -3.8, y: -.9, w: 2.6 }, { x: 3.8, y: -.9, w: 2.6 }],
    [{ x: -2.5, y: 4.4, w: 2.4 }, { x: 2.5, y: 4.4, w: 2.4 }, { x: -4.6, y: 1.2, w: 2.6 }, { x: 0, y: 2.0, w: 2.2, fall: true }, { x: 4.6, y: 1.2, w: 2.6 }, { x: 0, y: -1.0, w: 3.6 }],
  ];
  const islandGroup = new THREE.Group(); scene.add(islandGroup);
  let platData = WAVE_LAYOUTS[0];

  const enemyPalettes = [
    [0x8f2944, 0x3b4863, 0xd7b77a], [0x3b4d82, 0xcbd5e1, 0x8fb3d9],
    [0xb88642, 0x2a3954, 0xd7b77a], [0x2f7d58, 0x1e2c44, 0x8fb3d9],
  ];
  let enemies = [], eggs = [], spawnTimers = [], pendingWaveSpawns = [];
  let score = 0, lives = 3, level = 1, state = 'ready', elapsed = 0, invuln = 0, shotsFired = 0, eggsCollected = 0;
  let vy = 0, hx = -4, hy = 2;

  function clearSpawnTimers() {
    for (const handle of spawnTimers) clearTimeout(handle);
    spawnTimers = [];
  }
  function schedulePendingSpawns() {
    clearSpawnTimers();
    if (!pendingWaveSpawns.length) return;
    const queue = [...pendingWaveSpawns];
    queue.forEach((isBoss, idx) => {
      const handle = setTimeout(() => {
        spawnTimers = spawnTimers.filter(t => t !== handle);
        if (state !== 'playing') return;
        const pos = pendingWaveSpawns.indexOf(isBoss);
        if (pos >= 0) pendingWaveSpawns.splice(pos, 1);
        spawnEnemy(isBoss);
      }, idx * 650);
      spawnTimers.push(handle);
    });
  }

  function hud() { ctx.hud({ score, hi: Save.hi(id), level: `WAVE ${level}`, lives: '♥'.repeat(Math.max(0, lives)), title: 'SKY JOUST' }); }
  function spawnEnemy(isBoss = false) {
    const [bc, ac, pc] = isBoss ? [0x3b1848, 0xffe048, 0xff2850] : enemyPalettes[enemies.length % enemyPalettes.length];
    const mesh = buildKnightRider(bc, ac, pc);
    if (isBoss) mesh.scale.setScalar(1.75);
    const side = Math.random() < .5 ? -1 : 1;
    mesh.position.set(side * 7.2, 1 + Math.random() * 3.5, 0);
    mesh.scale.x = (isBoss ? 1.75 : 1.28) * -side;
    scene.add(mesh);
    enemies.push({ mesh, vx: -side * (1.6 + level * .18 + Math.random() * .5), vy: 0, flapTimer: .4 + Math.random() * .8, hp: isBoss ? 3 : 1, boss: isBoss, alive: true });
  }
  function spawnEgg(x, y) {
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(.17, 12, 10), new THREE.MeshPhysicalMaterial({ color: 0xffeeb0, roughness: .25, clearcoat: 1 }));
    mesh.scale.y = 1.25; mesh.position.set(x, y, 0); scene.add(mesh);
    eggs.push({ mesh, vy: -1.5, timer: 7 });
  }
  function build() {
    clearSpawnTimers();
    pendingWaveSpawns = [];
    for (const e of enemies) scene.remove(e.mesh); enemies = [];
    for (const e of eggs) scene.remove(e.mesh); eggs = [];
    while (islandGroup.children.length) islandGroup.remove(islandGroup.children[0]);
    platData = WAVE_LAYOUTS[(level - 1) % WAVE_LAYOUTS.length];
    for (const p of platData) {
      const mesh = buildStoneIsland(p.w, rockMat, grassMat, !!p.fall);
      mesh.position.set(p.x, p.y, 0); islandGroup.add(mesh);
    }
    const count = Math.min(8, 3 + level);
    for (let i = 0; i < count; i++) pendingWaveSpawns.push(level % 3 === 0 && i === count - 1);
    schedulePendingSpawns();
    hud(); Audio.sfx('levelup');
  }
  function onPlatform(px, py) {
    for (const p of platData) if (Math.abs(px - p.x) < p.w / 2 + .15 && py >= p.y - .1 && py <= p.y + .3) return p;
    return null;
  }
  function hurt() {
    if (invuln > 0) return;
    lives--; invuln = 2; Audio.sfx('die'); fx.explosion(hero.position, 0x62c8ff, .8);
    hx = -4; hy = 2; vy = 0; hud();
    if (lives <= 0) { state = 'over'; ctx.gameOver(score); }
  }
  function update(dt) {
    if (state !== 'playing') return;
    dt = Math.min(dt, .05); elapsed += dt; invuln -= dt;
    const ax = Input.axis().x;
    hx = clamp(hx + ax * dt * 5.6, -6.8, 6.8);
    if (Input.pressed('fire') || Input.pressed('up')) { vy = 5.0; shotsFired++; Audio.sfx('jump'); }
    vy -= dt * 11; hy += vy * dt;
    if (vy <= 0) { const plat = onPlatform(hx, hy); if (plat && hy >= plat.y - .08) { hy = plat.y + .24; vy = 0; } }
    if (hy < -1.8) hurt();
    if (hy > 6.5) { hy = 6.5; vy = Math.min(0, vy); }
    hero.position.set(hx, hy, 0);
    hero.rotation.z = clamp(vy * .08, -.45, .45);
    hero.scale.x = ax < -.1 ? -1 : ax > .1 ? 1 : hero.scale.x;
    hero.visible = invuln <= 0 || Math.floor(elapsed * 12) % 2 === 0;
    hero.userData.wings.forEach((w, i) => { w.rotation.x = (i ? 1 : -1) * Math.sin(elapsed * 13) * (vy > 1 ? .6 : .22); });
    hero.userData.tail.rotation.z = Math.sin(elapsed * 8) * .15;
    if (hero.userData.rider) {
      hero.userData.rider.position.y = .38 + Math.sin(elapsed * 13) * (vy > 1 ? .028 : .012);
      hero.userData.rider.rotation.z = clamp(-vy * .035, -.16, .16);
    }

    for (const e of enemies) {
      if (!e.alive) continue;
      e.flapTimer -= dt;
      if (e.flapTimer <= 0) { e.vy = 3.2 + Math.random() * 1.5; e.flapTimer = .6 + Math.random() * .8; }
      e.vy -= dt * 8; e.mesh.position.x += e.vx * dt; e.mesh.position.y += e.vy * dt;
      if (e.mesh.position.x > 7.5) e.mesh.position.x = -7.5;
      if (e.mesh.position.x < -7.5) e.mesh.position.x = 7.5;
      if (e.vy <= 0) { const plat = onPlatform(e.mesh.position.x, e.mesh.position.y); if (plat && e.mesh.position.y >= plat.y - .08) { e.mesh.position.y = plat.y + .24; e.vy = 0; } }
      if (e.mesh.position.y < -1.6) { e.mesh.position.y = -1.6; e.vy = 3.5; }
      if (e.mesh.position.y > 6.2) { e.mesh.position.y = 6.2; e.vy = Math.min(0, e.vy); }
      e.mesh.rotation.z = clamp(e.vy * .06, -.35, .35);
      e.mesh.scale.x = e.vx > 0 ? 1 : -1;
      const ePhase = elapsed * 11 + e.mesh.position.x;
      e.mesh.userData.wings?.forEach((w, i) => { w.rotation.x = (i ? 1 : -1) * Math.sin(ePhase) * (e.vy > 1 ? .55 : .2); });
      if (e.mesh.userData.tail) e.mesh.userData.tail.rotation.z = Math.sin(ePhase * .7) * .12;
      if (e.mesh.userData.rider) {
        e.mesh.userData.rider.position.y = .38 + Math.sin(ePhase) * (e.vy > 1 ? .024 : .01);
        e.mesh.userData.rider.rotation.z = clamp(-e.vy * .03, -.14, .14);
      }
      const dx = Math.abs(hx - e.mesh.position.x), dy = hy - e.mesh.position.y;
      if (dx < .65 && Math.abs(dy) < .65) {
        if (dy > .15) {
          e.hp--;
          if (e.hp > 0) { vy = 4.2; e.vy = -2; Audio.sfx('brick'); fx.burst(e.mesh.position, 0xffe048, 12); }
          else {
            e.alive = false; e.mesh.visible = false; score += (e.boss ? 500 : 150) + level * 25;
            Audio.sfx('hit'); fx.explosion(e.mesh.position, 0xff80a0, .65);
            spawnEgg(e.mesh.position.x, e.mesh.position.y); vy = 3.6; ctx.hud({ score });
            if (score >= 15000) ctx.achieve(`${id}:score`);
          }
        } else if (dy < -.15) hurt();
        else { e.vx *= -1; vy = 2.2; e.vy = 2.2; fx.burst(hero.position, 0xffe478, 10); }
      }
    }
    for (let i = eggs.length - 1; i >= 0; i--) {
      const egg = eggs[i]; egg.vy -= dt * 5; egg.mesh.position.y += egg.vy * dt; egg.timer -= dt; egg.mesh.rotation.z += dt * 3;
      const plat = onPlatform(egg.mesh.position.x, egg.mesh.position.y);
      if (plat && egg.vy <= 0 && egg.mesh.position.y >= plat.y - .08) { egg.mesh.position.y = plat.y + .22; egg.vy = 0; }
      if (egg.mesh.position.y < -1.8 || egg.timer <= 0) { scene.remove(egg.mesh); eggs.splice(i, 1); continue; }
      if (Math.abs(hx - egg.mesh.position.x) < .45 && Math.abs(hy - egg.mesh.position.y) < .45) {
        score += 250; eggsCollected++; Audio.sfx('pickup'); fx.burst(egg.mesh.position, 0xffe478, 14);
        if (eggsCollected >= 10) ctx.achieve(`${id}:egg`);
        scene.remove(egg.mesh); eggs.splice(i, 1); ctx.hud({ score });
      }
    }
    lavaFloor.material.emissiveIntensity = .75 + Math.sin(elapsed * 3) * .15;
    if (pendingWaveSpawns.length === 0 && enemies.every(e => !e.alive) && eggs.length === 0) { level++; build(); }
    playerAv.update(dt, Input.axis(), Input.down('fire'), Input.down('alt'));
    fx.update(dt, camera);
  }
  return { id, title: 'SKY JOUST', scene, camera,
    start() { state = 'playing'; Save.countPlay(id); ctx.achieve(`${id}:play`); build(); },
    update, render() {},
    pause() { state = 'paused'; clearSpawnTimers(); },
    resume() { if (state === 'paused') { state = 'playing'; schedulePendingSpawns(); } },
    restart() { clearSpawnTimers(); pendingWaveSpawns = []; score = 0; lives = 3; level = 1; elapsed = 0; shotsFired = 0; eggsCollected = 0; hx = -4; hy = 2; vy = 0; state = 'playing'; build(); },
    dispose() { clearSpawnTimers(); pendingWaveSpawns = []; playerAv.dispose(); fx.dispose(); disposeTree(scene); },
    qa() { return { id, score, lives, level, state, enemies: enemies.filter(e => e.alive).length, eggs: eggs.length, shotsFired, bullets: 0, player: hero.position.toArray(), elapsed }; },
  };
}

import * as THREE from 'three';
import { Input } from '../core/input.js';
import { Audio } from '../core/audio.js';
import { Save } from '../core/save.js';
import { Fx, glowSprite } from '../core/fx.js';
import { model, disposeTree, Animator } from '../core/assets.js';

const clamp = THREE.MathUtils.clamp;

function buildInsectAlien(tier) {
  const g = new THREE.Group();
  const colors = [0x3ff6ff, 0xff5a9f, 0xffe23f][tier];
  const accent = [0xffe23f, 0x70f9ff, 0xff4a6a][tier];
  const bodyMat = new THREE.MeshPhysicalMaterial({ color: colors, emissive: colors, emissiveIntensity: .12, metalness: .55, roughness: .34, clearcoat: .31 });
  const wingMat = new THREE.MeshPhysicalMaterial({ color: accent, emissive: accent, emissiveIntensity: .42, metalness: .2, roughness: .25 });
  g.userData.bodyMat = bodyMat;
  const core = new THREE.Mesh(new THREE.OctahedronGeometry(tier === 0 ? .28 : .22, 1), bodyMat);
  core.scale.set(1.1, .6, 1.3); g.add(core);
  const wings = [];
  for (const sx of [-1, 1]) {
    const w = new THREE.Mesh(new THREE.BoxGeometry(tier === 0 ? .36 : .28, .05, tier === 0 ? .26 : .2), wingMat);
    w.position.set(sx * .24, 0, .02); w.rotation.y = sx * -.35;
    g.add(w); wings.push(w);
  }
  if (tier === 0) {
    for (const sx of [-1, 1]) {
      const horn = new THREE.Mesh(new THREE.ConeGeometry(.07, .24, 6), wingMat);
      horn.rotation.x = Math.PI / 2; horn.position.set(sx * .14, .06, .26); g.add(horn);
    }
  }
  g.userData.wings = wings;
  return g;
}

export function createSwarmStrike(ctx) {
  const id = 'swarm-strike';
  const scene = new THREE.Scene(); scene.background = new THREE.Color('#151922');
  scene.fog = new THREE.Fog('#151922', 22, 52);
  scene.add(new THREE.HemisphereLight(0xd9e0e8, 0x4c4548, 1.64));
  const sun = new THREE.DirectionalLight(0xffe1c2, 1.85); sun.position.set(-6, 10, 5); scene.add(sun);
  const camera = new THREE.PerspectiveCamera(53, innerWidth / innerHeight, .1, 80);
  camera.position.set(0, 9.8, 15.8); camera.lookAt(0, .2, 0);

  // Deep-space ringed planet and scrolling starfield.
  const planet = new THREE.Mesh(new THREE.SphereGeometry(5.2, 32, 20), new THREE.MeshStandardMaterial({ color: 0x6240a6, emissive: 0x220c48, emissiveIntensity: .55, roughness: .9 }));
  planet.position.set(0, -4.5, -22); scene.add(planet);
  const ring = new THREE.Mesh(new THREE.RingGeometry(6.1, 7.6, 64), new THREE.MeshBasicMaterial({ color: 0xee8df8, side: THREE.DoubleSide, transparent: true, opacity: .35 }));
  ring.position.copy(planet.position); ring.rotation.x = -.62; scene.add(ring);
  const starCount = 450, starPos = new Float32Array(starCount * 3);
  for (let i = 0; i < starCount; i++) { starPos[i * 3] = Math.random() * 28 - 14; starPos[i * 3 + 1] = Math.random() * 8 - 3; starPos[i * 3 + 2] = Math.random() * 26 - 15; }
  const starGeo = new THREE.BufferGeometry(); starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  scene.add(new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xc2e6ff, size: .075 })));

  const fx = new Fx(scene, ctx.renderer.preset.particles, 700);
  const fighter = new THREE.Group(); fighter.position.set(0, .4, 5.8); scene.add(fighter);
  const hull = new THREE.Mesh(new THREE.ConeGeometry(.38, .9, 6), new THREE.MeshStandardMaterial({ color: 0xe6f2ff, metalness: .6, roughness: .22 }));
  hull.rotation.x = -Math.PI / 2; fighter.add(hull);
  const wingman = new THREE.Group(); wingman.position.set(.68, 0, 0); wingman.visible = false; fighter.add(wingman);
  const fighterGlow = glowSprite('#ffe23f', 1.4, .4); fighterGlow.position.z = .35; fighter.add(fighterGlow);
  const fighterShield = new THREE.Mesh(new THREE.SphereGeometry(.72, 16, 12), new THREE.MeshBasicMaterial({ color: 0x62f7ff, transparent: true, opacity: .28, wireframe: true }));
  fighterShield.visible = false; fighter.add(fighterShield);
  let disposed = false;
  model('ship_b', { height: .65 }).then(fig => {
    if (disposed) return; fig.traverse(o => { o.userData.sharedAsset = true; });
    fig.position.y = -.32; fighter.add(fig); hull.visible = false;
  }).catch(() => {});
  model('ship_b', { height: .52 }).then(fig => {
    if (disposed) return; fig.traverse(o => { o.userData.sharedAsset = true; });
    fig.position.y = -.26; wingman.add(fig);
  }).catch(() => {});

  const boltGeo = new THREE.BoxGeometry(.09, .09, .42), boltMat = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
  const enemyBoltMat = new THREE.MeshBasicMaterial({ color: 0xff627a, toneMapped: false });
  const beamGeo = new THREE.ConeGeometry(.85, 3.2, 24), beamMat = new THREE.MeshBasicMaterial({ color: 0xb3d6e4, transparent: true, opacity: .18, depthWrite: false, side: THREE.DoubleSide });

  let drones = [], shots = [], enemyShots = [], waveToken = 0, lionAnims = [];
  let score = 0, lives = 3, level = 1, state = 'ready', elapsed = 0, fireCooldown = 0, enemyCooldown = 1.2, formationX = 0, invulnerable = 0, shotsFired = 0, diveTimer = 2.6, twin = false, captured = false;

  function clearArray(a) { for (const x of a) scene.remove(x.mesh); a.length = 0; }
  function newWave() {
    const token = ++waveToken;
    lionAnims.length = 0;
    clearArray(drones); clearArray(shots); clearArray(enemyShots);
    formationX = 0; enemyCooldown = 1.1; diveTimer = 2.4; captured = false;
    const rows = 4, cols = 8, form = (level - 1) % 4;
    for (let row = 0; row < rows; row++) for (let col = 0; col < cols; col++) {
      if (form === 1 && (col === 3 || col === 4) && row > 0) continue;
      if (form === 2 && Math.abs(col - 3.5) + row > 5) continue;
      if (form === 3 && (row + col) % 2 === 1 && row > 0) continue;
      const tier = row === 0 ? 0 : row === 1 ? 1 : 2;
      const mesh = buildInsectAlien(tier);
      const baseX = (col - (cols - 1) / 2) * 1.18, baseZ = -5.4 + row * .84;
      const entrySide = col < cols / 2 ? -1 : 1;
      const delay = (row * cols + (entrySide < 0 ? col : cols - 1 - col)) * .05;
      mesh.position.set(entrySide * 9, .8, -8);
      scene.add(mesh);
      const captor = row === 0 && col === 3;
      const drone = { mesh, tier, hp: tier === 0 ? 2 : 1, x: baseX, z: baseZ, row, alive: true, entryT: -delay, entrySide, diving: 0, divePhase: 0, diveX: baseX, captor, beam: null, captive: null };
      if (captor) {
        const beam = new THREE.Mesh(beamGeo, beamMat);
        beam.rotation.x = Math.PI / 2; beam.position.z = 1.6; beam.visible = false;
        mesh.add(beam); drone.beam = beam;
      }
      if (row === 0) {
        // Attach GLB Factory lionfish emblem on boss row with animated head, tail, and fins.
        model('lionfish', { height: .92 }).then(fig => {
          if (disposed || token !== waveToken) return;
          fig.traverse(o => { o.userData.sharedAsset = true; });
          fig.position.set(0, .22, 0); mesh.add(fig);
          const a = new Animator(fig); a.play('Walk'); lionAnims.push(a);
        }).catch(() => {});
      }
      drones.push(drone);
    }
    Audio.sfx('levelup');
    ctx.hud({ score, hi: Save.hi(id), level: `STAGE ${level}${level % 4 === 0 ? ' · BONUS' : ''}`, lives: '♥'.repeat(lives), title: 'SWARM STRIKE' });
  }
  function fire() {
    if (fireCooldown > 0 || shots.length >= (twin ? 6 : 3)) return;
    fireCooldown = .18; shotsFired++; Audio.sfx('laser');
    for (const off of twin ? [-.22, .68] : [0]) {
      const mesh = new THREE.Mesh(boltGeo, boltMat);
      mesh.position.set(fighter.position.x + off, .45, fighter.position.z - .5);
      scene.add(mesh); shots.push({ mesh });
    }
  }
  function hurt() {
    if (invulnerable > 0) return;
    if (twin) { twin = false; wingman.visible = false; invulnerable = 1.6; fx.explosion(fighter.position, 0xffe23f, .6); Audio.sfx('hit'); return; }
    lives--; invulnerable = 2; fx.explosion(fighter.position, 0xff5a9f, .8); Audio.sfx('die');
    ctx.hud({ lives: '♥'.repeat(Math.max(lives, 0)) });
    if (lives <= 0) { state = 'over'; ctx.gameOver(score); }
  }
  function capture(drone) {
    if (captured || !drone?.alive || state !== 'playing') return false;
    if (lives <= 1) { hurt(); return false; }
    lives--; captured = true; twin = false; wingman.visible = false; invulnerable = 2;
    Audio.sfx('capture'); fx.ring(fighter.position, 0x62f7ff, 1.3);
    ctx.hud({ lives: '♥'.repeat(lives) }); ctx.achieve('swarm-strike:captured');
    const captive = new THREE.Group(); captive.position.set(0, .05, .62); drone.mesh.add(captive); drone.captive = captive;
    const token = waveToken;
    model('ship_b', { height: .36 }).then(fig => {
      if (disposed || token !== waveToken || !drone.alive || !captured) return;
      fig.traverse(o => { o.userData.sharedAsset = true; }); captive.add(fig);
    }).catch(() => {});
    return true;
  }
  function update(dt) {
    if (state !== 'playing') return;
    dt = Math.min(dt, .05); elapsed += dt; fireCooldown -= dt; enemyCooldown -= dt; invulnerable -= dt; diveTimer -= dt;
    for (const a of lionAnims) a.update(dt);
    // Scroll background stars.
    for (let i = 0; i < starCount; i++) {
      starPos[i * 3 + 2] += dt * 4.5;
      if (starPos[i * 3 + 2] > 11) starPos[i * 3 + 2] = -15;
    }
    starGeo.attributes.position.needsUpdate = true;

    const ax = Input.axis().x;
    fighter.position.x = clamp(fighter.position.x + ax * dt * 6.8, -6.3, twin ? 5.6 : 6.3);
    fighter.rotation.z = -ax * .28;
    wingman.visible = twin;
    fighterShield.visible = invulnerable > 0;
    fighter.visible = invulnerable <= 0 || Math.floor(elapsed * 12) % 2 === 0;
    if (Input.down('fire') || Input.pointer.clicked) fire();

    formationX = Math.sin(elapsed * 1.1) * 1.25;
    const alive = drones.filter(d => d.alive);
    const inFormation = alive.filter(d => d.entryT >= 1 && d.diving <= 0);
    if (diveTimer <= 0 && inFormation.length) {
      const diver = (!captured && inFormation.find(d => d.captor)) || inFormation[Math.floor(Math.random() * inFormation.length)];
      diver.diving = 3.2; diver.diveX = diver.mesh.position.x; diver.divePhase = 0;
      diveTimer = level % 4 === 0 ? .6 : Math.max(.85, 2.2 - level * .12);
      Audio.sfx('dive');
    }
    for (const d of alive) {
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
        d.diving -= dt; d.divePhase += dt * 2.5;
        const swoop = Math.sin(d.divePhase * 2.3) * 2.2;
        d.mesh.position.x = d.diveX + swoop + Math.sin(d.divePhase * .9) * (fighter.position.x - d.diveX) * .42;
        d.mesh.position.z = d.z + d.divePhase * 4.4;
        d.mesh.rotation.z = -Math.cos(d.divePhase * 2.3) * .45;
        if (d.mesh.position.z > 5.2) {
          if (Math.abs(d.mesh.position.x - fighter.position.x) < .68) {
            if (d.captor && !captured) capture(d); else hurt();
          }
          d.diving = 0; d.mesh.position.z = d.z; d.mesh.rotation.z = 0;
        }
      } else {
        d.mesh.position.x = d.x + formationX;
        d.mesh.position.z = d.z;
        d.mesh.rotation.z = 0;
      }
      if (d.beam) d.beam.visible = d.diving > 0 && d.mesh.position.z > 1.2 && !captured;
      d.mesh.position.y = .56 + Math.sin(elapsed * 4 + d.x) * .06;
      d.mesh.userData.wings?.forEach((w, wi) => { w.rotation.z = (wi ? 1 : -1) * Math.sin(elapsed * 14 + d.x) * .22; });
    }
    if (enemyCooldown <= 0 && alive.length && level % 4 !== 0) {
      const shooter = alive[Math.floor(Math.random() * alive.length)];
      if (shooter.entryT >= 1) {
        const mesh = new THREE.Mesh(boltGeo, enemyBoltMat); mesh.position.copy(shooter.mesh.position); scene.add(mesh);
        enemyShots.push({ mesh, vx: (fighter.position.x - shooter.mesh.position.x) * .12 }); Audio.sfx('pew', { vol: .35 });
      }
      enemyCooldown = Math.max(.35, 1.45 - level * .1);
    }
    for (let i = shots.length - 1; i >= 0; i--) {
      const shot = shots[i]; shot.mesh.position.z -= dt * 13.5;
      if (shot.mesh.position.z < -7.5) { scene.remove(shot.mesh); shots.splice(i, 1); continue; }
      const hit = alive.find(d => d.alive && shot.mesh.position.distanceTo(d.mesh.position) < .46);
      if (hit) {
        hit.hp--;
        if (hit.hp > 0) {
          hit.mesh.userData.bodyMat.color.setHex(0xff4a6a); hit.mesh.userData.bodyMat.emissive.setHex(0xff2040);
          fx.burst(hit.mesh.position, 0xff4a6a, 10, { speed: 2 }); Audio.sfx('hit');
        } else {
          hit.alive = false; hit.mesh.visible = false;
          score += (hit.diving > 0 ? 2 : 1) * (100 + (3 - hit.row) * 40);
          if (hit.captor) {
            if (captured) { captured = false; ctx.achieve('swarm-strike:rescue'); }
            twin = true; wingman.visible = true; ctx.achieve('swarm-strike:twin'); Audio.sfx('cheer');
          }
          fx.burst(hit.mesh.position, hit.mesh.userData.bodyMat.color, 18, { speed: 3 }); Audio.sfx('hit'); ctx.hud({ score });
          if (score >= 25000) ctx.achieve('swarm-strike:score');
        }
        scene.remove(shot.mesh); shots.splice(i, 1);
      }
    }
    for (let i = enemyShots.length - 1; i >= 0; i--) {
      const shot = enemyShots[i]; shot.mesh.position.z += dt * (4.4 + level * .4); shot.mesh.position.x += shot.vx * dt;
      if (shot.mesh.position.z > 7) { scene.remove(shot.mesh); enemyShots.splice(i, 1); continue; }
      if (shot.mesh.position.distanceTo(fighter.position) < .48) { hurt(); scene.remove(shot.mesh); enemyShots.splice(i, 1); }
    }
    if (drones.every(d => !d.alive)) { level++; newWave(); }
    fx.update(dt, camera);
  }
  return { id, title: 'SWARM STRIKE', scene, camera,
    start() { state = 'playing'; Save.countPlay(id); ctx.achieve(`${id}:play`); newWave(); },
    update, render() {}, pause() { state = 'paused'; }, resume() { if (state === 'paused') state = 'playing'; },
    restart() { score = 0; lives = 3; level = 1; shotsFired = 0; twin = false; captured = false; state = 'playing'; newWave(); },
    dispose() { disposed = true; waveToken++; fx.dispose(); disposeTree(scene); clearArray(drones); clearArray(shots); clearArray(enemyShots); boltGeo.dispose(); boltMat.dispose(); enemyBoltMat.dispose(); beamGeo.dispose(); beamMat.dispose(); },
    qaCapture() { return capture(drones.find(d => d.captor && d.alive)); },
    qa() { return { id, score, lives, level, state, enemies: drones.filter(d => d.alive).length, bullets: shots.length, enemyBullets: enemyShots.length, shotsFired, twin, captured, captiveVisible: drones.some(d => d.captive?.children.length > 0), diving: drones.filter(d => d.alive && d.diving > 0).length, leadModels: drones.filter(d => d.row === 0 && d.mesh.children.some(c => c.userData.sharedAsset)).length, player: fighter.position.toArray(), elapsed }; },
  };
}

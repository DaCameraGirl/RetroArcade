import * as THREE from 'three';
import { Input } from '../core/input.js';
import { Audio } from '../core/audio.js';
import { Save } from '../core/save.js';
import { Fx, glowSprite } from '../core/fx.js';
import { model, disposeTree, Animator, pbr } from '../core/assets.js';
import { attachArcadePlayerAvatar } from '../lobby/avatar.js';

const cubePos = (row, col) => new THREE.Vector3((col - row / 2) * 1.48, 2.8 - row * .72, -4.4 + row * 1.45);

export function createPyramidPogo(ctx) {
  const id = 'pyramid-pogo';
  const scene = new THREE.Scene(); scene.background = new THREE.Color('#0d1324'); scene.fog = new THREE.Fog('#0d1324', 20, 48);
  scene.add(new THREE.HemisphereLight(0xcbd5e1, 0x152a4e, 1.85));
  const sun = new THREE.DirectionalLight(0xfff0d4, 1.96); sun.position.set(-5, 10, 8); scene.add(sun);
  const camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, .1, 80);
  camera.position.set(0, 6.4, 11.4);
  const playerAv = attachArcadePlayerAvatar(scene, Save.settings.avatar, { name: 'Pyramid Pogo player', position: [-5.8, -0.5, 5.4], rotationY: Math.PI - 0.55, scale: 1.35, grip: 'relaxed' }); camera.lookAt(0, .5, .2);

  // Floating starfield & clouds under the pyramid.
  const stars = new Float32Array(900);
  for (let i = 0; i < stars.length; i += 3) { stars[i] = Math.random() * 34 - 17; stars[i + 1] = Math.random() * 14 - 4; stars[i + 2] = Math.random() * 30 - 18; }
  const starGeo = new THREE.BufferGeometry(); starGeo.setAttribute('position', new THREE.BufferAttribute(stars, 3));
  scene.add(new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xcbd5e1, size: .06 })));
  for (const [cx, cy, cz] of [[-6, -2.5, -5], [6.5, -2.2, -3], [-5.5, -2.8, 3], [6, -2.6, 4]]) {
    const cloud = glowSprite('#4a78c2', 5.2, .16); cloud.position.set(cx, cy, cz); scene.add(cloud);
  }

  const fx = new Fx(scene, ctx.renderer.preset.particles, 550);
  const player = new THREE.Group(); scene.add(player);
  const fallback = new THREE.Mesh(new THREE.SphereGeometry(.3, 12, 10), new THREE.MeshStandardMaterial({ color: 0xffe23f })); fallback.position.y = .3; player.add(fallback);
  let pAnim = null, disposed = false;
  model('rabbit', { height: 1.15 }).then(fig => {
    if (disposed) return; fig.traverse(o => { o.userData.sharedAsset = true; });
    player.add(fig); fallback.visible = false; pAnim = new Animator(fig); pAnim.play('Idle');
  }).catch(() => {
    model('rabbit_static', { height: 1.15 }).then(fig => { if (disposed) return; fig.traverse(o => { o.userData.sharedAsset = true; }); player.add(fig); fallback.visible = false; }).catch(() => {});
  });

  const cubeGeo = new THREE.BoxGeometry(1.22, .68, 1.22);
  const padGeo = new THREE.BoxGeometry(1.06, .08, 1.06);
  const baseMat = pbr('rock', { color: 0x1b2c4e, repeat: 1, roughness: .75 });
  const orbGeo = new THREE.SphereGeometry(.28, 14, 10);
  const coilyMat = new THREE.MeshPhysicalMaterial({ color: 0x4a78c2, emissive: 0x183466, emissiveIntensity: .55, roughness: .22, clearcoat: .9 });
  const redOrbMat = new THREE.MeshPhysicalMaterial({ color: 0x9f2b48, emissive: 0x4a0d1d, emissiveIntensity: .55, roughness: .22, clearcoat: .9 });

  let cubes = [], enemies = [], discs = [];
  let score = 0, lives = 3, level = 1, state = 'ready', elapsed = 0, hopTimer = 0, spawnTimer = 1.6, invuln = 0, shotsFired = 0, escapeUses = 0, pogoRow = 0, pogoCol = 0, pogoHops = 0;
  let hopFrom = new THREE.Vector3(), hopTo = new THREE.Vector3(), hopT = 1;

  function placePogo(r, c, animate = true) {
    pogoRow = r; pogoCol = c;
    const target = cubePos(r, c).add(new THREE.Vector3(0, .38, 0));
    if (animate) {
      hopFrom.copy(player.position); hopTo.copy(target); hopT = 0;
      pAnim?.play('Jump', { once: true, fade: .08 });
    } else {
      player.position.copy(target); hopT = 1;
    }
    const cube = cubes.find(x => x.row === r && x.col === c);
    if (cube && cube.hits < cube.targetHits) {
      cube.hits++;
      cube.pad.material.color.set(cube.hits >= cube.targetHits ? '#d7b77a' : '#4a78c2');
      cube.pad.material.emissive.set(cube.hits >= cube.targetHits ? '#6e5624' : '#1c3b6e');
      score += 50; fx.burst(target, 0xd7b77a, 10); fx.ring(target, 0xd7b77a, .9); ctx.hud({ score });
      if (score >= 10000) ctx.achieve(`${id}:score`);
    }
  }
  function build() {
    for (const c of cubes) scene.remove(c.mesh); cubes = [];
    for (const e of enemies) scene.remove(e.mesh); enemies = [];
    for (const d of discs) scene.remove(d.mesh); discs = [];
    const targetHits = level > 2 ? 2 : 1;
    for (let row = 0; row < 7; row++) for (let col = 0; col <= row; col++) {
      const grp = new THREE.Group(); grp.position.copy(cubePos(row, col));
      grp.add(new THREE.Mesh(cubeGeo, baseMat));
      const pad = new THREE.Mesh(padGeo, new THREE.MeshStandardMaterial({ color: 0x94a3b8, emissive: 0x22365c, emissiveIntensity: .22, roughness: .48, metalness: .35 }));
      pad.position.y = .35; grp.add(pad);
      scene.add(grp);
      cubes.push({ mesh: grp, pad, row, col, hits: 0, targetHits });
    }
    for (const [side, r, c] of [[-1, 5, -1], [1, 5, 6]]) {
      const p = cubePos(r, c).add(new THREE.Vector3(0, .2, 0));
      const disc = new THREE.Mesh(new THREE.TorusGeometry(.44, .11, 10, 24), new THREE.MeshStandardMaterial({ color: 0xd7b77a, emissive: 0x4a78c2, emissiveIntensity: .6, metalness: .72, roughness: .22 }));
      disc.rotation.x = Math.PI / 2; disc.position.copy(p); scene.add(disc);
      discs.push({ mesh: disc, side, row: r, visible: true });
    }
    placePogo(0, 0, false); spawnTimer = 2.4;
    ctx.hud({ score, hi: Save.hi(id), level: `PYRAMID ${level}`, lives: '♥'.repeat(lives), title: 'PYRAMID POGO' });
  }
  function spawnEnemy() {
    const coily = !enemies.some(e => e.coily);
    const col = Math.random() < .5 ? 0 : 1;
    const mesh = new THREE.Group(); mesh.position.copy(cubePos(1, col)).add(new THREE.Vector3(0, .6, 0));
    if (coily) {
      for (let k = 0; k < 4; k++) {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(.22 - k * .025, .07, 8, 14), coilyMat);
        ring.rotation.x = Math.PI / 2; ring.position.y = k * .11 - .12; mesh.add(ring);
      }
      const head = new THREE.Mesh(new THREE.SphereGeometry(.2, 12, 10), coilyMat);
      head.position.y = .32; mesh.add(head);
      for (const sx of [-1, 1]) {
        const eye = new THREE.Mesh(new THREE.SphereGeometry(.05, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffffff }));
        eye.position.set(sx * .09, .38, .15); mesh.add(eye);
      }
    } else {
      const ball = new THREE.Mesh(orbGeo, redOrbMat); mesh.add(ball);
      for (const sx of [-1, 1]) {
        const spike = new THREE.Mesh(new THREE.ConeGeometry(.07, .18, 6), redOrbMat);
        spike.position.set(sx * .22, .16, 0); spike.rotation.z = sx * -.6; mesh.add(spike);
      }
    }
    scene.add(mesh);
    enemies.push({ mesh, row: 1, col, coily, hatched: false, hopClock: .65, from: mesh.position.clone(), to: mesh.position.clone(), t: 1 });
  }
  function hurt() {
    if (invuln > 0) return;
    lives--; invuln = 1.5; Audio.sfx('die'); fx.explosion(player.position, 0x8fb3d9, .65);
    placePogo(0, 0, false);
    ctx.hud({ lives: '♥'.repeat(Math.max(0, lives)) });
    if (lives <= 0) { state = 'over'; ctx.gameOver(score); }
  }
  function rideDisc(d) {
    d.visible = false; d.mesh.visible = false; escapeUses++;
    Audio.sfx('power'); fx.ring(player.position, 0xd7b77a, 1.5);
    placePogo(0, 0, true);
    // Lure Coily off the edge if Coily is nearby.
    for (let i = enemies.length - 1; i >= 0; i--) {
      if (enemies[i].coily && enemies[i].hatched) {
        score += 500; ctx.achieve(`${id}:disc`); fx.explosion(enemies[i].mesh.position, 0x4a78c2, .6);
        scene.remove(enemies[i].mesh); enemies.splice(i, 1);
      }
    }
  }
  function update(dt) {
    if (state !== 'playing') return;
    dt = Math.min(dt, .05); elapsed += dt; hopTimer -= dt; spawnTimer -= dt; invuln -= dt;
    pAnim?.update(dt);
    if (hopT < 1) {
      hopT = Math.min(1, hopT + dt * 5.8);
      player.position.lerpVectors(hopFrom, hopTo, hopT);
      player.position.y += Math.sin(hopT * Math.PI) * .55;
    }
    if (hopTimer <= 0 && Input.dir4()) {
      const d = Input.dir4();
      const nr = pogoRow + (d === 'left' || d === 'right' ? 1 : -1);
      const nc = pogoCol + (d === 'right' ? 1 : d === 'down' ? -1 : 0);
      const disc = discs.find(x => x.visible && pogoRow === x.row && ((d === 'up' && x.side === -1 && pogoCol === 0) || (d === 'right' && x.side === 1 && pogoCol === pogoRow)));
      if (disc) { rideDisc(disc); pogoHops++; }
      else if (nr < 0 || nr > 6 || nc < 0 || nc > nr) hurt();
      else {
        player.rotation.y = d === 'left' ? -Math.PI * .25 : d === 'right' ? Math.PI * .25 : d === 'up' ? Math.PI * .75 : -Math.PI * .75;
        placePogo(nr, nc, true); pogoHops++; Audio.sfx('hop');
      }
      hopTimer = .2;
    }
    if (Input.pressed('alt')) {
      const disc = discs.find(d => d.visible && d.mesh.position.distanceTo(player.position) < 2.2);
      if (disc) rideDisc(disc);
    }
    player.visible = invuln <= 0 || Math.floor(elapsed * 14) % 2 === 0;
    for (const d of discs) if (d.visible) d.mesh.rotation.z += dt * 3;
    if (spawnTimer <= 0 && enemies.length < 3 + level) { spawnEnemy(); spawnTimer = Math.max(1.8, 3.6 - level * .25); }

    for (let i = enemies.length - 1; i >= 0; i--) {
      const e = enemies[i]; e.hopClock -= dt;
      if (e.t < 1) {
        e.t = Math.min(1, e.t + dt * 4.2);
        e.mesh.position.lerpVectors(e.from, e.to, e.t);
        e.mesh.position.y += Math.sin(e.t * Math.PI) * .45;
      }
      if (e.hopClock <= 0) {
        e.hopClock = Math.max(.42, .85 - level * .05);
        if (!e.hatched) {
          if (e.row >= 6) {
            if (e.coily) { e.hatched = true; e.mesh.scale.set(1.15, 1.35, 1.15); }
            else { scene.remove(e.mesh); enemies.splice(i, 1); continue; }
          } else {
            e.row++; e.col += Math.random() < .5 ? 0 : 1;
          }
        } else {
          // Coily chases player along pyramid cubes.
          const dr = pogoRow > e.row ? 1 : -1;
          const dc = dr > 0 ? (pogoCol > e.col ? 1 : 0) : (pogoCol < e.col ? -1 : 0);
          e.row = THREE.MathUtils.clamp(e.row + dr, 0, 6);
          e.col = THREE.MathUtils.clamp(e.col + dc, 0, e.row);
        }
        e.from.copy(e.mesh.position);
        e.to.copy(cubePos(e.row, e.col)).add(new THREE.Vector3(0, .55, 0));
        e.t = 0;
      }
      if (e.mesh.position.distanceTo(player.position) < .55) hurt();
    }
    if (cubes.every(c => c.hits >= c.targetHits)) { level++; Audio.sfx('levelup'); build(); }
    playerAv.update(dt, Input.axis(), Input.down('fire'), Input.down('alt'));
    fx.update(dt, camera);
  }
  return { id, title: 'PYRAMID POGO', scene, camera,
    start() { state = 'playing'; Save.countPlay(id); ctx.achieve(`${id}:play`); build(); },
    update, render() {}, pause() { state = 'paused'; }, resume() { if (state === 'paused') state = 'playing'; },
    restart() { score = 0; lives = 3; level = 1; elapsed = 0; pogoHops = escapeUses = 0; state = 'playing'; build(); },
    dispose() { disposed = true; playerAv.dispose(); fx.dispose(); disposeTree(scene); cubeGeo.dispose(); padGeo.dispose(); baseMat.dispose(); orbGeo.dispose(); coilyMat.dispose(); redOrbMat.dispose(); },
    qa() { return { id, score, lives, level, state, enemies: enemies.length, shotsFired, availableDiscs: discs.filter(d => d.visible).length, escapeUses, pogoRow, pogoCol, pogoHops, player: player.position.toArray(), elapsed }; },
  };
}

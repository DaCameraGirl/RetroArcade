import * as THREE from 'three';
import { Input } from '../core/input.js';
import { Audio } from '../core/audio.js';
import { Save } from '../core/save.js';
import { Fx } from '../core/fx.js';
import { pbr, disposeTree } from '../core/assets.js';

const clamp = THREE.MathUtils.clamp;

export function createCosmicPinball(ctx) {
  const id = 'cosmic-pinball';
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#080316');
  scene.add(new THREE.HemisphereLight(0xd8e8ff, 0x220838, 2.2));
  const key = new THREE.DirectionalLight(0xffffff, 1.8); key.position.set(2, 10, 5); scene.add(key);

  const camera = new THREE.PerspectiveCamera(46, innerWidth / innerHeight, .1, 60);
  camera.position.set(0, 8.2, 6.2);
  camera.lookAt(0, 0, .4);

  const W = 4.4, D = 7.6, BR = .16;
  const board = new THREE.Mesh(new THREE.BoxGeometry(W, .2, D), pbr('laminate', { color: 0x180b36, roughness: .3 }));
  board.position.y = -.1; scene.add(board);

  const railMat = new THREE.MeshStandardMaterial({ color: 0xff4fd8, emissive: 0x401038, roughness: .3 });
  for (const [x, z, rw, rd] of [[-W / 2 - .12, 0, .24, D + .4], [W / 2 + .12, 0, .24, D + .4], [0, -D / 2 - .12, W + .48, .24]]) {
    const r = new THREE.Mesh(new THREE.BoxGeometry(rw, .34, rd), railMat);
    r.position.set(x, .08, z); scene.add(r);
  }

  const bumpers = [
    { x: 0, z: -1.8, r: .38, pts: 250, col: 0x3ff6ff },
    { x: -1.05, z: -1.1, r: .34, pts: 200, col: 0xff4fd8 },
    { x: 1.05, z: -1.1, r: .34, pts: 200, col: 0xffe448 },
    { x: 0, z: -.2, r: .3, pts: 300, col: 0x39ff9a },
  ].map(b => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(b.r, b.r * 1.1, .28, 16), new THREE.MeshStandardMaterial({ color: b.col, emissive: b.col, emissiveIntensity: .5, roughness: .2 }));
    m.position.set(b.x, .14, b.z); scene.add(m);
    return { ...b, mesh: m, flash: 0 };
  });

  const flipGeo = new THREE.BoxGeometry(1.15, .22, .22);
  const flipMat = new THREE.MeshStandardMaterial({ color: 0xffe448, emissive: 0x604000, roughness: .25 });
  const flipL = new THREE.Group(); flipL.position.set(-1.15, .12, 2.75);
  const flipLM = new THREE.Mesh(flipGeo, flipMat); flipLM.position.x = .55; flipL.add(flipLM); scene.add(flipL);
  const flipR = new THREE.Group(); flipR.position.set(1.15, .12, 2.75);
  const flipRM = new THREE.Mesh(flipGeo, flipMat); flipRM.position.x = -.55; flipR.add(flipRM); scene.add(flipR);

  const ballMesh = new THREE.Mesh(new THREE.SphereGeometry(BR, 16, 12), new THREE.MeshPhysicalMaterial({ color: 0xe2e8f0, metalness: .95, roughness: .08, clearcoat: 1 }));
  scene.add(ballMesh);

  const fx = new Fx(scene, ctx.renderer.preset.particles, 260);
  let bx = 0, bz = 1.6, vx = 0, vz = 0, score = 0, lives = 3, shotsFired = 0, bumperHits = 0, paused = false, over = false, elapsed = 0;

  function launchBall() {
    bx = 1.55; bz = 2.0;
    vx = -1.8 - Math.random() * 1.4;
    vz = -9.5 - Math.random() * 1.5;
    shotsFired++;
    Audio.sfx('jump');
  }

  function reset() {
    score = 0; lives = 3; shotsFired = 0; bumperHits = 0; over = false; paused = false; elapsed = 0;
    launchBall();
    ctx.hud({ score, lives, level: 'COSMIC TABLE' });
  }

  function update(dt) {
    if (paused || over) return;
    dt = Math.min(dt, .035); elapsed += dt;
    const a = Input.axis();
    const leftUp = a.x < -.2 || Input.down('fire');
    const rightUp = a.x > .2 || Input.down('fire');
    flipL.rotation.y = THREE.MathUtils.lerp(flipL.rotation.y, leftUp ? .52 : -.35, dt * 18);
    flipR.rotation.y = THREE.MathUtils.lerp(flipR.rotation.y, rightUp ? -.52 : .35, dt * 18);
    if (Input.pressed('fire')) shotsFired++;

    vz += 6.4 * dt; // table slope gravity
    bx += vx * dt; bz += vz * dt;

    if (bx < -W / 2 + BR) { bx = -W / 2 + BR; vx = Math.abs(vx) * .88; }
    if (bx > W / 2 - BR) { bx = W / 2 - BR; vx = -Math.abs(vx) * .88; }
    if (bz < -D / 2 + BR) { bz = -D / 2 + BR; vz = Math.abs(vz) * .88; }

    for (const bmp of bumpers) {
      const dx = bx - bmp.x, dz = bz - bmp.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 0 && dist < BR + bmp.r) {
        const nx = dx / dist, nz = dz / dist;
        bx = bmp.x + nx * (BR + bmp.r + .02);
        bz = bmp.z + nz * (BR + bmp.r + .02);
        vx = nx * 7.8; vz = nz * 7.8;
        score += bmp.pts; bumperHits++;
        if (bumperHits >= 10) ctx.achieve(`${id}:multiball`);
        bmp.flash = .18;
        fx.burst(ballMesh.position, bmp.col, 10);
        Audio.sfx('coin');
      }
      if (bmp.flash > 0) { bmp.flash -= dt; bmp.mesh.scale.setScalar(1 + bmp.flash * 1.4); }
      else bmp.mesh.scale.setScalar(1);
    }

    // Flipper bounce zone
    if (bz > 2.35 && bz < 3.05 && Math.abs(bx) < 1.35 && vz > 0) {
      const active = (bx < 0 && leftUp) || (bx >= 0 && rightUp);
      vz = -(active ? 10.2 : 5.6);
      vx += (bx < 0 ? .8 : -.8) + (Math.random() - .5) * 2.2;
      score += 50;
      Audio.sfx('hit');
    }

    if (bz > D / 2 + .4) {
      lives--;
      Audio.sfx('die');
      if (lives <= 0) { over = true; ctx.gameOver(score); return; }
      launchBall();
    }

    ballMesh.position.set(bx, BR, bz);
    fx.update(dt, camera);
    ctx.hud({ score, lives, level: `BUMPERS ${bumperHits}` });
  }

  return {
    id, title: 'COSMIC PINBALL', scene, camera,
    start() { Save.countPlay(id); ctx.achieve(`${id}:play`); reset(); },
    update, render() {},
    pause() { paused = true; }, resume() { paused = false; }, restart() { reset(); },
    dispose() { fx.dispose(); disposeTree(scene); },
    qa() { return { id, score, lives, level: 1, shotsFired, bullets: 0, player: [bx, BR, bz], elapsed }; },
  };
}

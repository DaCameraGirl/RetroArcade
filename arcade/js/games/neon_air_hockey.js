import * as THREE from 'three';
import { Input } from '../core/input.js';
import { Audio } from '../core/audio.js';
import { Save } from '../core/save.js';
import { Fx } from '../core/fx.js';
import { pbr, disposeTree } from '../core/assets.js';

const clamp = THREE.MathUtils.clamp;

export function createNeonAirHockey(ctx) {
  const id = 'neon-air-hockey';
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#070414');
  scene.fog = new THREE.Fog('#070414', 14, 34);
  scene.add(new THREE.HemisphereLight(0xc8f0ff, 0x1a0830, 2.2));
  const key = new THREE.DirectionalLight(0xffffff, 1.8); key.position.set(2, 10, 4); scene.add(key);

  const camera = new THREE.PerspectiveCamera(46, innerWidth / innerHeight, .1, 60);
  camera.position.set(0, 7.2, 5.2);
  camera.lookAt(0, 0, .2);

  const W = 4.2, D = 7.4, GOAL_W = 1.45, PR = .19, MR = .29;
  const deck = new THREE.Mesh(new THREE.BoxGeometry(W, .2, D), pbr('laminate', { color: 0x102848, roughness: .22 }));
  deck.position.y = -.1; scene.add(deck);
  const midLine = new THREE.Mesh(new THREE.BoxGeometry(W, .01, .06), new THREE.MeshBasicMaterial({ color: 0x3ff6ff }));
  midLine.position.y = .008; scene.add(midLine);
  const centerRing = new THREE.Mesh(new THREE.RingGeometry(.62, .68, 28), new THREE.MeshBasicMaterial({ color: 0xff4fd8, side: THREE.DoubleSide }));
  centerRing.rotation.x = -Math.PI / 2; centerRing.position.y = .009; scene.add(centerRing);

  const railMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: .7, roughness: .25 });
  for (const [x, z, rw, rd] of [[-W / 2 - .12, 0, .24, D + .48], [W / 2 + .12, 0, .24, D + .48]]) {
    const r = new THREE.Mesh(new THREE.BoxGeometry(rw, .32, rd), railMat);
    r.position.set(x, .08, z); scene.add(r);
  }
  const endSeg = (W - GOAL_W) / 2;
  for (const sz of [-1, 1]) for (const sx of [-1, 1]) {
    const r = new THREE.Mesh(new THREE.BoxGeometry(endSeg, .32, .24), railMat);
    r.position.set(sx * (GOAL_W / 2 + endSeg / 2), .08, sz * (D / 2 + .12)); scene.add(r);
  }

  const puck = new THREE.Mesh(new THREE.CylinderGeometry(PR, PR, .1, 20), new THREE.MeshBasicMaterial({ color: 0xffe448, toneMapped: false }));
  puck.position.set(0, .06, 0); scene.add(puck);

  const makeMallet = col => {
    const g = new THREE.Group();
    const base = new THREE.Mesh(new THREE.CylinderGeometry(MR, MR * 1.05, .14, 20), new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: .35, roughness: .25 }));
    base.position.y = .07; g.add(base);
    const knob = new THREE.Mesh(new THREE.CylinderGeometry(.1, .12, .18, 14), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .2 }));
    knob.position.y = .2; g.add(knob);
    scene.add(g);
    return g;
  };
  const p1Mesh = makeMallet(0x3ff6ff);
  const p2Mesh = makeMallet(0xff4fd8);

  const fx = new Fx(scene, ctx.renderer.preset.particles, 240);
  let p1 = { x: 0, z: 2.5, vx: 0, vz: 0 }, p2 = { x: 0, z: -2.5, vx: 0, vz: 0 };
  let pk = { x: 0, z: 0, vx: 0, vz: 0 };
  let p1Goals = 0, p2Goals = 0, score = 0, lives = 3, shotsFired = 0, paused = false, over = false, elapsed = 0;

  function resetPuck(dir = 1) {
    pk.x = 0; pk.z = 0;
    pk.vx = (Math.random() - .5) * 2.2;
    pk.vz = dir * 3.6;
  }

  function reset() {
    p1 = { x: 0, z: 2.5, vx: 0, vz: 0 }; p2 = { x: 0, z: -2.5, vx: 0, vz: 0 };
    p1Goals = 0; p2Goals = 0; score = 0; lives = 3; shotsFired = 0; over = false; paused = false; elapsed = 0;
    resetPuck(1);
    ctx.hud({ score, lives, level: 'VS BOT · 0-0' });
  }

  function hitMallet(m, r) {
    const dx = pk.x - m.x, dz = pk.z - m.z;
    const dist = Math.hypot(dx, dz);
    if (dist > 0 && dist < PR + r) {
      const nx = dx / dist, nz = dz / dist;
      pk.x = m.x + nx * (PR + r + .01);
      pk.z = m.z + nz * (PR + r + .01);
      const speed = Math.max(5.8, Math.min(14.5, Math.hypot(pk.vx - m.vx, pk.vz - m.vz) * 1.08 + 2.4));
      pk.vx = nx * speed + m.vx * .35;
      pk.vz = nz * speed + m.vz * .35;
      shotsFired++;
      fx.burst(puck.position, 0x3ff6ff, 8);
      Audio.sfx('hit', { vol: .4 });
    }
  }

  function update(dt) {
    if (paused || over) return;
    dt = Math.min(dt, .04); elapsed += dt;

    const a = Input.axis();
    const ox = p1.x, oz = p1.z;
    if (Input.pointer.moved) {
      p1.x = clamp(Input.pointer.ndcX * (W / 2 - MR), -W / 2 + MR, W / 2 - MR);
      p1.z = clamp(-Input.pointer.ndcY * (D / 2 - MR), .35, D / 2 - MR);
    } else {
      p1.x = clamp(p1.x + a.x * dt * 6.8, -W / 2 + MR, W / 2 - MR);
      p1.z = clamp(p1.z - a.y * dt * 6.8, .35, D / 2 - MR);
    }
    if (Input.pressed('fire')) {
      p1.z = clamp(p1.z - .45, .35, D / 2 - MR);
      shotsFired++;
    }
    p1.vx = (p1.x - ox) / Math.max(.008, dt);
    p1.vz = (p1.z - oz) / Math.max(.008, dt);

    // Bot AI
    const bx0 = p2.x, bz0 = p2.z;
    const targetX = pk.z < 0 ? clamp(pk.x, -W / 2 + MR, W / 2 - MR) : clamp(pk.x * .4, -1.2, 1.2);
    const targetZ = pk.z < -.3 ? clamp(pk.z - .2, -D / 2 + MR, -.45) : -2.6;
    p2.x += clamp(targetX - p2.x, -5.2 * dt, 5.2 * dt);
    p2.z += clamp(targetZ - p2.z, -4.4 * dt, 4.4 * dt);
    p2.vx = (p2.x - bx0) / Math.max(.008, dt);
    p2.vz = (p2.z - bz0) / Math.max(.008, dt);

    pk.x += pk.vx * dt; pk.z += pk.vz * dt;
    pk.vx *= Math.pow(.82, dt); pk.vz *= Math.pow(.82, dt);

    if (pk.x < -W / 2 + PR) { pk.x = -W / 2 + PR; pk.vx = Math.abs(pk.vx) * .92; Audio.sfx('blip'); }
    if (pk.x > W / 2 - PR) { pk.x = W / 2 - PR; pk.vx = -Math.abs(pk.vx) * .92; Audio.sfx('blip'); }

    if (pk.z < -D / 2 + PR) {
      if (Math.abs(pk.x) < GOAL_W / 2) {
        p1Goals++; score += 300;
        fx.burst(puck.position, 0xffe448, 22); Audio.sfx('cheer');
        if (p1Goals >= 7) { over = true; ctx.achieve(`${id}:win`); ctx.gameOver(score + 500); return; }
        resetPuck(1);
      } else { pk.z = -D / 2 + PR; pk.vz = Math.abs(pk.vz) * .92; }
    } else if (pk.z > D / 2 - PR) {
      if (Math.abs(pk.x) < GOAL_W / 2) {
        p2Goals++; lives = Math.max(0, 7 - p2Goals);
        fx.burst(puck.position, 0xff4fd8, 18); Audio.sfx('die');
        if (p2Goals >= 7) { over = true; ctx.gameOver(score); return; }
        resetPuck(-1);
      } else { pk.z = D / 2 - PR; pk.vz = -Math.abs(pk.vz) * .92; }
    }

    hitMallet(p1, MR); hitMallet(p2, MR);
    p1Mesh.position.set(p1.x, 0, p1.z);
    p2Mesh.position.set(p2.x, 0, p2.z);
    puck.position.set(pk.x, .06, pk.z);
    fx.update(dt, camera);
    ctx.hud({ score, lives: Math.min(5, Math.max(1, 7 - p2Goals)), level: `YOU ${p1Goals} - ${p2Goals} BOT` });
  }

  return {
    id, title: 'NEON AIR HOCKEY', scene, camera,
    start() { Save.countPlay(id); ctx.achieve(`${id}:play`); reset(); },
    update, render() {},
    pause() { paused = true; }, resume() { paused = false; }, restart() { reset(); },
    dispose() { fx.dispose(); disposeTree(scene); },
    qa() { return { id, score, lives, level: p1Goals + 1, shotsFired, bullets: 0, player: [p1.x, 0, p1.z], elapsed }; },
  };
}

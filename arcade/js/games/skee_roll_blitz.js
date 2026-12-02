import * as THREE from 'three';
import { Input } from '../core/input.js';
import { Audio } from '../core/audio.js';
import { Save } from '../core/save.js';
import { Fx } from '../core/fx.js';
import { pbr, disposeTree } from '../core/assets.js';

const clamp = THREE.MathUtils.clamp;

export function createSkeeRollBlitz(ctx) {
  const id = 'skee-roll-blitz';
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#090418');
  scene.add(new THREE.HemisphereLight(0xd8e8ff, 0x201038, 2.2));
  const key = new THREE.DirectionalLight(0xffffff, 1.8); key.position.set(2, 9, 5); scene.add(key);

  const camera = new THREE.PerspectiveCamera(45, innerWidth / innerHeight, .1, 60);
  camera.position.set(0, 4.2, 6.2);
  camera.lookAt(0, .8, -2.5);

  const lane = new THREE.Mesh(new THREE.BoxGeometry(2.6, .18, 9.5), pbr('wood', { color: 0x4b2e1e, repeat: 4 }));
  lane.position.set(0, -.09, 0); scene.add(lane);
  for (const sx of [-1.4, 1.4]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(.18, .3, 9.5), new THREE.MeshStandardMaterial({ color: 0x3ff6ff, emissive: 0x104060 }));
    rail.position.set(sx, .12, 0); scene.add(rail);
  }
  const deck = new THREE.Mesh(new THREE.BoxGeometry(2.8, 2.2, 2.4), pbr('laminate', { color: 0x1e1b4b }));
  deck.position.set(0, .9, -4.4); deck.rotation.x = .35; scene.add(deck);

  const rings = [
    { x: 0, y: 1.85, z: -4.1, r: .26, pts: 1000, col: 0xffe448 },
    { x: 0, y: 1.25, z: -3.7, r: .36, pts: 500, col: 0xff4fd8 },
    { x: -.65, y: 1.45, z: -3.85, r: .3, pts: 400, col: 0x3ff6ff },
    { x: .65, y: 1.45, z: -3.85, r: .3, pts: 400, col: 0x3ff6ff },
    { x: 0, y: .72, z: -3.35, r: .46, pts: 200, col: 0x39ff9a },
  ].map(rg => {
    const t = new THREE.Mesh(new THREE.TorusGeometry(rg.r, .05, 8, 20), new THREE.MeshBasicMaterial({ color: rg.col, toneMapped: false }));
    t.position.set(rg.x, rg.y, rg.z); t.rotation.x = -.9; scene.add(t);
    return rg;
  });

  const ball = new THREE.Mesh(new THREE.SphereGeometry(.18, 14, 10), new THREE.MeshStandardMaterial({ color: 0xffe448, roughness: .25 }));
  scene.add(ball);
  const aimArrow = new THREE.Mesh(new THREE.ConeGeometry(.12, .45, 8), new THREE.MeshBasicMaterial({ color: 0x3ff6ff }));
  aimArrow.rotation.x = -Math.PI / 2; scene.add(aimArrow);

  const fx = new Fx(scene, ctx.renderer.preset.particles, 220);
  let aimX = 0, pwr = .75, rolling = false, bx = 0, by = .18, bz = 3.8, vx = 0, vy = 0, vz = 0;
  let score = 0, ballsLeft = 9, shotsFired = 0, paused = false, over = false, elapsed = 0;

  function resetBall() {
    rolling = false; bx = aimX; by = .18; bz = 3.8; vx = vy = vz = 0;
  }

  function reset() {
    score = 0; ballsLeft = 9; shotsFired = 0; aimX = 0; pwr = .75; over = false; paused = false; elapsed = 0;
    resetBall();
    ctx.hud({ score, lives: ballsLeft, level: '9 BALLS' });
  }

  function roll() {
    if (rolling || over) return;
    rolling = true;
    shotsFired++;
    vx = aimX * .7;
    vz = -(8.2 + pwr * 5.2);
    vy = 0;
    Audio.sfx('jump');
  }

  function update(dt) {
    if (paused || over) return;
    dt = Math.min(dt, .04); elapsed += dt;

    if (!rolling) {
      const a = Input.axis();
      aimX = clamp(aimX + a.x * dt * 2.2, -1.0, 1.0);
      pwr = clamp(pwr + a.y * dt * .6, .4, 1.0);
      if (Input.pointer.moved) aimX = clamp(Input.pointer.ndcX * 1.1, -1.0, 1.0);
      bx = aimX;
      aimArrow.visible = true;
      aimArrow.position.set(bx, .22, 3.2);
      aimArrow.rotation.z = -aimX * .35;
      if (Input.pressed('fire') || Input.pointer.clicked) roll();
    } else {
      aimArrow.visible = false;
      bx += vx * dt; bz += vz * dt;
      if (bz < -2.6) vy += (3.8 - vy) * dt * 6;
      by += vy * dt;
      if (bx < -1.15) { bx = -1.15; vx = Math.abs(vx) * .8; }
      if (bx > 1.15) { bx = 1.15; vx = -Math.abs(vx) * .8; }

      for (const rg of rings) {
        if (Math.hypot(bx - rg.x, bz - rg.z) < rg.r + .15 && Math.abs(by - rg.y) < .65) {
          score += rg.pts;
          if (rg.pts >= 1000) ctx.achieve(`${id}:bullseye`);
          fx.burst(ball.position, rg.col, 16);
          Audio.sfx('cheer');
          ballsLeft--;
          if (ballsLeft <= 0) { over = true; ctx.gameOver(score); return; }
          resetBall();
          break;
        }
      }
      if (rolling && bz < -5.2) {
        score += 100;
        Audio.sfx('hit');
        ballsLeft--;
        if (ballsLeft <= 0) { over = true; ctx.gameOver(score); return; }
        resetBall();
      }
    }

    ball.position.set(bx, by, bz);
    fx.update(dt, camera);
    ctx.hud({ score, lives: ballsLeft, level: `BALLS LEFT: ${ballsLeft}` });
  }

  return {
    id, title: 'SKEE-ROLL BLITZ', scene, camera,
    start() { Save.countPlay(id); ctx.achieve(`${id}:play`); reset(); },
    update, render() {},
    pause() { paused = true; }, resume() { paused = false; }, restart() { reset(); },
    dispose() { fx.dispose(); disposeTree(scene); },
    qa() { return { id, score, lives: ballsLeft, level: 1, shotsFired, bullets: 0, player: [bx, by, bz], elapsed }; },
  };
}

import * as THREE from 'three';
import { Input } from '../core/input.js';
import { Audio } from '../core/audio.js';
import { Save } from '../core/save.js';
import { Fx } from '../core/fx.js';
import { pbr, disposeTree } from '../core/assets.js';

const clamp = THREE.MathUtils.clamp;

export function createNeonBowling(ctx) {
  const id = 'neon-bowling';
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#090316');
  scene.add(new THREE.HemisphereLight(0xd8e8ff, 0x201038, 2.2));
  const key = new THREE.DirectionalLight(0xffffff, 1.8); key.position.set(2, 9, 5); scene.add(key);

  const camera = new THREE.PerspectiveCamera(45, innerWidth / innerHeight, .1, 60);
  camera.position.set(0, 2.8, 7.2);
  camera.lookAt(0, .3, -3.0);

  const lane = new THREE.Mesh(new THREE.BoxGeometry(2.6, .18, 13.5), pbr('wood', { color: 0x6b442a, repeat: 5 }));
  lane.position.set(0, -.09, -.5); scene.add(lane);
  for (const sx of [-1.45, 1.45]) {
    const gutter = new THREE.Mesh(new THREE.BoxGeometry(.3, .1, 13.5), new THREE.MeshBasicMaterial({ color: sx < 0 ? 0x3ff6ff : 0xff4fd8 }));
    gutter.position.set(sx, -.08, -.5); scene.add(gutter);
  }

  const ball = new THREE.Mesh(new THREE.SphereGeometry(.22, 16, 12), new THREE.MeshPhysicalMaterial({ color: 0xff4fd8, metalness: .35, roughness: .18, clearcoat: 1 }));
  scene.add(ball);
  const aimArrow = new THREE.Mesh(new THREE.ConeGeometry(.12, .45, 8), new THREE.MeshBasicMaterial({ color: 0xffe448 }));
  aimArrow.rotation.x = -Math.PI / 2; scene.add(aimArrow);

  const fx = new Fx(scene, ctx.renderer.preset.particles, 240);
  let pins = [], bx = 0, bz = 5.0, vx = 0, vz = 0, aimX = 0, rolling = false, rollTimer = 0;
  let score = 0, framesLeft = 5, shotsFired = 0, paused = false, over = false, elapsed = 0;

  function setupPins() {
    for (const p of pins) scene.remove(p.mesh);
    pins = [];
    const pinGeo = new THREE.CylinderGeometry(.07, .11, .52, 10);
    const pinMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: .25 });
    for (let row = 0; row < 4; row++) {
      for (let col = 0; col <= row; col++) {
        const px = (col - row * .5) * .38;
        const pz = -4.8 - row * .36;
        const m = new THREE.Mesh(pinGeo, pinMat);
        m.position.set(px, .26, pz); scene.add(m);
        pins.push({ mesh: m, x: px, z: pz, vx: 0, vz: 0, down: false });
      }
    }
  }

  function resetBall() {
    rolling = false; rollTimer = 0; bx = aimX; bz = 5.0; vx = vz = 0;
  }

  function reset() {
    score = 0; framesLeft = 5; shotsFired = 0; aimX = 0; over = false; paused = false; elapsed = 0;
    setupPins(); resetBall();
    ctx.hud({ score, lives: framesLeft, level: 'FRAME 1/5' });
  }

  function bowl() {
    if (rolling || over) return;
    rolling = true; rollTimer = 0; shotsFired++;
    vx = aimX * .5;
    vz = -10.5;
    Audio.sfx('jump');
  }

  function update(dt) {
    if (paused || over) return;
    dt = Math.min(dt, .04); elapsed += dt;

    if (!rolling) {
      const a = Input.axis();
      aimX = clamp(aimX + a.x * dt * 2.0, -1.05, 1.05);
      if (Input.pointer.moved) aimX = clamp(Input.pointer.ndcX * 1.1, -1.05, 1.05);
      bx = aimX;
      aimArrow.visible = true; aimArrow.position.set(bx, .24, 4.3);
      if (Input.pressed('fire') || Input.pointer.clicked) bowl();
    } else {
      aimArrow.visible = false;
      rollTimer += dt;
      bx += vx * dt; bz += vz * dt;
      ball.rotation.x -= dt * 14;
      if (bx < -1.18) { bx = -1.18; vx = Math.abs(vx) * .5; }
      if (bx > 1.18) { bx = 1.18; vx = -Math.abs(vx) * .5; }

      for (const p of pins) {
        if (p.down) continue;
        if (Math.hypot(bx - p.x, bz - p.z) < .35) {
          p.down = true;
          p.mesh.rotation.x = Math.PI / 2; p.mesh.position.y = .11;
          score += 100;
          fx.burst(p.mesh.position, 0xffe448, 8);
          Audio.sfx('hit');
        }
      }
      if (bz < -6.6 || rollTimer > 2.4) {
        const downCount = pins.filter(p => p.down).length;
        if (downCount === 10) { score += 300; ctx.achieve(`${id}:strike`); Audio.sfx('cheer'); }
        framesLeft--;
        if (framesLeft <= 0) { over = true; ctx.gameOver(score); return; }
        setupPins(); resetBall();
      }
    }

    ball.position.set(bx, .22, bz);
    fx.update(dt, camera);
    ctx.hud({ score, lives: framesLeft, level: `FRAME ${6 - framesLeft}/5` });
  }

  return {
    id, title: 'NEON BOWLING', scene, camera,
    start() { Save.countPlay(id); ctx.achieve(`${id}:play`); reset(); },
    update, render() {},
    pause() { paused = true; }, resume() { paused = false; }, restart() { reset(); },
    dispose() { fx.dispose(); disposeTree(scene); },
    qa() { return { id, score, lives: framesLeft, level: 1, shotsFired, bullets: 0, player: [bx, .22, bz], elapsed }; },
  };
}

import * as THREE from 'three';
import { Input } from '../core/input.js';
import { Audio } from '../core/audio.js';
import { Save } from '../core/save.js';
import { Fx } from '../core/fx.js';
import { pbr, disposeTree } from '../core/assets.js';

const clamp = THREE.MathUtils.clamp;

export function createTargetGallery(ctx) {
  const id = 'target-gallery';
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#292923');
  scene.add(new THREE.HemisphereLight(0xffeedb, 0x585b55, 1.88));
  const key = new THREE.DirectionalLight(0xffffff, 1.8); key.position.set(2, 8, 6); scene.add(key);

  const camera = new THREE.PerspectiveCamera(46, innerWidth / innerHeight, .1, 50);
  camera.position.set(0, 1.8, 6.2);
  camera.lookAt(0, 1.2, -3);

  const floor = new THREE.Mesh(new THREE.BoxGeometry(10, .2, 10), pbr('brushed', { color: 0x7c817a, metal: true, roughness: .61 }));
  floor.position.set(0, -.1, -2); scene.add(floor);
  const backWall = new THREE.Mesh(new THREE.BoxGeometry(10, 4.5, .2), pbr('bricks', { color: 0x251a48 }));
  backWall.position.set(0, 2.2, -6.5); scene.add(backWall);

  const crosshair = new THREE.Mesh(new THREE.RingGeometry(.16, .22, 20), new THREE.MeshBasicMaterial({ color: 0x3ff6ff, side: THREE.DoubleSide, toneMapped: false }));
  crosshair.position.set(0, 1.4, -2.5); scene.add(crosshair);

  const fx = new Fx(scene, ctx.renderer.preset.particles, 240);
  let targets = [], cx = 0, cy = 1.4, score = 0, level = 1, hitsInWave = 0, timeLeft = 45, shotsFired = 0, spawnT = 0, paused = false, over = false, elapsed = 0;

  function spawnTarget() {
    const gold = Math.random() < .22;
    const m = new THREE.Group();
    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(.38, .38, .12, 16),
      new THREE.MeshStandardMaterial({ color: gold ? 0xffe448 : 0xff4fd8, emissive: gold ? 0x604000 : 0x400830, roughness: .25 })
    );
    body.rotation.x = Math.PI / 2; m.add(body);
    const tx = (Math.random() - .5) * 6.4;
    const ty = .7 + Math.random() * 2.1;
    const tz = -3.0 - Math.random() * 2.4;
    m.position.set(tx, ty, tz); scene.add(m);
    targets.push({ mesh: m, x: tx, y: ty, z: tz, vx: (Math.random() - .5) * (2.2 + level * 0.55), gold, ttl: Math.max(1.8, 3.5 - level * 0.25), active: true });
  }

  function reset() {
    for (const t of targets) scene.remove(t.mesh);
    targets = [];
    cx = 0; cy = 1.4; score = 0; level = 1; hitsInWave = 0; timeLeft = 45; shotsFired = 0; spawnT = .1; over = false; paused = false; elapsed = 0;
    for (let i = 0; i < 4; i++) spawnTarget();
    ctx.hud({ score, lives: 3, level: 'WAVE 1 · 45s' });
  }

  function fire() {
    shotsFired++;
    Audio.sfx('laser');
    for (const t of targets) {
      if (!t.active) continue;
      if (Math.hypot(t.x - cx, t.y - cy) < .62) {
        t.active = false; scene.remove(t.mesh);
        score += (t.gold ? 400 : 150) * level;
        hitsInWave++;
        if (hitsInWave >= 8) {
          level++;
          hitsInWave = 0;
          timeLeft = Math.min(60, timeLeft + 12);
          Audio.sfx('power');
        }
        if (t.gold) ctx.achieve(`${id}:gold`);
        fx.burst(t.mesh.position, t.gold ? 0xffe448 : 0x3ff6ff, 14);
        Audio.sfx('hit');
        break;
      }
    }
  }

  function update(dt) {
    if (paused || over) return;
    dt = Math.min(dt, .04); elapsed += dt;
    timeLeft = Math.max(0, timeLeft - dt);
    if (timeLeft <= 0) { over = true; ctx.gameOver(score); return; }

    const a = Input.axis();
    if (Input.pointer.moved) {
      cx = clamp(Input.pointer.ndcX * 3.6, -3.5, 3.5);
      cy = clamp(1.5 + Input.pointer.ndcY * 1.4, .4, 3.1);
    } else {
      cx = clamp(cx + a.x * dt * 4.8, -3.5, 3.5);
      cy = clamp(cy + a.y * dt * 3.8, .4, 3.1);
    }
    crosshair.position.set(cx, cy, -2.5);
    if (Input.pressed('fire') || Input.pointer.clicked) fire();

    spawnT -= dt;
    if (spawnT <= 0 && targets.filter(t => t.active).length < 6) { spawnTarget(); spawnT = .75; }

    for (const t of targets) {
      if (!t.active) continue;
      t.x += t.vx * dt;
      if (t.x < -3.4 || t.x > 3.4) t.vx = -t.vx;
      t.mesh.position.x = t.x;
      t.ttl -= dt;
      if (t.ttl <= 0) { t.active = false; scene.remove(t.mesh); }
    }

    fx.update(dt, camera);
    ctx.hud({ score, lives: Math.ceil(timeLeft / 15), level: `WAVE ${level} · ${Math.ceil(timeLeft)}s` });
  }

  return {
    id, title: 'LASER TARGET GALLERY', scene, camera,
    start() { Save.countPlay(id); ctx.achieve(`${id}:play`); reset(); },
    update, render() {},
    pause() { paused = true; }, resume() { paused = false; }, restart() { reset(); },
    dispose() { fx.dispose(); disposeTree(scene); },
    qa() { return { id, score, lives: 3, level, shotsFired, bullets: 0, player: [cx, cy, -2.5], elapsed }; },
  };
}

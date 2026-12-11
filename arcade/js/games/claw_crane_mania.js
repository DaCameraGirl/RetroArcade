import * as THREE from 'three';
import { Input } from '../core/input.js';
import { Audio } from '../core/audio.js';
import { Save } from '../core/save.js';
import { Fx } from '../core/fx.js';
import { pbr, disposeTree } from '../core/assets.js';

const clamp = THREE.MathUtils.clamp;

export function createClawCraneMania(ctx) {
  const id = 'claw-crane-mania';
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#302923');
  scene.add(new THREE.HemisphereLight(0xffedce, 0x5d4d40, 1.85));
  const key = new THREE.DirectionalLight(0xffffff, 1.8); key.position.set(3, 8, 5); scene.add(key);

  const camera = new THREE.PerspectiveCamera(44, innerWidth / innerHeight, .1, 50);
  camera.position.set(0, 3.4, 5.4);
  camera.lookAt(0, 1.0, 0);

  const floor = new THREE.Mesh(new THREE.BoxGeometry(4.2, .2, 3.6), pbr('wood', { repeat: 2, color: 0x795943, roughness: .49 }));
  floor.position.y = -.1; scene.add(floor);
  const chute = new THREE.Mesh(new THREE.BoxGeometry(1.0, .4, 1.0), new THREE.MeshStandardMaterial({ color: 0xd8bd72, emissive: 0x403000 }));
  chute.position.set(-1.45, .2, 1.15); scene.add(chute);

  const clawGroup = new THREE.Group();
  const cable = new THREE.Mesh(new THREE.CylinderGeometry(.03, .03, 2.0, 8), new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: .8 }));
  cable.position.y = 1.0; clawGroup.add(cable);
  const head = new THREE.Mesh(new THREE.CylinderGeometry(.22, .18, .22, 12), new THREE.MeshStandardMaterial({ color: 0x8fb3d9, emissive: 0x104060 }));
  clawGroup.add(head);
  for (let i = 0; i < 3; i++) {
    const a = i * Math.PI * 2 / 3;
    const prong = new THREE.Mesh(new THREE.BoxGeometry(.05, .36, .05), new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: .8 }));
    prong.position.set(Math.cos(a) * .2, -.2, Math.sin(a) * .2);
    prong.rotation.z = Math.cos(a) * .35;
    clawGroup.add(prong);
  }
  scene.add(clawGroup);

  const fx = new Fx(scene, ctx.renderer.preset.particles, 200);
  let prizes = [], cx = 0, cy = 2.4, cz = 0, phase = 'aim', grabTarget = null;
  let score = 0, tries = 8, pitLevel = 1, shotsFired = 0, paused = false, over = false, elapsed = 0;

  function spawnPrizes() {
    for (const p of prizes) scene.remove(p.mesh);
    prizes = [];
    const cols = [0xc48b9f, 0x8fb3d9, 0xd8bd72, 0x6fae8c, 0xff8a3f];
    for (let i = 0; i < 12; i++) {
      const rare = i === 0 || i === 5;
      const m = new THREE.Mesh(
        rare ? new THREE.OctahedronGeometry(.28, 0) : new THREE.SphereGeometry(.24, 12, 10),
        new THREE.MeshStandardMaterial({ color: rare ? 0xffd23f : cols[i % cols.length], emissive: rare ? 0x604000 : 0x101018, roughness: .25 })
      );
      const px = -1.2 + (i % 4) * .85 + (Math.random() - .5) * .2;
      const pz = -1.1 + Math.floor(i / 4) * .85 + (Math.random() - .5) * .2;
      m.position.set(px, .24, pz);
      scene.add(m);
      prizes.push({ mesh: m, x: px, z: pz, pts: rare ? 500 : 200, rare, active: true });
    }
  }

  function reset() {
    score = 0; tries = 8; pitLevel = 1; shotsFired = 0; cx = 0; cy = 2.4; cz = 0; phase = 'aim'; grabTarget = null;
    over = false; paused = false; elapsed = 0;
    spawnPrizes();
    ctx.hud({ score, lives: tries, level: 'PIT 1 · TRIES: 8' });
  }

  function update(dt) {
    if (paused || over) return;
    dt = Math.min(dt, .04); elapsed += dt;

    if (phase === 'aim') {
      const a = Input.axis();
      cx = clamp(cx + a.x * dt * 2.2, -1.6, 1.6);
      cz = clamp(cz - a.y * dt * 2.2, -1.3, 1.3);
      if (Input.pressed('fire')) { phase = 'drop'; shotsFired++; Audio.sfx('blip'); }
    } else if (phase === 'drop') {
      cy -= dt * 2.4;
      if (cy <= .52) {
        cy = .52;
        grabTarget = prizes.find(p => p.active && Math.hypot(p.x - cx, p.z - cz) < .44) || null;
        phase = 'lift';
        Audio.sfx(grabTarget ? 'power' : 'hit');
      }
    } else if (phase === 'lift') {
      cy += dt * 2.2;
      if (grabTarget) grabTarget.mesh.position.set(cx, cy - .35, cz);
      if (cy >= 2.4) { cy = 2.4; phase = 'return'; }
    } else if (phase === 'return') {
      const dx = -1.45 - cx, dz = 1.15 - cz;
      const dist = Math.hypot(dx, dz);
      if (dist > .06) {
        cx += (dx / dist) * dt * 2.2;
        cz += (dz / dist) * dt * 2.2;
        if (grabTarget) grabTarget.mesh.position.set(cx, cy - .35, cz);
      } else {
        if (grabTarget) {
          grabTarget.active = false; grabTarget.mesh.visible = false;
          score += grabTarget.pts;
          if (grabTarget.rare) ctx.achieve(`${id}:grab`);
          fx.burst(chute.position, 0xd8bd72, 16);
          Audio.sfx('cheer');
          grabTarget = null;
        }
        tries--;
        if (prizes.every(p => !p.active)) {
          pitLevel++;
          tries += 4;
          spawnPrizes();
          Audio.sfx('power');
        }
        if (tries <= 0) { over = true; ctx.gameOver(score); return; }
        phase = 'aim';
      }
    }

    clawGroup.position.set(cx, cy, cz);
    fx.update(dt, camera);
    ctx.hud({ score, lives: tries, level: `PIT ${pitLevel} · TRIES: ${tries}` });
  }

  return {
    id, title: 'CLAW CRANE MANIA', scene, camera,
    start() { Save.countPlay(id); ctx.achieve(`${id}:play`); reset(); },
    update, render() {},
    pause() { paused = true; }, resume() { paused = false; }, restart() { reset(); },
    dispose() { fx.dispose(); disposeTree(scene); },
    qa() { return { id, score, lives: tries, level: pitLevel, shotsFired, bullets: 0, player: [cx, cy, cz], elapsed }; },
  };
}

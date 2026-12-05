import * as THREE from 'three';
import { Input } from '../core/input.js';
import { Audio } from '../core/audio.js';
import { Save } from '../core/save.js';
import { Fx } from '../core/fx.js';
import { disposeTree } from '../core/assets.js';

export function createRhythmBeatdown(ctx) {
  const id = 'rhythm-beatdown';
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#090316');
  scene.add(new THREE.HemisphereLight(0xd8e8ff, 0x200838, 2.2));

  const camera = new THREE.PerspectiveCamera(46, innerWidth / innerHeight, .1, 60);
  camera.position.set(0, 4.4, 5.2);
  camera.lookAt(0, 0, -2.0);

  const LANES = [-1.8, -.6, .6, 1.8];
  const COLS = [0x3ff6ff, 0xff4fd8, 0xffe448, 0x39ff9a];
  const deck = new THREE.Mesh(new THREE.BoxGeometry(5.2, .16, 12), new THREE.MeshStandardMaterial({ color: 0x111024, roughness: .4 }));
  deck.position.set(0, -.08, -2.5); scene.add(deck);

  const receptors = LANES.map((lx, i) => {
    const r = new THREE.Mesh(new THREE.RingGeometry(.28, .38, 20), new THREE.MeshBasicMaterial({ color: COLS[i], side: THREE.DoubleSide, toneMapped: false }));
    r.rotation.x = -Math.PI / 2; r.position.set(lx, .02, 2.2); scene.add(r);
    return r;
  });

  const fx = new Fx(scene, ctx.renderer.preset.particles, 240);
  let notes = [], score = 0, lives = 5, combo = 0, shotsFired = 0, spawnT = 0, paused = false, over = false, elapsed = 0;

  const keyLanes = { KeyA: 0, ArrowLeft: 0, KeyS: 1, ArrowDown: 1, KeyD: 2, ArrowUp: 2, KeyF: 3, ArrowRight: 3 };
  const onKey = e => {
    if (paused || over) return;
    if (e.code in keyLanes) triggerLane(keyLanes[e.code]);
  };
  window.addEventListener('keydown', onKey);

  function triggerLane(lane) {
    shotsFired++;
    receptors[lane].scale.setScalar(1.35);
    const hit = notes.find(n => n.active && n.lane === lane && Math.abs(n.z - 2.2) < .85);
    if (hit) {
      hit.active = false; hit.mesh.visible = false;
      combo++;
      score += 100 + Math.min(200, combo * 15);
      if (combo >= 15) ctx.achieve(`${id}:combo`);
      fx.burst(receptors[lane].position, COLS[lane], 12);
      Audio.sfx('coin');
    } else {
      combo = 0;
      Audio.sfx('blip', { vol: .2 });
    }
  }

  function reset() {
    for (const n of notes) scene.remove(n.mesh);
    notes = [];
    score = 0; lives = 5; combo = 0; shotsFired = 0; spawnT = .3; over = false; paused = false; elapsed = 0;
    ctx.hud({ score, lives, level: 'COMBO x0' });
  }

  function update(dt) {
    if (paused || over) return;
    dt = Math.min(dt, .04); elapsed += dt;

    receptors.forEach(r => r.scale.lerp(new THREE.Vector3(1, 1, 1), dt * 12));
    if (Input.pressed('fire')) {
      const a = Input.axis();
      const lane = a.x < -.3 ? 0 : a.x > .3 ? 3 : (a.y > .3 ? 2 : 1);
      triggerLane(lane);
    }

    spawnT -= dt;
    if (spawnT <= 0) {
      const lane = Math.floor(Math.random() * 4);
      const m = new THREE.Mesh(new THREE.CylinderGeometry(.3, .3, .14, 16), new THREE.MeshBasicMaterial({ color: COLS[lane], toneMapped: false }));
      m.position.set(LANES[lane], .08, -8.5); scene.add(m);
      notes.push({ mesh: m, lane, z: -8.5, active: true });
      spawnT = Math.max(.34, .68 - elapsed * .005);
    }

    const spd = 6.2 + Math.min(4.5, elapsed * .06);
    for (const n of notes) {
      if (!n.active) continue;
      n.z += spd * dt;
      n.mesh.position.z = n.z;
      if (n.z > 3.2) {
        n.active = false; scene.remove(n.mesh);
        combo = 0; lives--;
        Audio.sfx('die');
        if (lives <= 0) { over = true; ctx.gameOver(score); return; }
      }
    }

    const stage = 1 + Math.floor(elapsed / 16);
    fx.update(dt, camera);
    ctx.hud({ score, lives, level: `STAGE ${stage} · x${combo}` });
  }

  return {
    id, title: 'RHYTHM BEATDOWN', scene, camera,
    start() { Save.countPlay(id); ctx.achieve(`${id}:play`); reset(); },
    update, render() {},
    pause() { paused = true; }, resume() { paused = false; }, restart() { reset(); },
    dispose() { window.removeEventListener('keydown', onKey); fx.dispose(); disposeTree(scene); },
    qa() { return { id, score, lives, level: 1 + Math.floor(elapsed / 16), shotsFired, bullets: 0, player: [0, 0, 2.2], elapsed }; },
  };
}

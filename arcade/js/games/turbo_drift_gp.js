import * as THREE from 'three';
import { Input } from '../core/input.js';
import { Audio } from '../core/audio.js';
import { Save } from '../core/save.js';
import { Fx } from '../core/fx.js';
import { model, pbr, disposeTree } from '../core/assets.js';
import { attachArcadePlayerAvatar } from '../lobby/avatar.js';

const clamp = THREE.MathUtils.clamp;

export function createTurboDriftGP(ctx) {
  const id = 'turbo-drift-gp';
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#34434b');
  scene.fog = new THREE.Fog('#34434b', 18, 52);
  scene.add(new THREE.HemisphereLight(0xffecd1, 0x555f66, 1.76));
  const key = new THREE.DirectionalLight(0xffe49a, 1.8); key.position.set(2, 9, 4); scene.add(key);

  const camera = new THREE.PerspectiveCamera(56, innerWidth / innerHeight, .1, 80);
  camera.position.set(0, 2.4, 4.6);
  const playerAv = attachArcadePlayerAvatar(scene, Save.settings.avatar, { name: 'Turbo Drift driver', position: [-2.4, -0.2, 2.2], rotationY: Math.PI - 0.45, scale: 1.05, grip: 'cue' });
  camera.lookAt(0, .5, -4);

  const road = new THREE.Mesh(new THREE.BoxGeometry(7.6, .2, 80), pbr('asphalt', { repeat: 12, color: 0x6a6c6d, roughness: .72 }));
  road.position.set(0, -.1, -30); scene.add(road);
  for (const sx of [-3.85, 3.85]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(.25, .45, 80), pbr('brushed', { color: 0xaab2b1, metal: true, roughness: .53 }));
    rail.position.set(sx, .2, -30); scene.add(rail);
  }

  const kart = new THREE.Group();
  let disposed = false;
  model('speeder', { height: .57 }).then(rig => {
    if (disposed) return;
    const size = new THREE.Box3().setFromObject(rig).getSize(new THREE.Vector3());
    rig.scale.multiplyScalar(1.65 / Math.max(size.x, size.z));
    rig.position.y = .11;
    kart.add(rig);
  }).catch(error => console.warn('Hovercraft model unavailable', error));
  const paint = new THREE.MeshStandardMaterial({ color: 0xe5debb, roughness: .68 });
  for (const x of [-1.2, 1.2]) for (let z = -49; z < 8; z += 3.3) {
    const divider = new THREE.Mesh(new THREE.PlaneGeometry(.052, 1.46), paint);
    divider.rotation.x = -Math.PI / 2;
    divider.position.set(x, .005, z);
    scene.add(divider);
  }
  kart.position.set(0, 0, 1.4);
  scene.add(kart);

  const fx = new Fx(scene, ctx.renderer.preset.particles, 260);
  let distanceScore = 0, boostHeld = false;
  let obstacles = [], pads = [], kx = 0, speed = 16, boost = 0, score = 0, lives = 3, shotsFired = 0, spawnTimer = 0, paused = false, over = false, elapsed = 0;

  function spawnRow() {
    const laneX = [-2.4, 0, 2.4];
    const open = Math.floor(Math.random() * 3);
    for (let i = 0; i < 3; i++) {
      if (i === open) {
        if (Math.random() < .45) {
          const pad = new THREE.Mesh(new THREE.BoxGeometry(1.1, .06, 1.4), new THREE.MeshBasicMaterial({ color: 0x6fae8c, toneMapped: false }));
          pad.position.set(laneX[i], .03, -44); scene.add(pad);
          pads.push({ mesh: pad, x: laneX[i], z: -44, active: true });
        }
      } else {
        const obs = new THREE.Mesh(new THREE.BoxGeometry(1.15, .7, 1.15), new THREE.MeshStandardMaterial({ color: 0xff4a3f, emissive: 0x501010, roughness: .3 }));
        obs.position.set(laneX[i], .35, -44); scene.add(obs);
        obstacles.push({ mesh: obs, x: laneX[i], z: -44, active: true });
      }
    }
  }

  function reset() {
    for (const o of obstacles) scene.remove(o.mesh);
    for (const p of pads) scene.remove(p.mesh);
    obstacles = []; pads = [];
    distanceScore = 0; boostHeld = false;
    kx = 0; speed = 16; boost = 0; score = 0; lives = 3; shotsFired = 0; spawnTimer = .4;
    over = false; paused = false; elapsed = 0;
    ctx.hud({ score, lives, level: 'LAP 1' });
  }

  function update(dt) {
    if (paused || over) return;
    dt = Math.min(dt, .04); elapsed += dt;

    const a = Input.axis();
    kx = clamp(kx + a.x * dt * 6.8, -2.9, 2.9);
    const boostStick = a.y > .4;
    if (Input.pressed('fire') || (boostStick && !boostHeld)) { boost = Math.max(boost, .8); shotsFired++; }
    boostHeld = boostStick;
    boost = Math.max(0, boost - dt);
    const curSpeed = speed + (boost > 0 ? 11 : 0) + Math.min(10, elapsed * .15);
    distanceScore += curSpeed * dt * 2.5;
    const wholePoints = Math.floor(distanceScore);
    score += wholePoints;
    distanceScore -= wholePoints;
    if (score >= 2500) ctx.achieve(`${id}:lap`);

    spawnTimer -= dt;
    if (spawnTimer <= 0) { spawnRow(); spawnTimer = Math.max(.58, 1.15 - elapsed * .01); }

    for (const o of obstacles) {
      if (!o.active) continue;
      o.z += curSpeed * dt;
      o.mesh.position.z = o.z;
      if (Math.abs(o.z - 1.4) < .85 && Math.abs(o.x - kx) < .92) {
        o.active = false; o.mesh.visible = false;
        lives--; fx.burst(kart.position, 0xff4a3f, 18); Audio.sfx('die');
        if (lives <= 0) { over = true; ctx.gameOver(score); return; }
      } else if (o.z > 6) { o.active = false; scene.remove(o.mesh); }
    }
    for (const p of pads) {
      if (!p.active) continue;
      p.z += curSpeed * dt;
      p.mesh.position.z = p.z;
      if (Math.abs(p.z - 1.4) < .9 && Math.abs(p.x - kx) < .95) {
        p.active = false; p.mesh.visible = false;
        boost = 1.6; score += 200;
        fx.burst(kart.position, 0x6fae8c, 12); Audio.sfx('power');
      } else if (p.z > 6) { p.active = false; scene.remove(p.mesh); }
    }

    kart.position.x = kx;
    kart.rotation.z = -a.x * .16;
    camera.position.x = kx * .35;
    playerAv.update(dt, Input.axis(), Input.down('fire'), Input.down('alt'));
    fx.update(dt, camera);
    const lap = 1 + Math.floor(elapsed / 18);
    ctx.hud({ score, lives, level: `LAP ${lap} · ${Math.round(curSpeed * 7)} MPH` });
  }

  return {
    id, title: 'TURBO DRIFT GP', scene, camera,
    start() { Save.countPlay(id); ctx.achieve(`${id}:play`); reset(); },
    update, render() {},
    pause() { paused = true; }, resume() { paused = false; }, restart() { reset(); },
    dispose() { disposed = true; playerAv.dispose(); fx.dispose(); disposeTree(scene); },
    qa() { return { id, score, lives, level: 1 + Math.floor(elapsed / 18), shotsFired, bullets: 0, player: [kx, 0, 1.4], elapsed }; },
  };
}

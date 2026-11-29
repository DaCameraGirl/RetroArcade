import * as THREE from 'three';
import { Input } from '../core/input.js';
import { Audio } from '../core/audio.js';
import { Save } from '../core/save.js';
import { Fx } from '../core/fx.js';
import { pbr, disposeTree } from '../core/assets.js';

const clamp = THREE.MathUtils.clamp;
const TW = 4.6, TD = 8.4, R = 0.16, PR = 0.34;
const POCKETS = [
  [-TW / 2 + .18, -TD / 2 + .18], [TW / 2 - .18, -TD / 2 + .18],
  [-TW / 2 + .12, 0], [TW / 2 - .12, 0],
  [-TW / 2 + .18, TD / 2 - .18], [TW / 2 - .18, TD / 2 - .18],
];
const BALL_COLORS = [
  0xfafafa, 0xffe048, 0x2a6bff, 0xff3b52, 0x9b5de5,
  0xff8820, 0x2ec44d, 0x8b1e3f, 0x15151a, 0xffd23f, 0x3ff6ff,
];

export function createNeonPool(ctx) {
  const id = 'neon-pool';
  const scene = new THREE.Scene(); scene.background = new THREE.Color('#090418'); scene.fog = new THREE.Fog('#090418', 15, 38);
  scene.add(new THREE.HemisphereLight(0xd8e8ff, 0x1a1030, 2.2));
  const key = new THREE.DirectionalLight(0xfff4d8, 2.0); key.position.set(3, 10, 5); scene.add(key);

  const camera = new THREE.PerspectiveCamera(46, innerWidth / innerHeight, .1, 60);
  camera.position.set(0, 9.8, 6.2); camera.lookAt(0, 0, .2);

  // Table
  const felt = new THREE.Mesh(new THREE.BoxGeometry(TW, .2, TD), pbr('laminate', { color: 0x126b48, roughness: .85 }));
  felt.position.y = -.1; scene.add(felt);
  const railMat = pbr('wood', { color: 0x5c341a });
  for (const [x, z, w, d] of [[0, -TD / 2 - .22, TW + .88, .44], [0, TD / 2 + .22, TW + .88, .44], [-TW / 2 - .22, 0, .44, TD], [TW / 2 + .22, 0, .44, TD]]) {
    const r = new THREE.Mesh(new THREE.BoxGeometry(w, .38, d), railMat);
    r.position.set(x, .08, z); scene.add(r);
  }
  for (const [px, pz] of POCKETS) {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(PR, PR, .06, 16), new THREE.MeshBasicMaterial({ color: 0x05020a }));
    p.position.set(px, .01, pz); scene.add(p);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(PR, .035, 6, 18), new THREE.MeshBasicMaterial({ color: 0x3ff6ff, toneMapped: false }));
    rim.rotation.x = Math.PI / 2; rim.position.set(px, .03, pz); scene.add(rim);
  }

  // Cue stick + aim line
  const cueStick = new THREE.Mesh(new THREE.CylinderGeometry(.025, .055, 3.2, 10), pbr('wood', { color: 0xd8a868 }));
  cueStick.rotation.x = Math.PI / 2;
  const cueGroup = new THREE.Group(); cueGroup.add(cueStick); cueStick.position.z = 1.95;
  scene.add(cueGroup);
  const aimLine = new THREE.Mesh(new THREE.BoxGeometry(.035, .02, 2.2), new THREE.MeshBasicMaterial({ color: 0xffe448, transparent: true, opacity: .65 }));
  aimLine.position.z = -1.25; cueGroup.add(aimLine);

  const fx = new Fx(scene, ctx.renderer.preset.particles, 450);
  const ballGeo = new THREE.SphereGeometry(R, 16, 12);

  // Mode overlay
  const ui = document.createElement('div');
  ui.style.cssText = 'position:fixed;bottom:14px;left:50%;transform:translateX(-50%);display:flex;gap:10px;align-items:center;z-index:26;background:rgba(10,16,28,.9);padding:8px 14px;border-radius:12px;border:1px solid rgba(63,246,255,.45);font-family:monospace;color:#fff;font-size:12px';
  document.body.appendChild(ui);

  let balls = [], mode = 'bot', turn = 1, p1Score = 0, p2Score = 0, state = 'menu', aimAngle = 0, power = 0.65, charging = false;
  let botTimer = 0, shotsFired = 0, elapsed = 0;

  function renderUI() {
    if (state === 'menu') {
      ui.innerHTML = `<span><b>3D NEON POOL</b> — Choose Mode:</span>
        <button data-m="bot" style="padding:6px 12px;border-radius:8px;background:#3ff6ff;color:#051018;font-weight:bold;border:0;cursor:pointer">VS BOT</button>
        <button data-m="2p" style="padding:6px 12px;border-radius:8px;background:#ff4fd8;color:#fff;font-weight:bold;border:0;cursor:pointer">2 PLAYERS</button>`;
    } else {
      const turnLbl = turn === 1 ? 'P1 TURN' : (mode === 'bot' ? 'BOT THINKING...' : 'P2 TURN');
      ui.innerHTML = `<span style="color:${turn === 1 ? '#3ff6ff' : '#ff4fd8'};font-weight:bold">${turnLbl}</span>
        <span>P1: ${p1Score} · ${mode === 'bot' ? 'BOT' : 'P2'}: ${p2Score}</span>
        <span>Power: ${Math.round(power * 100)}%</span>
        <button data-shoot="1" style="padding:5px 10px;border-radius:8px;background:#ffe448;color:#111;font-weight:bold;border:0;cursor:pointer">SHOOT (SPACE)</button>
        <button data-mode="1" style="padding:5px 10px;border-radius:8px;background:#1e2d40;color:#9cf;border:1px solid #468;cursor:pointer">${mode === 'bot' ? 'SWITCH TO 2P' : 'SWITCH TO BOT'}</button>`;
    }
  }

  ui.addEventListener('click', e => {
    const m = e.target.closest('[data-m]')?.dataset.m;
    if (m) { mode = m; state = 'playing'; resetRack(); return; }
    if (e.target.closest('[data-shoot]')) { if (state === 'playing' && (turn === 1 || mode === '2p')) shoot(power); }
    if (e.target.closest('[data-mode]')) { mode = mode === 'bot' ? '2p' : 'bot'; resetRack(); }
  });

  function hud() {
    ctx.hud({
      score: p1Score * 100,
      hi: Save.hi(id),
      level: `${mode === 'bot' ? 'VS BOT' : '2 PLAYERS'} · ${turn === 1 ? 'P1' : (mode === 'bot' ? 'BOT' : 'P2')}`,
      lives: `P1:${p1Score}  ${mode === 'bot' ? 'BOT' : 'P2'}:${p2Score}`,
      title: '3D NEON POOL',
    });
    renderUI();
  }

  function resetRack() {
    for (const b of balls) scene.remove(b.mesh);
    balls = [];
    const cueMesh = new THREE.Mesh(ballGeo, new THREE.MeshPhysicalMaterial({ color: BALL_COLORS[0], roughness: .15, clearcoat: 1 }));
    cueMesh.position.set(0, R, 2.2); scene.add(cueMesh);
    balls.push({ id: 0, mesh: cueMesh, vx: 0, vz: 0, active: true });

    let idx = 1;
    for (let row = 0; row < 4; row++) {
      for (let col = 0; col <= row; col++) {
        const bx = (col - row * .5) * (R * 2.15);
        const bz = -1.6 - row * (R * 1.9);
        const mat = new THREE.MeshPhysicalMaterial({ color: BALL_COLORS[idx % BALL_COLORS.length], roughness: .18, clearcoat: 1 });
        const m = new THREE.Mesh(ballGeo, mat);
        m.position.set(bx, R, bz); scene.add(m);
        balls.push({ id: idx, mesh: m, vx: 0, vz: 0, active: true });
        idx++;
      }
    }
    turn = 1; p1Score = 0; p2Score = 0; aimAngle = 0; power = 0.65;
    hud();
  }

  function moving() {
    return balls.some(b => b.active && (Math.abs(b.vx) > .04 || Math.abs(b.vz) > .04));
  }

  function shoot(pwr) {
    const cue = balls[0];
    if (!cue || !cue.active || moving()) return;
    const spd = 6 + pwr * 12;
    cue.vx = -Math.sin(aimAngle) * spd;
    cue.vz = -Math.cos(aimAngle) * spd;
    shotsFired++;
    Audio.sfx('hit');
    cueGroup.visible = false;
    botTimer = 0.9;
  }

  function update(dt) {
    if (state !== 'playing') return;
    dt = Math.min(dt, .05); elapsed += dt;

    const isMoving = moving();
    const cue = balls[0];
    if (!isMoving && cue) {
      if (!cue.active) {
        cue.active = true; cue.mesh.visible = true;
        cue.mesh.position.set(0, R, 2.2); cue.vx = cue.vz = 0;
      }
      cueGroup.visible = true;
      cueGroup.position.copy(cue.mesh.position);
      cueGroup.rotation.y = aimAngle;

      if (turn === 2 && mode === 'bot') {
        botTimer -= dt;
        const target = balls.find(b => b.id > 0 && b.active);
        if (target) {
          const dx = target.mesh.position.x - cue.mesh.position.x;
          const dz = target.mesh.position.z - cue.mesh.position.z;
          aimAngle = Math.atan2(-dx, -dz);
        }
        if (botTimer <= 0) shoot(0.7);
      } else {
        const a = Input.axis();
        aimAngle -= a.x * dt * 2.2;
        if (a.y !== 0) power = clamp(power + a.y * dt * .8, .2, 1.0);
        if (Input.pointer.moved) {
          aimAngle = clamp(-Input.pointer.ndcX * Math.PI, -Math.PI, Math.PI);
        }
        if (Input.pressed('fire') || Input.pointer.clicked) shoot(power);
      }
    }

    let sunkAny = false;
    for (const b of balls) {
      if (!b.active) continue;
      b.mesh.position.x += b.vx * dt;
      b.mesh.position.z += b.vz * dt;
      b.vx *= Math.pow(.35, dt);
      b.vz *= Math.pow(.35, dt);
      if (Math.hypot(b.vx, b.vz) < .04) { b.vx = 0; b.vz = 0; }

      if (b.mesh.position.x < -TW / 2 + R) { b.mesh.position.x = -TW / 2 + R; b.vx = Math.abs(b.vx) * .85; Audio.sfx('tick', { vol: .2 }); }
      if (b.mesh.position.x > TW / 2 - R) { b.mesh.position.x = TW / 2 - R; b.vx = -Math.abs(b.vx) * .85; Audio.sfx('tick', { vol: .2 }); }
      if (b.mesh.position.z < -TD / 2 + R) { b.mesh.position.z = -TD / 2 + R; b.vz = Math.abs(b.vz) * .85; Audio.sfx('tick', { vol: .2 }); }
      if (b.mesh.position.z > TD / 2 - R) { b.mesh.position.z = TD / 2 - R; b.vz = -Math.abs(b.vz) * .85; Audio.sfx('tick', { vol: .2 }); }

      for (const [px, pz] of POCKETS) {
        if (Math.hypot(b.mesh.position.x - px, b.mesh.position.z - pz) < PR + .04) {
          b.active = false; b.mesh.visible = false; b.vx = b.vz = 0;
          fx.burst(b.mesh.position, 0x3ff6ff, 10); Audio.sfx('pickup');
          if (b.id > 0) {
            sunkAny = true;
            if (turn === 1) p1Score++; else p2Score++;
          }
          break;
        }
      }
    }

    // Ball-to-ball collisions
    for (let i = 0; i < balls.length; i++) {
      const a = balls[i]; if (!a.active) continue;
      for (let j = i + 1; j < balls.length; j++) {
        const b = balls[j]; if (!b.active) continue;
        const dx = b.mesh.position.x - a.mesh.position.x;
        const dz = b.mesh.position.z - a.mesh.position.z;
        const dist = Math.hypot(dx, dz);
        if (dist > 0 && dist < R * 2) {
          const nx = dx / dist, nz = dz / dist;
          const overlap = R * 2 - dist;
          a.mesh.position.x -= nx * overlap * .5; a.mesh.position.z -= nz * overlap * .5;
          b.mesh.position.x += nx * overlap * .5; b.mesh.position.z += nz * overlap * .5;
          const dvx = a.vx - b.vx, dvz = a.vz - b.vz;
          const dot = dvx * nx + dvz * nz;
          if (dot > 0) {
            a.vx -= dot * nx * .94; a.vz -= dot * nz * .94;
            b.vx += dot * nx * .94; b.vz += dot * nz * .94;
            Audio.sfx('tick', { vol: .3 });
          }
        }
      }
    }

    if (isMoving && !moving()) {
      if (!sunkAny) turn = turn === 1 ? 2 : 1;
      hud();
      if (balls.filter(b => b.id > 0 && b.active).length === 0) {
        state = 'over';
        ctx.gameOver(p1Score * 150 + 300);
      }
    }
    fx.update(dt, camera);
  }

  return { id, title: '3D NEON POOL', scene, camera,
    start() { Save.countPlay(id); ctx.achieve(`${id}:play`); state = 'menu'; resetRack(); },
    update, render() {}, pause() { if (state === 'playing') state = 'paused'; }, resume() { if (state === 'paused') state = 'playing'; },
    restart() { state = 'playing'; resetRack(); },
    dispose() { ui.remove(); fx.dispose(); disposeTree(scene); ballGeo.dispose(); },
    qa() { return { id, score: p1Score * 100, lives: 1, level: 1, state, mode, turn, shotsFired, bullets: 0, player: balls[0]?.mesh.position.toArray() || [0, 0, 0], elapsed }; },
  };
}

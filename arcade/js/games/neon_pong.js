import * as THREE from 'three';
import { Input } from '../core/input.js';
import { Audio } from '../core/audio.js';
import { Save } from '../core/save.js';
import { Fx } from '../core/fx.js';
import { pbr, disposeTree } from '../core/assets.js';

const clamp = THREE.MathUtils.clamp;
const TW = 4.6, TD = 7.8, GRAV = -14.0;

function makePaddle(color) {
  const g = new THREE.Group();
  const face = new THREE.Mesh(new THREE.CylinderGeometry(.42, .42, .08, 16), new THREE.MeshPhysicalMaterial({ color, emissive: color, emissiveIntensity: .25, roughness: .35 }));
  face.rotation.x = Math.PI / 2; g.add(face);
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(.07, .09, .45, 8), pbr('wood', { color: 0xc48248 }));
  handle.position.y = -.52; g.add(handle);
  return g;
}

export function createNeonPong(ctx) {
  const id = 'neon-pong';
  const scene = new THREE.Scene(); scene.background = new THREE.Color('#0a061c'); scene.fog = new THREE.Fog('#0a061c', 14, 36);
  scene.add(new THREE.HemisphereLight(0xd8f0ff, 0x1a1030, 2.3));
  const key = new THREE.DirectionalLight(0xffffff, 2.0); key.position.set(3, 9, 5); scene.add(key);

  const camera = new THREE.PerspectiveCamera(48, innerWidth / innerHeight, .1, 60);
  camera.position.set(0, 4.4, 7.6); camera.lookAt(0, .3, 0);

  // Ping pong table + white lines + net
  const table = new THREE.Mesh(new THREE.BoxGeometry(TW, .18, TD), pbr('laminate', { color: 0x164a8a, roughness: .35 }));
  table.position.y = -.09; scene.add(table);
  const borderMat = new THREE.MeshBasicMaterial({ color: 0x3ff6ff, toneMapped: false });
  const centerLine = new THREE.Mesh(new THREE.BoxGeometry(.05, .02, TD), new THREE.MeshBasicMaterial({ color: 0xffffff }));
  centerLine.position.y = .01; scene.add(centerLine);
  const net = new THREE.Mesh(new THREE.BoxGeometry(TW + .2, .42, .05), new THREE.MeshStandardMaterial({ color: 0xeaf4ff, transparent: true, opacity: .7 }));
  net.position.set(0, .21, 0); scene.add(net);
  const netTop = new THREE.Mesh(new THREE.BoxGeometry(TW + .22, .05, .06), borderMat);
  netTop.position.set(0, .43, 0); scene.add(netTop);

  const p1 = makePaddle(0x3ff6ff); p1.position.set(0, .55, TD / 2 - .2); scene.add(p1);
  const p2 = makePaddle(0xff4fd8); p2.position.set(0, .55, -TD / 2 + .2); scene.add(p2);

  const ball = new THREE.Mesh(new THREE.SphereGeometry(.12, 12, 10), new THREE.MeshBasicMaterial({ color: 0xffe448, toneMapped: false }));
  scene.add(ball);
  const fx = new Fx(scene, ctx.renderer.preset.particles, 400);

  const ui = document.createElement('div');
  ui.style.cssText = 'position:fixed;bottom:14px;left:50%;transform:translateX(-50%);display:flex;gap:10px;align-items:center;z-index:26;background:rgba(10,16,28,.9);padding:8px 14px;border-radius:12px;border:1px solid rgba(255,79,216,.45);font-family:monospace;color:#fff;font-size:12px';
  document.body.appendChild(ui);

  const keys2p = new Set();
  const onKey = e => { if (e.type === 'keydown') keys2p.add(e.code); else keys2p.delete(e.code); };
  window.addEventListener('keydown', onKey);
  window.addEventListener('keyup', onKey);

  let mode = 'bot', state = 'menu', p1Score = 0, p2Score = 0, bx = 0, by = 1.1, bz = 0, vx = 1.2, vy = 2.0, vz = 4.6, elapsed = 0, shotsFired = 0;

  function renderUI() {
    if (state === 'menu') {
      ui.innerHTML = `<span><b>3D PING PONG</b> — Choose Mode:</span>
        <button data-m="bot" style="padding:6px 12px;border-radius:8px;background:#3ff6ff;color:#051018;font-weight:bold;border:0;cursor:pointer">VS BOT</button>
        <button data-m="2p" style="padding:6px 12px;border-radius:8px;background:#ff4fd8;color:#fff;font-weight:bold;border:0;cursor:pointer">2 PLAYERS</button>`;
    } else {
      ui.innerHTML = `<span style="color:#3ff6ff;font-weight:bold">P1: ${p1Score}</span>
        <span style="color:#ff4fd8;font-weight:bold">${mode === 'bot' ? 'BOT' : 'P2'}: ${p2Score}</span>
        <span style="color:#9cf">${mode === 'bot' ? 'Move: Mouse / WASD / Arrows' : 'P1: WASD · P2: Arrows'}</span>
        <button data-mode="1" style="padding:5px 10px;border-radius:8px;background:#1e2d40;color:#9cf;border:1px solid #468;cursor:pointer">${mode === 'bot' ? 'SWITCH TO 2P' : 'SWITCH TO BOT'}</button>`;
    }
  }

  ui.addEventListener('click', e => {
    const m = e.target.closest('[data-m]')?.dataset.m;
    if (m) { mode = m; state = 'playing'; p1Score = p2Score = 0; serve(1); return; }
    if (e.target.closest('[data-mode]')) { mode = mode === 'bot' ? '2p' : 'bot'; p1Score = p2Score = 0; serve(1); }
  });

  function hud() {
    ctx.hud({
      score: p1Score * 150,
      hi: Save.hi(id),
      level: `${mode === 'bot' ? 'VS BOT' : '2 PLAYERS'} · FIRST TO 7`,
      lives: `P1:${p1Score}  ${mode === 'bot' ? 'BOT' : 'P2'}:${p2Score}`,
      title: '3D PING PONG',
    });
    renderUI();
  }

  function serve(dir) {
    bx = 0; by = 1.2; bz = dir * 1.4;
    vx = (Math.random() - .5) * 2.2;
    vy = 2.4;
    vz = dir * 5.2;
    hud();
  }

  function update(dt) {
    if (state !== 'playing') return;
    dt = Math.min(dt, .05); elapsed += dt;

    if (mode === '2p') {
      const p1x = (keys2p.has('KeyD') ? 1 : 0) - (keys2p.has('KeyA') ? 1 : 0);
      const p1z = (keys2p.has('KeyS') ? 1 : 0) - (keys2p.has('KeyW') ? 1 : 0);
      p1.position.x = clamp(p1.position.x + p1x * dt * 6.5, -TW / 2 + .3, TW / 2 - .3);
      p1.position.z = clamp(p1.position.z + p1z * dt * 4.5, 1.2, TD / 2 + .2);

      const p2x = (keys2p.has('ArrowRight') ? 1 : 0) - (keys2p.has('ArrowLeft') ? 1 : 0);
      const p2z = (keys2p.has('ArrowDown') ? 1 : 0) - (keys2p.has('ArrowUp') ? 1 : 0);
      p2.position.x = clamp(p2.position.x + p2x * dt * 6.5, -TW / 2 + .3, TW / 2 - .3);
      p2.position.z = clamp(p2.position.z + p2z * dt * 4.5, -TD / 2 - .2, -1.2);
    } else {
      const a = Input.axis();
      if (Math.abs(a.x) + Math.abs(a.y) > .1) {
        p1.position.x = clamp(p1.position.x + a.x * dt * 7.2, -TW / 2 + .3, TW / 2 - .3);
        p1.position.z = clamp(p1.position.z - a.y * dt * 4.5, 1.2, TD / 2 + .2);
      } else if (Input.pointer.moved || Input.pointer.down) {
        p1.position.x = clamp(Input.pointer.ndcX * (TW / 2), -TW / 2 + .3, TW / 2 - .3);
      }
      // Bot AI
      const targetX = clamp(bx, -TW / 2 + .35, TW / 2 - .35);
      p2.position.x += clamp(targetX - p2.position.x, -dt * 5.4, dt * 5.4);
    }

    vy += GRAV * dt;
    bx += vx * dt; by += vy * dt; bz += vz * dt;
    ball.position.set(bx, by, bz);

    // Table bounce
    if (by <= .12 && Math.abs(bx) <= TW / 2 && Math.abs(bz) <= TD / 2 && vy < 0) {
      by = .12; vy = Math.max(3.6, Math.abs(vy) * .88);
      Audio.sfx('tick', { vol: .25 });
    }

    // Paddle 1 hit
    if (vz > 0 && Math.abs(bz - p1.position.z) < .32 && Math.abs(bx - p1.position.x) < .65 && by < 1.35) {
      vz = -(5.8 + Math.min(3.0, elapsed * .04));
      vx = (bx - p1.position.x) * 4.8;
      vy = 3.6;
      shotsFired++;
      fx.burst(ball.position, 0x3ff6ff, 8); Audio.sfx('hit');
    }

    // Paddle 2 / Bot hit
    if (vz < 0 && Math.abs(bz - p2.position.z) < .32 && Math.abs(bx - p2.position.x) < .65 && by < 1.35) {
      vz = 5.8 + Math.min(3.0, elapsed * .04);
      vx = (bx - p2.position.x) * 4.5;
      vy = 3.6;
      fx.burst(ball.position, 0xff4fd8, 8); Audio.sfx('hit');
    }

    // Scoring
    if (bz > TD / 2 + 1.2 || by < -1.5 && bz > 0) {
      p2Score++; Audio.sfx('die');
      if (p2Score >= 7) { state = 'over'; ctx.gameOver(p1Score * 150); return; }
      serve(-1);
    } else if (bz < -TD / 2 - 1.2 || by < -1.5 && bz < 0) {
      p1Score++; Audio.sfx('power');
      if (p1Score >= 7) { state = 'over'; ctx.gameOver(p1Score * 200 + 400); return; }
      serve(1);
    }

    fx.update(dt, camera);
  }

  return { id, title: '3D PING PONG', scene, camera,
    start() { Save.countPlay(id); ctx.achieve(`${id}:play`); state = 'menu'; p1Score = p2Score = 0; serve(1); },
    update, render() {}, pause() { if (state === 'playing') state = 'paused'; }, resume() { if (state === 'paused') state = 'playing'; },
    restart() { state = 'playing'; p1Score = p2Score = 0; serve(1); },
    dispose() { window.removeEventListener('keydown', onKey); window.removeEventListener('keyup', onKey); ui.remove(); fx.dispose(); disposeTree(scene); },
    qa() { return { id, score: p1Score * 150, lives: 1, level: 1, state, mode, p1Score, p2Score, shotsFired, bullets: 0, player: p1.position.toArray(), elapsed }; },
  };
}

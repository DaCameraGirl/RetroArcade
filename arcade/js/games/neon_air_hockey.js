import * as THREE from 'three';
import { Input } from '../core/input.js';
import { Audio } from '../core/audio.js';
import { Save } from '../core/save.js';
import { Fx } from '../core/fx.js';
import { pbr, disposeTree } from '../core/assets.js';
import { createEquipmentAvatar, poseTableAvatar } from '../lobby/avatar.js';

const clamp = THREE.MathUtils.clamp;

const DIFFICULTIES = {
  easy:   { label: 'Easy',   maxPuck: 7.4,  baseHit: 3.6, botSpeed: 2.9, botReact: 0.24, botError: 0.34, winScore: 7 },
  medium: { label: 'Medium', maxPuck: 9.4,  baseHit: 4.5, botSpeed: 4.6, botReact: 0.13, botError: 0.16, winScore: 7 },
  hard:   { label: 'Hard',   maxPuck: 11.4, baseHit: 5.4, botSpeed: 6.5, botReact: 0.06, botError: 0.07, winScore: 7 },
  expert: { label: 'Expert', maxPuck: 13.4, baseHit: 6.2, botSpeed: 8.6, botReact: 0.02, botError: 0.02, winScore: 7 },
};

export function createNeonAirHockey(ctx) {
  const id = 'neon-air-hockey';
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#2a3232');
  scene.fog = new THREE.Fog('#2a3232', 14, 34);
  scene.add(new THREE.HemisphereLight(0xf7f4e8, 0x565c57, 1.85));
  const key = new THREE.DirectionalLight(0xffffff, 1.9);
  key.position.set(2.5, 11, 4.5);
  scene.add(key);

  const p1GlowLight = new THREE.PointLight(0xe9f3fa, .85, 5);
  p1GlowLight.position.set(0, 0.8, 3.4);
  scene.add(p1GlowLight);
  const p2GlowLight = new THREE.PointLight(0xffeedc, .85, 5);
  p2GlowLight.position.set(0, 0.8, -3.4);
  scene.add(p2GlowLight);

  const camera = new THREE.PerspectiveCamera(46, innerWidth / innerHeight, .1, 60);
  camera.position.set(2.05, 8.15, 6.55);
  camera.lookAt(0, -.13, .34);

  const W = 4.2, D = 7.4, GOAL_W = 1.5, PR = .19, MR = .29;
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(28, 28), pbr('carpet', { color: 0x64594d, repeat: 5, roughness: .88 }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -1.28;
  scene.add(floor);
  const deck = new THREE.Mesh(
    new THREE.BoxGeometry(W, .22, D),
    pbr('laminate', { color: 0x0d2240, roughness: .18, metalness: .15 })
  );
  deck.position.y = -.11;
  scene.add(deck);

  // Table markings & glowing goal creases
  const midLine = new THREE.Mesh(new THREE.BoxGeometry(W, .01, .06), new THREE.MeshBasicMaterial({ color: 0x3ff6ff }));
  midLine.position.y = .008;
  scene.add(midLine);
  const centerRing = new THREE.Mesh(new THREE.RingGeometry(.62, .68, 32), new THREE.MeshBasicMaterial({ color: 0xff4fd8, side: THREE.DoubleSide }));
  centerRing.rotation.x = -Math.PI / 2; centerRing.position.y = .009;
  scene.add(centerRing);

  const makeCrease = (z, col) => {
    const crease = new THREE.Mesh(
      new THREE.RingGeometry(GOAL_W * 0.48, GOAL_W * 0.54, 24, 1, 0, Math.PI),
      new THREE.MeshBasicMaterial({ color: col, side: THREE.DoubleSide, transparent: true, opacity: 0.78 })
    );
    crease.rotation.x = -Math.PI / 2;
    if (z < 0) crease.rotation.z = Math.PI;
    crease.position.set(0, 0.01, z);
    scene.add(crease);
    const goalGlow = new THREE.Mesh(
      new THREE.BoxGeometry(GOAL_W, 0.04, 0.14),
      new THREE.MeshBasicMaterial({ color: col, toneMapped: false })
    );
    goalGlow.position.set(0, 0.02, z + (z > 0 ? 0.08 : -0.08));
    scene.add(goalGlow);
    return goalGlow;
  };
  const p1GoalStrip = makeCrease(D / 2, 0x3ff6ff);
  const p2GoalStrip = makeCrease(-D / 2, 0xff4fd8);

  const railMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: .72, roughness: .22 });
  const railTrimMat = pbr("brushed", { color: 0xb1ad9f, metal: true, roughness: .34 });
  for (const [x, z, rw, rd] of [[-W / 2 - .12, 0, .24, D + .48], [W / 2 + .12, 0, .24, D + .48]]) {
    const r = new THREE.Mesh(new THREE.BoxGeometry(rw, .34, rd), railMat);
    r.position.set(x, .09, z);
    scene.add(r);
    const trim = new THREE.Mesh(new THREE.BoxGeometry(.04, .05, rd - .1), railTrimMat);
    trim.position.set(x > 0 ? x - .11 : x + .11, .26, z);
    scene.add(trim);
  }
  const endSeg = (W - GOAL_W) / 2;
  for (const sz of [-1, 1]) for (const sx of [-1, 1]) {
    const r = new THREE.Mesh(new THREE.BoxGeometry(endSeg, .34, .24), railMat);
    r.position.set(sx * (GOAL_W / 2 + endSeg / 2), .09, sz * (D / 2 + .12));
    scene.add(r);
  }

  // Puck + shadow + neon rim
  const puckGroup = new THREE.Group();
  const puckBody = new THREE.Mesh(
    new THREE.CylinderGeometry(PR, PR, .09, 24),
    new THREE.MeshStandardMaterial({ color: 0xffe448, emissive: 0x9a7b00, emissiveIntensity: 0.65, roughness: 0.2 })
  );
  puckBody.position.y = .05;
  puckGroup.add(puckBody);
  const puckRim = new THREE.Mesh(
    new THREE.TorusGeometry(PR * 0.85, 0.02, 8, 24),
    new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false })
  );
  puckRim.rotation.x = Math.PI / 2;
  puckRim.position.y = .095;
  puckGroup.add(puckRim);
  const puckShadow = new THREE.Mesh(
    new THREE.CircleGeometry(PR * 1.28, 20),
    new THREE.MeshBasicMaterial({ color: 0x020612, transparent: true, opacity: 0.55 })
  );
  puckShadow.rotation.x = -Math.PI / 2;
  puckShadow.position.y = 0.012;
  scene.add(puckShadow);
  scene.add(puckGroup);

  const makeMallet = col => {
    const g = new THREE.Group();
    const shadow = new THREE.Mesh(
      new THREE.CircleGeometry(MR * 1.18, 20),
      new THREE.MeshBasicMaterial({ color: 0x020612, transparent: true, opacity: 0.45 })
    );
    shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.011; g.add(shadow);
    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(MR, MR * 1.05, .13, 24),
      new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: .08, roughness: .48 })
    );
    base.position.y = .07; g.add(base);
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(MR * 0.72, 0.025, 8, 20),
      new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false })
    );
    ring.rotation.x = Math.PI / 2; ring.position.y = .136; g.add(ring);
    const knob = new THREE.Mesh(
      new THREE.CylinderGeometry(.095, .115, .17, 16),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: .2 })
    );
    knob.position.y = .2; g.add(knob);
    scene.add(g);
    return g;
  };
  const p1Mesh = makeMallet(0x3ff6ff);
  const p2Mesh = makeMallet(0xff4fd8);
  const playerFigure = createEquipmentAvatar(scene, Save.settings.avatar, 'Air Hockey player', 1.22);
  const opponentFigure = createEquipmentAvatar(scene, { gender: 'male', clothingColor: '#3c5260' }, 'Air Hockey opponent', 1.22);
  const malletGrip = new THREE.Vector3();

  const fx = new Fx(scene, ctx.renderer.preset.particles, 280);
  let mode = 'bot'; // 'bot' | '2p' | 'practice'
  let difficulty = 'easy'; // Default to Easy for comfortable recreational play
  let state = 'menu'; // 'menu' | 'playing' | 'goal' | 'paused' | 'over'
  let p1 = { x: 0, z: 2.5, vx: 0, vz: 0 }, p2 = { x: 0, z: -2.5, vx: 0, vz: 0 };
  let pk = { x: 0, z: 0, vx: 0, vz: 0 };
  let p1Goals = 0, p2Goals = 0, score = 0, lives = 5, shotsFired = 0, elapsed = 0;
  let goalTimer = 0, goalMsg = '', botClock = 0, botTargetX = 0, botTargetZ = -2.4;

  // Separate 2P key tracking so P1 (WASD/Mouse) and P2 (Arrows) don't collide
  const keys = new Set();
  const onKeyDown = e => keys.add(e.code);
  const onKeyUp = e => keys.delete(e.code);
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);

  const ui = document.createElement('div');
  ui.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:12;font-family:system-ui,sans-serif;color:#fff';
  document.body.appendChild(ui);

  function renderUI() {
    if (state === 'menu') {
      ui.style.pointerEvents = 'auto';
      ui.innerHTML = `<div style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center;padding:12px;background:rgba(6,4,18,.78);backdrop-filter:blur(6px)">
        <div style="max-width:460px;width:100%;max-height:90dvh;overflow-y:auto;-webkit-overflow-scrolling:touch;touch-action:pan-y;background:rgba(12,18,36,.96);border:2px solid #3ff6ff;border-radius:16px;padding:18px 20px;box-shadow:0 0 32px rgba(63,246,255,.28)">
          <div style="font-size:24px;font-weight:900;color:#3ff6ff;letter-spacing:1.2px">NEON AIR HOCKEY</div>
          <div style="font-size:12px;color:#94a3b8;margin-top:4px">Smooth puck physics · Easy default for casual play</div>
          <div style="margin-top:14px">
            <div style="font-size:12px;color:#cbd5e1;margin-bottom:6px">Difficulty:</div>
            <div style="display:flex;gap:6px;flex-wrap:wrap">
              ${['easy', 'medium', 'hard', 'expert'].map(d => `<button data-diff="${d}" style="flex:1;min-width:74px;padding:7px 8px;border-radius:8px;border:1px solid ${difficulty === d ? '#ffe448' : '#334155'};background:${difficulty === d ? '#ffe448' : '#1e293b'};color:${difficulty === d ? '#0f172a' : '#cbd5e1'};font-weight:800;font-size:12px;cursor:pointer">${DIFFICULTIES[d].label}</button>`).join('')}
            </div>
          </div>
          <div style="display:flex;gap:8px;margin-top:16px;flex-wrap:wrap">
            <button data-mode="bot" style="flex:1;min-width:120px;padding:11px;border-radius:10px;border:0;background:linear-gradient(90deg,#3ff6ff,#38bdf8);color:#04101d;font-weight:900;cursor:pointer">VS BOT</button>
            <button data-mode="2p" style="flex:1;min-width:120px;padding:11px;border-radius:10px;border:0;background:linear-gradient(90deg,#ff4fd8,#a855f7);color:#fff;font-weight:900;cursor:pointer">2-PLAYER</button>
            <button data-mode="practice" style="flex:1;min-width:120px;padding:11px;border-radius:10px;border:1px solid #59ff9f;background:rgba(89,255,159,.15);color:#59ff9f;font-weight:900;cursor:pointer">PRACTICE</button>
          </div>
          <div style="margin-top:12px;font-size:11px;color:#94a3b8;line-height:1.5">
            <b>P1:</b> Mouse or WASD (SPACE to dash)<br>
            <b>P2 (2-Player):</b> Arrow Keys (ENTER to dash)<br>
            <b>Practice:</b> Unlimited rallies to master bank shots
          </div>
        </div>
      </div>`;
      return;
    }
    ui.style.pointerEvents = 'none';
    ui.innerHTML = `
      <div class="game-top-bar" style="position:absolute;top:64px;left:50%;transform:translateX(-50%);max-width:calc(100vw - 24px);display:flex;gap:10px;flex-wrap:wrap;justify-content:center;align-items:center;background:rgba(8,14,28,.82);border:1px solid rgba(63,246,255,.38);border-radius:12px;padding:6px 14px;font-size:13px">
        <span style="color:#3ff6ff;font-weight:900">P1: ${p1Goals}</span>
        <span style="color:#94a3b8">vs</span>
        <span style="color:#ff4fd8;font-weight:900">${mode === 'practice' ? 'WALL' : (mode === '2p' ? 'P2' : 'BOT')}: ${p2Goals}</span>
        <span style="padding:2px 8px;border-radius:6px;background:#1e293b;color:#ffe448;font-size:11px;font-weight:800">${mode === 'practice' ? 'PRACTICE' : DIFFICULTIES[difficulty].label.toUpperCase()}</span>
        <button data-menu="1" style="pointer-events:auto;padding:3px 9px;border-radius:6px;border:1px solid #475569;background:#0f172a;color:#cbd5e1;font-size:11px;cursor:pointer">MODE</button>
      </div>
      ${state === 'goal' ? `<div style="position:absolute;top:40%;left:50%;transform:translate(-50%,-50%);background:rgba(8,14,32,.92);border:2px solid #ffe448;border-radius:14px;padding:14px 26px;text-align:center;box-shadow:0 0 30px rgba(255,228,72,.4)">
        <div style="font-size:28px;font-weight:900;color:#ffe448">${goalMsg}</div>
      </div>` : ''}
    `;
  }

  ui.addEventListener('click', e => {
    const d = e.target.closest('[data-diff]')?.dataset.diff;
    if (d && DIFFICULTIES[d]) { difficulty = d; renderUI(); return; }
    const m = e.target.closest('[data-mode]')?.dataset.mode;
    if (m) { mode = m; Input.clear(); reset(); state = 'playing'; renderUI(); return; }
    if (e.target.closest('[data-menu]')) { state = 'menu'; renderUI(); }
  });

  const raycaster = new THREE.Raycaster();
  const tablePlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const pointerWorld = new THREE.Vector3();

  function resetPuck(dir = 1) {
    pk.x = 0; pk.z = 0;
    const spd = DIFFICULTIES[difficulty].baseHit * 0.68;
    pk.vx = (Math.random() - .5) * 1.4;
    pk.vz = dir * spd;
  }

  function reset() {
    p1 = { x: 0, z: 2.5, vx: 0, vz: 0 };
    p2 = { x: 0, z: -2.5, vx: 0, vz: 0 };
    p1Goals = 0; p2Goals = 0; score = 0; lives = 5; shotsFired = 0; elapsed = 0;
    goalTimer = 0; goalMsg = '';
    p2Mesh.visible = mode !== 'practice';
    resetPuck(1);
    updateHUD();
  }

  function updateHUD() {
    const opp = mode === 'practice' ? 'WALL' : (mode === '2p' ? 'P2' : 'BOT');
    ctx.hud({
      score,
      lives: mode === 'practice' ? 5 : Math.max(0, 7 - p2Goals),
      level: `${mode === 'practice' ? 'PRACTICE' : DIFFICULTIES[difficulty].label.toUpperCase()} · ${p1Goals}-${p2Goals} ${opp}`,
      title: 'NEON AIR HOCKEY',
    });
  }

  function hitMallet(m, r, prof) {
    const dx = pk.x - m.x, dz = pk.z - m.z;
    const dist = Math.hypot(dx, dz);
    if (dist > 0 && dist < PR + r) {
      const nx = dx / dist, nz = dz / dist;
      pk.x = m.x + nx * (PR + r + .012);
      pk.z = m.z + nz * (PR + r + .012);
      const mvx = clamp(m.vx, -8.5, 8.5);
      const mvz = clamp(m.vz, -8.5, 8.5);
      const rel = Math.hypot(pk.vx - mvx * 0.55, pk.vz - mvz * 0.55);
      const speed = clamp(Math.max(prof.baseHit, rel * 0.92 + 1.4), prof.baseHit, prof.maxPuck);
      pk.vx = nx * speed + mvx * 0.22;
      pk.vz = nz * speed + mvz * 0.22;
      const total = Math.hypot(pk.vx, pk.vz);
      if (total > prof.maxPuck) {
        pk.vx = (pk.vx / total) * prof.maxPuck;
        pk.vz = (pk.vz / total) * prof.maxPuck;
      }
      shotsFired++;
      fx.burst(puckGroup.position, 0x3ff6ff, 8);
      Audio.sfx('hit', { vol: .4 });
    }
  }

  function update(dt) {
    if (state === 'menu' || state === 'paused' || state === 'over') return;
    dt = Math.min(dt, .04);
    elapsed += dt;

    if (state === 'goal') {
      goalTimer -= dt;
      p1GlowLight.intensity = 1.4 + Math.sin(elapsed * 20) * 0.8;
      p2GlowLight.intensity = 1.4 + Math.sin(elapsed * 20) * 0.8;
      fx.update(dt, camera);
      if (goalTimer <= 0) {
        p1GlowLight.intensity = 1.4;
        p2GlowLight.intensity = 1.4;
        state = 'playing';
        renderUI();
      }
      return;
    }

    const prof = DIFFICULTIES[difficulty];

    // P1 Control: smooth mouse raycast on table OR WASD (and Arrows if not in 2P)
    const ox = p1.x, oz = p1.z;
    if (Input.pointer.moved && mode !== '2p') {
      camera.updateMatrixWorld();
      raycaster.setFromCamera(new THREE.Vector2(Input.pointer.ndcX, Input.pointer.ndcY), camera);
      if (raycaster.ray.intersectPlane(tablePlane, pointerWorld)) {
        const tx = clamp(pointerWorld.x, -W / 2 + MR, W / 2 - MR);
        const tz = clamp(pointerWorld.z, .35, D / 2 - MR);
        const s = 1 - Math.exp(-dt * 24);
        p1.x += (tx - p1.x) * s;
        p1.z += (tz - p1.z) * s;
      }
    } else {
      let ax = 0, ay = 0;
      if (keys.has('KeyA') || (mode !== '2p' && keys.has('ArrowLeft'))) ax -= 1;
      if (keys.has('KeyD') || (mode !== '2p' && keys.has('ArrowRight'))) ax += 1;
      if (keys.has('KeyW') || (mode !== '2p' && keys.has('ArrowUp'))) ay += 1;
      if (keys.has('KeyS') || (mode !== '2p' && keys.has('ArrowDown'))) ay -= 1;
      const len = Math.hypot(ax, ay) || 1;
      if (ax || ay) {
        p1.x = clamp(p1.x + (ax / len) * dt * 6.8, -W / 2 + MR, W / 2 - MR);
        p1.z = clamp(p1.z - (ay / len) * dt * 6.8, .35, D / 2 - MR);
      }
    }
    if (Input.pressed('fire')) {
      p1.z = clamp(p1.z - .42, .35, D / 2 - MR);
      shotsFired++;
    }
    p1.vx = (p1.x - ox) / Math.max(.012, dt);
    p1.vz = (p1.z - oz) / Math.max(.012, dt);

    // P2 / Bot / Practice Control
    const bx0 = p2.x, bz0 = p2.z;
    if (mode === '2p') {
      let bx = 0, by = 0;
      if (keys.has('ArrowLeft') || keys.has('KeyJ')) bx -= 1;
      if (keys.has('ArrowRight') || keys.has('KeyL')) bx += 1;
      if (keys.has('ArrowUp') || keys.has('KeyI')) by += 1;
      if (keys.has('ArrowDown') || keys.has('KeyK')) by -= 1;
      const len = Math.hypot(bx, by) || 1;
      if (bx || by) {
        p2.x = clamp(p2.x + (bx / len) * dt * 6.8, -W / 2 + MR, W / 2 - MR);
        p2.z = clamp(p2.z - (by / len) * dt * 6.8, -D / 2 + MR, -.35);
      }
    } else if (mode === 'bot') {
      botClock -= dt;
      if (botClock <= 0) {
        botClock = prof.botReact;
        const err = (Math.random() - .5) * prof.botError;
        botTargetX = pk.z < 0 ? clamp(pk.x + err, -W / 2 + MR, W / 2 - MR) : clamp(pk.x * .35 + err * .5, -1.1, 1.1);
        botTargetZ = pk.z < -.35 ? clamp(pk.z - .22, -D / 2 + MR, -.45) : -2.65;
      }
      p2.x += clamp(botTargetX - p2.x, -prof.botSpeed * dt, prof.botSpeed * dt);
      p2.z += clamp(botTargetZ - p2.z, -prof.botSpeed * 0.85 * dt, prof.botSpeed * 0.85 * dt);
    }
    p2.vx = (p2.x - bx0) / Math.max(.012, dt);
    p2.vz = (p2.z - bz0) / Math.max(.012, dt);

    // Sub-stepped puck physics for accurate collisions
    const SUB = 3;
    const sdt = dt / SUB;
    for (let s = 0; s < SUB; s++) {
      pk.x += pk.vx * sdt;
      pk.z += pk.vz * sdt;
      pk.vx *= Math.pow(.88, sdt);
      pk.vz *= Math.pow(.88, sdt);

      if (pk.x < -W / 2 + PR) { pk.x = -W / 2 + PR; pk.vx = Math.abs(pk.vx) * .92; Audio.sfx('blip'); }
      if (pk.x > W / 2 - PR) { pk.x = W / 2 - PR; pk.vx = -Math.abs(pk.vx) * .92; Audio.sfx('blip'); }

      if (pk.z < -D / 2 + PR) {
        if (mode !== 'practice' && Math.abs(pk.x) < GOAL_W / 2) {
          p1Goals++; score += 300;
          fx.burst(puckGroup.position, 0xffe448, 26);
          Audio.sfx('cheer');
          updateHUD();
          if (p1Goals >= prof.winScore) {
            state = 'over';
            ctx.achieve(`${id}:win`);
            ctx.gameOver(score + (difficulty === 'expert' ? 800 : difficulty === 'hard' ? 500 : 300));
            return;
          }
          state = 'goal'; goalTimer = 1.1; goalMsg = 'P1 SCORES! +300';
          resetPuck(1);
          renderUI();
          break;
        } else {
          pk.z = -D / 2 + PR;
          pk.vz = Math.abs(pk.vz) * .92;
          if (mode === 'practice') { score += 10; updateHUD(); Audio.sfx('blip'); }
        }
      } else if (pk.z > D / 2 - PR) {
        if (Math.abs(pk.x) < GOAL_W / 2) {
          if (mode === 'practice') {
            resetPuck(1);
          } else {
            p2Goals++; lives = Math.max(0, prof.winScore - p2Goals);
            fx.burst(puckGroup.position, 0xff4fd8, 22);
            Audio.sfx('die');
            updateHUD();
            if (p2Goals >= prof.winScore) {
              state = 'over';
              ctx.gameOver(score);
              return;
            }
            state = 'goal'; goalTimer = 1.1; goalMsg = mode === '2p' ? 'P2 SCORES!' : 'BOT SCORES!';
            resetPuck(-1);
            renderUI();
            break;
          }
        } else {
          pk.z = D / 2 - PR;
          pk.vz = -Math.abs(pk.vz) * .92;
        }
      }

      hitMallet(p1, MR, prof);
      if (mode !== 'practice') hitMallet(p2, MR, prof);
    }

    p1GoalStrip.scale.y = 1 + Math.sin(elapsed * 4) * 0.15;
    p2GoalStrip.scale.y = 1 + Math.cos(elapsed * 4) * 0.15;
    p1Mesh.position.set(p1.x, 0, p1.z);
    poseTableAvatar(playerFigure, malletGrip.set(p1.x, .23, p1.z), -1.28, D / 2 + .16);
    if (mode === 'practice') opponentFigure.hide();
    else poseTableAvatar(opponentFigure, malletGrip.set(p2.x, .23, p2.z), -1.28, D / 2 + .16, -1);
    p2Mesh.position.set(p2.x, 0, p2.z);
    puckGroup.position.set(pk.x, 0, pk.z);
    puckShadow.position.set(pk.x + 0.04, 0.012, pk.z + 0.04);
    fx.update(dt, camera);
  }

  return {
    id, title: 'NEON AIR HOCKEY', scene, camera,
    start() { Save.countPlay(id); ctx.achieve(`${id}:play`); reset(); state = 'menu'; renderUI(); },
    update, render() {},
    pause() { if (state === 'playing' || state === 'goal') state = 'paused'; },
    resume() { if (state === 'paused') state = 'playing'; },
    restart() { reset(); state = 'playing'; renderUI(); },
    dispose() {
      playerFigure.dispose();
      opponentFigure.dispose();
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      ui.remove();
      fx.dispose();
      disposeTree(scene);
    },
    qa() {
      return {
        id, state, mode, difficulty, score, lives, level: p1Goals + 1,
        p1Goals, p2Goals, puckSpeed: Math.hypot(pk.vx, pk.vz),
        shotsFired, bullets: 0, player: [p1.x, 0, p1.z], elapsed,
      };
    },
  };
}

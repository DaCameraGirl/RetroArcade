import * as THREE from 'three';
import { Input } from '../core/input.js';
import { Audio } from '../core/audio.js';
import { Save } from '../core/save.js';
import { Fx, glowSprite } from '../core/fx.js';
import { pbr, canvasTexture, disposeTree } from '../core/assets.js';
import { loadCustomAvatar } from '../lobby/avatar.js';

const clamp = THREE.MathUtils.clamp;
const SHOT_FLIGHT_TIME = 1.5;

function basketballTexture() {
  return canvasTexture(256, 256, (g, w, h) => {
    g.fillStyle = '#e26318';
    g.fillRect(0, 0, w, h);
    g.strokeStyle = '#1f140e';
    g.lineWidth = 6;
    g.beginPath();
    g.moveTo(0, h / 2); g.lineTo(w, h / 2);
    g.moveTo(w / 2, 0); g.lineTo(w / 2, h);
    g.stroke();
    g.beginPath(); g.arc(w * 0.15, h / 2, w * 0.32, -Math.PI * 0.45, Math.PI * 0.45); g.stroke();
    g.beginPath(); g.arc(w * 0.85, h / 2, w * 0.32, Math.PI * 0.55, Math.PI * 1.45); g.stroke();
  });
}

function courtTexture() {
  return canvasTexture(1024, 1024, (g, w, h) => {
    g.fillStyle = '#b9773d';
    g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 32) {
      g.fillStyle = y % 64 === 0 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.035)';
      g.fillRect(0, y, w, 32);
    }
    // Painted key
    g.fillStyle = '#183059';
    g.fillRect(w * 0.34, h * 0.04, w * 0.32, h * 0.44);
    g.strokeStyle = '#f8fafc';
    g.lineWidth = 8;
    g.strokeRect(w * 0.05, h * 0.04, w * 0.9, h * 0.92);
    g.strokeRect(w * 0.34, h * 0.04, w * 0.32, h * 0.44);
    // Free throw circle
    g.beginPath(); g.arc(w * 0.5, h * 0.48, w * 0.16, 0, Math.PI * 2); g.stroke();
    // 3-point arc
    g.strokeStyle = '#c9ab6e';
    g.lineWidth = 10;
    g.beginPath(); g.arc(w * 0.5, h * 0.14, w * 0.39, 0.15, Math.PI - 0.15); g.stroke();
  });
}

export function createNeonHoops(ctx) {
  const id = 'neon-hoops';
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#242526');
  scene.fog = new THREE.Fog('#242526', 18, 48);
  scene.add(new THREE.HemisphereLight(0xfff0dc, 0x4a4644, 1.72));
  const spot = new THREE.DirectionalLight(0xfff5e0, 2.2);
  spot.position.set(4, 12, 6);
  scene.add(spot);

  const camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.1, 80);
  camera.position.set(0, 2.35, 5.8);
  camera.lookAt(0, 2.4, -5.8);

  const fx = new Fx(scene, ctx.renderer.preset.particles, 320);

  // Arena floor & court
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(16, 18),
    new THREE.MeshStandardMaterial({ map: courtTexture(), roughness: 0.38, metalness: 0.06 })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.z = -1.5;
  scene.add(floor);

  // Stadium backdrop, bleachers & overhead lights
  const backWall = new THREE.Mesh(new THREE.BoxGeometry(22, 9, 0.4), pbr('bricks', { color: 0x151e36 }));
  backWall.position.set(0, 4.5, -9.8);
  scene.add(backWall);
  for (const sx of [-1, 1]) {
    const bleacher = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.4, 16), new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.7 }));
    bleacher.position.set(sx * 9.2, 0.7, -1.5);
    scene.add(bleacher);
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 16), new THREE.MeshStandardMaterial({ color: 0x777269, metalness: .59, roughness: .33 }));
    rail.position.set(sx * 8.1, 1.45, -1.5);
    scene.add(rail);
  }
  for (let i = -1; i <= 1; i++) {
    const bank = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.18, 0.7), new THREE.MeshBasicMaterial({ color: 0xf8fafc }));
    bank.position.set(i * 4.5, 7.6, -4.0);
    scene.add(bank);
    const gl = glowSprite('#8fb3d9', 2.4, 0.18);
    gl.position.set(i * 4.5, 7.4, -4.0);
    scene.add(gl);
  }

  // 3D Basketball Players on court (shooter + animated defenders)
  loadCustomAvatar(Save.settings.avatar).then(av => {
    av.root.position.set(-1.35, 0, 1.3);
    av.root.rotation.y = Math.PI - 0.18;
    scene.add(av.root);
  }).catch(() => {});
  loadCustomAvatar({ gender: 'male', outfit: 'sport', clothingColor: '#b8953f', hairStyle: 'short' }).then(def => {
    def.root.position.set(1.65, 0, -4.1);
    def.root.rotation.y = 0.25;
    scene.add(def.root);
  }).catch(() => {});

  // Hoop assembly (moveable in Hard mode)
  const hoopGroup = new THREE.Group();
  hoopGroup.position.set(0, 0, -6.4);
  scene.add(hoopGroup);

  const stanchion = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 3.6, 12), new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.75, roughness: 0.3 }));
  stanchion.position.set(0, 1.8, -0.95);
  hoopGroup.add(stanchion);
  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 0.95), new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.75 }));
  arm.position.set(0, 3.35, -0.5);
  hoopGroup.add(arm);

  const backboard = new THREE.Mesh(
    new THREE.BoxGeometry(2.2, 1.35, 0.08),
    new THREE.MeshPhysicalMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.58, roughness: 0.08, clearcoat: 1 })
  );
  backboard.position.set(0, 3.42, 0);
  hoopGroup.add(backboard);
  const boardFrame = new THREE.Mesh(
    new THREE.BoxGeometry(2.26, 1.41, 0.04),
    new THREE.MeshBasicMaterial({ color: 0x8fb3d9, wireframe: true })
  );
  boardFrame.position.set(0, 3.42, 0);
  hoopGroup.add(boardFrame);
  const shooterBox = new THREE.Mesh(
    new THREE.BoxGeometry(0.68, 0.52, 0.09),
    new THREE.MeshBasicMaterial({ color: 0xf3efe7, wireframe: true })
  );
  shooterBox.position.set(0, 3.24, 0.01);
  hoopGroup.add(shooterBox);

  const RIM_R = 0.34;
  const RIM_Y = 3.05;
  const RIM_Z_LOCAL = 0.44;
  const rimMesh = new THREE.Mesh(
    new THREE.TorusGeometry(RIM_R, 0.032, 10, 28),
    new THREE.MeshStandardMaterial({ color: 0xff5a1f, emissive: 0xff3300, emissiveIntensity: 0.35, metalness: 0.6, roughness: 0.25 })
  );
  rimMesh.rotation.x = Math.PI / 2;
  rimMesh.position.set(0, RIM_Y, RIM_Z_LOCAL);
  hoopGroup.add(rimMesh);

  // Animated net
  const netGroup = new THREE.Group();
  netGroup.position.set(0, RIM_Y, RIM_Z_LOCAL);
  hoopGroup.add(netGroup);
  const netMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc, transparent: true, opacity: 0.8 });
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const strand = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.008, 0.46, 5), netMat);
    strand.position.set(Math.cos(a) * (RIM_R * 0.82), -0.23, Math.sin(a) * (RIM_R * 0.82));
    strand.rotation.z = Math.cos(a) * 0.16;
    strand.rotation.x = -Math.sin(a) * 0.16;
    netGroup.add(strand);
  }

  // Basketball & shadow
  const BALL_R = 0.16;
  const ball = new THREE.Mesh(
    new THREE.SphereGeometry(BALL_R, 20, 16),
    new THREE.MeshStandardMaterial({ map: basketballTexture(), roughness: 0.55 })
  );
  scene.add(ball);
  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.22, 16),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.4 })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.02;
  scene.add(shadow);

  // Trajectory preview dots
  const dots = [];
  for (let i = 0; i < 14; i++) {
    const d = new THREE.Mesh(new THREE.SphereGeometry(0.035, 6, 6), new THREE.MeshBasicMaterial({ color: 0xd8bd72, transparent: true, opacity: 0.7 - i * 0.04 }));
    d.visible = false;
    scene.add(d);
    dots.push(d);
  }

  // Interactive UI overlay (Mode, Difficulty, Power Meter, Tutorial)
  const ui = document.createElement('div');
  ui.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:20;font-family:system-ui,sans-serif;color:#fff';
  ui.innerHTML = `
    <div id="nh-bar" class="game-top-bar" style="position:fixed;top:56px;left:50%;transform:translateX(-50%);display:flex;gap:6px;flex-wrap:wrap;justify-content:center;max-width:calc(100vw - 24px);pointer-events:auto;background:rgba(10,14,28,.88);padding:6px 10px;border-radius:12px;border:1px solid rgba(255,122,47,.45);align-items:center;font-size:12px">
      <button data-nh="mode:arcade" style="background:#c9ab6e;color:#080c18;border:none;border-radius:6px;padding:6px 9px;min-height:34px;font-weight:800;cursor:pointer">TIMED 60s</button>
      <button data-nh="mode:3pt" style="background:#1e293b;color:#fff;border:none;border-radius:6px;padding:6px 9px;min-height:34px;font-weight:700;cursor:pointer">3-PT CONTEST</button>
      <button data-nh="mode:practice" style="background:#1e293b;color:#fff;border:none;border-radius:6px;padding:6px 9px;min-height:34px;font-weight:700;cursor:pointer">PRACTICE</button>
      <span style="opacity:.4">|</span>
      <button data-nh="diff" style="background:#0f172a;color:#8fb3d9;border:1px solid #8fb3d9;border-radius:6px;padding:6px 9px;min-height:34px;font-weight:700;cursor:pointer">DIFF: EASY</button>
    </div>
    <div id="nh-callout" style="position:fixed;top:116px;left:50%;transform:translateX(-50%);max-width:calc(100vw - 24px);text-align:center;font-size:22px;font-weight:900;color:#d8bd72;text-shadow:0 2px 12px rgba(0,0,0,.9);opacity:0;transition:opacity .2s"></div>
    <div id="nh-tut" class="game-tut-bar" style="position:fixed;bottom:112px;left:50%;transform:translateX(-50%);max-width:calc(100vw - 24px);text-align:center;background:rgba(8,12,26,.9);border:1px solid #8fb3d9;border-radius:10px;padding:8px 14px;font-size:13px;color:#e2e8f0">
      Aim with <b>A/D</b> or <b>Mouse</b> · Hold & Release <b>Space / Click</b> near the green zone to drain shots!
    </div>
    <div class="game-power-bar" style="position:fixed;bottom:68px;left:50%;transform:translateX(-50%);width:min(260px,calc(100vw - 32px));height:18px;background:rgba(8,12,24,.9);border:2px solid #475569;border-radius:10px;overflow:hidden">
    <div style="position:absolute;left:60%;width:16%;top:0;bottom:0;background:rgba(57,255,154,.38);border-left:2px solid #6fae8c;border-right:2px solid #6fae8c"></div>
      <div id="nh-power" style="height:100%;width:0%;background:linear-gradient(90deg,#8fb3d9,#6fae8c,#d8bd72,#ff3b52);transition:width .03s linear"></div>
    </div>
  `;
  document.body.appendChild(ui);

  let mode = 'arcade', difficulty = 'easy';
  let score = 0, made = 0, shotsFired = 0, streak = 0, bestStreak = 0;
  let timer = 60, ballsLeft = 15, elapsed = 0, calloutTimer = 0, netPulse = 0;
  let aimX = 0, shooterX = 0, power = 0, charging = false, powerDir = 1, wasDown = false;
  let inFlight = false, hitRim = false, hitBoard = false, scoredThisShot = false;
  const vel = new THREE.Vector3();
  const startPos = new THREE.Vector3(0, 1.35, 3.2);

  function setCallout(text, color = '#d8bd72') {
    const el = ui.querySelector('#nh-callout');
    if (!el) return;
    el.textContent = text;
    el.style.color = color;
    el.style.opacity = '1';
    calloutTimer = 1.35;
  }

  function resetBall() {
    inFlight = false;
    hitRim = false;
    hitBoard = false;
    scoredThisShot = false;
    if (mode === '3pt') {
      const rackIdx = Math.floor((15 - ballsLeft) / 3);
      shooterX = [-3.2, -1.6, 0, 1.6, 3.2][clamp(rackIdx, 0, 4)];
      startPos.set(shooterX, 1.35, 3.2 - Math.abs(shooterX) * 0.25);
    } else {
      shooterX = 0;
      startPos.set(0, 1.35, 2.4);
    }
    ball.position.copy(startPos);
    vel.set(0, 0, 0);
  }

  function syncModeButtons() {
    ui.querySelectorAll('[data-nh^="mode:"]').forEach(b => {
      const m = b.dataset.nh.split(':')[1];
      b.style.background = m === mode ? '#c9ab6e' : '#1e293b';
      b.style.color = m === mode ? '#080c18' : '#fff';
    });
    const dBtn = ui.querySelector('[data-nh="diff"]');
    if (dBtn) dBtn.textContent = `DIFF: ${difficulty.toUpperCase()}`;
  }

  function startSession() {
    score = 0; made = 0; shotsFired = 0; streak = 0; bestStreak = 0;
    timer = 60; ballsLeft = 15; power = 0; charging = false;
    hoopGroup.position.x = 0;
    resetBall();
    syncModeButtons();
  }

  ui.addEventListener('click', e => {
    const btn = e.target.closest('[data-nh]');
    if (!btn) return;
    e.stopPropagation();
    const act = btn.dataset.nh;
    if (act.startsWith('mode:')) {
      mode = act.split(':')[1];
      startSession();
      Audio.sfx('select');
    } else if (act === 'diff') {
      difficulty = difficulty === 'easy' ? 'medium' : difficulty === 'medium' ? 'hard' : 'easy';
      syncModeButtons();
      Audio.sfx('select');
    }
  });

  function launchShot() {
    if (inFlight) return;
    inFlight = true;
    shotsFired++;
    hitRim = false;
    hitBoard = false;
    scoredThisShot = false;
    const tut = ui.querySelector('#nh-tut');
    if (tut) tut.style.display = 'none';

    const rimWorld = new THREE.Vector3(hoopGroup.position.x, RIM_Y, hoopGroup.position.z + RIM_Z_LOCAL);
    const dx = (rimWorld.x + aimX * 1.15) - startPos.x;
    const dz = rimWorld.z - startPos.z;
    const flightT = SHOT_FLIGHT_TIME;
    const powerError = power - 0.68;
    const launchY = (rimWorld.y - startPos.y + 0.5 * 9.8 * flightT * flightT) / flightT;
    vel.set(dx / flightT, launchY + powerError * 2.4, (dz / flightT) * (1 + powerError * 0.1));
    Audio.sfx('shoot');
    if (mode === '3pt') ballsLeft--;
  }

  function updateHud() {
    const status = mode === 'arcade' ? `${Math.ceil(timer)}s` : mode === '3pt' ? `${ballsLeft} BALLS` : 'PRACTICE';
    ctx.hud({
      score,
      level: streak >= 3 ? `FIRE ×${Math.min(5, streak)}` : difficulty.toUpperCase(),
      lives: status,
      extra: `${made}/${shotsFired} MADE`,
    });
  }

  return {
    id, scene, camera,
    start() { startSession(); updateHud(); },
    pause() {},
    resume() {},
    restart() { startSession(); updateHud(); },
    dispose() { ui.remove(); disposeTree(scene); },
    qa: () => ({
      id, score, level: 1, lives: mode === 'arcade' ? Math.ceil(timer) : ballsLeft,
      shotsFired, made, streak, bestStreak, mode, difficulty, power, inFlight,
      ball: ball.position.toArray(), callout: ui.querySelector('#nh-callout')?.textContent || '',
    }),
    update(dt) {
      elapsed += dt;
      if (calloutTimer > 0) {
        calloutTimer -= dt;
        if (calloutTimer <= 0) {
          const el = ui.querySelector('#nh-callout');
          if (el) el.style.opacity = '0';
        }
      }
      if (netPulse > 0) {
        netPulse = Math.max(0, netPulse - dt * 3);
        netGroup.scale.set(1 + Math.sin(netPulse * 14) * 0.15, 1 - netPulse * 0.15, 1 + Math.sin(netPulse * 14) * 0.15);
      }

      if (difficulty === 'hard' && mode !== 'practice') {
        hoopGroup.position.x = Math.sin(elapsed * 1.45) * 1.4;
      } else if (difficulty === 'medium' && mode === 'arcade') {
        hoopGroup.position.x = Math.sin(elapsed * 0.8) * 0.65;
      } else {
        hoopGroup.position.x = 0;
      }

      if (mode === 'arcade') {
        timer -= dt;
        if (timer <= 0) {
          timer = 0;
          updateHud();
          ctx.gameOver(score);
          return;
        }
      }

      // Aiming & power charge
      const moveX = Input.axis().x;
      if (Math.abs(moveX) > 0.05) aimX = clamp(aimX + moveX * dt * 1.6, -1, 1);
      else if (Math.abs(Input.look.dx) > 0) aimX = clamp(aimX + Input.look.dx * 0.002, -1, 1);

      const fireHeld = Input.down('fire') || Input.pointer.down;
      if (!inFlight) {
        if (fireHeld) {
          charging = true;
          const spd = difficulty === 'easy' ? 0.95 : difficulty === 'medium' ? 1.25 : 1.55;
          power += powerDir * dt * spd;
          if (power >= 1) { power = 1; powerDir = -1; }
          if (power <= 0) { power = 0; powerDir = 1; }
        } else if (charging && wasDown) {
          charging = false;
          launchShot();
          power = 0;
          powerDir = 1;
        }
        // Preview arc
        const rimWorld = new THREE.Vector3(hoopGroup.position.x, RIM_Y, hoopGroup.position.z + RIM_Z_LOCAL);
        const previewPower = charging ? power : 0.68;
        const powerError = previewPower - 0.68;
        const launchY = (rimWorld.y - startPos.y + 0.5 * 9.8 * SHOT_FLIGHT_TIME * SHOT_FLIGHT_TIME) / SHOT_FLIGHT_TIME;
        const pVel = new THREE.Vector3(
          ((rimWorld.x + aimX * 1.15) - startPos.x) / SHOT_FLIGHT_TIME,
          launchY + powerError * 2.4,
          ((rimWorld.z - startPos.z) / SHOT_FLIGHT_TIME) * (1 + powerError * 0.1)
        );
        for (let i = 0; i < dots.length; i++) {
          const t = (i + 1) * 0.065;
          dots[i].visible = true;
          dots[i].position.set(
            startPos.x + pVel.x * t,
            startPos.y + pVel.y * t - 0.5 * 9.8 * t * t,
            startPos.z + pVel.z * t
          );
        }
      } else {
        dots.forEach(d => { d.visible = false; });
        const prevX = ball.position.x, prevY = ball.position.y, prevZ = ball.position.z;
        ball.position.x += vel.x * dt;
        ball.position.y += vel.y * dt - 0.5 * 9.8 * dt * dt;
        ball.position.z += vel.z * dt;
        vel.y -= 9.8 * dt;
        ball.rotation.x -= dt * 9;

        const rx = hoopGroup.position.x;
        const rz = hoopGroup.position.z + RIM_Z_LOCAL;
        const rimTolerance = difficulty === 'easy' ? 0.06 : 0.02;
        const crossedRim = prevY >= RIM_Y && ball.position.y < RIM_Y && vel.y < 0;
        const crossingT = crossedRim ? clamp((prevY - RIM_Y) / (prevY - ball.position.y), 0, 1) : 0;
        const crossingX = prevX + (ball.position.x - prevX) * crossingT;
        const crossingZ = prevZ + (ball.position.z - prevZ) * crossingT;
        const crossingDist = Math.hypot(crossingX - rx, crossingZ - rz);
        const scoreRadius = RIM_R - BALL_R * 0.55 + rimTolerance;

        if (!scoredThisShot && crossedRim && crossingDist < scoreRadius) {
          scoredThisShot = true;
          made++;
          streak++;
          bestStreak = Math.max(bestStreak, streak);
          netPulse = 1;
          const swish = !hitRim && !hitBoard;
          const basePts = mode === '3pt' ? 300 : 200;
          const mult = Math.min(5, streak);
          const pts = (basePts + (swish ? 75 : 0)) * mult;
          score += pts;
          if (score >= 1500) ctx.achieve('neon-hoops:score');
          if (streak >= 5) ctx.achieve('neon-hoops:streak');
          Audio.sfx('cheer');
          fx.burst(new THREE.Vector3(rx, RIM_Y, rz), swish ? 0x6fae8c : 0xc9ab6e, 22);
          setCallout(swish ? `SWISH! +${pts}` : hitBoard ? `BANK SHOT! +${pts}` : `SCORE! +${pts}`, swish ? '#6fae8c' : '#d8bd72');
        }

        // Backboard collision
        const bz = hoopGroup.position.z + 0.06;
        if (!scoredThisShot && ball.position.z - BALL_R < bz && ball.position.z > hoopGroup.position.z - 0.3 &&
            Math.abs(ball.position.x - hoopGroup.position.x) < 1.15 &&
            ball.position.y > 2.75 && ball.position.y < 4.15 && vel.z < 0) {
          vel.z = -vel.z * 0.58;
          ball.position.z = bz + BALL_R;
          hitBoard = true;
          Audio.sfx('hit');
        }

        const horizDist = Math.hypot(ball.position.x - rx, ball.position.z - rz);
        if (!scoredThisShot && Math.abs(ball.position.y - RIM_Y) < BALL_R + 0.05 &&
            horizDist > RIM_R - BALL_R * 0.55 && horizDist < RIM_R + BALL_R + 0.04) {
          const nx = (ball.position.x - rx) / (horizDist || 1);
          const nz = (ball.position.z - rz) / (horizDist || 1);
          vel.x = vel.x * -0.45 + nx * 1.4;
          vel.z = vel.z * -0.45 + nz * 1.4;
          vel.y = Math.abs(vel.y) * 0.45 + 1.1;
          hitRim = true;
          Audio.sfx('hit');
        }

        // Floor bounce / reset
        if (ball.position.y < BALL_R) {
          ball.position.y = BALL_R;
          vel.y = Math.abs(vel.y) * 0.55;
          if (!scoredThisShot && vel.y < 1.2) {
            streak = 0;
            setCallout('MISSED', '#94a3b8');
          }
          if (vel.y < 1.05 || ball.position.z < -8.5 || ball.position.z > 6.5) {
            if (mode === '3pt' && ballsLeft <= 0) {
              updateHud();
              ctx.gameOver(score);
              return;
            }
            resetBall();
          }
        } else if (ball.position.z < -9.5 || ball.position.z > 7.5) {
          if (!scoredThisShot) streak = 0;
          if (mode === '3pt' && ballsLeft <= 0) {
            updateHud();
            ctx.gameOver(score);
            return;
          }
          resetBall();
        }
      }

      wasDown = fireHeld;
      const pEl = ui.querySelector('#nh-power');
      if (pEl) pEl.style.width = `${Math.round(power * 100)}%`;

      shadow.position.set(ball.position.x, 0.02, ball.position.z);
      const sScale = clamp(1 - ball.position.y * 0.12, 0.35, 1);
      shadow.scale.setScalar(sScale);
      fx.update(dt);
      updateHud();
    },
  };
}

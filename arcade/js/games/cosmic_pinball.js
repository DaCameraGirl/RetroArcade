import * as THREE from 'three';
import { Input } from '../core/input.js';
import { Audio } from '../core/audio.js';
import { Save } from '../core/save.js';
import { Fx } from '../core/fx.js';
import { pbr, canvasTexture, disposeTree } from '../core/assets.js';

const clamp = THREE.MathUtils.clamp;

function closestPointOnSegment(px, pz, ax, az, bx, bz) {
  const abx = bx - ax, abz = bz - az;
  const lenSq = abx * abx + abz * abz || 1;
  const t = clamp(((px - ax) * abx + (pz - az) * abz) / lenSq, 0, 1);
  return { x: ax + abx * t, z: az + abz * t, t };
}

export function createCosmicPinball(ctx) {
  const id = 'cosmic-pinball';
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#58483d');
  scene.add(new THREE.HemisphereLight(0xffeed7, 0x3b3333, 2.25));
  const key = new THREE.DirectionalLight(0xffe5c4, 2.2);
  key.position.set(2, 11, 5);
  scene.add(key);

  const camera = new THREE.PerspectiveCamera(46, innerWidth / innerHeight, 0.1, 60);
  camera.userData.customFit = true;
  function layoutCamera(width = innerWidth, height = innerHeight) {
    camera.aspect = width / height;
    if (camera.aspect < 0.75) {
      camera.position.set(0, 14.3, 1.8);
      camera.lookAt(0, 0, 0.3);
    } else {
      camera.position.set(0, 8.6, 6.4);
      camera.lookAt(0, 0, 0.2);
    }
    camera.updateProjectionMatrix();
  }
  layoutCamera();
  const removeResizeListener = ctx.renderer.onResize?.(layoutCamera);

  const W = 4.6, D = 8.0, BR = 0.15;
  const PLAY_RIGHT = 1.85; // Divider between main field and plunger lane (1.85..2.30)

  const floor = new THREE.Mesh(new THREE.PlaneGeometry(20, 24), pbr('carpet', { color: 0x625348, repeat: 3, roughness: 0.9 }));
  floor.rotation.x = -Math.PI / 2; floor.position.y = -1.15; scene.add(floor);
  const cabinet = new THREE.Mesh(new THREE.BoxGeometry(W + 0.65, 0.9, D + 0.65), pbr('wood', { color: 0x563b2e, roughness: 0.44 }));
  cabinet.position.y = -0.55; scene.add(cabinet);
  const playfieldArt = canvasTexture(512, 1024, (g, w, h) => {
    const space = g.createLinearGradient(0, 0, w, h);
    space.addColorStop(0, '#0b1328'); space.addColorStop(.5, '#26304e'); space.addColorStop(1, '#141026');
    g.fillStyle = space; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 340; i++) {
      const x = (i * 137.508 + 41) % w, y = (i * 79.137 + 113) % h;
      g.fillStyle = i % 8 === 0 ? '#d7c6a6' : '#9eb3d0';
      g.globalAlpha = i % 7 === 0 ? .85 : .38;
      g.beginPath(); g.arc(x, y, i % 9 === 0 ? 1.3 : .6, 0, Math.PI * 2); g.fill();
    }
    g.globalAlpha = .6;
    g.strokeStyle = '#c4a775'; g.lineWidth = 2;
    for (const [cx, cy, rx, ry] of [[w*.47,h*.42,190,280],[w*.47,h*.42,130,205],[w*.47,h*.42,70,115]]) {
      g.beginPath(); g.ellipse(cx, cy, rx, ry, -.24, 0, Math.PI * 2); g.stroke();
    }
    g.globalAlpha = 1;
    const planet = g.createRadialGradient(w*.72,h*.55,3,w*.72,h*.55,55);
    planet.addColorStop(0, '#ffddb0'); planet.addColorStop(.7, '#9b674b'); planet.addColorStop(1, '#442c37');
    g.fillStyle = planet; g.beginPath(); g.arc(w*.72,h*.55,55,0,Math.PI*2); g.fill();
  });

  const board = new THREE.Mesh(
    new THREE.BoxGeometry(W, 0.2, D),
    new THREE.MeshStandardMaterial({ map: playfieldArt, roughness: 0.35, metalness: 0.12 })
  );
  board.position.y = -0.1;
  scene.add(board);

  const railMat = pbr('wood', { color: 0x563b2e, roughness: 0.4 });
  const guideMat = new THREE.MeshStandardMaterial({ color: 0x9ea4a7, roughness: 0.28, metalness: 0.78 });

  // Outer cabinet walls
  for (const [x, z, rw, rd] of [
    [-W / 2 - 0.12, 0, 0.24, D + 0.4],
    [W / 2 + 0.12, 0, 0.24, D + 0.4],
    [0, -D / 2 - 0.12, W + 0.48, 0.24],
    [0, D / 2 + 0.12, W + 0.48, 0.24],
  ]) {
    const r = new THREE.Mesh(new THREE.BoxGeometry(rw, 0.36, rd), railMat);
    r.position.set(x, 0.08, z);
    scene.add(r);
  }

  // Plunger lane divider wall (stops at z = -2.2 so launched ball enters top arch)
  const divWall = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.3, 5.8), guideMat);
  divWall.position.set(PLAY_RIGHT, 0.08, 1.0);
  scene.add(divWall);

  // Curved top arch guide segments (funneling plunger shots into top lanes)
  const WALL_SEGS = [
    // Upper-right arch (from plunger lane around top)
    { ax: 2.28, az: -2.4, bx: 1.95, bz: -3.55, bounce: 0.85 },
    { ax: 1.95, az: -3.55, bx: 1.15, bz: -3.95, bounce: 0.85 },
    { ax: -2.28, az: -2.6, bx: -1.75, bz: -3.75, bounce: 0.85 },
    { ax: -1.75, az: -3.75, bx: -1.0, bz: -3.95, bounce: 0.85 },
    // Inlane guides funneling balls onto the flippers
    { ax: -2.26, az: 1.95, bx: -1.16, bz: 2.75, bounce: 0.65 },
    { ax: 1.78, az: 1.95, bx: 1.02, bz: 2.75, bounce: 0.65 },
    // Slingshots above the flippers
    { ax: -1.75, az: 1.25, bx: -1.25, bz: 2.05, bounce: 1.35, sling: true },
    { ax: 1.45, az: 1.25, bx: 1.05, bz: 2.05, bounce: 1.35, sling: true },
  ];
  for (const s of WALL_SEGS) {
    const len = Math.hypot(s.bx - s.ax, s.bz - s.az);
    const m = new THREE.Mesh(
      new THREE.BoxGeometry(0.1, 0.24, len),
      s.sling ? new THREE.MeshStandardMaterial({ color: 0xb08a53, metalness: 0.68, roughness: 0.32 }) : guideMat
    );
    m.position.set((s.ax + s.bx) * 0.5, 0.1, (s.az + s.bz) * 0.5);
    m.rotation.y = Math.atan2(s.bx - s.ax, s.bz - s.az);
    scene.add(m);
  }

  // Pop Bumpers
  const bumpers = [
    { x: -0.15, z: -2.05, r: 0.36, pts: 250, col: 0x3ff6ff },
    { x: -1.10, z: -1.25, r: 0.32, pts: 200, col: 0xff4fd8 },
    { x: 0.85,  z: -1.25, r: 0.32, pts: 200, col: 0xffe448 },
    { x: -0.15, z: -0.35, r: 0.28, pts: 300, col: 0x39ff9a },
  ].map(b => {
    const m = new THREE.Mesh(
      new THREE.CylinderGeometry(b.r, b.r * 1.08, 0.3, 18),
      new THREE.MeshStandardMaterial({ color: b.col, metalness: 0.58, roughness: 0.2 })
    );
    m.position.set(b.x, 0.15, b.z);
    scene.add(m);
    return { ...b, mesh: m, flash: 0 };
  });

  // Top rollover lanes
  const rollovers = [-0.75, -0.15, 0.45].map(x => {
    const m = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 0.04, 0.42),
      new THREE.MeshBasicMaterial({ color: 0x334155 })
    );
    m.position.set(x, 0.02, -3.15);
    scene.add(m);
    return { x, z: -3.15, lit: false, mesh: m };
  });

  // Left Drop Targets
  const dropTargets = [-0.4, 0.15, 0.7].map(z => {
    const m = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.28, 0.36),
      new THREE.MeshStandardMaterial({ color: 0x39ff9a, emissive: 0x105030 })
    );
    m.position.set(-2.12, 0.14, z);
    scene.add(m);
    return { x: -2.12, z, up: true, mesh: m };
  });

  // Flippers
  const FLIP_LEN = 1.02;
  const FLIP_R = 0.11;
  const flipGeo = new THREE.CapsuleGeometry(0.11, FLIP_LEN - 0.22, 4, 12);
  flipGeo.rotateZ(Math.PI / 2);
  const flipMat = new THREE.MeshStandardMaterial({ color: 0xd8c8b3, roughness: 0.3, metalness: 0.12 });

  const flipL = new THREE.Group();
  flipL.position.set(-1.16, 0.12, 2.75);
  const flipLM = new THREE.Mesh(flipGeo, flipMat);
  flipLM.position.x = FLIP_LEN * 0.5;
  flipL.add(flipLM);
  scene.add(flipL);

  const flipR = new THREE.Group();
  flipR.position.set(1.02, 0.12, 2.75);
  const flipRM = new THREE.Mesh(flipGeo, flipMat);
  flipRM.position.x = -FLIP_LEN * 0.5;
  flipR.add(flipRM);
  scene.add(flipR);

  // Spring Plunger mesh in right lane
  const plungerMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.12, 0.12, 0.7, 12),
    new THREE.MeshStandardMaterial({ color: 0x9ea4a7, metalness: 0.78, roughness: 0.3 })
  );
  plungerMesh.rotation.x = Math.PI / 2;
  plungerMesh.position.set(2.06, 0.12, 3.55);
  scene.add(plungerMesh);

  // Pinball
  const ballMesh = new THREE.Mesh(
    new THREE.SphereGeometry(BR, 18, 14),
    new THREE.MeshPhysicalMaterial({ color: 0xe2e8f0, metalness: 0.95, roughness: 0.08, clearcoat: 1 })
  );
  scene.add(ballMesh);

  // Subtle status prompt bar
  const ui = document.createElement('div');
  ui.className = 'game-bottom-bar';
  ui.style.cssText = 'position:fixed;bottom:14px;left:50%;transform:translateX(-50%);width:min(360px,calc(100vw - 24px));background:rgba(9,12,26,0.88);border:1px solid #ff4fd8;border-radius:10px;padding:6px 12px;font-family:monospace;font-size:12px;color:#e2e8f0;pointer-events:none;z-index:26;text-align:center';
  document.body.appendChild(ui);

  const fx = new Fx(scene, ctx.renderer.preset.particles, 260);
  let bx = 2.06, bz = 3.05, vx = 0, vz = 0;
  let inPlunger = true, plungerCharge = 0, chargingPlunger = false;
  let score = 0, stage = 1, lives = 3, shotsFired = 0, bumperHits = 0, paused = false, over = false, elapsed = 0;
  let plungerArmed = false;
  let ballSaveTimer = 0;
  let chargeHits = 0;
  let prevAngL = -0.42, prevAngR = 0.42;
  const chargeGoal = () => Math.min(10, 4 + stage);

  function advanceStage() {
    stage++;
    chargeHits = 0;
    score += 1000 * stage;
    Audio.sfx('cheer');
    fx.burst(ballMesh.position, 0xffe448, 16);
    updateStatusBar();
  }

  function updateStatusBar() {
    const objective = `STAGE ${stage} · BUMPER CHARGE ${chargeHits}/${chargeGoal()}`;
    let detail;
    if (inPlunger) {
      const pct = Math.round(plungerCharge * 100);
      detail = chargingPlunger ? `PLUNGER ${pct}% · RELEASE` : 'HOLD & RELEASE SPACE / A TO LAUNCH';
    } else {
      detail = `FLIP: LEFT / RIGHT · A / D · TAP SIDES${ballSaveTimer > 0 ? ' · BALL SAVE' : ''}`;
    }
    const message = `${objective}\n${detail}`;
    if (ui.textContent !== message) ui.textContent = message;
  }

  function stageBallInPlunger() {
    inPlunger = true;
    chargingPlunger = false;
    plungerArmed = false;
    plungerCharge = 0;
    bx = 2.06;
    bz = 3.05;
    vx = 0;
    vz = 0;
    updateStatusBar();
  }

  function firePlunger(pwr = 0.85) {
    if (!inPlunger || over) return;
    inPlunger = false;
    chargingPlunger = false;
    const spd = 12.2 + clamp(pwr, 0.35, 1.0) * 4.5;
    vx = -0.25;
    vz = -spd;
    ballSaveTimer = 7.0;
    shotsFired++;
    Audio.sfx('jump');
    updateStatusBar();
  }

  function reset() {
    score = 0;
    stage = 1;
    lives = 3;
    shotsFired = 0;
    bumperHits = 0;
    chargeHits = 0;
    ballSaveTimer = 0;
    over = false;
    paused = false;
    elapsed = 0;
    for (const r of rollovers) { r.lit = false; r.mesh.material.color.setHex(0x334155); }
    for (const d of dropTargets) { d.up = true; d.mesh.visible = true; }
    flipL.rotation.y = prevAngL = -0.42;
    flipR.rotation.y = prevAngR = 0.42;
    stageBallInPlunger();
    ctx.hud({ score, lives, level: 'COSMIC TABLE' });
  }

  function collideSegment(ax, az, bxSeg, bzSeg, bounce, boostImpulse = 0) {
    const cp = closestPointOnSegment(bx, bz, ax, az, bxSeg, bzSeg);
    const dx = bx - cp.x, dz = bz - cp.z;
    const dist = Math.hypot(dx, dz);
    if (dist > 0 && dist < BR + 0.06) {
      const nx = dx / dist, nz = dz / dist;
      bx = cp.x + nx * (BR + 0.065);
      bz = cp.z + nz * (BR + 0.065);
      const vn = vx * nx + vz * nz;
      if (vn < 0) {
        vx -= (1 + bounce) * vn * nx;
        vz -= (1 + bounce) * vn * nz;
      }
      if (vn < 0 && boostImpulse > 0) {
        vx += nx * boostImpulse;
        vz += nz * boostImpulse;
      }
      return vn < 0;
    }
    return false;
  }

  function collideFlipper(pivotX, pivotZ, angle, prevAngle, isLeft, dt) {
    const dir = isLeft ? 1 : -1;
    const tipX = pivotX + Math.cos(angle) * FLIP_LEN * dir;
    const tipZ = pivotZ - Math.sin(angle) * FLIP_LEN * dir;
    const cp = closestPointOnSegment(bx, bz, pivotX, pivotZ, tipX, tipZ);
    const dx = bx - cp.x, dz = bz - cp.z;
    const dist = Math.hypot(dx, dz);
    if (dist > 0 && dist < BR + FLIP_R) {
      const nx = dx / dist, nz = dz / dist;
      bx = cp.x + nx * (BR + FLIP_R + 0.01);
      bz = cp.z + nz * (BR + FLIP_R + 0.01);

      const omega = (angle - prevAngle) / dt;
      const swingingUp = isLeft ? omega > 2.3 : omega < -2.3;
      const vn = vx * nx + vz * nz;
      if (vn < 0) {
        vx -= 1.55 * vn * nx;
        vz -= 1.55 * vn * nz;
      }
      if (swingingUp && vz > -7) {
        const kick = 7.5 + cp.t * 6.5;
        vx = clamp(vx + nx * kick * 0.6 + (isLeft ? 1.4 : -1.4) * (1 - cp.t), -9.5, 9.5);
        vz = -Math.max(7.2, kick);
        score += 50;
        Audio.sfx('hit');
        fx.burst(ballMesh.position, 0xffe448, 6);
      }
      return true;
    }
    return false;
  }

  function checkTargetBanks() {
    for (const r of rollovers) {
      if (r.lit || Math.abs(bx - r.x) >= .22 || Math.abs(bz - r.z) >= .28) continue;
      r.lit = true;
      r.mesh.material.color.setHex(0x3ff6ff);
      score += 150;
      Audio.sfx('coin');
      if (rollovers.every(rollover => rollover.lit)) {
        for (const rollover of rollovers) {
          rollover.lit = false;
          rollover.mesh.material.color.setHex(0x334155);
        }
        advanceStage();
        break;
      }
    }
    for (const target of dropTargets) {
      if (!target.up || Math.abs(bx - target.x) >= .28 || Math.abs(bz - target.z) >= .28) continue;
      target.up = false;
      target.mesh.visible = false;
      score += 250;
      vx = Math.abs(vx) + 2.5;
      Audio.sfx('hit');
      fx.burst(ballMesh.position, 0x39ff9a, 10);
      if (dropTargets.every(target => !target.up)) {
        for (const target of dropTargets) { target.up = true; target.mesh.visible = true; }
        advanceStage();
        break;
      }
    }
  }

  function update(dt) {
    if (paused || over) return;
    dt = Math.min(dt, 0.035);
    elapsed += dt;
    if (ballSaveTimer > 0) {
      ballSaveTimer = Math.max(0, ballSaveTimer - dt);
      if (ballSaveTimer === 0 && !inPlunger) updateStatusBar();
    }

    const a = Input.axis();
    const ptrDown = Input.pointer.down;
    const ptrLeft = ptrDown && Input.pointer.ndcX < -0.05;
    const ptrRight = ptrDown && Input.pointer.ndcX >= -0.05;

    const leftUp = a.x < -0.2 || Input.down('fire') || ptrLeft;
    const rightUp = a.x > 0.2 || Input.down('fire') || ptrRight;
    if (inPlunger) {
      const fireHeld = Input.down('fire') || a.y < -0.3 || ptrDown;
      const freshPress = Input.pressed('fire') || Input.pressed('down') || Input.pointer.clicked;
      if (freshPress && !chargingPlunger) {
        plungerArmed = true;
        chargingPlunger = true;
      }
      if (chargingPlunger && fireHeld) {
        plungerCharge = clamp(plungerCharge + dt * 1.15, 0.25, 1.0);
        plungerMesh.position.z = 3.55 + plungerCharge * 0.35;
        updateStatusBar();
      } else if (plungerArmed && chargingPlunger && !fireHeld) {
        plungerMesh.position.z = 3.55;
        plungerArmed = false;
        firePlunger(plungerCharge || 0.85);
      }
      ballMesh.position.set(bx, BR, bz);
      fx.update(dt, camera);
      ctx.hud({ score, lives, level: `BUMPERS ${bumperHits}` });
      return;
    }

    // Sub-step physics for crisp, tunnel-free pinball collisions
    const steps = 4;
    const subDt = dt / steps;
    for (let step = 0; step < steps; step++) {
      prevAngL = flipL.rotation.y;
      prevAngR = flipR.rotation.y;
      flipL.rotation.y = THREE.MathUtils.lerp(flipL.rotation.y, leftUp ? 0.52 : -0.42, subDt * 28);
      flipR.rotation.y = THREE.MathUtils.lerp(flipR.rotation.y, rightUp ? -0.52 : 0.42, subDt * 28);

      vz += 7.2 * subDt; // Table slope gravity
      bx += vx * subDt;
      bz += vz * subDt;

      // Clamp max velocity
      const spd = Math.hypot(vx, vz);
      if (spd > 17) { vx *= 17 / spd; vz *= 17 / spd; }

      // Outer cabinet walls
      if (bx < -W / 2 + BR) { bx = -W / 2 + BR; vx = Math.abs(vx) * 0.85; }
      if (bx > W / 2 - BR) { bx = W / 2 - BR; vx = -Math.abs(vx) * 0.85; }
      if (bz < -D / 2 + BR) { bz = -D / 2 + BR; vz = Math.abs(vz) * 0.85; }

      // Plunger divider wall (z = -1.9 to +4.0 at x = PLAY_RIGHT)
      if (bz > -1.9 && Math.abs(bx - PLAY_RIGHT) < BR + 0.06) {
        if (bx < PLAY_RIGHT) { bx = PLAY_RIGHT - BR - 0.06; vx = -Math.abs(vx) * 0.82; }
        else { bx = PLAY_RIGHT + BR + 0.06; vx = Math.abs(vx) * 0.82; }
      }

      // Guide rails & slingshots
      for (const s of WALL_SEGS) {
        if (collideSegment(s.ax, s.az, s.bx, s.bz, s.bounce, s.sling ? 2.4 : 0) && s.sling) {
          score += 150;
          Audio.sfx('hit');
          fx.burst(ballMesh.position, 0xffe448, 8);
        }
      }

      // Pop bumpers
      for (const bmp of bumpers) {
        const dx = bx - bmp.x, dz = bz - bmp.z;
        const dist = Math.hypot(dx, dz);
        if (dist > 0 && dist < BR + bmp.r) {
          const nx = dx / dist, nz = dz / dist;
          bx = bmp.x + nx * (BR + bmp.r + 0.02);
          bz = bmp.z + nz * (BR + bmp.r + 0.02);
          if (vx * nx + vz * nz >= 0) continue;
          vx = nx * 8.4;
          vz = nz * 8.4;
          score += bmp.pts * stage;
          bumperHits++;
          chargeHits++;
          if (chargeHits >= chargeGoal()) advanceStage();
          else updateStatusBar();
          if (bumperHits >= 10) ctx.achieve(`${id}:multiball`);
          bmp.flash = 0.18;
          fx.burst(ballMesh.position, bmp.col, 10);
          Audio.sfx('coin');
        }
      }

      // Flippers
      collideFlipper(-1.16, 2.75, flipL.rotation.y, prevAngL, true, subDt);
      collideFlipper(1.02, 2.75, flipR.rotation.y, prevAngR, false, subDt);
      checkTargetBanks();
    }

    // Bumper flash animation
    for (const bmp of bumpers) {
      if (bmp.flash > 0) {
        bmp.flash -= dt;
        bmp.mesh.scale.setScalar(1 + bmp.flash * 1.4);
      } else {
        bmp.mesh.scale.setScalar(1);
      }
    }

    // Drain check
    if (bz > D / 2 - 0.15) {
      if (ballSaveTimer > 0) {
        Audio.sfx('power');
        stageBallInPlunger();
      } else {
        lives--;
        Audio.sfx('die');
        if (lives <= 0) {
          over = true;
          ctx.gameOver(score);
          return;
        }
        stageBallInPlunger();
      }
    }

    ballMesh.position.set(bx, BR, bz);
    fx.update(dt, camera);
    ctx.hud({ score, lives, level: `STAGE ${stage} (${stage}x) · BUMPERS ${bumperHits}` });
  }

  return {
    id,
    title: 'COSMIC PINBALL',
    scene,
    camera,
    start() { Save.countPlay(id); ctx.achieve(`${id}:play`); reset(); },
    update,
    render() {},
    pause() { paused = true; ui.style.display = 'none'; },
    resume() { paused = false; ui.style.display = 'block'; },
    restart() { reset(); },
    dispose() { removeResizeListener?.(); ui.remove(); fx.dispose(); disposeTree(scene); },
    qa() { return { id, score, lives, level: stage, shotsFired, inPlunger, ballSaveTimer, bumperHits, chargeHits, chargeGoal: chargeGoal(), flippers: [flipL.rotation.y, flipR.rotation.y], velocity: [vx, vz], bullets: 0, player: [bx, BR, bz], elapsed }; },
    qaLaunch(pwr = 0.85) { firePlunger(pwr); },
  };
}

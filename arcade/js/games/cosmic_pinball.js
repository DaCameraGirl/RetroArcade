import * as THREE from 'three';
import { Input } from '../core/input.js';
import { Audio } from '../core/audio.js';
import { Save } from '../core/save.js';
import { Fx } from '../core/fx.js';
import { pbr, canvasTexture, disposeTree } from '../core/assets.js';
import { avatarBone, loadCustomAvatar } from '../lobby/avatar.js';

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
  scene.environment = ctx.renderer.envMap || null;
  scene.environmentIntensity = .55;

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
  const brass = new THREE.MeshStandardMaterial({ color: 0xab8554, metalness: .74, roughness: .34 });
  const routes = [
    { name: 'COMET RAMP', x: -1.53, z: .91, stage: 1, points: [
      [-1.53, BR, .91], [-1.75, .32, .28], [-1.78, .64, -.65], [-1.90, .84, -1.55],
      [-1.71, .83, -2.36], [-1.10, .62, -2.74], [-.68, .32, -2.58], [-.53, BR, -2.36],
    ] },
    { name: 'ORBIT LOOP', x: 1.39, z: .74, stage: 2, points: [
      [1.39, BR, .74], [1.49, .32, .24], [1.51, .7, -.43], [1.50, 1.35, -.69],
      [1.46, 1.47, -1.20], [1.38, 1.14, -1.55], [1.24, .62, -1.36],
      [1.14, .48, -.79], [.94, .35, -.49], [.72, BR, -.70],
    ] },
  ].map(route => {
    const curve = new THREE.CatmullRomCurve3(route.points.map(point => new THREE.Vector3(...point)));
    const rails = [-.185, .185].map(offset => new THREE.CatmullRomCurve3(
      curve.getPoints(40).map(point => point.clone().add(new THREE.Vector3(offset, -.075, 0))),
    ));
    const trackMat = new THREE.MeshPhysicalMaterial({ color: 0x9cf2ec, transparent: true, opacity: .24,
      roughness: .22, metalness: .24, depthWrite: false, side: THREE.DoubleSide });
    for (const rail of rails) scene.add(new THREE.Mesh(new THREE.TubeGeometry(rail, 65, .025, 10), brass));
    const channel = new THREE.Mesh(new THREE.TubeGeometry(curve, 65, .22, 16), trackMat);
    scene.add(channel);
    for (const fraction of [.17, .35, .58, .8]) {
      const point = curve.getPointAt(fraction);
      const tangent = curve.getTangentAt(fraction);
      const band = new THREE.Mesh(new THREE.TorusGeometry(.226, .022, 8, 22), guideMat);
      band.position.copy(point);
      band.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), tangent);
      scene.add(band);
    }
    return { ...route, curve, length: curve.getLength() };
  });

  const scoreCanvas = document.createElement('canvas');
  scoreCanvas.width = 576; scoreCanvas.height = 192;
  const scoreFace = scoreCanvas.getContext('2d');
  const scoreTexture = new THREE.CanvasTexture(scoreCanvas);
  scoreTexture.colorSpace = THREE.SRGBColorSpace;
  const backbox = new THREE.Mesh(new THREE.BoxGeometry(4.84, .95, .29), railMat);
  backbox.position.set(0, .48, -4.26); scene.add(backbox);
  const scoreScreen = new THREE.Mesh(new THREE.PlaneGeometry(4.52, .81), new THREE.MeshBasicMaterial({ map: scoreTexture }));
  scoreScreen.position.set(0, .48, -4.108); scene.add(scoreScreen);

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
    const m = new THREE.Group();
    m.position.set(b.x, 0, b.z);
    const skirt = new THREE.Mesh(new THREE.CylinderGeometry(b.r * .88, b.r * 1.05, .1, 28), guideMat);
    skirt.position.y = .064;
    const lamp = new THREE.Mesh(new THREE.CylinderGeometry(b.r * .72, b.r * .74, .12, 28),
      new THREE.MeshStandardMaterial({ color: b.col, emissive: b.col, emissiveIntensity: .14, roughness: .58 }));
    lamp.position.y = .16;
    const capProfile = [[0, .30], [.63, .30], [.84, .27], [1, .22], [.99, .20], [.64, .20]];
    const cap = new THREE.Mesh(new THREE.LatheGeometry(capProfile.map(([radius, y]) => new THREE.Vector2(radius * b.r, y)), 32), brass);
    const fastener = new THREE.Mesh(new THREE.CylinderGeometry(.027, .027, .018, 8), guideMat);
    fastener.position.y = .308;
    m.add(skirt, lamp, cap, fastener);
    scene.add(m);
    return { ...b, lamp, flash: 0 };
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
    new THREE.SphereGeometry(BR, 30, 24),
    new THREE.MeshPhysicalMaterial({ color: 0xe2e8f0, metalness: 0.95, roughness: 0.08, clearcoat: 1 })
  );
  scene.add(ballMesh);

  // Subtle status prompt bar
  const ui = document.createElement('div');
  ui.className = 'game-bottom-bar';
  ui.style.cssText = 'position:fixed;bottom:14px;left:50%;transform:translateX(-50%);width:min(360px,calc(100vw - 24px));background:rgba(17,25,42,.95);border:1px solid #6b829a;border-radius:10px;padding:6px 12px;font-family:monospace;font-size:12px;color:#fff3dd;pointer-events:none;z-index:26;text-align:center;white-space:pre-line';
  document.body.appendChild(ui);

  const fx = new Fx(scene, ctx.renderer.preset.particles, 260);
  const primary = { x: 2.06, y: BR, z: 3.05, vx: 0, vz: 0, mesh: ballMesh, route: null, routeCooldown: 0 };
  let balls = [primary], multiballQueued = false, multiballCount = 0, routeHits = 0;
  let inPlunger = true, plungerCharge = 0, chargingPlunger = false;
  let score = 0, stage = 1, lives = 3, shotsFired = 0, bumperHits = 0, paused = false, over = false, elapsed = 0;
  let plungerArmed = false;
  let ballSaveTimer = 0;
  let chargeHits = 0;
  let prevAngL = -0.42, prevAngR = 0.42;
  let recoveredBalls = 0;
  const surface = document.getElementById('gl');
  const flipTouches = new Map();
  const touchListeners = new AbortController();
  const touchOptions = { signal: touchListeners.signal };
  surface?.addEventListener('pointerdown', event => {
    if (event.pointerType === 'mouse' || paused || over || inPlunger) return;
    flipTouches.set(event.pointerId, event.clientX < innerWidth * .5 ? 'left' : 'right');
    try { surface.setPointerCapture(event.pointerId); } catch {}
  }, touchOptions);
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    surface?.addEventListener(type, event => flipTouches.delete(event.pointerId), touchOptions);
  }
  let disposed = false, operator = null, displayScore = -1, displayStage = -1, displayBalls = -1;
  loadCustomAvatar(Save.settings.avatar).then(avatar => {
    if (disposed) return;
    avatar.root.name = 'Pinball operator';
    avatar.root.position.set(0, -1.15, 4.72);
    avatar.root.rotation.y = Math.PI;
    avatar.root.scale.setScalar(.86);
    const arms = [avatarBone(avatar.root, 'LeftArm', 'UpperArm.L'), avatarBone(avatar.root, 'RightArm', 'UpperArm.R')];
    operator = { ...avatar, arms, rest: arms.map(arm => arm?.quaternion.clone()) };
    scene.add(avatar.root);
  }).catch(error => console.warn('Pinball operator unavailable', error));
  const chargeGoal = () => Math.min(10, 4 + stage);

  function advanceStage() {
    stage++;
    chargeHits = 0;
    score += 1000 * stage;
    if (stage % 2 === 0) multiballQueued = true;
    Audio.sfx('cheer');
    fx.burst(ballMesh.position, 0xffe448, 16);
    updateStatusBar();
  }

  function updateStatusBar() {
    const objective = `STAGE ${stage} · ${balls.length > 1 ? `MULTIBALL ×${balls.length}` : `BUMPER CHARGE ${chargeHits}/${chargeGoal()}`}`;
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

  function updateBackbox() {
    if (displayScore === score && displayStage === stage && displayBalls === balls.length) return;
    displayScore = score; displayStage = stage; displayBalls = balls.length;
    scoreFace.fillStyle = '#111d31';
    scoreFace.fillRect(0, 0, 576, 192);
    scoreFace.strokeStyle = '#b28c60';
    scoreFace.strokeRect(7, 7, 562, 178);
    scoreFace.fillStyle = '#eec78c';
    scoreFace.textAlign = 'center';
    scoreFace.font = '26px Georgia, serif';
    scoreFace.fillText('COSMIC PINBALL', 288, 45);
    scoreFace.font = 'bold 59px monospace';
    scoreFace.fillText(score.toLocaleString(), 288, 112);
    scoreFace.font = '22px monospace';
    scoreFace.fillText(balls.length > 1 ? `STAGE ${stage} · MULTIBALL` : `STAGE ${stage} · ${lives} BALLS LEFT`, 288, 156);
    scoreTexture.needsUpdate = true;
  }

  function stageBallInPlunger() {
    inPlunger = true;
    chargingPlunger = false;
    plungerArmed = false;
    plungerCharge = 0;
    for (const ball of balls) if (ball !== primary) scene.remove(ball.mesh);
    Object.assign(primary, { x: 2.06, y: BR, z: 3.05, vx: 0, vz: 0, route: null, routeCooldown: 0, search: null });
    primary.mesh.visible = true;
    balls = [primary];
    multiballQueued = false;
    plungerMesh.position.z = 3.55;
    updateStatusBar();
  }

  function firePlunger(pwr = 0.85) {
    if (!inPlunger || over) return;
    inPlunger = false;
    chargingPlunger = false;
    const spd = 12.2 + clamp(pwr, 0.35, 1.0) * 4.5;
    primary.vx = -.25;
    primary.vz = -spd;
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
    routeHits = 0;
    recoveredBalls = 0;
    flipTouches.clear();
    multiballCount = 0;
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

  function collideSegment(ball, ax, az, bxSeg, bzSeg, bounce, boostImpulse = 0) {
    const cp = closestPointOnSegment(ball.x, ball.z, ax, az, bxSeg, bzSeg);
    const dx = ball.x - cp.x, dz = ball.z - cp.z;
    const dist = Math.hypot(dx, dz);
    if (dist > 0 && dist < BR + 0.06) {
      const nx = dx / dist, nz = dz / dist;
      ball.x = cp.x + nx * (BR + 0.065);
      ball.z = cp.z + nz * (BR + 0.065);
      const vn = ball.vx * nx + ball.vz * nz;
      if (vn < 0) {
        ball.vx -= (1 + bounce) * vn * nx;
        ball.vz -= (1 + bounce) * vn * nz;
      }
      if (vn < 0 && boostImpulse > 0) {
        ball.vx += nx * boostImpulse;
        ball.vz += nz * boostImpulse;
      }
      return vn < 0;
    }
    return false;
  }

  function collideFlipper(ball, pivotX, pivotZ, angle, prevAngle, isLeft, dt) {
    const dir = isLeft ? 1 : -1;
    const tipX = pivotX + Math.cos(angle) * FLIP_LEN * dir;
    const tipZ = pivotZ - Math.sin(angle) * FLIP_LEN * dir;
    const cp = closestPointOnSegment(ball.x, ball.z, pivotX, pivotZ, tipX, tipZ);
    const dx = ball.x - cp.x, dz = ball.z - cp.z;
    const dist = Math.hypot(dx, dz);
    if (dist > 0 && dist < BR + FLIP_R) {
      const nx = dx / dist, nz = dz / dist;
      ball.x = cp.x + nx * (BR + FLIP_R + 0.01);
      ball.z = cp.z + nz * (BR + FLIP_R + 0.01);

      const omega = (angle - prevAngle) / dt;
      const swingingUp = isLeft ? omega > 2.3 : omega < -2.3;
      const vn = ball.vx * nx + ball.vz * nz;
      if (vn < 0) {
        ball.vx -= 1.55 * vn * nx;
        ball.vz -= 1.55 * vn * nz;
      }
      if (swingingUp && ball.vz > -7) {
        const kick = 7.5 + cp.t * 6.5;
        ball.vx = clamp(ball.vx + nx * kick * 0.6 + (isLeft ? 1.4 : -1.4) * (1 - cp.t), -9.5, 9.5);
        ball.vz = -Math.max(7.2, kick);
        score += 50;
        Audio.sfx('hit');
        fx.burst(ball.mesh.position, 0xffe448, 6);
      }
      return true;
    }
    return false;
  }

  function checkTargetBanks(ball) {
    for (const r of rollovers) {
      if (r.lit || Math.abs(ball.x - r.x) >= .22 || Math.abs(ball.z - r.z) >= .28) continue;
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
      if (!target.up || Math.abs(ball.x - target.x) >= .28 || Math.abs(ball.z - target.z) >= .28) continue;
      target.up = false;
      target.mesh.visible = false;
      score += 250;
      ball.vx = Math.abs(ball.vx) + 2.5;
      Audio.sfx('hit');
      fx.burst(ball.mesh.position, 0x39ff9a, 10);
      if (dropTargets.every(target => !target.up)) {
        for (const target of dropTargets) { target.up = true; target.mesh.visible = true; }
        advanceStage();
        break;
      }
    }
  }

  const routePosition = new THREE.Vector3(), routeTangent = new THREE.Vector3();

  function simulateBall(ball, subDt) {
    ball.routeCooldown = Math.max(0, ball.routeCooldown - subDt);
    if (ball.route) {
      const route = ball.route;
      ball.routeT = Math.min(1, ball.routeT + ball.routeSpeed * subDt / route.length);
      route.curve.getPointAt(ball.routeT, routePosition);
      ball.x = routePosition.x; ball.y = routePosition.y; ball.z = routePosition.z;
      if (ball.routeT === 1) {
        route.curve.getTangentAt(1, routeTangent);
        ball.vx = routeTangent.x * ball.routeSpeed;
        ball.vz = routeTangent.z * ball.routeSpeed;
        ball.y = BR;
        ball.route = null;
        ball.routeCooldown = 1.1;
        routeHits++;
        score += 400 * stage;
        fx.burst(routePosition, 0xd6af70, 14);
        Audio.sfx('power');
      }
      return;
    }
      ball.vz += 7.2 * subDt; // Table slope gravity
      const previousZ = ball.z;
      ball.x += ball.vx * subDt;
      ball.z += ball.vz * subDt;

      // Clamp max velocity
      const spd = Math.hypot(ball.vx, ball.vz);
      if (spd > 17) { ball.vx *= 17 / spd; ball.vz *= 17 / spd; }

      if (ball.routeCooldown <= 0 && ball.vz < -4.7) {
        const entry = routes.find(route => route.stage <= stage && previousZ >= route.z
          && ball.z < route.z && Math.abs(ball.x - route.x) < .22);
        if (entry) {
          ball.route = entry;
          ball.routeT = 0;
          ball.routeSpeed = clamp(-ball.vz, 5.4, 10);
          return;
        }
      }
      // Outer cabinet walls
      if (ball.x < -W / 2 + BR) { ball.x = -W / 2 + BR; ball.vx = Math.abs(ball.vx) * 0.85; }
      if (ball.x > W / 2 - BR) { ball.x = W / 2 - BR; ball.vx = -Math.abs(ball.vx) * 0.85; }
      if (ball.z < -D / 2 + BR) { ball.z = -D / 2 + BR; ball.vz = Math.abs(ball.vz) * 0.85; }

      // Plunger divider wall (z = -1.9 to +4.0 at x = PLAY_RIGHT)
      if (ball.z > -1.9 && Math.abs(ball.x - PLAY_RIGHT) < BR + 0.06) {
        if (ball.x < PLAY_RIGHT) { ball.x = PLAY_RIGHT - BR - 0.06; ball.vx = -Math.abs(ball.vx) * 0.82; }
        else { ball.x = PLAY_RIGHT + BR + 0.06; ball.vx = Math.abs(ball.vx) * 0.82; }
      }

      // Guide rails & slingshots
      for (const s of WALL_SEGS) {
        if (collideSegment(ball, s.ax, s.az, s.bx, s.bz, s.bounce, s.sling ? 2.4 : 0) && s.sling) {
          score += 150;
          Audio.sfx('hit');
          fx.burst(ball.mesh.position, 0xffe448, 8);
        }
      }

      // Pop bumpers
      for (const bmp of bumpers) {
        const dx = ball.x - bmp.x, dz = ball.z - bmp.z;
        const dist = Math.hypot(dx, dz);
        if (dist > 0 && dist < BR + bmp.r) {
          const nx = dx / dist, nz = dz / dist;
          ball.x = bmp.x + nx * (BR + bmp.r + 0.02);
          ball.z = bmp.z + nz * (BR + bmp.r + 0.02);
          if (ball.vx * nx + ball.vz * nz >= 0) continue;
          ball.vx = nx * 8.4;
          ball.vz = nz * 8.4;
          score += bmp.pts * stage;
          bumperHits++;
          chargeHits++;
          if (chargeHits >= chargeGoal()) advanceStage();
          else updateStatusBar();
          bmp.flash = 0.18;
          fx.burst(ball.mesh.position, bmp.col, 10);
          Audio.sfx('coin');
        }
      }

      // Flippers
      collideFlipper(ball, -1.16, 2.75, flipL.rotation.y, prevAngL, true, subDt);
      collideFlipper(ball, 1.02, 2.75, flipR.rotation.y, prevAngR, false, subDt);
      checkTargetBanks(ball);
  }

  function collideBalls() {
    for (const [i, first] of balls.entries()) {
      if (first.route) continue;
      for (let j = i + 1; j < balls.length; j++) {
        const second = balls[j];
        if (second.route) continue;
        const dx = second.x - first.x, dz = second.z - first.z;
        const distance = Math.hypot(dx, dz);
        if (distance <= .00001 || distance >= BR * 2) continue;
        const nx = dx / distance, nz = dz / distance;
        const correction = BR - distance / 2;
        first.x -= nx * correction; first.z -= nz * correction;
        second.x += nx * correction; second.z += nz * correction;
        const toward = (first.vx - second.vx) * nx + (first.vz - second.vz) * nz;
        if (toward <= 0) continue;
        const impulse = toward * .94;
        first.vx -= nx * impulse; first.vz -= nz * impulse;
        second.vx += nx * impulse; second.vz += nz * impulse;
      }
    }
  }

  function beginMultiball() {
    multiballQueued = false;
    const count = Math.min(routes.length, 3 - balls.length);
    if (!count) return;
    for (const route of routes.slice(0, count)) {
      const mesh = ballMesh.clone();
      scene.add(mesh);
      balls.push({ x: route.x, y: BR, z: route.z + .20, vx: 0, vz: -8.2, mesh, route: null, routeCooldown: 0 });
    }
    multiballCount++;
    ballSaveTimer = Math.max(ballSaveTimer, 5);
    ctx.achieve(`${id}:multiball`);
    Audio.sfx('levelup');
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

    const heldSides = [...flipTouches.values()];
    const leftUp = a.x < -0.2 || Input.down('fire') || heldSides.includes('left') || (!heldSides.length && ptrLeft);
    const rightUp = a.x > 0.2 || Input.down('fire') || heldSides.includes('right') || (!heldSides.length && ptrRight);
    if (operator) {
      operator.animator.update(dt);
      [leftUp, rightUp].forEach((active, i) => {
        const arm = operator.arms[i];
        if (!arm) return;
        arm.quaternion.copy(operator.rest[i]);
        arm.rotateX(active ? -.96 : -.78);
        arm.rotateZ(i === 0 ? .22 : -.22);
      });
    }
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
      primary.mesh.position.set(primary.x, primary.y, primary.z);
      updateBackbox();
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

      for (const ball of balls) simulateBall(ball, subDt);
      collideBalls();

    }

    // Bumper flash animation
    for (const bmp of bumpers) {
      bmp.flash = Math.max(0, bmp.flash - dt);
      bmp.lamp.material.emissiveIntensity = .14 + bmp.flash * 5;
    }

    if (multiballQueued) beginMultiball();
    let searchReturn = false;
    balls = balls.filter(ball => {
      if (ball.route || (ball.z > 2.35 && (leftUp || rightUp))) ball.search = null;
      else if (!ball.search || Math.hypot(ball.x - ball.search.x, ball.z - ball.search.z) > (ball.search.kicks ? .7 : .15)) {
        ball.search = { x: ball.x, z: ball.z, time: 0, kicks: 0 };
      } else {
        ball.search.time += dt;
        if (ball.search.time >= 2.75) {
          ball.search.time = 0;
          ball.search.kicks++;
          ball.vx = (ball.x >= 0 ? -1 : 1) * (.72 + ball.search.kicks * .24);
          ball.vz = 1.0;
        }
      }
      const stuck = (ball.search?.kicks ?? 0) >= 3;
      if (!stuck && (ball.route || ball.z <= D / 2 - .15)) return true;
      if (stuck) { searchReturn = true; recoveredBalls++; }
      if (ball === primary) ball.mesh.visible = false;
      else scene.remove(ball.mesh);
      return false;
    });
    if (!balls.length) {
      if (searchReturn || ballSaveTimer > 0) Audio.sfx('power');
      else {
        lives--;
        Audio.sfx('die');
        if (lives <= 0) { over = true; updateBackbox(); ctx.gameOver(score); return; }
      }
      stageBallInPlunger();
    } else updateStatusBar();

    for (const ball of balls) ball.mesh.position.set(ball.x, ball.y, ball.z);
    updateBackbox();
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
    pause() { paused = true; flipTouches.clear(); ui.style.display = 'none'; },
    resume() { paused = false; ui.style.display = 'block'; },
    restart() { reset(); },
    dispose() { disposed = true; touchListeners.abort(); removeResizeListener?.(); ui.remove(); fx.dispose(); disposeTree(scene); },
    qa() {
      const ball = balls[0] || primary;
      return { id, score, lives, level: stage, shotsFired, inPlunger, ballSaveTimer, bumperHits,
        chargeHits, chargeGoal: chargeGoal(), flippers: [flipL.rotation.y, flipR.rotation.y],
        ballsInPlay: balls.length, multiballCount, routeHits, recoveredBalls,
        activeRoutes: balls.filter(ball => ball.route).map(ball => ball.route.name),
        operatorReady: Boolean(operator), velocity: [ball.vx, ball.vz], bullets: 0,
        player: [ball.x, ball.y, ball.z], elapsed };
    },
    qaLaunch(pwr = 0.85) { firePlunger(pwr); },
  };
}

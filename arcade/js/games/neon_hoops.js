import * as THREE from 'three';
import { Input } from '../core/input.js';
import { Audio } from '../core/audio.js';
import { Save } from '../core/save.js';
import { Fx, glowSprite } from '../core/fx.js';
import { pbr, canvasTexture, disposeTree } from '../core/assets.js';
import { avatarArm, avatarBone, loadCustomAvatar, poseAvatarArm, EQUIPMENT_GRIPS } from '../lobby/avatar.js';

const clamp = THREE.MathUtils.clamp;
const damp = THREE.MathUtils.damp;

const COURT_MIN_X = -6.2;
const COURT_MAX_X = 6.2;
const COURT_MIN_Z = -5.2;
const COURT_MAX_Z = 5.4;
const GRAVITY = 9.81;
const RIM_R = 0.31;
const RIM_Y = 3.05;
const HOOP_Z = -6.4;
const RIM_Z_LOCAL = 0.48;
const BALL_R = 0.14;
const THREE_PT_DIST = 5.25;
const LAYUP_DIST = 2.05;
const FREE_THROW_DIST = 3.9;

function basketballTexture() {
  return canvasTexture(256, 256, (g, w, h) => {
    g.fillStyle = '#cf6320';
    g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(255,255,255,0.04)';
    for (let i = 0; i < 600; i++) {
      g.fillRect((i * 53) % w, (i * 97) % h, 2, 2);
    }
    g.strokeStyle = '#1b120d';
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
    // Luxury warm maple hardwood court with navy key and champagne gold lines
    g.fillStyle = '#c89b6e';
    g.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 24) {
      g.fillStyle = (x / 24) % 2 === 0 ? 'rgba(255,248,232,0.06)' : 'rgba(60,36,18,0.05)';
      g.fillRect(x, 0, 24, h);
    }
    for (let y = 0; y < h; y += 96) {
      g.fillStyle = 'rgba(60,36,18,0.06)';
      g.fillRect(0, y, w, 2);
    }
    // Painted navy key
    g.fillStyle = '#132645';
    g.fillRect(w * 0.34, h * 0.04, w * 0.32, h * 0.40);
    g.strokeStyle = '#f8f5ee';
    g.lineWidth = 8;
    g.strokeRect(w * 0.06, h * 0.04, w * 0.88, h * 0.90);
    g.strokeRect(w * 0.34, h * 0.04, w * 0.32, h * 0.40);
    // Free throw circle
    g.beginPath(); g.arc(w * 0.5, h * 0.44, w * 0.14, 0, Math.PI * 2); g.stroke();
    // Champagne gold 3-point arc
    g.strokeStyle = '#d4b36a';
    g.lineWidth = 10;
    g.beginPath(); g.arc(w * 0.5, h * 0.14, w * 0.37, 0.18, Math.PI - 0.18); g.stroke();
    // Grand Retro Arcade center emblem
    g.save();
    g.translate(w * 0.5, h * 0.72);
    g.strokeStyle = 'rgba(19,38,69,0.28)';
    g.lineWidth = 6;
    g.beginPath(); g.arc(0, 0, 86, 0, Math.PI * 2); g.stroke();
    g.fillStyle = 'rgba(19,38,69,0.32)';
    g.font = 'bold 26px Georgia, serif';
    g.textAlign = 'center';
    g.fillText('GRAND HOOPS', 0, 9);
    g.restore();
  });
}

function classifyShot(px, pz, rx, rz) {
  const dist = Math.hypot(px - rx, pz - rz);
  if (dist >= THREE_PT_DIST) return { type: '3-PT', basePts: 300, label: '3-POINTER', sweet: 0.74, tol: 0.095 };
  if (dist <= LAYUP_DIST) return { type: 'LAYUP', basePts: 200, label: 'LAYUP', sweet: 0.52, tol: 0.14 };
  if (Math.abs(px) < 1.3 && Math.abs(dist - FREE_THROW_DIST) < 0.85) {
    return { type: 'FT', basePts: 200, label: 'FREE THROW', sweet: 0.66, tol: 0.115 };
  }
  return { type: 'MID', basePts: 200, label: 'MIDRANGE', sweet: 0.64, tol: 0.11 };
}

export function createNeonHoops(ctx) {
  const id = 'neon-hoops';
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#141c2e');
  scene.fog = new THREE.Fog('#141c2e', 20, 52);

  // Luxury arena lighting (warm architectural glow + crisp court key)
  scene.add(new THREE.HemisphereLight(0xfff3de, 0x2c3240, 1.35));
  const keyLight = new THREE.DirectionalLight(0xfff4e0, 2.0);
  keyLight.position.set(5, 13, 7);
  scene.add(keyLight);
  const rimLight = new THREE.DirectionalLight(0xd4b36a, 0.75);
  rimLight.position.set(-7, 8, -8);
  scene.add(rimLight);

  const camera = new THREE.PerspectiveCamera(52, innerWidth / innerHeight, 0.1, 80);
  camera.position.set(0, 2.9, 7.6);
  camera.lookAt(0, 2.1, -5.8);

  const fx = new Fx(scene, ctx.renderer.preset.particles, 280);

  // Playable court
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(15.5, 17.5),
    new THREE.MeshStandardMaterial({ map: courtTexture(), roughness: 0.34, metalness: 0.05 })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.z = -1.2;
  scene.add(floor);

  // Luxury arena surround
  const surround = new THREE.Mesh(
    new THREE.PlaneGeometry(34, 34),
    new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.85 })
  );
  surround.rotation.x = -Math.PI / 2;
  surround.position.set(0, -0.02, -1.2);
  scene.add(surround);

  const backWall = new THREE.Mesh(new THREE.BoxGeometry(24, 9.5, 0.4), pbr('plaster', { color: 0x1a2640, roughness: 0.8 }));
  backWall.position.set(0, 4.7, -10.2);
  scene.add(backWall);

  const brassMat = new THREE.MeshStandardMaterial({ color: 0xc9a95c, metalness: 0.78, roughness: 0.28 });
  const trim = new THREE.Mesh(new THREE.BoxGeometry(22, 0.16, 0.48), brassMat);
  trim.position.set(0, 1.5, -10.12);
  scene.add(trim);

  // Scoreboard banner on back wall
  const bannerCanvas = document.createElement('canvas');
  bannerCanvas.width = 512; bannerCanvas.height = 128;
  const bCtx = bannerCanvas.getContext('2d');
  const bannerTex = new THREE.CanvasTexture(bannerCanvas);
  bannerTex.colorSpace = THREE.SRGBColorSpace;
  const banner = new THREE.Mesh(
    new THREE.PlaneGeometry(6.8, 1.7),
    new THREE.MeshBasicMaterial({ map: bannerTex })
  );
  banner.position.set(0, 5.7, -9.95);
  scene.add(banner);
  let lastBannerKey = '';

  for (const sx of [-1, 1]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 18), brassMat);
    rail.position.set(sx * 8.2, 1.25, -1.2);
    scene.add(rail);
    const tier = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.15, 18), new THREE.MeshStandardMaterial({ color: 0x162033, roughness: 0.72 }));
    tier.position.set(sx * 9.5, 0.58, -1.2);
    scene.add(tier);
  }
  for (let i = -1; i <= 1; i++) {
    const bank = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.16, 0.65), new THREE.MeshBasicMaterial({ color: 0xfff6e5 }));
    bank.position.set(i * 4.6, 7.6, -3.5);
    scene.add(bank);
    const gl = glowSprite('#e8d39f', 2.6, 0.16);
    gl.position.set(i * 4.6, 7.35, -3.5);
    scene.add(gl);
  }

  // Hoop assembly
  const hoopGroup = new THREE.Group();
  hoopGroup.position.set(0, 0, HOOP_Z);
  scene.add(hoopGroup);

  const padMat = new THREE.MeshStandardMaterial({ color: 0x132645, roughness: 0.55 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x2a3240, metalness: 0.72, roughness: 0.3 });
  const stanchion = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.19, 3.65, 14), steelMat);
  stanchion.position.set(0, 1.82, -0.95);
  hoopGroup.add(stanchion);
  const stanchionPad = new THREE.Mesh(new THREE.BoxGeometry(0.46, 2.0, 0.46), padMat);
  stanchionPad.position.set(0, 1.0, -0.95);
  hoopGroup.add(stanchionPad);
  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 1.0), steelMat);
  arm.position.set(0, 3.35, -0.48);
  hoopGroup.add(arm);

  const backboard = new THREE.Mesh(
    new THREE.BoxGeometry(2.2, 1.35, 0.08),
    new THREE.MeshPhysicalMaterial({ color: 0xeef6ff, transparent: true, opacity: 0.52, roughness: 0.06, clearcoat: 1 })
  );
  backboard.position.set(0, 3.44, 0);
  hoopGroup.add(backboard);
  const boardEdge = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.BoxGeometry(2.24, 1.39, 0.09)),
    new THREE.LineBasicMaterial({ color: 0xd4b36a })
  );
  boardEdge.position.set(0, 3.44, 0);
  hoopGroup.add(boardEdge);
  const shooterBox = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.BoxGeometry(0.66, 0.50, 0.1)),
    new THREE.LineBasicMaterial({ color: 0xf8f5ee })
  );
  shooterBox.position.set(0, 3.24, 0.01);
  hoopGroup.add(shooterBox);

  const rimMesh = new THREE.Mesh(
    new THREE.TorusGeometry(RIM_R, 0.028, 12, 32),
    new THREE.MeshStandardMaterial({ color: 0xd94f26, emissive: 0x3b1206, metalness: 0.65, roughness: 0.25 })
  );
  rimMesh.rotation.x = Math.PI / 2;
  rimMesh.position.set(0, RIM_Y, RIM_Z_LOCAL);
  hoopGroup.add(rimMesh);

  // Articulated net strands
  const netGroup = new THREE.Group();
  netGroup.position.set(0, RIM_Y, RIM_Z_LOCAL);
  hoopGroup.add(netGroup);
  const netMat = new THREE.MeshBasicMaterial({ color: 0xf8f5ee, transparent: true, opacity: 0.88 });
  const netStrands = [];
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const strand = new THREE.Mesh(new THREE.CylinderGeometry(0.010, 0.007, 0.44, 5), netMat);
    strand.position.set(Math.cos(a) * (RIM_R * 0.84), -0.22, Math.sin(a) * (RIM_R * 0.84));
    strand.rotation.z = Math.cos(a) * 0.18;
    strand.rotation.x = -Math.sin(a) * 0.18;
    netGroup.add(strand);
    netStrands.push({ mesh: strand, a });
  }

  // Player avatar (actively controlled!)
  let disposed = false;
  let playerAv = null;
  let defAv = null;
  const pPos = new THREE.Vector3(0, 0, 1.4);
  const pVel = new THREE.Vector3();
  let pYaw = Math.PI;
  let pJumpY = 0;
  let pJumpPhase = 0;
  let pShootAnim = 0;
  let dribblePhase = 0;
  let isMoving = false;
  const handWorld = new THREE.Vector3();
  const armTarget = new THREE.Vector3();
  const armPole = new THREE.Vector3();
  const armFingers = new THREE.Vector3();

  loadCustomAvatar(Save.settings.avatar).then(av => {
    if (disposed) { disposeTree(av.root); return; }
    av.root.name = 'Basketball player';
    av.root.position.copy(pPos);
    av.root.rotation.y = pYaw;
    playerAv = {
      ...av,
      rightArm: avatarArm(av.root, 'Right'),
      leftArm: avatarArm(av.root, 'Left'),
      rightHand: avatarBone(av.root, 'RightHand', 'Palm.R'),
      leftHand: avatarBone(av.root, 'LeftHand', 'Palm.L'),
      spine: avatarBone(av.root, 'Spine1', 'Spine', 'Abdomen'),
      spineRest: null,
    };
    playerAv.spineRest = playerAv.spine?.quaternion.clone() || null;
    scene.add(av.root);
  }).catch(() => {});

  // Animated defender (shifts passively across the paint; doesn't block player movement)
  loadCustomAvatar({ gender: 'male', outfit: 'sport', clothingColor: '#8a2c3b', hairStyle: 'short' }).then(def => {
    if (disposed) { disposeTree(def.root); return; }
    def.root.name = 'Basketball defender';
    def.root.position.set(1.2, 0, -4.3);
    def.root.rotation.y = 0;
    defAv = def;
    scene.add(def.root);
  }).catch(() => {});

  // Basketball & ground shadow
  const ball = new THREE.Mesh(
    new THREE.SphereGeometry(BALL_R, 22, 18),
    new THREE.MeshStandardMaterial({ map: basketballTexture(), roughness: 0.48, metalness: 0.04 })
  );
  scene.add(ball);
  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.21, 18),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.36 })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.02;
  scene.add(shadow);

  // Subtle aiming arc preview dots
  const dots = [];
  for (let i = 0; i < 14; i++) {
    const d = new THREE.Mesh(
      new THREE.SphereGeometry(0.032, 6, 6),
      new THREE.MeshBasicMaterial({ color: 0xd4b36a, transparent: true, opacity: 0.65 - i * 0.04 })
    );
    d.visible = false;
    scene.add(d);
    dots.push(d);
  }

  // Player court ring indicator
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.42, 0.50, 28),
    new THREE.MeshBasicMaterial({ color: 0xd4b36a, transparent: true, opacity: 0.55, side: THREE.DoubleSide })
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.015;
  scene.add(ring);

  // UI Overlay
  const ui = document.createElement('div');
  ui.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:20;font-family:system-ui,sans-serif;color:#f8f5ee';
  ui.innerHTML = `
    <div id="nh-bar" class="game-top-bar" style="position:fixed;top:54px;left:50%;transform:translateX(-50%);display:flex;gap:6px;flex-wrap:wrap;justify-content:center;max-width:calc(100vw - 24px);pointer-events:auto;background:rgba(13,20,36,.9);padding:6px 10px;border-radius:12px;border:1px solid rgba(212,179,106,.45);align-items:center;font-size:12px">
      <button data-nh="mode:arcade" style="background:#d4b36a;color:#0f172a;border:none;border-radius:6px;padding:6px 9px;min-height:32px;font-weight:800;cursor:pointer">TIMED 60s</button>
      <button data-nh="mode:3pt" style="background:#1e293b;color:#f8f5ee;border:none;border-radius:6px;padding:6px 9px;min-height:32px;font-weight:700;cursor:pointer">3-PT CONTEST</button>
      <button data-nh="mode:practice" style="background:#1e293b;color:#f8f5ee;border:none;border-radius:6px;padding:6px 9px;min-height:32px;font-weight:700;cursor:pointer">PRACTICE</button>
      <span style="opacity:.4">|</span>
      <button data-nh="diff" style="background:#0f172a;color:#d4b36a;border:1px solid #d4b36a;border-radius:6px;padding:6px 9px;min-height:32px;font-weight:700;cursor:pointer">DIFF: EASY</button>
    </div>
    <div id="nh-callout" style="position:fixed;top:112px;left:50%;transform:translateX(-50%);max-width:calc(100vw - 24px);text-align:center;font-size:24px;font-weight:900;color:#d4b36a;text-shadow:0 2px 12px rgba(0,0,0,.9);opacity:0;transition:opacity .2s"></div>
    <div id="nh-shot-badge" style="position:fixed;bottom:92px;left:50%;transform:translateX(-50%);font-size:11px;font-weight:800;letter-spacing:.1em;color:#e8d39f;background:rgba(13,20,36,.82);padding:3px 10px;border-radius:999px;border:1px solid rgba(212,179,106,.35)">MIDRANGE · 2 PT</div>
    <div id="nh-tut" class="game-tut-bar" style="position:fixed;bottom:118px;left:50%;transform:translateX(-50%);max-width:calc(100vw - 24px);text-align:center;background:rgba(13,20,36,.9);border:1px solid #d4b36a;border-radius:10px;padding:7px 14px;font-size:12px;color:#f1f5f9">
      Move: <b>WASD / Arrows / Stick</b> · Sprint: <b>Shift</b> · Hold &amp; Release <b>Space / Click</b> in the green zone to shoot!
    </div>
    <div class="game-power-bar" style="position:fixed;bottom:64px;left:50%;transform:translateX(-50%);width:min(270px,calc(100vw - 32px));height:18px;background:rgba(10,14,26,.92);border:2px solid #475569;border-radius:10px;overflow:hidden">
      <div id="nh-sweet" style="position:absolute;left:53%;width:22%;top:0;bottom:0;background:rgba(111,174,140,.42);border-left:2px solid #6fae8c;border-right:2px solid #6fae8c"></div>
      <div id="nh-power" style="height:100%;width:0%;background:linear-gradient(90deg,#8fb3d9,#6fae8c,#d4b36a,#df5252)"></div>
    </div>
  `;
  document.body.appendChild(ui);

  // Game state
  let mode = 'arcade', difficulty = 'easy';
  let score = 0, made = 0, shotsFired = 0, streak = 0, bestStreak = 0;
  let timer = 60, ballsLeft = 15, elapsed = 0, calloutTimer = 0, netPulse = 0;
  let state = 'dribbling'; // 'dribbling' | 'shooting' | 'in_flight'
  let power = 0, charging = false, powerDir = 1, wasDown = false;
  let hitRim = false, hitBoard = false, scoredThisShot = false;
  let shotTimer = 0, releasePower = 0.64, currentShotInfo = classifyShot(0, 1.4, 0, HOOP_Z + RIM_Z_LOCAL);
  let paused = false, over = false;
  let releaseOrigin = new THREE.Vector3();
  const ballVel = new THREE.Vector3();
  const ballSpin = new THREE.Vector3();
  let lastRacketBounce = 0;
  let dribbleSoundCooldown = 0;
  let aimOffset = 0;
  const _tmpRim = new THREE.Vector3();
  const _tmpVec = new THREE.Vector3();
  const _camTarget = new THREE.Vector3();
  const _camLook = new THREE.Vector3();

  function getRimWorld(out = _tmpRim) {
    return out.set(hoopGroup.position.x, RIM_Y, hoopGroup.position.z + RIM_Z_LOCAL);
  }

  function setCallout(text, color = '#d4b36a') {
    const el = ui.querySelector('#nh-callout');
    if (!el) return;
    el.textContent = text;
    el.style.color = color;
    el.style.opacity = '1';
    calloutTimer = 1.35;
  }

  function resetPossession(reposition = false) {
    state = 'dribbling';
    hitRim = false;
    hitBoard = false;
    scoredThisShot = false;
    charging = false;
    power = 0;
    powerDir = 1;
    pShootAnim = 0;
    pJumpY = 0;
    pJumpPhase = 0;
    shotTimer = 0;
    ballVel.set(0, 0, 0);
    ballSpin.set(0, 0, 0);
    if (reposition) {
      if (mode === '3pt') {
        const rackIdx = clamp(Math.floor((15 - ballsLeft) / 3), 0, 4);
        const rx = [-3.9, -2.0, 0, 2.0, 3.9][rackIdx];
        pPos.set(rx, 0, -0.55 - Math.abs(rx) * -0.15);
      } else {
        pPos.set(0, 0, 1.4);
      }
      pVel.set(0, 0, 0);
    }
    const rimW = getRimWorld();
    pYaw = Math.atan2(rimW.x - pPos.x, rimW.z - pPos.z) + Math.PI;
  }

  function syncModeButtons() {
    ui.querySelectorAll('[data-nh^="mode:"]').forEach(b => {
      const m = b.dataset.nh.split(':')[1];
      b.style.background = m === mode ? '#d4b36a' : '#1e293b';
      b.style.color = m === mode ? '#0f172a' : '#f8f5ee';
    });
    const dBtn = ui.querySelector('[data-nh="diff"]');
    if (dBtn) dBtn.textContent = `DIFF: ${difficulty.toUpperCase()}`;
  }

  function startSession() {
    score = 0; made = 0; shotsFired = 0; streak = 0; bestStreak = 0;
    timer = 60; ballsLeft = 15; elapsed = 0; over = false; paused = false;
    hoopGroup.position.x = 0;
    resetPossession(true);
    syncModeButtons();
    lastBannerKey = '';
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

  function computeShotVelocity(origin, rimWorld, pwr, info, aimX = 0) {
    const dx = (rimWorld.x + aimX) - origin.x;
    const dz = rimWorld.z - origin.z;
    const horizDist = Math.max(0.6, Math.hypot(dx, dz));
    const powerErr = pwr - info.sweet;
    // Physically scaled apex based on shot distance (layups lower, 3PT higher arc)
    const apexAboveRim = info.type === 'LAYUP' ? 0.55 : info.type === '3-PT' ? 1.55 : 1.15;
    const peakY = Math.max(rimWorld.y + apexAboveRim, origin.y + 0.8);
    const vy0 = Math.sqrt(2 * GRAVITY * Math.max(0.25, peakY - origin.y));
    const tUp = vy0 / GRAVITY;
    const tDown = Math.sqrt(Math.max(0.05, 2 * (peakY - rimWorld.y) / GRAVITY));
    const flightT = clamp(tUp + tDown, 0.55, 1.85);
    // Power error scales distance & vertical release realistically
    const rangeScale = 1 + powerErr * 0.42;
    const vx = (dx / flightT) * rangeScale;
    const vz = (dz / flightT) * rangeScale;
    const vy = vy0 + powerErr * (horizDist > 4 ? 1.4 : 0.9);
    return new THREE.Vector3(vx, vy, vz);
  }

  function releaseBall() {
    if (state !== 'shooting') return;
    state = 'in_flight';
    shotsFired++;
    hitRim = false;
    hitBoard = false;
    scoredThisShot = false;
    shotTimer = 0;

    const rimWorld = getRimWorld();
    releaseOrigin.set(pPos.x, (playerAv ? 2.08 : 1.95) + pJumpY, pPos.z - 0.18);
    ball.position.copy(releaseOrigin);
    ballVel.copy(computeShotVelocity(releaseOrigin, rimWorld, releasePower, currentShotInfo, aimOffset));
    ballSpin.set(-9.5, 0, -aimOffset * 2.0);
    Audio.sfx('shoot');
    if (mode === '3pt') ballsLeft--;
  }

  function beginShot() {
    if (state !== 'dribbling') return;
    const rimWorld = getRimWorld();
    currentShotInfo = classifyShot(pPos.x, pPos.z, rimWorld.x, rimWorld.z);
    releasePower = clamp(power, 0.08, 1);
    state = 'shooting';
    pShootAnim = 0;
    pJumpPhase = 0;
    charging = false;
    power = 0;
    powerDir = 1;
    // Face hoop on shot
    pYaw = Math.atan2(rimWorld.x - pPos.x, rimWorld.z - pPos.z) + Math.PI;
    const tut = ui.querySelector('#nh-tut');
    if (tut) tut.style.display = 'none';
  }

  function updateBanner() {
    const tStr = mode === 'arcade' ? `${Math.ceil(timer)}s` : mode === '3pt' ? `${ballsLeft} BALLS` : 'FREE PLAY';
    const key = `${score}|${made}/${shotsFired}|${tStr}|${streak}`;
    if (key === lastBannerKey) return;
    lastBannerKey = key;
    bCtx.fillStyle = '#0d1526';
    bCtx.fillRect(0, 0, 512, 128);
    bCtx.strokeStyle = '#d4b36a';
    bCtx.lineWidth = 6;
    bCtx.strokeRect(4, 4, 504, 120);
    bCtx.fillStyle = mode === 'arcade' && timer <= 10 ? '#df5252' : '#d4b36a';
    bCtx.font = 'bold 20px system-ui, sans-serif';
    bCtx.textAlign = 'center';
    bCtx.fillText(`GRAND HOOPS · ${tStr}`, 256, 36);
    bCtx.fillStyle = '#f8f5ee';
    bCtx.font = 'bold 48px ui-monospace, monospace';
    bCtx.fillText(`${score}`, 140, 96);
    bCtx.fillStyle = '#6fae8c';
    bCtx.font = 'bold 30px system-ui, sans-serif';
    bCtx.fillText(`${made}/${shotsFired}`, 340, 90);
    bCtx.fillStyle = '#e8d39f';
    bCtx.font = 'bold 18px system-ui, sans-serif';
    bCtx.fillText(streak >= 2 ? `STREAK ×${streak}` : 'SCORE', 450, 90);
    bannerTex.needsUpdate = true;
  }

  function updateHud() {
    const status = mode === 'arcade' ? `${Math.ceil(timer)}s` : mode === '3pt' ? `${ballsLeft} BALLS` : 'PRACTICE';
    ctx.hud({
      score,
      level: streak >= 3 ? `FIRE ×${Math.min(5, streak)}` : `${currentShotInfo.type} · ${difficulty.toUpperCase()}`,
      lives: status,
      extra: `${made}/${shotsFired} MADE`,
    });
  }

  function animateAvatar(dt) {
    if (!playerAv) return;
    const speed = Math.hypot(pVel.x, pVel.z);
    isMoving = speed > 0.25 && state === 'dribbling';

    if (state === 'shooting' || pJumpY > 0.01) {
      playerAv.animator.play('Idle', { fade: 0.08 });
    } else if (isMoving) {
      playerAv.animator.play(speed > 4.2 ? 'Running' : 'Walking', { fade: 0.14, speed: clamp(speed / 3.4, 0.85, 1.45) });
    } else {
      playerAv.animator.play('Idle', { fade: 0.16 });
    }
    playerAv.animator.update(dt);

    // Jump shot knee bend -> elevation -> release -> landing
    let kneeDip = 0;
    if (state === 'shooting') {
      pShootAnim += dt;
      if (pShootAnim < 0.14) {
        kneeDip = -0.18 * (pShootAnim / 0.14);
        pJumpY = 0;
      } else {
        const airT = pShootAnim - 0.14;
        const jumpHeight = currentShotInfo.type === 'LAYUP' ? 0.56 : 0.44;
        pJumpY = Math.max(0, Math.sin(clamp(airT / 0.46, 0, 1) * Math.PI) * jumpHeight);
        if (airT >= 0.12) releaseBall();
      }
    } else if (pJumpY > 0 || pJumpPhase > 0) {
      pShootAnim += dt;
      const airT = pShootAnim - 0.14;
      const jumpHeight = currentShotInfo.type === 'LAYUP' ? 0.56 : 0.44;
      pJumpY = Math.max(0, Math.sin(clamp(airT / 0.46, 0, 1) * Math.PI) * jumpHeight);
      if (airT > 0.46) { pJumpY = 0; pJumpPhase = 0; }
    }

    playerAv.root.position.set(pPos.x, kneeDip + pJumpY, pPos.z);
    playerAv.root.rotation.y = pYaw;
    if (playerAv.spine && playerAv.spineRest) {
      playerAv.spine.quaternion.copy(playerAv.spineRest);
      if (state === 'shooting') playerAv.spine.rotateX(0.14);
      else if (isMoving) playerAv.spine.rotateX(0.09);
    }
    playerAv.root.updateMatrixWorld(true);

    // Arm IK: dribbling bounce vs jump-shot elevation & follow-through
    const forward = new THREE.Vector3(-Math.sin(pYaw), 0, -Math.cos(pYaw));
    const right = new THREE.Vector3(-forward.z, 0, forward.x);
    if (state === 'dribbling') {
      const dribbleBounce = Math.abs(Math.sin(dribblePhase));
      armTarget.copy(pPos).addScaledVector(right, 0.34).addScaledVector(forward, 0.28);
      armTarget.y = 0.72 + dribbleBounce * 0.26;
      armPole.copy(right).add(new THREE.Vector3(0, -0.5, 0)).normalize();
      armFingers.copy(armTarget).add(new THREE.Vector3(0, -0.15, 0));
      if (playerAv.rightArm) poseAvatarArm(playerAv.rightArm, armTarget, armPole, armFingers, EQUIPMENT_GRIPS.basketball);
      if (playerAv.leftArm) {
        _tmpVec.copy(pPos).addScaledVector(right, -0.32).addScaledVector(forward, 0.24);
        _tmpVec.y = 0.96;
        poseAvatarArm(playerAv.leftArm, _tmpVec, right.clone().negate().add(new THREE.Vector3(0, -0.5, 0)).normalize(), null, EQUIPMENT_GRIPS.relaxed);
      }
    } else if (state === 'shooting' || pShootAnim < 0.65) {
      const lift = clamp((pShootAnim - 0.05) / 0.2, 0, 1);
      const ballGrip = pShootAnim > 0.24 ? EQUIPMENT_GRIPS.relaxed : EQUIPMENT_GRIPS.basketball;
      armTarget.copy(pPos).addScaledVector(right, 0.14).addScaledVector(forward, 0.26 + lift * 0.2);
      armTarget.y = 1.45 + pJumpY + lift * 0.68;
      armPole.copy(right).add(new THREE.Vector3(0, -0.3, -0.4)).normalize();
      armFingers.copy(armTarget).addScaledVector(forward, 0.22).add(new THREE.Vector3(0, 0.12, 0));
      if (playerAv.rightArm) poseAvatarArm(playerAv.rightArm, armTarget, armPole, armFingers, ballGrip);
      if (playerAv.leftArm) {
        _tmpVec.copy(pPos).addScaledVector(right, -0.12).addScaledVector(forward, 0.24);
        _tmpVec.y = 1.42 + pJumpY + lift * 0.48;
        poseAvatarArm(playerAv.leftArm, _tmpVec, right.clone().negate().add(new THREE.Vector3(0, -0.3, -0.4)).normalize(), null, ballGrip);
      }
    }
    playerAv.root.updateMatrixWorld(true);
  }

  return {
    id, title: 'GRAND HOOPS', scene, camera,
    start() { Save.countPlay(id); ctx.achieve(`${id}:play`); startSession(); updateHud(); },
    pause() { paused = true; charging = false; },
    resume() { paused = false; },
    restart() { startSession(); updateHud(); },
    dispose() { disposed = true; ui.remove(); fx.dispose(); disposeTree(scene); },
    qa: () => ({
      id, score, level: 1, lives: mode === 'arcade' ? Math.ceil(timer) : ballsLeft,
      shotsFired, made, streak, bestStreak, mode, difficulty, power,
      inFlight: state === 'in_flight', state,
      ball: ball.position.toArray(),
      player: [pPos.x, pPos.y + pJumpY, pPos.z],
      shotType: currentShotInfo.type,
      isMoving, netPulse,
      callout: ui.querySelector('#nh-callout')?.textContent || '',
    }),
    update(dt) {
      if (paused || over) return;
      dt = Math.min(dt, 0.04);
      elapsed += dt;

      if (calloutTimer > 0) {
        calloutTimer -= dt;
        if (calloutTimer <= 0) {
          const el = ui.querySelector('#nh-callout');
          if (el) el.style.opacity = '0';
        }
      }
      if (netPulse > 0) {
        netPulse = Math.max(0, netPulse - dt * 2.4);
        const ripple = Math.sin(netPulse * 16) * 0.22 * netPulse;
        netStrands.forEach(({ mesh, a }, idx) => {
          const sway = Math.sin(netPulse * 18 + idx * 0.55) * 0.14 * netPulse;
          mesh.position.x = Math.cos(a) * (RIM_R * (0.84 + ripple));
          mesh.position.z = Math.sin(a) * (RIM_R * (0.84 + ripple));
          mesh.rotation.z = Math.cos(a) * (0.18 + sway);
          mesh.rotation.x = -Math.sin(a) * (0.18 + sway);
        });
      }

      // Move hoop subtly on harder arcade modes
      if (difficulty === 'hard' && mode !== 'practice') {
        hoopGroup.position.x = Math.sin(elapsed * 1.25) * 1.15;
      } else if (difficulty === 'medium' && mode === 'arcade') {
        hoopGroup.position.x = Math.sin(elapsed * 0.65) * 0.55;
      } else {
        hoopGroup.position.x = 0;
      }

      // Defender passively shades the ball
      if (defAv) {
        const defTargetX = clamp(pPos.x * 0.55 + hoopGroup.position.x * 0.4, -2.4, 2.4);
        defAv.root.position.x = damp(defAv.root.position.x, defTargetX, 3.2, dt);
        defAv.root.position.z = damp(defAv.root.position.z, -4.3, 2, dt);
        defAv.root.rotation.y = Math.atan2(pPos.x - defAv.root.position.x, pPos.z - defAv.root.position.z);
        defAv.animator.play(Math.abs(defTargetX - defAv.root.position.x) > 0.2 ? 'Walking' : 'Idle', { fade: 0.15 });
        defAv.animator.update(dt);
      }

      if (mode === 'arcade') {
        timer -= dt;
        if (timer <= 0) {
          timer = 0;
          over = true;
          updateHud();
          ctx.gameOver(score);
          return;
        }
      }

      const rimWorld = getRimWorld();
      const ax = Input.axis();
      const sprinting = Input.down('run');

      // Player court movement (always responsive while dribbling!)
      if (state === 'dribbling') {
        const maxSpeed = sprinting ? 6.2 : 4.2;
        const targetVx = ax.x * maxSpeed;
        const targetVz = -ax.y * maxSpeed; // W/Up moves toward hoop (-Z)
        pVel.x = damp(pVel.x, targetVx, 11, dt);
        pVel.z = damp(pVel.z, targetVz, 11, dt);
        pPos.x = clamp(pPos.x + pVel.x * dt, COURT_MIN_X, COURT_MAX_X);
        pPos.z = clamp(pPos.z + pVel.z * dt, COURT_MIN_Z, COURT_MAX_Z);

        // Gently keep outside hoop stanchion
        const dHoop = Math.hypot(pPos.x - hoopGroup.position.x, pPos.z - (HOOP_Z + 0.4));
        if (dHoop < 0.95) {
          const pushX = (pPos.x - hoopGroup.position.x) / (dHoop || 1);
          const pushZ = (pPos.z - (HOOP_Z + 0.4)) / (dHoop || 1);
          pPos.x = hoopGroup.position.x + pushX * 0.95;
          pPos.z = HOOP_Z + 0.4 + pushZ * 0.95;
        }

        const speed = Math.hypot(pVel.x, pVel.z);
        const wantYaw = speed > 0.4 && !charging
          ? Math.atan2(pVel.x, pVel.z) + Math.PI
          : Math.atan2(rimWorld.x - pPos.x, rimWorld.z - pPos.z) + Math.PI;
        let diffYaw = wantYaw - pYaw;
        while (diffYaw > Math.PI) diffYaw -= Math.PI * 2;
        while (diffYaw < -Math.PI) diffYaw += Math.PI * 2;
        pYaw += diffYaw * clamp(dt * 9, 0, 1);

        dribblePhase += dt * (speed > 0.35 ? 10.5 : 6.2);
        dribbleSoundCooldown = Math.max(0, dribbleSoundCooldown - dt);
        if (Math.abs(Math.sin(dribblePhase)) < 0.14 && dribbleSoundCooldown <= 0) {
          dribbleSoundCooldown = 0.28;
          Audio.sfx('bounce', { vol: 0.08 });
        }

        currentShotInfo = classifyShot(pPos.x, pPos.z, rimWorld.x, rimWorld.z);
        const badge = ui.querySelector('#nh-shot-badge');
        if (badge) badge.textContent = `${currentShotInfo.label} · ${currentShotInfo.basePts === 300 ? '3 PT' : '2 PT'}`;
        const sweetEl = ui.querySelector('#nh-sweet');
        if (sweetEl) {
          sweetEl.style.left = `${Math.round((currentShotInfo.sweet - currentShotInfo.tol) * 100)}%`;
          sweetEl.style.width = `${Math.round(currentShotInfo.tol * 200)}%`;
        }

        // Mouse fine-aim offset while holding shot
        if (Math.abs(Input.look.dx) > 0) aimOffset = clamp(aimOffset + Input.look.dx * 0.0025, -0.75, 0.75);
        else aimOffset = damp(aimOffset, 0, 4, dt);
      } else {
        pVel.multiplyScalar(Math.exp(-8 * dt));
      }

      animateAvatar(dt);
      ring.position.set(pPos.x, 0.015, pPos.z);

      const fireHeld = Input.down('fire') || Input.pointer.down;

      if (state === 'dribbling') {
        if (fireHeld) {
          charging = true;
          const spd = difficulty === 'easy' ? 0.92 : difficulty === 'medium' ? 1.18 : 1.45;
          power += powerDir * dt * spd;
          if (power >= 1) { power = 1; powerDir = -1; }
          if (power <= 0) { power = 0; powerDir = 1; }
        } else if (charging && wasDown) {
          beginShot();
        }

        // Position ball synced to right hand / court bounce
        const dribbleBounce = Math.abs(Math.sin(dribblePhase));
        if (playerAv?.rightHand && !charging) {
          playerAv.rightHand.getWorldPosition(handWorld);
          const groundY = BALL_R;
          ball.position.set(handWorld.x, THREE.MathUtils.lerp(groundY, handWorld.y - 0.08, dribbleBounce), handWorld.z);
        } else {
          const fwd = new THREE.Vector3(-Math.sin(pYaw), 0, -Math.cos(pYaw));
          const rgt = new THREE.Vector3(-fwd.z, 0, fwd.x);
          ball.position.copy(pPos).addScaledVector(rgt, charging ? 0.12 : 0.34).addScaledVector(fwd, 0.32);
          ball.position.y = charging ? 1.48 : THREE.MathUtils.lerp(BALL_R, 0.92, dribbleBounce);
        }
        ball.rotation.x += dt * (Math.hypot(pVel.x, pVel.z) * 2.2);

        // Trajectory preview dots
        const previewPwr = charging ? power : currentShotInfo.sweet;
        const pOrigin = _tmpVec.set(pPos.x, 2.08, pPos.z - 0.18);
        const pVelPreview = computeShotVelocity(pOrigin, rimWorld, previewPwr, currentShotInfo, aimOffset);
        for (let i = 0; i < dots.length; i++) {
          const t = (i + 1) * 0.075;
          const py = pOrigin.y + pVelPreview.y * t - 0.5 * GRAVITY * t * t;
          dots[i].visible = py > BALL_R;
          dots[i].position.set(
            pOrigin.x + pVelPreview.x * t,
            py,
            pOrigin.z + pVelPreview.z * t
          );
        }
      } else if (state === 'shooting') {
        dots.forEach(d => { d.visible = false; });
        if (playerAv?.rightHand) {
          playerAv.rightHand.getWorldPosition(handWorld);
          ball.position.copy(handWorld).add(new THREE.Vector3(0, 0.09, 0));
        }
      } else if (state === 'in_flight') {
        shotTimer += dt;
        dots.forEach(d => { d.visible = false; });

        const prevX = ball.position.x, prevY = ball.position.y, prevZ = ball.position.z;
        ball.position.x += ballVel.x * dt;
        ball.position.y += ballVel.y * dt - 0.5 * GRAVITY * dt * dt;
        ball.position.z += ballVel.z * dt;
        ballVel.y -= GRAVITY * dt;
        ball.rotation.x += ballSpin.x * dt;
        ball.rotation.z += ballSpin.z * dt;

        const rx = rimWorld.x, rz = rimWorld.z;
        const tol = difficulty === 'easy' ? 0.065 : difficulty === 'medium' ? 0.035 : 0.015;
        const crossedRim = prevY >= RIM_Y && ball.position.y < RIM_Y && ballVel.y < 0;
        if (crossedRim && !scoredThisShot) {
          const frac = clamp((prevY - RIM_Y) / Math.max(0.0001, prevY - ball.position.y), 0, 1);
          const cx = prevX + (ball.position.x - prevX) * frac;
          const cz = prevZ + (ball.position.z - prevZ) * frac;
          const cDist = Math.hypot(cx - rx, cz - rz);
          if (cDist < RIM_R - BALL_R * 0.4 + tol) {
            scoredThisShot = true;
            made++;
            streak++;
            bestStreak = Math.max(bestStreak, streak);
            netPulse = 1;
            const swish = !hitRim && !hitBoard;
            const mult = Math.min(5, streak);
            const pts = (currentShotInfo.basePts + (swish ? 75 : 0)) * mult;
            score += pts;
            if (score >= 1500) ctx.achieve('neon-hoops:score');
            if (streak >= 5) ctx.achieve('neon-hoops:streak');
            Audio.sfx('cheer');
            fx.burst(new THREE.Vector3(rx, RIM_Y, rz), swish ? 0x6fae8c : 0xd4b36a, 24);
            setCallout(
              swish ? `SWISH ${currentShotInfo.label}! +${pts}`
                : hitBoard ? `BANK ${currentShotInfo.label}! +${pts}`
                : `${currentShotInfo.label}! +${pts}`,
              swish ? '#6fae8c' : '#d4b36a'
            );
          }
        }

        // Backboard collision
        const bz = hoopGroup.position.z + 0.06;
        if (!scoredThisShot && ball.position.z - BALL_R < bz && ball.position.z > hoopGroup.position.z - 0.35 &&
            Math.abs(ball.position.x - hoopGroup.position.x) < 1.12 &&
            ball.position.y > 2.75 && ball.position.y < 4.15 && ballVel.z < 0) {
          ballVel.z = -ballVel.z * 0.56;
          ballVel.y += 0.25;
          ball.position.z = bz + BALL_R;
          hitBoard = true;
          Audio.sfx('hit');
        }

        // Rim torus collision
        const hDist = Math.hypot(ball.position.x - rx, ball.position.z - rz);
        if (!scoredThisShot && Math.abs(ball.position.y - RIM_Y) < BALL_R + 0.045 &&
            hDist > RIM_R - BALL_R * 0.52 && hDist < RIM_R + BALL_R + 0.03) {
          const nx = (ball.position.x - rx) / (hDist || 1);
          const nz = (ball.position.z - rz) / (hDist || 1);
          const nowT = elapsed;
          if (nowT - lastRacketBounce > 0.08) {
            lastRacketBounce = nowT;
            ballVel.x = ballVel.x * -0.35 + nx * 1.35;
            ballVel.z = ballVel.z * -0.35 + nz * 1.35;
            ballVel.y = Math.max(0.8, Math.abs(ballVel.y) * 0.45 + 0.9);
            hitRim = true;
            Audio.sfx('hit');
          }
        }

        // Court bounce & rebound
        if (ball.position.y < BALL_R) {
          ball.position.y = BALL_R;
          ballVel.y = Math.abs(ballVel.y) * 0.58;
          ballVel.x *= 0.82;
          ballVel.z *= 0.82;
          if (ballVel.y > 0.9) Audio.sfx('bounce', { vol: 0.25 });
          if (!scoredThisShot && ballVel.y < 1.35 && shotTimer > 1.0) {
            streak = 0;
            setCallout('MISSED', '#94a3b8');
          }
          if ((ballVel.y < 1.1 && shotTimer > 1.15) || shotTimer > 3.2) {
            if (mode === '3pt' && ballsLeft <= 0) {
              over = true;
              updateHud();
              ctx.gameOver(score);
              return;
            }
            resetPossession(mode === '3pt');
          }
        } else if (shotTimer > 3.6 || ball.position.z < -9.4 || ball.position.z > 8.2 || Math.abs(ball.position.x) > 8.8) {
          if (!scoredThisShot) streak = 0;
          if (mode === '3pt' && ballsLeft <= 0) {
            over = true;
            updateHud();
            ctx.gameOver(score);
            return;
          }
          resetPossession(mode === '3pt');
        }
      }

      wasDown = fireHeld;
      const pEl = ui.querySelector('#nh-power');
      if (pEl) pEl.style.width = `${Math.round(power * 100)}%`;

      // Dynamic camera following player while keeping basket clearly in view
      _camTarget.set(
        clamp(pPos.x * 0.62, -4.2, 4.2),
        state === 'in_flight' ? 3.25 : 2.95,
        clamp(pPos.z + 5.1, 2.2, 9.2)
      );
      _camLook.set(
        hoopGroup.position.x * 0.7 + pPos.x * 0.3,
        state === 'in_flight' ? clamp(ball.position.y * 0.5 + 1.4, 1.8, 3.8) : 2.25,
        state === 'in_flight' ? clamp((ball.position.z + HOOP_Z) * 0.5, HOOP_Z, 0) : HOOP_Z + 0.6
      );
      camera.position.lerp(_camTarget, clamp(dt * 4.5, 0, 1));
      camera.lookAt(_camLook);

      shadow.position.set(ball.position.x, 0.02, ball.position.z);
      shadow.scale.setScalar(clamp(1 - ball.position.y * 0.13, 0.32, 1));
      fx.update(dt);
      updateBanner();
      updateHud();
    },
  };
}

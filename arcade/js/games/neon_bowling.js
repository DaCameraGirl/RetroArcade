import * as THREE from 'three';
import { Input } from '../core/input.js';
import { Audio } from '../core/audio.js';
import { Save } from '../core/save.js';
import { Fx } from '../core/fx.js';
import { pbr, canvasTexture, disposeTree, loadModel } from '../core/assets.js';
import { avatarBone, avatarArm, poseAvatarFingers, EQUIPMENT_GRIPS, loadCustomAvatar } from '../lobby/avatar.js';

const clamp = THREE.MathUtils.clamp;
const BALL_RADIUS = .21;
const PIN_RADIUS = .12;
const PIN_MASS = .24;
const PHYSICS_STEP = 1 / 180;

const BALL_WEIGHTS = [
  { lb: 8, color: 0x28536a, speedMul: 1.12, mass: 0.72, hookMul: 1.25 },
  { lb: 10, color: 0x4d6958, speedMul: 1.06, mass: 0.86, hookMul: 1.12 },
  { lb: 12, color: 0x672b3b, speedMul: 1.00, mass: 1.00, hookMul: 1.00 },
  { lb: 14, color: 0x77603e, speedMul: 0.94, mass: 1.18, hookMul: 0.88 },
  { lb: 16, color: 0x29384c, speedMul: 0.88, mass: 1.36, hookMul: 0.78 },
];

const AI_OPPONENTS = {
  easy: { name: 'Rookie Riley', skill: 0.45 },
  medium: { name: 'Pro Vance', skill: 0.72 },
  hard: { name: 'Champ Sterling', skill: 0.92 },
};

function makeLaneTexture() {
  return canvasTexture(256, 512, (g, w, h) => {
    g.fillStyle = '#e2cfae';
    g.fillRect(0, 0, w, h);
    // Polished maple boards
    for (let i = 0; i < 32; i++) {
      // Pale natural maple, not orange: the Grand palette avoids brown.
      const shade = 208 + ((i * 37) % 24);
      g.fillStyle = `rgb(${shade}, ${Math.floor(shade * 0.88)}, ${Math.floor(shade * 0.72)})`;
      g.fillRect((i / 32) * w, 0, w / 32 + 1, h);
    }
    // Foul line
    g.fillStyle = '#111827';
    g.fillRect(0, h * 0.82, w, 6);
    // Targeting arrows
    g.fillStyle = '#24345a';
    for (let i = -3; i <= 3; i++) {
      const ax = w * 0.5 + i * 26;
      const ay = h * 0.62 - Math.abs(i) * 10;
      g.beginPath();
      g.moveTo(ax, ay - 10);
      g.lineTo(ax - 5, ay + 6);
      g.lineTo(ax + 5, ay + 6);
      g.closePath();
      g.fill();
    }
    // Approach dots
    for (let i = -3; i <= 3; i++) {
      g.beginPath();
      g.arc(w * 0.5 + i * 26, h * 0.88, 3, 0, Math.PI * 2);
      g.fill();
    }
  });
}

function makePinTexture() {
  return canvasTexture(128, 128, (g, w, h) => {
    g.fillStyle = '#f8fafc';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#ef4444';
    g.fillRect(0, h * 0.22, w, h * 0.08);
    g.fillRect(0, h * 0.34, w, h * 0.06);
  });
}

function computeBowlingScores(rolls) {
  const frames = [];
  let idx = 0;
  let total = 0;
  for (let f = 0; f < 10; f++) {
    if (f < 9) {
      const r1 = rolls[idx];
      if (r1 === undefined) { frames.push({ r1: '', r2: '', total: null }); continue; }
      if (r1 === 10) {
        const b1 = rolls[idx + 1], b2 = rolls[idx + 2];
        const frameScore = (b1 !== undefined && b2 !== undefined) ? 10 + b1 + b2 : null;
        if (frameScore !== null) total += frameScore;
        frames.push({ r1: 'X', r2: '', total: frameScore !== null ? total : null });
        idx += 1;
      } else {
        const r2 = rolls[idx + 1];
        if (r2 === undefined) {
          frames.push({ r1: r1 === 0 ? '-' : String(r1), r2: '', total: null });
          idx += 1;
        } else {
          const isSpare = r1 + r2 === 10;
          const b1 = rolls[idx + 2];
          const frameScore = isSpare ? (b1 !== undefined ? 10 + b1 : null) : (r1 + r2);
          if (frameScore !== null) total += frameScore;
          frames.push({
            r1: r1 === 0 ? '-' : String(r1),
            r2: isSpare ? '/' : (r2 === 0 ? '-' : String(r2)),
            total: frameScore !== null ? total : null,
          });
          idx += 2;
        }
      }
    } else {
      // 10th frame
      const r1 = rolls[idx], r2 = rolls[idx + 1], r3 = rolls[idx + 2];
      if (r1 === undefined) { frames.push({ r1: '', r2: '', r3: '', total: null }); continue; }
      const s1 = r1 === 10 ? 'X' : (r1 === 0 ? '-' : String(r1));
      const s2 = r2 === undefined ? '' : (r1 !== 10 && r1 + r2 === 10 ? '/' : (r2 === 10 ? 'X' : (r2 === 0 ? '-' : String(r2))));
      const bonusSpare = r1 === 10 && r2 !== undefined && r2 !== 10 && r3 !== undefined && r2 + r3 === 10;
      const s3 = r3 === undefined ? '' : (bonusSpare ? '/' : r3 === 10 ? 'X' : (r3 === 0 ? '-' : String(r3)));
      const needsThird = r1 === 10 || (r2 !== undefined && r1 + r2 === 10);
      const complete = r2 !== undefined && (!needsThird || r3 !== undefined);
      const frameScore = complete ? r1 + r2 + (r3 || 0) : null;
      if (frameScore !== null) total += frameScore;
      frames.push({ r1: s1, r2: s2, r3: s3, total: frameScore !== null ? total : null });
    }
  }
  return { frames, total };
}

export function createNeonBowling(ctx) {
  const id = 'neon-bowling';
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#364159');
  scene.fog = new THREE.Fog('#c6b7a4', 28, 55);
  scene.add(new THREE.HemisphereLight(0xfff4dc, 0x544b42, 2.2));
  const key = new THREE.DirectionalLight(0xffe8c0, 2.2);
  key.position.set(2.5, 8.5, 5.5);
  scene.add(key);

  const camera = new THREE.PerspectiveCamera(46, innerWidth / innerHeight, 0.1, 60);
  const baseCamPos = new THREE.Vector3(0, 3.15, 12.3);
  const camLook = new THREE.Vector3(0, 0.35, -3.0);
  const camLookTarget = new THREE.Vector3(0, 0.35, -3.0);
  const camPosTarget = new THREE.Vector3();
  camera.position.copy(baseCamPos);
  camera.lookAt(camLook);
  const removeResizeListener = ctx.renderer.onResize?.((width, height) => {
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    const wasCompact = isCompactViewport;
    layoutBowlingOverlay(width);
    if (wasCompact !== isCompactViewport) renderOverlay();
  });

  // Warm architectural shell around the playable lanes.
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(24, 28),
    pbr('carpet', { color: 0x2c3a5e, repeat: 4, roughness: 0.92 })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -0.18;
  scene.add(floor);
  const wallMat = pbr('plaster', { color: 0x3e5280, repeat: 2, roughness: 0.82 });
  const walnut = pbr('brushed', { color: 0x313942, repeat: 2, roughness: .46, metal: true });
  const brass = new THREE.MeshStandardMaterial({ color: 0xa68a5d, metalness: 0.72, roughness: 0.32 });
  for (const x of [-7.2, 7.2]) {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(0.25, 5.2, 25), wallMat);
    wall.position.set(x, 2.4, -0.3); scene.add(wall);
    const dado = new THREE.Mesh(new THREE.BoxGeometry(0.3, 1.05, 25), walnut);
    dado.position.set(x - Math.sign(x) * 0.02, 0.4, -0.3); scene.add(dado);
  }
  const rearWall = new THREE.Mesh(new THREE.BoxGeometry(15, 5.2, 0.25), wallMat);
  rearWall.position.set(0, 2.4, -8.1); scene.add(rearWall);
  const rearPanel = new THREE.Mesh(new THREE.BoxGeometry(15, 1.1, 0.3), walnut);
  rearPanel.position.set(0, 0.48, -7.95); scene.add(rearPanel);
  const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(15, 25), pbr('ceiling', { color: 0xf2e9d8, repeat: 3, roughness: 0.8 }));
  ceiling.rotation.x = Math.PI / 2; ceiling.position.set(0, 4.95, -0.3); scene.add(ceiling);
  for (const x of [-3.4, 0, 3.4]) for (const z of [-5, -1, 3]) {
    const fixture = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.24, 0.07, 20), brass);
    fixture.position.set(x, 4.89, z); scene.add(fixture);
    if (x === 0) {
      const lamp = new THREE.PointLight(0xffdfad, 3.2, 8, 2);
      lamp.position.set(x, 4.7, z); scene.add(lamp);
    }
  }

  const laneTex = makeLaneTexture();
  const laneMat = new THREE.MeshStandardMaterial({ map: laneTex, roughness: 0.18, metalness: 0.08 });
  const pinTex = makePinTexture();
  const pinMat = new THREE.MeshStandardMaterial({ map: pinTex, roughness: 0.22, metalness: 0.05 });

  // Build 3 polished lanes (Center = active lane, Left/Right = neighbor lanes for resort atmosphere)
  const approachApronMat = new THREE.MeshStandardMaterial({ color: 0xd8c39f, roughness: 0.24, metalness: 0.05 });
  for (const lx of [-3.4, 0, 3.4]) {
    const lane = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.16, 15.2), laneMat);
    lane.position.set(lx, -0.09, -0.4);
    scene.add(lane);
    // Extend approach deck behind z=7.2 so the bowler's full 8.1 -> 6.2 approach stands on maple.
    const apron = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.16, 2.2), approachApronMat);
    apron.position.set(lx, -0.09, 8.3);
    scene.add(apron);
    for (const gx of [-1.28, 1.28]) {
      const gutter = new THREE.Mesh(
        new THREE.BoxGeometry(0.24, 0.08, 17.4),
        new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.4 })
      );
      gutter.position.set(lx + gx, -0.1, 0.7);
      scene.add(gutter);
      const rail = new THREE.Mesh(
        new THREE.BoxGeometry(0.06, 0.06, 17.4),
        brass
      );
      rail.position.set(lx + gx * 1.09, 0.02, 0.7);
      scene.add(rail);
    }
    // Overhead masking unit at pin deck
    const mask = new THREE.Mesh(
      new THREE.BoxGeometry(2.7, 1.25, 0.6),
      walnut
    );
    mask.position.set(lx, 1.45, -6.2);
    scene.add(mask);
    const maskTrim = new THREE.Mesh(
      new THREE.BoxGeometry(2.6, 0.08, 0.08),
      brass
    );
    maskTrim.position.set(lx, 0.85, -5.88);
    scene.add(maskTrim);
  }

  // Ball return hood & track on the left of center lane
  const returnTrack = new THREE.Mesh(
    new THREE.BoxGeometry(0.24, 0.12, 12.2),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.6, roughness: 0.3 })
  );
  returnTrack.position.set(-1.55, 0.08, 0.8);
  scene.add(returnTrack);
  const returnHood = new THREE.Mesh(
    new THREE.BoxGeometry(0.68, 0.55, 1.15),
    new THREE.MeshStandardMaterial({ color: 0x54565a, metalness: 0.6, roughness: 0.3 })
  );
  returnHood.position.set(-1.62, 0.32, 6.2);
  scene.add(returnHood);
  // Display balls on return rack
  BALL_WEIGHTS.forEach((bw, idx) => {
    const rb = new THREE.Mesh(
      new THREE.SphereGeometry(0.18, 12, 10),
      new THREE.MeshPhysicalMaterial({ color: bw.color, metalness: 0.35, roughness: 0.18, clearcoat: 1 })
    );
    rb.position.set(-1.62, 0.68, 5.8 + idx * 0.22);
    scene.add(rb);
  });

  // Animated Pinsetter Sweep Bar & Rack (center lane)
  const sweepBar = new THREE.Mesh(
    new THREE.BoxGeometry(2.28, 0.16, 0.14),
    new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.75, roughness: 0.25 })
  );
  sweepBar.position.set(0, 1.25, -4.4);
  scene.add(sweepBar);

  const pinGeo = new THREE.LatheGeometry([
    [0, 0], [.075, 0], [.095, .025], [.102, .09], [.093, .16],
    [.067, .24], [.055, .31], [.059, .38], [.052, .42], [.035, .47], [0, .48],
  ].map(([radius, y]) => new THREE.Vector2(radius, y)), 24);
  pinGeo.translate(0, -0.24, 0);
  const ballMat = new THREE.MeshPhysicalMaterial({ color: BALL_WEIGHTS[2].color, metalness: 0.38, roughness: 0.16, clearcoat: 1 });
  const ball = new THREE.Group();
  ball.name = 'Bowling ball';
  const ballFallback = new THREE.Mesh(new THREE.SphereGeometry(BALL_RADIUS, 18, 14), ballMat);
  ball.add(ballFallback);
  scene.add(ball);

  const aimArrow = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.42, 8), new THREE.MeshBasicMaterial({ color: 0xd8bd72 }));
  aimArrow.rotation.order = 'YXZ';
  aimArrow.rotation.x = -Math.PI / 2;
  scene.add(aimArrow);

  const spinArc = new THREE.Mesh(new THREE.RingGeometry(0.24, 0.29, 20), new THREE.MeshBasicMaterial({ color: 0x8fb3d9, side: THREE.DoubleSide, transparent: true, opacity: 0.75 }));
  spinArc.rotation.x = -Math.PI / 2;
  scene.add(spinArc);

  const fx = new Fx(scene, ctx.renderer.preset.particles, 260);

  // Overlay UI for 10-frame scoreboard, weight/spin/power, and mode selection
  const overlay = document.createElement('div');
  overlay.id = 'bowling-overlay';
  overlay.style.cssText = 'position:fixed;left:50%;bottom:16px;transform:translateX(-50%);z-index:15;pointer-events:auto;background:rgba(9,6,24,0.88);border:1px solid rgba(143,179,217,0.45);border-radius:12px;padding:10px 14px;color:#f8fafc;font:600 12px/1.3 system-ui,sans-serif;min-width:min(94vw,680px);backdrop-filter:blur(6px)';
  document.body.appendChild(overlay);
  let isCompactViewport = innerWidth <= 640;
  let compactCardOpen = false;
  function layoutBowlingOverlay(width = innerWidth) {
    const compact = width <= 640;
    isCompactViewport = compact;
    overlay.style.top = compact ? (document.body.classList.contains('touch') ? '96px' : '52px') : '';
    overlay.style.bottom = compact ? 'auto' : '16px';
    overlay.style.width = compact ? 'min(96vw, 680px)' : '';
    overlay.style.minWidth = compact ? '0' : 'min(94vw,680px)';
    overlay.style.maxHeight = compact ? '44vh' : '';
    overlay.style.overflowY = compact ? 'auto' : '';
    overlay.style.padding = compact ? '7px 10px' : '10px 14px';
  }
  layoutBowlingOverlay();

  let mode = 'solo'; // 'solo' | 'vs-ai' | '2p' | 'tournament' | 'practice'
  let aiDiff = 'medium';
  let tourneyRound = 0; // 0: QF, 1: SF, 2: Final
  let weightIdx = 2; // 12 lb default
  let spin = 0; // -5..+5
  let aimX = 0, aimAngle = 0;
  let charging = false, power = 0.78, powerDir = 1;
  let rolling = false, rollTimer = 0, pinsetterTimer = 0;
  let needsNeutral = false, aiDelay = 0, pinSettle = 0, inPit = false;
  let gutter = false, releaseSpin = 0, physicsTime = 0;
  let lastDelivery = null;
  let playerDeliveries = 0, opponentDeliveries = 0;
  let bx = 0, bz = 5.95, vx = 0, vz = 0;
  let pins = [];
  let players = [];
  let activePlayer = 0;
  let currentFrame = 0; // 0..9
  let rollInFrame = 0; // 0..2
  let standingBeforeRoll = 10;
  let shotsFired = 0, paused = false, over = false, elapsed = 0;
  let consecutiveStrikes = 0;
  let pinAsset = null, ballAssetLoaded = false, pinAssetLoaded = false;
  let avatarDisposed = false, bowler = null, releasePose = 1, approachTime = 0;
  let deliveryX = 0, deliveryByPlayer = false;
  let ballReleased = false, autoApproaching = false, autoApproachTimer = 0;
  let handOffsetX = 0.20, launchSwing = 0, launchElbow = -0.34;
  const heldBall = new THREE.Vector3();
  // Pinsetter cycle: knocked pins are swept into the pit and a fresh rack is
  // lowered, all inside the pinsetter window so delivery timing is unchanged.
  const sweeping = [];
  let pinsetterDuration = 1, spine = null;
  const callout = document.createElement('div');
  callout.className = 'bowling-callout';
  callout.style.cssText = 'position:fixed;left:50%;top:24%;transform:translate(-50%,-50%) scale(.9);pointer-events:none;z-index:16;font:900 clamp(26px,6vw,58px)/1 system-ui,sans-serif;letter-spacing:.06em;color:#fff4d6;text-shadow:0 3px 18px rgba(0,0,0,.7);opacity:0;transition:opacity .25s,transform .25s;text-align:center';
  document.body.appendChild(callout);
  let calloutTimer = 0;
  function showCallout(text, color = '#fff4d6', sub = '') {
    callout.innerHTML = `${text}${sub ? `<div style="font-size:.34em;letter-spacing:.12em;margin-top:6px;color:#e2e8f0">${sub}</div>` : ''}`;
    callout.style.color = color; callout.style.opacity = '1'; callout.style.transform = 'translate(-50%,-50%) scale(1)';
    calloutTimer = 1.5;
  }
  function startPinsetter(duration) { pinsetterTimer = pinsetterDuration = duration; }
  loadCustomAvatar(Save.settings.avatar).then(avatar => {
    if (avatarDisposed) return;
    const arm = avatarBone(avatar.root, 'RightArm', 'UpperArm.R');
    const foreArm = avatarBone(avatar.root, 'RightForeArm', 'LowerArm.R');
    const leftArm = avatarBone(avatar.root, 'LeftArm', 'UpperArm.L');
    const hand = avatarBone(avatar.root, 'RightHand', 'MiddleHand.R');
    const leftUpLeg = avatarBone(avatar.root, 'LeftUpLeg', 'UpperLeg.L');
    const rightUpLeg = avatarBone(avatar.root, 'RightUpLeg', 'UpperLeg.R');
    const leftLeg = avatarBone(avatar.root, 'LeftLeg', 'LowerLeg.L');
    const rightLeg = avatarBone(avatar.root, 'RightLeg', 'LowerLeg.R');
    const rightArmRig = avatarArm(avatar.root, 'Right');
    const leftArmRig = avatarArm(avatar.root, 'Left');
    bowler = {
      ...avatar, arm, foreArm, leftArm, hand, rightArmRig, leftArmRig,
      leftUpLeg, rightUpLeg, leftLeg, rightLeg,
      armRest: arm?.quaternion.clone(), foreArmRest: foreArm?.quaternion.clone(),
      leftArmRest: leftArm?.quaternion.clone(),
      leftUpLegRest: leftUpLeg?.quaternion.clone(), rightUpLegRest: rightUpLeg?.quaternion.clone(),
      leftLegRest: leftLeg?.quaternion.clone(), rightLegRest: rightLeg?.quaternion.clone(),
      lastGripOpen: null,
      swingAngle: 0, elbowAngle: -0.34, leanAngle: 0, balanceAngle: 0, slideBlend: 0,
    };
    if (rightArmRig) poseAvatarFingers(rightArmRig, EQUIPMENT_GRIPS.bowling);
    if (leftArmRig) poseAvatarFingers(leftArmRig, EQUIPMENT_GRIPS.relaxed);
    spine = avatarBone(avatar.root, 'Spine', 'Abdomen');
    bowler.spineRest = spine?.quaternion.clone();
    avatar.root.name = 'Bowling participant';
    avatar.root.rotation.y = Math.PI;
    avatar.root.position.set(0, 0, 0);
    avatar.root.scale.setScalar(.91);
    avatar.root.updateMatrixWorld(true);
    if (hand) {
      hand.getWorldPosition(heldBall);
      if (Math.abs(heldBall.x) > 0.05) handOffsetX = clamp(heldBall.x, 0.12, 0.35);
    }
    avatar.root.position.set(-handOffsetX, 0, READY_Z);
    scene.add(avatar.root);
  }).catch(error => console.warn('Bowling avatar unavailable', error));

  // Ready stance behind the dots (8.1), a multi-step approach while charging
  // up to the foul line (6.2), a bent-knee slide lunge with synced pendulum
  // release at releasePose ≈ 0.25, then a smooth turn and walk back during pinsetter.
  const READY_Z = 8.1, LINE_Z = 6.2, RELEASE_POSE_AT = 0.25, AUTO_APPROACH_DURATION = 0.35;
  function poseBowler(dt) {
    if (!bowler) return;
    const human = rolling || pinsetterTimer > 0 ? deliveryByPlayer : !players[activePlayer]?.isAI;
    bowler.root.visible = human;
    if (!bowler.root.visible) return;
    if (autoApproaching) {
      approachTime = Math.min(0.9, (autoApproachTimer / AUTO_APPROACH_DURATION) * 0.9);
    } else if (charging) {
      approachTime = Math.min(0.9, approachTime + dt);
    } else if (!rolling) {
      approachTime = Math.max(0, approachTime - dt * 2.5);
    }
    releasePose = rolling ? Math.min(1, releasePose + dt / 0.68) : 1;
    const approach = THREE.MathUtils.smoothstep(approachTime, 0, 0.9);
    const activeApproach = charging || autoApproaching;
    const stride = THREE.MathUtils.smoothstep(releasePose, 0, RELEASE_POSE_AT);
    let targetZ = READY_Z - (READY_Z - LINE_Z) * approach;
    if (rolling) targetZ = LINE_Z - 0.18 * stride;
    if (pinsetterTimer > 0) targetZ = READY_Z;

    const returning = pinsetterTimer > 0 && Math.abs(bowler.root.position.z - READY_Z) > 0.12;
    const walking = (activeApproach && approachTime < 0.88) || returning;
    const targetX = (rolling ? deliveryX : aimX) - handOffsetX;
    const xRate = rolling && !ballReleased ? 26 : 15;
    bowler.root.position.x = THREE.MathUtils.damp(bowler.root.position.x, targetX, xRate, dt);
    bowler.root.position.z = THREE.MathUtils.damp(bowler.root.position.z, targetZ, rolling ? 16 : 9, dt);
    bowler.root.position.y = 0;

    // Smooth shortest-angle yaw turn during return & ready recovery (no 1-frame snap)
    const targetYaw = returning ? 0 : Math.PI;
    const yawDiff = ((targetYaw - bowler.root.rotation.y + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
    bowler.root.rotation.y += yawDiff * (1 - Math.exp(-9 * dt));

    bowler.animator.play(walking ? 'Walking' : 'Idle', { fade: 0.16, speed: walking ? (autoApproaching ? 1.55 : 1.15) : 1 });
    bowler.animator.update(dt);

    const lungeCurve = rolling && deliveryByPlayer ? Math.sin(Math.PI * clamp((releasePose - 0.02) / 0.98, 0, 1)) : 0;
    const targetSlide = pinsetterTimer > 0 ? 0 : lungeCurve;
    bowler.slideBlend = THREE.MathUtils.damp(bowler.slideBlend, targetSlide, pinsetterTimer > 0 ? 9 : 16, dt);
    const lunge = bowler.slideBlend;
    if (lunge > 0.005) {
      if (bowler.leftUpLeg && bowler.leftUpLegRest) {
        bowler.leftUpLeg.quaternion.copy(bowler.leftUpLegRest);
        bowler.leftUpLeg.rotateX(-0.56 * lunge);
      }
      if (bowler.leftLeg && bowler.leftLegRest) {
        bowler.leftLeg.quaternion.copy(bowler.leftLegRest);
        bowler.leftLeg.rotateX(0.84 * lunge);
      }
      if (bowler.rightUpLeg && bowler.rightUpLegRest) {
        bowler.rightUpLeg.quaternion.copy(bowler.rightUpLegRest);
        bowler.rightUpLeg.rotateX(0.28 * lunge);
      }
      if (bowler.rightLeg && bowler.rightLegRest) {
        bowler.rightLeg.quaternion.copy(bowler.rightLegRest);
        bowler.rightLeg.rotateX(0.36 * lunge);
      }
    }

    let targetLean = 0;
    let targetSwing = 0;
    let targetElbow = -0.26;
    let targetBalance = 0;
    if (pinsetterTimer > 0) {
      targetLean = 0;
      targetSwing = 0;
      targetElbow = -0.18;
      targetBalance = 0;
    } else if (rolling) {
      targetLean = 0.40 * Math.sin(Math.PI * Math.min(1, releasePose * 1.1));
      if (releasePose <= RELEASE_POSE_AT) {
        const k = THREE.MathUtils.smoothstep(releasePose, 0, RELEASE_POSE_AT);
        targetSwing = THREE.MathUtils.lerp(launchSwing, 0.18, k);
        targetElbow = THREE.MathUtils.lerp(launchElbow, -0.12, k);
      } else {
        const k = clamp((releasePose - RELEASE_POSE_AT) / (1 - RELEASE_POSE_AT), 0, 1);
        targetSwing = 0.18 + Math.sin(k * Math.PI * 0.85) * 0.82;
        targetElbow = -0.12 - k * 0.56;
      }
      targetBalance = Math.sin(Math.PI * Math.min(1, releasePose * 1.1));
    } else {
      targetLean = activeApproach ? 0.14 * approach : 0;
      targetSwing = activeApproach
        ? -0.68 * approach - 0.18 * Math.sin(approachTime * 6.5) * (1 - approach)
        : 0;
      targetElbow = -0.34 - (activeApproach ? 0.18 * approach : 0);
      targetBalance = activeApproach ? approach * 0.68 : 0;
    }

    const poseRate = pinsetterTimer > 0 ? 8 : (rolling ? 26 : 14);
    bowler.leanAngle = THREE.MathUtils.damp(bowler.leanAngle, targetLean, poseRate, dt);
    bowler.swingAngle = THREE.MathUtils.damp(bowler.swingAngle, targetSwing, poseRate, dt);
    bowler.elbowAngle = THREE.MathUtils.damp(bowler.elbowAngle, targetElbow, poseRate, dt);
    bowler.balanceAngle = THREE.MathUtils.damp(bowler.balanceAngle, targetBalance, poseRate, dt);

    if (spine && bowler.spineRest) {
      spine.quaternion.copy(bowler.spineRest);
      spine.rotateX(bowler.leanAngle);
    }
    if (bowler.arm) {
      bowler.arm.quaternion.copy(bowler.armRest);
      bowler.arm.rotateX(bowler.swingAngle);
    }
    if (bowler.foreArm && bowler.foreArmRest) {
      bowler.foreArm.quaternion.copy(bowler.foreArmRest);
      bowler.foreArm.rotateX(bowler.elbowAngle);
    }
    if (bowler.rightArmRig) {
      const gripOpen = rolling && deliveryByPlayer && releasePose >= RELEASE_POSE_AT;
      if (bowler.lastGripOpen !== gripOpen) {
        bowler.lastGripOpen = gripOpen;
        poseAvatarFingers(bowler.rightArmRig, gripOpen ? EQUIPMENT_GRIPS.relaxed : EQUIPMENT_GRIPS.bowling);
      }
    }
    if (bowler.leftArm && bowler.leftArmRest) {
      bowler.leftArm.quaternion.copy(bowler.leftArmRest);
      bowler.leftArm.rotateZ(-bowler.balanceAngle * 0.55);
      bowler.leftArm.rotateX(bowler.balanceAngle * 0.28);
    }
  }
  const assetErrors = [];

  function cloneEquipment(root) {
    const copy = root.clone(true);
    copy.traverse(obj => {
      if (!obj.isMesh) return;
      obj.geometry = obj.geometry.clone();
      obj.material = Array.isArray(obj.material)
        ? obj.material.map(material => material.clone()) : obj.material.clone();
      obj.castShadow = obj.receiveShadow = true;
    });
    return copy;
  }

  function pinVisual() {
    if (!pinAsset) return new THREE.Mesh(pinGeo, pinMat);
    const group = new THREE.Group();
    const shape = cloneEquipment(pinAsset);
    shape.position.y = -0.25;
    group.add(shape);
    return group;
  }

  function setBallColor() {
    const color = players[activePlayer]?.isAI ? 0x266b86 : BALL_WEIGHTS[weightIdx].color;
    ballMat.color.setHex(color);
    ball.traverse(obj => {
      if (obj.isMesh && obj.material?.name === 'Burgundy resin') obj.material.color.setHex(color);
    });
  }

  loadModel('bowling_pin').then(gltf => {
    pinAsset = gltf.scene;
    pinAssetLoaded = true;
    for (const pin of pins) {
      const old = pin.mesh;
      const replacement = pinVisual();
      replacement.position.copy(old.position);
      replacement.rotation.copy(old.rotation);
      replacement.visible = old.visible;
      scene.remove(old);
      scene.add(replacement);
      pin.mesh = replacement;
    }
  }).catch(error => { assetErrors.push(`Bowling pin GLB: ${error.message}`); renderOverlay(); });
  loadModel('bowling_ball').then(gltf => {
    ball.remove(ballFallback);
    const modelBall = cloneEquipment(gltf.scene);
    modelBall.scale.setScalar(1);
    ball.add(modelBall);
    ballAssetLoaded = true;
    setBallColor();
  }).catch(error => { assetErrors.push(`Bowling ball GLB: ${error.message}`); renderOverlay(); });

  function setupPins(resetAll = true) {
    if (resetAll) {
      for (const p of pins) {
        if (p.swept) continue;
        sweeping.push({ mesh: p.mesh, x: p.mesh.position.x, y: p.mesh.position.y, z: p.mesh.position.z });
      }
      pins = [];
      for (let row = 0; row < 4; row++) {
        for (let col = 0; col <= row; col++) {
          const px = (col - row * 0.5) * 0.34;
          const pz = -5.0 - row * 0.32;
          const m = pinVisual();
          m.position.set(px, 0.25, pz);
          scene.add(m);
          pins.push({ mesh: m, x: px, z: pz, vx: 0, vz: 0, tilt: 0, fallX: 0, fallZ: 0, down: false, scored: false, fresh: true });
        }
      }
      standingBeforeRoll = 10;
    } else {
      // Clear fallen pins, keep standing pins upright
      for (const p of pins) {
        if (p.down && !p.scored) {
          p.scored = true; p.swept = true;
          sweeping.push({ mesh: p.mesh, x: p.mesh.position.x, y: p.mesh.position.y, z: p.mesh.position.z });
        }
        p.fresh = false;
      }
      standingBeforeRoll = pins.filter(p => !p.down).length;
    }
    // Outside a pinsetter cycle (new game, next tournament round) clear at once.
    if (pinsetterTimer <= 0) {
      for (const item of sweeping) scene.remove(item.mesh);
      sweeping.length = 0;
      for (const p of pins) p.fresh = false;
    }
  }

  function resetBall() {
    rolling = false;
    ballReleased = false;
    autoApproaching = false;
    autoApproachTimer = 0;
    rollTimer = 0;
    bx = aimX;
    bz = 5.95;
    vx = vz = 0;
    charging = false;
    // A new delivery always needs a press that begins after the lane is ready.
    needsNeutral = true;
    aiDelay = 0;
    ball.visible = false;
    setBallColor();
  }

  function initPlayers() {
    if (mode === 'solo' || mode === 'practice') {
      players = [{ name: 'YOU', isAI: false, rolls: [], score: 0 }];
    } else if (mode === '2p') {
      players = [
        { name: 'PLAYER 1', isAI: false, rolls: [], score: 0 },
        { name: 'PLAYER 2', isAI: false, rolls: [], score: 0 },
      ];
    } else if (mode === 'vs-ai') {
      players = [
        { name: 'YOU', isAI: false, rolls: [], score: 0 },
        { name: AI_OPPONENTS[aiDiff].name.toUpperCase(), isAI: true, rolls: [], score: 0 },
      ];
    } else {
      const roundDiffs = ['easy', 'medium', 'hard'];
      const opp = AI_OPPONENTS[roundDiffs[tourneyRound]];
      players = [
        { name: 'YOU', isAI: false, rolls: [], score: 0 },
        { name: `${opp.name.toUpperCase()} (R${tourneyRound + 1})`, isAI: true, rolls: [], score: 0 },
      ];
    }
    activePlayer = 0;
    currentFrame = 0;
    rollInFrame = 0;
    consecutiveStrikes = 0;
  }

  function renderOverlay() {
    const p = players[activePlayer];
    const bw = BALL_WEIGHTS[weightIdx];
    const laneStatus = inPit && rolling ? 'PINS SETTLING'
      : rolling ? `${p.name} · BALL IN PLAY`
      : pinsetterTimer > 0 ? 'BALL RETURN'
      : p.isAI ? `${p.name} · OPPONENT TURN`
      : `${p.name} · HOLD AND RELEASE OR SELECT BOWL`;
    const modesHtml = [
      ['solo', 'SOLO'],
      ['vs-ai', 'VS AI'],
      ['2p', '2P LOCAL'],
      ['tournament', 'TOURNAMENT'],
      ['practice', 'PRACTICE'],
    ].map(([m, label]) => `<button data-mode="${m}" style="padding:3px 7px;border-radius:6px;border:1px solid ${mode === m ? '#8fb3d9' : '#334155'};background:${mode === m ? '#0e7490' : '#0f172a'};color:#fff;cursor:pointer;font-size:10px">${label}</button>`).join('');

    const rowsHtml = players.map((pl, pi) => {
      const { frames, total } = computeBowlingScores(pl.rolls);
      pl.score = total;
      const cells = frames.map((fr, fi) => {
        const cur = pi === activePlayer && fi === currentFrame;
        return `<div style="border:1px solid ${cur ? '#d8bd72' : '#334155'};padding:2px 3px;text-align:center;min-width:34px;background:${cur ? 'rgba(216,189,114,0.12)' : 'transparent'}">
          <div style="font-size:9px;color:#94a3b8">${fi + 1}</div>
          <div style="font-size:10px;letter-spacing:1px">${fr.r1 || '&nbsp;'} ${fr.r2 || ''} ${fr.r3 || ''}</div>
          <div style="font-size:11px;color:#8fb3d9">${fr.total !== null ? fr.total : ''}</div>
        </div>`;
      }).join('');
      return `<div style="display:flex;align-items:center;gap:6px;margin-top:4px">
        <div style="min-width:92px;font-size:11px;color:${pi === activePlayer ? '#d8bd72' : '#cbd5e1'}">${pl.name}</div>
        <div style="display:flex;gap:2px;overflow-x:auto">${cells}</div>
        <div style="min-width:42px;text-align:right;font-size:13px;color:#6fae8c">${total}</div>
      </div>`;
    }).join('');

    const totalScore = players[activePlayer]?.score ?? 0;
    const compactToggle = isCompactViewport
      ? `<button type="button" data-bowling-toggle style="padding:2px 7px;border-radius:5px;border:1px solid #8fb3d9;background:#152a4e;color:#e2e8f0;font-size:10px;cursor:pointer">${compactCardOpen ? 'Card ▴' : 'Card ▾'}</button>`
      : '';
    const cardHidden = isCompactViewport && !compactCardOpen;

    overlay.innerHTML = `
      ${isCompactViewport ? `
        <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;margin-bottom:4px;font-size:11px">
          <span style="color:#d8bd72">F${Math.min(10, currentFrame + 1)}/10 · ${totalScore} pts · ${bw.lb}lb</span>
          <div style="display:flex;gap:4px;align-items:center">
            <span>Spin:</span>
            <button data-act="s-" style="padding:2px 6px;background:#1e293b;color:#fff;border:1px solid #475569;border-radius:4px;cursor:pointer">◀</button>
            <span style="color:#8fb3d9;min-width:20px;text-align:center">${spin > 0 ? `+${spin}` : spin}</span>
            <button data-act="s+" style="padding:2px 6px;background:#1e293b;color:#fff;border:1px solid #475569;border-radius:4px;cursor:pointer">▶</button>
            ${compactToggle}
          </div>
        </div>
      ` : ''}
      <div data-bowling-card style="${cardHidden ? 'display:none;' : ''}">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:5px">
          <div style="display:flex;gap:4px;flex-wrap:wrap">${modesHtml}</div>
          <div style="display:flex;gap:6px;align-items:center;font-size:11px">
            <button data-act="w-" style="padding:2px 6px;background:#1e293b;color:#fff;border:1px solid #475569;border-radius:4px;cursor:pointer">-</button>
            <span style="color:#d8bd72">${bw.lb} lb</span>
            <button data-act="w+" style="padding:2px 6px;background:#1e293b;color:#fff;border:1px solid #475569;border-radius:4px;cursor:pointer">+</button>
            ${isCompactViewport ? '' : `
              <span style="margin-left:6px">Spin:</span>
              <button data-act="s-" style="padding:2px 6px;background:#1e293b;color:#fff;border:1px solid #475569;border-radius:4px;cursor:pointer">◀</button>
              <span style="color:#8fb3d9;min-width:22px;text-align:center">${spin > 0 ? `+${spin}` : spin}</span>
              <button data-act="s+" style="padding:2px 6px;background:#1e293b;color:#fff;border:1px solid #475569;border-radius:4px;cursor:pointer">▶</button>
            `}
          </div>
        </div>
      </div>
      <div style="display:flex;flex-wrap:wrap;gap:4px 10px;font-size:11px;align-items:center">
        <label>Release <input type="range" data-bowl="release" min="-92" max="92" value="${Math.round(aimX * 100)}"></label>
        <label>Angle <input type="range" data-bowl="angle" min="-14" max="14" value="${Math.round(aimAngle * 100)}"></label>
        <label>Power <input type="range" data-bowl="power" min="0" max="100" value="${Math.round(power * 100)}"></label>
        <button type="button" data-bowl-release ${rolling || over || pinsetterTimer > 0 || p.isAI || autoApproaching ? 'disabled' : ''}>Bowl</button>
      </div>
      <div data-bowling-turn style="color:#b8ddf4;font-size:11px;font-weight:700;letter-spacing:.04em">${laneStatus}</div>
      <div style="${cardHidden ? 'display:none;' : ''}">
        ${mode === 'practice' ? `<div style="font-size:11px;color:#94a3b8">PRACTICE MODE · Frame reset after 2 rolls · Turn: ${p.name}</div>` : rowsHtml}
      </div>
      ${assetErrors.length ? `<div style="color:#fca5a5">Equipment load error: ${assetErrors.join('; ')}</div>` : ''}
    `;
  }

  overlay.addEventListener('click', e => {
    if (e.target.closest('[data-bowling-toggle]')) {
      compactCardOpen = !compactCardOpen;
      renderOverlay();
      return;
    }
    if (e.target.closest('[data-bowl-release]')) {
      if (!rolling && !paused && !over && pinsetterTimer <= 0 && !players[activePlayer]?.isAI && !autoApproaching && !charging) {
        autoApproaching = true;
        autoApproachTimer = 0;
        needsNeutral = true;
        renderOverlay();
      }
      return;
    }
    const m = e.target.closest('[data-mode]')?.dataset.mode;
    if (m) {
      mode = m;
      tourneyRound = 0;
      reset();
      return;
    }
    const act = e.target.closest('[data-act]')?.dataset.act;
    if (!act || rolling) return;
    if (act === 'w-') weightIdx = Math.max(0, weightIdx - 1);
    if (act === 'w+') weightIdx = Math.min(BALL_WEIGHTS.length - 1, weightIdx + 1);
    if (act === 's-') spin = Math.max(-5, spin - 1);
    if (act === 's+') spin = Math.min(5, spin + 1);
    setBallColor();
    renderOverlay();
  });

  overlay.addEventListener('input', e => {
    if (rolling || paused || over || players[activePlayer]?.isAI) return;
    const { bowl } = e.target.dataset;
    const value = Number(e.target.value) / 100;
    if (bowl === 'release') aimX = value;
    if (bowl === 'angle') aimAngle = value;
    if (bowl === 'power') power = value;
  });

  const onSpinKey = e => {
    if (e.code !== 'BracketLeft' && e.code !== 'BracketRight') return;
    if (rolling || over) return;
    spin = clamp(spin + (e.code === 'BracketRight' ? 1 : -1), -5, 5);
    renderOverlay();
  };
  window.addEventListener('keydown', onSpinKey);

  function reset() {
    aimX = 0;
    aimAngle = 0;
    power = 0.82;
    powerDir = 1;
    spin = 0;
    lastDelivery = null;
    over = false;
    paused = false;
    elapsed = 0;
    shotsFired = 0;
    playerDeliveries = 0;
    opponentDeliveries = 0;
    releasePose = 1;
    inPit = false;
    approachTime = 0;
    pinsetterTimer = 0;
    sweepBar.position.y = 1.25;
    initPlayers();
    setupPins(true);
    resetBall();
    needsNeutral = Input.down('fire') || Input.pointer.down;
    renderOverlay();
    ctx.hud({ score: 0, lives: 10, level: mode === 'tournament' ? `R${tourneyRound + 1} · F1/10` : 'FRAME 1/10' });
  }

  function launchBall(customAimX, customAngle, customPower, customSpin) {
    if (rolling || paused || over || pinsetterTimer > 0) return;
    rolling = true;
    autoApproaching = false;
    autoApproachTimer = 0;
    needsNeutral = true;
    charging = false;
    rollTimer = 0;
    pinSettle = 0;
    inPit = false;
    gutter = false;
    physicsTime = 0;
    ball.visible = true;
    shotsFired++;
    const bw = BALL_WEIGHTS[weightIdx];
    const ax = customAimX ?? aimX;
    deliveryX = ax;
    deliveryByPlayer = !players[activePlayer]?.isAI;
    if (deliveryByPlayer) playerDeliveries++;
    else opponentDeliveries++;
    releasePose = 0;
    launchSwing = bowler ? bowler.swingAngle : 0;
    launchElbow = bowler ? bowler.elbowAngle : -0.34;
    ballReleased = !deliveryByPlayer || !bowler?.hand;
    const pwr = customPower ?? power;
    // Release timing: past 92% the arm muscles the ball and the line pulls subtly; more spin magnifies it.
    const overpower = Math.max(0, pwr - .92);
    const pull = customAngle === undefined && overpower > 0 ? (Math.random() - .4) * overpower * (.28 + Math.abs(spin) * .04) : 0;
    const ang = (customAngle ?? aimAngle) + pull;
    const sp = customSpin ?? spin;
    bx = ax;
    bz = 5.95;
    const speed = (2.1 + pwr * 9.9) * bw.speedMul;
    vx = Math.sin(ang) * speed;
    vz = -Math.cos(ang) * speed;
    releaseSpin = sp;
    lastDelivery = { release: ax, angle: ang, power: pwr, spin: sp, pull, standing: standingBeforeRoll };
    Audio.sfx('jump');
    renderOverlay();
  }

  function finishRoll() {
    const knockedNow = pins.filter(p => p.down && !p.scored).length;
    if (lastDelivery && rolling) Object.assign(lastDelivery, { gutter, knocked: knockedNow,
      remaining: pins.flatMap((pin, index) => pin.down ? [] : [index]) });
    const pl = players[activePlayer];

    if (mode === 'practice') {
      rollInFrame++;
      showCallout(knockedNow === 10 && standingBeforeRoll === 10 ? 'STRIKE!' : pins.every(p => p.down) ? 'SPARE' : gutter ? 'GUTTER' : `${knockedNow} PIN${knockedNow === 1 ? '' : 'S'}`);
      if (rollInFrame >= 2 || pins.every(p => p.down)) {
        rollInFrame = 0;
        startPinsetter(1.0);
        setupPins(true);
      } else {
        startPinsetter(.75);
        setupPins(false);
      }
      resetBall();
      renderOverlay();
      return;
    }

    pl.rolls.push(knockedNow);
    const totalDown = pins.filter(p => p.down).length;
    {
      const strike = knockedNow === 10 && standingBeforeRoll === 10;
      const spare = !strike && totalDown === 10;
      const who = players.length > 1 ? pl.name : '';
      const streak = !pl.isAI && strike ? consecutiveStrikes + 1 : 0;
      if (strike) showCallout(streak >= 3 ? 'TURKEY!' : streak === 2 ? 'DOUBLE!' : 'STRIKE!', '#ffd36a', who);
      else if (spare) showCallout('SPARE', '#8fe0ff', who);
      else if (gutter) showCallout('GUTTER', '#cbd5e1', who);
      else showCallout(knockedNow === 0 ? 'MISS' : `${knockedNow} PIN${knockedNow === 1 ? '' : 'S'}`, '#fff4d6', who);
    }

    if (!pl.isAI && knockedNow === 10 && rollInFrame === 0) {
      consecutiveStrikes++;
      ctx.achieve(`${id}:strike`);
      if (consecutiveStrikes >= 3) ctx.achieve(`${id}:turkey`);
      Audio.sfx('cheer');
      fx.burst(new THREE.Vector3(0, 0.8, -5.0), 0xd8bd72, 26);
    } else if (!pl.isAI && totalDown === 10) {
      consecutiveStrikes = 0;
      Audio.sfx('power');
    } else {
      consecutiveStrikes = 0;
    }

    const { total } = computeBowlingScores(pl.rolls);
    pl.score = total;

    // Advance frame / player turn
    let turnDone = false;
    let resetRack = false;
    if (currentFrame < 9) {
      if (rollInFrame === 0 && knockedNow === 10) {
        turnDone = true;
        resetRack = true;
      } else if (rollInFrame === 1) {
        turnDone = true;
        resetRack = true;
      } else {
        rollInFrame = 1;
      }
    } else {
      // 10th frame
      const fRolls = pl.rolls.slice(pl.rolls.length - (rollInFrame + 1));
      if (rollInFrame === 0) {
        rollInFrame = 1;
        if (knockedNow === 10) resetRack = true;
      } else if (rollInFrame === 1) {
        const sum2 = fRolls[0] + fRolls[1];
        if (fRolls[0] === 10 || sum2 === 10) {
          rollInFrame = 2;
          if (totalDown === 10) resetRack = true;
        } else {
          turnDone = true;
          resetRack = true;
        }
      } else {
        turnDone = true;
        resetRack = true;
      }
    }

    if (turnDone) {
      rollInFrame = 0;
      activePlayer++;
      if (activePlayer >= players.length) {
        activePlayer = 0;
        currentFrame++;
      }
    }

    if (currentFrame >= 10) {
      // Match finished!
      const p0 = players[0].score;
      const arcadeScore = p0 * 10 + (consecutiveStrikes * 100);
      if (mode === 'tournament' && p0 >= (players[1]?.score || 0)) {
        if (tourneyRound < 2) {
          tourneyRound++;
          Audio.sfx('cheer');
          initPlayers();
          setupPins(true);
          resetBall();
          renderOverlay();
          ctx.hud({ score: arcadeScore, lives: 10, level: `R${tourneyRound + 1} · F1/10` });
          return;
        } else {
          ctx.achieve(`${id}:champ`);
        }
      }
      over = true;
      rolling = false;
      renderOverlay();
      ctx.gameOver(arcadeScore);
      return;
    }

    if (resetRack) {
      startPinsetter(1.0);
      setupPins(true);
    } else {
      startPinsetter(.75);
      setupPins(false);
    }
    resetBall();
    renderOverlay();
    ctx.hud({
      score: players[0].score * 10,
      lives: 10 - currentFrame,
      level: mode === 'tournament' ? `R${tourneyRound + 1} · F${currentFrame + 1}/10` : `FRAME ${currentFrame + 1}/10`,
    });
  }

  function strikePin(pin, ix, iz) {
    pin.vx += ix / PIN_MASS;
    pin.vz += iz / PIN_MASS;
    // A light knock leaves the pin wobbling; a second knock while it still rocks will topple it.
    const hitSpeed = Math.hypot(ix, iz) / PIN_MASS;
    pin.wobble = (pin.wobble || 0) + hitSpeed;
    if (pin.down || (Math.hypot(pin.vx, pin.vz) < 1.7 && pin.wobble < 2.2)) return;
    pin.down = true;
    const heading = Math.atan2(pin.vx, pin.vz);
    pin.fallX = Math.cos(heading);
    pin.fallZ = -Math.sin(heading);
    fx.burst(pin.mesh.position, 0xd8bd72, 5);
    Audio.sfx('hit');
  }

  function stepLane(dt, weight) {
    if (!inPit) {
      const skid = THREE.MathUtils.smoothstep(5.6 - bz, 3.4, 9.5);
      if (!gutter) vx += releaseSpin * weight.hookMul * skid * .85 * dt;
      const speed = Math.hypot(vx, vz);
      const drag = Math.max(0, 1 - (.27 + skid * .12) * dt / Math.max(speed, .001));
      vx *= drag;
      vz *= drag;
      bx += vx * dt;
      bz += vz * dt;
      ball.rotation.x += vz * dt / BALL_RADIUS;
      ball.rotation.z -= vx * dt / BALL_RADIUS;
      if (!gutter && Math.abs(bx) > 1.12) {
        gutter = true;
        bx = Math.sign(bx) * 1.24;
        vx = 0;
      }
      if (!gutter) {
        for (const pin of pins) {
          if (pin.scored) continue;
          const dx = pin.x - bx, dz = pin.z - bz;
          const distance = Math.hypot(dx, dz);
          if (distance >= BALL_RADIUS + PIN_RADIUS || distance < .0001) continue;
          const nx = dx / distance, nz = dz / distance;
          const closing = (vx - pin.vx) * nx + (vz - pin.vz) * nz;
          if (closing <= 0) continue;
          const impulse = 1.42 * closing / (1 / weight.mass + 1 / PIN_MASS);
          vx -= impulse * nx / weight.mass;
          vz -= impulse * nz / weight.mass;
          strikePin(pin, impulse * nx, impulse * nz);
        }
      }
    }

    for (const pin of pins) {
      if (pin.scored) continue;
      pin.x += pin.vx * dt;
      pin.z += pin.vz * dt;
      const drag = Math.exp(-(pin.down ? 3.4 : 7.3) * dt);
      pin.vx *= drag;
      pin.vz *= drag;
      if (!pin.down) { pin.wobble = Math.max(0, (pin.wobble || 0) - dt * 2.2); continue; }
      // Toppling accelerates like a falling rod rather than at a constant rate.
      pin.tiltVel = (pin.tiltVel || 1.5) + dt * 22 * Math.cos(pin.tilt);
      pin.tilt = Math.min(Math.PI / 2, pin.tilt + pin.tiltVel * dt);
    }

    for (let i = 0; i < pins.length; i++) {
      const a = pins[i];
      if (a.scored) continue;
      for (let j = i + 1; j < pins.length; j++) {
        const b = pins[j];
        if (b.scored) continue;
        const dx = b.x - a.x, dz = b.z - a.z;
        const distance = Math.hypot(dx, dz);
        // A toppling pin's body sweeps outward, so it reaches neighbours a standing pin would miss.
        const reach = pin => PIN_RADIUS + (pin.down ? (pin.tilt / (Math.PI / 2)) * .11 : 0);
        const contact = reach(a) + reach(b);
        if (distance >= contact || distance < .0001) continue;
        const nx = dx / distance, nz = dz / distance;
        const overlap = (contact - distance) * .5;
        a.x -= nx * overlap;
        a.z -= nz * overlap;
        b.x += nx * overlap;
        b.z += nz * overlap;
        const closing = (a.vx - b.vx) * nx + (a.vz - b.vz) * nz;
        if (closing <= 0) continue;
        const impulse = 1.2 * PIN_MASS * closing / 2;
        strikePin(a, -impulse * nx, -impulse * nz);
        strikePin(b, impulse * nx, impulse * nz);
      }
    }
  }

  function update(dt) {
    if (paused || over) return;
    dt = Math.min(dt, 0.04);
    elapsed += dt;
    poseBowler(dt);

    if (calloutTimer > 0) {
      calloutTimer -= dt;
      if (calloutTimer <= 0) { callout.style.opacity = '0'; callout.style.transform = 'translate(-50%,-50%) scale(.9)'; }
    }
    if (pinsetterTimer > 0) {
      pinsetterTimer -= dt;
      const k = clamp(1 - pinsetterTimer / pinsetterDuration, 0, 1);
      // Sweep phase: the bar drops and pushes the deadwood back into the pit.
      const sweep = THREE.MathUtils.smoothstep(k, .05, .5);
      const drop = THREE.MathUtils.smoothstep(k, .1, .25) * (1 - THREE.MathUtils.smoothstep(k, .55, .75));
      sweepBar.position.y = 1.25 - drop * 1.0;
      sweepBar.position.z = -4.4 - sweep * 1.9 * drop;
      for (const item of sweeping) {
        item.mesh.position.z = Math.min(item.z, -4.4 - sweep * 1.9) - sweep * .2;
        item.mesh.position.y = item.y - Math.max(0, -6.2 - item.mesh.position.z) * 1.4;
        item.mesh.visible = item.mesh.position.y > -.35;
      }
      // Rack phase: the deck lowers fresh pins or resets the standing ones.
      const rack = THREE.MathUtils.smoothstep(k, .5, .95);
      for (const pin of pins) {
        if (pin.scored) continue;
        if (pin.fresh) { pin.mesh.visible = k > .45; pin.mesh.position.y = .25 + (1 - rack) * .9; }
        else pin.mesh.position.y = .25 + Math.sin(Math.PI * THREE.MathUtils.smoothstep(k, .05, .9)) * .55;
        pin.mesh.position.x = pin.x; pin.mesh.position.z = pin.z;
        pin.mesh.rotation.set(0, 0, 0);
      }
      // Hold on the pin deck while it clears, then smoothly return to the approach.
      const deckView = k < .55;
      camPosTarget.set(0, deckView ? 1.75 : baseCamPos.y, deckView ? -.6 : baseCamPos.z);
      camLookTarget.set(0, deckView ? .3 : .35, deckView ? -5.2 : -3.0);
      camera.position.lerp(camPosTarget, clamp(dt * (deckView ? 2.8 : 3.4), 0, 1));
      camLook.lerp(camLookTarget, clamp(dt * (deckView ? 3.2 : 3.6), 0, 1));
      camera.lookAt(camLook);
      if (pinsetterTimer <= 0) {
        sweepBar.position.set(0, 1.25, -4.4);
        for (const item of sweeping) scene.remove(item.mesh);
        sweeping.length = 0;
        for (const pin of pins) if (!pin.scored) { pin.mesh.visible = true; pin.mesh.position.y = .25; pin.fresh = false; }
        renderOverlay();
      }
      fx.update(dt, camera);
      return;
    }

    const curPlayer = players[activePlayer];
    if (!rolling && curPlayer?.isAI) {
      // AI aims and bowls automatically after a short beat
      aiDelay += dt;
      if (aiDelay > 1.15) {
        const roundDiffs = ['easy', 'medium', 'hard'];
        const prof = AI_OPPONENTS[mode === 'tournament' ? roundDiffs[tourneyRound] : aiDiff];
        const aimSpread = (1 - prof.skill) * 0.48;
        const aiX = (Math.random() - 0.5) * aimSpread;
        const standing = pins.filter(pin => !pin.down);
        const target = standing[Math.floor((standing.length - 1) / 2)];
        const aiAng = Math.atan2((target?.x ?? 0) - aiX, 5.6 - (target?.z ?? -5))
          + (Math.random() - 0.5) * aimSpread * 0.28;
        launchBall(aiX, aiAng, 0.78 + Math.random() * 0.18, (Math.random() - 0.5) * 2);
      }
      fx.update(dt, camera);
      return;
    }

    if (!rolling) {
      if (autoApproaching) {
        autoApproachTimer += dt;
        if (autoApproachTimer >= AUTO_APPROACH_DURATION) {
          autoApproaching = false;
          launchBall();
        }
      } else {
        const a = Input.axis();
        // Spin: ALT cycles hook presets (works on touch ALT and gamepad B/X); [ and ] step by one.
        if (Input.pressed('alt')) {
          const presets = [0, 2, 4, -2, -4];
          spin = presets[(presets.indexOf(spin) + 1) % presets.length] ?? 0;
          showCallout(spin === 0 ? 'STRAIGHT' : spin > 0 ? `HOOK RIGHT +${spin}` : `HOOK LEFT ${spin}`, '#8fb3d9');
          renderOverlay();
        }
        aimX = clamp(aimX + a.x * dt * 1.8, -0.92, 0.92);
        if (Input.pointer.moved && document.elementFromPoint(
          Input.pointer.x, Input.pointer.y
        )?.id === 'gl') aimX = clamp(Input.pointer.ndcX * 0.95, -0.92, 0.92);
        aimAngle = clamp(aimAngle + a.y * dt * .18, -.14, .14);
        bx = aimX;

        const fireDown = Input.down('fire') || Input.pointer.down;
        const freshPress = Input.pressed('fire') || Input.pointer.clicked;
        if (needsNeutral) {
          if (!fireDown) needsNeutral = false;
        } else if (freshPress && !charging) charging = true;
        if (charging && fireDown) {
          power = clamp(power + powerDir * dt * 0.85, 0, 1.0);
          if (power >= 1.0) powerDir = -1;
          if (power <= 0) powerDir = 1;
        } else if (charging && !fireDown) {
          launchBall();
        }
        if (a.x || Input.pointer.moved) overlay.querySelector('[data-bowl="release"]').value = Math.round(aimX * 100);
        if (a.y) overlay.querySelector('[data-bowl="angle"]').value = Math.round(aimAngle * 100);
        if (charging) overlay.querySelector('[data-bowl="power"]').value = Math.round(power * 100);
      }
      ball.visible = true;
      aimArrow.visible = !autoApproaching;
      aimArrow.position.set(bx, 0.22, 4.85);
      aimArrow.rotation.y = -aimAngle;
      spinArc.visible = !autoApproaching;
      spinArc.position.set(bx, 0.03, 5.95);
      camera.position.lerp(baseCamPos, clamp(dt * 4.2, 0, 1));
      camLookTarget.set(0, 0.35, -3.0);
      camLook.lerp(camLookTarget, clamp(dt * 4.5, 0, 1));
      camera.lookAt(camLook);
    } else {
      aimArrow.visible = false;
      spinArc.visible = false;

      if (!ballReleased && deliveryByPlayer && bowler?.hand && releasePose >= RELEASE_POSE_AT) {
        ballReleased = true;
        bowler.root.updateMatrixWorld(true);
        bowler.hand.getWorldPosition(heldBall);
        bx = deliveryX;
        bz = clamp(heldBall.z, 5.82, 6.08);
      }

      if (ballReleased) {
        rollTimer += dt;
        const bw = BALL_WEIGHTS[weightIdx];
        physicsTime += dt;
        while (physicsTime >= PHYSICS_STEP) {
          stepLane(PHYSICS_STEP, bw);
          physicsTime -= PHYSICS_STEP;
        }
      }
      for (const p of pins) {
        if (p.scored) continue;
        p.mesh.position.set(p.x, 0.25 - (p.tilt / (Math.PI / 2)) * 0.15, p.z);
        p.mesh.rotation.set(p.fallX * p.tilt, 0, p.fallZ * p.tilt);
      }

      // Dynamic smooth follow camera
      camPosTarget.set(bx * 0.35, 1.9, clamp(bz + 3.2, -1.2, 8.2));
      camLookTarget.set(bx * 0.15, 0.25, -5.2);
      camera.position.lerp(camPosTarget, clamp(dt * 4.0, 0, 1));
      camLook.lerp(camLookTarget, clamp(dt * 4.5, 0, 1));
      camera.lookAt(camLook);

      if (ballReleased && !inPit && (bz < -6.4 || rollTimer > 5.2 || (rollTimer > .5 && Math.hypot(vx, vz) < .32))) {
        inPit = true;
        ball.visible = false;
        renderOverlay();
      }
      if (inPit) {
        pinSettle += dt;
        const movingPins = pins.some(p => p.down && !p.scored && Math.hypot(p.vx, p.vz) > .18);
        if ((pinSettle >= .55 && !movingPins) || pinSettle >= 1.65) finishRoll();
      }
    }

    ball.position.set(bx, gutter && rolling ? 0.12 : BALL_RADIUS, bz);
    if (bowler?.hand && bowler.root.visible && pinsetterTimer <= 0) {
      bowler.hand.getWorldPosition(heldBall);
      heldBall.y = Math.max(BALL_RADIUS, heldBall.y - 0.10);
      if (!rolling || (deliveryByPlayer && !ballReleased)) {
        ball.position.copy(heldBall);
      }
    }
    fx.update(dt, camera);
  }

  return {
    id,
    title: 'CHAMPIONSHIP BOWLING',
    scene,
    camera,
    start() { Save.countPlay(id); ctx.achieve(`${id}:play`); reset(); },
    update,
    render() {},
    pause() { paused = true; charging = false; autoApproaching = false; autoApproachTimer = 0; needsNeutral = true; overlay.style.display = 'none'; callout.hidden = true; },
    resume() { paused = false; overlay.style.display = 'block'; callout.hidden = false; },
    restart() { reset(); },
    dispose() { window.removeEventListener('keydown', onSpinKey); avatarDisposed = true; removeResizeListener?.(); overlay.remove(); callout.remove(); fx.dispose(); disposeTree(scene); },
    qa() {
      return {
        id,
        score: players[0]?.score ? players[0].score * 10 : 0,
        pinfall: players[0]?.score || 0,
        lives: 10 - currentFrame,
        level: currentFrame + 1,
        mode,
        shotsFired,
        playerDeliveries,
        opponentDeliveries,
        activePlayer,
        inPit,
        ballAssetLoaded,
        pinAssetLoaded,
        assetErrors: assetErrors.slice(),
        rolling,
        over,
        currentFrame,
        rollInFrame,
        pinsetterTimer,
        rolls: players[0]?.rolls.slice() || [],
        lastDelivery,
        cameraAspect: camera.aspect,
        bullets: 0,
        player: [bx, 0.21, bz],
        elapsed,
      };
    },
    qaSetup(o = {}) { if (o.aimX !== undefined) aimX = o.aimX; if (o.angle !== undefined) aimAngle = o.angle; if (o.power !== undefined) power = o.power; if (o.spin !== undefined) spin = o.spin; if (o.weight !== undefined) weightIdx = o.weight; renderOverlay(); },
    qaLaunch() { launchBall(); return rolling; },
    qaPins: () => pins.map(p => ({ x: p.x, z: p.z, down: p.down, scored: p.scored })),
    qaBall: () => ({ bx, bz, vx, vz, gutter, spin, aimX, aimAngle, power }),
    qaRoll(pinfall) {
      if (!Number.isInteger(pinfall) || pinfall < 0 || pinfall > standingBeforeRoll ||
        rolling || autoApproaching || over || pinsetterTimer > 0 || players[activePlayer]?.isAI) return false;
      let remaining = pinfall;
      for (const pin of pins) {
        if (pin.down || remaining === 0) continue;
        pin.down = true;
        remaining--;
      }
      finishRoll();
      return true;
    },
  };
}

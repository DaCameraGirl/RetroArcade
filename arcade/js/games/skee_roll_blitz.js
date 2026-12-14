import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { Input } from '../core/input.js';
import { Audio } from '../core/audio.js';
import { Save } from '../core/save.js';
import { Fx } from '../core/fx.js';
import { pbr, canvasTexture, disposeTree } from '../core/assets.js';
import { avatarBone, avatarArm, poseAvatarFingers, EQUIPMENT_GRIPS, loadCustomAvatar } from '../lobby/avatar.js';

const clamp = THREE.MathUtils.clamp;

function makeTargetLabelTex(text, color) {
  return canvasTexture(128, 64, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    g.font = 'bold 34px system-ui';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = '#07020f';
    g.fillText(text, w / 2 + 2, h / 2 + 2);
    g.fillStyle = color;
    g.fillText(text, w / 2, h / 2);
  });
}

export function createSkeeRollBlitz(ctx) {
  const id = 'skee-roll-blitz';
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#36364e');
  scene.fog = new THREE.Fog('#36364e', 24, 50);
  scene.add(new THREE.HemisphereLight(0xefefff, 0x4c4261, 2.25));
  const key = new THREE.DirectionalLight(0xffe8c4, 2.1);
  key.position.set(2.5, 9, 5);
  scene.add(key);
  const camera = new THREE.PerspectiveCamera(48, innerWidth / innerHeight, 0.1, 60);
  camera.userData.customFit = true;
  const camRestPos = new THREE.Vector3();
  const camRestLook = new THREE.Vector3();
  function layoutCamera(width = innerWidth, height = innerHeight) {
    camera.aspect = width / height;
    if (camera.aspect < 0.75) {
      camRestPos.set(0, 18, 2.0);
      camRestLook.set(0, 0.7, -0.3);
    } else {
      camRestPos.set(2.25, 5.45, 9.5);
      camRestLook.set(0, .55, -.75);
    }
    camera.position.copy(camRestPos);
    camera.lookAt(camRestLook);
    camera.updateProjectionMatrix();
  }
  layoutCamera();
  const removeResizeListener = ctx.renderer.onResize?.(layoutCamera);

  const roomFloor = new THREE.Mesh(new THREE.PlaneGeometry(16, 22), pbr('carpet', { color: 0x2f3c5c, repeat: 3, roughness: 0.9 }));
  roomFloor.rotation.x = -Math.PI / 2; roomFloor.position.y = -0.3; scene.add(roomFloor);
  const woodMat = pbr('wood', { color: 0xd9c08c, repeat: 4, roughness: 0.32, map: false });
  const deckMat = new THREE.MeshStandardMaterial({ color: 0x416786, roughness: .48, metalness: .18 });
  const railMat = new THREE.MeshStandardMaterial({ color: 0x2a3d51, roughness: .43, metalness: .24 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0xb08a53, metalness: 0.72, roughness: 0.3 });
  const holeMat = new THREE.MeshStandardMaterial({ color: 0x211c17, roughness: .91, side: THREE.DoubleSide });

  const plaster = pbr('plaster', { color: 0x777f9f, repeat: 3, roughness: .9 });
  for (const [x, z, width, rotation] of [[0, -9.7, 16, 0], [-7.9, -.4, 18.5, Math.PI / 2], [7.9, -.4, 18.5, Math.PI / 2]]) {
    const wall = new THREE.Group();
    wall.position.set(x, -.3, z);
    wall.rotation.y = rotation;
    for (const [height, y, depth, material] of [[4.7, 3.6, .12, plaster], [1.3, .65, .18, railMat], [.045, 1.32, .23, trimMat]]) {
      const panel = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), material);
      panel.position.y = y;
      wall.add(panel);
    }
    scene.add(wall);
  }
  const lampMat = new THREE.MeshStandardMaterial({ color: 0xffd7a1, emissive: 0xf1aa60, emissiveIntensity: .6, roughness: .36, side: THREE.DoubleSide });
  for (const x of [-4.6, 4.6]) {
    const plate = new THREE.Mesh(new THREE.BoxGeometry(.54, .88, .09), railMat);
    plate.position.set(x, 2.6, -9.57);
    const lamp = new THREE.Mesh(new THREE.CylinderGeometry(.2, .13, .44, 16, 1, true), lampMat);
    lamp.position.set(x, 2.67, -9.39);
    scene.add(plate, lamp);
  }

  // Main wooden alley floor (z = -2.4 to +4.6)
  const lane = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.16, 7.0), woodMat);
  lane.position.set(0, -0.08, 1.1);
  scene.add(lane);

  // Side rails with brass wear strips.
  for (const sx of [-1.28, 1.28]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.34, 9.8), railMat);
    rail.position.set(sx, 0.15, -0.2);
    scene.add(rail);
    const strip = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.06, 9.8), trimMat);
    strip.position.set(sx - Math.sign(sx) * 0.06, 0.28, -0.2);
    scene.add(strip);
  }

  // Curved launch ramp (z = -2.4 to -3.15, smoothly curves up from y=0 to y=0.46)
  const rampGeometry = new THREE.PlaneGeometry(2.4, 1, 1, 32);
  const rampVertices = rampGeometry.getAttribute('position');
  for (let i = 0; i < rampVertices.count; i++) {
    const travel = rampVertices.getY(i) + .5;
    rampVertices.setXYZ(i, rampVertices.getX(i), travel * travel * .46, -2.4 - travel * .75);
  }
  rampGeometry.computeVertexNormals();
  scene.add(new THREE.Mesh(rampGeometry, woodMat));

  // Inclined target board (z = -3.15 to -5.35, y rises from 0.25 to 1.78)
  const boardZ0 = -3.15, boardZ1 = -5.35;
  const boardY0 = 0.24, boardY1 = 1.78;
  const boardSlope = Math.atan2(boardY1 - boardY0, boardZ0 - boardZ1); // ~35 deg
  const boardLen = Math.hypot(boardZ0 - boardZ1, boardY1 - boardY0);
  // Backboard hood & acrylic side shields
  const backWall = new THREE.Mesh(new THREE.BoxGeometry(2.72, 2.2, 0.16), railMat);
  backWall.position.set(0, 1.5, -5.42);
  scene.add(backWall);
  const marquee = new THREE.Mesh(new RoundedBoxGeometry(2.72, .42, .22, 3, .065), trimMat);
  marquee.position.set(0, 2.55, -5.35);
  scene.add(marquee);
  const signMap = canvasTexture(720, 112, (g, w, h) => {
    g.fillStyle = '#101b2d'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#ad895b'; g.lineWidth = 4; g.strokeRect(10, 10, w - 20, h - 20);
    g.fillStyle = '#f3d7a9'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = 'bold 55px Georgia'; g.fillText('SKEE-ROLL BLITZ', w / 2, h / 2, w - 45);
  });
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(2.57, .37), new THREE.MeshBasicMaterial({ map: signMap }));
  sign.position.set(0, 2.55, -5.229); scene.add(sign);

  const boardYAt = z => {
    const t = clamp((boardZ0 - z) / (boardZ0 - boardZ1), 0, 1);
    return boardY0 + t * (boardY1 - boardY0);
  };

  // Scoring pockets placed directly on the inclined target board
  const targetPockets = [
    { x: 0,    z: -5.00, r: 0.26, pts: 1000, col: 0xd8bd72, hex: '#d8bd72', label: '1000' },
    { x: 0,    z: -4.42, r: 0.30, pts: 500,  col: 0xc48b9f, hex: '#c48b9f', label: '500' },
    { x: -0.66,z: -4.60, r: 0.28, pts: 400,  col: 0x8fb3d9, hex: '#8fb3d9', label: '400' },
    { x: 0.66, z: -4.60, r: 0.28, pts: 400,  col: 0x8fb3d9, hex: '#8fb3d9', label: '400' },
    { x: 0,    z: -3.88, r: 0.34, pts: 300,  col: 0xa855f7, hex: '#c084fc', label: '300' },
    { x: 0,    z: -3.40, r: 0.44, pts: 200,  col: 0x6fae8c, hex: '#6fae8c', label: '200' },
  ].map(pocket => ({ ...pocket, mouth: Math.max(pocket.x === 0 ? .218 : .245, pocket.r * .68) }));
  const shape = new THREE.Shape()
    .moveTo(-1.20, 0).lineTo(1.20, 0).lineTo(1.20, boardLen)
    .lineTo(-1.20, boardLen).closePath();
  for (const pocket of targetPockets) {
    const cutout = new THREE.Path();
    cutout.absarc(pocket.x, (boardZ0 - pocket.z) / Math.cos(boardSlope), pocket.mouth, 0, Math.PI * 2, true);
    shape.holes.push(cutout);
  }
  const deck = new THREE.Mesh(new THREE.ShapeGeometry(shape, 32), deckMat);
  deck.position.set(0, boardY0, boardZ0);
  deck.rotation.x = -Math.PI / 2 + boardSlope;
  scene.add(deck);
  const shieldMaterial = new THREE.MeshPhysicalMaterial({ color: 0xe3ece8, transparent: true, opacity: .23,
    depthWrite: false, roughness: .16, side: THREE.DoubleSide });
  const shieldShape = new THREE.Shape().moveTo(0, 0).lineTo(0, .46).lineTo(2.39, 2.1).lineTo(2.39, 1.4).closePath();
  for (const side of [-1, 1]) {
    const shield = new THREE.Mesh(new THREE.ShapeGeometry(shieldShape), shieldMaterial);
    shield.position.set(side * 1.29, .21, -3.1);
    shield.rotation.y = Math.PI / 2;
    scene.add(shield);
  }
  const rimRadius = .022;
  for (const rg of targetPockets) {
    const y = boardYAt(rg.z);
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(rg.mouth, rimRadius, 10, 32),
      trimMat
    );
    ring.position.set(rg.x, y, rg.z);
    ring.rotation.x = -Math.PI / 2 + boardSlope;
    scene.add(ring);

    const cup = new THREE.Group();
    cup.position.set(rg.x, y, rg.z);
    cup.rotation.x = -Math.PI / 2 + boardSlope;
    const throat = new THREE.Mesh(new THREE.CylinderGeometry(rg.mouth, rg.mouth * .77, .36, 28, 1, true), holeMat);
    throat.rotation.x = Math.PI / 2;
    throat.position.z = -.18; cup.add(throat);
    const bottom = new THREE.Mesh(new THREE.CircleGeometry(rg.mouth * .8, 28), holeMat);
    bottom.position.z = -.36; cup.add(bottom);
    scene.add(cup);

    const lbl = new THREE.Mesh(
      new THREE.PlaneGeometry(0.46, 0.23),
      new THREE.MeshBasicMaterial({ map: makeTargetLabelTex(rg.label, rg.hex), transparent: true, depthWrite: false })
    );
    lbl.position.set(rg.x, y + 0.05, rg.z + rg.r * 0.55);
    lbl.rotation.x = -Math.PI / 2 + boardSlope + 0.35;
    scene.add(lbl);

  }

  // Ball & Aim guide
  const BALL_R = 0.132;
  const ball = new THREE.Mesh(
    new THREE.SphereGeometry(BALL_R, 18, 14),
    new THREE.MeshPhysicalMaterial({ color: 0xe9dcc0, roughness: 0.3, metalness: 0.04, clearcoat: .8 })
  );
  scene.add(ball);

  const aimGuide = new THREE.Group();
  const aimLine = new THREE.Mesh(
    new THREE.PlaneGeometry(0.055, 6.0),
    new THREE.MeshBasicMaterial({ color: 0xf0e2bf, transparent: true, opacity: 0.55, side: THREE.DoubleSide })
  );
  aimLine.rotation.x = -Math.PI / 2;
  aimLine.position.set(0, 0.02, -3.04);
  aimGuide.add(aimLine);
  const aimCone = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.32, 10), new THREE.MeshBasicMaterial({ color: 0xf0e2bf }));
  aimCone.rotation.x = -Math.PI / 2;
  aimCone.position.set(0, 0.08, -6.03);
  aimGuide.add(aimCone);
  scene.add(aimGuide);
  const aimMarker = new THREE.Mesh(new THREE.RingGeometry(.069, .091, 24),
    new THREE.MeshBasicMaterial({ color: 0xe7f2ff, side: THREE.DoubleSide, depthWrite: false }));
  aimMarker.rotation.x = -Math.PI / 2 + boardSlope;
  scene.add(aimMarker);
  // Live trajectory preview: the real shot physics is dry-run from the
  // current release, aim and power, drawn as an arc, and the pocket it would
  // drop into is ringed. Power charges in a rising and falling meter, so
  // landing it still takes a timed release.
  const PATH_MAX = 260;
  const pathGeometry = new THREE.BufferGeometry();
  pathGeometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(PATH_MAX * 3), 3));
  const pathLine = new THREE.Line(pathGeometry, new THREE.LineDashedMaterial({ color: 0xfff1cf, dashSize: .09, gapSize: .06, transparent: true, opacity: .85, depthWrite: false }));
  pathLine.frustumCulled = false; pathLine.renderOrder = 5;
  scene.add(pathLine);
  const predictRing = new THREE.Mesh(new THREE.TorusGeometry(.3, .028, 8, 40), new THREE.MeshBasicMaterial({ color: 0xffe08a, transparent: true, opacity: .9, toneMapped: false, depthWrite: false }));
  predictRing.rotation.x = -Math.PI / 2 + boardSlope;
  predictRing.renderOrder = 6;
  scene.add(predictRing);
  let lastRingPocket = null;
  const returnBall = ball.clone();
  returnBall.visible = false;
  scene.add(returnBall);
  const returnRail = new THREE.Mesh(new RoundedBoxGeometry(.37, .13, 7.6, 3, .049), railMat);
  returnRail.position.set(1.53, -.085, -.16);
  scene.add(returnRail);
  const returnGuide = new THREE.Mesh(new RoundedBoxGeometry(.045, .13, 7.6, 2, .019), trimMat);
  returnGuide.position.set(1.73, -.025, -.16);
  scene.add(returnGuide);
  const receiver = new THREE.Mesh(new RoundedBoxGeometry(.49, .27, .57, 3, .049), railMat);
  receiver.position.set(1.54, -.10, 3.78);
  scene.add(receiver);

  // Power & status HUD overlay
  const ui = document.createElement('div');
  ui.className = 'game-bottom-bar';
  ui.classList.add('skee-controls');
  ui.innerHTML = `
    <div class="skee-adjust">
      <label>Target <input type="range" min="-95" max="95" value="0" data-skee-target></label>
      <label>Release <input type="range" min="-82" max="82" value="0" data-skee-release></label>
      <label>Power <input type="range" min="0" max="100" value="78" data-skee-power></label>
      <button type="button" data-skee-roll>Roll</button>
    </div>
    <div class="skee-status"><span data-skee-hint></span><span data-skee-score role="status"></span></div>
  `;
  document.body.appendChild(ui);
  const targetControl = ui.querySelector('[data-skee-target]');
  const releaseControl = ui.querySelector('[data-skee-release]');
  const powerControl = ui.querySelector('[data-skee-power]');
  const rollControl = ui.querySelector('[data-skee-roll]');
  const hint = ui.querySelector('[data-skee-hint]');
  const status = ui.querySelector('[data-skee-score]');

  const fx = new Fx(scene, ctx.renderer.preset.particles, 240);
  const aimRay = new THREE.Raycaster();
  const aimPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 4.42);
  const pointerAim = new THREE.Vector2();
  const pointerWorld = new THREE.Vector3();
  const rollAxis = new THREE.Vector3();
  const defaultPower = .38;
  let aimX = 0, targetX = 0, aimYaw = 0, power = defaultPower, charging = false, chargeDir = 1;
  let returnedAt = -Infinity, lastRelease = null, lastPocket = null, lastResult = null;
  let state = 'aim';
  let throwArmed = false;
  let bx = 0, by = BALL_R, bz = 3.85, vx = 0, vy = 0, vz = 0;
  let score = 0, round = 1, ballsLeft = 9, shotsFired = 0, paused = false, elapsed = 0, lastHit = '';
  let shotTimer = 0, physicsTime = 0;
  let predicting = false, predicted = null, predictKey = '';
  let capturedPocket = null, captureTime = 0;
  let camPos = camRestPos.clone(), camLook = camRestLook.clone();
  let roller = null, disposed = false, chargePose = 0;
  const handPosition = new THREE.Vector3();
  for (const [control, updateValue] of [[targetControl, value => { targetX = value; }],
    [releaseControl, value => { aimX = value; }], [powerControl, value => { power = value; }]]) {
    control.addEventListener('input', () => {
      if (state !== 'aim' || paused) return;
      updateValue(Number(control.value) / 100);
      setAimDirection();
      renderBar();
    });
  }
  rollControl.addEventListener('click', () => { if (!paused) launchBall(); });
  loadCustomAvatar(Save.settings.avatar).then(avatar => {
    if (disposed) { disposeTree(avatar.root); return; }
    const { root, animator } = avatar;
    root.name = 'Skee-Roll participant';
    root.position.set(-.32, -.3, 4.85);
    root.rotation.y = Math.PI;
    root.scale.setScalar(.9);
    const arm = avatarBone(root, 'RightArm', 'UpperArm.R');
    const foreArm = avatarBone(root, 'RightForeArm', 'LowerArm.R');
    const leftArm = avatarBone(root, 'LeftArm', 'UpperArm.L');
    const spine = avatarBone(root, 'Spine', 'Abdomen');
    const hand = avatarBone(root, 'RightHand', 'MiddleHand.R');
    const rightArmRig = avatarArm(root, 'Right');
    const leftArmRig = avatarArm(root, 'Left');
    if (rightArmRig) poseAvatarFingers(rightArmRig, EQUIPMENT_GRIPS.bowling);
    if (leftArmRig) poseAvatarFingers(leftArmRig, EQUIPMENT_GRIPS.relaxed);
    roller = { root, animator, arm, foreArm, leftArm, spine, hand, rightArmRig, leftArmRig,
      rest: arm?.quaternion.clone(), foreRest: foreArm?.quaternion.clone(),
      leftRest: leftArm?.quaternion.clone(), spineRest: spine?.quaternion.clone(), lastGripOpen: null };
    scene.add(root);
  }).catch(error => console.warn('Skee-Roll participant unavailable', error));

  function updateRoller(dt) {
    if (!roller?.hand) return;
    const inStance = state === 'aim';
    chargePose = THREE.MathUtils.damp(chargePose, charging ? 1 : 0, 9, dt);
    const followThrough = Math.sin(clamp(shotTimer / .48, 0, 1) * Math.PI);
    roller.root.position.x = THREE.MathUtils.damp(roller.root.position.x, aimX - .32, 14, dt);
    roller.root.position.z = 4.85 - followThrough * .16;
    roller.root.rotation.y = Math.PI - aimYaw;
    roller.animator.update(dt);
    roller.arm?.quaternion.copy(roller.rest);
    roller.arm?.rotateX(inStance ? -.64 * chargePose : -1.07 * followThrough);
    if (roller.foreArm && roller.foreRest) {
      roller.foreArm.quaternion.copy(roller.foreRest);
      roller.foreArm.rotateX(inStance ? -.32 - .22 * chargePose : -.14 - .42 * followThrough);
    }
    if (roller.leftArm && roller.leftRest) {
      roller.leftArm.quaternion.copy(roller.leftRest);
      const balance = inStance ? chargePose * .55 : followThrough;
      roller.leftArm.rotateZ(-balance * .46);
      roller.leftArm.rotateX(balance * .24);
    }
    if (roller.spine && roller.spineRest) {
      roller.spine.quaternion.copy(roller.spineRest);
      roller.spine.rotateX(inStance ? .12 * chargePose : .28 * followThrough);
    }
    if (roller.rightArmRig) {
      const gripOpen = !inStance && shotTimer > .08;
      if (roller.lastGripOpen !== gripOpen) {
        roller.lastGripOpen = gripOpen;
        poseAvatarFingers(roller.rightArmRig, gripOpen ? EQUIPMENT_GRIPS.relaxed : EQUIPMENT_GRIPS.bowling);
      }
    }
    roller.hand.getWorldPosition(handPosition);
    handPosition.y = Math.max(BALL_R, handPosition.y - BALL_R * .65);
    if (inStance) ball.position.copy(handPosition);
    else if (state === 'roll' && shotTimer < .12) {
      ball.position.lerp(handPosition, 1 - THREE.MathUtils.smoothstep(shotTimer, 0, .12));
    }
  }

  function renderBar() {
    const pct = Math.round(power * 100);
    targetControl.value = Math.round(targetX * 100);
    releaseControl.value = Math.round(aimX * 100);
    powerControl.value = pct;
    for (const control of [targetControl, releaseControl, powerControl, rollControl]) control.disabled = state !== 'aim';
    const aimed = predicted?.pocket ? `On line for ${predicted.pocket.pts}` : 'Off the rings';
    hint.textContent = charging ? `Release to roll · ${aimed}` : state === 'aim' ? `Point at a ring · ${aimed}` : 'Ball in play';
    const message = lastHit || `Power ${pct}%`;
    if (status.textContent !== message) status.textContent = message;
  }

  function setAimDirection() {
    // The lip and the landing area sit beyond the guide end. Use the full
    // release-to-board run so a left target always leads to a left approach.
    aimYaw = Math.atan2(targetX - aimX, 8.27);
  }

  function resetBall() {
    state = 'aim';
    charging = false;
    chargePose = 0;
    throwArmed = false;
    bx = aimX;
    by = BALL_R;
    bz = 3.85;
    vx = vy = vz = 0;
    shotTimer = 0;
    capturedPocket = null;
    renderBar();
  }

  function reset() {
    score = 0;
    round = 1;
    ballsLeft = 9;
    shotsFired = 0;
    aimX = 0;
    targetX = 0;
    aimYaw = 0;
    power = defaultPower;
    chargeDir = 1;
    lastHit = '';
    paused = false;
    elapsed = 0;
    returnedAt = -Infinity;
    returnBall.visible = false;
    lastRelease = lastPocket = lastResult = null;
    resetBall();
    ctx.hud({ score, lives: ballsLeft, level: 'ROUND 1 · 9 BALLS' });
  }

  function launchBall(pwrOverride = power) {
    if (state !== 'aim') return;
    setAimDirection();
    state = 'roll';
    charging = false;
    throwArmed = false;
    bx = aimX; by = BALL_R; bz = 3.85;
    shotsFired++;
    lastHit = '';
    lastPocket = lastResult = null;
    physicsTime = 0;
    const speed = 1.65 + clamp(pwrOverride, 0, 1) * 7.48;
    vx = Math.sin(aimYaw) * speed;
    vz = -Math.cos(aimYaw) * speed;
    vy = 0;
    lastRelease = { from: aimX, target: targetX, power: pwrOverride, velocity: [vx, vz] };
    Audio.sfx('jump');
    renderBar();
  }

  function settleShot(pocket, reason) {
    if (predicting) { predicting = false; predicted = { pocket, reason }; return; }
    returnedAt = elapsed;
    const gained = (pocket?.pts ?? 0) * round;
    lastResult = { reason, gained };
    if (pocket) lastPocket = { points: pocket.pts, x: pocket.x, z: pocket.z };
    score += gained;
    lastHit = pocket ? `+${gained} PTS` : `${reason} · 0 PTS`;
    if (pocket) {
      if (pocket.pts >= 1000) ctx.achieve(`${id}:bullseye`);
      fx.burst(ball.position, pocket.col, 18);
      Audio.sfx(pocket.pts >= 400 ? 'cheer' : 'hit');
    }
    ballsLeft--;
    if (ballsLeft <= 0) {
      if (round < 3 && score >= round * 1800) {
        round++;
        ballsLeft = 6;
        lastHit = `ROUND ${round} · ${round}x BONUS!`;
        Audio.sfx('power');
      } else {
        state = 'over';
        renderBar();
        ctx.gameOver(score);
        return;
      }
    }
    renderBar();
    resetBall();
  }

  const physicsStep = 1 / 240;
  const gravity = 9.81;
  const boardCos = Math.cos(boardSlope), boardSin = Math.sin(boardSlope);

  function stepShot(dt) {
    if (state === 'roll' || state === 'ramp') {
      const rampProgress = clamp((-2.4 - bz) / .75, 0, 1);
      const slope = 2 * .46 / .75 * rampProgress;
      const speed = Math.hypot(vx, vz);
      const deceleration = .42 + gravity * slope / (1 + slope * slope);
      const drag = Math.max(0, 1 - deceleration * dt / Math.max(speed, .001));
      vx *= drag;
      vz *= drag;
      bx += vx * dt;
      bz += vz * dt;
      const t = clamp((-2.4 - bz) / .75, 0, 1);
      by = BALL_R + t * t * .46;
      rollAxis.set(vz, 0, -vx).normalize();
      if (!predicting) ball.rotateOnWorldAxis(rollAxis, speed * dt / BALL_R);
      if (speed < .15) {
        settleShot(null, t > 0 ? 'Roll fell short on the ramp' : 'Roll fell short');
        return;
      }
      if (t === 1) {
        state = 'air';
        lastRelease.lipX = bx;
        vz /= Math.hypot(1, slope);
        vy = -vz * slope;
      } else if (t > 0) {
        state = 'ramp';
      }
    } else {
      vy -= gravity * dt;
      bx += vx * dt;
      by += vy * dt;
      bz += vz * dt;
      if (!predicting) ball.rotation.x += vz * dt / BALL_R;
      if (bz < boardZ1 + BALL_R) {
        bz = boardZ1 + BALL_R;
        if (vz < 0) vz *= -.42;
      }
      if (bz > boardZ0 && vz > 0) {
        settleShot(null, 'Missed the pockets');
        return;
      }

      if (bz <= boardZ0) {
        const height = (by - boardY0) * boardCos + (bz - boardZ0) * boardSin;
        const normalVelocity = vy * boardCos + vz * boardSin;
        const alongBoard = (by - boardY0) * boardSin - (bz - boardZ0) * boardCos;
        let rimContact = false, openMouth = false;
        if (height < BALL_R + rimRadius) {
          for (const pocket of targetPockets) {
            const dx = bx - pocket.x;
            const ds = alongBoard - (boardZ0 - pocket.z) / boardCos;
            const radial = Math.hypot(dx, ds);
            if (radial > pocket.mouth + BALL_R + rimRadius) continue;
            const ringOffset = radial - pocket.mouth;
            const rimDistance = Math.hypot(ringOffset, height);
            if (radial > .0001 && rimDistance > .0001 && rimDistance < BALL_R + rimRadius) {
              const nx = dx / radial * ringOffset / rimDistance;
              const ns = ds / radial * ringOffset / rimDistance;
              const nh = height / rimDistance;
              const ny = ns * boardSin + nh * boardCos;
              const nz = -ns * boardCos + nh * boardSin;
              const penetration = BALL_R + rimRadius - rimDistance;
              bx += nx * penetration;
              by += ny * penetration;
              bz += nz * penetration;
              const intoRim = vx * nx + vy * ny + vz * nz;
              if (intoRim < 0) {
                vx -= 1.32 * intoRim * nx;
                vy -= 1.32 * intoRim * ny;
                vz -= 1.32 * intoRim * nz;
              }
              rimContact = true;
              break;
            }
            if (radial > pocket.mouth - BALL_R || normalVelocity >= 0) continue;
            openMouth = true;
            if (height <= 0) {
              state = 'capture';
              capturedPocket = pocket;
              captureTime = 0;
              return;
            }
            break;
          }
        }
        if (!rimContact && !openMouth && height < BALL_R && normalVelocity < 0) {
          const penetration = BALL_R - height;
          by += penetration * boardCos;
          bz += penetration * boardSin;
          const rebound = -normalVelocity * (normalVelocity < -1.1 ? 1.36 : 1);
          vy += rebound * boardCos;
          vz += rebound * boardSin;
          vx *= Math.exp(-1.35 * dt);
        }
      }
    }
    const sideLimit = 1.2 - BALL_R;
    if (Math.abs(bx) > sideLimit) {
      const side = Math.sign(bx);
      bx = side * sideLimit;
      if (vx * side > 0) vx *= -.55;
    }
  }

  function predictShot() {
    const saved = { bx, by, bz, vx, vy, vz, state, capturedPocket, captureTime, lastRelease };
    predicting = true; predicted = null;
    const yaw = Math.atan2(targetX - aimX, 8.27);
    const speed = 1.65 + clamp(power, 0, 1) * 7.48;
    state = 'roll'; bx = aimX; by = BALL_R; bz = 3.85; vy = 0;
    vx = Math.sin(yaw) * speed; vz = -Math.cos(yaw) * speed;
    lastRelease = {};
    const points = pathGeometry.getAttribute('position');
    let count = 0;
    for (let i = 0; i < 1700 && predicting && (state === 'roll' || state === 'ramp' || state === 'air'); i++) {
      stepShot(physicsStep);
      if (i % 6 === 0 && count < PATH_MAX) points.setXYZ(count++, bx, by + .02, bz);
    }
    if (state === 'capture') predicted = { pocket: capturedPocket, reason: 'Pocket entry' };
    if (count < PATH_MAX) points.setXYZ(count++, bx, by, bz);
    points.needsUpdate = true;
    pathGeometry.setDrawRange(0, count);
    pathLine.computeLineDistances();
    ({ bx, by, bz, vx, vy, vz, state, capturedPocket, captureTime, lastRelease } = saved);
    predicting = false;
    const pocket = predicted?.pocket;
    predictRing.visible = !!pocket;
    if (pocket && lastRingPocket !== pocket) {
      lastRingPocket = pocket;
      predictRing.geometry.dispose();
      predictRing.geometry = new THREE.TorusGeometry(pocket.mouth + .06, .04, 8, 40);
      predictRing.position.set(pocket.x, boardYAt(pocket.z) + .02, pocket.z);
    }
    if (pocket) {
      predictRing.material.color.setHex(pocket.pts >= 400 ? 0xffc23a : 0xffe08a);
    }
    return predicted;
  }

  function update(dt) {
    if (paused || state === 'over') return;
    dt = Math.min(dt, 0.04);
    elapsed += dt;
    const returning = (elapsed - returnedAt) / 1.08;
    returnBall.visible = returning >= 0 && returning < 1;
    if (returnBall.visible) {
      returnBall.position.set(1.53, .12, THREE.MathUtils.lerp(-3.88, 3.74, returning));
      returnBall.rotation.x = returning * 7.62 / BALL_R;
    }

    if (state === 'aim') {
      const a = Input.axis();
      if (Input.down('run')) aimX = clamp(aimX + a.x * dt * 1.4, -.82, .82);
      else targetX = clamp(targetX + a.x * dt * 1.56, -.95, .95);
      if (Input.pointer.moved && document.elementFromPoint(Input.pointer.x, Input.pointer.y)?.id === 'gl') {
        aimRay.setFromCamera(pointerAim.set(Input.pointer.ndcX, Input.pointer.ndcY), camera);
        if (aimRay.ray.intersectPlane(aimPlane, pointerWorld) && Math.abs(pointerWorld.x) <= 1.32 &&
            pointerWorld.y >= .12 && pointerWorld.y <= 2.52) {
          targetX = clamp(pointerWorld.x, -.95, .95);
        }
      }
      setAimDirection();
      if (Math.abs(a.y) > 0.1) power = clamp(power + a.y * dt * 0.65, 0, 1);

      // Hold-and-release charging OR quick tap to roll
      const fireDown = Input.down('fire') || Input.pointer.down;
      const freshPress = Input.pressed('fire') || Input.pointer.clicked;
      if (freshPress && !charging) { throwArmed = true; charging = true; chargeDir = 1; }
      if (charging && fireDown) {
        power += chargeDir * dt * 0.95;
        if (power >= 1.0) { power = 1.0; chargeDir = -1; }
        if (power <= 0) { power = 0; chargeDir = 1; }
        renderBar();
      } else if (throwArmed && charging && !fireDown) {
        throwArmed = false;
        launchBall(power);
      }

      if (state === 'aim') {
        bx = aimX;
        by = BALL_R;
        bz = 3.85;
        aimGuide.visible = aimMarker.visible = true;
        aimGuide.position.set(bx, 0, bz);
        aimGuide.rotation.y = -aimYaw;
        aimMarker.position.set(targetX, boardYAt(-4.42) + .047, -4.42);
        const key = `${aimX.toFixed(3)}|${targetX.toFixed(3)}|${power.toFixed(3)}`;
        if (key !== predictKey) { predictKey = key; predictShot(); renderBar(); }
        pathLine.visible = true;
        pathLine.material.opacity = charging ? .95 : .7;
        predictRing.scale.setScalar(1 + Math.sin(elapsed * 6) * .06);
        if (a.x || a.y || Input.pointer.moved) renderBar();
      }
    } else if (state === 'capture') {
      pathLine.visible = predictRing.visible = false;
      const pocket = capturedPocket;
      captureTime += dt;
      by -= dt * (1.4 + captureTime * 3);
      if (captureTime >= .24) {
        settleShot(pocket, 'Pocket entry');
        return;
      }
    } else {
      aimGuide.visible = aimMarker.visible = false;
      pathLine.visible = predictRing.visible = false; predictKey = '';
      shotTimer += dt;
      if (shotTimer > 7) { settleShot(null, 'Ball returned'); return; }
      physicsTime += dt;
      while (physicsTime >= physicsStep) {
        physicsTime -= physicsStep;
        stepShot(physicsStep);
        if (state === 'aim' || state === 'capture' || state === 'over') break;
      }
    }

    ball.position.set(bx, by, bz);
    updateRoller(dt);

    // Smoothly follow the ball on launch, then return to resting stance
    camPos.lerp(camRestPos, 1 - Math.exp(-dt * 6));
    camLook.lerp(camRestLook, 1 - Math.exp(-dt * 7));
    camera.position.copy(camPos);
    camera.lookAt(camLook);

    fx.update(dt, camera);
    ctx.hud({ score, lives: ballsLeft, level: `R${round} (${round}x) · BALLS: ${ballsLeft}` });
  }

  return {
    id,
    title: 'SKEE-ROLL BLITZ',
    scene,
    camera,
    start() { Save.countPlay(id); ctx.achieve(`${id}:play`); reset(); },
    update,
    render() {},
    pause() { paused = true; ui.style.display = 'none'; },
    resume() { paused = false; ui.style.display = 'block'; },
    restart() { reset(); },
    dispose() { disposed = true; removeResizeListener?.(); ui.remove(); fx.dispose(); disposeTree(scene); },
    qa() { return { id, score, lives: ballsLeft, level: round, state, shotsFired, shotTimer, bullets: 0, player: [bx, by, bz],
      cameraAspect: camera.aspect, elapsed, aim: { targetX, releaseX: aimX, yaw: aimYaw, power }, lastRelease, lastPocket, lastResult,
      prediction: predicted ? { points: predicted.pocket?.pts ?? 0, reason: predicted.reason } : null }; },
    qaRoll(pwr = defaultPower) { launchBall(pwr); },
  };
}

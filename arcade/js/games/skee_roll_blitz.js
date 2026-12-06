import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { Input } from '../core/input.js';
import { Audio } from '../core/audio.js';
import { Save } from '../core/save.js';
import { Fx } from '../core/fx.js';
import { pbr, canvasTexture, disposeTree } from '../core/assets.js';
import { avatarBone, loadCustomAvatar } from '../lobby/avatar.js';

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

  const roomFloor = new THREE.Mesh(new THREE.PlaneGeometry(16, 22), pbr('carpet', { color: 0x706481, repeat: 3, roughness: 0.9 }));
  roomFloor.rotation.x = -Math.PI / 2; roomFloor.position.y = -0.3; scene.add(roomFloor);
  const woodMat = pbr('wood', { color: 0xb68c59, repeat: 4, roughness: 0.42 });
  const deckMat = pbr('wood', { color: 0x76523b, roughness: 0.48 });
  const railMat = pbr('wood', { color: 0x563b2e, roughness: 0.45 });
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
    g.fillStyle = '#2d2017'; g.fillRect(0, 0, w, h);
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
    { x: 0,    z: -5.00, r: 0.26, pts: 1000, col: 0xffe448, hex: '#ffe448', label: '1000' },
    { x: 0,    z: -4.42, r: 0.30, pts: 500,  col: 0xff4fd8, hex: '#ff4fd8', label: '500' },
    { x: -0.66,z: -4.60, r: 0.28, pts: 400,  col: 0x3ff6ff, hex: '#3ff6ff', label: '400' },
    { x: 0.66, z: -4.60, r: 0.28, pts: 400,  col: 0x3ff6ff, hex: '#3ff6ff', label: '400' },
    { x: 0,    z: -3.88, r: 0.34, pts: 300,  col: 0xa855f7, hex: '#c084fc', label: '300' },
    { x: 0,    z: -3.40, r: 0.44, pts: 200,  col: 0x39ff9a, hex: '#39ff9a', label: '200' },
  ].map(pocket => ({ ...pocket, mouth: Math.max(.171, pocket.r * .68) }));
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
  const POCKETS = targetPockets.map(rg => {
    const y = boardYAt(rg.z) + 0.03;
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(rg.mouth, 0.033, 10, 32),
      trimMat
    );
    ring.position.set(rg.x, y, rg.z);
    ring.rotation.x = -Math.PI / 2 + boardSlope;
    scene.add(ring);

    const cup = new THREE.Group();
    cup.position.set(rg.x, y - .03, rg.z);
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

    return { ...rg, y };
  });

  // Ball & Aim guide
  const BALL_R = 0.16;
  const ball = new THREE.Mesh(
    new THREE.SphereGeometry(BALL_R, 18, 14),
    new THREE.MeshStandardMaterial({ color: 0xa36d43, roughness: 0.42, metalness: 0.08 })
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
      <label>Power <input type="range" min="35" max="100" value="78" data-skee-power></label>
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
  let aimX = 0, targetX = 0, aimYaw = 0, power = 0.78, charging = false, chargeDir = 1;
  let returnedAt = -Infinity, lastRelease = null, lastPocket = null;
  let state = 'aim'; // 'aim' | 'roll' | 'ramp' | 'air' | 'over'
  let throwArmed = false;
  let bx = 0, by = BALL_R, bz = 3.85, vx = 0, vy = 0, vz = 0;
  let score = 0, round = 1, ballsLeft = 9, shotsFired = 0, paused = false, elapsed = 0, lastHit = '';
  let shotTimer = 0;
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
    const hand = avatarBone(root, 'RightHand', 'MiddleHand.R');
    roller = { root, animator, arm, hand, rest: arm?.quaternion.clone() };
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
    hint.textContent = charging ? 'Release to roll' : state === 'aim' ? 'Aim at the rings' : 'Ball in play';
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
    power = 0.78;
    chargeDir = 1;
    lastHit = '';
    paused = false;
    elapsed = 0;
    returnedAt = -Infinity;
    returnBall.visible = false;
    lastRelease = lastPocket = null;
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
    const speed = 5.5 + clamp(pwrOverride, 0.35, 1.0) * 3.5;
    vx = Math.sin(aimYaw) * speed;
    vz = -Math.cos(aimYaw) * speed;
    vy = 0;
    lastRelease = { from: aimX, target: targetX, power: pwrOverride, velocity: [vx, vz] };
    Audio.sfx('jump');
    renderBar();
  }

  function awardPocket(pts, col, label) {
    returnedAt = elapsed;
    lastPocket = { points: pts, x: bx, z: bz };
    const gained = pts * round;
    score += gained;
    lastHit = round > 1 ? `+${gained} (${round}x!)` : label;
    if (pts >= 1000) ctx.achieve(`${id}:bullseye`);
    fx.burst(ball.position, col, 18);
    Audio.sfx(pts >= 400 ? 'cheer' : 'hit');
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
      if (Input.pointer.moved) {
        aimRay.setFromCamera(pointerAim.set(Input.pointer.ndcX, Input.pointer.ndcY), camera);
        if (aimRay.ray.intersectPlane(aimPlane, pointerWorld) && Math.abs(pointerWorld.x) <= 1.32 &&
            pointerWorld.y >= .12 && pointerWorld.y <= 2.52) {
          targetX = clamp(pointerWorld.x, -.95, .95);
        }
      }
      setAimDirection();
      if (Math.abs(a.y) > 0.1) power = clamp(power + a.y * dt * 0.65, 0.35, 1.0);

      // Hold-and-release charging OR quick tap to roll
      const fireDown = Input.down('fire') || Input.pointer.down;
      const freshPress = Input.pressed('fire') || Input.pointer.clicked;
      if (freshPress && !charging) { throwArmed = true; charging = true; chargeDir = 1; }
      if (charging && fireDown) {
        power += chargeDir * dt * 0.95;
        if (power >= 1.0) { power = 1.0; chargeDir = -1; }
        if (power <= 0.38) { power = 0.38; chargeDir = 1; }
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
        if (a.x || a.y || Input.pointer.moved) renderBar();
      }
    } else if (state === 'capture') {
      const pocket = capturedPocket;
      captureTime += dt;
      const settle = 1 - Math.exp(-dt * 20);
      bx = THREE.MathUtils.lerp(bx, pocket.x, settle);
      bz = THREE.MathUtils.lerp(bz, pocket.z, settle);
      by -= dt * (1.4 + captureTime * 3);
      if (captureTime >= .24) {
        awardPocket(pocket.pts, pocket.col, `+${pocket.pts} PTS!`);
        return;
      }
    } else {
      aimGuide.visible = aimMarker.visible = false;
      shotTimer += dt;
      if (shotTimer > 5) { awardPocket(100, 0xb08a53, '+100 GUTTER'); return; }

      if (state === 'roll') {
        bx += vx * dt;
        bz += vz * dt;
        vx *= Math.exp(-0.25 * dt);
        vz *= Math.exp(-0.25 * dt);
        rollAxis.set(vz, 0, -vx).normalize();
        ball.rotateOnWorldAxis(rollAxis, Math.hypot(vx, vz) * dt / BALL_R);
        if (bx < -1.04) { bx = -1.04; vx = Math.abs(vx) * 0.78; Audio.sfx('hit'); }
        if (bx > 1.04) { bx = 1.04; vx = -Math.abs(vx) * 0.78; Audio.sfx('hit'); }
        if (bz <= -2.4) state = 'ramp';
      } else if (state === 'ramp') {
        bx += vx * dt;
        bz += vz * dt;
        vz += 1.3 * dt;
        const t = clamp((-2.4 - bz) / 0.75, 0, 1);
        by = BALL_R + t * t * 0.46;
        rollAxis.set(vz, 0, -vx).normalize();
        ball.rotateOnWorldAxis(rollAxis, Math.hypot(vx, vz) * dt / BALL_R);
        if (bx < -1.04) { bx = -1.04; vx = Math.abs(vx) * 0.75; }
        if (bx > 1.04) { bx = 1.04; vx = -Math.abs(vx) * 0.75; }
        if (bz <= -3.15) {
          state = 'air';
          const spd = Math.abs(vz);
          vy = spd * 0.52;
          vz *= 0.62;
          vx *= 0.7;
        }
      } else if (state === 'air') {
        vy -= 11.8 * dt;
        bx += vx * dt;
        by += vy * dt;
        bz += vz * dt;
        ball.rotation.x -= Math.abs(vz) * dt / BALL_R;

        if (bx < -1.04) { bx = -1.04; vx = Math.abs(vx) * 0.72; }
        if (bx > 1.04) { bx = 1.04; vx = -Math.abs(vx) * 0.72; }
        if (bz < -5.28) { bz = -5.28; vz = Math.abs(vz) * 0.45; }

        // Check scoring pockets first when descending near the board
        let scored = false;
        for (const rg of POCKETS) {
          if (Math.hypot(bx - rg.x, bz - rg.z) < rg.r + 0.06 && by <= rg.y + BALL_R + 0.14 && vy < 2.2) {
            state = 'capture';
            capturedPocket = rg;
            captureTime = 0;
            scored = true;
            break;
          }
        }
        if (scored) return;

        // Collide & roll on inclined target board
        const floorY = bz <= boardZ0 ? boardYAt(bz) + BALL_R : BALL_R;
        if (by <= floorY) {
          by = floorY;
          if (vy < -1.2) {
            vy = -vy * 0.35;
          } else {
            vy = 0;
            // Slide back down inclined board toward lower pockets if ball didn't reach a hole
            vz += 4.2 * dt;
          }
          vx *= (1 - 1.5 * dt);
        }

        // Gutter fallback if ball rolls off the bottom of the target board
        if (bz > -2.85 && vy <= 0.2) {
          awardPocket(100, 0x39ff9a, '+100 GUTTER');
          return;
        }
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
      cameraAspect: camera.aspect, elapsed, aim: { targetX, releaseX: aimX, yaw: aimYaw, power }, lastRelease, lastPocket }; },
    qaRoll(pwr = 0.78) { launchBall(pwr); },
  };
}

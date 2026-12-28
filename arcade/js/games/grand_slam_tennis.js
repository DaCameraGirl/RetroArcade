import * as THREE from 'three';
import { Input } from '../core/input.js';
import { Audio } from '../core/audio.js';
import { Fx } from '../core/fx.js';
import { canvasTexture, disposeTree } from '../core/assets.js';

import { Save } from '../core/save.js';
import { avatarArm, avatarBone, loadCustomAvatar, poseAvatarArm, EQUIPMENT_GRIPS } from '../lobby/avatar.js';

const clamp = THREE.MathUtils.clamp;
const POINTS = ['0', '15', '30', '40'];

// Premium hard court: sapphire playing area inside an emerald surround with
// crisp regulation lines and a painted tournament mark behind each baseline.
function tennisCourtTexture() {
  return canvasTexture(1024, 1024, (g, w, h) => {
    g.fillStyle = '#17473a';
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 5000; i++) {
      g.fillStyle = i % 2 ? 'rgba(255,255,255,.018)' : 'rgba(0,0,0,.04)';
      g.fillRect((i * 131) % w, (i * 241) % h, 2, 2);
    }
    const inner = g.createLinearGradient(0, h * .08, 0, h * .92);
    inner.addColorStop(0, '#1f4f8f'); inner.addColorStop(.5, '#23599d'); inner.addColorStop(1, '#1f4f8f');
    g.fillStyle = inner;
    g.fillRect(w * 0.14, h * 0.08, w * 0.72, h * 0.84);
    g.strokeStyle = '#f4f6f8';
    g.lineWidth = 7;
    g.strokeRect(w * 0.14, h * 0.08, w * 0.72, h * 0.84);
    g.strokeRect(w * 0.21, h * 0.08, w * 0.58, h * 0.84);
    g.beginPath();
    g.moveTo(w * 0.21, h * 0.28); g.lineTo(w * 0.79, h * 0.28);
    g.moveTo(w * 0.21, h * 0.72); g.lineTo(w * 0.79, h * 0.72);
    g.moveTo(w * 0.5, h * 0.28); g.lineTo(w * 0.5, h * 0.72);
    g.moveTo(w * 0.5, h * 0.08); g.lineTo(w * 0.5, h * 0.11);
    g.moveTo(w * 0.5, h * 0.89); g.lineTo(w * 0.5, h * 0.92);
    g.stroke();
    g.font = 'bold 30px Georgia, serif'; g.textAlign = 'center'; g.fillStyle = 'rgba(244,246,248,.55)';
    g.fillText('RETROARCADE GRAND', w / 2, h * .965);
    g.save(); g.translate(w / 2, h * .045); g.rotate(Math.PI); g.fillText('RETROARCADE GRAND', 0, 0); g.restore();
  });
}

function buildTennisPlayer(config, racketColor, isDisposed) {
  const player = new THREE.Group();
  const racket = new THREE.Group();
  racket.position.set(.38, 1.0, -.21);
  player.add(racket);
  player.userData.arm = racket;
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(.027, .031, .29, 12),
    new THREE.MeshStandardMaterial({ color: 0x1d1f24, roughness: .86 }));
  grip.rotation.x = Math.PI / 2; grip.position.z = -.12; racket.add(grip);
  const frameMat = new THREE.MeshStandardMaterial({ color: racketColor, metalness: .45, roughness: .3 });
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(.018, .023, .24, 12), frameMat);
  shaft.rotation.x = Math.PI / 2; shaft.position.z = -.34; racket.add(shaft);
  const hoop = new THREE.Mesh(new THREE.TorusGeometry(.196, .019, 10, 36), frameMat);
  hoop.scale.y = 1.20; hoop.rotation.x = Math.PI / 2; hoop.position.z = -.65; racket.add(hoop);
  const lines = [];
  for (let i = -5; i <= 5; i++) {
    const t = i / 6;
    const edge = Math.sqrt(1 - t * t);
    lines.push(t * .18, 0, -.65 - edge * .216, t * .18, 0, -.65 + edge * .216,
      -edge * .18, 0, -.65 + t * .216, edge * .18, 0, -.65 + t * .216);
  }
  const strings = new THREE.BufferGeometry();
  strings.setAttribute('position', new THREE.Float32BufferAttribute(lines, 3));
  racket.add(new THREE.LineSegments(strings, new THREE.LineBasicMaterial({ color: 0xf0ead8 })));
  loadCustomAvatar(config).then(avatar => {
    if (isDisposed()) return;
    avatar.root.rotation.y = Math.PI;
    player.add(avatar.root);
    player.userData.figure = avatar;
    player.userData.grip = avatarBone(avatar.root, 'RightHand', 'MiddleHand.R');
    player.userData.rightArm = avatarArm(avatar.root, 'Right');
    player.userData.leftArm = avatarArm(avatar.root, 'Left');
    player.userData.leftHand = avatarBone(avatar.root, 'LeftHand', 'Palm.L');
    player.userData.spine = avatarBone(avatar.root, 'Spine1', 'Spine', 'Abdomen');
    player.userData.spineRest = player.userData.spine?.quaternion.clone();
    const legBone = (...names) => {
      const b = avatarBone(avatar.root, ...names);
      return b ? { bone: b, rest: b.quaternion.clone() } : null;
    };
    player.userData.legs = {
      thighs: [legBone('LeftUpLeg', 'UpperLeg.L'), legBone('RightUpLeg', 'UpperLeg.R')],
      shins: [legBone('LeftLeg', 'LowerLeg.L'), legBone('RightLeg', 'LowerLeg.R')],
    };
    // Seat the racket in the hand at once so it never shows the unposed grip.
    player.updateMatrixWorld(true);
    updateAthlete(player, 0, false, 0);
  }).catch(error => console.warn('Tennis player unavailable', error));
  return player;
}

// Stroke model. `swing` runs 1 -> 0; the hand follows an arc around the
// shoulder from the backswing behind the body, through contact beside the
// hip, to a high follow-through across the chest. `side` is +1 for a
// forehand and -1 for a backhand, in the player's own frame (facing -z).
const gripPosition = new THREE.Vector3();
const strokeHand = new THREE.Vector3(), strokeShoulder = new THREE.Vector3(), strokePole = new THREE.Vector3();
const strokeFingers = new THREE.Vector3(), strokeDir = new THREE.Vector3();
const _leftTarget = new THREE.Vector3(), _leftPole = new THREE.Vector3(), _leftFingers = new THREE.Vector3();
const _pWrist = new THREE.Vector3(), _pIdx = new THREE.Vector3(), _pPnk = new THREE.Vector3();
const _pMid1 = new THREE.Vector3(), _pMid2 = new THREE.Vector3();
const _knuckleDir = new THREE.Vector3(), _handleAxis = new THREE.Vector3(), _palmOut = new THREE.Vector3();
const _desiredPalm = new THREE.Vector3(), _palmCurProj = new THREE.Vector3(), _palmDesProj = new THREE.Vector3();
const _twistCross = new THREE.Vector3(), _racketFwd = new THREE.Vector3(), _racketUp = new THREE.Vector3();
const _racketX = new THREE.Vector3(), _racketZ = new THREE.Vector3(), _throatWorld = new THREE.Vector3();
const _playerQuatInv = new THREE.Quaternion(), _parentQuatInv = new THREE.Quaternion();
const _gripWorldQuat = new THREE.Quaternion(), _twistQuat = new THREE.Quaternion(), _racketQuat = new THREE.Quaternion();
const _racketBasis = new THREE.Matrix4();

function updateAthlete(player, dt, running, swing, side = 1, serve = false, tossProgress = 0) {
  const { figure, grip, arm, rightArm, leftArm, spine, spineRest, legs } = player.userData;
  if (!figure) { arm.rotation.x = -Math.sin(swing * Math.PI) * 1.4; return; }
  figure.animator.play(running ? 'Running' : 'Idle', { fade: .12 });
  figure.animator.update(dt);
  const t = 1 - swing;
  const coil = swing > 0
    ? side * (.75 * (1 - t) - .55 * t)
    : (tossProgress > 0 ? .38 * tossProgress : 0);
  figure.root.rotation.y = Math.PI + coil;
  if (spine && spineRest) {
    spine.quaternion.copy(spineRest);
    if (swing > 0) {
      spine.rotateY(coil * .5);
      spine.rotateX(serve ? (.18 * t - .14 * (1 - t)) : .12);
    } else if (tossProgress > 0) {
      spine.rotateX(-.14 * tossProgress);
    } else if (running) {
      spine.rotateX(.11);
    }
  }

  // Athletic split-step / knee-bend stance when stationary or swinging
  if (legs && !running) {
    const bend = swing > 0
      ? .28
      : tossProgress > 0
        ? .22 - .08 * tossProgress
        : .21 + Math.sin(performance.now() * .0045) * .022;
    for (const th of legs.thighs) {
      if (th) { th.bone.quaternion.copy(th.rest); th.bone.rotateX(-bend); }
    }
    for (const sh of legs.shins) {
      if (sh) { sh.bone.quaternion.copy(sh.rest); sh.bone.rotateX(bend * 1.65); }
    }
    figure.root.position.y = -(1 - Math.cos(bend)) * .44;
  } else {
    figure.root.position.y = 0;
  }
  figure.root.updateMatrixWorld(true);

  if (rightArm) {
    if (swing > 0) {
      if (serve) {
        // Trophy position, then reach up and pronate through the ball.
        const a = -1.2 + t * 2.6;
        strokeShoulder.set(.2, 1.42, 0);
        strokeHand.set(.25 + Math.sin(a) * .15, 1.42 + Math.cos(a * .9) * .62, -Math.sin(a) * .55);
        strokeDir.subVectors(strokeHand, strokeShoulder).normalize();
        strokeFingers.copy(strokeHand).addScaledVector(strokeDir, .24).add(new THREE.Vector3(0, .1, -.15));
        _desiredPalm.set(0, -.25, -.97).normalize();
      } else {
        const a = -.95 + t * 3.1;
        strokeShoulder.set(side * .05 + .12, 1.3, 0);
        const r = .72;
        strokeHand.set(strokeShoulder.x + side * r * Math.cos(a), .98 + t * .5, -r * Math.sin(a));
        strokeDir.subVectors(strokeHand, strokeShoulder).normalize();
        strokeFingers.copy(strokeHand).addScaledVector(strokeDir, .24).add(new THREE.Vector3(-side * .05, .08, -.12));
        // Forehand hits with palm side facing net (-Z); backhand hits with back of hand facing net
        _desiredPalm.set(0, side > 0 ? .14 : -.14, side > 0 ? -1 : 1).normalize();
      }
      strokePole.set(side * .25, -1, .15).normalize();
    } else if (tossProgress > 0) {
      // Serve trophy pose: racket held high behind right shoulder ready to strike
      strokeHand.set(.34, 1.48 + tossProgress * .14, .12);
      strokePole.set(.75, -.3, .55).normalize();
      strokeFingers.copy(strokeHand).add(new THREE.Vector3(.05, .28, -.08));
      _desiredPalm.set(-.4, .2, -.9).normalize();
    } else {
      // Ready position: racket held out in front at waist height
      strokeHand.set(.12, 1.02, -.42);
      strokePole.set(.55, -.65, .25).normalize();
      strokeFingers.copy(strokeHand).add(new THREE.Vector3(-.12, .22, -.20));
      _desiredPalm.set(-.65, .45, -.60).normalize();
    }

    player.localToWorld(strokeHand);
    player.localToWorld(strokeFingers);
    strokePole.transformDirection(player.matrixWorld);
    poseAvatarArm(rightArm, strokeHand, strokePole, strokeFingers, EQUIPMENT_GRIPS.racket);
    figure.root.updateMatrixWorld(true);

    // Align RightHand palm roll to desired stroke face orientation & anchor racket in closed fingers
    if (grip) {
      const idx1 = rightArm.digits?.[1]?.[0]?.bone;
      const pnk1 = rightArm.digits?.[4]?.[0]?.bone;
      const mid1 = rightArm.digits?.[2]?.[0]?.bone;
      const mid2 = rightArm.digits?.[2]?.[1]?.bone;

      _desiredPalm.transformDirection(player.matrixWorld).normalize();
      if (idx1 && pnk1 && mid1) {
        grip.getWorldPosition(_pWrist);
        idx1.getWorldPosition(_pIdx);
        pnk1.getWorldPosition(_pPnk);
        mid1.getWorldPosition(_pMid1);
        _knuckleDir.subVectors(_pMid1, _pWrist).normalize();
        _handleAxis.subVectors(_pIdx, _pPnk).normalize();
        _palmOut.crossVectors(_handleAxis, _knuckleDir).normalize();

        // Twist RightHand around knuckleDir so palmOut matches desiredPalm (prevents edge-on twisting)
        _palmCurProj.copy(_palmOut).addScaledVector(_knuckleDir, -_palmOut.dot(_knuckleDir));
        _palmDesProj.copy(_desiredPalm).addScaledVector(_knuckleDir, -_desiredPalm.dot(_knuckleDir));
        if (_palmCurProj.lengthSq() > 1e-4 && _palmDesProj.lengthSq() > 1e-4) {
          _palmCurProj.normalize();
          _palmDesProj.normalize();
          const dot = clamp(_palmCurProj.dot(_palmDesProj), -1, 1);
          _twistCross.crossVectors(_palmCurProj, _palmDesProj);
          const angle = Math.atan2(_twistCross.dot(_knuckleDir), dot);
          _twistQuat.setFromAxisAngle(_knuckleDir, angle);
          grip.getWorldQuaternion(_gripWorldQuat);
          grip.parent.getWorldQuaternion(_parentQuatInv).invert();
          grip.quaternion.copy(_parentQuatInv).multiply(_twistQuat).multiply(_gripWorldQuat);
          figure.root.updateMatrixWorld(true);

          // Re-sample world positions after calibrated hand roll
          grip.getWorldPosition(_pWrist);
          idx1.getWorldPosition(_pIdx);
          pnk1.getWorldPosition(_pPnk);
          mid1.getWorldPosition(_pMid1);
          if (mid2) mid2.getWorldPosition(_pMid2);
          else _pMid2.copy(_pMid1);
          _knuckleDir.subVectors(_pMid1, _pWrist).normalize();
          _handleAxis.subVectors(_pIdx, _pPnk).normalize();
          _palmOut.crossVectors(_handleAxis, _knuckleDir).normalize();
        }

        // Handle center sits inside the curled middle finger pocket
        gripPosition.addVectors(_pMid1, _pMid2).multiplyScalar(.5);
        _racketFwd.copy(_handleAxis).addScaledVector(_knuckleDir, .42).normalize();
        _racketZ.copy(_racketFwd).negate();
        _racketX.crossVectors(_palmOut, _racketZ).normalize();
        _racketUp.crossVectors(_racketZ, _racketX).normalize();
        _racketBasis.makeBasis(_racketX, _racketUp, _racketZ);
        _racketQuat.setFromRotationMatrix(_racketBasis);

        player.getWorldQuaternion(_playerQuatInv).invert();
        arm.quaternion.copy(_playerQuatInv).multiply(_racketQuat);
        // Offset by +0.12 along racketFwd so handle grip center (z = -0.12) sits in the palm
        gripPosition.addScaledVector(_racketFwd, -.12);
        arm.position.copy(player.worldToLocal(gripPosition));
      } else {
        grip.getWorldPosition(gripPosition);
        grip.getWorldQuaternion(_gripWorldQuat);
        player.getWorldQuaternion(_playerQuatInv).invert();
        arm.position.copy(player.worldToLocal(gripPosition));
        arm.quaternion.copy(_playerQuatInv).multiply(_gripWorldQuat);
      }
    }
  }

  // Left arm: cradles racket throat in ready stance, lifts ball on serve toss, extends for balance on swings
  if (leftArm) {
    if (swing === 0 && tossProgress === 0) {
      // Cradle the racket throat (z = -0.34 in racket local space)
      _throatWorld.set(0, 0, -.34).applyQuaternion(arm.quaternion).add(arm.position);
      player.localToWorld(_throatWorld);
      _leftPole.set(-.6, -.5, .25).normalize().transformDirection(player.matrixWorld);
      _leftFingers.copy(_throatWorld).addScaledVector(new THREE.Vector3(.1, .15, -.1).transformDirection(player.matrixWorld), 1);
      poseAvatarArm(leftArm, _throatWorld, _leftPole, _leftFingers, EQUIPMENT_GRIPS.basketball);
    } else if (tossProgress > 0 && swing === 0) {
      const lift = clamp(tossProgress / .55, 0, 1);
      _leftTarget.set(-.15, THREE.MathUtils.lerp(1.16, 1.88, lift), -.44);
      player.localToWorld(_leftTarget);
      _leftPole.set(-.5, -.4, .2).normalize().transformDirection(player.matrixWorld);
      _leftFingers.copy(_leftTarget).add(new THREE.Vector3(0, .18, 0));
      poseAvatarArm(leftArm, _leftTarget, _leftPole, _leftFingers, lift > .45 ? EQUIPMENT_GRIPS.relaxed : EQUIPMENT_GRIPS.basketball);
    } else if (serve) {
      _leftTarget.set(-.26, .96, -.16);
      player.localToWorld(_leftTarget);
      _leftPole.set(-.65, -.5, .3).normalize().transformDirection(player.matrixWorld);
      poseAvatarArm(leftArm, _leftTarget, _leftPole, null, EQUIPMENT_GRIPS.relaxed);
    } else {
      // Rotational counter-balance during forehand / backhand
      const sweepZ = side > 0 ? THREE.MathUtils.lerp(-.34, .22, t) : .26;
      _leftTarget.set(-.46, 1.14, sweepZ);
      player.localToWorld(_leftTarget);
      _leftPole.set(-.65, -.45, .25).normalize().transformDirection(player.matrixWorld);
      poseAvatarArm(leftArm, _leftTarget, _leftPole, null, EQUIPMENT_GRIPS.relaxed);
    }
    figure.root.updateMatrixWorld(true);
  }
}

// Night-session stadium bowl around the court.
function buildStadium(scene) {
  const add = (geometry, material, x, y, z) => {
    const object = new THREE.Mesh(geometry, material);
    object.position.set(x, y, z);
    scene.add(object);
    return object;
  };
  const apronMat = new THREE.MeshStandardMaterial({ color: 0x123a2f, roughness: .8 });
  const wallMat = new THREE.MeshStandardMaterial({ color: 0x0f2a24, roughness: .7 });
  const standMat = new THREE.MeshStandardMaterial({ color: 0x1a1f2a, roughness: .85 });
  const seatMat = new THREE.MeshStandardMaterial({ color: 0x1f4a3e, roughness: .6 });
  const steel = new THREE.MeshStandardMaterial({ color: 0x8b95a3, metalness: .85, roughness: .3 });
  const darkSteel = new THREE.MeshStandardMaterial({ color: 0x262b33, metalness: .6, roughness: .4 });
  const apron = add(new THREE.PlaneGeometry(40, 50), apronMat, 0, -.03, 0);
  apron.rotation.x = -Math.PI / 2;

  // Perimeter sponsor boards
  const board = canvasTexture(1024, 96, (g, w, h) => {
    g.fillStyle = '#0d2a52'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#c9a95c'; g.fillRect(0, 0, w, 5); g.fillRect(0, h - 5, w, 5);
    g.font = 'bold 44px Georgia, serif'; g.textAlign = 'center'; g.fillStyle = '#f3efe4';
    g.fillText('GRAND SLAM', w * .2, h * .68);
    g.font = '600 32px system-ui, sans-serif'; g.fillStyle = '#c9d6ea';
    g.fillText('RETROARCADE GRAND RESORT', w * .68, h * .66);
  });
  board.wrapS = THREE.RepeatWrapping;
  const boardMat = new THREE.MeshStandardMaterial({ map: board, roughness: .5, emissive: 0xffffff, emissiveMap: board, emissiveIntensity: .25 });
  for (const [x, z, w, ry] of [[0, -16.5, 26, 0], [0, 16.5, 26, Math.PI], [-12.5, 0, 33, Math.PI / 2], [12.5, 0, 33, -Math.PI / 2]]) {
    const m = add(new THREE.PlaneGeometry(w, 1.0), boardMat, x, .5, z);
    m.rotation.y = ry;
  }

  // Tiered stands on all four sides with a seated crowd
  const crowdBody = new THREE.InstancedMesh(new THREE.CapsuleGeometry(.24, .38, 2, 6), new THREE.MeshStandardMaterial({ roughness: .9 }), 900);
  const crowdHead = new THREE.InstancedMesh(new THREE.SphereGeometry(.15, 7, 5), new THREE.MeshStandardMaterial({ roughness: .7 }), 900);
  const clothes = [0xe8e4da, 0x2b3a5c, 0x7a2e3a, 0x2f5a4a, 0xc9a95c, 0x3d3f46, 0x6a7fa8, 0xa35b3c];
  const skin = [0x8d5a3b, 0xc89070, 0xe0b496, 0x6b4029, 0xb27552];
  const m4 = new THREE.Matrix4(), col = new THREE.Color();
  let n = 0;
  const crowdBase = [];
  const sides = [
    { axis: 'z', sign: -1, start: 17.6, len: 28 }, { axis: 'z', sign: 1, start: 17.6, len: 28 },
    { axis: 'x', sign: -1, start: 13.6, len: 36 }, { axis: 'x', sign: 1, start: 13.6, len: 36 },
  ];
  for (const side of sides) {
    for (let tier = 0; tier < 6; tier++) {
      const depth = side.start + tier * 1.2;
      const y = .6 + tier * .75;
      const geom = side.axis === 'z' ? new THREE.BoxGeometry(side.len, .75, 1.2) : new THREE.BoxGeometry(1.2, .75, side.len);
      add(geom, standMat, side.axis === 'x' ? side.sign * depth : 0, y - .375 + .2, side.axis === 'z' ? side.sign * depth : 0);
      const seatGeom = side.axis === 'z' ? new THREE.BoxGeometry(side.len, .12, .5) : new THREE.BoxGeometry(.5, .12, side.len);
      add(seatGeom, seatMat, side.axis === 'x' ? side.sign * depth : 0, y + .26, side.axis === 'z' ? side.sign * depth : 0);
      const count = Math.floor(side.len / .75);
      for (let i = 0; i < count && n < 900; i++) {
        if ((i * 7 + tier * 3) % 9 === 0) continue; // a few empty seats
        const along = -side.len / 2 + .4 + i * .75;
        const p = side.axis === 'z' ? new THREE.Vector3(along, y + .62, side.sign * depth) : new THREE.Vector3(side.sign * depth, y + .62, along);
        crowdBase.push(p);
        crowdBody.setMatrixAt(n, m4.makeTranslation(p.x, p.y, p.z));
        crowdBody.setColorAt(n, col.setHex(clothes[(i * 5 + tier) % clothes.length]).multiplyScalar(.75));
        crowdHead.setMatrixAt(n, m4.makeTranslation(p.x, p.y + .45, p.z));
        crowdHead.setColorAt(n, col.setHex(skin[(i * 3 + tier) % skin.length]));
        n++;
      }
    }
    // Back wall of the bowl
    const back = side.axis === 'z' ? new THREE.BoxGeometry(side.len + 8, 5, .4) : new THREE.BoxGeometry(.4, 5, side.len + 8);
    add(back, wallMat, side.axis === 'x' ? side.sign * (side.start + 7.4) : 0, 3.5, side.axis === 'z' ? side.sign * (side.start + 7.4) : 0);
  }
  crowdBody.count = n; crowdHead.count = n;
  scene.add(crowdBody, crowdHead);

  // Floodlight towers at the corners
  const lampMat = new THREE.MeshBasicMaterial({ color: 0xfff6e6, toneMapped: false });
  for (const [x, z] of [[-15, -20], [15, -20], [-15, 20], [15, 20]]) {
    add(new THREE.CylinderGeometry(.25, .4, 16, 10), darkSteel, x, 8, z);
    const head = add(new THREE.BoxGeometry(3.2, 1.6, .4), darkSteel, x, 16.4, z);
    head.lookAt(0, 0, 0);
    for (let r = 0; r < 2; r++) for (let c = 0; c < 4; c++) {
      const lamp = new THREE.Mesh(new THREE.CircleGeometry(.26, 12), lampMat);
      lamp.position.set(-1.15 + c * .77, -.38 + r * .76, .21);
      head.add(lamp);
    }
  }

  // Umpire chair, benches and net posts in tournament green
  const chairMat = new THREE.MeshStandardMaterial({ color: 0x1d5a47, roughness: .5 });
  for (const x of [-6.28, -5.73]) {
    add(new THREE.CylinderGeometry(.03, .03, 2.25, 10), chairMat, x, 1.10, -.37);
    add(new THREE.CylinderGeometry(.03, .03, 1.69, 10), chairMat, x, .77, .18).rotation.x = -.42;
  }
  for (let i = 1; i < 6; i++) add(new THREE.BoxGeometry(.58, .045, .16), chairMat, -6, i * .26, .50 - i * .115);
  add(new THREE.BoxGeometry(.66, .10, .62), chairMat, -6, 1.65, -.22);
  add(new THREE.BoxGeometry(.66, .46, .10), chairMat, -6, 1.90, -.55);
  for (const z of [-1.6, 1.6]) {
    add(new THREE.BoxGeometry(.6, .45, 1.8), chairMat, 7.6, .23, z);
    add(new THREE.BoxGeometry(.12, .5, 1.8), chairMat, 7.85, .6, z);
    add(new THREE.BoxGeometry(.6, .6, .6), new THREE.MeshStandardMaterial({ color: 0xd8d2c4, roughness: .5 }), 7.6, .3, z + 1.3);
  }
  for (const x of [-5.52, 5.52]) add(new THREE.CylinderGeometry(.07, .087, 1.04, 16), chairMat, x, .52, 0);
  void steel;
  return { crowdBody, crowdHead, crowdBase };
}

export function createGrandSlamTennis(ctx) {
  const id = 'grand-slam-tennis';
  const scene = new THREE.Scene();
  // Night session under floodlights.
  scene.background = canvasTexture(16, 256, (g, w, h) => {
    const sky = g.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#04070f'); sky.addColorStop(.55, '#0b1730'); sky.addColorStop(1, '#1a2a45');
    g.fillStyle = sky; g.fillRect(0, 0, w, h);
  });
  scene.fog = new THREE.Fog('#0b1426', 40, 90);
  scene.add(new THREE.HemisphereLight(0xcfdcff, 0x0e1a16, .9));
  const sun = new THREE.DirectionalLight(0xfff4e2, 1.9);
  sun.position.set(-10, 20, 14);
  scene.add(sun);
  const sun2 = new THREE.DirectionalLight(0xe6eeff, 1.1);
  sun2.position.set(12, 18, -14);
  scene.add(sun2);

  const camera = new THREE.PerspectiveCamera(48, innerWidth / innerHeight, 0.1, 100);
  camera.position.set(0, 6.8, 17.4);
  camera.lookAt(0, 0.6, .35);

  const fx = new Fx(scene, ctx.renderer.preset.particles, 240);

  // Court surface
  const courtW = 14, courtL = 24;
  const court = new THREE.Mesh(
    new THREE.PlaneGeometry(courtW, courtL),
    new THREE.MeshStandardMaterial({ map: tennisCourtTexture(), roughness: 0.7 })
  );
  court.rotation.x = -Math.PI / 2;
  scene.add(court);

  const stadium = buildStadium(scene);
  let crowdExcite = 0, crowdClock = 0;
  const crowdM = new THREE.Matrix4();

  // Stadium scoreboard above the far stand
  const boardCanvas = document.createElement('canvas');
  boardCanvas.width = 768; boardCanvas.height = 256;
  const boardG = boardCanvas.getContext('2d');
  const boardTex = new THREE.CanvasTexture(boardCanvas);
  boardTex.colorSpace = THREE.SRGBColorSpace;
  const scoreScreen = new THREE.Mesh(new THREE.PlaneGeometry(6, 2), new THREE.MeshBasicMaterial({ map: boardTex, toneMapped: false }));
  scoreScreen.position.set(-12.2, 5.2, -15.8); scoreScreen.rotation.y = .62; scene.add(scoreScreen);
  const screenBack = new THREE.Mesh(new THREE.BoxGeometry(6.4, 2.4, .3), new THREE.MeshStandardMaterial({ color: 0x15181f, roughness: .6 }));
  screenBack.position.set(-12.33, 5.2, -15.98); screenBack.rotation.y = .62; scene.add(screenBack);
  let boardKey = '';

  // Bounce marks and ball trail
  const markTex = canvasTexture(64, 64, (g, w, h) => {
    const grad = g.createRadialGradient(w / 2, h / 2, 2, w / 2, h / 2, w / 2);
    grad.addColorStop(0, 'rgba(240,236,220,.8)'); grad.addColorStop(1, 'rgba(240,236,220,0)');
    g.fillStyle = grad; g.fillRect(0, 0, w, h);
  });
  const marks = Array.from({ length: 4 }, () => {
    const mark = new THREE.Mesh(new THREE.PlaneGeometry(.5, .32), new THREE.MeshBasicMaterial({ map: markTex, transparent: true, opacity: 0, depthWrite: false }));
    mark.rotation.x = -Math.PI / 2; mark.position.y = .015; scene.add(mark);
    return mark;
  });
  let nextMark = 0;
  function bounceMark(x, z) {
    const mark = marks[nextMark++ % marks.length];
    mark.position.set(x, .015, z); mark.material.opacity = .85;
  }
  const TRAIL = 14;
  const trailPos = new Float32Array(TRAIL * 3), trailCol = new Float32Array(TRAIL * 3);
  const trailGeo = new THREE.BufferGeometry();
  trailGeo.setAttribute('position', new THREE.BufferAttribute(trailPos, 3));
  trailGeo.setAttribute('color', new THREE.BufferAttribute(trailCol, 3));
  const trail = new THREE.Line(trailGeo, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: .6, blending: THREE.AdditiveBlending, depthWrite: false }));
  trail.frustumCulled = false; scene.add(trail);
  function pushTrail(p, live) {
    trailPos.copyWithin(3, 0, (TRAIL - 1) * 3);
    trailPos[0] = p.x; trailPos[1] = p.y; trailPos[2] = p.z;
    if (!live) for (let i = 1; i < TRAIL; i++) trailPos.set([p.x, p.y, p.z], i * 3);
    for (let i = 0; i < TRAIL; i++) { const f = (1 - i / TRAIL) * .8; trailCol.set([f * .85, f, f * .3], i * 3); }
    trailGeo.attributes.position.needsUpdate = true; trailGeo.attributes.color.needsUpdate = true;
  }

  // Net
  const weave = [];
  for (let i = 0; i <= 108; i++) {
    const x = i / 10 - 5.4;
    weave.push(x, .05, 0, x, .91, 0);
  }
  for (let i = 0; i < 12; i++) {
    const y = .05 + i * .075;
    weave.push(-5.4, y, 0, 5.4, y, 0);
  }
  const netGeometry = new THREE.BufferGeometry();
  netGeometry.setAttribute('position', new THREE.Float32BufferAttribute(weave, 3));
  const net = new THREE.LineSegments(netGeometry, new THREE.LineBasicMaterial({ color: 0x1a1d22, transparent: true, opacity: .85 }));
  scene.add(net);
  const netTape = new THREE.Mesh(new THREE.BoxGeometry(10.85, 0.08, 0.1), new THREE.MeshBasicMaterial({ color: 0xffffff }));
  netTape.position.set(0, 0.92, 0);
  scene.add(netTape);

  // Players
  let disposed = false;
  const playerMesh = buildTennisPlayer(Save.settings.avatar, 0x2c5fa8, () => disposed);
  const aiMesh = buildTennisPlayer({ gender: 'male', clothingColor: '#1f5a49', pantsColor: '#f1efe8', shoesColor: '#f4f4f6' }, 0xb3332e, () => disposed);
  aiMesh.rotation.y = Math.PI;
  scene.add(playerMesh);
  scene.add(aiMesh);

  // Ball & shadow
  const BALL_R = 0.11;
  const ball = new THREE.Mesh(
    new THREE.SphereGeometry(BALL_R, 12, 10),
    new THREE.MeshStandardMaterial({ color: 0xd8f030, emissive: 0x2c3a00, roughness: 0.55 })
  );
  scene.add(ball);
  const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.16, 12), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.38 }));
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.02;
  scene.add(shadow);
  // Incoming ball bounce reticle so players can read depth cleanly on phones & desktop
  const bounceReticle = new THREE.Mesh(
    new THREE.RingGeometry(0.24, 0.34, 24),
    new THREE.MeshBasicMaterial({ color: 0xd8bd72, transparent: true, opacity: 0.72, side: THREE.DoubleSide })
  );
  bounceReticle.rotation.x = -Math.PI / 2;
  bounceReticle.position.y = 0.025;
  bounceReticle.visible = false;
  scene.add(bounceReticle);

  // UI Overlay
  const ui = document.createElement('div');
  ui.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:20;font-family:system-ui,sans-serif;color:#fff';
  ui.innerHTML = `
    <div class="game-top-bar" style="position:fixed;top:56px;left:50%;transform:translateX(-50%);display:flex;gap:6px;flex-wrap:wrap;justify-content:center;max-width:calc(100vw - 24px);pointer-events:auto;background:rgba(10,18,34,.9);padding:6px 10px;border-radius:12px;border:1px solid rgba(216,189,114,.45);align-items:center;font-size:12px">
      <button data-gt="mode:match" style="background:#d8bd72;color:#0f172a;border:none;border-radius:6px;padding:6px 9px;min-height:34px;font-weight:800;cursor:pointer">FULL MATCH</button>
      <button data-gt="mode:practice" style="background:#1e293b;color:#fff;border:none;border-radius:6px;padding:6px 9px;min-height:34px;font-weight:700;cursor:pointer">PRACTICE</button>
      <span style="opacity:.4">|</span>
      <button data-gt="diff" style="background:#0f172a;color:#6fae8c;border:1px solid #6fae8c;border-radius:6px;padding:6px 9px;min-height:34px;font-weight:700;cursor:pointer">AI: EASY</button>
    </div>
    <div id="gt-callout" style="position:fixed;top:116px;left:50%;transform:translateX(-50%);max-width:calc(100vw - 24px);text-align:center;font-size:24px;font-weight:900;color:#d8bd72;text-shadow:0 2px 12px rgba(0,0,0,.9);opacity:0;transition:opacity .2s"></div>
    <div id="gt-tut" class="game-tut-bar" style="position:fixed;bottom:84px;left:50%;transform:translateX(-50%);max-width:calc(100vw - 24px);text-align:center;background:rgba(10,18,34,.9);border:1px solid #d8bd72;border-radius:10px;padding:8px 14px;font-size:13px">
      Move: <b>WASD / Arrows / Stick</b> · Serve / Swing: <b>Space / Click</b> · Lob: <b>X</b>
    </div>
    <button id="gt-lob-btn" data-gt="lob" type="button" style="display:none;position:fixed;right:18px;bottom:150px;pointer-events:auto;background:rgba(143,179,217,.9);color:#0f172a;border:2px solid #f8f5ee;border-radius:999px;padding:10px 16px;font-weight:900;font-size:12px;cursor:pointer">LOB</button>
  `;
  document.body.appendChild(ui);

  let mode = 'match', difficulty = 'easy';
  // Opponent skill per level: footspeed, reaction delay, chance to miss a hard ball, placement accuracy.
  const AI_SKILL = {
    easy:   { speed: 4.6, react: .22, miss: .075, aim: .45, pace: 11.8 },
    medium: { speed: 6.3, react: .14, miss: .08, aim: .7,  pace: 14.0 },
    hard:   { speed: 8.2, react: .08, miss: .035, aim: .9, pace: 16.4 },
  };
  let aiReact = 0, aiPlan = null;
  // Where the ball will cross the opponent's hitting line, and where it would land.
  function predictForAi() {
    const g = 11.5, dy = Math.max(0, ballPos.y - BALL_R);
    const tLand = (ballVel.y + Math.sqrt(Math.max(0, ballVel.y * ballVel.y + 2 * g * dy))) / g;
    const landX = ballPos.x + ballVel.x * tLand, landZ = ballPos.z + ballVel.z * tLand;
    const goesOut = Math.abs(landX) > 4.3 || landZ < -10.6;
    // Meet the ball after its bounce, around the baseline-to-service-line depth.
    const meetZ = clamp(landZ - 2.2, -10.8, -4.5);
    const tMeet = ballVel.z < -0.1 ? (meetZ - ballPos.z) / ballVel.z : 0;
    return { landX, landZ, goesOut, x: clamp(ballPos.x + ballVel.x * Math.max(0, tMeet), -4.8, 4.8), z: meetZ };
  }
  let score = 0, shotsFired = 0, pPts = 0, aPts = 0, pGames = 0, aGames = 0, pSets = 0, aSets = 0, rally = 0;
  const setScores = [];
  let serving = true, server = 'player', inPlay = false, bounceCount = 0, lastHitter = 'player';
  let calloutTimer = 0, pSwing = 0, aSwing = 0, netPulse = 0, tiePoints = 0, tieStartServer = 'player';
  let pSide = 1, aSide = 1, pServe = false, aServe = false;
  let serveToss = 0;
  const SERVE_TOSS_DUR = 0.38;
  let pSwingTime = 0, pSwingHit = false, pSwingLob = false;
  let matchComplete = false, matchWon = false;
  let aiServeTimer = null, lastShotType = '', pSpin = 0, ballSpinX = 0;
  let paused = false, isMoving = false;
  const pPos = new THREE.Vector3(0, 0, 9.2);
  const pVel = new THREE.Vector3();
  const aPos = new THREE.Vector3(0, 0, -9.2);
  const aVel = new THREE.Vector3();
  const ballPos = new THREE.Vector3(0, 1.2, 8.6);
  const ballVel = new THREE.Vector3();
  function clearAiServe() {
    if (aiServeTimer !== null) { clearTimeout(aiServeTimer); aiServeTimer = null; }
  }
  const lobBtn = ui.querySelector('#gt-lob-btn');
  if (lobBtn && (matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window)) {
    lobBtn.style.display = 'block';
  }

  function setCallout(text, color = '#d8bd72') {
    const el = ui.querySelector('#gt-callout');
    if (!el) return;
    el.textContent = text;
    el.style.color = color;
    el.style.opacity = '1';
    calloutTimer = 1.4;
  }

  function formatTennisScore() {
    if (mode === 'match' && pGames === 6 && aGames === 6) return `TIEBREAK ${pPts}-${aPts}`;
    if (pPts >= 3 && aPts >= 3) {
      if (pPts === aPts) return 'DEUCE';
      return pPts > aPts ? 'AD IN' : 'AD OUT';
    }
    return `${POINTS[pPts]} - ${POINTS[aPts]}`;
  }

  function resetPoint() {
    clearAiServe();
    inPlay = false;
    serving = true;
    serveToss = 0;
    pSwing = 0;
    pSwingTime = 0;
    pSwingHit = false;
    pServe = false;
    bounceCount = 0;
    rally = 0;
    ballSpinX = 0;
    pVel.set(0, 0, 0);
    aVel.set(0, 0, 0);
    pPos.set(server === 'player' ? 1.2 : 0, 0, 9.2);
    aPos.set(server === 'ai' ? -1.2 : 0, 0, -9.2);
    ballPos.set(pPos.x, 1.3, pPos.z - 0.5);
    ballVel.set(0, 0, 0);
    if (server === 'ai' && mode === 'match') {
      aiServeTimer = setTimeout(() => {
        aiServeTimer = null;
        if (!disposed && !paused && !inPlay && serving && server === 'ai') serveBall('ai');
      }, 650);
    }
  }

  function startSession() {
    score = 0; shotsFired = 0; pPts = 0; aPts = 0; pGames = 0; aGames = 0; pSets = 0; aSets = 0;
    tiePoints = 0; tieStartServer = 'player'; matchComplete = false; matchWon = false;
    setScores.length = 0;
    server = 'player';
    resetPoint();
    ui.querySelectorAll('[data-gt^="mode:"]').forEach(b => {
      const m = b.dataset.gt.split(':')[1];
      b.style.background = m === mode ? '#d8bd72' : '#1e293b';
      b.style.color = m === mode ? '#0f172a' : '#fff';
    });
    const dBtn = ui.querySelector('[data-gt="diff"]');
    if (dBtn) dBtn.textContent = `AI: ${difficulty.toUpperCase()}`;
  }

  const guardHudPointer = e => {
    if (e.target.closest('.game-top-bar, [data-gt], button')) e.stopPropagation();
  };
  ui.addEventListener('mousedown', guardHudPointer);
  ui.addEventListener('pointerdown', guardHudPointer);
  ui.addEventListener('click', e => {
    const btn = e.target.closest('[data-gt]');
    if (!btn) return;
    e.stopPropagation();
    const act = btn.dataset.gt;
    if (act.startsWith('mode:')) {
      mode = act.split(':')[1];
      startSession();
    } else if (act === 'diff') {
      difficulty = difficulty === 'easy' ? 'medium' : difficulty === 'medium' ? 'hard' : 'easy';
      startSession();
    } else if (act === 'lob') {
      Input.tap('special');
      return;
    }
    Audio.sfx('select');
  });

  function serveBall(who, powerMult = 1.0) {
    serving = false;
    serveToss = 0;
    inPlay = true;
    bounceCount = 0;
    lastHitter = who;
    const tut = ui.querySelector('#gt-tut');
    if (tut) tut.style.display = 'none';
    if (who === 'player') {
      shotsFired++;
      pSwing = 1; pSwingTime = 0; pSwingHit = true; pServe = true;
      ballPos.set(pPos.x + 0.14, 2.25, pPos.z - 0.45);
      ballVel.set(-pPos.x * 0.45 + Input.axis().x * 2.4, 3.35, -15.6 * powerMult);
      lastShotType = powerMult > 1.05 ? 'POWER SERVE' : 'SERVE';
      setCallout(powerMult > 1.05 ? 'POWER SERVE!' : 'SERVE!', '#6fae8c');
    } else {
      aSwing = 1; aServe = true;
      ballPos.set(aPos.x, 2.15, aPos.z + 0.45);
      const spd = difficulty === 'easy' ? 12.5 : difficulty === 'medium' ? 14.5 : 16.5;
      ballVel.set(-aPos.x * 0.4, 3.8, spd);
    }
    Audio.sfx('hit');
  }

  function awardPoint(winner) {
    inPlay = false;
    if (winner === 'player') {
      pPts++;
      score += 150 + rally * 25;
      Audio.sfx('cheer');
      crowdExcite = Math.min(1, .4 + rally * .1);
      setCallout('POINT PLAYER!', '#6fae8c');
      fx.burst(ballPos.clone(), 0x6fae8c, 18);
    } else {
      aPts++;
      Audio.sfx('lose');
      setCallout('POINT OPPONENT', '#c48b9f');
    }

    if (mode === 'match') {
      const tiebreak = pGames === 6 && aGames === 6;
      if (tiebreak) {
        tiePoints++;
        if (pPts >= 7 && pPts - aPts >= 2) {
          finishSet('player', true);
          return;
        }
        if (aPts >= 7 && aPts - pPts >= 2) {
          finishSet('ai', true);
          return;
        }
        const serveChanges = Math.floor((tiePoints + 1) / 2);
        server = serveChanges % 2 ? (tieStartServer === 'player' ? 'ai' : 'player') : tieStartServer;
      } else if (pPts >= 4 && pPts - aPts >= 2) {
        pGames++;
        pPts = 0; aPts = 0;
        score += 400;
        server = server === 'player' ? 'ai' : 'player';
        setCallout('GAME PLAYER!', '#d8bd72');
        if (pGames >= 6 && pGames - aGames >= 2) {
          finishSet('player');
          return;
        }
        if (pGames === 6 && aGames === 6) { tieStartServer = server; tiePoints = 0; }
      } else if (aPts >= 4 && aPts - pPts >= 2) {
        aGames++;
        pPts = 0; aPts = 0;
        server = server === 'player' ? 'ai' : 'player';
        setCallout('GAME OPPONENT', '#c48b9f');
        if (aGames >= 6 && aGames - pGames >= 2) {
          finishSet('ai');
          return;
        }
        if (pGames === 6 && aGames === 6) { tieStartServer = server; tiePoints = 0; }
      }
    }
    resetPoint();
  }

  function finishSet(winner, tiebreak = false) {
    if (tiebreak) {
      if (winner === 'player') pGames = 7;
      else aGames = 7;
      server = tieStartServer;
    }
    setScores.push([pGames, aGames]);
    if (winner === 'player') pSets++;
    else aSets++;
    setCallout(winner === 'player' ? `SET PLAYER · ${pSets}-${aSets}` : `SET OPPONENT · ${pSets}-${aSets}`, winner === 'player' ? '#6fae8c' : '#c48b9f');
    if (pSets === 2 || aSets === 2) {
      matchComplete = true;
      matchWon = pSets === 2;
      if (matchWon) {
        score += 600;
        ctx.achieve('grand-slam-tennis:win');
      }
      if (score >= 1400) ctx.achieve('grand-slam-tennis:score');
      updateHud();
      ctx.gameOver(score);
      return;
    }
    pGames = 0; aGames = 0; pPts = 0; aPts = 0; tiePoints = 0;
    // Win a set and the opponent steps up a level for the next one.
    if (winner === 'player' && difficulty !== 'hard') {
      difficulty = difficulty === 'easy' ? 'medium' : 'hard';
      setCallout(`OPPONENT RAISES THEIR GAME · ${difficulty.toUpperCase()}`, '#d8bd72');
    }
    resetPoint();
  }

  function updateHud() {
    ctx.hud({
      score,
      level: mode === 'match' ? `SETS ${pSets}-${aSets}` : 'PRACTICE',
      lives: mode === 'practice' ? `RALLY ${rally}` : `SET ${pGames}-${aGames} · ${formatTennisScore()}`,
      extra: `AI ${difficulty.toUpperCase()}`,
    });
  }

  return {
    id, scene, camera,
    start() { startSession(); updateHud(); },
    pause() { paused = true; clearAiServe(); },
    resume() { paused = false; },
    restart() { clearAiServe(); startSession(); updateHud(); },
    dispose() { disposed = true; clearAiServe(); ui.remove(); fx.dispose(); disposeTree(scene); },
    qaAwardPoint: awardPoint,
    qaAiPlan: () => aiPlan && { ...aiPlan },
    qa: () => ({ id, score, aiPos: aPos.toArray(), ball: ballPos.toArray(), ballVel: ballVel.toArray(), lastHitter, bounceCount, level: pSets + aSets + 1, pSets, aSets, pGames, aGames, setScores: setScores.map(set => [...set]), pPts, aPts, tiePoints, server, shotsFired, rally, mode, difficulty, matchComplete, matchWon, player: pPos.toArray(), isMoving, serving, inPlay, lastShotType }),
    update(dt) {
      if (paused || matchComplete) return;
      dt = Math.min(dt, 0.04);
      if (calloutTimer > 0) {
        calloutTimer -= dt;
        if (calloutTimer <= 0) {
          const el = ui.querySelector('#gt-callout');
          if (el) el.style.opacity = '0';
        }
      }
      // Strokes last about 0.38 s so the windup, contact zone, and follow-through read clearly.
      if (pSwing > 0) pSwingTime += dt;
      pSwing = Math.max(0, pSwing - dt * 2.6);
      aSwing = Math.max(0, aSwing - dt * 2.6);
      if (!pSwing) { pServe = false; pSwingHit = false; pSwingTime = 0; }
      if (!aSwing) aServe = false;
      if (netPulse > 0) { netPulse = Math.max(0, netPulse - dt * 4); net.position.z = Math.sin(netPulse * 12) * netPulse * .09; }

      // Player movement (W/Up moves forward toward the net, -Z)
      const ax = Input.axis();
      const targetVx = ax.x * 7.4;
      const targetVz = -ax.y * 6.4;
      pVel.x = THREE.MathUtils.damp(pVel.x, targetVx, 12, dt);
      pVel.z = THREE.MathUtils.damp(pVel.z, targetVz, 12, dt);
      pPos.x = clamp(pPos.x + pVel.x * dt, -5.2, 5.2);
      pPos.z = clamp(pPos.z + pVel.z * dt, 1.35, 11.2);
      isMoving = Math.hypot(pVel.x, pVel.z) > 0.25;
      if (!pSwing) pSide = ballPos.x >= pPos.x - .1 ? 1 : -1;
      if (!aSwing) aSide = ballPos.x <= aPos.x + .1 ? 1 : -1;

      // Smooth damped AI footwork computed before updateAthlete so Running animation activates accurately
      const skill = AI_SKILL[difficulty];
      const aiSpeed = skill.speed;
      // React after a short delay to each new shot, then run to the predicted meeting point;
      // between shots recover toward the centre of the baseline, shading opposite the player.
      if (inPlay && ballVel.z < 0) {
        if (!aiPlan) { aiReact += dt; if (aiReact >= skill.react) aiPlan = predictForAi(); }
      } else { aiPlan = null; aiReact = 0; }
      const recoverX = clamp(-pPos.x * .25, -1.5, 1.5);
      const aiTargetX = !inPlay ? (server === 'ai' ? -1.2 : 0) : aiPlan ? (aiPlan.goesOut ? aPos.x : aiPlan.x) : recoverX;
      const aiTargetZ = !inPlay ? -9.2 : aiPlan ? (aiPlan.goesOut ? -9.6 : aiPlan.z) : -9.0;
      const aiDesVx = clamp((aiTargetX - aPos.x) * 5.2, -aiSpeed, aiSpeed);
      const aiDesVz = clamp((aiTargetZ - aPos.z) * 3.6, -aiSpeed * 0.75, aiSpeed * 0.75);
      aVel.x = THREE.MathUtils.damp(aVel.x, aiDesVx, 10, dt);
      aVel.z = THREE.MathUtils.damp(aVel.z, aiDesVz, 10, dt);
      aPos.x = clamp(aPos.x + aVel.x * dt, -5.0, 5.0);
      aPos.z = clamp(aPos.z + aVel.z * dt, -11.2, -1.4);
      const aiMoving = Math.hypot(aVel.x, aVel.z) > 0.25;

      playerMesh.position.copy(pPos);
      aiMesh.position.copy(aPos);
      const tossProgress = (serving && server === 'player' && serveToss > 0) ? clamp(serveToss / SERVE_TOSS_DUR, 0, 1) : 0;
      updateAthlete(playerMesh, dt, isMoving, pSwing, pSide, pServe, tossProgress);
      updateAthlete(aiMesh, dt, aiMoving, aSwing, aSide, aServe, 0);

      const swingPressed = Input.pressed('fire') || Input.pointer.clicked;
      const lobPressed = Input.pressed('special') || Input.pressed('alt');
      // Groundstroke windup: start swing on press; contact happens in the 0.09s forward contact window.
      if (inPlay && (swingPressed || lobPressed) && pSwing <= 0) {
        pSwing = 1;
        pSwingTime = 0;
        pSwingHit = false;
        pSwingLob = lobPressed;
      }

      if (serving && server === 'player') {
        if (serveToss === 0) {
          ballPos.set(pPos.x - 0.14, 1.18 + Math.sin(performance.now() * 0.005) * 0.04, pPos.z - 0.42);
          if (swingPressed || lobPressed) {
            serveToss = dt;
            Audio.sfx('select', { vol: 0.2 });
          }
        } else {
          serveToss += dt;
          const u = clamp(serveToss / SERVE_TOSS_DUR, 0, 1);
          const tossY = 1.28 + Math.sin(u * Math.PI * 0.68) * 1.08;
          ballPos.set(pPos.x + 0.14 * u, tossY, pPos.z - 0.44);
          if (((swingPressed || lobPressed) && serveToss >= 0.18) || serveToss >= SERVE_TOSS_DUR) {
            const sweetServe = (swingPressed || lobPressed) && serveToss >= 0.24 && serveToss <= 0.37;
            serveBall('player', sweetServe ? 1.14 : 1.0);
          }
        }
      } else if (inPlay) {

        // Ball flight with gravity & gentle spin curve
        ballVel.y -= 11.5 * dt;
        ballVel.x += ballSpinX * dt;
        ballPos.addScaledVector(ballVel, dt);

        // Court bounce
        if (ballPos.y <= BALL_R) {
          ballPos.y = BALL_R;
          ballVel.y = Math.abs(ballVel.y) * 0.74;
          // The court takes some pace and most of the sidespin out of the ball.
          ballVel.x *= .86; ballVel.z *= .82; ballSpinX *= .4;
          bounceCount++;
          bounceMark(ballPos.x, ballPos.z);
          Audio.sfx('hit');

          const inBounds = Math.abs(ballPos.x) <= 4.3 && Math.abs(ballPos.z) <= 10.6;
          if (bounceCount === 1 && !inBounds) {
            awardPoint(lastHitter === 'player' ? 'ai' : 'player');
            return;
          }
          if (bounceCount >= 2) {
            awardPoint(ballPos.z > 0 ? 'ai' : 'player');
            return;
          }
        }

        // Net collision
        if (Math.abs(ballPos.z) < 0.18 && ballPos.y < 0.96 && Math.abs(ballPos.x) < 5.4) {
          netPulse = 1;
          ballVel.z = -ballVel.z * 0.35;
          ballVel.y *= 0.4;
          Audio.sfx('hit');
        }

        // Player racket hit: 0.09s forward swing windup / contact window with sweet-spot reward
        const playerDist = Math.hypot(ballPos.x - pPos.x, ballPos.z - pPos.z);
        if (ballVel.z > 0 && !pSwingHit && pSwing > 0 && pSwingTime >= 0.09 && pSwingTime <= 0.27 &&
            playerDist < 2.10 && ballPos.y < 2.75) {
          pSwingHit = true;
          shotsFired++;
          rally++;
          const timingErr = Math.abs(pSwingTime - 0.135);
          const isSweetSpot = timingErr <= 0.045;
          score += isSweetSpot ? 50 : 35;
          lastHitter = 'player';
          bounceCount = 0;
          const isLob = pSwingLob;
          const isVolley = pPos.z < 4.4 && ballPos.y > 0.7 && ballPos.y <= 1.65;
          const isSmash = ballPos.y > 1.65 && pPos.z < 5.6;
          const angleGain = isSweetSpot ? 5.1 : 3.9;
          const paceMult = isSweetSpot ? 1.14 : 1.0;
          const aimDir = ax.x * angleGain + (Math.random() - 0.5) * (isSweetSpot ? 0.25 : 0.45);
          pSpin = ax.x * (isSweetSpot ? 1.75 : 1.35);
          ballSpinX = pSpin * 0.45;
          lastShotType = isLob ? 'LOB' : isSmash ? 'SMASH' : isVolley ? 'VOLLEY' : (pSide > 0 ? 'FOREHAND' : 'BACKHAND');
          // Snap contact cleanly into the forward hitting zone beside the racket face
          ballPos.set(pPos.x + pSide * 0.44, clamp(ballPos.y, 0.72, 2.25), pPos.z - 0.46);
          ballVel.set(
            clamp(aimDir, -4.8, 4.8),
            isLob ? 8.3 : isSmash ? 2.1 : isVolley ? 3.8 : (isSweetSpot ? 5.05 : 5.3),
            (isLob ? -11.4 : isSmash ? -18.8 : isVolley ? -15.6 : -14.8) * paceMult
          );
          Audio.sfx('hit');
          fx.burst(ballPos.clone(), 0xd8bd72, isSweetSpot ? 14 : 10);
          if (isSmash) setCallout('SMASH!', '#d8bd72');
          else if (isLob) setCallout('LOB!', '#8fb3d9');
          else if (isVolley) setCallout('VOLLEY!', '#6fae8c');
          else if (isSweetSpot && Math.abs(ax.x) > 0.5) setCallout('CLEAN WINNER!', '#d8bd72');
        }

        // AI racket hit
        const aiReach = Math.hypot(ballPos.x - aPos.x, ballPos.z - aPos.z);
        if (ballVel.z < 0 && aiReach < 1.55 && ballPos.y > .25 && ballPos.y < 2.5 && !(aiPlan?.goesOut && bounceCount === 0)) {
          // Hard, wide balls are harder to return; the opponent sometimes frames it into the net.
          const pace = Math.hypot(ballVel.x, ballVel.z);
          const stretch = clamp(aiReach / 1.55, 0, 1);
          const missChance = Math.min(.24, skill.miss * (1 + stretch * .8 + Math.max(0, pace - 16) * .08));
          aSwing = 1;
          lastHitter = 'ai';
          bounceCount = 0;
          aiPlan = null; aiReact = 0;
          if (Math.random() < missChance) {
            ballVel.set((Math.random() - .5) * 2, 1.2, 6.5);
            setCallout('MISHIT', '#8fb3d9');
          } else {
            // Aim away from the player; better opponents find the lines and vary the depth.
            const away = pPos.x > 0 ? -1 : 1;
            const targetX = clamp(away * (1.4 + skill.aim * 2.2) + (Math.random() - .5) * (1 - skill.aim) * 5, -3.9, 3.9);
            const deep = Math.random() < .35 + skill.aim * .4;
            const targetZ = deep ? 8.4 + Math.random() * 1.6 : 5.2 + Math.random() * 1.6;
            const lob = pPos.z < 4 && Math.random() < .3 * skill.aim;
            const vz = lob ? skill.pace * .7 : skill.pace * (deep ? 1 : .86);
            const tFlight = (targetZ - ballPos.z) / vz;
            const vy = lob ? 8.2 : clamp((0.5 * 11.5 * tFlight * tFlight - ballPos.y + BALL_R) / tFlight, 3.2, 6.2);
            ballVel.set(clamp((targetX - ballPos.x) / tFlight, -5, 5), vy, vz);
          }
          Audio.sfx('hit');
        }

        // Out of arena reset
        if (Math.abs(ballPos.z) > 13.5 || Math.abs(ballPos.x) > 8.0) {
          awardPoint(lastHitter === 'player' ? 'ai' : 'player');
          return;
        }
      }

      ball.position.copy(ballPos);
      shadow.position.set(ballPos.x, 0.02, ballPos.z);
      if (inPlay && ballVel.z > 0 && ballPos.z < 10.5 && bounceCount === 0) {
        // Solve y(t) = ballPos.y + ballVel.y*t - 0.5*11.5*t^2 = BALL_R
        const g = 11.5, dy = Math.max(0, ballPos.y - BALL_R);
        const disc = Math.max(0, ballVel.y * ballVel.y + 2 * g * dy);
        const tHit = (ballVel.y + Math.sqrt(disc)) / g;
        const bx = ballPos.x + ballVel.x * tHit;
        const bz = ballPos.z + ballVel.z * tHit;
        bounceReticle.visible = bz > 0 && bz < 12.2 && Math.abs(bx) < 6.4;
        bounceReticle.position.set(bx, 0.025, bz);
        bounceReticle.scale.setScalar(clamp(0.75 + tHit * 0.45, 0.75, 1.55));
      } else {
        bounceReticle.visible = false;
      }
      pushTrail(ballPos, inPlay);
      for (const mark of marks) mark.material.opacity = Math.max(0, mark.material.opacity - dt * .45);
      crowdExcite = Math.max(0, crowdExcite - dt * .5);
      crowdClock += dt;
      if (crowdClock > 1 / 20) {
        crowdClock = 0;
        const now = performance.now() / 1000;
        stadium.crowdBase.forEach((base, i) => {
          const hop = Math.max(0, Math.sin(now * (4 + i % 3) + i * 1.7)) * (.02 + crowdExcite * .25);
          stadium.crowdBody.setMatrixAt(i, crowdM.makeTranslation(base.x, base.y + hop, base.z));
          stadium.crowdHead.setMatrixAt(i, crowdM.makeTranslation(base.x, base.y + .45 + hop, base.z));
        });
        stadium.crowdBody.instanceMatrix.needsUpdate = true;
        stadium.crowdHead.instanceMatrix.needsUpdate = true;
      }
      const key = `${pSets}${aSets}|${pGames}${aGames}|${formatTennisScore()}|${server}`;
      if (key !== boardKey) {
        boardKey = key;
        boardG.fillStyle = '#081020'; boardG.fillRect(0, 0, 768, 256);
        boardG.strokeStyle = '#c9a95c'; boardG.lineWidth = 6; boardG.strokeRect(6, 6, 756, 244);
        boardG.font = '600 30px system-ui, sans-serif'; boardG.fillStyle = '#9fb3d6'; boardG.textAlign = 'center';
        boardG.fillText('SETS', 420, 52); boardG.fillText('GAMES', 540, 52); boardG.fillText('POINTS', 670, 52);
        boardG.textAlign = 'left'; boardG.font = '600 38px system-ui, sans-serif'; boardG.fillStyle = '#f2f0ea';
        boardG.fillText('YOU', 40, 120); boardG.fillText(`AI · ${difficulty.toUpperCase()}`, 40, 205);
        boardG.fillStyle = '#d8f030';
        boardG.beginPath(); boardG.arc(24, server === 'player' ? 108 : 193, 8, 0, Math.PI * 2); boardG.fill();
        boardG.textAlign = 'center'; boardG.font = 'bold 56px ui-monospace, monospace'; boardG.fillStyle = '#ffffff';
        boardG.fillText(String(pSets), 420, 124); boardG.fillText(String(aSets), 420, 209);
        boardG.fillText(String(pGames), 540, 124); boardG.fillText(String(aGames), 540, 209);
        const pts = formatTennisScore();
        const [pp, ap] = pts.includes(' - ') ? pts.split(' - ') : [pts, ''];
        boardG.fillStyle = '#ffd36a'; boardG.font = `bold ${pts.includes(' - ') ? 56 : 34}px ui-monospace, monospace`;
        boardG.fillText(pp, 670, 124); if (ap) boardG.fillText(ap, 670, 209);
        boardTex.needsUpdate = true;
      }
      camera.position.lerp(new THREE.Vector3(pPos.x * .38, 6.8, 17.4), clamp(dt * 4, 0, 1));
      camera.lookAt(pPos.x * .22, .6, .35);
      fx.update(dt);
      updateHud();
    },
  };
}

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { Input } from '../core/input.js';
import { Audio } from '../core/audio.js';
import { Save } from '../core/save.js';
import { Fx } from '../core/fx.js';
import { pbr, canvasTexture, disposeTree } from '../core/assets.js';
import { createEquipmentAvatar, poseAvatarArm, avatarBone, EQUIPMENT_GRIPS } from '../lobby/avatar.js';

const clamp = THREE.MathUtils.clamp;
const TW = 4.6, TD = 8.4, R = 0.155, PR = 0.34;
const POCKETS = [
  [-TW / 2 + .17, -TD / 2 + .17], [TW / 2 - .17, -TD / 2 + .17],
  [-TW / 2 + .11, 0], [TW / 2 - .11, 0],
  [-TW / 2 + .17, TD / 2 - .17], [TW / 2 - .17, TD / 2 - .17],
];

const BALL_HEX = [
  '#f8f8f8', // 0 cue
  '#f5c724', '#2463eb', '#e03131', '#7c3aed', '#f97316', '#16a34a', '#881337', // 1-7 solids
  '#141418', // 8
  '#f5c724', '#2463eb', '#e03131', '#7c3aed', '#f97316', '#16a34a', '#881337', // 9-15 stripes
];

const CUE_STICKS = [
  { id: 'classic', name: 'Classic Maple', color: 0xd8a868, tip: 0x8fb3d9, butt: 0x2b1810, cost: 0 },
  { id: 'neon-cyan', name: 'Harbour Blue', color: 0x16384d, tip: 0x8fb3d9, butt: 0x8fb3d9, cost: 15 },
  { id: 'carbon-pro', name: 'Carbon Pro', color: 0x1e222d, tip: 0xc48b9f, butt: 0xe2e8f0, cost: 25 },
  { id: 'gold-dragon', name: 'Gold Dragon', color: 0xd4a024, tip: 0xd8bd72, butt: 0x6b1426, cost: 40 },
];

const TABLE_DESIGNS = [
  { id: 'emerald', name: 'Emerald Classic', felt: 0x205b45, rail: 0x221b1f, rim: 0x141117, cost: 0 },
  { id: 'cyber-neon', name: 'Midnight Blue', felt: 0x354c6e, rail: 0x1c2230, rim: 0x12151d, cost: 15 },
  { id: 'royal-blue', name: 'Tournament Blue', felt: 0x326f99, rail: 0x262a35, rim: 0x14161d, cost: 25 },
  { id: 'crimson-velvet', name: 'Crimson Velvet', felt: 0x743443, rail: 0x2a161b, rim: 0x150d10, cost: 40 },
];

const BOT_PROFILES = {
  easy: { label: 'Easy', jitter: 0.16, powerJitter: 0.18, think: 1.0, smartPlace: false },
  medium: { label: 'Medium', jitter: 0.075, powerJitter: 0.10, think: 0.85, smartPlace: false },
  hard: { label: 'Hard', jitter: 0.028, powerJitter: 0.05, think: 0.7, smartPlace: true },
  expert: { label: 'Expert', jitter: 0.006, powerJitter: 0.02, think: 0.55, smartPlace: true },
};

function makeFeltTexture() {
  return canvasTexture(256, 256, (g, w, h) => {
    g.fillStyle = '#e6eee9';
    g.fillRect(0, 0, w, h);
    // Fine smooth billiard baize micro-nap
    for (let y = 0; y < h; y += 2) {
      for (let x = 0; x < w; x += 2) {
        const n = ((Math.sin(x * 12.9898 + y * 78.233) * 43758.5453) % 1 + 1) % 1;
        const v = 224 + Math.floor((n - 0.5) * 14);
        g.fillStyle = `rgb(${v},${v + 3},${v + 1})`;
        g.fillRect(x, y, 2, 2);
      }
    }
  }, 6);
}

function makeBallTexture(num) {
  return canvasTexture(256, 128, (g, w, h) => {
    const col = BALL_HEX[num] || '#fff';
    if (num === 0) {
      g.fillStyle = '#f8fafc'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#e11d48';
      g.beginPath(); g.arc(w * 0.25, h * 0.5, 5, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.arc(w * 0.75, h * 0.5, 5, 0, Math.PI * 2); g.fill();
      return;
    }
    if (num >= 9) {
      g.fillStyle = '#f8fafc'; g.fillRect(0, 0, w, h);
      g.fillStyle = col; g.fillRect(0, h * 0.20, w, h * 0.60);
    } else {
      g.fillStyle = col; g.fillRect(0, 0, w, h);
    }
    for (const cx of [w * 0.25, w * 0.75]) {
      g.fillStyle = '#111827';
      g.beginPath(); g.arc(cx, h * 0.5, 26, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#f8fafc';
      g.beginPath(); g.arc(cx, h * 0.5, 24, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#111827';
      g.font = 'bold 28px sans-serif';
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(String(num), cx, h * 0.52);
    }
  });
}

export function createNeonPool(ctx) {
  const id = 'neon-pool';
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#1c2639');
  scene.fog = new THREE.Fog('#1c2639', 32, 64);
  scene.add(new THREE.HemisphereLight(0xecf4ff, 0x426151, 2.45));
  const key = new THREE.DirectionalLight(0xffe5b9, 2.4);
  key.position.set(3, 11, 5);
  scene.add(key);

  const camera = new THREE.PerspectiveCamera(45, innerWidth / innerHeight, .1, 70);
  const camTargetPos = new THREE.Vector3(5.25, 9.75, 9.8);
  const camTargetLook = new THREE.Vector3(0, -.3, .55);
  const placementRay = new THREE.Raycaster();
  const placementNdc = new THREE.Vector2();
  const placementPoint = new THREE.Vector3();
  const feltPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -R);
  camera.position.copy(camTargetPos);
  camera.lookAt(camTargetLook);

  // Billiards Room Environment
  const roomFloor = new THREE.Mesh(
    new THREE.PlaneGeometry(34, 34),
    pbr('wood', { color: 0x3c4458, repeat: 6, roughness: .5 })
  );
  roomFloor.rotation.x = -Math.PI / 2; roomFloor.position.y = -1.35; scene.add(roomFloor);

  const wallMat = pbr('plaster', { color: 0x486376, repeat: 2, roughness: 0.83 });
  const wainscotMat = pbr('brushed', { color: 0x263b41, repeat: 2, roughness: .48, metal: true });
  for (const [wx, wz, ww, wd, ry] of [
    [0, -10.5, 24, .3, 0], [-11, 0, .3, 22, 0], [11, 0, .3, 22, 0],
  ]) {
    const w = new THREE.Mesh(new THREE.BoxGeometry(ww, 7.5, wd), wallMat);
    w.position.set(wx, 2.4, wz); scene.add(w);
    const wain = new THREE.Mesh(new THREE.BoxGeometry(ww + .04, 1.5, wd + .04), wainscotMat);
    wain.position.set(wx, -.6, wz); scene.add(wain);
  }
  // Overhead 3-shade billiards pendant light rig (high enough not to block 3/4 camera)
  const lightBar = new THREE.Mesh(new THREE.BoxGeometry(2.8, .08, .12), new THREE.MeshStandardMaterial({ color: 0xb08a53, metalness: 0.8, roughness: 0.3 }));
  lightBar.position.set(0, 6.6, -2.5); scene.add(lightBar);
  for (const lz of [-4.2, -2.5, -.8]) {
    const shade = new THREE.Mesh(new THREE.ConeGeometry(.48, .36, 16, 1, true), new THREE.MeshStandardMaterial({ color: 0xb08a53, metalness: 0.8, roughness: 0.25, side: THREE.DoubleSide }));
    shade.position.set(0, 6.35, lz); scene.add(shade);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(.11, 10, 8), new THREE.MeshBasicMaterial({ color: 0xfff3c4, toneMapped: false }));
    bulb.position.set(0, 6.26, lz); scene.add(bulb);
  }
  // Wall cue rack and restrained engraved room sign.
  const signBack = new THREE.Mesh(new THREE.BoxGeometry(3.8, .85, .12), wainscotMat);
  signBack.position.set(0, 2.8, -10.25); scene.add(signBack);
  const signRim = new THREE.Mesh(new THREE.BoxGeometry(3.9, .95, .08), new THREE.MeshStandardMaterial({ color: 0xb08a53, metalness: 0.7, roughness: 0.35 }));
  signRim.position.set(0, 2.8, -10.3); scene.add(signRim);
  for (let i = 0; i < 4; i++) {
    const spare = new THREE.Mesh(new THREE.CylinderGeometry(.02, .04, 2.6, 8), pbr('wood', { color: 0xc89050 }));
    spare.position.set(-5.8 + i * .35, .6, -10.18); scene.add(spare);
  }
  const clubRug = new THREE.Mesh(new THREE.PlaneGeometry(7.68, 11.24),
    pbr('carpet', { color: 0x454e6b, repeat: 2, roughness: .89 }));
  clubRug.rotation.x = -Math.PI / 2;
  clubRug.position.y = -1.343;
  scene.add(clubRug);
  const leather = new THREE.MeshStandardMaterial({ color: '#2d455e', roughness: .77 });
  const metalTrim = new THREE.MeshStandardMaterial({ color: '#809bb3', roughness: .32, metalness: .75 });
  const signFace = canvasTexture(640, 146, (g, w, h) => {
    g.fillStyle = '#172638'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#829eb7'; g.lineWidth = 3; g.strokeRect(7, 7, w - 14, h - 14);
    g.font = '600 54px Georgia'; g.textBaseline = 'middle'; g.textAlign = 'center';
    g.fillStyle = '#e4e9ec'; g.fillText('Grand Billiards', w / 2, h / 2);
  });
  const inscription = new THREE.Mesh(new THREE.PlaneGeometry(3.61, .78), new THREE.MeshBasicMaterial({ map: signFace }));
  inscription.position.set(0, 2.8, -10.172);
  scene.add(inscription);
  for (const side of [-1, 1]) {
    const seat = new THREE.Mesh(new RoundedBoxGeometry(3.18, .34, 1.13, 3, .15), leather);
    seat.position.set(side * 6.97, -.39, -9.44);
    const back = new THREE.Mesh(new RoundedBoxGeometry(3.18, .71, .27, 3, .13), leather);
    back.position.set(side * 6.97, .019, -9.94);
    const base = new THREE.Mesh(new THREE.BoxGeometry(3, .62, .92), wainscotMat);
    base.position.set(side * 6.97, -.95, -9.44);
    const tread = new THREE.Mesh(new THREE.BoxGeometry(3.15, .055, 1.13), metalTrim);
    tread.position.set(side * 6.97, -.60, -9.44);
    scene.add(seat, back, base, tread);
  }

  // Table cabinet apron & sculpted legs
  const apron = new THREE.Mesh(new THREE.BoxGeometry(TW + .68, .55, TD + .68), pbr('wood', { color: 0x1d181d, roughness: 0.42 }));
  apron.position.y = -.42; scene.add(apron);
  const legMat = pbr('wood', { color: 0x17131a, roughness: 0.45 });
  for (const [lx, lz] of [[-TW / 2 - .05, -TD / 2 - .05], [TW / 2 + .05, -TD / 2 - .05], [-TW / 2 - .05, TD / 2 + .05], [TW / 2 + .05, TD / 2 + .05]]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(.22, .16, .95, 12), legMat);
    leg.position.set(lx, -.92, lz); scene.add(leg);
  }

  // Realistic woven billiard felt
  const feltTex = makeFeltTexture();
  const feltMat = new THREE.MeshStandardMaterial({ map: feltTex, color: 0x205b45, roughness: .94, metalness: 0.0 });
  const felt = new THREE.Mesh(new THREE.BoxGeometry(TW, .2, TD), feltMat);
  felt.position.y = -.1; scene.add(felt);

  // Headstring line & foot spot
  const headLine = new THREE.Mesh(new THREE.PlaneGeometry(TW - .1, .018), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .32 }));
  headLine.rotation.x = -Math.PI / 2; headLine.position.set(0, .003, 2.1); scene.add(headLine);
  const footSpot = new THREE.Mesh(new THREE.CircleGeometry(.04, 12), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .45 }));
  footSpot.rotation.x = -Math.PI / 2; footSpot.position.set(0, .003, -1.8); scene.add(footSpot);

  const railMat = pbr('wood', { color: 0x221b1f });
  const rails = [];
  for (const [x, z, w, d] of [[0, -TD / 2 - .22, TW + .88, .44], [0, TD / 2 + .22, TW + .88, .44], [-TW / 2 - .22, 0, .44, TD], [TW / 2 + .22, 0, .44, TD]]) {
    const r = new THREE.Mesh(new THREE.BoxGeometry(w, .38, d), railMat);
    r.position.set(x, .08, z); scene.add(r); rails.push(r);
  }
  // Diamond rail sights
  const sightMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, metalness: 0.4, roughness: 0.25 });
  for (const sx of [-TW / 2 - .22, TW / 2 + .22]) {
    for (const sz of [-2.8, -1.4, 1.4, 2.8]) {
      const s = new THREE.Mesh(new THREE.OctahedronGeometry(.04, 0), sightMat);
      s.scale.set(1, 0.3, 1); s.position.set(sx, .28, sz); scene.add(s);
    }
  }

  // Recessed pockets with deep wells and leather collars
  const pocketRims = [];
  for (const [px, pz] of POCKETS) {
    const well = new THREE.Mesh(new THREE.CylinderGeometry(PR * 0.96, PR * 0.78, .32, 20), new THREE.MeshBasicMaterial({ color: 0x020205 }));
    well.position.set(px, -.14, pz); scene.add(well);
    const collar = new THREE.Mesh(new THREE.TorusGeometry(PR * 1.02, .048, 8, 22, Math.PI * 1.35), new THREE.MeshStandardMaterial({ color: 0x1a1210, roughness: 0.7 }));
    collar.rotation.x = Math.PI / 2;
    collar.rotation.z = Math.atan2(pz, px) - Math.PI * 0.67;
    collar.position.set(px, .05, pz); scene.add(collar);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(PR, .028, 6, 20), new THREE.MeshStandardMaterial({ color: 0x392b22, roughness: 0.68 }));
    rim.rotation.x = Math.PI / 2; rim.position.set(px, .02, pz); scene.add(rim);
    pocketRims.push(rim);
  }
  // Brushed trim around the cabinet apron.
  const turnRimMat = new THREE.MeshStandardMaterial({ color: 0x9ea4a7, metalness: 0.68, roughness: 0.35 });
  const turnStrip = new THREE.Mesh(new THREE.BoxGeometry(TW + .96, .04, TD + .96), turnRimMat);
  turnStrip.position.y = -.09; scene.add(turnStrip);

  // Cue stick (tip, ferrule, maple shaft, wrap, butt, bumper) + ghost ball + aim line
  const cueGroup = new THREE.Group();
  cueGroup.name = 'Pool cue';
  const cueStick = new THREE.Group();
  cueStick.name = 'Cue stick';
  cueGroup.add(cueStick);
  const cueShaftMat = pbr('wood', { color: 0xd8a868 });
  const cueButtMat = new THREE.MeshStandardMaterial({ color: 0x2b1810, roughness: .4 });
  const cueTipMat = new THREE.MeshBasicMaterial({ color: 0x8fb3d9, toneMapped: false });
  const cueShaft = new THREE.Mesh(new THREE.CylinderGeometry(.020, .038, 2.1, 12), cueShaftMat);
  cueShaft.rotation.x = Math.PI / 2; cueShaft.position.z = 1.45; cueStick.add(cueShaft);
  const cueFerrule = new THREE.Mesh(new THREE.CylinderGeometry(.021, .021, .07, 10), new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: .25 }));
  cueFerrule.rotation.x = Math.PI / 2; cueFerrule.position.z = .36; cueStick.add(cueFerrule);
  const cueJoint = new THREE.Mesh(new THREE.CylinderGeometry(.040, .040, .06, 12), new THREE.MeshStandardMaterial({ color: 0xd4a024, metalness: 0.85, roughness: 0.2 }));
  cueJoint.rotation.x = Math.PI / 2; cueJoint.position.z = 2.52; cueStick.add(cueJoint);
  const cueButt = new THREE.Mesh(new THREE.CylinderGeometry(.040, .052, 1.0, 12), cueButtMat);
  cueButt.rotation.x = Math.PI / 2; cueButt.position.z = 3.05; cueStick.add(cueButt);
  const cueTip = new THREE.Mesh(new THREE.CylinderGeometry(.020, .020, .04, 10), cueTipMat);
  cueTip.rotation.x = Math.PI / 2; cueTip.position.z = .31; cueStick.add(cueTip);
  scene.add(cueGroup);

  const aimLineGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, -2.5)]);
  const aimLine = new THREE.Line(aimLineGeo, new THREE.LineBasicMaterial({ color: 0xd8bd72, transparent: true, opacity: .85 }));
  aimLine.position.y = R * .6; scene.add(aimLine);

  const ghostBall = new THREE.Mesh(new THREE.SphereGeometry(R, 14, 10), new THREE.MeshBasicMaterial({ color: 0x8fb3d9, wireframe: true, transparent: true, opacity: .55 }));
  ghostBall.visible = false; scene.add(ghostBall);

  const objLineGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, -1.2)]);
  const objLine = new THREE.Line(objLineGeo, new THREE.LineBasicMaterial({ color: 0x8fb3d9, transparent: true, opacity: .75 }));
  objLine.visible = false; scene.add(objLine);
  // Cue-ball path after contact: the tangent line (90 degrees from the object ball's path for a stun shot).
  const tanLineGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, -1)]);
  const tanLine = new THREE.Line(tanLineGeo, new THREE.LineDashedMaterial({ color: 0xe4e9ec, transparent: true, opacity: .55, dashSize: .05, gapSize: .035 }));
  tanLine.visible = false; scene.add(tanLine);

  const placeRing = new THREE.Mesh(new THREE.RingGeometry(R * 1.15, R * 1.5, 24), new THREE.MeshBasicMaterial({ color: 0x22c55e, side: THREE.DoubleSide, toneMapped: false }));
  placeRing.rotation.x = -Math.PI / 2; placeRing.position.y = .02; placeRing.visible = false; scene.add(placeRing);

  const fx = new Fx(scene, ctx.renderer.preset.particles, 450);
  const ballGeo = new THREE.SphereGeometry(R, 20, 14);
  const ballTextures = Array.from({ length: 16 }, (_, i) => makeBallTexture(i));

  // UI Container
  const ui = document.createElement('div');
  ui.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:26;font-family:system-ui,sans-serif;color:#fff';
  document.body.appendChild(ui);

  // State
  let balls = [], mode = 'bot', ruleset = '8ball', difficulty = 'medium', camMode = 'table', assist = true;
  let turn = 1, state = 'menu', aimAngle = 0, power = 0.65, aimLocked = false;
  let spinX = 0, spinY = 0; // -1..1 side english, -1..1 back/top spin
  let p1Group = null, p2Group = null; // null = open, 'solids', 'stripes'
  let ballInHand = false, isBreak = true, firstHitId = null, sunkThisTurn = [], validIdsAtShotStart = [];
  let foulReason = '', statusMsg = '', winner = 0, matchScore = 0;
  const STRIKE_DUR = 0.28;
  let botTimer = 0, shotsFired = 0, foulsCount = 0, elapsed = 0;
  let strikeAnim = 0, strikeVel = 0, strikeAngle = 0;
  const strikeOrigin = new THREE.Vector3();
  const participant = createEquipmentAvatar(scene, Save.settings.avatar, 'Billiards participant', 1.65);
  const poolRigCache = new WeakMap();
  function getPoolLegRig(root) {
    if (poolRigCache.has(root)) return poolRigCache.get(root);
    const bone = (...n) => { const b = avatarBone(root, ...n); return b && { b, rest: b.quaternion.clone() }; };
    const legRig = {
      leftThigh: bone('LeftUpLeg', 'UpperLeg.L'),
      rightThigh: bone('RightUpLeg', 'UpperLeg.R'),
      leftShin: bone('LeftLeg', 'LowerLeg.L'),
      rightShin: bone('RightLeg', 'LowerLeg.R'),
    };
    poolRigCache.set(root, legRig);
    return legRig;
  }
  let touchAimId = null, lastTouchX = 0, lastMouseX = null;
  const dragShot = {
    active: false, downX: 0, downY: 0, downTime: 0,
    startWorld: new THREE.Vector3(), pulling: false, cancelled: false,
    holding: false, holdPowerDir: 1, movedAim: false,
  };
  const canvas = document.getElementById('gl');
  let selectedCue = Save.settings.poolCue || 'classic';
  let selectedTable = Save.settings.poolTable || 'emerald';
  let winsCount = Save.data.plays[id + '_wins'] || 0;

  function applyCosmetics() {
    const cue = CUE_STICKS.find(c => c.id === selectedCue) || CUE_STICKS[0];
    cueShaftMat.color.setHex(cue.color);
    cueButtMat.color.setHex(cue.butt);
    cueTipMat.color.setHex(cue.tip);
    const tbl = TABLE_DESIGNS.find(t => t.id === selectedTable) || TABLE_DESIGNS[0];
    feltMat.color.setHex(tbl.felt);
    railMat.color.setHex(tbl.rail);
    pocketRims.forEach(r => r.material.color.setHex(tbl.rim));
  }
  applyCosmetics();

  function isUnlocked(item) {
    return item.cost === 0 || Save.hasUnlock('pool:' + item.id);
  }

  function unlockCosmetic(item) {
    if (isUnlocked(item)) return true;
    if (Save.spendTickets(item.cost)) {
      Save.unlockItem('pool:' + item.id);
      Audio.sfx('power');
      return true;
    }
    Audio.sfx('denied');
    statusMsg = `Need ${item.cost} tickets to unlock ${item.name}!`;
    return false;
  }

  function groupOf(ballId) {
    if (ballId >= 1 && ballId <= 7) return 'solids';
    if (ballId >= 9 && ballId <= 15) return 'stripes';
    if (ballId === 8) return 'eight';
    return 'cue';
  }

  function remainingInGroup(grp) {
    if (!grp) return 7;
    return balls.filter(b => b.active && groupOf(b.id) === grp).length;
  }

  function currentPlayerGroup() {
    return turn === 1 ? p1Group : p2Group;
  }

  function lowestBallId() {
    const rem = balls.filter(b => b.active && b.id > 0).map(b => b.id);
    return rem.length ? Math.min(...rem) : 9;
  }

  function validTargetIds() {
    if (ruleset === '9ball') {
      const low = lowestBallId();
      return low ? [low] : [];
    }
    const grp = currentPlayerGroup();
    if (!grp) return balls.filter(b => b.active && b.id !== 0 && b.id !== 8).map(b => b.id);
    const rem = remainingInGroup(grp);
    if (rem === 0) return [8];
    return balls.filter(b => b.active && groupOf(b.id) === grp).map(b => b.id);
  }

  function validCuePlacement(x, z) {
    const cx = clamp(x, -TW / 2 + R + .04, TW / 2 - R - .04);
    const cz = clamp(z, -TD / 2 + R + .04, TD / 2 - R - .04);
    for (const b of balls) {
      if (b.id === 0 || !b.active) continue;
      if (Math.hypot(b.mesh.position.x - cx, b.mesh.position.z - cz) < R * 2.1) return null;
    }
    return { x: cx, z: cz };
  }

  function placeCueSafe(px = 0, pz = 2.1) {
    const cue = balls[0];
    if (!cue) return;
    let p = validCuePlacement(px, pz);
    if (!p) {
      for (let r = 0.2; r < 3; r += 0.2) {
        for (let a = 0; a < Math.PI * 2; a += Math.PI / 6) {
          p = validCuePlacement(px + Math.cos(a) * r, pz + Math.sin(a) * r);
          if (p) break;
        }
        if (p) break;
      }
    }
    p = p || { x: 0, z: 2.1 };
    cue.active = true; cue.mesh.visible = true;
    cue.mesh.position.set(p.x, R, p.z);
    cue.vx = cue.vz = 0;
  }

  function resetRack() {
    strikeAnim = 0;
    for (const b of balls) scene.remove(b.mesh);
    balls = [];
    const cueMesh = new THREE.Mesh(ballGeo, new THREE.MeshPhysicalMaterial({ map: ballTextures[0], roughness: .14, clearcoat: 1 }));
    cueMesh.position.set(0, R, 2.1); scene.add(cueMesh);
    balls.push({ id: 0, mesh: cueMesh, vx: 0, vz: 0, active: true });

    if (ruleset === '9ball') {
      // Standard 9-ball diamond rack: 1 at apex, 9 in center
      const diamond = [
        [0, 0, 1],
        [-0.5, 1, 2], [0.5, 1, 3],
        [-1, 2, 4], [0, 2, 9], [1, 2, 5],
        [-0.5, 3, 6], [0.5, 3, 7],
        [0, 4, 8],
      ];
      for (const [col, row, num] of diamond) {
        const bx = col * (R * 2.08);
        const bz = -1.55 - row * (R * 1.82);
        const m = new THREE.Mesh(ballGeo, new THREE.MeshPhysicalMaterial({ map: ballTextures[num], roughness: .16, clearcoat: 1 }));
        m.position.set(bx, R, bz); scene.add(m);
        balls.push({ id: num, mesh: m, vx: 0, vz: 0, active: true });
      }
    } else {
      // Standard 8-ball rack order: 8 in center (index 4), solids & stripes on back corners
      const order = [1, 9, 2, 10, 8, 3, 11, 4, 12, 5, 13, 6, 14, 7, 15];
      let idx = 0;
      for (let row = 0; row < 5; row++) {
        for (let col = 0; col <= row; col++) {
          const num = order[idx++];
          const bx = (col - row * .5) * (R * 2.08);
          const bz = -1.65 - row * (R * 1.82);
          const m = new THREE.Mesh(ballGeo, new THREE.MeshPhysicalMaterial({ map: ballTextures[num], roughness: .16, clearcoat: 1 }));
          m.position.set(bx, R, bz); scene.add(m);
          balls.push({ id: num, mesh: m, vx: 0, vz: 0, active: true });
        }
      }
    }
    turn = 1; p1Group = null; p2Group = null;
    ballInHand = false; isBreak = true; firstHitId = null; sunkThisTurn = []; validIdsAtShotStart = [];
    foulReason = ''; statusMsg = 'Break shot! Aim and press SPACE or SHOOT.';
    winner = 0; matchScore = 0; aimAngle = 0; power = 0.72; aimLocked = false; spinX = 0; spinY = 0;
    shotsFired = 0; foulsCount = 0;
    turnRimMat.color.setHex(0x9ea4a7);
    hud();
  }

  function moving() {
    return balls.some(b => b.active && (Math.abs(b.vx) > .035 || Math.abs(b.vz) > .035));
  }

  function renderUI() {
    const p1Lbl = p1Group ? p1Group.toUpperCase() : 'OPEN';
    const p2Lbl = p2Group ? p2Group.toUpperCase() : 'OPEN';
    const oppName = mode === 'bot' ? `BOT (${BOT_PROFILES[difficulty].label.toUpperCase()})` : 'P2';
    const camLbl = camMode === 'overhead' ? 'OVERHEAD' : camMode === 'cinematic' ? 'CINEMATIC' : '3/4 TABLE';

    if (state === 'menu') {
      const cueBtns = CUE_STICKS.map(c => {
        const unl = isUnlocked(c);
        const sel = selectedCue === c.id;
        return `<button data-cue="${c.id}" style="padding:5px 8px;border-radius:6px;border:1px solid ${sel ? '#8fb3d9' : '#334155'};background:${sel ? '#0e3a4a' : '#111827'};color:#fff;cursor:pointer;font-size:11px">${c.name}${unl ? (sel ? ' ✓' : '') : ` (🎟${c.cost})`}</button>`;
      }).join('');
      const tblBtns = TABLE_DESIGNS.map(t => {
        const unl = isUnlocked(t);
        const sel = selectedTable === t.id;
        return `<button data-tbl="${t.id}" style="padding:5px 8px;border-radius:6px;border:1px solid ${sel ? '#d8bd72' : '#334155'};background:${sel ? '#3b2e0a' : '#111827'};color:#fff;cursor:pointer;font-size:11px">${t.name}${unl ? (sel ? ' ✓' : '') : ` (🎟${t.cost})`}</button>`;
      }).join('');

      ui.innerHTML = `<div style="position:fixed;inset:0;display:flex;align-items:center;justify-content:center;padding:12px;background:rgba(5,8,18,.78);pointer-events:auto">
        <div style="max-width:560px;width:100%;max-height:90dvh;overflow-y:auto;-webkit-overflow-scrolling:touch;touch-action:pan-y;background:rgba(12,18,34,.96);border:2px solid #8fb3d9;border-radius:16px;padding:18px 20px;box-shadow:0 0 32px rgba(143,179,217,.25)">
          <div style="font-size:20px;font-weight:bold;color:#8fb3d9;margin-bottom:4px">EXECUTIVE BILLIARDS · ${ruleset === '9ball' ? 'OFFICIAL 9-BALL' : 'OFFICIAL 8-BALL'}</div>
          <div style="font-size:11px;color:#94a3b8;margin-bottom:12px">${ruleset === '9ball' ? 'Lowest Ball First · Sink the 9-Ball to Win' : 'Solids &amp; Stripes · Fouls &amp; Ball-in-Hand'} · English Spin · Tickets: ${Save.data.tickets}</div>
          <div style="margin-bottom:10px;font-size:12px">Game Rules:
            ${[['8ball', '8-BALL'], ['9ball', '9-BALL']].map(([r, lbl]) => `<button data-rule="${r}" style="margin-left:4px;padding:4px 10px;border-radius:6px;border:1px solid ${ruleset === r ? '#8fb3d9' : '#334155'};background:${ruleset === r ? '#8fb3d9' : '#1e293b'};color:${ruleset === r ? '#051018' : '#cbd5e1'};font-weight:bold;cursor:pointer">${lbl}</button>`).join('')}
          </div>
          <div style="margin-bottom:10px;font-size:12px">Bot Difficulty:
            ${['easy', 'medium', 'hard', 'expert'].map(d => `<button data-diff="${d}" style="margin-left:4px;padding:4px 9px;border-radius:6px;border:1px solid ${difficulty === d ? '#d8bd72' : '#334155'};background:${difficulty === d ? '#d8bd72' : '#1e293b'};color:${difficulty === d ? '#111' : '#cbd5e1'};font-weight:bold;cursor:pointer">${BOT_PROFILES[d].label}</button>`).join('')}
          </div>
          <div style="margin-bottom:8px;font-size:11px;color:#cbd5e1">Cue Stick: <div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:4px">${cueBtns}</div></div>
          <div style="margin-bottom:14px;font-size:11px;color:#cbd5e1">Table Felt: <div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:4px">${tblBtns}</div></div>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <button data-m="bot" style="flex:1;padding:10px;border-radius:10px;background:#8fb3d9;color:#051018;font-weight:bold;border:0;cursor:pointer;font-size:13px">PLAY VS BOT</button>
            <button data-m="2p" style="flex:1;padding:10px;border-radius:10px;background:#d8bd72;color:#fff;font-weight:bold;border:0;cursor:pointer;font-size:13px">2P LOCAL</button>
            <button data-m="practice" style="flex:1;padding:10px;border-radius:10px;background:#6fae8c;color:#052e16;font-weight:bold;border:0;cursor:pointer;font-size:13px">PRACTICE</button>
          </div>
          ${statusMsg ? `<div style="margin-top:8px;font-size:11px;color:#fbbf24">${statusMsg}</div>` : ''}
        </div>
      </div>`;
      return;
    }

    if (state === 'over') {
      const winName = winner === 1 ? 'PLAYER 1 WINS!' : (mode === 'bot' ? 'BOT WINS!' : 'PLAYER 2 WINS!');
      const tix = Math.min(250, Math.floor(matchScore / 350) + 5);
      ui.innerHTML = `<div style="position:fixed;inset:0;display:flex;align-items:center;justify-content:center;background:rgba(5,8,18,.8);pointer-events:auto">
        <div style="max-width:420px;width:90%;background:rgba(12,18,34,.97);border:2px solid ${winner === 1 ? '#8fb3d9' : '#d8bd72'};border-radius:16px;padding:20px;text-align:center">
          <div style="font-size:22px;font-weight:bold;color:${winner === 1 ? '#8fb3d9' : '#d8bd72'};margin-bottom:6px">${winName}</div>
          <div style="font-size:12px;color:#cbd5e1;margin-bottom:10px">${statusMsg}</div>
          <div style="font-size:12px;color:#d8bd72;margin-bottom:14px">Score: ${matchScore} · Est. Arcade Tickets: +${tix} · Shots: ${shotsFired} · Fouls: ${foulsCount}</div>
          <div style="display:flex;gap:10px;justify-content:center">
            <button data-again="1" style="padding:9px 14px;border-radius:8px;background:#8fb3d9;color:#051018;font-weight:bold;border:0;cursor:pointer">PLAY AGAIN</button>
            <button data-submit="1" style="padding:9px 14px;border-radius:8px;background:#d8bd72;color:#111;font-weight:bold;border:0;cursor:pointer">CLAIM TICKETS</button>
          </div>
        </div>
      </div>`;
      return;
    }

    const turnColor = turn === 1 ? '#8fb3d9' : '#d8bd72';
    const turnLbl = mode === 'practice' ? 'PRACTICE' : (turn === 1 ? 'P1 TURN' : (mode === 'bot' ? 'BOT TURN' : 'P2 TURN'));
    const rem1 = ruleset === '9ball' ? `TARGET: #${lowestBallId()}` : `${p1Lbl}: ${p1Group ? remainingInGroup(p1Group) : 7}`;
    const rem2 = ruleset === '9ball' ? `9-BALL` : `${p2Lbl}: ${p2Group ? remainingInGroup(p2Group) : 7}`;
    const dotX = (50 + spinX * 36).toFixed(0);
    const dotY = (50 - spinY * 36).toFixed(0);

    ui.innerHTML = `
      <div class="game-top-bar" style="position:fixed;top:52px;left:50%;transform:translateX(-50%);max-width:calc(100vw - 24px);display:flex;gap:10px;flex-wrap:wrap;justify-content:center;align-items:center;background:rgba(10,16,30,.9);padding:7px 12px;border-radius:12px;border:1px solid ${turnColor};pointer-events:auto;font-size:12px">
        <span style="color:#8fb3d9;font-weight:bold">${ruleset === '9ball' ? rem1 : `P1 (${rem1})`}</span>
        <span style="padding:3px 10px;border-radius:8px;background:${turnColor};color:#051018;font-weight:bold">${turnLbl}${ballInHand ? ' · BALL IN HAND' : ''}</span>
        <span style="color:#d8bd72;font-weight:bold">${mode === 'practice' ? 'SOLO' : (ruleset === '9ball' ? `${oppName} · ${rem2}` : `${oppName} (${rem2})`)}</span>
      </div>
      ${statusMsg ? `<div style="position:fixed;top:98px;left:50%;transform:translateX(-50%);background:rgba(15,23,42,.92);padding:5px 12px;border-radius:8px;border:1px solid ${foulReason ? '#f43f5e' : '#475569'};color:${foulReason ? '#fda4af' : '#e2e8f0'};font-size:12px">${statusMsg}</div>` : ''}
      <div id="pool-action-bar" class="game-bottom-bar" aria-label="Pool shot controls; swipe sideways for more options" style="position:fixed;bottom:10px;left:50%;transform:translateX(-50%);max-width:calc(100vw - 20px);display:flex;gap:6px;align-items:center;background:rgba(10,16,30,.92);padding:6px 10px;border-radius:11px;border:1px solid rgba(143,179,217,.45);pointer-events:auto;flex-wrap:wrap;justify-content:center;font-size:11px">
        <div title="Click to set cue spin (English)" data-spinpad="1" style="position:relative;width:30px;height:30px;border-radius:50%;background:#f8fafc;border:2px solid #8fb3d9;cursor:crosshair;flex-shrink:0">
          <div style="position:absolute;left:${dotX}%;top:${dotY}%;width:7px;height:7px;border-radius:50%;background:#e11d48;transform:translate(-50%,-50%)"></div>
        </div>
        <label style="display:flex;align-items:center;gap:4px;font-size:11px">PWR
          <input data-pwr="1" type="range" min="20" max="100" value="${Math.round(power * 100)}" style="width:64px;accent-color:#d8bd72">
          <span data-pwr-value="1" style="min-width:30px;text-align:right">${Math.round(power * 100)}%</span>
        </label>
        <button data-lock="1" aria-pressed="${aimLocked}" style="padding:5px 8px;border-radius:7px;background:${aimLocked ? '#b08a53' : '#334155'};color:#fff;border:0;cursor:pointer;font-size:11px">${aimLocked ? 'LOCKED' : 'LOCK'}</button>
        ${ballInHand && (turn === 1 || mode !== 'bot')
          ? `<button data-place="1" style="padding:5px 10px;border-radius:7px;background:#5f9e7f;color:#052e16;font-weight:bold;border:0;cursor:pointer;font-size:11px">PLACE (SPACE)</button>`
          : `<button data-shoot="1" style="padding:5px 10px;border-radius:7px;background:#d8bd72;color:#111;font-weight:bold;border:0;cursor:pointer;font-size:11px">SHOOT (SPACE)</button>`}
        <button data-assist="1" style="padding:4px 8px;border-radius:7px;background:${assist ? '#0e7490' : '#1e293b'};color:#fff;border:1px solid #334155;cursor:pointer;font-size:11px">AIM:${assist ? 'ON' : 'OFF'}</button>
        <button data-cam="1" style="padding:4px 8px;border-radius:7px;background:#1e293b;color:#8fb3d9;border:1px solid #334155;cursor:pointer;font-size:11px">CAM:${camLbl}</button>
        <button data-menu="1" style="padding:4px 8px;border-radius:7px;background:#1e293b;color:#cbd5e1;border:1px solid #334155;cursor:pointer;font-size:11px">MENU</button>
      </div>
      <div class="pool-hint" style="position:fixed;top:128px;left:50%;transform:translateX(-50%);max-width:calc(100vw - 24px);text-align:center;font-size:11px;color:#cbd5e1;text-shadow:0 1px 3px #000;pointer-events:none">${aimLocked ? 'AIM LOCKED · drag back or hold &amp; release to shoot · wheel/W/S power · right-click unlocks' : 'Move/drag felt to aim (Shift: fine) · Pull back or hold &amp; release to shoot · Wheel/W/S: power · Right-click: lock'}</div>`;
  }

  ui.addEventListener('click', e => {
    const r = e.target.closest('[data-rule]')?.dataset.rule;
    if (r) { ruleset = r; renderUI(); return; }
    const d = e.target.closest('[data-diff]')?.dataset.diff;
    if (d) { difficulty = d; renderUI(); return; }
    const cueId = e.target.closest('[data-cue]')?.dataset.cue;
    if (cueId) {
      const item = CUE_STICKS.find(c => c.id === cueId);
      if (item && unlockCosmetic(item)) { selectedCue = cueId; Save.setSetting('poolCue', cueId); applyCosmetics(); }
      renderUI(); return;
    }
    const tblId = e.target.closest('[data-tbl]')?.dataset.tbl;
    if (tblId) {
      const item = TABLE_DESIGNS.find(t => t.id === tblId);
      if (item && unlockCosmetic(item)) { selectedTable = tblId; Save.setSetting('poolTable', tblId); applyCosmetics(); }
      renderUI(); return;
    }
    const m = e.target.closest('[data-m]')?.dataset.m;
    if (m) { mode = m; state = 'playing'; resetRack(); return; }
    if (e.target.closest('[data-shoot]')) { if (state === 'playing' && !ballInHand && (turn === 1 || mode !== 'bot')) shoot(power); return; }
    if (e.target.closest('[data-lock]')) { aimLocked = !aimLocked; renderUI(); return; }
    if (e.target.closest('[data-place]')) { if (state === 'playing' && ballInHand && (turn === 1 || mode !== 'bot')) { ballInHand = false; statusMsg = 'Cue placed! Aim and shoot.'; hud(); } return; }
    if (e.target.closest('[data-assist]')) { assist = !assist; renderUI(); return; }
    if (e.target.closest('[data-cam]')) {
      camMode = camMode === 'table' ? 'overhead' : camMode === 'overhead' ? 'cinematic' : 'table';
      renderUI(); return;
    }
    if (e.target.closest('[data-menu]')) { state = 'menu'; statusMsg = ''; renderUI(); return; }
    if (e.target.closest('[data-again]')) { state = 'playing'; resetRack(); return; }
    if (e.target.closest('[data-submit]')) { ctx.gameOver(matchScore); return; }
    const pad = e.target.closest('[data-spinpad]');
    if (pad) {
      const r = pad.getBoundingClientRect();
      spinX = clamp(((e.clientX - r.left) / r.width) * 2 - 1, -0.9, 0.9);
      spinY = clamp(-(((e.clientY - r.top) / r.height) * 2 - 1), -0.9, 0.9);
      renderUI();
    }
  });
  function syncPowerUI() {
    const pct = Math.round(power * 100);
    const inp = ui.querySelector('[data-pwr]');
    if (inp) inp.value = String(pct);
    const value = ui.querySelector('[data-pwr-value]');
    if (value) value.textContent = `${pct}%`;
  }

  ui.addEventListener('input', e => {
    if (e.target.matches('[data-pwr]')) {
      power = clamp(Number(e.target.value) / 100, .2, 1);
      syncPowerUI();
    }
  });

  const canControlCue = () => state === 'playing' && !moving() && !ballInHand &&
    (turn === 1 || mode !== 'bot');
  // Mouse aiming is absolute on the felt plane, with Shift fine-aim and
  // drag-back / hold-and-release shot charging to prevent accidental clicks.
  const mouseNdc = new THREE.Vector2();
  const mousePoint = new THREE.Vector3();
  const projectToFelt = (clientX, clientY, out) => {
    const rect = canvas.getBoundingClientRect();
    mouseNdc.set((clientX - rect.left) / rect.width * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
    camera.updateMatrixWorld();
    placementRay.setFromCamera(mouseNdc, camera);
    return Boolean(placementRay.ray.intersectPlane(feltPlane, out));
  };
  const aimAtCursor = (clientX, clientY) => {
    const cue = balls[0];
    if (!cue) return false;
    if (!projectToFelt(clientX, clientY, mousePoint)) return false;
    const dx = mousePoint.x - cue.mesh.position.x, dz = mousePoint.z - cue.mesh.position.z;
    if (Math.hypot(dx, dz) < R * 2.5) return true; // too close to the ball to read a direction
    aimAngle = Math.atan2(-dx, -dz);
    return true;
  };
  const mouseAim = (clientX, clientY, fine = false, dx = 0) => {
    if (fine || camMode === 'cinematic' || !aimAtCursor(clientX, clientY)) {
      aimAngle -= clamp(dx, -40, 40) * (fine ? .0012 : .004);
    }
  };
  const cancelDragShot = () => {
    dragShot.active = false;
    dragShot.pulling = false;
    dragShot.holding = false;
    dragShot.cancelled = false;
  };
  const onMouseMove = e => {
    if (e.target !== canvas && !dragShot.active) { lastMouseX = null; return; }
    const dx = lastMouseX === null ? 0 : e.clientX - lastMouseX;
    lastMouseX = e.clientX;
    if (!canControlCue()) { cancelDragShot(); return; }

    if (dragShot.active) {
      const distPx = Math.hypot(e.clientX - dragShot.downX, e.clientY - dragShot.downY);
      const hasWorld = camMode !== 'cinematic' && projectToFelt(e.clientX, e.clientY, mousePoint);
      const pullWorld = hasWorld
        ? (mousePoint.x - dragShot.startWorld.x) * Math.sin(aimAngle) + (mousePoint.z - dragShot.startWorld.z) * Math.cos(aimAngle)
        : 0;
      const pullScreen = (e.clientY - dragShot.downY) / 170;
      const pullAmount = camMode === 'cinematic' ? pullScreen : Math.max(pullWorld, pullScreen * 0.8);

      if (dragShot.pulling) {
        power = clamp(0.2 + pullAmount * 0.36, 0.2, 1.0);
        dragShot.cancelled = pullAmount < 0.08;
        syncPowerUI();
      } else if (!dragShot.holding && pullAmount > 0.22) {
        dragShot.pulling = true;
        dragShot.cancelled = false;
        power = clamp(0.2 + pullAmount * 0.36, 0.2, 1.0);
        syncPowerUI();
      } else if (distPx > 6) {
        dragShot.movedAim = true;
        if (!aimLocked) {
          mouseAim(e.clientX, e.clientY, e.shiftKey, dx);
          computeAimPreview();
        }
      }
      return;
    }

    if (aimLocked) return;
    mouseAim(e.clientX, e.clientY, e.shiftKey, dx);
    computeAimPreview();
  };
  const onMouseDown = e => {
    if (e.target !== canvas || !canControlCue()) return;
    if (e.button === 2) {
      e.preventDefault();
      aimLocked = !aimLocked;
      cancelDragShot();
      renderUI();
    } else if (e.button === 0) {
      dragShot.active = true;
      dragShot.downX = e.clientX;
      dragShot.downY = e.clientY;
      dragShot.downTime = performance.now();
      dragShot.pulling = false;
      dragShot.cancelled = false;
      dragShot.holding = false;
      dragShot.holdPowerDir = 1;
      dragShot.movedAim = false;
      if (!projectToFelt(e.clientX, e.clientY, dragShot.startWorld)) {
        dragShot.startWorld.set(0, R, 0);
      }
      if (!aimLocked) {
        mouseAim(e.clientX, e.clientY, e.shiftKey, 0);
        computeAimPreview();
      }
    }
  };
  const onMouseUp = e => {
    if (e.button !== 0 || !dragShot.active) return;
    const shouldShoot = (dragShot.pulling && !dragShot.cancelled) || dragShot.holding;
    cancelDragShot();
    if (shouldShoot && canControlCue()) shoot(power);
  };
  const onContextMenu = e => { if (e.target === canvas) e.preventDefault(); };
  const onWheel = e => {
    if (e.target !== canvas || !canControlCue()) return;
    e.preventDefault();
    power = clamp(power - Math.sign(e.deltaY) * 0.035, 0.2, 1);
    syncPowerUI();
  };
  const onTouchDown = e => {
    if (e.target !== canvas || e.pointerType === 'mouse' || !canControlCue()) return;
    touchAimId = e.pointerId;
    lastTouchX = e.clientX;
  };
  const onTouchMove = e => {
    if (e.pointerId !== touchAimId || !canControlCue() || aimLocked) return;
    aimAngle -= clamp(e.clientX - lastTouchX, -80, 80) * 0.008;
    lastTouchX = e.clientX;
    computeAimPreview();
  };
  const onTouchEnd = e => { if (e.pointerId === touchAimId) touchAimId = null; };
  window.addEventListener('mousemove', onMouseMove);
  window.addEventListener('mousedown', onMouseDown);
  window.addEventListener('mouseup', onMouseUp);
  window.addEventListener('blur', cancelDragShot);
  window.addEventListener('contextmenu', onContextMenu);
  window.addEventListener('wheel', onWheel, { passive: false });
  window.addEventListener('pointerdown', onTouchDown);
  window.addEventListener('pointermove', onTouchMove);
  window.addEventListener('pointerup', onTouchEnd);
  window.addEventListener('pointercancel', onTouchEnd);

  const onKeyDown = e => {
    if (state !== 'playing') return;
    if (e.code === 'KeyC') {
      camMode = camMode === 'table' ? 'overhead' : camMode === 'overhead' ? 'cinematic' : 'table';
      renderUI();
    } else if (e.code === 'KeyR') { spinY = clamp(spinY + 0.25, -0.9, 0.9); renderUI(); }
    else if (e.code === 'KeyF') { spinY = clamp(spinY - 0.25, -0.9, 0.9); renderUI(); }
    else if (e.code === 'KeyQ') { spinX = clamp(spinX - 0.25, -0.9, 0.9); renderUI(); }
    else if (e.code === 'KeyE') { spinX = clamp(spinX + 0.25, -0.9, 0.9); renderUI(); }
  };
  window.addEventListener('keydown', onKeyDown);

  function hud() {
    const p1Sunk = p1Group ? 7 - remainingInGroup(p1Group) : 0;
    const p2Sunk = p2Group ? 7 - remainingInGroup(p2Group) : 0;
    ctx.hud({
      score: p1Sunk * 150 + (winner === 1 ? 500 : 0),
      hi: Save.hi(id),
      level: `${mode === 'bot' ? BOT_PROFILES[difficulty].label.toUpperCase() : '2P'} · ${turn === 1 ? 'P1' : (mode === 'bot' ? 'BOT' : 'P2')}`,
      lives: `P1:${p1Sunk}  ${mode === 'bot' ? 'BOT' : 'P2'}:${p2Sunk}`,
      title: 'GRAND BILLIARDS',
    });
    renderUI();
  }

  function shoot(pwr) {
    const cue = balls[0];
    if (!cue || !cue.active || moving() || ballInHand) return;
    cancelDragShot();
    aimLocked = false;
    const spd = 4.5 + pwr * 14.5;
    cue.vx = -Math.sin(aimAngle) * spd;
    cue.vz = -Math.cos(aimAngle) * spd;
    cue.spinX = spinX;
    cue.spinY = spinY;
    cue.firstContact = false;
    shotsFired++;
    firstHitId = null;
    sunkThisTurn = [];
    validIdsAtShotStart = validTargetIds();
    foulReason = '';
    statusMsg = '';
    strikeAnim = STRIKE_DUR; strikeVel = pwr; strikeAngle = aimAngle;
    strikeOrigin.copy(cue.mesh.position);
    Audio.sfx('poolCue', { vol: 0.45 + pwr * 0.5 });
    botTimer = BOT_PROFILES[difficulty].think;
    renderUI();
  }

  function computeAimPreview() {
    const cue = balls[0];
    if (!cue || !cue.active) return;
    const sx = cue.mesh.position.x, sz = cue.mesh.position.z;
    const dx = -Math.sin(aimAngle), dz = -Math.cos(aimAngle);
    let bestT = 9.0, hitBall = null;
    for (const b of balls) {
      if (b.id === 0 || !b.active) continue;
      const ox = b.mesh.position.x - sx, oz = b.mesh.position.z - sz;
      const proj = ox * dx + oz * dz;
      if (proj <= 0) continue;
      const perpSq = (ox * ox + oz * oz) - proj * proj;
      const radSum = R * 2;
      if (perpSq < radSum * radSum) {
        const thc = Math.sqrt(radSum * radSum - perpSq);
        const t = proj - thc;
        if (t > 0 && t < bestT) { bestT = t; hitBall = b; }
      }
    }
    const endX = sx + dx * (assist ? bestT : Math.min(bestT, 1.1)), endZ = sz + dz * (assist ? bestT : Math.min(bestT, 1.1));
    aimLine.geometry.setFromPoints([new THREE.Vector3(sx, R * 0.6, sz), new THREE.Vector3(endX, R * 0.6, endZ)]);
    if (hitBall && assist) {
      ghostBall.visible = true;
      ghostBall.position.set(endX, R, endZ);
      const nx = hitBall.mesh.position.x - endX, nz = hitBall.mesh.position.z - endZ;
      const nlen = Math.hypot(nx, nz) || 1;
      objLine.visible = true;
      objLine.geometry.setFromPoints([
        new THREE.Vector3(hitBall.mesh.position.x, R * 0.6, hitBall.mesh.position.z),
        new THREE.Vector3(hitBall.mesh.position.x + (nx / nlen) * 1.4, R * 0.6, hitBall.mesh.position.z + (nz / nlen) * 1.4),
      ]);
      // Tangent direction: the component of the aim perpendicular to the contact normal, bent by draw/follow.
      const ux = nx / nlen, uz = nz / nlen, along = dx * ux + dz * uz;
      let tx = dx - along * ux + ux * spinY * along * .6, tz = dz - along * uz + uz * spinY * along * .6;
      const tlen = Math.hypot(tx, tz);
      if (tlen > .02) {
        const len = clamp(tlen * 1.3, .25, 1.1);
        tanLine.visible = true;
        tanLine.geometry.setFromPoints([new THREE.Vector3(endX, R * 0.6, endZ), new THREE.Vector3(endX + tx / tlen * len, R * 0.6, endZ + tz / tlen * len)]);
        tanLine.computeLineDistances();
      } else tanLine.visible = false;
    } else {
      ghostBall.visible = false;
      objLine.visible = false;
      tanLine.visible = false;
    }
  }

  function chooseBotShot() {
    const cue = balls[0];
    if (!cue || !cue.active) return { angle: 0, pwr: 0.7 };
    const prof = BOT_PROFILES[difficulty];
    const validIds = validTargetIds();
    const targets = balls.filter(b => b.active && validIds.includes(b.id));
    let best = null, bestScore = -Infinity;

    for (const t of targets) {
      for (const [px, pz] of POCKETS) {
        const pDx = px - t.mesh.position.x, pDz = pz - t.mesh.position.z;
        const pDist = Math.hypot(pDx, pDz) || 1;
        // Ghost ball position behind target
        const gx = t.mesh.position.x - (pDx / pDist) * (R * 2);
        const gz = t.mesh.position.z - (pDz / pDist) * (R * 2);
        const cDx = gx - cue.mesh.position.x, cDz = gz - cue.mesh.position.z;
        const cDist = Math.hypot(cDx, cDz) || 1;
        const dot = (cDx / cDist) * (pDx / pDist) + (cDz / cDist) * (pDz / pDist);
        if (dot <= 0.15) continue; // impossible cut
        // Check if path from cue->ghost or target->pocket is blocked
        let blocked = false;
        for (const o of balls) {
          if (!o.active || o.id === 0 || o.id === t.id) continue;
          const ox = o.mesh.position.x - cue.mesh.position.x, oz = o.mesh.position.z - cue.mesh.position.z;
          const proj = ox * (cDx / cDist) + oz * (cDz / cDist);
          if (proj > 0 && proj < cDist) {
            const dSq = ox * ox + oz * oz - proj * proj;
            if (dSq < (R * 2.05) ** 2) { blocked = true; break; }
          }
        }
        const score = dot * 3.0 - (cDist + pDist) * 0.15 - (blocked ? 2.5 : 0);
        if (score > bestScore) {
          bestScore = score;
          best = {
            angle: Math.atan2(-cDx, -cDz),
            pwr: clamp(0.45 + (cDist + pDist) * 0.05, 0.45, 0.92),
          };
        }
      }
    }
    if (!best && targets.length) {
      const t = targets[0];
      const dx = t.mesh.position.x - cue.mesh.position.x, dz = t.mesh.position.z - cue.mesh.position.z;
      best = { angle: Math.atan2(-dx, -dz), pwr: 0.65 };
    }
    if (!best) best = { angle: 0, pwr: 0.7 };
    return {
      angle: best.angle + (Math.random() - 0.5) * prof.jitter * 2,
      pwr: clamp(best.pwr + (Math.random() - 0.5) * prof.powerJitter * 2, 0.3, 0.98),
    };
  }

  function resolveTurnEnd() {
    const cue = balls[0];
    const scratched = !cue.active;
    const validIds = validIdsAtShotStart.length ? validIdsAtShotStart : validTargetIds();
    const eightSunk = sunkThisTurn.includes(8);
    const activeGroup = currentPlayerGroup();

    const objSunkBreak = sunkThisTurn.filter(bid => bid !== 0);
    if (isBreak && objSunkBreak.length > 0 && !scratched && turn === 1) {
      ctx.achieve(`${id}:break`);
    }

    if (ruleset === '9ball') {
      let foul = false;
      if (scratched) { foul = true; foulReason = 'Scratch! Cue ball pocketed.'; }
      else if (firstHitId === null) { foul = true; foulReason = 'Foul! No object ball hit.'; }
      else if (!validIds.includes(firstHitId)) { foul = true; foulReason = `Foul! Must hit #${validIds[0]} first.`; }

      const nineSunk = sunkThisTurn.includes(9);
      if (nineSunk) {
        if (!foul) {
          if (mode === 'practice') {
            statusMsg = '9-Ball pocketed! Re-racking practice table...';
            Audio.sfx('cheer');
            resetRack();
            return;
          }
          winner = turn;
          state = 'over';
          statusMsg = '9-Ball legally pocketed!';
          const sunkCount = 9 - balls.filter(b => b.active && b.id > 0).length;
          matchScore = winner === 1 ? (1100 + sunkCount * 140 + (difficulty === 'expert' ? 500 : difficulty === 'hard' ? 300 : 100)) : Math.max(150, sunkCount * 100);
          if (winner === 1) {
            winsCount++;
            Save.data.plays[id + '_wins'] = winsCount;
            ctx.achieve(`${id}:clear`);
            ctx.achieve(`${id}:9ball`);
            Audio.sfx('cheer');
          } else {
            Audio.sfx('die');
          }
          hud();
          return;
        } else {
          // Respot 9-ball on foul
          const nine = balls.find(b => b.id === 9);
          if (nine) {
            nine.active = true; nine.mesh.visible = true;
            nine.mesh.position.set(0, R, -1.8); nine.vx = nine.vz = 0;
          }
        }
      }

      if (mode === 'practice') {
        if (foul) { placeCueSafe(0, 2.1); ballInHand = true; statusMsg = `${foulReason} Ball-in-hand.`; }
        else statusMsg = sunkThisTurn.length ? 'Nice shot! Continue practicing.' : 'Aim at the lowest ball.';
        isBreak = false;
        hud();
        return;
      }

      if (foul) {
        foulsCount++;
        Audio.sfx('denied');
        placeCueSafe(0, 2.1);
        turn = turn === 1 ? 2 : 1;
        ballInHand = true;
        statusMsg = `${foulReason} Ball-in-hand for ${turn === 1 ? 'P1' : (mode === 'bot' ? 'BOT' : 'P2')}!`;
      } else if (objSunkBreak.length === 0) {
        turn = turn === 1 ? 2 : 1;
        statusMsg = `${turn === 1 ? 'P1' : (mode === 'bot' ? 'BOT' : 'P2')}'s turn. Target: #${lowestBallId()}`;
      } else {
        statusMsg = `Nice shot! ${turn === 1 ? 'P1' : (mode === 'bot' ? 'BOT' : 'P2')} continues on #${lowestBallId()}.`;
      }
      isBreak = false;
      turnRimMat.color.setHex(0x9ea4a7);
      botTimer = BOT_PROFILES[difficulty].think;
      hud();
      return;
    }

    // Check 8-ball sunk
    if (eightSunk) {
      if (mode === 'practice') {
        statusMsg = '8-Ball pocketed! Re-racking practice table...';
        Audio.sfx('cheer');
        resetRack();
        return;
      }
      const cleared = activeGroup && remainingInGroup(activeGroup) === 0;
      if (cleared && !scratched && validIds.includes(8) && firstHitId === 8) {
        winner = turn;
        statusMsg = `8-Ball legally pocketed!`;
      } else {
        winner = turn === 1 ? 2 : 1;
        statusMsg = scratched ? 'Scratched on the 8-ball! Opponent wins!' : '8-Ball pocketed early! Opponent wins!';
      }
      state = 'over';
      const p1Sunk = p1Group ? 7 - remainingInGroup(p1Group) : 0;
      matchScore = winner === 1 ? (1000 + p1Sunk * 150 + (difficulty === 'expert' ? 500 : difficulty === 'hard' ? 300 : 100)) : Math.max(150, p1Sunk * 100);
      if (winner === 1) {
        winsCount++;
        Save.data.plays[id + '_wins'] = winsCount;
        ctx.achieve(`${id}:clear`);
        Audio.sfx('cheer');
      } else {
        Audio.sfx('die');
      }
      hud();
      return;
    }

    // Check fouls
    let foul = false;
    if (scratched) {
      foul = true; foulReason = 'Scratch! Cue ball pocketed.';
    } else if (firstHitId === null) {
      foul = true; foulReason = 'Foul! No object ball hit.';
    } else if (!isBreak && !validIds.includes(firstHitId)) {
      foul = true; foulReason = 'Foul! Hit wrong ball group first.';
    }

    // Assign groups if open & legal non-8 ball pocketed (post-break)
    const objSunk = sunkThisTurn.filter(bid => bid !== 0 && bid !== 8);
    const shooterName = turn === 1 ? 'P1' : (mode === 'bot' ? 'BOT' : 'P2');
    if (!foul && !isBreak && !p1Group && objSunk.length > 0) {
      const firstGrp = groupOf(objSunk[0]);
      if (turn === 1) { p1Group = firstGrp; p2Group = firstGrp === 'solids' ? 'stripes' : 'solids'; }
      else { p2Group = firstGrp; p1Group = firstGrp === 'solids' ? 'stripes' : 'solids'; }
      statusMsg = `P1 is ${p1Group.toUpperCase()} · ${mode === 'bot' ? 'BOT' : 'P2'} is ${p2Group.toUpperCase()} · ${shooterName} continues!`;
    }

    const madeOwn = objSunk.some(bid => {
      const grp = currentPlayerGroup();
      return !grp || groupOf(bid) === grp;
    });

    if (mode === 'practice') {
      if (foul) {
        foulsCount++;
        Audio.sfx('denied');
        placeCueSafe(0, 2.1);
        ballInHand = true;
        statusMsg = `${foulReason} Ball-in-hand.`;
      } else {
        statusMsg = madeOwn ? 'Nice shot! Continue practicing.' : 'Aim and shoot.';
      }
    } else if (foul) {
      foulsCount++;
      Audio.sfx('denied');
      placeCueSafe(0, 2.1);
      turn = turn === 1 ? 2 : 1;
      ballInHand = true;
      statusMsg = `${foulReason} Ball-in-hand for ${turn === 1 ? 'P1' : (mode === 'bot' ? 'BOT' : 'P2')}!`;
    } else if (!madeOwn) {
      turn = turn === 1 ? 2 : 1;
      if (!statusMsg) statusMsg = `${turn === 1 ? 'P1' : (mode === 'bot' ? 'BOT' : 'P2')}'s turn.`;
    } else {
      if (!statusMsg) statusMsg = `Nice shot! ${shooterName} continues.`;
    }

    isBreak = false;
    turnRimMat.color.setHex(0x9ea4a7);
    botTimer = BOT_PROFILES[difficulty].think;
    hud();
  }

  function updateCamera(dt) {
    const cue = balls[0];
    if (camMode === 'overhead') {
      camTargetPos.set(0, 11.4, 0.01);
      camTargetLook.set(0, 0, 0);
    } else if (camMode === 'cinematic' && cue && cue.active && !moving()) {
      const bx = cue.mesh.position.x + Math.sin(aimAngle) * 3.1 - Math.cos(aimAngle) * 1.1;
      const bz = cue.mesh.position.z + Math.cos(aimAngle) * 3.1 + Math.sin(aimAngle) * 1.1;
      camTargetPos.set(bx, 1.85, bz);
      camTargetLook.set(cue.mesh.position.x - Math.sin(aimAngle) * 2.2, 0.1, cue.mesh.position.z - Math.cos(aimAngle) * 2.2);
    } else {
      camTargetPos.set(5.05, camera.aspect < .79 ? 9.9 : 7.7, 10.6);
      camTargetLook.set(0, -.3, .55);
    }
    camera.position.lerp(camTargetPos, 1 - Math.exp(-dt * 8));
    camera.lookAt(camTargetLook);
  }

  function placeCue(origin, angle, pullback, human) {
    cueGroup.visible = true;
    cueGroup.position.set(origin.x, R + .03, origin.z);
    cueStick.position.z = pullback;

    const dx = Math.sin(angle), dz = Math.cos(angle);
    const railDistance = extra => Math.min(
      dx ? (Math.sign(dx) * (TW / 2 + extra) - origin.x) / dx : Infinity,
      dz ? (Math.sign(dz) * (TD / 2 + extra) - origin.z) / dz : Infinity,
    );
    const innerRail = railDistance(0);
    const elevation = Math.min(.46, Math.atan2(.135, Math.max(.18, innerRail)));
    cueGroup.rotation.set(-elevation, angle, 0, 'YXZ');
    if (!human) return;

    const handBehind = 2.91 + pullback;
    const outerRail = railDistance(.44);
    const stance = Math.max(outerRail + .13, handBehind - .07);
    const reach = Math.max(0, stance - handBehind);
    const lean = clamp(0.56 + reach * 0.16, 0.52, 0.92);
    const legFlex = clamp(0.24 + reach * 0.08, 0.24, 0.42);
    const rig = participant.pose(
      origin.x + dx * stance + dz * .28,
      -1.35 - legFlex * 0.42,
      origin.z + dz * stance - dx * .28,
      angle + Math.PI - .38,
      lean,
      true,
    );
    if (!rig) return;
    const legs = getPoolLegRig(rig.root);
    if (legs.leftThigh) { legs.leftThigh.b.quaternion.copy(legs.leftThigh.rest); legs.leftThigh.b.rotateX(-legFlex); }
    if (legs.leftShin) { legs.leftShin.b.quaternion.copy(legs.leftShin.rest); legs.leftShin.b.rotateX(legFlex * 1.55); }
    if (legs.rightThigh) { legs.rightThigh.b.quaternion.copy(legs.rightThigh.rest); legs.rightThigh.b.rotateX(legFlex * 0.45); }
    if (legs.rightShin) { legs.rightShin.b.quaternion.copy(legs.rightShin.rest); legs.rightShin.b.rotateX(legFlex * 0.55); }
    rig.root.updateMatrixWorld(true);
    cueGroup.updateMatrixWorld(true);

    const bridgeAt = 0.82;
    const nearRail = innerRail < bridgeAt + 0.10;
    const bridgeY = nearRail ? 0.285 : 0.055;
    const bridge = cueGroup.localToWorld(new THREE.Vector3(-0.045, 0, bridgeAt));
    bridge.y = bridgeY;
    const bridgeFingers = cueGroup.localToWorld(new THREE.Vector3(0.035, 0, bridgeAt - 0.22));
    bridgeFingers.y = bridgeY;
    const grip = cueStick.localToWorld(new THREE.Vector3(0, 0.045, 2.91));
    const rightFingers = cueStick.localToWorld(new THREE.Vector3(0, -0.1, 2.79));
    poseAvatarArm(rig.left, bridge, new THREE.Vector3(-dz, 0.38, dx), bridgeFingers, [.20, .18, .22, .28, .33]);
    poseAvatarArm(rig.right, grip, new THREE.Vector3(dz, .6, -dx), rightFingers, EQUIPMENT_GRIPS.cue);
  }

  function update(dt) {
    if (state !== 'playing') { updateCamera(Math.min(dt, .05)); return; }
    dt = Math.min(dt, .05); elapsed += dt;
    updateCamera(dt);

    const isMoving = moving();
    const cue = balls[0];
    participant.hide();

    strikeAnim = Math.max(0, strikeAnim - dt);

    if (!isMoving && cue) {
      if (ballInHand) {
        cueGroup.visible = false; aimLine.visible = false; ghostBall.visible = false; objLine.visible = false; tanLine.visible = false;
        placeRing.visible = true;
        placeRing.position.set(cue.mesh.position.x, .02, cue.mesh.position.z);

        if (turn === 2 && mode === 'bot') {
          botTimer -= dt;
          if (botTimer <= 0) {
            const target = balls.find(b => b.active && validTargetIds().includes(b.id));
            if (target && BOT_PROFILES[difficulty].smartPlace) {
              placeCueSafe(target.mesh.position.x * 0.5, clamp(target.mesh.position.z + 1.4, -TD / 2 + 1, TD / 2 - 1));
            } else {
              placeCueSafe((Math.random() - .5) * 1.5, 2.0);
            }
            ballInHand = false;
            botTimer = BOT_PROFILES[difficulty].think;
            hud();
          }
        } else {
          const a = Input.axis();
          if (Math.abs(a.x) + Math.abs(a.y) > .05) {
            const p = validCuePlacement(cue.mesh.position.x + a.x * dt * 3.5, cue.mesh.position.z - a.y * dt * 3.5);
            if (p) cue.mesh.position.set(p.x, R, p.z);
          } else if (Input.pointer.moved) {
            camera.updateMatrixWorld();
            placementRay.setFromCamera(placementNdc.set(Input.pointer.ndcX, Input.pointer.ndcY), camera);
            if (placementRay.ray.intersectPlane(feltPlane, placementPoint)) {
              const p = validCuePlacement(placementPoint.x, placementPoint.z);
              if (p) cue.mesh.position.set(p.x, R, p.z);
            }
          }
          if (Input.pressed('fire') || Input.pointer.clicked) {
            ballInHand = false; placeRing.visible = false; statusMsg = 'Cue placed! Aim and shoot.'; hud();
          }
        }
      } else {
        placeRing.visible = false;
        aimLine.visible = true;

        if (turn === 2 && mode === 'bot') {
          botTimer -= dt;
          const plan = chooseBotShot();
          aimAngle = plan.angle;
          computeAimPreview();
          if (botTimer <= 0) shoot(plan.pwr);
        } else {
          const a = Input.axis();
          const fineAim = Input.down('run');
          if (!aimLocked && a.x !== 0) aimAngle -= a.x * dt * (fineAim ? 0.55 : 2.1);
          if (a.y !== 0) { power = clamp(power + a.y * dt * .75, .2, 1.0); syncPowerUI(); }
          if (dragShot.active && !dragShot.pulling && !dragShot.movedAim) {
            const heldSec = (performance.now() - dragShot.downTime) / 1000;
            if (heldSec >= (aimLocked ? 0.14 : 0.24)) {
              dragShot.holding = true;
              power += dragShot.holdPowerDir * dt * 0.72;
              if (power >= 1.0) { power = 1.0; dragShot.holdPowerDir = -1; }
              if (power <= 0.2) { power = 0.2; dragShot.holdPowerDir = 1; }
              syncPowerUI();
            }
          }
          computeAimPreview();
          if (Input.pressed('fire')) shoot(power);
        }
        placeCue(cue.mesh.position, aimAngle, power * .45, turn === 1 || mode !== 'bot');
      }
    } else {
      cueGroup.visible = false; aimLine.visible = false; ghostBall.visible = false; objLine.visible = false; tanLine.visible = false; placeRing.visible = false;
      if (strikeAnim > 0) {
        const t = 1 - strikeAnim / STRIKE_DUR;
        const startPull = strikeVel * 0.45;
        let pullback;
        if (t < 0.26) {
          const k = Math.sin((t / 0.26) * Math.PI * 0.5);
          pullback = THREE.MathUtils.lerp(startPull, startPull + 0.12, k);
        } else if (t < 0.54) {
          const k = (t - 0.26) / 0.28;
          const ease = k * k * (3 - 2 * k);
          pullback = THREE.MathUtils.lerp(startPull + 0.12, -0.16, ease);
        } else {
          const k = (t - 0.54) / 0.46;
          pullback = THREE.MathUtils.lerp(-0.16, -0.08, k);
        }
        placeCue(strikeOrigin, strikeAngle, pullback, turn === 1 || mode !== 'bot');
      }
    }

    // Animate balls dropping into recessed pockets
    for (const b of balls) {
      if (b.dropping) {
        b.dropping.t += dt;
        const p = Math.min(1, b.dropping.t / 0.28);
        b.mesh.position.x += (b.dropping.px - b.mesh.position.x) * Math.min(1, dt * 16);
        b.mesh.position.z += (b.dropping.pz - b.mesh.position.z) * Math.min(1, dt * 16);
        b.mesh.position.y = R - p * (R + 0.24);
        if (p >= 1) { b.dropping = null; b.mesh.visible = false; }
      }
    }

    // Sub-stepped physics (4 steps)
    const steps = 4, subDt = dt / steps;
    for (let s = 0; s < steps; s++) {
      for (const b of balls) {
        if (!b.active) continue;
        // Side English gentle curve while moving
        if (b.id === 0 && b.spinX && Math.hypot(b.vx, b.vz) > 1.2) {
          const spd = Math.hypot(b.vx, b.vz);
          const nx = -b.vz / spd, nz = b.vx / spd;
          b.vx += nx * b.spinX * 0.45 * subDt;
          b.vz += nz * b.spinX * 0.45 * subDt;
        }
        b.mesh.position.x += b.vx * subDt;
        b.mesh.position.z += b.vz * subDt;
        // Visual ball rolling
        b.mesh.rotation.x += (b.vz * subDt) / R;
        b.mesh.rotation.z -= (b.vx * subDt) / R;

        // Cloth friction: a proportional drag plus a constant rolling resistance, so balls roll out and stop cleanly.
        const damp = Math.pow(.45, subDt);
        b.vx *= damp; b.vz *= damp;
        const sp = Math.hypot(b.vx, b.vz);
        if (sp > 0) { const k = Math.max(0, sp - .25 * subDt) / sp; b.vx *= k; b.vz *= k; }
        if (Math.hypot(b.vx, b.vz) < .035) { b.vx = 0; b.vz = 0; }

        // Pocket detection first (so balls entering pocket mouths are never bounced by flat cushions)
        let pocketed = false;
        for (const [px, pz] of POCKETS) {
          if (Math.hypot(b.mesh.position.x - px, b.mesh.position.z - pz) < PR + .04) {
            b.active = false; b.vx = b.vz = 0;
            b.dropping = { px, pz, t: 0 };
            fx.burst(b.mesh.position, b.id === 0 ? 0xf43f5e : 0x8fb3d9, 12);
            Audio.sfx('poolPocket', { vol: .55, pan: clamp(b.mesh.position.x / (TW / 2), -1, 1) });
            sunkThisTurn.push(b.id);
            pocketed = true;
            break;
          }
        }
        if (pocketed) continue;

        // Cushion collisions (skip near pocket mouths)
        const nearPocketMouth = POCKETS.some(([px, pz]) => Math.hypot(b.mesh.position.x - px, b.mesh.position.z - pz) < PR * 1.45);
        const pan = clamp(b.mesh.position.x / (TW / 2), -1, 1);
        const hitSpd = Math.hypot(b.vx, b.vz);
        const cushE = .9 - Math.min(.14, hitSpd * .012); // harder hits compress the rubber more
        const railGrip = .94;
        if (!nearPocketMouth) {
          if (b.mesh.position.x < -TW / 2 + R) {
            b.mesh.position.x = -TW / 2 + R; b.vx = Math.abs(b.vx) * cushE; b.vz *= railGrip;
            if (b.id === 0 && b.spinX) b.vz += b.spinX * 0.7;
            if (hitSpd > .5) Audio.sfx('poolCushion', { vol: clamp(hitSpd / 14, .12, .55), pan });
          }
          if (b.mesh.position.x > TW / 2 - R) {
            b.mesh.position.x = TW / 2 - R; b.vx = -Math.abs(b.vx) * cushE; b.vz *= railGrip;
            if (b.id === 0 && b.spinX) b.vz -= b.spinX * 0.7;
            if (hitSpd > .5) Audio.sfx('poolCushion', { vol: clamp(hitSpd / 14, .12, .55), pan });
          }
          if (b.mesh.position.z < -TD / 2 + R) {
            b.mesh.position.z = -TD / 2 + R; b.vz = Math.abs(b.vz) * cushE; b.vx *= railGrip;
            if (b.id === 0 && b.spinX) b.vx -= b.spinX * 0.7;
            if (hitSpd > .5) Audio.sfx('poolCushion', { vol: clamp(hitSpd / 14, .12, .55), pan });
          }
          if (b.mesh.position.z > TD / 2 - R) {
            b.mesh.position.z = TD / 2 - R; b.vz = -Math.abs(b.vz) * cushE; b.vx *= railGrip;
            if (b.id === 0 && b.spinX) b.vx += b.spinX * 0.7;
            if (hitSpd > .5) Audio.sfx('poolCushion', { vol: clamp(hitSpd / 14, .12, .55), pan });
          }
        }
      }

      // Ball-to-ball collisions
      for (let i = 0; i < balls.length; i++) {
        const a = balls[i]; if (!a.active) continue;
        for (let j = i + 1; j < balls.length; j++) {
          const b = balls[j]; if (!b.active) continue;
          const dx = b.mesh.position.x - a.mesh.position.x;
          const dz = b.mesh.position.z - a.mesh.position.z;
          const dist = Math.hypot(dx, dz);
          if (dist > 0 && dist < R * 2) {
            // Rewind both balls to the exact moment of contact so the line of centres (and so the cut
            // angle) is not skewed by how far they overlapped within the sub-step.
            const wx = b.vx - a.vx, wz = b.vz - a.vz, ww = wx * wx + wz * wz;
            let back = 0;
            if (ww > 1e-8) {
              const dw = dx * wx + dz * wz, disc = dw * dw - ww * (dist * dist - 4 * R * R);
              if (disc >= 0) back = clamp((-dw - Math.sqrt(disc)) / ww, -subDt * 1.5, 0);
            }
            a.mesh.position.x += a.vx * back; a.mesh.position.z += a.vz * back;
            b.mesh.position.x += b.vx * back; b.mesh.position.z += b.vz * back;
            let cx = b.mesh.position.x - a.mesh.position.x, cz = b.mesh.position.z - a.mesh.position.z;
            const cd = Math.hypot(cx, cz) || dist;
            const nx = cx / cd, nz = cz / cd;
            const overlap = Math.max(0, R * 2 - cd);
            a.mesh.position.x -= nx * overlap * .5; a.mesh.position.z -= nz * overlap * .5;
            b.mesh.position.x += nx * overlap * .5; b.mesh.position.z += nz * overlap * .5;
            const rewound = back;
            const dvx = a.vx - b.vx, dvz = a.vz - b.vz;
            const dot = dvx * nx + dvz * nz;
            if (dot <= 0) {
              a.mesh.position.x -= a.vx * rewound; a.mesh.position.z -= a.vz * rewound;
              b.mesh.position.x -= b.vx * rewound; b.mesh.position.z -= b.vz * rewound;
            }
            if (dot > 0) {
              if (a.id === 0 && firstHitId === null) firstHitId = b.id;
              else if (b.id === 0 && firstHitId === null) firstHitId = a.id;

              a.vx -= dot * nx * .96; a.vz -= dot * nz * .96;
              b.vx += dot * nx * .96; b.vz += dot * nz * .96;

              // Apply top/back spin on cue ball's first contact
              if (a.id === 0 && !a.firstContact && a.spinY) {
                a.firstContact = true;
                a.vx += nx * a.spinY * dot * 0.45;
                a.vz += nz * a.spinY * dot * 0.45;
              } else if (b.id === 0 && !b.firstContact && b.spinY) {
                b.firstContact = true;
                b.vx -= nx * b.spinY * dot * 0.45;
                b.vz -= nz * b.spinY * dot * 0.45;
              }

              // Replay the rewound fraction of the sub-step with the post-impact velocities.
              a.mesh.position.x -= a.vx * rewound; a.mesh.position.z -= a.vz * rewound;
              b.mesh.position.x -= b.vx * rewound; b.mesh.position.z -= b.vz * rewound;
              if (dot > 0.35) {
                const pan = clamp(a.mesh.position.x / (TW / 2), -1, 1);
                Audio.sfx('poolClack', { vol: clamp(dot / 14, .15, .65), pan, detune: .08 });
              }
            }
          }
        }
      }
    }

    if (isMoving && !moving()) {
      resolveTurnEnd();
    }
    fx.update(dt, camera);
  }

  return {
    id, title: 'GRAND BILLIARDS', scene, camera,
    start() { Save.countPlay(id); ctx.achieve(`${id}:play`); state = 'menu'; resetRack(); },
    update, render() {},
    pause() { cancelDragShot(); if (state === 'playing') state = 'paused'; },
    resume() { if (state === 'paused') state = 'playing'; },
    restart() { state = 'playing'; resetRack(); },
    dispose() {
      participant.dispose();
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('mouseup', onMouseUp);
      window.removeEventListener('blur', cancelDragShot);
      window.removeEventListener('contextmenu', onContextMenu);
      window.removeEventListener('wheel', onWheel);
      window.removeEventListener('pointerdown', onTouchDown);
      window.removeEventListener('pointermove', onTouchMove);
      window.removeEventListener('pointerup', onTouchEnd);
      window.removeEventListener('pointercancel', onTouchEnd);
      ui.remove(); fx.dispose(); disposeTree(scene); ballGeo.dispose(); aimLineGeo.dispose(); objLineGeo.dispose(); tanLineGeo.dispose();
    },
    qaTable: () => ({ TW, TD, R, PR, pockets: POCKETS.map(p => [...p]) }),
    qaVel: () => balls.map(b => ({ id: b.id, vx: b.vx, vz: b.vz })),
    qaAim(angle, pwr = 0.85) { aimAngle = angle; power = pwr; computeAimPreview(); },
    qaPlaceBall(bid, x, z, active = true) {
      const b = balls.find(ball => ball.id === bid);
      if (!b) return;
      b.active = active; b.mesh.visible = active; b.vx = 0; b.vz = 0;
      b.mesh.position.set(x, R, z);
    },
    qa() {
      const p1Sunk = p1Group ? 7 - remainingInGroup(p1Group) : 0;
      return {
        id, score: winner === 1 ? matchScore : p1Sunk * 150, lives: 1, level: 1,
        state, mode, ruleset, difficulty, camMode, assist, turn, p1Group, p2Group, isBreak, statusMsg,
        ballInHand, foulReason, winner, shotsFired, foulsCount,
        balls: balls.map(b => ({ id: b.id, active: b.active, x: b.mesh.position.x, z: b.mesh.position.z })),
        spinX, spinY, power, aimAngle, aimLocked, tangentGuide: tanLine.visible,
        remainingSolids: remainingInGroup('solids'), remainingStripes: remainingInGroup('stripes'),
        bullets: 0, player: balls[0]?.mesh.position.toArray() || [0, 0, 0], elapsed,
      };
    },
  };
}

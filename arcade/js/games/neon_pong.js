import * as THREE from 'three';
import { Input } from '../core/input.js';
import { Audio } from '../core/audio.js';
import { Save } from '../core/save.js';
import { Fx } from '../core/fx.js';
import { pbr, canvasTexture, disposeTree } from '../core/assets.js';
import { createEquipmentAvatar, poseAvatarArm, avatarBone, EQUIPMENT_GRIPS } from '../lobby/avatar.js';

const clamp = THREE.MathUtils.clamp;
const TW = 4.6, TD = 7.8, NET_H = 0.44, GRAV = -15.5, BALL_R = 0.10;
const SWING_DUR = 0.24, SERVE_TOSS_DUR = 0.34;
// World scale follows the table: 4.6 units = 1.525 m, so 1 m = 3.02 units.
// The playing surface stands 76 cm high and players are about 1.75 m tall.
const FLOOR = -2.29, PLAYER_SCALE = 2.95;

const PADDLES = [
  { id: 'neon-cyan', name: 'Tournament Classic', face: 0xc8202e, back: 0x16171b, rim: 0xc89a5c, speedBoost: 1.0, cost: 0 },
  { id: 'crimson-carbon', name: 'Crimson Carbon', face: 0xb0122c, back: 0x1d1f26, rim: 0x2a2d35, speedBoost: 1.05, cost: 15 },
  { id: 'gold-pro', name: 'Gold Pro', face: 0x1e4fb8, back: 0x16171b, rim: 0xd4a94e, speedBoost: 1.08, cost: 25 },
  { id: 'galaxy-spin', name: 'Galaxy Spin', face: 0x5b2bb0, back: 0x0f172a, rim: 0x8fb4d9, speedBoost: 1.1, cost: 40 },
];

// Each arena: surroundings, table top, court floor, barrier panels and trim.
const ARENAS = [
  { id: 'neon-arena', name: 'Championship Court', bg: '#0b0f18', table: '#1b4a8f', floor: 0x1b2433, court: 0x24324a, barrier: '#14284d', accent: 0xd8b26a, cost: 0 },
  { id: 'tokyo-champ', name: 'Tokyo Championship', bg: '#08121a', table: '#145a4c', floor: 0x15232b, court: 0x1d3a40, barrier: '#0f3a3a', accent: 0xe8e2d4, cost: 15 },
  { id: 'cyber-stadium', name: 'Royal Pavilion', bg: '#110c1a', table: '#3a2a78', floor: 0x1e1a2c, court: 0x2c2545, barrier: '#2a1d4f', accent: 0xc9a95c, cost: 25 },
  { id: 'rooftop-night', name: 'Rooftop Night', bg: '#070b14', table: '#23395c', floor: 0x161c27, court: 0x1f2a3c, barrier: '#1a2436', accent: 0x9fc3e6, cost: 40 },
];

const BOT_PROFILES = {
  easy:   { label: 'Easy',   speed: 2.9, reaction: 0.30, error: 0.58, smashProb: 0.03, spinAmt: 0.2, ballSpeed: 5.4, hitRadius: 0.72 },
  medium: { label: 'Medium', speed: 5.4, reaction: 0.13, error: 0.24, smashProb: 0.20, spinAmt: 0.85, ballSpeed: 6.3, hitRadius: 0.65 },
  hard:   { label: 'Hard',   speed: 7.5, reaction: 0.06, error: 0.10, smashProb: 0.42, spinAmt: 1.5, ballSpeed: 7.0, hitRadius: 0.62 },
  expert: { label: 'Expert', speed: 9.6, reaction: 0.02, error: 0.03, smashProb: 0.65, spinAmt: 2.2, ballSpeed: 7.6, hitRadius: 0.60 },
};

function makeNetTexture() {
  const tex = canvasTexture(256, 64, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    g.fillStyle = '#f8fafc';
    g.fillRect(0, 0, w, 9);
    g.strokeStyle = 'rgba(16,24,44,0.92)';
    g.lineWidth = 2;
    for (let x = 0; x <= w; x += 8) { g.beginPath(); g.moveTo(x, 9); g.lineTo(x, h); g.stroke(); }
    for (let y = 12; y <= h; y += 8) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
  });
  tex.wrapS = THREE.RepeatWrapping;
  tex.repeat.set(6, 1);
  return tex;
}

// Matte tournament top in the arena colour with regulation 2 cm edge lines
// and a 3 mm centre line, drawn on the canvas so the lines stay white.
function drawTableTop(g, w, h, color) {
  g.fillStyle = color;
  g.fillRect(0, 0, w, h);
  for (let i = 0; i < 2600; i++) {
    g.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.025)' : 'rgba(0,0,0,0.05)';
    g.fillRect((i * 97) % w, (i * 193) % h, 2, 2);
  }
  const edge = Math.round(w * .02 / 1.525 * 1.6);
  g.fillStyle = '#f6f7f9';
  g.fillRect(0, 0, w, edge); g.fillRect(0, h - edge, w, edge);
  g.fillRect(0, 0, edge, h); g.fillRect(w - edge, 0, edge, h);
  g.fillRect(w / 2 - 2, 0, 4, h);
  g.font = 'bold 22px Georgia, serif'; g.textAlign = 'center';
  g.fillStyle = 'rgba(255,255,255,.55)';
  g.save(); g.translate(w * .82, h * .76); g.rotate(-Math.PI / 2); g.fillText('RETROARCADE GRAND', 0, 0); g.restore();
}

function makePaddle(faceCol, backCol, rimCol) {
  const g = new THREE.Group();
  const pivot = new THREE.Group();
  g.add(pivot);
  const dots = canvasTexture(128, 128, (ctx, w, h) => {
    ctx.fillStyle = '#dadada'; ctx.fillRect(0, 0, w, h);
    for (let y = 1; y < h; y += 5) for (let x = 1; x < w; x += 5) {
      ctx.fillStyle = '#979797'; ctx.fillRect(x + (y % 2 ? 2 : 0), y, 1.5, 1.5);
    }
  });
  const faceMat = new THREE.MeshStandardMaterial({ color: faceCol, map: dots, roughness: .78 });
  const backMat = new THREE.MeshStandardMaterial({ color: backCol, map: dots, roughness: .84 });
  const rimMat = new THREE.MeshStandardMaterial({ color: rimCol, roughness: .48, metalness: .12 });

  const silhouette = new THREE.Shape();
  silhouette.moveTo(-.077, -.329);
  silhouette.bezierCurveTo(-.11, -.26, -.21, -.25, -.266, -.15);
  silhouette.bezierCurveTo(-.405, .11, -.291, .365, 0, .384);
  silhouette.bezierCurveTo(.291, .365, .405, .11, .266, -.15);
  silhouette.bezierCurveTo(.21, -.25, .11, -.26, .077, -.329);
  silhouette.closePath();
  const laminate = new THREE.Mesh(new THREE.ExtrudeGeometry(silhouette, {
    depth: .027, bevelEnabled: true, bevelSegments: 2, bevelSize: .006, bevelThickness: .004, curveSegments: 17,
  }), rimMat);
  laminate.position.z = -.014;
  const rubber = new THREE.ShapeGeometry(silhouette, 17);
  const uv = rubber.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) + .5, uv.getY(i) + .5);
  const blade = new THREE.Mesh(rubber, faceMat);
  blade.position.z = .018;
  const backDisk = new THREE.Mesh(rubber, backMat);
  backDisk.rotation.y = Math.PI;
  backDisk.position.z = -.018;
  pivot.add(laminate, blade, backDisk);
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(.092, .068, .12, 14), new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: .5 }));
  collar.position.y = -.35; pivot.add(collar);
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(.054, .086, .44, 14), pbr('wood', { color: 0xd9b88a, roughness: .38 }));
  handle.position.y = -.55; pivot.add(handle);
  const inlay = new THREE.Mesh(new THREE.BoxGeometry(.029, .313, .01),
    new THREE.MeshStandardMaterial({ color: 0x516679, roughness: .49 }));
  inlay.position.set(0, -.56, .066);
  pivot.add(inlay);
  const buttCap = new THREE.Mesh(new THREE.CylinderGeometry(.088, .088, .035, 14), rimMat);
  buttCap.position.y = -.77; pivot.add(buttCap);
  // Regulation blade: about 15 cm across, scaled from the shared silhouette.
  pivot.scale.setScalar(.6);
  g.userData = { pivot, faceMat, backMat, rimMat };
  return g;
}

export function createNeonPong(ctx) {
  const id = 'neon-pong';
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#0b0f18');
  scene.fog = new THREE.Fog('#0b0f18', 22, 48);
  scene.add(new THREE.HemisphereLight(0xdce6ff, 0x141822, 1.1));
  // Broadcast lighting: a bright overhead key on the table and soft fills.
  const key = new THREE.SpotLight(0xfff6ea, 210, 30, Math.PI / 5, .55, 1.4);
  key.position.set(0, 11, 0); key.target.position.set(0, 0, 0);
  scene.add(key, key.target);
  const fill = new THREE.DirectionalLight(0xbfd4ff, .9);
  fill.position.set(-6, 8, 9); scene.add(fill);

  const camera = new THREE.PerspectiveCamera(46, innerWidth / innerHeight, .1, 90);
  camera.userData.customFit = true;
  let fittedAspect = 0;
  const CAM_WIDE = { x: 2.6, y: 7.6, z: 13.4 }, CAM_TALL = { x: .6, y: 9.6, z: 14.6 };
  camera.position.set(CAM_WIDE.x, CAM_WIDE.y, CAM_WIDE.z); camera.lookAt(0, -.2, .2);

  // Sports floor with a lighter playing court
  const floorMat = new THREE.MeshStandardMaterial({ color: 0x1b2433, roughness: .7, metalness: .05 });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), floorMat);
  floor.rotation.x = -Math.PI / 2; floor.position.y = FLOOR; scene.add(floor);
  const courtMat = new THREE.MeshStandardMaterial({ color: 0x24324a, roughness: .55 });
  const court = new THREE.Mesh(new THREE.PlaneGeometry(16, 24), courtMat);
  court.rotation.x = -Math.PI / 2; court.position.y = FLOOR + .005; scene.add(court);

  // Table undercarriage: steel legs with wheels, apron and folding frame
  const legMat = new THREE.MeshStandardMaterial({ color: 0x1d2027, metalness: .7, roughness: .35 });
  const steel = new THREE.MeshStandardMaterial({ color: 0x9aa3ae, metalness: .9, roughness: .25 });
  const legH = -FLOOR - .18;
  for (const [lx, lz] of [[-TW / 2 + .4, -TD / 2 + .55], [TW / 2 - .4, -TD / 2 + .55], [-TW / 2 + .4, TD / 2 - .55], [TW / 2 - .4, TD / 2 - .55]]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(.14, legH - .2, .14), legMat);
    leg.position.set(lx, FLOOR + .2 + (legH - .2) / 2, lz); scene.add(leg);
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(.13, .13, .08, 16), new THREE.MeshStandardMaterial({ color: 0x0c0d10, roughness: .8 }));
    wheel.rotation.z = Math.PI / 2; wheel.position.set(lx, FLOOR + .13, lz); scene.add(wheel);
  }
  for (const z of [-TD / 4, TD / 4]) {
    const frame = new THREE.Mesh(new THREE.BoxGeometry(TW - .8, .1, .1), steel);
    frame.position.set(0, -.6, z); scene.add(frame);
  }
  const apron = new THREE.Mesh(new THREE.BoxGeometry(TW - .2, .14, TD - .2), legMat);
  apron.position.y = -.25; scene.add(apron);

  // Barriers around the court, printed with the event name
  const barrierMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .6 });
  const barrierH = 2.26;
  for (const [bx, bz, bw, ry] of [[0, -11.5, 16, 0], [-8, 0, 23, Math.PI / 2], [8, 0, 23, -Math.PI / 2], [-5.5, 11.5, 5, Math.PI], [5.5, 11.5, 5, Math.PI]]) {
    const bar = new THREE.Mesh(new THREE.PlaneGeometry(bw, barrierH), barrierMat);
    bar.position.set(bx, FLOOR + barrierH / 2, bz); bar.rotation.y = ry; scene.add(bar);
    const back = new THREE.Mesh(new THREE.BoxGeometry(bw, barrierH, .08), legMat);
    back.position.copy(bar.position); back.rotation.y = ry; back.translateZ(-.06); scene.add(back);
  }

  // Tiered seating with a dim, gently moving crowd
  const standMat = new THREE.MeshStandardMaterial({ color: 0x151a24, roughness: .8 });
  for (let tier = 0; tier < 5; tier++) {
    const step = new THREE.Mesh(new THREE.BoxGeometry(30, 1.1, 1.8), standMat);
    step.position.set(0, FLOOR + .55 + tier * 1.1, -14 - tier * 1.8); scene.add(step);
  }
  // Seated spectators: torso and head instances in muted clothing and skin tones.
  const crowdGeo = new THREE.CapsuleGeometry(.34, .55, 4, 8);
  const crowdMat = new THREE.MeshStandardMaterial({ roughness: .9 });
  const crowd = new THREE.InstancedMesh(crowdGeo, crowdMat, 130);
  const heads = new THREE.InstancedMesh(new THREE.SphereGeometry(.21, 10, 8), new THREE.MeshStandardMaterial({ roughness: .7 }), 130);
  const skin = [0x8d5a3b, 0xc89070, 0xe0b496, 0x6b4029, 0xb27552];
  const crowdBase = [];
  const crowdColors = [0x1f2a40, 0x3a2430, 0x1d3333, 0x37332c, 0x2a2744, 0x40444c];
  const tmpM = new THREE.Matrix4(), tmpC = new THREE.Color();
  for (let i = 0; i < 130; i++) {
    const tier = i % 5, slot = Math.floor(i / 5);
    const pos = new THREE.Vector3(-13.5 + slot * 1.05 + (tier % 2) * .5, FLOOR + 1.75 + tier * 1.1, -14 - tier * 1.8);
    crowdBase.push(pos);
    tmpM.makeTranslation(pos.x, pos.y, pos.z);
    crowd.setMatrixAt(i, tmpM);
    crowd.setColorAt(i, tmpC.setHex(crowdColors[(i * 7) % crowdColors.length]));
    tmpM.makeTranslation(pos.x, pos.y + .72, pos.z);
    heads.setMatrixAt(i, tmpM);
    heads.setColorAt(i, tmpC.setHex(skin[(i * 3) % skin.length]));
  }
  scene.add(crowd, heads);
  let crowdExcite = 0;

  // Overhead light boxes
  for (const x of [-3, 0, 3]) {
    const box = new THREE.Mesh(new THREE.BoxGeometry(2.2, .2, 1.2), legMat);
    box.position.set(x, 11.2, 0); scene.add(box);
    const lens = new THREE.Mesh(new THREE.PlaneGeometry(2, 1), new THREE.MeshBasicMaterial({ color: 0xfff8ec, toneMapped: false }));
    lens.rotation.x = Math.PI / 2; lens.position.set(x, 11.09, 0); scene.add(lens);
  }

  // Table top: arena colour with white lines baked into the canvas
  const topCanvas = document.createElement('canvas');
  topCanvas.width = 512; topCanvas.height = 1024;
  const topTexture = new THREE.CanvasTexture(topCanvas);
  topTexture.colorSpace = THREE.SRGBColorSpace;
  topTexture.anisotropy = 8;
  const tableMat = new THREE.MeshStandardMaterial({ map: topTexture, roughness: .74, metalness: 0 });
  const tableSide = new THREE.MeshStandardMaterial({ color: 0xf2f3f5, roughness: .5 });
  const table = new THREE.Mesh(new THREE.BoxGeometry(TW, .1, TD), [tableSide, tableSide, tableMat, legMat, tableSide, tableSide]);
  table.position.y = -.05; scene.add(table);
  const borderMat = new THREE.MeshStandardMaterial({ color: 0xd8b26a, metalness: .8, roughness: .3 });
  const pillarMat = borderMat;

  // Net: dark mesh, white headband, black clamp posts
  const netMat = new THREE.MeshStandardMaterial({ map: makeNetTexture(), transparent: true, side: THREE.DoubleSide, roughness: .7, alphaTest: .05 });
  const net = new THREE.Mesh(new THREE.PlaneGeometry(TW + .44, NET_H), netMat);
  net.position.set(0, NET_H / 2 + .01, 0); scene.add(net);
  for (const sx of [-TW / 2 - .22, TW / 2 + .22]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(.035, .04, NET_H + .1, 10), legMat);
    post.position.set(sx, NET_H / 2 + .02, 0); scene.add(post);
    const clampFoot = new THREE.Mesh(new THREE.BoxGeometry(.2, .08, .23), legMat);
    clampFoot.position.set(sx * .98, -.04, 0);
    const screw = new THREE.Mesh(new THREE.CylinderGeometry(.038, .038, .1, 12), steel);
    screw.position.set(sx * .98, -.13, 0);
    scene.add(clampFoot, screw);
  }
  const netTop = new THREE.Mesh(new THREE.BoxGeometry(TW + .46, .045, .03), new THREE.MeshStandardMaterial({ color: 0xf4f5f7, roughness: .6 }));
  netTop.position.set(0, NET_H + .01, 0); scene.add(netTop);

  // Courtside scoreboard
  const boardCanvas = document.createElement('canvas');
  boardCanvas.width = 512; boardCanvas.height = 256;
  const boardCtx = boardCanvas.getContext('2d');
  const boardTexture = new THREE.CanvasTexture(boardCanvas);
  boardTexture.colorSpace = THREE.SRGBColorSpace;
  const scoreboard = new THREE.Group();
  const boardFace = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 1.2), new THREE.MeshBasicMaterial({ map: boardTexture, toneMapped: false }));
  const boardBody = new THREE.Mesh(new THREE.BoxGeometry(2.55, 1.32, .16), legMat);
  boardBody.position.z = -.09;
  const boardStand = new THREE.Mesh(new THREE.BoxGeometry(.1, 1.9, .1), steel);
  boardStand.position.y = -1.55;
  scoreboard.add(boardFace, boardBody, boardStand);
  scoreboard.position.set(-TW / 2 - 2.2, FLOOR + 3.1, -.6);
  scoreboard.rotation.y = .55;
  scene.add(scoreboard);
  let boardKey = '';
  function drawScoreboard(names) {
    const k = `${p1Pts}|${p2Pts}|${p1Games}|${p2Games}|${server}|${names}`;
    if (k === boardKey) return;
    boardKey = k;
    const g = boardCtx;
    g.fillStyle = '#0c1220'; g.fillRect(0, 0, 512, 256);
    g.strokeStyle = '#c9a95c'; g.lineWidth = 4; g.strokeRect(4, 4, 504, 248);
    g.font = '600 26px system-ui, sans-serif'; g.textAlign = 'left'; g.fillStyle = '#dfe6f5';
    const [n1, n2] = names.split('|');
    g.fillText(n1, 22, 96); g.fillText(n2, 22, 196);
    g.fillStyle = '#ffd36a';
    if (server === 1) g.fillRect(8, 74, 6, 28); else g.fillRect(8, 174, 6, 28);
    g.textAlign = 'center';
    g.font = '600 22px system-ui, sans-serif'; g.fillStyle = '#8ea0c4';
    g.fillText('GAMES', 330, 40); g.fillText('POINTS', 440, 40);
    g.font = 'bold 54px ui-monospace, monospace'; g.fillStyle = '#ffffff';
    g.fillText(String(p1Games), 330, 104); g.fillText(String(p2Games), 330, 204);
    g.fillStyle = '#ffd36a';
    g.fillText(String(p1Pts), 440, 104); g.fillText(String(p2Pts), 440, 204);
    g.fillStyle = '#2a3550'; g.fillRect(16, 126, 480, 3);
    boardTexture.needsUpdate = true;
  }

  // Paddles
  const p1 = makePaddle(0xc8202e, 0x16171b, 0xc89a5c);
  p1.position.set(0, .58, TD / 2 + .22); scene.add(p1);
  const p2 = makePaddle(0x1e4fb8, 0x16171b, 0xc89a5c);
  const competitors = [
    createEquipmentAvatar(scene, Save.settings.avatar, 'Ping Pong player', PLAYER_SCALE),
    createEquipmentAvatar(scene, { gender: 'male', clothingColor: '#25656b', pantsColor: '#242a34' }, 'Ping Pong opponent', PLAYER_SCALE),
  ];
  const paddleGrip = new THREE.Vector3();
  const paddleBlade = new THREE.Vector3();
  p2.position.set(0, .58, -TD / 2 - .22); scene.add(p2);

  // Ball (visual radius matched closely to BALL_R collision radius),
  // soft contact shadow and a short motion trail.
  const ballMat = new THREE.MeshStandardMaterial({ color: 0xfaf7f0, roughness: .35 });
  const ball = new THREE.Mesh(new THREE.SphereGeometry(0.085, 18, 14), ballMat);
  scene.add(ball);
  const shadowTex = canvasTexture(64, 64, (g, w, h) => {
    const grad = g.createRadialGradient(w / 2, h / 2, 1, w / 2, h / 2, w / 2);
    grad.addColorStop(0, 'rgba(0,0,0,.65)'); grad.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grad; g.fillRect(0, 0, w, h);
  });
  const ballShadow = new THREE.Mesh(new THREE.PlaneGeometry(BALL_R * 2.6, BALL_R * 2.6), new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false }));
  ballShadow.rotation.x = -Math.PI / 2; ballShadow.position.y = .012; scene.add(ballShadow);
  const TRAIL = 16;
  const trailPositions = new Float32Array(TRAIL * 3);
  const trailColors = new Float32Array(TRAIL * 3);
  const trailGeo = new THREE.BufferGeometry();
  trailGeo.setAttribute('position', new THREE.BufferAttribute(trailPositions, 3));
  trailGeo.setAttribute('color', new THREE.BufferAttribute(trailColors, 3));
  const trail = new THREE.Line(trailGeo, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: .55, blending: THREE.AdditiveBlending, depthWrite: false }));
  trail.frustumCulled = false;
  scene.add(trail);
  function resetTrail() { for (let i = 0; i < TRAIL; i++) trailPositions.set([bx, by, bz], i * 3); trailGeo.attributes.position.needsUpdate = true; }
  function pushTrail(speed) {
    trailPositions.copyWithin(3, 0, (TRAIL - 1) * 3);
    trailPositions[0] = bx; trailPositions[1] = by; trailPositions[2] = bz;
    const glow = clamp((speed - 6) / 8, .15, 1);
    for (let i = 0; i < TRAIL; i++) { const f = (1 - i / TRAIL) * glow; trailColors.set([f, f * .95, f * .85], i * 3); }
    trailGeo.attributes.position.needsUpdate = true; trailGeo.attributes.color.needsUpdate = true;
  }

  // Players: full-size athletes posed behind the paddle hand with smooth stance, footwork & spine coil
  const playerRigs = new WeakMap();
  function stanceBones(root) {
    if (playerRigs.has(root)) return playerRigs.get(root);
    const bone = (...n) => { const b = avatarBone(root, ...n); return b && { b, rest: b.quaternion.clone() }; };
    const rig = {
      thighs: [bone('LeftUpLeg', 'UpperLeg.L'), bone('RightUpLeg', 'UpperLeg.R')],
      shins: [bone('LeftLeg', 'LowerLeg.L'), bone('RightLeg', 'LowerLeg.R')],
      spine: bone('Spine1', 'Spine', 'Abdomen'),
      posX: null, posZ: null, yaw: null, lean: 0.22, bend: 0.24, coil: 0, stride: 0, latVel: 0,
    };
    playerRigs.set(root, rig);
    return rig;
  }
  function swingArc(rem) {
    if (rem <= 0) return 0;
    const u = clamp(1 - rem / SWING_DUR, 0, 1);
    if (u < 0.32) return -0.58 * Math.sin((u / 0.32) * Math.PI * 0.5);
    if (u < 0.64) {
      const k = (u - 0.32) / 0.32;
      const s = k * k * (3 - 2 * k);
      return THREE.MathUtils.lerp(-0.58, 1.0, s);
    }
    const k = (u - 0.64) / 0.36;
    return THREE.MathUtils.lerp(1.0, 0, k * k);
  }
  const relaxedTarget = new THREE.Vector3(), relaxedPole = new THREE.Vector3();
  const handTarget = new THREE.Vector3(), bladeTarget = new THREE.Vector3(), rightPole = new THREE.Vector3();
  function posePlayer(participant, grip, blade, pivot, side, readiness, dt, padVx, arc, swingSide, serveBallPos) {
    const k = PLAYER_SCALE;
    const targetZ = side * Math.max(TD / 2 + .9, Math.abs(grip.z) + 1.05);
    const targetX = grip.x - side * .22 * k;
    const reach = Math.abs(targetZ - grip.z);
    const targetLean = clamp(.16 + reach * .12 + readiness * .1, .18, .5);
    const targetBend = .2 + readiness * .18 + Math.abs(arc) * .06;
    const targetCoil = side * swingSide * arc * 0.42;

    // Peek or initialize smoothed stance values once avatar rig is ready
    const probeRig = participant.pose(targetX, FLOOR, targetZ, side === 1 ? Math.PI : 0, targetLean, true);
    if (!probeRig) return;
    const st = stanceBones(probeRig.root);
    if (st.posX === null) { st.posX = targetX; st.posZ = targetZ; st.yaw = side === 1 ? Math.PI : 0; }
    st.latVel = THREE.MathUtils.damp(st.latVel, clamp(padVx, -9, 9), 10, dt);
    st.stride += Math.abs(st.latVel) * dt * 2.2;
    st.posX = THREE.MathUtils.damp(st.posX, targetX, 16, dt);
    st.posZ = THREE.MathUtils.damp(st.posZ, targetZ, 16, dt);
    st.lean = THREE.MathUtils.damp(st.lean, targetLean, 12, dt);
    st.bend = THREE.MathUtils.damp(st.bend, targetBend, 10, dt);
    st.coil = THREE.MathUtils.damp(st.coil, targetCoil, 18, dt);
    const targetYaw = (side === 1 ? Math.PI : 0) + clamp(st.latVel * 0.035, -0.22, 0.22) + st.coil * 0.22;
    st.yaw = THREE.MathUtils.damp(st.yaw, targetYaw, 14, dt);

    const rig = participant.pose(st.posX, FLOOR, st.posZ, st.yaw, st.lean, true);
    if (!rig) return;
    if (st.spine) {
      if (st.spine.b !== rig.torso) {
        st.spine.b.quaternion.copy(st.spine.rest);
      }
      st.spine.b.rotateY(st.coil);
      st.spine.b.rotateZ(clamp(-st.latVel * 0.02, -0.14, 0.14));
    }
    const step = Math.sin(st.stride) * clamp(Math.abs(st.latVel) * 0.045, 0, 0.22);
    if (st.thighs[0]) { st.thighs[0].b.quaternion.copy(st.thighs[0].rest); st.thighs[0].b.rotateX(-(st.bend + step)); }
    if (st.thighs[1]) { st.thighs[1].b.quaternion.copy(st.thighs[1].rest); st.thighs[1].b.rotateX(-(st.bend - step)); }
    if (st.shins[0]) { st.shins[0].b.quaternion.copy(st.shins[0].rest); st.shins[0].b.rotateX((st.bend + step) * 1.55); }
    if (st.shins[1]) { st.shins[1].b.quaternion.copy(st.shins[1].rest); st.shins[1].b.rotateX((st.bend - step) * 1.55); }
    rig.root.position.y = FLOOR - st.bend * .32;
    rig.root.updateMatrixWorld(true);

    rightPole.set(side * (.76 + swingSide * .18), -.4, side * .6);
    poseAvatarArm(rig.right, handTarget.copy(grip), rightPole, bladeTarget.copy(blade), EQUIPMENT_GRIPS.paddle);
    if (rig.right?.wrist) {
      rig.right.wrist.rotateY(pivot.rotation.y * (side === 1 ? 1 : -1));
    }

    if (serveBallPos) {
      relaxedTarget.copy(serveBallPos);
      relaxedPole.set(-side * .55, -.5, side * .55);
      poseAvatarArm(rig.left, relaxedTarget, relaxedPole, serveBallPos.clone().add(new THREE.Vector3(0, .12, -side * .08)), [.22, .20, .24, .28, .32]);
    } else {
      relaxedTarget.set(st.posX - side * .35 * k, FLOOR + 1.15 * k * .5 + .9, st.posZ - side * .35 * k);
      relaxedPole.set(-side * .6, -.6, side * .4);
      poseAvatarArm(rig.left, relaxedTarget, relaxedPole, null, EQUIPMENT_GRIPS.relaxed);
    }
  }

  const fx = new Fx(scene, ctx.renderer.preset.particles, 450);

  const ui = document.createElement('div');
  ui.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:26;font-family:monospace;color:#fff';
  document.body.appendChild(ui);

  const keys2p = new Set();
  const onKey = e => {
    if (e.type === 'keydown' && state !== 'paused' && !e.target?.closest?.('#modal')) keys2p.add(e.code);
    else keys2p.delete(e.code);
  };
  const clearKeys = () => { keys2p.clear(); activeTouchId = null; };
  window.addEventListener('keydown', onKey);
  window.addEventListener('keyup', onKey);
  window.addEventListener('blur', clearKeys);

  // Match & Physics state
  let mode = 'bot', difficulty = 'easy', bestOf = 3;
  let state = 'menu'; // menu | serve | playing | paused | over
  let stateBeforePause = 'menu';
  let tutStep = 0, tutRally = 0; // Interactive tutorial progress (0..4)
  let p1Pts = 0, p2Pts = 0, p1Games = 0, p2Games = 0;
  let server = 1, lastHitter = 1, bounceCountOnSide = 0, bouncedOwnServe = false;
  let bx = 0, by = 0.85, bz = TD / 2 - .3, vx = 0, vy = 0, vz = 0;
  let p1PrevZ = TD / 2 + .22, p2PrevZ = -TD / 2 - .22;
  let spinX = 0, spinY = 0; // sidespin, topspin(+)/backspin(-)
  let p1Swing = 0, p1SwingSide = 1, p2Swing = 0, p2SwingSide = 1;
  let p1PrevX = 0, p2PrevX = 0, p1SmashCD = 0, p2SmashCD = 0;
  let p1TargetX = 0, p1TargetZ = TD / 2 + .22;
  let serveToss = 0, serveTossSmash = false;
  const serveStartPos = new THREE.Vector3(), serveHandPos = new THREE.Vector3();
  const canvas = document.getElementById('gl');
  const paddlePlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.58);
  const aimRay = new THREE.Raycaster(), aimNdc = new THREE.Vector2(), aimHit = new THREE.Vector3();
  let activeTouchId = null, touchLastX = 0, touchLastY = 0, touchDownTime = 0, touchTravel = 0;
  let pointerMode = 'mouse';
  let botServeTimer = 0, botReactTimer = 0, botTargetX = 0;
  let botLastPace = 1, botShotId = -1, botMisread = 0, botVx = 0;
  let statusMsg = '', winner = 0, matchScore = 0, elapsed = 0, shotsFired = 0, rally = 0;
  let selectedPaddle = Save.settings.pongPaddle || 'neon-cyan';
  let selectedArena = Save.settings.pongArena || 'neon-arena';

  function applyCosmetics() {
    const pad = PADDLES.find(p => p.id === selectedPaddle) || PADDLES[0];
    p1.userData.faceMat.color.setHex(pad.face);
    p1.userData.faceMat.emissive.setHex(pad.face);
    p1.userData.backMat.color.setHex(pad.back);
    p1.userData.rimMat.color.setHex(pad.rim);

    const ar = ARENAS.find(a => a.id === selectedArena) || ARENAS[0];
    scene.background.set(ar.bg);
    scene.fog.color.set(ar.bg);
    drawTableTop(topCanvas.getContext('2d'), topCanvas.width, topCanvas.height, ar.table);
    topTexture.needsUpdate = true;
    floorMat.color.setHex(ar.floor);
    courtMat.color.setHex(ar.court);
    borderMat.color.setHex(ar.accent);
    barrierMat.map?.dispose();
    barrierMat.map = canvasTexture(1024, 256, (g, w, h) => {
      g.fillStyle = ar.barrier; g.fillRect(0, 0, w, h);
      g.fillStyle = '#' + new THREE.Color(ar.accent).getHexString(); g.fillRect(0, 0, w, 10); g.fillRect(0, h - 10, w, 10);
      g.font = 'bold 46px Georgia, serif'; g.textAlign = 'center'; g.fillStyle = '#eef1f6';
      g.fillText('RETROARCADE GRAND', w * .27, h * .6, w * .44);
      g.font = '600 36px system-ui, sans-serif'; g.fillStyle = 'rgba(238,241,246,.75)';
      g.fillText('TABLE TENNIS OPEN', w * .76, h * .6, w * .4);
    });
    barrierMat.map.wrapS = THREE.RepeatWrapping;
    barrierMat.map.repeat.set(2, 1);
    barrierMat.needsUpdate = true;
  }
  applyCosmetics();

  function isUnlocked(item) {
    return item.cost === 0 || Save.hasUnlock('pong:' + item.id);
  }

  function unlockCosmetic(item) {
    if (isUnlocked(item)) return true;
    if (Save.spendTickets(item.cost)) {
      Save.unlockItem('pong:' + item.id);
      Audio.sfx('power');
      return true;
    }
    Audio.sfx('denied');
    statusMsg = `Need ${item.cost} tickets to unlock ${item.name}!`;
    return false;
  }

  function gamesNeeded() {
    return Math.ceil(bestOf / 2);
  }

  function currentServer() {
    const total = p1Pts + p2Pts;
    const switches = p1Pts >= 10 && p2Pts >= 10 ? total - 20 : Math.floor(total / 2);
    return (p1Games + p2Games + switches) % 2 + 1;
  }

  function triggerSwing(who, sideDir) {
    if (who === 1) { p1Swing = SWING_DUR; p1SwingSide = sideDir; }
    else { p2Swing = SWING_DUR; p2SwingSide = sideDir; }
  }

  function startServeToss(smash = false) {
    if (state !== 'serve' || serveToss > 0) return;
    serveToss = SERVE_TOSS_DUR;
    serveTossSmash = smash;
    const pad = server === 1 ? p1 : p2;
    const side = server === 1 ? 1 : -1;
    serveStartPos.set(pad.position.x - side * 0.34, 0.66, pad.position.z - side * 0.34);
  }

  function setupServe() {
    server = currentServer();
    state = 'serve';
    serveToss = 0;
    serveTossSmash = false;
    bounceCountOnSide = 0;
    bouncedOwnServe = false;
    lastHitter = server;
    rally = 0;
    vx = vy = vz = spinX = spinY = 0;
    p1TargetX = p1.position.x;
    p1TargetZ = p1.position.z;
    if (server === 1) {
      bx = p1.position.x - 0.34; by = .66; bz = p1.position.z - .34;
      statusMsg = mode === 'bot' ? 'YOUR SERVE · Click or SPACE to serve!' : 'P1 SERVE · SPACE to serve!';
    } else {
      bx = p2.position.x + 0.34; by = .66; bz = p2.position.z + .34;
      botServeTimer = 0.65;
      statusMsg = mode === 'bot' ? 'BOT SERVING...' : 'P2 SERVE · ENTER / SHIFT to serve!';
    }
    hud();
  }

  function launchServe(who, smash = false) {
    state = 'playing';
    serveToss = 0;
    lastHitter = who;
    bounceCountOnSide = 0;
    bouncedOwnServe = false;
    shotsFired++;
    const dir = who === 1 ? -1 : 1;
    const padX = who === 1 ? p1.position.x : p2.position.x;
    const aimOffset = who === 1 ? clamp(-padX * 0.6 + (Math.random() - .5) * .6, -1.6, 1.6) : (Math.random() - .5) * 1.8;
    // Legal table tennis serve: bounces on server's own side first, then clears net to opponent's side
    bx = padX; by = .78; bz = who === 1 ? TD / 2 - .25 : -TD / 2 + .25;
    vx = aimOffset;
    vy = -1.6;
    vz = dir * (smash ? 8.8 : 7.45);
    spinX = (Math.random() - .5) * 1.2;
    spinY = smash ? 1.4 : 0.6;
    if (who === 1 && p1Swing <= 0.04) triggerSwing(1, 1);
    else if (who === 2 && p2Swing <= 0.04) triggerSwing(2, 1);
    Audio.sfx(smash ? 'pongSmash' : 'pongHit', { vol: .65 });
    statusMsg = mode === 'tutorial' && tutStep === 0
      ? 'TUTORIAL 2/4: Move sideways & forward/back to return 2 shots!'
      : '';
    if (mode === 'tutorial' && tutStep === 0) tutStep = 1;
    hud();
  }

  function scorePoint(winnerSide, reason) {
    const longRally = rally >= 6;
    if (winnerSide === 1) { p1Pts++; Audio.sfx(longRally ? 'cheer' : 'power'); }
    else { p2Pts++; Audio.sfx('die'); }
    crowdExcite = Math.min(1, .35 + rally * .08);
    if (longRally) reason = `${reason} · ${rally}-shot rally!`;

    // Check 11-point game win with 2-point margin
    if ((p1Pts >= 11 || p2Pts >= 11) && Math.abs(p1Pts - p2Pts) >= 2) {
      if (p1Pts > p2Pts) p1Games++; else p2Games++;
      const needed = gamesNeeded();
      if (p1Games >= needed || p2Games >= needed) {
        winner = p1Games >= needed ? 1 : 2;
        state = 'over';
        const diffBonus = difficulty === 'expert' ? 500 : difficulty === 'hard' ? 300 : difficulty === 'medium' ? 150 : 50;
        matchScore = winner === 1 ? (p1Games * 400 + p1Pts * 40 + diffBonus) : Math.max(120, p1Games * 250 + p1Pts * 25);
        statusMsg = `${reason} · Match Won ${p1Games}-${p2Games}!`;
        if (winner === 1) { ctx.achieve(`${id}:win`); Audio.sfx('cheer'); }
        hud();
        return;
      }
      statusMsg = `${winnerSide === 1 ? 'P1' : (mode === 'bot' ? 'BOT' : 'P2')} takes the game (${p1Pts}-${p2Pts})!`;
      p1Pts = 0; p2Pts = 0;
    } else {
      statusMsg = reason;
    }
    setupServe();
  }

  function renderUI() {
    const oppName = mode === 'bot' ? `BOT (${BOT_PROFILES[difficulty].label.toUpperCase()})` : 'P2';
    if (state === 'menu') {
      const padBtns = PADDLES.map(p => {
        const unl = isUnlocked(p), sel = selectedPaddle === p.id;
        return `<button data-pad="${p.id}" style="padding:5px 8px;border-radius:6px;border:1px solid ${sel ? '#8fb3d9' : '#334155'};background:${sel ? '#0e3a4a' : '#111827'};color:#fff;cursor:pointer;font-size:11px">${p.name}${unl ? (sel ? ' ✓' : '') : ` (🎟${p.cost})`}</button>`;
      }).join('');
      const arBtns = ARENAS.map(a => {
        const unl = isUnlocked(a), sel = selectedArena === a.id;
        return `<button data-arena="${a.id}" style="padding:5px 8px;border-radius:6px;border:1px solid ${sel ? '#d8bd72' : '#334155'};background:${sel ? '#2a2412' : '#111827'};color:#fff;cursor:pointer;font-size:11px">${a.name}${unl ? (sel ? ' ✓' : '') : ` (🎟${a.cost})`}</button>`;
      }).join('');

      ui.innerHTML = `<div style="position:fixed;inset:0;display:flex;align-items:center;justify-content:center;padding:12px;background:rgba(5,8,18,.78);pointer-events:auto">
        <div style="max-width:540px;width:100%;max-height:90dvh;overflow-y:auto;-webkit-overflow-scrolling:touch;touch-action:pan-y;background:linear-gradient(rgba(20,34,72,.97),rgba(8,13,30,.97));border:1px solid #d8bd72;border-radius:18px;padding:20px 22px;box-shadow:0 30px 80px rgba(0,0,0,.6),inset 0 1px rgba(255,255,255,.12)">
          <div style="font:600 22px Georgia,serif;letter-spacing:.03em;color:#ecd9a6;margin-bottom:4px">3D PING PONG · TABLE TENNIS</div>
          <div style="font-size:11px;color:#94a3b8;margin-bottom:12px">11-Point Official Rules (Win by 2) · Forehand/Backhand · Spin &amp; Smash · Tickets: ${Save.data.tickets}</div>
          <div style="margin-bottom:8px;font-size:12px">Match Format:
            ${[3, 5].map(b => `<button data-bo="${b}" style="margin-left:5px;padding:4px 10px;border-radius:6px;border:1px solid ${bestOf === b ? '#8fb3d9' : '#334155'};background:${bestOf === b ? '#8fb3d9' : '#1e293b'};color:${bestOf === b ? '#051018' : '#cbd5e1'};font-weight:bold;cursor:pointer">BEST OF ${b}</button>`).join('')}
          </div>
          <div style="margin-bottom:10px;font-size:12px">Bot Difficulty:
            ${['easy', 'medium', 'hard', 'expert'].map(d => `<button data-diff="${d}" style="margin-left:4px;padding:4px 9px;border-radius:6px;border:1px solid ${difficulty === d ? '#d8bd72' : '#334155'};background:${difficulty === d ? '#d8bd72' : '#1e293b'};color:${difficulty === d ? '#111' : '#cbd5e1'};font-weight:bold;cursor:pointer">${BOT_PROFILES[d].label}</button>`).join('')}
          </div>
          <div style="margin-bottom:8px;font-size:11px;color:#cbd5e1">Paddle: <div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:4px">${padBtns}</div></div>
          <div style="margin-bottom:14px;font-size:11px;color:#cbd5e1">Tournament Arena: <div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:4px">${arBtns}</div></div>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <button data-m="bot" style="flex:1;min-width:130px;min-height:44px;padding:10px;border-radius:999px;background:linear-gradient(#efd9a2,#c9a259);color:#16150f;font-weight:bold;border:0;cursor:pointer;font-size:13px">PLAY VS BOT</button>
            <button data-m="2p" style="flex:1;min-width:130px;min-height:44px;padding:10px;border-radius:999px;background:linear-gradient(#22396f,#111d3c);color:#f4ead0;font-weight:bold;border:1px solid #d8bd72;cursor:pointer;font-size:13px">2 PLAYERS (LOCAL)</button>
            <button data-m="tutorial" style="flex:1;min-width:130px;min-height:44px;padding:10px;border-radius:999px;background:rgba(156,196,236,.1);color:#c7d6f0;font-weight:bold;border:1px solid #8fa6d6;cursor:pointer;font-size:13px">PRACTICE TUTORIAL</button>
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
          <div style="font-size:12px;color:#d8bd72;margin-bottom:14px">Score: ${matchScore} · Est. Arcade Tickets: +${tix} · Shots: ${shotsFired}</div>
          <div style="display:flex;gap:10px;justify-content:center">
            <button data-again="1" style="padding:9px 14px;border-radius:8px;background:#8fb3d9;color:#051018;font-weight:bold;border:0;cursor:pointer">PLAY AGAIN</button>
            <button data-submit="1" style="padding:9px 14px;border-radius:8px;background:#d8bd72;color:#111;font-weight:bold;border:0;cursor:pointer">CLAIM TICKETS</button>
          </div>
        </div>
      </div>`;
      return;
    }

    const deuce = p1Pts >= 10 && p2Pts >= 10;
    ui.innerHTML = `
      <div class="game-top-bar" style="position:fixed;top:52px;left:50%;transform:translateX(-50%);max-width:calc(100vw - 24px);display:flex;gap:10px;flex-wrap:wrap;justify-content:center;align-items:center;background:rgba(10,16,30,.9);padding:7px 12px;border-radius:12px;border:1px solid #c48b9f;pointer-events:auto;font-size:12px">
        <span style="color:#8fb3d9;font-weight:bold">P1: ${p1Pts} (Sets: ${p1Games})</span>
        <span style="padding:3px 9px;border-radius:8px;background:#1e293b;color:#d8bd72;font-weight:bold">BO${bestOf}${deuce ? ' · DEUCE' : ''} · ${server === 1 ? 'P1 SERVE' : (mode === 'bot' ? 'BOT SERVE' : 'P2 SERVE')}</span>
        <span style="color:#d8bd72;font-weight:bold">${oppName}: ${p2Pts} (Sets: ${p2Games})</span>
      </div>
      ${state === 'playing' && rally >= 3 ? `<div style="position:fixed;top:98px;right:16px;background:rgba(12,18,32,.9);padding:5px 12px;border-radius:8px;border:1px solid #c9a95c;color:#ffd36a;font-size:13px;font-weight:bold">RALLY ${rally}</div>` : ''}
      ${statusMsg ? `<div style="position:fixed;top:98px;left:50%;transform:translateX(-50%);background:rgba(15,23,42,.92);padding:5px 12px;border-radius:8px;border:1px solid #475569;color:#e2e8f0;font-size:12px">${statusMsg}</div>` : ''}
      <div class="game-bottom-bar" style="position:fixed;bottom:14px;left:50%;transform:translateX(-50%);max-width:calc(100vw - 24px);display:flex;gap:8px;align-items:center;background:rgba(10,16,30,.92);padding:8px 12px;border-radius:12px;border:1px solid rgba(196,139,159,.45);pointer-events:auto;flex-wrap:wrap;justify-content:center">
        <span style="color:#9cf;font-size:11px">${mode === 'bot' ? 'Mouse / WASD / Touch · SPACE/Click: Serve &amp; Smash' : 'P1: WASD+SPACE · P2: Arrows+ENTER'}</span>
        <button data-smash="1" style="padding:5px 10px;border-radius:8px;background:#d8bd72;color:#111;font-weight:bold;border:0;cursor:pointer">${state === 'serve' ? 'SERVE (SPACE)' : 'SMASH (SPACE)'}</button>
        <button data-menu="1" style="padding:5px 9px;border-radius:8px;background:#1e293b;color:#cbd5e1;border:1px solid #334155;cursor:pointer">MENU</button>
      </div>`;
  }

  ui.addEventListener('click', e => {
    const bo = e.target.closest('[data-bo]')?.dataset.bo;
    if (bo) { bestOf = Number(bo); renderUI(); return; }
    const d = e.target.closest('[data-diff]')?.dataset.diff;
    if (d) { difficulty = d; renderUI(); return; }
    const padId = e.target.closest('[data-pad]')?.dataset.pad;
    if (padId) {
      const item = PADDLES.find(p => p.id === padId);
      if (item && unlockCosmetic(item)) { selectedPaddle = padId; Save.setSetting('pongPaddle', padId); applyCosmetics(); }
      renderUI(); return;
    }
    const arId = e.target.closest('[data-arena]')?.dataset.arena;
    if (arId) {
      const item = ARENAS.find(a => a.id === arId);
      if (item && unlockCosmetic(item)) { selectedArena = arId; Save.setSetting('pongArena', arId); applyCosmetics(); }
      renderUI(); return;
    }
    const m = e.target.closest('[data-m]')?.dataset.m;
    if (m) {
      mode = m;
      tutStep = 0; tutRally = 0;
      p1Pts = p2Pts = p1Games = p2Games = 0;
      winner = matchScore = elapsed = shotsFired = 0;
      setupServe();
      if (mode === 'tutorial') {
        statusMsg = 'TUTORIAL 1/4: Move paddle & press SPACE or Click to SERVE!';
        renderUI();
      }
      return;
    }
    if (e.target.closest('[data-smash]')) {
      if (state === 'serve' && (server === 1 || mode === '2p')) startServeToss(false);
      else if (state === 'playing') {
        p1SmashCD = 0.28;
        if (p1Swing <= 0.04) triggerSwing(1, bx >= p1.position.x ? 1 : -1);
      }
      return;
    }
    if (e.target.closest('[data-menu]')) { state = 'menu'; statusMsg = ''; renderUI(); return; }
    if (e.target.closest('[data-again]')) { restartMatch(); return; }
    if (e.target.closest('[data-submit]')) { ctx.gameOver(matchScore); return; }
  });

  function hud() {
    ctx.hud({
      score: p1Games * 400 + p1Pts * 40,
      hi: Save.hi(id),
      level: `${mode === 'bot' ? BOT_PROFILES[difficulty].label.toUpperCase() : '2P'} · BO${bestOf} (${p1Games}-${p2Games})`,
      lives: `P1:${p1Pts}  ${mode === 'bot' ? 'BOT' : 'P2'}:${p2Pts}`,
      title: '3D PING PONG',
    });
    renderUI();
  }

  const onPongPointerDown = e => {
    if (state !== 'playing' && state !== 'serve') return;
    if (e.target !== canvas) return;
    if (e.pointerType === 'mouse') {
      pointerMode = 'mouse';
      if (e.button === 0) {
        if (state === 'serve' && server === 1) startServeToss(false);
        else if (state === 'playing' && mode !== '2p') {
          p1SmashCD = 0.26;
          if (p1Swing <= 0.04) triggerSwing(1, bx >= p1.position.x ? 1 : -1);
        }
      }
      return;
    }
    if (activeTouchId !== null) return;
    pointerMode = 'touch';
    activeTouchId = e.pointerId;
    touchLastX = e.clientX;
    touchLastY = e.clientY;
    touchDownTime = performance.now();
    touchTravel = 0;
  };
  const onPongPointerMove = e => {
    if (state !== 'playing' && state !== 'serve') return;
    if (mode === '2p') return;
    if (e.pointerType === 'mouse') {
      pointerMode = 'mouse';
      if (e.target !== canvas && !e.buttons) return;
      const rect = canvas.getBoundingClientRect();
      aimNdc.set((e.clientX - rect.left) / rect.width * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
      camera.updateMatrixWorld();
      aimRay.setFromCamera(aimNdc, camera);
      if (aimRay.ray.intersectPlane(paddlePlane, aimHit)) {
        p1TargetX = clamp(aimHit.x, -TW / 2 + .25, TW / 2 - .25);
        p1TargetZ = clamp(aimHit.z, 1.35, TD / 2 + .45);
      }
      return;
    }
    if (e.pointerId !== activeTouchId) return;
    const dx = e.clientX - touchLastX;
    const dy = e.clientY - touchLastY;
    touchTravel += Math.hypot(dx, dy);
    touchLastX = e.clientX;
    touchLastY = e.clientY;
    const w = Math.max(240, canvas?.clientWidth || innerWidth);
    const h = Math.max(240, canvas?.clientHeight || innerHeight);
    p1TargetX = clamp(p1TargetX + (dx / w) * (TW + 1.4), -TW / 2 + .25, TW / 2 - .25);
    p1TargetZ = clamp(p1TargetZ + (dy / h) * 4.2, 1.35, TD / 2 + .45);
  };
  const onPongPointerUp = e => {
    if (e.pointerType === 'mouse' || e.pointerId !== activeTouchId) return;
    if (e.type === 'pointerup' && touchTravel < 14 && performance.now() - touchDownTime < 260) {
      if (state === 'serve' && server === 1) startServeToss(false);
      else if (state === 'playing' && mode !== '2p') {
        p1SmashCD = 0.26;
        if (p1Swing <= 0.04) triggerSwing(1, bx >= p1.position.x ? 1 : -1);
      }
    }
    activeTouchId = null;
  };
  window.addEventListener('pointerdown', onPongPointerDown);
  window.addEventListener('pointermove', onPongPointerMove);
  window.addEventListener('pointerup', onPongPointerUp);
  window.addEventListener('pointercancel', onPongPointerUp);

  function updatePaddles(dt) {
    p1PrevX = p1.position.x; p2PrevX = p2.position.x;
    p1PrevZ = p1.position.z; p2PrevZ = p2.position.z;
    const padBoost = (PADDLES.find(p => p.id === selectedPaddle)?.speedBoost) || 1;
    if (mode === '2p') {
      const p1x = (keys2p.has('KeyD') ? 1 : 0) - (keys2p.has('KeyA') ? 1 : 0);
      const p1z = (keys2p.has('KeyS') ? 1 : 0) - (keys2p.has('KeyW') ? 1 : 0);
      p1.position.x = clamp(p1.position.x + p1x * dt * 7.2 * padBoost, -TW / 2 + .25, TW / 2 - .25);
      p1.position.z = clamp(p1.position.z + p1z * dt * 4.6, 1.3, TD / 2 + .45);

      const p2x = (keys2p.has('ArrowRight') ? 1 : 0) - (keys2p.has('ArrowLeft') ? 1 : 0);
      const p2z = (keys2p.has('ArrowDown') ? 1 : 0) - (keys2p.has('ArrowUp') ? 1 : 0);
      p2.position.x = clamp(p2.position.x + p2x * dt * 7.2, -TW / 2 + .25, TW / 2 - .25);
      p2.position.z = clamp(p2.position.z + p2z * dt * 4.6, -TD / 2 - .45, -1.3);
      if (keys2p.has('Space')) {
        p1SmashCD = 0.25;
        if (state === 'playing' && p1Swing <= 0.04) triggerSwing(1, bx >= p1.position.x ? 1 : -1);
      }
      if (keys2p.has('Enter') || keys2p.has('ShiftRight')) {
        p2SmashCD = 0.25;
        if (state === 'playing' && p2Swing <= 0.04) triggerSwing(2, bx <= p2.position.x ? 1 : -1);
      }
    } else {
      const a = Input.axis();
      if (Math.abs(a.x) + Math.abs(a.y) > .08) {
        p1TargetX = clamp(p1.position.x + a.x * dt * 7.8 * padBoost, -TW / 2 + .25, TW / 2 - .25);
        p1TargetZ = clamp(p1.position.z - a.y * dt * 4.8, 1.3, TD / 2 + .45);
        p1.position.x = p1TargetX;
        p1.position.z = p1TargetZ;
      } else {
        p1.position.x = THREE.MathUtils.damp(p1.position.x, p1TargetX, pointerMode === 'touch' ? 24 : 20, dt);
        p1.position.z = THREE.MathUtils.damp(p1.position.z, p1TargetZ, pointerMode === 'touch' ? 24 : 20, dt);
      }
      if (Input.pressed('fire')) {
        if (state === 'serve' && server === 1) startServeToss(false);
        else if (state === 'playing') {
          p1SmashCD = 0.25;
          if (p1Swing <= 0.04) triggerSwing(1, bx >= p1.position.x ? 1 : -1);
        }
      }

      // Bot AI tracking (steady rally partner in tutorial mode)
      const prof = mode === 'tutorial' ? BOT_PROFILES.medium : BOT_PROFILES[difficulty];
      // Read each incoming shot once (after the reaction delay) with one consistent misjudgement,
      // predicting where it arrives including the sidespin curve; recover to the centre between shots.
      botReactTimer -= dt;
      if (vz < 0 && state === 'playing') {
        if (botShotId !== shotsFired) { botShotId = shotsFired; botReactTimer = mode === 'tutorial' ? 0.05 : prof.reaction; botMisread = mode === 'tutorial' ? 0 : (Math.random() - .5) * prof.error; }
        if (botReactTimer <= 0) {
          const tArr = Math.max(0, (p2.position.z - bz) / vz);
          botTargetX = clamp(bx + vx * tArr + .5 * spinX * 1.35 * tArr * tArr + botMisread, -TW / 2 + .3, TW / 2 - .3);
        }
      } else if (state === 'playing') botTargetX = THREE.MathUtils.damp(botTargetX, 0, 2.5, dt);
      const botStep = botTargetX - p2.position.x;
      // Accelerate toward the target instead of snapping, so the opponent reads as a player moving.
      botVx = THREE.MathUtils.damp(botVx, clamp(botStep * 9, -prof.speed, prof.speed), 14, dt);
      p2.position.x = clamp(p2.position.x + botVx * dt, -TW / 2 - .2, TW / 2 + .2);
    }

    // Smooth vertical paddle tracking within [0.38, 1.02]
    const p1TargetY = state === 'playing' && vz > 0 ? clamp(by, 0.38, 1.02) : 0.58;
    const p2TargetY = state === 'playing' && vz < 0 ? clamp(by, 0.38, 1.02) : 0.58;
    p1.position.y = THREE.MathUtils.damp(p1.position.y, p1TargetY, 10, dt);
    p2.position.y = THREE.MathUtils.damp(p2.position.y, p2TargetY, 10, dt);

    // Auto-swing cleanly as the ball arrives in playing state
    if (state === 'playing') {
      if (lastHitter === 2 && bounceCountOnSide > 0 && vz > 0 && p1Swing <= 0.02) {
        if (bz > p1.position.z - Math.max(0.9, vz * 0.14) && bz < p1.position.z + 0.25 && Math.abs(bx - p1.position.x) < 1.2) {
          triggerSwing(1, bx >= p1.position.x ? 1 : -1);
        }
      }
      if (lastHitter === 1 && bounceCountOnSide > 0 && vz < 0 && p2Swing <= 0.02) {
        if (bz < p2.position.z + Math.max(0.9, -vz * 0.14) && bz > p2.position.z - 0.25 && Math.abs(bx - p2.position.x) < 1.2) {
          triggerSwing(2, bx <= p2.position.x ? 1 : -1);
        }
      }
    }

    // Animate paddle tilt (forehand / backhand) + anticipatory backswing & follow-through
    p1Swing = Math.max(0, p1Swing - dt);
    p2Swing = Math.max(0, p2Swing - dt);
    p1SmashCD = Math.max(0, p1SmashCD - dt);
    p2SmashCD = Math.max(0, p2SmashCD - dt);

    const p1Pivot = p1.userData.pivot;
    const p1Arc = swingArc(p1Swing);
    const p1Tilt = clamp((bx - p1.position.x) * 0.42, -0.58, 0.58);
    const p1PaddleZ = p1Tilt + p1SwingSide * p1Arc * 0.52;
    const p1PaddleX = -0.15 - p1Arc * 0.78;
    const p1TargetRotY = p1SwingSide * p1Arc * 0.48;
    p1Pivot.rotation.z = THREE.MathUtils.damp(p1Pivot.rotation.z, p1PaddleZ, 24, dt);
    p1Pivot.rotation.x = THREE.MathUtils.damp(p1Pivot.rotation.x, p1PaddleX, 24, dt);
    p1Pivot.rotation.y = THREE.MathUtils.damp(p1Pivot.rotation.y, p1TargetRotY, 24, dt);
    p1Pivot.position.z = THREE.MathUtils.damp(p1Pivot.position.z, -p1Arc * 0.14, 24, dt);

    const p2Pivot = p2.userData.pivot;
    const p2Arc = swingArc(p2Swing);
    const p2Tilt = clamp((bx - p2.position.x) * 0.42, -0.58, 0.58);
    const p2TargetZ = p2Tilt - p2SwingSide * p2Arc * 0.52;
    const p2TargetX = 0.15 + p2Arc * 0.78;
    const p2TargetRotY = p2SwingSide * p2Arc * 0.48;
    p2Pivot.rotation.z = THREE.MathUtils.damp(p2Pivot.rotation.z, p2TargetZ, 24, dt);
    p2Pivot.rotation.x = THREE.MathUtils.damp(p2Pivot.rotation.x, p2TargetX, 24, dt);
    p2Pivot.rotation.y = THREE.MathUtils.damp(p2Pivot.rotation.y, p2TargetRotY, 24, dt);
    p2Pivot.position.z = THREE.MathUtils.damp(p2Pivot.position.z, p2Arc * 0.14, 24, dt);
  }

  function update(dt) {
    const aspect = innerWidth / innerHeight;
    if (fittedAspect !== aspect) {
      fittedAspect = aspect;
      camera.aspect = aspect;
      const cam = aspect < 1 ? CAM_TALL : CAM_WIDE;
      camera.position.set(cam.x, cam.y, cam.z);
      camera.lookAt(0, -.2, .2);
      camera.updateProjectionMatrix();
    }
    if (state === 'menu' || state === 'over' || state === 'paused') return;
    dt = Math.min(dt, .05); elapsed += dt;
    updatePaddles(dt);

    // Update serve toss & left-hand ball position before posing athletes
    if (state === 'serve') {
      const pad = server === 1 ? p1 : p2;
      const side = server === 1 ? 1 : -1;
      if (serveToss <= 0) {
        bx = pad.position.x - side * 0.34;
        by = 0.66;
        bz = pad.position.z - side * 0.34;
        serveHandPos.set(bx, by, bz);
        if (server === 1) {
          if (keys2p.has('Space')) startServeToss(false);
        } else {
          if (mode === 'bot' || mode === 'tutorial') {
            botServeTimer -= dt;
            if (botServeTimer <= 0) startServeToss(false);
          } else if (keys2p.has('Enter') || keys2p.has('ShiftRight')) {
            startServeToss(false);
          }
        }
      } else {
        serveToss = Math.max(0, serveToss - dt);
        const u = 1 - serveToss / SERVE_TOSS_DUR;
        let handOffsetY = 0;
        if (u < 0.25) handOffsetY = -0.08 * Math.sin((u / 0.25) * Math.PI * 0.5);
        else if (u < 0.55) handOffsetY = THREE.MathUtils.lerp(-0.08, 0.16, (u - 0.25) / 0.30);
        else handOffsetY = THREE.MathUtils.lerp(0.16, 0, (u - 0.55) / 0.45);
        serveHandPos.set(pad.position.x - side * 0.34, 0.66 + handOffsetY, pad.position.z - side * 0.34);

        if (u < 0.40) {
          bx = serveHandPos.x; by = serveHandPos.y; bz = serveHandPos.z;
        } else {
          const k = (u - 0.40) / 0.60;
          bx = THREE.MathUtils.lerp(serveStartPos.x, pad.position.x, k);
          bz = THREE.MathUtils.lerp(serveStartPos.z, pad.position.z - side * 0.25, k);
          by = THREE.MathUtils.lerp(0.82, 0.78, k) + Math.sin(k * Math.PI) * 0.68;
        }
        if (u >= 0.65) {
          if (server === 1 && p1Swing <= 0.02) triggerSwing(1, 1);
          else if (server === 2 && p2Swing <= 0.02) triggerSwing(2, 1);
        }
        if (serveToss <= 0) launchServe(server, serveTossSmash);
      }
    }

    const p1VxRaw = (p1.position.x - p1PrevX) / Math.max(dt, .001);
    const p1VzRaw = (p1.position.z - p1PrevZ) / Math.max(dt, .001);
    const p2VxRaw = (p2.position.x - p2PrevX) / Math.max(dt, .001);
    const p2VzRaw = (p2.position.z - p2PrevZ) / Math.max(dt, .001);
    const p1Vx = clamp(p1VxRaw, -12, 12);
    const p1Vz = clamp(p1VzRaw, -9, 9);
    const p2Vx = clamp(p2VxRaw, -12, 12);
    const p2Vz = clamp(p2VzRaw, -9, 9);

    const live = state === 'playing' ? 1 : 0;
    p1.updateMatrixWorld(true);
    p2.updateMatrixWorld(true);
    const p1Pivot = p1.userData.pivot;
    p1Pivot.localToWorld(paddleGrip.set(0, -.55, 0));
    p1Pivot.localToWorld(paddleBlade.set(0, -.15, 0));
    posePlayer(competitors[0], paddleGrip, paddleBlade, p1Pivot, 1, live, dt, p1Vx, swingArc(p1Swing), p1SwingSide, state === 'serve' && server === 1 ? serveHandPos : null);
    const p2Pivot = p2.userData.pivot;
    p2Pivot.localToWorld(paddleGrip.set(0, -.55, 0));
    p2Pivot.localToWorld(paddleBlade.set(0, -.15, 0));
    posePlayer(competitors[1], paddleGrip, paddleBlade, p2Pivot, -1, live, dt, p2Vx, swingArc(p2Swing), p2SwingSide, state === 'serve' && server === 2 ? serveHandPos : null);
    drawScoreboard(mode === 'bot' ? `YOU|${BOT_PROFILES[difficulty].label.toUpperCase()} BOT` : 'PLAYER 1|PLAYER 2');
    crowdExcite = Math.max(0, crowdExcite - dt * .6);
    for (let i = 0; i < crowdBase.length; i++) {
      const base = crowdBase[i];
      const hop = Math.max(0, Math.sin(elapsed * (5 + i % 3) + i)) * (.04 + crowdExcite * .35);
      tmpM.makeTranslation(base.x, base.y + hop, base.z);
      crowd.setMatrixAt(i, tmpM);
      tmpM.makeTranslation(base.x, base.y + hop + .72, base.z);
      heads.setMatrixAt(i, tmpM);
    }
    crowd.instanceMatrix.needsUpdate = true;
    heads.instanceMatrix.needsUpdate = true;

    if (state === 'serve') {
      ball.position.set(bx, by, bz);
      ballShadow.position.set(bx, .012, bz);
      resetTrail();
      fx.update(dt, camera);
      return;
    }

    const steps = Math.max(1, Math.ceil(dt * 180));
    for (let step = 0; step < steps && state === 'playing'; step++) {
      simulateBall(dt / steps, p1Vx, p1Vz, p2Vx, p2Vz);
    }
    ball.position.set(bx, by, bz);
    pushTrail(Math.hypot(vx, vy, vz));
    ballShadow.visible = Math.abs(bx) <= TW / 2 && Math.abs(bz) <= TD / 2;
    ballShadow.position.set(bx, .012, bz);
    ballShadow.scale.setScalar(clamp(1.28 - by * .28, .52, 1.28));
    const cameraShoulder = camera.aspect < 1 ? CAM_TALL.x : CAM_WIDE.x;
    camera.position.x += (cameraShoulder + p1.position.x * .22 - camera.position.x) * Math.min(1, dt * 4);
    camera.lookAt(p1.position.x * .12, -.2, .2);
    fx.update(dt, camera);
  }

  function simulateBall(dt, p1Vx, p1Vz, p2Vx, p2Vz) {
    // Magnus spin forces + gravity
    vx += spinX * 1.35 * dt;
    vy += (GRAV - spinY * 2.2) * dt;
    bx += vx * dt; by += vy * dt; bz += vz * dt;
    ball.position.set(bx, by, bz);

    // Net collision
    if (Math.abs(bz) < 0.14 && by < NET_H + BALL_R && Math.abs(bx) <= TW / 2 + .15) {
      if (by > NET_H - 0.08) {
        // Net cord clip!
        vy = Math.abs(vy) * 0.35 + 1.2;
        vz *= 0.58;
        bz = vz > 0 ? 0.15 : -0.15;
        Audio.sfx('pongNet', { vol: .45 });
      } else {
        Audio.sfx('pongNet', { vol: .6 });
        scorePoint(lastHitter === 1 ? 2 : 1, 'Into the net!');
        return;
      }
    }

    // Table bounce
    if (by <= BALL_R && Math.abs(bx) <= TW / 2 && Math.abs(bz) <= TD / 2 && vy < 0) {
      by = BALL_R;
      vy = Math.abs(vy) * .86;
      vz += spinY * 0.45; // topspin kicks forward
      vx += spinX * 0.35;
      Audio.sfx('pongBounce', { vol: .35, pan: clamp(bx / (TW / 2), -1, 1) });

      const onP1Side = bz > 0;
      if (lastHitter === 1) {
        if (onP1Side) {
          if (!bouncedOwnServe) bouncedOwnServe = true;
          else { scorePoint(2, 'Double bounce on P1 side!'); return; }
        } else {
          bounceCountOnSide++;
          if (bounceCountOnSide >= 2) { scorePoint(1, 'Double bounce — P1 point!'); return; }
        }
      } else {
        if (!onP1Side) {
          if (!bouncedOwnServe) bouncedOwnServe = true;
          else { scorePoint(1, 'Double bounce on opponent side!'); return; }
        } else {
          bounceCountOnSide++;
          if (bounceCountOnSide >= 2) { scorePoint(2, 'Double bounce!'); return; }
        }
      }
    }

    // Paddle 1 hit
    const prof = BOT_PROFILES[difficulty];
    if (lastHitter === 2 && bounceCountOnSide > 0 && vz > 0 && Math.abs(bz - p1.position.z) < .26 && Math.abs(bx - p1.position.x) < .38 + BALL_R && Math.abs(by - p1.position.y) < .48) {
      const smash = p1SmashCD > 0 || p1Vz < -1.8;
      const forwardBoost = clamp(-p1Vz * 0.22, -0.5, 1.4);
      const spd = (smash ? 13.8 : 10.8) + forwardBoost + Math.min(1.6, rally * .09);
      const contactOffset = (bx - p1.position.x) / prof.hitRadius;
      const paddleAngle = p1.userData.pivot.rotation.z;
      vz = -spd;
      vx = clamp(contactOffset * 4.6 + paddleAngle * 2.2 + p1Vx * 0.24, -5.2, 5.2);
      spinX = clamp(p1Vx * 0.20, -2.5, 2.5);
      spinY = smash ? 2.2 : (p1Vz > 0.6 ? -0.6 : 0.8);
      vy = returnLift(-2.65);
      lastHitter = 1; bounceCountOnSide = 0; bouncedOwnServe = true;
      if (p1Swing <= 0.06) triggerSwing(1, bx >= p1.position.x ? 1 : -1);
      shotsFired++; rally++;
      if (rally >= 3) renderUI();
      if (mode === 'tutorial') {
        tutRally++;
        if (tutStep === 1 && tutRally >= 2) { tutStep = 2; statusMsg = 'TUTORIAL 3/4: Move sideways as you hit to aim & add SPIN!'; renderUI(); }
        else if (tutStep === 2 && Math.abs(spinX) > 0.45) { tutStep = 3; statusMsg = 'TUTORIAL 4/4: Press SPACE / Click as the ball arrives to SMASH!'; renderUI(); }
        else if (tutStep === 3 && smash) {
          tutStep = 4; Save.addTickets(25);
          statusMsg = 'TUTORIAL COMPLETE! +25 Tickets! Switching to VS BOT (Easy)...';
          mode = 'bot'; difficulty = 'easy'; renderUI();
        }
      }
      fx.burst(ball.position, smash ? 0xd8bd72 : 0x8fb3d9, smash ? 14 : 8);
      Audio.sfx(smash ? 'pongSmash' : 'pongHit', { vol: smash ? .7 : .5, pan: clamp(bx / (TW / 2), -1, 1) });
    }

    // Paddle 2 / Bot hit
    if (lastHitter === 1 && bounceCountOnSide > 0 && vz < 0 && Math.abs(bz - p2.position.z) < .26 && Math.abs(bx - p2.position.x) < (mode === '2p' ? .38 + BALL_R : prof.hitRadius) && Math.abs(by - p2.position.y) < .48) {
      const smash = mode === 'bot' ? (by > .58 && Math.random() < prof.smashProb) : (p2SmashCD > 0 || p2Vz > 1.8);
      // Bots vary pace (drives, rolls and the odd soft block) and aim toward the open side of the table.
      const botPlay = mode === 'bot' || mode === 'tutorial';
      const paceRoll = Math.random();
      const paceMul = !botPlay || smash ? 1 : paceRoll < .2 ? .82 : paceRoll > .8 ? 1.1 : 1;
      const spd = ((smash ? 13.5 : 10.2 + prof.ballSpeed * .12) + Math.min(1.6, rally * .09)) * paceMul;
      vz = spd;
      const openSide = p1.position.x > 0 ? -1 : 1;
      const skill = 1 - prof.error; // 0.42 easy .. 0.97 expert
      vx = botPlay && mode !== 'tutorial'
        ? clamp(openSide * (1.2 + skill * 2.6) * (0.6 + Math.random() * .6) + (bx - p2.position.x) * 2.2, -5.0, 5.0)
        : clamp((bx - p2.position.x) * 4.2 + p2Vx * 0.22, -5.0, 5.0);
      botLastPace = paceMul;
      spinX = mode === 'bot' || mode === 'tutorial' ? (Math.random() - .5) * prof.spinAmt : clamp(p2Vx * 0.18, -2.5, 2.5);
      spinY = smash ? 1.9 : 0.7;
      vy = returnLift(2.65);
      lastHitter = 2; bounceCountOnSide = 0; bouncedOwnServe = true;
      if (p2Swing <= 0.06) triggerSwing(2, bx <= p2.position.x ? 1 : -1);
      rally++;
      if (rally >= 3) renderUI();
      fx.burst(ball.position, smash ? 0xd8bd72 : 0xc48b9f, smash ? 14 : 8);
      Audio.sfx(smash ? 'pongSmash' : 'pongHit', { vol: smash ? .7 : .5, pan: clamp(bx / (TW / 2), -1, 1) });
    }

    // Out of bounds / missed
    if (bz > TD / 2 + 1.4 || (by < -1.35 && bz > 0)) {
      if (bounceCountOnSide === 0 && lastHitter === 2) scorePoint(1, 'Opponent hit it long!');
      else scorePoint(2, 'Point to opponent!');
      return;
    }
    if (bz < -TD / 2 - 1.4 || (by < -1.35 && bz < 0)) {
      if (bounceCountOnSide === 0 && lastHitter === 1) scorePoint(2, 'Shot went long!');
      else scorePoint(1, 'Point to P1!');
      return;
    }

  }

  function returnLift(targetZ) {
    const flight = (targetZ - bz) / vz;
    return (BALL_R - by) / flight - .5 * (GRAV - spinY * 2.2) * flight;
  }

  function restartMatch() {
    p1Pts = p2Pts = p1Games = p2Games = winner = matchScore = elapsed = shotsFired = 0;
    tutStep = tutRally = 0;
    clearKeys();
    setupServe();
  }

  return {
    id, title: '3D PING PONG', scene, camera,
    start() { Save.countPlay(id); ctx.achieve(`${id}:play`); state = 'menu'; p1Pts = p2Pts = p1Games = p2Games = 0; renderUI(); },
    update, render() {},
    pause() { clearKeys(); if (state === 'playing' || state === 'serve') { stateBeforePause = state; state = 'paused'; } },
    resume() { if (state === 'paused') state = stateBeforePause; },
    restart: restartMatch,
    dispose() { competitors.forEach(avatar => avatar.dispose()); window.removeEventListener('keydown', onKey); window.removeEventListener('keyup', onKey); window.removeEventListener('blur', clearKeys); window.removeEventListener('pointerdown', onPongPointerDown); window.removeEventListener('pointermove', onPongPointerMove); window.removeEventListener('pointerup', onPongPointerUp); window.removeEventListener('pointercancel', onPongPointerUp); ui.remove(); fx.dispose(); disposeTree(scene); },
    qa() {
      return {
        id, score: winner === 1 ? matchScore : (p1Games * 400 + p1Pts * 40), lives: 1, level: 1,
        state, mode, difficulty, bestOf, server, p1Pts, p2Pts, p1Games, p2Games, winner,
        shotsFired, rally, spinX, spinY, vel: [vx, vy, vz], botX: p2.position.x, botTargetX, botLastPace, server, lastHitter, bounces: bounceCountOnSide, ball: [bx, by, bz], bullets: 0, player: p1.position.toArray(), elapsed,
      };
    },
  };
}

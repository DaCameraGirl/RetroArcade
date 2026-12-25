import * as THREE from 'three';
import { Input } from '../core/input.js';
import { Audio } from '../core/audio.js';
import { Save } from '../core/save.js';
import { Fx, glowSprite } from '../core/fx.js';
import { pbr, canvasTexture, disposeTree } from '../core/assets.js';
import { avatarBone, avatarArm, poseAvatarFingers, EQUIPMENT_GRIPS, loadCustomAvatar } from '../lobby/avatar.js';
import { PINBALL_MACHINES, machineLayout } from './pinball_themes.js';

const clamp = THREE.MathUtils.clamp;

function closestPointOnSegment(px, pz, ax, az, bx, bz) {
  const abx = bx - ax, abz = bz - az;
  const lenSq = abx * abx + abz * abz || 1;
  const t = clamp(((px - ax) * abx + (pz - az) * abz) / lenSq, 0, 1);
  return { x: ax + abx * t, z: az + abz * t, t };
}

// Flipper solenoid and contact tuning. The flipper swings at a fixed angular
// speed (like a real coil) instead of easing, and the ball reflects off the
// flipper's moving surface so shot strength depends on where it is struck.
const FLIP_UP_SPEED = 31;      // rad/s while the coil is energised
const FLIP_DOWN_SPEED = 19;    // rad/s return spring
const FLIP_REST = 0.42, FLIP_UP = 0.52;
const FLIP_RESTITUTION = 0.42; // rubber
const MAX_BALL_SPEED = 19;

export function createCosmicPinball(ctx) {
  const id = 'cosmic-pinball';
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#0c1220');
  scene.fog = new THREE.Fog('#0c1220', 16, 34);
  scene.add(new THREE.HemisphereLight(0xdfe8ff, 0x1b1d2a, 1.05));
  const key = new THREE.DirectionalLight(0xfff3e2, 1.7);
  key.position.set(2.5, 11, 4.5);
  scene.add(key);
  const rim = new THREE.DirectionalLight(0x7fb4ff, .9);
  rim.position.set(-6, 4, -6);
  scene.add(rim);
  scene.environment = ctx.renderer.envMap || null;
  scene.environmentIntensity = .22;

  const camera = new THREE.PerspectiveCamera(46, innerWidth / innerHeight, 0.1, 60);
  camera.userData.customFit = true;
  function layoutCamera(width = innerWidth, height = innerHeight) {
    camera.aspect = width / height;
    if (camera.aspect < 0.75) {
      camera.position.set(0, 14.3, 1.8);
      camera.lookAt(0, 0, 0.3);
    } else {
      camera.position.set(0, 8.4, 6.6);
      camera.lookAt(0, 0, 0.35);
    }
    camera.updateProjectionMatrix();
  }
  layoutCamera();
  const removeResizeListener = ctx.renderer.onResize?.(layoutCamera);

  const W = 4.6, D = 8.0, BR = 0.15;
  const PLAY_RIGHT = 1.85; // Divider between main field and plunger lane (1.85..2.30)

  // ---------------------------------------------------------------- cabinet
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(24, 26), pbr('carpet', { color: 0x262a3a, repeat: 4, roughness: 0.92 }));
  floor.rotation.x = -Math.PI / 2; floor.position.y = -1.15; scene.add(floor);
  const lacquer = new THREE.MeshStandardMaterial({ color: 0x101219, roughness: .42, metalness: .15, envMapIntensity: .35 });
  const chrome = new THREE.MeshStandardMaterial({ color: 0xd9dee6, metalness: 1, roughness: .16 });
  const darkChrome = new THREE.MeshStandardMaterial({ color: 0x4b515c, metalness: .9, roughness: .34, envMapIntensity: .6 });
  const cabinet = new THREE.Mesh(new THREE.BoxGeometry(W + 0.65, 0.95, D + 0.65), lacquer);
  cabinet.position.y = -0.62; scene.add(cabinet);
  // Side art stripe on the lacquer body
  const sideArt = canvasTexture(1024, 128, (g, w, h) => {
    const grad = g.createLinearGradient(0, 0, w, 0);
    grad.addColorStop(0, '#1c2b5c'); grad.addColorStop(.5, '#5b3a9a'); grad.addColorStop(1, '#1e6f86');
    g.fillStyle = grad; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(255,255,255,.75)';
    for (let i = 0; i < 90; i++) { g.beginPath(); g.arc((i * 113.7) % w, (i * 41.3) % h, i % 6 ? .9 : 1.8, 0, Math.PI * 2); g.fill(); }
    g.font = 'bold italic 74px Georgia, serif'; g.fillStyle = '#f4d58d'; g.textAlign = 'center';
    g.fillText('COSMIC', w * .5, h * .74);
  });
  for (const side of [-1, 1]) {
    const art = new THREE.Mesh(new THREE.PlaneGeometry(D + .5, .62), new THREE.MeshStandardMaterial({ map: sideArt, roughness: .4 }));
    art.position.set(side * (W / 2 + .33), -.6, 0);
    art.rotation.y = side * Math.PI / 2;
    scene.add(art);
  }
  // Lockdown bar
  const lockdown = new THREE.Mesh(new THREE.BoxGeometry(W + .7, .1, .3), darkChrome);
  lockdown.position.set(0, .3, D / 2 + .3); scene.add(lockdown);
  // 4 sculpted chrome cabinet legs with rubber leveling feet resting on the floor (y = -1.15)
  const footMat = new THREE.MeshStandardMaterial({ color: 0x181a20, roughness: .82 });
  for (const lx of [-(W / 2 + .28), W / 2 + .28]) {
    for (const lz of [-(D / 2 + .18), D / 2 + .18]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(.065, .05, .86, 12), chrome);
      leg.position.set(lx, -.72, lz); scene.add(leg);
      const foot = new THREE.Mesh(new THREE.CylinderGeometry(.09, .105, .06, 12), footMat);
      foot.position.set(lx, -1.12, lz); scene.add(foot);
      const bracket = new THREE.Mesh(new THREE.BoxGeometry(.14, .16, .14), darkChrome);
      bracket.position.set(lx, -.34, lz); scene.add(bracket);
    }
  }
  // Raised chrome side-rail trim strips along the cabinet top edge
  for (const sx of [-(W / 2 + .24), W / 2 + .24]) {
    const railTrim = new THREE.Mesh(new THREE.BoxGeometry(.055, .045, D + .56), chrome);
    railTrim.position.set(sx, .305, 0); scene.add(railTrim);
  }
  // Front coin-door bezel with twin glowing amber coin-return buttons & key lock plate
  const coinDoor = new THREE.Group();
  coinDoor.position.set(0, -.64, D / 2 + .335);
  coinDoor.add(new THREE.Mesh(new THREE.BoxGeometry(1.18, .66, .04), darkChrome));
  const amberBtn = new THREE.MeshStandardMaterial({ color: 0xffb84a, emissive: 0xd87c18, emissiveIntensity: .85, roughness: .2 });
  for (const bx of [-.24, .24]) {
    const slot = new THREE.Mesh(new THREE.BoxGeometry(.14, .18, .025), amberBtn);
    slot.position.set(bx, .06, .028); coinDoor.add(slot);
  }
  const keyLock = new THREE.Mesh(new THREE.CylinderGeometry(.032, .032, .03, 12), chrome);
  keyLock.rotation.x = Math.PI / 2; keyLock.position.set(0, -.12, .03); coinDoor.add(keyLock);
  scene.add(coinDoor);
  // Subtle angled tempered glass sheet over the playfield catching specular highlights
  const playGlass = new THREE.Mesh(
    new THREE.PlaneGeometry(W + .16, D + .14),
    new THREE.MeshPhysicalMaterial({ color: 0xdceeff, transparent: true, opacity: .055, roughness: .05, metalness: .1, clearcoat: 1, depthWrite: false, envMapIntensity: 1.4 })
  );
  playGlass.rotation.x = -Math.PI / 2;
  playGlass.position.set(0, .285, 0);
  scene.add(playGlass);

  // ---------------------------------------------------------------- playfield art
  const playfieldArt = canvasTexture(1024, 2048, (g, w, h) => {
    const space = g.createLinearGradient(0, 0, 0, h);
    space.addColorStop(0, '#050b1f'); space.addColorStop(.45, '#132252'); space.addColorStop(.8, '#1d1440'); space.addColorStop(1, '#0a0a18');
    g.fillStyle = space; g.fillRect(0, 0, w, h);
    for (const [x, y, r, c] of [[.3, .32, 420, 'rgba(70,120,255,.28)'], [.72, .55, 380, 'rgba(160,70,220,.25)'], [.45, .75, 300, 'rgba(40,200,210,.16)']]) {
      const neb = g.createRadialGradient(w * x, h * y, 4, w * x, h * y, r);
      neb.addColorStop(0, c); neb.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = neb; g.fillRect(0, 0, w, h);
    }
    for (let i = 0; i < 900; i++) {
      const x = (i * 137.508 + 41) % w, y = (i * 79.137 + 113) % h;
      g.fillStyle = i % 9 === 0 ? '#ffe9be' : '#bcd3ff';
      g.globalAlpha = i % 7 === 0 ? .9 : .42;
      g.beginPath(); g.arc(x, y, i % 11 === 0 ? 2.2 : 1, 0, Math.PI * 2); g.fill();
    }
    g.globalAlpha = .5;
    g.strokeStyle = '#e8c27a'; g.lineWidth = 3;
    for (const [rx, ry] of [[360, 560], [250, 400], [140, 230]]) {
      g.beginPath(); g.ellipse(w * .46, h * .4, rx, ry, -.24, 0, Math.PI * 2); g.stroke();
    }
    g.globalAlpha = 1;
    const planet = g.createRadialGradient(w * .74, h * .55, 6, w * .74, h * .55, 110);
    planet.addColorStop(0, '#ffe7c2'); planet.addColorStop(.55, '#d98b5d'); planet.addColorStop(1, '#3a2453');
    g.fillStyle = planet; g.beginPath(); g.arc(w * .74, h * .55, 110, 0, Math.PI * 2); g.fill();
    g.strokeStyle = 'rgba(255,226,170,.75)'; g.lineWidth = 6;
    g.beginPath(); g.ellipse(w * .74, h * .55, 190, 38, -.35, 0, Math.PI * 2); g.stroke();
    // Apron / inlane art band
    const apron = g.createLinearGradient(0, h * .86, 0, h);
    apron.addColorStop(0, 'rgba(10,12,26,0)'); apron.addColorStop(1, '#0b0d1c');
    g.fillStyle = apron; g.fillRect(0, h * .86, w, h * .14);
    g.font = 'bold italic 92px Georgia, serif'; g.textAlign = 'center';
    g.fillStyle = 'rgba(244,213,141,.82)';
    g.fillText('COSMIC', w * .44, h * .69);
    g.font = '34px Georgia, serif'; g.fillStyle = 'rgba(200,220,255,.7)';
    g.fillText('— GRAND TOURNAMENT TABLE —', w * .44, h * .715);
    // White lane lines around rollovers
    g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 4;
    for (const x of [.3, .43, .56, .69]) { g.beginPath(); g.moveTo(w * x, h * .07); g.lineTo(w * x, h * .14); g.stroke(); }
  });
  playfieldArt.anisotropy = 8;
  const board = new THREE.Mesh(
    new THREE.BoxGeometry(W, 0.2, D),
    new THREE.MeshStandardMaterial({ map: playfieldArt, roughness: 0.42, metalness: 0.0, envMapIntensity: .25 })
  );
  board.position.y = -0.1;
  scene.add(board);

  // Lit playfield inserts. Each insert is a translucent lens whose glow is
  // driven by game state, so the table itself shows the player what to shoot.
  const inserts = [];
  function insert(x, z, color, { shape = 'circle', size = .12, rot = 0 } = {}) {
    let geo;
    if (shape === 'arrow') {
      const s = new THREE.Shape();
      s.moveTo(0, size * 1.6); s.lineTo(size, -size * .6); s.lineTo(0, -size * .1); s.lineTo(-size, -size * .6); s.closePath();
      geo = new THREE.ShapeGeometry(s);
    } else if (shape === 'star') {
      const s = new THREE.Shape();
      for (let i = 0; i < 10; i++) { const r = i % 2 ? size * .45 : size, a = i / 10 * Math.PI * 2 + Math.PI / 2; i ? s.lineTo(Math.cos(a) * r, Math.sin(a) * r) : s.moveTo(Math.cos(a) * r, Math.sin(a) * r); }
      geo = new THREE.ShapeGeometry(s);
    } else geo = new THREE.CircleGeometry(size, 24);
    const mat = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: .08, roughness: .25, transparent: true, opacity: .92 });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.rotation.x = -Math.PI / 2; mesh.rotation.z = rot;
    mesh.position.set(x, .004, z);
    scene.add(mesh);
    const entry = { mesh, mat, on: false, blink: false };
    inserts.push(entry);
    return entry;
  }

  const railMat = lacquer;
  const guideMat = darkChrome;
  const brass = new THREE.MeshStandardMaterial({ color: 0xd8b26a, metalness: .9, roughness: .22 });
  const rubber = new THREE.MeshStandardMaterial({ color: 0xf2f0ea, roughness: .62 });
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
    const trackMat = new THREE.MeshPhysicalMaterial({ color: 0xbfe4ff, transparent: true, opacity: .2,
      roughness: .08, metalness: .1, transmission: 0, clearcoat: 1, depthWrite: false, side: THREE.DoubleSide });
    for (const rail of rails) scene.add(new THREE.Mesh(new THREE.TubeGeometry(rail, 65, .025, 10), chrome));
    const channel = new THREE.Mesh(new THREE.TubeGeometry(curve, 65, .22, 16), trackMat);
    scene.add(channel);
    for (const fraction of [.17, .35, .58, .8]) {
      const point = curve.getPointAt(fraction);
      const tangent = curve.getTangentAt(fraction);
      const band = new THREE.Mesh(new THREE.TorusGeometry(.226, .022, 8, 22), brass);
      band.position.copy(point);
      band.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), tangent);
      scene.add(band);
    }
    const arrow = insert(route.x, route.z + .55, route.stage === 1 ? 0x46e0ff : 0xff6ad5, { shape: 'arrow', size: .16 });
    return { ...route, curve, length: curve.getLength(), arrow };
  });

  // ---------------------------------------------------------------- backbox
  const backbox = new THREE.Group();
  backbox.position.set(0, 0, -4.32);
  scene.add(backbox);
  const backShell = new THREE.Mesh(new THREE.BoxGeometry(W + .6, 2.5, .5), lacquer);
  backShell.position.set(0, 1.25, -.1); backbox.add(backShell);
  const translite = canvasTexture(1024, 420, (g, w, h) => {
    const sky = g.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#071033'); sky.addColorStop(1, '#2a1650');
    g.fillStyle = sky; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(220,230,255,${i % 5 ? .4 : .95})`; g.fillRect((i * 97.3) % w, (i * 53.9) % h, i % 9 ? 1.5 : 3, i % 9 ? 1.5 : 3); }
    const sun = g.createRadialGradient(w * .78, h * .62, 10, w * .78, h * .62, 170);
    sun.addColorStop(0, '#ffe9b8'); sun.addColorStop(.5, '#e0884f'); sun.addColorStop(1, 'rgba(60,20,80,0)');
    g.fillStyle = sun; g.beginPath(); g.arc(w * .78, h * .62, 170, 0, Math.PI * 2); g.fill();
    // Comet trail
    const trail = g.createLinearGradient(w * .05, h * .15, w * .42, h * .52);
    trail.addColorStop(0, 'rgba(120,220,255,0)'); trail.addColorStop(1, 'rgba(200,245,255,.95)');
    g.strokeStyle = trail; g.lineWidth = 16; g.lineCap = 'round';
    g.beginPath(); g.moveTo(w * .05, h * .15); g.lineTo(w * .42, h * .52); g.stroke();
    g.fillStyle = '#ffffff'; g.beginPath(); g.arc(w * .42, h * .52, 13, 0, Math.PI * 2); g.fill();
    g.font = 'bold italic 118px Georgia, serif'; g.textAlign = 'center';
    g.lineWidth = 10; g.strokeStyle = '#1a0f33'; g.strokeText('COSMIC', w * .42, h * .42);
    const gold = g.createLinearGradient(0, h * .2, 0, h * .45);
    gold.addColorStop(0, '#fff1c1'); gold.addColorStop(1, '#d59a3a');
    g.fillStyle = gold; g.fillText('COSMIC', w * .42, h * .42);
    g.font = 'bold 56px Georgia, serif'; g.fillStyle = '#cfe2ff'; g.fillText('P I N B A L L', w * .42, h * .6);
  });
  const transliteMesh = new THREE.Mesh(new THREE.PlaneGeometry(W + .3, 1.42), new THREE.MeshStandardMaterial({ map: translite, emissive: 0xffffff, emissiveMap: translite, emissiveIntensity: .55, roughness: .35 }));
  transliteMesh.position.set(0, 1.72, .16); backbox.add(transliteMesh);
  // Dot-matrix display
  const dmdCanvas = document.createElement('canvas');
  dmdCanvas.width = 512; dmdCanvas.height = 128;
  const dmd = dmdCanvas.getContext('2d');
  const scoreTexture = new THREE.CanvasTexture(dmdCanvas);
  scoreTexture.colorSpace = THREE.SRGBColorSpace;
  const dmdBezel = new THREE.Mesh(new THREE.BoxGeometry(3.3, .92, .06), darkChrome);
  dmdBezel.position.set(0, .54, .16); backbox.add(dmdBezel);
  // Backbox chrome surround & twin brass speaker grilles flanking the DMD
  for (const bx of [-2.08, 2.08]) {
    const grille = new THREE.Mesh(new THREE.CylinderGeometry(.32, .32, .05, 20), brass);
    grille.rotation.x = Math.PI / 2; grille.position.set(bx, .54, .165); backbox.add(grille);
    const cone = new THREE.Mesh(new THREE.CylinderGeometry(.22, .22, .055, 16), footMat);
    cone.rotation.x = Math.PI / 2; cone.position.set(bx, .54, .17); backbox.add(cone);
  }
  const backTrim = new THREE.Mesh(new THREE.BoxGeometry(W + .66, .08, .56), chrome);
  backTrim.position.set(0, 2.52, -.1); backbox.add(backTrim);
  const scoreScreen = new THREE.Mesh(new THREE.PlaneGeometry(3.12, .78), new THREE.MeshBasicMaterial({ map: scoreTexture, toneMapped: false }));
  scoreScreen.position.set(0, .54, .195); backbox.add(scoreScreen);
  const dotMask = (() => {
    const c = document.createElement('canvas'); c.width = 4; c.height = 4;
    const g = c.getContext('2d'); g.fillStyle = 'rgba(0,0,0,.62)'; g.fillRect(0, 0, 4, 4);
    g.clearRect(.5, .5, 3, 3);
    return dmd.createPattern(c, 'repeat');
  })();

  // ---------------------------------------------------------------- walls
  for (const [x, z, rw, rd] of [
    [-W / 2 - 0.12, 0, 0.24, D + 0.4],
    [W / 2 + 0.12, 0, 0.24, D + 0.4],
    [0, -D / 2 - 0.12, W + 0.48, 0.24],
    [0, D / 2 + 0.12, W + 0.48, 0.24],
  ]) {
    const r = new THREE.Mesh(new THREE.BoxGeometry(rw, 0.36, rd), railMat);
    r.position.set(x, 0.08, z);
    scene.add(r);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(rw + .02, .04, rd + .02), darkChrome);
    cap.position.set(x, .28, z);
    scene.add(cap);
  }

  // Plunger lane divider wall (stops at z = -1.9 so launched ball enters top arch)
  const divWall = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.26, 5.8), chrome);
  divWall.position.set(PLAY_RIGHT, 0.08, 1.0);
  scene.add(divWall);

  const WALL_SEGS = [
    // Upper arch (from plunger lane around top)
    { ax: 2.28, az: -2.4, bx: 1.95, bz: -3.55, bounce: 0.85 },
    { ax: 1.95, az: -3.55, bx: 1.15, bz: -3.95, bounce: 0.85 },
    { ax: -2.28, az: -2.6, bx: -1.75, bz: -3.75, bounce: 0.85 },
    { ax: -1.75, az: -3.75, bx: -1.0, bz: -3.95, bounce: 0.85 },
    // Inlane guides funneling balls onto the flippers
    { ax: -2.26, az: 1.95, bx: -1.16, bz: 2.75, bounce: 0.55 },
    { ax: 1.78, az: 1.95, bx: 1.02, bz: 2.75, bounce: 0.55 },
    // Slingshots above the flippers
    { ax: -1.75, az: 1.25, bx: -1.25, bz: 2.05, bounce: 1.25, sling: true },
    { ax: 1.45, az: 1.25, bx: 1.05, bz: 2.05, bounce: 1.25, sling: true },
  ];
  const slings = [];
  for (const s of WALL_SEGS) {
    const len = Math.hypot(s.bx - s.ax, s.bz - s.az);
    const angle = Math.atan2(s.bx - s.ax, s.bz - s.az);
    if (s.sling) {
      // Triangular slingshot body with a white rubber band on the kicking face.
      const inward = s.ax < 0 ? -1 : 1;
      const shape = new THREE.Shape();
      shape.moveTo(s.ax, -s.az); shape.lineTo(s.bx, -s.bz); shape.lineTo(s.ax + inward * .02, -s.bz + .05); shape.closePath();
      const body = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: .2, bevelEnabled: false }), new THREE.MeshPhysicalMaterial({ color: 0x2c3c7c, roughness: .2, clearcoat: 1, emissive: 0x1a2a6a, emissiveIntensity: .3 }));
      body.rotation.x = -Math.PI / 2;
      scene.add(body);
      const band = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.17, len), rubber);
      band.position.set((s.ax + s.bx) * 0.5, 0.1, (s.az + s.bz) * 0.5);
      band.rotation.y = angle;
      scene.add(band);
      const lamp = insert((s.ax + s.bx) * .5 + inward * .18, (s.az + s.bz) * .5 + .08, 0xffd75a, { size: .07 });
      slings.push({ seg: s, band, lamp, kick: 0, base: band.position.clone(), nx: -inward });
    } else {
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.24, len), guideMat);
      m.position.set((s.ax + s.bx) * 0.5, 0.1, (s.az + s.bz) * 0.5);
      m.rotation.y = angle;
      scene.add(m);
    }
    // Rubber-ringed posts at each wall end
    for (const [px, pz] of [[s.ax, s.az], [s.bx, s.bz]]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(.035, .035, .26, 10), chrome);
      post.position.set(px, .13, pz); scene.add(post);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(.06, .022, 8, 18), rubber);
      ring.rotation.x = Math.PI / 2; ring.position.set(px, .12, pz); scene.add(ring);
    }
  }

  // ---------------------------------------------------------------- pop bumpers
  const bumpers = [
    { x: -0.15, z: -2.05, r: 0.36, pts: 250, col: 0x8fb3d9 },
    { x: -1.10, z: -1.25, r: 0.32, pts: 200, col: 0xc48b9f },
    { x: 0.85,  z: -1.25, r: 0.32, pts: 200, col: 0xd8bd72 },
    { x: -0.15, z: -0.35, r: 0.28, pts: 300, col: 0x6fae8c },
  ].map(b => {
    const m = new THREE.Group();
    m.position.set(b.x, 0, b.z);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(b.r * 1.02, b.r * 1.08, .05, 28), new THREE.MeshStandardMaterial({ color: 0x0d0f16, roughness: .5 }));
    base.position.y = .025;
    const skirt = new THREE.Mesh(new THREE.CylinderGeometry(b.r * .9, b.r * 1.0, .07, 28), chrome);
    skirt.position.y = .085;
    const lamp = new THREE.Mesh(new THREE.CylinderGeometry(b.r * .72, b.r * .74, .14, 28),
      new THREE.MeshPhysicalMaterial({ color: b.col, emissive: b.col, emissiveIntensity: .25, roughness: .2, transmission: 0, clearcoat: 1 }));
    lamp.position.y = .19;
    const capProfile = [[0, .33], [.63, .33], [.84, .30], [1, .26], [.99, .24], [.64, .24]];
    const cap = new THREE.Mesh(new THREE.LatheGeometry(capProfile.map(([radius, y]) => new THREE.Vector2(radius * b.r, y)), 32),
      new THREE.MeshPhysicalMaterial({ color: 0xf6f2ea, roughness: .25, clearcoat: 1 }));
    const star = new THREE.Mesh(new THREE.CircleGeometry(b.r * .42, 5), new THREE.MeshBasicMaterial({ color: b.col, toneMapped: false }));
    star.rotation.x = -Math.PI / 2; star.position.y = .335;
    m.add(base, skirt, lamp, cap, star);
    const glow = glowSprite('#' + new THREE.Color(b.col).getHexString(), b.r * 3.4, .0);
    glow.position.y = .25; m.add(glow);
    scene.add(m);
    return { ...b, group: m, lamp, glow, skirt, flash: 0 };
  });

  // ---------------------------------------------------------------- top rollovers
  const rolloverColors = [0x46e0ff, 0xffd75a, 0xff6ad5];
  for (const x of [-1.05, -.45, .15, .75]) {
    const guide = new THREE.Mesh(new THREE.BoxGeometry(.06, .2, .55), chrome);
    guide.position.set(x, .1, -3.15); scene.add(guide);
  }
  const rollovers = [-0.75, -0.15, 0.45].map((x, i) => {
    const lamp = insert(x, -3.15, rolloverColors[i], { shape: 'star', size: .15 });
    const wire = new THREE.Mesh(new THREE.TorusGeometry(.08, .008, 6, 16, Math.PI), chrome);
    wire.position.set(x, .0, -2.95); wire.rotation.y = Math.PI / 2; scene.add(wire);
    return { x, z: -3.15, lit: false, lamp, mesh: lamp.mesh };
  });

  // ---------------------------------------------------------------- drop targets
  const targetFace = canvasTexture(128, 256, (g, w, h) => {
    const grad = g.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#ffe37a'); grad.addColorStop(1, '#f39a2c');
    g.fillStyle = grad; g.fillRect(0, 0, w, h);
    g.fillStyle = '#1a1030';
    g.beginPath();
    for (let i = 0; i < 10; i++) { const r = i % 2 ? 18 : 42, a = i / 10 * Math.PI * 2 - Math.PI / 2; g.lineTo(w / 2 + Math.cos(a) * r, h / 2 + Math.sin(a) * r); }
    g.fill();
    g.strokeStyle = '#1a1030'; g.lineWidth = 8; g.strokeRect(4, 4, w - 8, h - 8);
  });
  const targetMat = new THREE.MeshStandardMaterial({ map: targetFace, roughness: .35 });
  const dropTargets = [-0.4, 0.15, 0.7].map(z => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.28, 0.36), [targetMat, targetMat, darkChrome, darkChrome, darkChrome, darkChrome]);
    m.position.set(-2.12, 0.14, z);
    scene.add(m);
    const lamp = insert(-1.86, z, 0xff9a3c, { size: .06 });
    return { x: -2.12, z, up: true, mesh: m, lamp, drop: 0 };
  });

  // ---------------------------------------------------------------- objective inserts
  const ladder = Array.from({ length: 10 }, (_, i) => insert(-0.15 + (i - 4.5) * .2, .55, 0x6fae8c, { size: .06 }));
  const bonusX = [2, 3, 4, 5].map((n, i) => insert(-.6 + i * .3, 1.0, 0xffd75a, { size: .085 }));
  const jackpotLamp = insert(-.15, -1.25, 0xff3d6e, { shape: 'star', size: .2 });
  const extraBallLamp = insert(-.15, 1.4, 0xff9a3c, { size: .11 });
  const shootAgainLamp = insert(-.07, 3.55, 0xff4040, { size: .1 });
  const skillLamp = insert(2.06, 1.6, 0x46e0ff, { shape: 'arrow', size: .12 });

  // ---------------------------------------------------------------- flippers
  const FLIP_LEN = 1.02;
  const FLIP_R_BASE = 0.13, FLIP_R_TIP = 0.065;
  const flipperRadius = t => FLIP_R_BASE + (FLIP_R_TIP - FLIP_R_BASE) * t;
  function flipperGeometry(radiusAdd, height) {
    const s = new THREE.Shape();
    const rb = FLIP_R_BASE + radiusAdd, rt = FLIP_R_TIP + radiusAdd;
    const L = FLIP_LEN - FLIP_R_TIP;
    const ang = Math.asin((rb - rt) / L);
    s.absarc(0, 0, rb, Math.PI / 2 + ang, Math.PI * 1.5 - ang, false);
    s.absarc(L, 0, rt, -Math.PI / 2 - ang, Math.PI / 2 + ang, false);
    s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth: height, bevelEnabled: true, bevelSize: .012, bevelThickness: .012, bevelSegments: 2, curveSegments: 14 });
    g.rotateX(-Math.PI / 2);
    g.translate(0, -height / 2, 0);
    return g;
  }
  const flipBody = flipperGeometry(-.012, .12);
  const flipRubber = flipperGeometry(.012, .06);
  const flipMat = new THREE.MeshPhysicalMaterial({ color: 0xf8f6f0, roughness: 0.22, clearcoat: 1 });
  const flipRubberMat = new THREE.MeshStandardMaterial({ color: 0xd42e48, roughness: .7 });
  function buildFlipper(x, mirror) {
    const group = new THREE.Group();
    group.position.set(x, 0.1, 2.75);
    const holder = new THREE.Group();
    if (mirror) holder.scale.x = -1;
    holder.add(new THREE.Mesh(flipBody, flipMat), new THREE.Mesh(flipRubber, flipRubberMat));
    const pivotCap = new THREE.Mesh(new THREE.CylinderGeometry(.05, .05, .15, 12), chrome);
    holder.add(pivotCap);
    group.add(holder);
    scene.add(group);
    return group;
  }
  const flipL = buildFlipper(-1.16, false);
  const flipR = buildFlipper(1.02, true);

  // ---------------------------------------------------------------- plunger
  const plungerMesh = new THREE.Group();
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.75, 12), chrome);
  rod.rotation.x = Math.PI / 2; plungerMesh.add(rod);
  const tipCap = new THREE.Mesh(new THREE.CylinderGeometry(.11, .11, .06, 16), new THREE.MeshStandardMaterial({ color: 0x20232c, roughness: .6 }));
  tipCap.rotation.x = Math.PI / 2; tipCap.position.z = -.38; plungerMesh.add(tipCap);
  const knob = new THREE.Mesh(new THREE.SphereGeometry(.13, 18, 12), new THREE.MeshPhysicalMaterial({ color: 0x2747c9, roughness: .1, clearcoat: 1, transmission: 0 }));
  knob.position.z = .5; plungerMesh.add(knob);
  const springPts = [];
  for (let i = 0; i <= 120; i++) { const a = i / 120 * Math.PI * 2 * 9; springPts.push(new THREE.Vector3(Math.cos(a) * .075, Math.sin(a) * .075, -.3 + i / 120 * .55)); }
  const spring = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(springPts), 240, .012, 6), chrome);
  plungerMesh.add(spring);
  plungerMesh.position.set(2.06, 0.12, 3.55);
  scene.add(plungerMesh);

  // ---------------------------------------------------------------- ball
  const ballMesh = new THREE.Mesh(
    new THREE.SphereGeometry(BR, 30, 24),
    new THREE.MeshPhysicalMaterial({ color: 0xeef2f7, metalness: 1, roughness: 0.05, clearcoat: 1 })
  );
  scene.add(ballMesh);
  const shadowTex = canvasTexture(64, 64, (g, w, h) => {
    const grad = g.createRadialGradient(w / 2, h / 2, 2, w / 2, h / 2, w / 2);
    grad.addColorStop(0, 'rgba(0,0,0,.6)'); grad.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grad; g.fillRect(0, 0, w, h);
  });
  const shadowMat = new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false });
  const shadowGeo = new THREE.PlaneGeometry(BR * 3, BR * 3);
  function makeShadow() {
    const s = new THREE.Mesh(shadowGeo, shadowMat);
    s.rotation.x = -Math.PI / 2; s.renderOrder = 1;
    scene.add(s);
    return s;
  }

  const ui = document.createElement('div');
  ui.className = 'game-bottom-bar';
  ui.style.cssText = 'position:fixed;bottom:14px;left:50%;transform:translateX(-50%);width:min(380px,calc(100vw - 24px));background:rgba(12,16,30,.92);border:1px solid #4f6fb8;border-radius:10px;padding:6px 12px;font-family:monospace;font-size:12px;color:#e8eeff;pointer-events:none;z-index:26;text-align:center;white-space:pre-line';
  document.body.appendChild(ui);

  // Miniature 3D centerpiece sculpture mounted above the upper arch + live playfield pulse light
  const centerpieceMount = new THREE.Group();
  centerpieceMount.position.set(0, .72, -3.55);
  scene.add(centerpieceMount);
  const pulseLight = new THREE.PointLight(0x8fb3d9, 0, 7.5, 1.8);
  pulseLight.position.set(0, .9, -1.2);
  scene.add(pulseLight);

  function buildSculpture(type, accentHex, altHex) {
    const g = new THREE.Group();
    const mA = new THREE.MeshPhysicalMaterial({ color: accentHex, emissive: accentHex, emissiveIntensity: .38, roughness: .18, metalness: .35, clearcoat: 1 });
    const mB = new THREE.MeshStandardMaterial({ color: altHex, metalness: .88, roughness: .22 });
    const ped = new THREE.Mesh(new THREE.CylinderGeometry(.26, .34, .12, 16), darkChrome);
    ped.position.y = -.26; g.add(ped);
    if (type === 'pyramid') {
      const p = new THREE.Mesh(new THREE.ConeGeometry(.32, .56, 4), mA); p.position.y = .08; p.rotation.y = Math.PI / 4; g.add(p);
      const r = new THREE.Mesh(new THREE.TorusGeometry(.36, .022, 8, 24), mB); r.rotation.x = Math.PI / 2; r.position.y = .04; g.add(r);
    } else if (type === 'trident') {
      g.add(new THREE.Mesh(new THREE.CylinderGeometry(.024, .028, .66, 10), mB));
      const bar = new THREE.Mesh(new THREE.BoxGeometry(.42, .04, .04), mB); bar.position.y = .22; g.add(bar);
      for (const sx of [-1, 0, 1]) { const c = new THREE.Mesh(new THREE.ConeGeometry(.032, sx ? .18 : .26, 6), mA); c.position.set(sx * .19, sx ? .31 : .38, 0); g.add(c); }
    } else if (type === 'crown') {
      g.add(new THREE.Mesh(new THREE.CylinderGeometry(.28, .22, .22, 12, 1, true), mB));
      for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; const sp = new THREE.Mesh(new THREE.ConeGeometry(.045, .18, 5), mB); sp.position.set(Math.cos(a) * .25, .18, Math.sin(a) * .25); g.add(sp); }
      g.add(new THREE.Mesh(new THREE.SphereGeometry(.12, 16, 12), mA));
    } else if (type === 'volcano') {
      const cone = new THREE.Mesh(new THREE.CylinderGeometry(.14, .34, .44, 10), footMat); cone.position.y = 0; g.add(cone);
      const magma = new THREE.Mesh(new THREE.OctahedronGeometry(.14, 0), mA); magma.position.y = .32; g.add(magma);
    } else if (type === 'glacier') {
      g.add(new THREE.Mesh(new THREE.ConeGeometry(.14, .64, 6), mA));
      for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; const s = new THREE.Mesh(new THREE.ConeGeometry(.08, .38, 5), mA); s.position.set(Math.cos(a) * .18, -.08, Math.sin(a) * .18); s.rotation.z = -Math.cos(a) * .35; g.add(s); }
    } else if (type === 'lighthouse') {
      g.add(new THREE.Mesh(new THREE.CylinderGeometry(.11, .18, .54, 12), mB));
      const dome = new THREE.Mesh(new THREE.ConeGeometry(.13, .12, 10), footMat); dome.position.y = .45; g.add(dome);
      const beacon = new THREE.Mesh(new THREE.SphereGeometry(.10, 14, 10), mA); beacon.position.y = .34; g.add(beacon);
    } else if (type === 'dragon') {
      const orb = new THREE.Mesh(new THREE.SphereGeometry(.16, 18, 14), mA); orb.position.y = .1; g.add(orb);
      const coil = new THREE.Mesh(new THREE.TorusGeometry(.27, .042, 10, 28, Math.PI * 1.65), mB); coil.rotation.set(.8, .4, 0); coil.position.y = .1; g.add(coil);
      const crest = new THREE.Mesh(new THREE.ConeGeometry(.07, .24, 5), mB); crest.position.set(.21, .28, 0); crest.rotation.z = -.5; g.add(crest);
    } else if (type === 'lotus') {
      g.add(new THREE.Mesh(new THREE.SphereGeometry(.09, 14, 10), mB));
      for (let i = 0; i < 6; i++) {
        const a = i / 6 * Math.PI * 2;
        const petal = new THREE.Mesh(new THREE.ConeGeometry(.08, .28, 4), mA);
        petal.position.set(Math.cos(a) * .17, .08, Math.sin(a) * .17);
        petal.rotation.set(Math.sin(a) * .75, 0, -Math.cos(a) * .75); g.add(petal);
      }
    } else if (type === 'clockwork') {
      const rim = new THREE.Mesh(new THREE.TorusGeometry(.26, .035, 8, 24), mB); rim.position.y = .12; g.add(rim);
      for (let i = 0; i < 8; i++) {
        const a = i / 8 * Math.PI * 2;
        const tooth = new THREE.Mesh(new THREE.BoxGeometry(.055, .10, .045), mB);
        tooth.position.set(Math.cos(a) * .31, .12 + Math.sin(a) * .31, 0); tooth.rotation.z = a; g.add(tooth);
      }
      const core = new THREE.Mesh(new THREE.CylinderGeometry(.08, .08, .07, 12), mA); core.rotation.x = Math.PI / 2; core.position.y = .12; g.add(core);
    } else if (type === 'anchor') {
      const shank = new THREE.Mesh(new THREE.CylinderGeometry(.03, .035, .56, 10), mB); shank.position.y = .08; g.add(shank);
      const stock = new THREE.Mesh(new THREE.BoxGeometry(.34, .045, .045), mB); stock.position.y = .26; g.add(stock);
      const fluke = new THREE.Mesh(new THREE.TorusGeometry(.22, .032, 8, 20, Math.PI), mA); fluke.rotation.z = Math.PI; fluke.position.y = .02; g.add(fluke);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(.065, .016, 6, 16), mB); ring.position.y = .39; g.add(ring);
    } else if (type === 'compass') {
      const bezel = new THREE.Mesh(new THREE.TorusGeometry(.27, .03, 8, 28), mB); bezel.rotation.x = Math.PI / 2; bezel.position.y = .06; g.add(bezel);
      for (let i = 0; i < 4; i++) {
        const a = i * Math.PI / 2;
        const pt = new THREE.Mesh(new THREE.ConeGeometry(.055, .28, 4), i === 0 ? mA : mB);
        pt.position.set(Math.cos(a) * .16, .08, Math.sin(a) * .16); pt.rotation.set(Math.sin(a) * Math.PI / 2, 0, -Math.cos(a) * Math.PI / 2); g.add(pt);
      }
      const gem = new THREE.Mesh(new THREE.OctahedronGeometry(.09, 0), mA); gem.position.y = .12; g.add(gem);
    } else if (type === 'phoenix') {
      const body = new THREE.Mesh(new THREE.ConeGeometry(.10, .38, 6), mA); body.position.y = .14; g.add(body);
      for (const sx of [-1, 1]) {
        const wing = new THREE.Mesh(new THREE.BoxGeometry(.38, .12, .03), mB);
        wing.position.set(sx * .22, .20, 0); wing.rotation.z = sx * .42; g.add(wing);
      }
    } else if (type === 'chalice') {
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(.035, .10, .28, 12), mB); stem.position.y = -.04; g.add(stem);
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(.22, .09, .26, 16), mB); cup.position.y = .20; g.add(cup);
      const glowOrb = new THREE.Mesh(new THREE.SphereGeometry(.10, 14, 10), mA); glowOrb.position.y = .34; g.add(glowOrb);
    } else if (type === 'aurora') {
      for (let i = -3; i <= 3; i++) {
        const h = .48 - Math.abs(i) * .06;
        const ray = new THREE.Mesh(new THREE.BoxGeometry(.04, h, .03), i % 2 ? mA : mB);
        ray.position.set(Math.sin(i * .28) * h * .38, Math.cos(i * .28) * h * .38 - .06, 0); ray.rotation.z = -i * .28; g.add(ray);
      }
    } else {
      // Cosmic Orrery
      const planet = new THREE.Mesh(new THREE.SphereGeometry(.18, 20, 16), mA); planet.position.y = .1; g.add(planet);
      const r1 = new THREE.Mesh(new THREE.TorusGeometry(.32, .022, 8, 32), mB); r1.rotation.x = .6; r1.position.y = .1; g.add(r1);
      const r2 = new THREE.Mesh(new THREE.TorusGeometry(.25, .016, 8, 28), mA); r2.rotation.y = .9; r2.position.y = .1; g.add(r2);
      const moon = new THREE.Mesh(new THREE.SphereGeometry(.045, 10, 8), mB); moon.position.set(.32, .1, 0); g.add(moon);
    }
    return g;
  }

  let machineIdx = 0;
  let activeMachine = PINBALL_MACHINES[0];
  let sculptureMesh = buildSculpture(activeMachine.sculpture, activeMachine.accent, activeMachine.accentAlt);
  centerpieceMount.add(sculptureMesh);

  function paintMachineCanvas(tex, draw) {
    const g = tex.image.getContext('2d');
    draw(g, tex.image.width, tex.image.height);
    tex.needsUpdate = true;
  }

  function applyMachine(index) {
    machineIdx = ((index % PINBALL_MACHINES.length) + PINBALL_MACHINES.length) % PINBALL_MACHINES.length;
    activeMachine = PINBALL_MACHINES[machineIdx];
    lacquer.color.setHex(activeMachine.lacquer);
    flipRubberMat.color.setHex(activeMachine.rubber);
    pulseLight.color.setHex(activeMachine.accent);
    const layout = machineLayout(machineIdx);
    bumpers.forEach((b, i) => {
      const [lx, lz, , lpts] = layout[i % layout.length];
      b.x = lx; b.z = lz; b.pts = lpts;
      b.group.position.set(b.x, 0, b.z);
      const col = activeMachine.bumperColors[i % activeMachine.bumperColors.length];
      b.col = col;
      b.lamp.material.color.setHex(col);
      b.lamp.material.emissive.setHex(col);
      b.group.children.forEach(c => { if (c.geometry?.type === 'CircleGeometry') c.material.color.setHex(col); });
    });
    paintMachineCanvas(sideArt, (g, w, h) => {
      const grad = g.createLinearGradient(0, 0, w, 0);
      grad.addColorStop(0, activeMachine.sideGrad[0]); grad.addColorStop(.5, activeMachine.sideGrad[1]); grad.addColorStop(1, activeMachine.sideGrad[2]);
      g.fillStyle = grad; g.fillRect(0, 0, w, h);
      g.fillStyle = 'rgba(255,255,255,.72)';
      for (let i = 0; i < 80; i++) { g.beginPath(); g.arc((i * 113.7) % w, (i * 41.3) % h, i % 6 ? .9 : 1.8, 0, Math.PI * 2); g.fill(); }
      g.font = 'bold italic 68px Georgia, serif'; g.fillStyle = '#f4d58d'; g.textAlign = 'center';
      g.fillText(activeMachine.title, w * .5, h * .74);
    });
    paintMachineCanvas(playfieldArt, (g, w, h) => {
      const bg = g.createLinearGradient(0, 0, 0, h);
      activeMachine.fieldGrad.forEach((c, i) => bg.addColorStop(i / (activeMachine.fieldGrad.length - 1), c));
      g.fillStyle = bg; g.fillRect(0, 0, w, h);
      g.globalAlpha = .45; g.strokeStyle = '#' + new THREE.Color(activeMachine.accentAlt).getHexString(); g.lineWidth = 3;
      for (const [rx, ry] of [[360, 560], [250, 400], [140, 230]]) { g.beginPath(); g.ellipse(w * .46, h * .4, rx, ry, -.24, 0, Math.PI * 2); g.stroke(); }
      g.globalAlpha = 1;
      for (let i = 0; i < 650; i++) { g.fillStyle = i % 9 === 0 ? '#ffe9be' : '#d8e4ff'; g.globalAlpha = i % 7 === 0 ? .82 : .32; g.beginPath(); g.arc((i * 137.508 + 41) % w, (i * 79.137 + 113) % h, i % 11 === 0 ? 2.1 : 1, 0, Math.PI * 2); g.fill(); }
      g.globalAlpha = 1;
      const apron = g.createLinearGradient(0, h * .86, 0, h); apron.addColorStop(0, 'rgba(10,12,26,0)'); apron.addColorStop(1, '#08090f');
      g.fillStyle = apron; g.fillRect(0, h * .86, w, h * .14);
      g.font = 'bold italic 84px Georgia, serif'; g.textAlign = 'center'; g.fillStyle = 'rgba(244,213,141,.86)';
      g.fillText(activeMachine.title, w * .44, h * .69);
      g.font = '32px Georgia, serif'; g.fillStyle = 'rgba(220,232,255,.76)';
      g.fillText(`— ${activeMachine.subtitle} —`, w * .44, h * .715);
      g.strokeStyle = 'rgba(255,255,255,.32)'; g.lineWidth = 4;
      for (const x of [.3, .43, .56, .69]) { g.beginPath(); g.moveTo(w * x, h * .07); g.lineTo(w * x, h * .14); g.stroke(); }
    });
    paintMachineCanvas(translite, (g, w, h) => {
      const sky = g.createLinearGradient(0, 0, 0, h);
      sky.addColorStop(0, activeMachine.skyGrad[0]); sky.addColorStop(1, activeMachine.skyGrad[1]);
      g.fillStyle = sky; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 200; i++) { g.fillStyle = `rgba(255,244,220,${i % 5 ? .35 : .85})`; g.fillRect((i * 97.3) % w, (i * 53.9) % h, i % 9 ? 1.5 : 3, i % 9 ? 1.5 : 3); }
      g.font = 'bold italic 104px Georgia, serif'; g.textAlign = 'center';
      g.lineWidth = 10; g.strokeStyle = '#0d0c18'; g.strokeText(activeMachine.title, w * .5, h * .46);
      const gold = g.createLinearGradient(0, h * .2, 0, h * .5); gold.addColorStop(0, '#fff4cf'); gold.addColorStop(1, '#d59a3a');
      g.fillStyle = gold; g.fillText(activeMachine.title, w * .5, h * .46);
      g.font = 'bold 42px Georgia, serif'; g.fillStyle = '#e8e4da';
      g.fillText('P I N B A L L', w * .5, h * .65);
    });
    centerpieceMount.remove(sculptureMesh);
    disposeTree(sculptureMesh);
    sculptureMesh = buildSculpture(activeMachine.sculpture, activeMachine.accent, activeMachine.accentAlt);
    centerpieceMount.add(sculptureMesh);
    if (pickerSelect) pickerSelect.value = String(machineIdx);
    message(activeMachine.title, activeMachine.mission, 2.2);
  }

  // Compact, unobstructed 15-machine selector in top-left below HUD
  const picker = document.createElement('div');
  picker.style.cssText = 'position:fixed;top:62px;left:12px;z-index:27;display:flex;align-items:center;gap:6px;background:rgba(12,16,30,.86);border:1px solid rgba(216,189,114,.55);border-radius:999px;padding:4px 10px;font:600 11px/1 system-ui,sans-serif;color:#f4e4bc;pointer-events:auto';
  const pickerSelect = document.createElement('select');
  pickerSelect.setAttribute('aria-label', 'Select pinball machine');
  pickerSelect.style.cssText = 'background:transparent;color:#f4e4bc;border:0;outline:0;font:600 11px/1 system-ui,sans-serif;cursor:pointer;max-width:165px';
  PINBALL_MACHINES.forEach((m, i) => {
    const opt = document.createElement('option');
    opt.value = String(i);
    opt.textContent = `${i + 1}/15 · ${m.title}`;
    opt.style.cssText = 'background:#101422;color:#f4e4bc';
    pickerSelect.appendChild(opt);
  });
  pickerSelect.addEventListener('change', () => applyMachine(Number(pickerSelect.value)));
  picker.appendChild(pickerSelect);
  document.body.appendChild(picker);

  const fx = new Fx(scene, ctx.renderer.preset.particles, 320);
  const primary = { x: 2.06, y: BR, z: 3.05, vx: 0, vz: 0, mesh: ballMesh, shadow: makeShadow(), route: null, routeCooldown: 0, lastFlip: -9 };
  let balls = [primary], multiballQueued = false, multiballCount = 0, routeHits = 0;
  let inPlunger = true, plungerCharge = 0, chargingPlunger = false;
  let score = 0, stage = 1, lives = 3, shotsFired = 0, bumperHits = 0, paused = false, over = false, elapsed = 0;
  let plungerArmed = false;
  let ballSaveTimer = 0;
  let chargeHits = 0;
  let prevAngL = -FLIP_REST, prevAngR = FLIP_REST;
  let recoveredBalls = 0;
  // Rules state
  let bonus = 0, bonusMult = 1, skillLane = 1, skillWindow = 0, skillShots = 0;
  let jackpots = 0, extraBallLit = false, extraBallsAwarded = 0, combo = 0, lastRouteAt = -9, comboHits = 0;
  let tiltWarnings = 0, tiltWindow = 0, tilted = false, nudgeCooldown = 0, nudges = 0;
  let ballNumber = 1, lastBonusAward = 0, flipperShots = 0, targetsResetAt = 0;
  const dmdQueue = [];
  let dmdCurrent = null;
  const keysHeld = new Set();
  const surface = document.getElementById('gl');
  const flipTouches = new Map();
  const listeners = new AbortController();
  const listenOpts = { signal: listeners.signal };
  surface?.addEventListener('pointerdown', event => {
    if (event.pointerType === 'mouse' || paused || over || inPlunger) return;
    flipTouches.set(event.pointerId, event.clientX < innerWidth * .5 ? 'left' : 'right');
    try { surface.setPointerCapture(event.pointerId); } catch {}
  }, listenOpts);
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    surface?.addEventListener(type, event => flipTouches.delete(event.pointerId), listenOpts);
  }
  // Classic PC pinball keys: Shift / Ctrl operate the flippers on their own side.
  const flipKeys = { ShiftLeft: 'left', ControlLeft: 'left', ShiftRight: 'right', ControlRight: 'right' };
  addEventListener('keydown', e => { if (flipKeys[e.code]) keysHeld.add(flipKeys[e.code]); }, listenOpts);
  addEventListener('keyup', e => { if (flipKeys[e.code]) keysHeld.delete(flipKeys[e.code]); }, listenOpts);
  addEventListener('blur', () => keysHeld.clear(), listenOpts);

  let disposed = false, operator = null, dmdDirty = true;
  loadCustomAvatar(Save.settings.avatar).then(avatar => {
    if (disposed) return;
    avatar.root.name = 'Pinball operator';
    avatar.root.position.set(0, -1.15, 4.72);
    avatar.root.rotation.y = Math.PI;
    avatar.root.scale.setScalar(.86);
    const arms = [avatarBone(avatar.root, 'LeftArm', 'UpperArm.L'), avatarBone(avatar.root, 'RightArm', 'UpperArm.R')];
    const armRigs = [avatarArm(avatar.root, 'Left'), avatarArm(avatar.root, 'Right')];
    const fore = [avatarBone(avatar.root, 'LeftForeArm', 'LowerArm.L'), avatarBone(avatar.root, 'RightForeArm', 'LowerArm.R')];
    const spine = avatarBone(avatar.root, 'Spine1', 'Spine');
    armRigs.forEach(rig => { if (rig) poseAvatarFingers(rig, EQUIPMENT_GRIPS.relaxed); });
    operator = { ...avatar, arms, armRigs, fore, spine, rest: arms.map(arm => arm?.quaternion.clone()), foreRest: fore.map(f => f?.quaternion.clone()),
      spineRest: spine?.quaternion.clone(), nudge: 0, gripState: [false, false] };
    scene.add(avatar.root);
  }).catch(error => console.warn('Pinball operator unavailable', error));
  // Stage 1 opens quickly; later stages ask for progressively more bumper work.
  const chargeGoal = () => stage === 1 ? 5 : Math.min(60, 10 + stage * 8);
  const multiballStage = n => n === 2 || n % 3 === 2;

  function message(text, sub = '', duration = 1.8) {
    dmdQueue.push({ text, sub, duration });
    if (dmdQueue.length > 4) dmdQueue.shift();
    dmdDirty = true;
  }

  function award(points) { score += points; dmdDirty = true; }

  function advanceStage() {
    stage++;
    chargeHits = 0;
    award(1000 * stage);
    if (multiballStage(stage)) multiballQueued = true;
    if (stage === 4 && !extraBallsAwarded) { extraBallLit = true; message('EXTRA BALL', 'IS LIT · SHOOT A RAMP'); }
    message(`STAGE ${stage}`, multiballStage(stage) ? 'MULTIBALL!' : `${stage}X SCORING`);
    Audio.sfx('cheer');
    fx.burst(ballMesh.position, 0xd8bd72, 16);
    updateStatusBar();
  }

  function updateStatusBar() {
    const objective = tilted ? 'TILT · BALL LOST ON DRAIN'
      : `STAGE ${stage} · ${balls.length > 1 ? `MULTIBALL ×${balls.length} · RAMPS = JACKPOT` : `BUMPER CHARGE ${chargeHits}/${chargeGoal()}`} · BONUS ${bonusMult}X`;
    let detail;
    if (inPlunger) {
      const pct = Math.round(plungerCharge * 100);
      detail = chargingPlunger ? `PLUNGER ${pct}% · RELEASE` : 'HOLD & RELEASE SPACE / ↓ TO LAUNCH · SKILL SHOT LIT';
    } else {
      detail = `FLIP: ← → · A D · SHIFT · TAP SIDES · ↑ NUDGE${ballSaveTimer > 0 ? ' · BALL SAVE' : ''}`;
    }
    const msg = `${objective}\n${detail}`;
    if (ui.textContent !== msg) ui.textContent = msg;
  }

  function drawDmd(dt) {
    if (dmdCurrent) {
      dmdCurrent.duration -= dt;
      if (dmdCurrent.duration <= 0) { dmdCurrent = null; dmdDirty = true; }
    }
    if (!dmdCurrent && dmdQueue.length) { dmdCurrent = dmdQueue.shift(); dmdDirty = true; }
    if (!dmdDirty && !dmdCurrent) return;
    dmdDirty = false;
    dmd.fillStyle = '#120600'; dmd.fillRect(0, 0, 512, 128);
    dmd.textAlign = 'center';
    dmd.fillStyle = '#ff9a2e';
    dmd.shadowColor = '#ff7a00'; dmd.shadowBlur = 8;
    if (dmdCurrent) {
      const flash = Math.floor(elapsed * 8) % 2 === 0 ? 1 : .75;
      dmd.globalAlpha = flash;
      dmd.font = 'bold 50px monospace';
      dmd.fillText(dmdCurrent.text, 256, dmdCurrent.sub ? 66 : 82);
      if (dmdCurrent.sub) { dmd.font = 'bold 24px monospace'; dmd.fillText(dmdCurrent.sub, 256, 106); }
      dmd.globalAlpha = 1;
    } else {
      dmd.font = 'bold 22px monospace';
      dmd.textAlign = 'left'; dmd.fillText(over ? 'GAME OVER' : `BALL ${Math.min(ballNumber, 9)}`, 14, 26);
      dmd.textAlign = 'right'; dmd.fillText(`STAGE ${stage}  ${bonusMult}X`, 498, 26);
      dmd.textAlign = 'center'; dmd.font = 'bold 58px monospace';
      dmd.fillText(score.toLocaleString(), 256, 88);
      dmd.font = 'bold 18px monospace';
      dmd.fillText(balls.length > 1 ? 'MULTIBALL · SHOOT RAMPS FOR JACKPOT' : extraBallLit ? 'EXTRA BALL LIT' : `BALLS LEFT ${lives}`, 256, 118);
    }
    dmd.shadowBlur = 0;
    dmd.fillStyle = dotMask; dmd.fillRect(0, 0, 512, 128);
    scoreTexture.needsUpdate = true;
  }

  function stageBallInPlunger() {
    inPlunger = true;
    chargingPlunger = false;
    plungerArmed = false;
    plungerCharge = 0;
    tilted = false; tiltWarnings = 0;
    for (const ball of balls) if (ball !== primary) { scene.remove(ball.mesh); scene.remove(ball.shadow); }
    Object.assign(primary, { x: 2.06, y: BR, z: 3.05, vx: 0, vz: 0, route: null, routeCooldown: 0, search: null, lastFlip: -9 });
    primary.mesh.visible = true; primary.shadow.visible = true;
    balls = [primary];
    multiballQueued = false;
    skillLane = (skillLane + 1) % rollovers.length;
    plungerMesh.position.z = 3.55;
    dmdDirty = true;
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
    skillWindow = 4.5;
    shotsFired++;
    Audio.sfx('jump');
    updateStatusBar();
  }

  function reset() {
    score = 0; stage = 1; lives = 3; shotsFired = 0; bumperHits = 0; chargeHits = 0; routeHits = 0; recoveredBalls = 0;
    flipTouches.clear(); keysHeld.clear();
    multiballCount = 0; ballSaveTimer = 0; over = false; paused = false; elapsed = 0;
    bonus = 0; bonusMult = 1; skillShots = 0; jackpots = 0; extraBallLit = false; extraBallsAwarded = 0; combo = 0; comboHits = 0;
    tiltWarnings = 0; tilted = false; nudges = 0; ballNumber = 1; flipperShots = 0;
    dmdQueue.length = 0; dmdCurrent = null;
    for (const r of rollovers) { r.lit = false; r.passUntil = 0; }
    targetsResetAt = 0;
    for (const d of dropTargets) { d.up = true; d.drop = 0; d.mesh.position.y = .14; }
    flipL.rotation.y = prevAngL = -FLIP_REST;
    flipR.rotation.y = prevAngR = FLIP_REST;
    stageBallInPlunger();
    message('COSMIC', 'PRESS LAUNCH', 2);
    ctx.hud({ score, lives, level: 'COSMIC TABLE' });
  }

  function collideSegment(ball, ax, az, bxSeg, bzSeg, bounce, boostImpulse = 0) {
    const cp = closestPointOnSegment(ball.x, ball.z, ax, az, bxSeg, bzSeg);
    const dx = ball.x - cp.x, dz = ball.z - cp.z;
    const dist = Math.hypot(dx, dz);
    if (dist > 0 && dist < BR + 0.05) {
      const nx = dx / dist, nz = dz / dist;
      ball.x = cp.x + nx * (BR + 0.055);
      ball.z = cp.z + nz * (BR + 0.055);
      const vn = ball.vx * nx + ball.vz * nz;
      if (vn < 0) {
        ball.vx -= (1 + bounce) * vn * nx;
        ball.vz -= (1 + bounce) * vn * nz;
      }
      if (vn < -1.2 && boostImpulse > 0) {
        ball.vx += nx * boostImpulse;
        ball.vz += nz * boostImpulse;
      }
      return vn < -1.2;
    }
    return false;
  }

  // Ball against a rotating tapered flipper. The flipper's surface velocity at
  // the contact point is (omega x r), so a tip strike shoots harder than a
  // strike near the pivot, and a raised, still flipper can cradle the ball.
  function collideFlipper(ball, pivotX, pivotZ, angle, prevAngle, isLeft, dt) {
    const dir = isLeft ? 1 : -1;
    const tipX = pivotX + Math.cos(angle) * FLIP_LEN * dir;
    const tipZ = pivotZ - Math.sin(angle) * FLIP_LEN * dir;
    const cp = closestPointOnSegment(ball.x, ball.z, pivotX, pivotZ, tipX, tipZ);
    const dx = ball.x - cp.x, dz = ball.z - cp.z;
    const dist = Math.hypot(dx, dz);
    const reach = BR + flipperRadius(cp.t);
    if (dist <= 0 || dist >= reach) return false;
    const nx = dx / dist, nz = dz / dist;
    ball.x = cp.x + nx * (reach + 0.004);
    ball.z = cp.z + nz * (reach + 0.004);
    const omega = (angle - prevAngle) / dt;
    const r = cp.t * FLIP_LEN;
    const svx = omega * r * (-dir * Math.sin(angle));
    const svz = omega * r * (-dir * Math.cos(angle));
    const rvx = ball.vx - svx, rvz = ball.vz - svz;
    const vn = rvx * nx + rvz * nz;
    if (vn < 0) {
      ball.vx = rvx - (1 + FLIP_RESTITUTION) * vn * nx + svx;
      ball.vz = rvz - (1 + FLIP_RESTITUTION) * vn * nz + svz;
      // Slight rolling friction along the flipper face.
      const tx = -nz, tz = nx, vt = ball.vx * tx + ball.vz * tz;
      ball.vx -= tx * vt * .04; ball.vz -= tz * vt * .04;
      const swinging = isLeft ? omega > 3 : omega < -3;
      if (swinging) {
        ball.lastFlip = elapsed;
        flipperShots++;
        award(50);
        if (-vn > 6) { Audio.sfx('hit'); fx.burst(ball.mesh.position, 0xd8bd72, 6); }
      }
    }
    return true;
  }

  function checkTargetBanks(ball) {
    for (const [index, r] of rollovers.entries()) {
      if (Math.abs(ball.x - r.x) >= .2 || Math.abs(ball.z - r.z) >= .26) continue;
      if ((r.passUntil ?? 0) > elapsed) continue;
      r.passUntil = elapsed + .4;
      if (skillWindow > 0 && index === skillLane) {
        skillWindow = 0; skillShots++;
        award(2500 * stage);
        message('SKILL SHOT', `${(2500 * stage).toLocaleString()}`);
        Audio.sfx('extra');
        ctx.achieve?.(`${id}:skill`);
      }
      skillWindow = 0;
      if (r.lit) continue;
      r.lit = true;
      award(150 * stage); bonus += 500;
      Audio.sfx('coin');
      if (rollovers.every(rollover => rollover.lit)) {
        for (const rollover of rollovers) rollover.lit = false;
        // Completed lanes raise the bonus multiplier; past 5X they pay a lane bonus.
        if (bonusMult < 5) { bonusMult++; message(`BONUS ${bonusMult}X`, 'LANES COMPLETE'); }
        else { award(5000 * stage); message('LANES COMPLETE', `${(5000 * stage).toLocaleString()}`); }
        Audio.sfx('levelup');
        if (stage === 1) advanceStage();
        break;
      }
    }
    for (const target of dropTargets) {
      if (!target.up || Math.abs(ball.x - target.x) >= .26 || Math.abs(ball.z - target.z) >= .28) continue;
      target.up = false;
      award(250 * stage); bonus += 1000;
      ball.vx = Math.abs(ball.vx) * .7 + 2.5;
      Audio.sfx('thud');
      fx.burst(ball.mesh.position, 0xff9a3c, 10);
      if (dropTargets.every(t => !t.up)) {
        message('TARGETS DOWN', 'STAGE ADVANCE');
        targetsResetAt = elapsed + .9;
        advanceStage();
        break;
      }
    }
  }

  const routePosition = new THREE.Vector3(), routeTangent = new THREE.Vector3();

  function completeRoute(ball, route) {
    routeHits++;
    award(400 * stage); bonus += 750;
    const now = elapsed;
    if (now - lastRouteAt < 3.2) { combo++; comboHits++; award(1500 * combo * stage); message(`${combo + 1}-WAY COMBO`, `${(1500 * combo * stage).toLocaleString()}`, 1.2); }
    else combo = 0;
    lastRouteAt = now;
    const flipperShot = now - ball.lastFlip < 3;
    if (balls.length > 1 && flipperShot) {
      jackpots++;
      award(5000 * stage);
      message('JACKPOT', `${(5000 * stage).toLocaleString()}`, 2.2);
      Audio.sfx('extra');
      fx.burst(routePosition, 0xff3d6e, 28, { speed: 4 });
      ctx.achieve?.(`${id}:jackpot`);
    } else if (extraBallLit && flipperShot) {
      extraBallLit = false; extraBallsAwarded++; lives++;
      message('EXTRA BALL', 'SHOOT AGAIN', 2.4);
      Audio.sfx('levelup');
    }
    fx.burst(routePosition, 0xd6af70, 14);
    Audio.sfx('power');
    void route;
  }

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
        completeRoute(ball, route);
      }
      return;
    }
    ball.vz += 7.2 * subDt; // Table slope gravity
    const previousZ = ball.z;
    ball.x += ball.vx * subDt;
    ball.z += ball.vz * subDt;

    const spd = Math.hypot(ball.vx, ball.vz);
    if (spd > MAX_BALL_SPEED) { ball.vx *= MAX_BALL_SPEED / spd; ball.vz *= MAX_BALL_SPEED / spd; }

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
    if (ball.x < -W / 2 + BR) { ball.x = -W / 2 + BR; ball.vx = Math.abs(ball.vx) * 0.8; }
    if (ball.x > W / 2 - BR) { ball.x = W / 2 - BR; ball.vx = -Math.abs(ball.vx) * 0.8; }
    if (ball.z < -D / 2 + BR) { ball.z = -D / 2 + BR; ball.vz = Math.abs(ball.vz) * 0.8; }

    if (ball.z > -1.9 && Math.abs(ball.x - PLAY_RIGHT) < BR + 0.05) {
      if (ball.x < PLAY_RIGHT) { ball.x = PLAY_RIGHT - BR - 0.05; ball.vx = -Math.abs(ball.vx) * 0.8; }
      else { ball.x = PLAY_RIGHT + BR + 0.05; ball.vx = Math.abs(ball.vx) * 0.8; }
    }

    for (const s of WALL_SEGS) {
      if (collideSegment(ball, s.ax, s.az, s.bx, s.bz, s.bounce, s.sling ? 2.6 : 0) && s.sling) {
        award(150 * stage); bonus += 100;
        Audio.sfx('bounce');
        const sling = slings.find(item => item.seg === s);
        if (sling) sling.kick = .12;
        fx.burst(ball.mesh.position, 0xd8bd72, 8);
      }
    }

    for (const bmp of bumpers) {
      const dx = ball.x - bmp.x, dz = ball.z - bmp.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 0 && dist < BR + bmp.r) {
        const nx = dx / dist, nz = dz / dist;
        ball.x = bmp.x + nx * (BR + bmp.r + 0.02);
        ball.z = bmp.z + nz * (BR + bmp.r + 0.02);
        if (ball.vx * nx + ball.vz * nz >= 0) continue;
        ball.vx = nx * 8.6;
        ball.vz = nz * 8.6;
        award(bmp.pts * stage); bonus += 100;
        bumperHits++;
        chargeHits++;
        if (chargeHits >= chargeGoal()) advanceStage();
        else updateStatusBar();
        bmp.flash = 0.18;
        fx.burst(ball.mesh.position, bmp.col, 10);
        Audio.sfx('pop');
      }
    }

    if (!tilted) {
      collideFlipper(ball, -1.16, 2.75, flipL.rotation.y, prevAngL, true, subDt);
      collideFlipper(ball, 1.02, 2.75, flipR.rotation.y, prevAngR, false, subDt);
    }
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
        Audio.sfx('tick', { vol: .3 });
      }
    }
  }

  function beginMultiball() {
    multiballQueued = false;
    const count = Math.min(routes.length, 3 - balls.length);
    if (!count) return;
    for (const route of routes.slice(0, count)) {
      const mesh = ballMesh.clone();
      mesh.visible = true;
      scene.add(mesh);
      balls.push({ x: route.x, y: BR, z: route.z + .20, vx: 0, vz: -8.2, mesh, shadow: makeShadow(), route: null, routeCooldown: 0, lastFlip: -9 });
    }
    multiballCount++;
    ballSaveTimer = Math.max(ballSaveTimer, 5);
    ctx.achieve(`${id}:multiball`);
    Audio.sfx('levelup');
  }

  function nudge() {
    if (nudgeCooldown > 0 || inPlunger || tilted) return;
    nudgeCooldown = .55; nudges++;
    const side = Math.random() < .5 ? -1 : 1;
    for (const ball of balls) if (!ball.route) { ball.vx += side * 1.3; ball.vz -= 1.1; }
    if (operator) operator.nudge = .25;
    tiltWarnings = tiltWindow > 0 ? tiltWarnings + 1 : 1;
    tiltWindow = 4;
    Audio.sfx('thud');
    if (tiltWarnings >= 3) {
      tilted = true;
      message('TILT', 'BONUS LOST', 2.5);
      Audio.sfx('denied');
    } else if (tiltWarnings === 2) message('DANGER', 'TILT WARNING', 1.2);
    updateStatusBar();
  }

  function updateInserts() {
    const blinkOn = Math.floor(elapsed * 6) % 2 === 0;
    for (const [i, r] of rollovers.entries()) {
      const skill = inPlunger || skillWindow > 0 ? i === skillLane : false;
      r.lamp.on = r.lit || (skill && blinkOn);
    }
    const ladderLit = Math.floor(chargeHits / chargeGoal() * 10);
    for (const [i, lamp] of ladder.entries()) lamp.on = i < ladderLit || (i === ladderLit && blinkOn);
    for (const [i, lamp] of bonusX.entries()) lamp.on = bonusMult >= i + 2;
    for (const route of routes) route.arrow.on = route.stage <= stage && (balls.length > 1 || extraBallLit ? blinkOn : true);
    for (const target of dropTargets) target.lamp.on = !target.up;
    jackpotLamp.on = balls.length > 1 && blinkOn;
    extraBallLamp.on = extraBallLit && blinkOn;
    shootAgainLamp.on = ballSaveTimer > 0 && (ballSaveTimer > 2 || blinkOn);
    skillLamp.on = inPlunger && blinkOn;
    for (const sling of slings) sling.lamp.on = sling.kick > 0;
    for (const lamp of inserts) {
      const target = tilted ? .04 : lamp.on ? 2.4 : .08;
      lamp.mat.emissiveIntensity += (target - lamp.mat.emissiveIntensity) * .5;
    }
  }

  function animateOperator(dt, leftUp, rightUp) {
    if (!operator) return;
    operator.animator.update(dt);
    operator.nudge = Math.max(0, operator.nudge - dt);
    [leftUp, rightUp].forEach((active, i) => {
      const arm = operator.arms[i];
      if (!arm) return;
      arm.quaternion.copy(operator.rest[i]);
      arm.rotateX(-.9 - (operator.nudge > 0 ? .12 : 0));
      arm.rotateZ(i === 0 ? .3 : -.3);
      const fore = operator.fore[i];
      if (fore && operator.foreRest[i]) {
        fore.quaternion.copy(operator.foreRest[i]);
        fore.rotateX(active ? -.42 : -.3);
      }
      if (operator.armRigs?.[i] && operator.gripState[i] !== active) {
        operator.gripState[i] = active;
        poseAvatarFingers(operator.armRigs[i], active ? EQUIPMENT_GRIPS.paddle : EQUIPMENT_GRIPS.relaxed);
      }
    });
    if (operator.spine && operator.spineRest) {
      operator.spine.quaternion.copy(operator.spineRest);
      operator.spine.rotateX(.16 + (operator.nudge > 0 ? .1 : 0));
    }
  }

  function update(dt) {
    if (paused || over) return;
    dt = Math.min(dt, 0.035);
    elapsed += dt;
    nudgeCooldown = Math.max(0, nudgeCooldown - dt);
    tiltWindow = Math.max(0, tiltWindow - dt);
    skillWindow = Math.max(0, skillWindow - dt);
    if (ballSaveTimer > 0) {
      ballSaveTimer = Math.max(0, ballSaveTimer - dt);
      if (ballSaveTimer === 0 && !inPlunger) updateStatusBar();
    }

    const a = Input.axis();
    const ptrDown = Input.pointer.down;
    const ptrLeft = ptrDown && Input.pointer.ndcX < -0.05;
    const ptrRight = ptrDown && Input.pointer.ndcX >= -0.05;

    const heldSides = [...flipTouches.values()];
    const leftUp = !tilted && (a.x < -0.2 || Input.down('fire') || keysHeld.has('left') || heldSides.includes('left') || (!heldSides.length && ptrLeft));
    const rightUp = !tilted && (a.x > 0.2 || Input.down('fire') || keysHeld.has('right') || heldSides.includes('right') || (!heldSides.length && ptrRight));
    animateOperator(dt, leftUp, rightUp);

    // Lane change: a fresh flipper press rotates the lit rollover lanes.
    if (!inPlunger && rollovers.some(r => r.lit) && !rollovers.every(r => r.lit)) {
      const shiftLeft = Input.pressed('left'), shiftRight = Input.pressed('right');
      if (shiftLeft || shiftRight) {
        const lit = rollovers.map(r => r.lit);
        const n = lit.length;
        rollovers.forEach((r, i) => { r.lit = shiftLeft ? lit[(i + 1) % n] : lit[(i - 1 + n) % n]; });
      }
    }
    if (Input.pressed('up')) nudge();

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
      primary.shadow.position.set(primary.x + .04, .006, primary.z + .05);
      // Flippers still respond while the ball waits in the shooter lane.
      flipL.rotation.y = THREE.MathUtils.clamp(flipL.rotation.y + (leftUp ? FLIP_UP_SPEED : -FLIP_DOWN_SPEED) * dt, -FLIP_REST, FLIP_UP);
      flipR.rotation.y = THREE.MathUtils.clamp(flipR.rotation.y + (rightUp ? -FLIP_UP_SPEED : FLIP_DOWN_SPEED) * dt, -FLIP_UP, FLIP_REST);
      updateInserts();
      drawDmd(dt);
      fx.update(dt, camera);
      ctx.hud({ score, lives, level: `BUMPERS ${bumperHits}` });
      return;
    }

    // Sub-step physics: eight steps keep a 31 rad/s flipper from tunnelling.
    const steps = 8;
    const subDt = dt / steps;
    for (let step = 0; step < steps; step++) {
      prevAngL = flipL.rotation.y;
      prevAngR = flipR.rotation.y;
      flipL.rotation.y = clamp(flipL.rotation.y + (leftUp ? FLIP_UP_SPEED : -FLIP_DOWN_SPEED) * subDt, -FLIP_REST, FLIP_UP);
      flipR.rotation.y = clamp(flipR.rotation.y + (rightUp ? -FLIP_UP_SPEED : FLIP_DOWN_SPEED) * subDt, -FLIP_UP, FLIP_REST);
      for (const ball of balls) simulateBall(ball, subDt);
      collideBalls();
    }
    if ((leftUp && prevAngL < FLIP_UP && flipL.rotation.y >= FLIP_UP) || (rightUp && prevAngR > -FLIP_UP && flipR.rotation.y <= -FLIP_UP)) Audio.sfx('tick', { vol: .25 });

    let maxFlash = 0;
    for (const bmp of bumpers) {
      bmp.flash = Math.max(0, bmp.flash - dt);
      maxFlash = Math.max(maxFlash, bmp.flash);
      bmp.lamp.material.emissiveIntensity = .25 + bmp.flash * 9;
      bmp.glow.material.opacity = bmp.flash * 3.5;
      bmp.skirt.position.y = .085 - bmp.flash * .25;
      const vib = bmp.flash > .05 ? Math.sin(elapsed * 85 + bmp.x * 12) * bmp.flash * .032 : 0;
      bmp.group.position.set(bmp.x + vib, 0, bmp.z + vib * .7);
    }
    pulseLight.intensity = maxFlash * 5.5 + (balls.length > 1 ? 1.4 + Math.sin(elapsed * 10) * .8 : 0);
    if (sculptureMesh) {
      sculptureMesh.rotation.y = elapsed * (balls.length > 1 ? 2.2 : .65);
      sculptureMesh.position.y = Math.sin(elapsed * 2.2) * .04;
    }
    for (const sling of slings) {
      sling.kick = Math.max(0, sling.kick - dt);
      const k = sling.kick > 0 ? .05 : 0;
      sling.band.position.set(sling.base.x + sling.nx * k, sling.base.y, sling.base.z - k * .5);
    }
    if (targetsResetAt && elapsed >= targetsResetAt) { targetsResetAt = 0; for (const t of dropTargets) t.up = true; }
    for (const target of dropTargets) {
      target.drop += ((target.up ? 0 : 1) - target.drop) * Math.min(1, dt * 18);
      target.mesh.position.y = .14 - target.drop * .3;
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
      if (ball === primary) { ball.mesh.visible = false; ball.shadow.visible = false; }
      else { scene.remove(ball.mesh); scene.remove(ball.shadow); }
      return false;
    });
    if (!balls.length) {
      if (searchReturn || ballSaveTimer > 0) {
        Audio.sfx('power');
        if (!searchReturn) message('BALL SAVED', 'SHOOT AGAIN', 1.6);
      } else {
        // End-of-ball bonus count
        lastBonusAward = tilted ? 0 : bonus * bonusMult;
        if (lastBonusAward) { award(lastBonusAward); message(`BONUS ${lastBonusAward.toLocaleString()}`, `${bonus.toLocaleString()} × ${bonusMult}`, 2); }
        bonus = 0; bonusMult = 1;
        lives--; ballNumber++;
        Audio.sfx('die');
        if (lives <= 0) { over = true; dmdDirty = true; drawDmd(0); ctx.gameOver(score); return; }
      }
      stageBallInPlunger();
    } else updateStatusBar();

    for (const ball of balls) {
      ball.mesh.position.set(ball.x, ball.y, ball.z);
      ball.mesh.rotation.x += ball.vz * dt / BR; ball.mesh.rotation.z -= ball.vx * dt / BR;
      ball.shadow.position.set(ball.x + .04 + (ball.y - BR) * .3, ball.route ? ball.y - BR + .02 : .006, ball.z + .05);
      ball.shadow.visible = ball.mesh.visible;
    }
    updateInserts();
    drawDmd(dt);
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
    pause() { paused = true; flipTouches.clear(); keysHeld.clear(); ui.style.display = 'none'; picker.style.display = 'none'; },
    resume() { paused = false; ui.style.display = 'block'; picker.style.display = 'flex'; },
    restart() { reset(); },
    dispose() { disposed = true; listeners.abort(); removeResizeListener?.(); ui.remove(); picker.remove(); fx.dispose(); disposeTree(scene); },
    qa() {
      const ball = balls[0] || primary;
      return { id, score, lives, level: stage, shotsFired, inPlunger, ballSaveTimer, bumperHits,
        machineId: activeMachine.id, machineTitle: activeMachine.title, machineCount: PINBALL_MACHINES.length,
        chargeHits, chargeGoal: chargeGoal(), flippers: [flipL.rotation.y, flipR.rotation.y],
        ballsInPlay: balls.length, multiballCount, routeHits, recoveredBalls,
        activeRoutes: balls.filter(item => item.route).map(item => item.route.name),
        operatorReady: Boolean(operator), velocity: [ball.vx, ball.vz], bullets: 0,
        player: [ball.x, ball.y, ball.z], elapsed,
        rules: { bonus, bonusMult, skillShots, jackpots, extraBallLit, extraBallsAwarded, comboHits, tilted, nudges, flipperShots, lastBonusAward,
          litInserts: inserts.filter(lamp => lamp.on).length } };
    },
    qaLaunch(pwr = 0.85) { firePlunger(pwr); },
    selectMachine(index) { applyMachine(index); },
  };
}

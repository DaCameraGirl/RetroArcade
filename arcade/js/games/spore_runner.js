import * as THREE from 'three';
import { Input } from '../core/input.js';
import { Audio } from '../core/audio.js';
import { Save } from '../core/save.js';
import { Fx, glowSprite } from '../core/fx.js';
import { Animator, canvasTexture, disposeTree, model, pbr } from '../core/assets.js';
import { loadCustomAvatar, avatarBone, avatarArm, poseAvatarFingers, EQUIPMENT_GRIPS } from '../lobby/avatar.js';

const W = 15, H = 11, TILE = .86;
const idx = (x, y) => y * W + x;
const pos = (x, y) => new THREE.Vector3((x - 7) * TILE, .35, (y - 5) * TILE);
const dirs = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
const opposite = { up: 'down', down: 'up', left: 'right', right: 'left' };

// Each course restages the board: paving, wall planting, caps, light and props.
const courses = [
  { name: 'Lantern Garden', loops: .20, sky: 0x0d1324, patrols: [[3, 1], [5, 1], [9, 1], [11, 1]],
    floor: ['#7d8b98', '#66737f'], wall: ['moss', 0x5fa04a], cap: 0xd9d4c8, spore: 0xd7b77a, light: 0xd8e8ff, props: 'lanterns' },
  { name: 'Sapphire Conservatory', loops: .28, sky: 0x0f2236, patrols: [[13, 3], [1, 3], [11, 1], [3, 7]],
    floor: ['#d8dee6', '#b9c4d2'], wall: ['grass', 0x3f9a74], cap: 0x9fc8e8, spore: 0x8fb3d9, light: 0xcfe8ff, props: 'arches' },
  { name: 'Amethyst Grotto', loops: .13, sky: 0x161430, patrols: [[11, 7], [3, 3], [9, 1], [1, 7]],
    floor: ['#3a3448', '#2e2a3c'], wall: ['rock', 0x8a68c0], cap: 0xcbd5e1, spore: 0xc4a8ff, light: 0xd8b8ff, props: 'crystals' },
  { name: 'Emerald Labyrinth', loops: .10, sky: 0x0e2228, patrols: [[3, 7], [11, 7], [13, 5], [1, 1]],
    floor: ['#e8e4da', '#cfcabd'], wall: ['moss', 0x3f8a4c], cap: 0xf2efe6, spore: 0x7dffb0, light: 0xe8fff0, props: 'topiary' },
];

function pavingTexture([a, b]) {
  return canvasTexture(256, 256, (g, w, h) => {
    g.fillStyle = b; g.fillRect(0, 0, w, h);
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
      const off = y % 2 ? 32 : 0;
      g.fillStyle = a; g.globalAlpha = .75 + ((x * 7 + y * 3) % 5) * .05;
      g.fillRect(x * 64 + off + 3, y * 64 + 3, 58, 58);
      g.globalAlpha = 1;
    }
  });
}

const neighbors = (map, x, y) => Object.entries(dirs).map(([d, [dx, dy]]) => {
  let nx = x + dx, ny = y + dy;
  if (y === 5 && nx < 0) nx = W - 1;
  if (y === 5 && nx >= W) nx = 0;
  return { d, x: nx, y: ny };
}).filter(n => n.x >= 0 && n.x < W && n.y >= 0 && n.y < H && map[idx(n.x, n.y)] === 1);

function bonusFruit() {
  const root = new THREE.Group();
  const red = new THREE.MeshPhysicalMaterial({ color: 0xee224f, emissive: 0x771329, emissiveIntensity: .55, roughness: .22, clearcoat: 1 });
  const green = new THREE.MeshStandardMaterial({ color: 0x5be23d, roughness: .45, side: THREE.DoubleSide });
  for (const side of [-1, 1]) {
    const cherry = new THREE.Mesh(new THREE.SphereGeometry(.13, 14, 10), red);
    cherry.position.set(side * .11, -.08, 0); root.add(cherry);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(.012, .012, .28, 7), green);
    stem.position.set(side * .06, .14, 0); stem.rotation.z = side * .37; root.add(stem);
  }
  const leaf = new THREE.Mesh(new THREE.SphereGeometry(.08, 10, 7), green);
  leaf.scale.set(1.7, .25, .7); leaf.position.set(.1, .29, 0); leaf.rotation.z = .45; root.add(leaf);
  return root;
}

function makeSporeLantern() {
  const wand = new THREE.Group();
  const brass = new THREE.MeshStandardMaterial({ color: 0xd7b77a, metalness: .82, roughness: .25 });
  const sapphire = new THREE.MeshBasicMaterial({ color: 0x8fb3d9, toneMapped: false });
  const staff = new THREE.Mesh(new THREE.CylinderGeometry(.018, .015, .42, 8), brass);
  staff.position.y = .14;
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(.038, .024, .05, 10), brass);
  collar.position.y = .35;
  const orb = new THREE.Mesh(new THREE.OctahedronGeometry(.065, 1), sapphire);
  orb.position.y = .42;
  const cap = new THREE.Mesh(new THREE.ConeGeometry(.048, .055, 8), brass);
  cap.position.y = .49;
  const halo = glowSprite('#4a78c2', .62, .85);
  halo.position.y = .42;
  wand.add(staff, collar, orb, cap, halo);
  return { wand, orb, halo };
}

function maze(seed, loopChance) {
  let random = seed >>> 0;
  const rand = () => { random = (1664525 * random + 1013904223) >>> 0; return random / 4294967296; };
  const map = new Uint8Array(W * H), stack = [[7, 5]];
  map[idx(7, 5)] = 1;
  while (stack.length) {
    const [x, y] = stack[stack.length - 1];
    const options = [[2, 0], [-2, 0], [0, 2], [0, -2]].map(([dx, dy]) => [x + dx, y + dy, x + dx / 2, y + dy / 2])
      .filter(([nx, ny]) => nx > 0 && nx < W - 1 && ny > 0 && ny < H - 1 && !map[idx(nx, ny)]);
    if (!options.length) { stack.pop(); continue; }
    const [nx, ny, mx, my] = options[Math.floor(rand() * options.length)];
    map[idx(mx, my)] = map[idx(nx, ny)] = 1; stack.push([nx, ny]);
  }
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
    if (map[idx(x, y)] || rand() >= loopChance) continue;
    if ((map[idx(x - 1, y)] && map[idx(x + 1, y)]) || (map[idx(x, y - 1)] && map[idx(x, y + 1)])) map[idx(x, y)] = 1;
  }
  for (const x of [0, W - 1]) map[idx(x, 5)] = 1;
  map[idx(1, 5)] = map[idx(W - 2, 5)] = 1;
  map[idx(7, 9)] = map[idx(7, 8)] = map[idx(7, 7)] = 1;
  // Clear a central spirit pen opening.
  map[idx(6, 5)] = map[idx(7, 5)] = map[idx(8, 5)] = map[idx(7, 4)] = 1;
  return map;
}

function nextStep(map, start, target, frightened) {
  const available = neighbors(map, start.x, start.y);
  if (!available.length) return start;
  if (frightened) return available.reduce((best, n) => {
    const dist = Math.abs(n.x - target.x) + Math.abs(n.y - target.y);
    return dist > best.dist ? { ...n, dist } : best;
  }, { ...available[0], dist: -1 });
  const queue = [start], seen = new Set([idx(start.x, start.y)]), parent = new Map();
  let closest = start;
  let closestDistance = Infinity;
  for (let head = 0; head < queue.length; head++) {
    const node = queue[head];
    const distance = Math.abs(node.x - target.x) + Math.abs(node.y - target.y);
    if (distance < closestDistance) {
      closest = node;
      closestDistance = distance;
    }
    if (distance === 0) break;
    for (const n of neighbors(map, node.x, node.y)) {
      const key = idx(n.x, n.y); if (seen.has(key)) continue;
      seen.add(key); parent.set(key, idx(node.x, node.y)); queue.push(n);
    }
  }
  let key = idx(closest.x, closest.y), previous = parent.get(key);
  if (previous === undefined) return start;
  while (previous !== idx(start.x, start.y) && previous !== undefined) { key = previous; previous = parent.get(key); }
  return { x: key % W, y: Math.floor(key / W) };
}

function roundedWallGeo(w, h, d, r = .12) {
  const shape = new THREE.Shape();
  const hw = w / 2 - r, hd = d / 2 - r;
  shape.moveTo(-hw, -d / 2);
  shape.lineTo(hw, -d / 2); shape.quadraticCurveTo(w / 2, -d / 2, w / 2, -hd);
  shape.lineTo(w / 2, hd); shape.quadraticCurveTo(w / 2, d / 2, hw, d / 2);
  shape.lineTo(-hw, d / 2); shape.quadraticCurveTo(-w / 2, d / 2, -w / 2, hd);
  shape.lineTo(-w / 2, -hd); shape.quadraticCurveTo(-w / 2, -d / 2, -hw, -d / 2);
  const geo = new THREE.ExtrudeGeometry(shape, { depth: h, bevelEnabled: true, bevelSize: .04, bevelThickness: .04, bevelSegments: 2 });
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, -h / 2, 0);
  return geo;
}

export function createSporeRunner(ctx) {
  const scene = new THREE.Scene(); scene.background = new THREE.Color('#0d1324');
  scene.fog = new THREE.Fog('#0d1324', 24, 49);
  scene.add(new THREE.HemisphereLight(0xeef4ff, 0x1e2b45, 1.8));
  const sun = new THREE.DirectionalLight(0xffeed4, 2.0); sun.position.set(-6, 13, 7); scene.add(sun);
  const floorMat = new THREE.MeshStandardMaterial({ roughness: .7, metalness: .05 });
  const floor = new THREE.Mesh(new THREE.BoxGeometry(14.15, .2, 10.65), floorMat);
  floor.position.y = -.1; scene.add(floor);
  const masonry = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: .6 });
  const brass = new THREE.MeshStandardMaterial({ color: 0xd7b77a, metalness: .78, roughness: .28 });
  for (const sx of [-1, 1]) {
    for (const z of [-4.9, 4.9]) {
      const base = new THREE.Mesh(roundedWallGeo(.47, .64, .47, .06), masonry);
      const cap = new THREE.Mesh(roundedWallGeo(.57, .15, .57, .05), masonry);
      base.position.set(sx * 6.78, .31, z); cap.position.set(sx * 6.78, .66, z);
      scene.add(base, cap);
    }
    const portal = new THREE.Mesh(new THREE.TorusGeometry(.42, .055, 10, 28, Math.PI), brass);
    portal.rotation.y = Math.PI / 2; portal.position.set(sx * 6.55, .36, 0); scene.add(portal);
  }

  const camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, .1, 80);
  camera.userData.customFit = true;
  const cameraElevation = THREE.MathUtils.degToRad(48);
  function fitBoard(width = innerWidth, height = innerHeight) {
    const aspect = width / height;
    const verticalSafeArea = .78;
    const horizontalSafeArea = .92;
    const tanHalfFov = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
    const boardWidth = W * TILE + .9;
    const floorDepth = H * TILE + 1.1;
    const boardDepth = floorDepth * Math.sin(cameraElevation);
    const nearEdge = floorDepth / 2 * Math.cos(cameraElevation);
    const distance = Math.max(
      boardWidth / (2 * tanHalfFov * aspect * horizontalSafeArea),
      boardDepth / (2 * tanHalfFov * verticalSafeArea),
    ) + nearEdge;
    camera.aspect = aspect;
    camera.position.set(0, Math.sin(cameraElevation) * distance, Math.cos(cameraElevation) * distance);
    camera.lookAt(0, 0, 0);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  }
  fitBoard();
  const removeResizeListener = ctx.renderer.onResize?.((width, height) => fitBoard(width, height));
  const fx = new Fx(scene, ctx.renderer.preset.particles, 450);

  const firefly = new THREE.Group(); scene.add(firefly);
  // Glowing sapphire phase-shield aura around runner during Spore Dash
  const dashAura = new THREE.Group();
  const dashRingMat = new THREE.MeshBasicMaterial({ color: 0x8fb3d9, transparent: true, opacity: .82, side: THREE.DoubleSide, toneMapped: false, depthWrite: false });
  const dashRing = new THREE.Mesh(new THREE.RingGeometry(.3, .42, 28), dashRingMat);
  dashRing.rotation.x = -Math.PI / 2;
  dashRing.position.y = -.26;
  const dashGlow = glowSprite('#4a78c2', 1.3, .72);
  dashGlow.position.y = .08;
  dashAura.add(dashRing, dashGlow);
  dashAura.visible = false;
  firefly.add(dashAura);

  let runnerAnimator = null;
  let lanternProp = null;
  loadCustomAvatar(Save.settings.avatar).then(avatar => {
    if (disposed) return;
    avatar.root.scale.setScalar(.51);
    avatar.root.position.y = -.35;
    const leftArm = avatarArm(avatar.root, 'Left');
    const rightArm = avatarArm(avatar.root, 'Right');
    if (leftArm) poseAvatarFingers(leftArm, EQUIPMENT_GRIPS.relaxed);
    if (rightArm) poseAvatarFingers(rightArm, EQUIPMENT_GRIPS.mallet);
    const rightHand = avatarBone(avatar.root, 'RightHand', 'Palm.R');
    lanternProp = makeSporeLantern();
    if (rightHand) {
      lanternProp.wand.rotation.x = Math.PI / 2;
      lanternProp.wand.position.set(0, .04, .04);
      rightHand.add(lanternProp.wand);
    } else {
      lanternProp.wand.position.set(.26, .75, .24);
      avatar.root.add(lanternProp.wand);
    }
    firefly.add(avatar.root);
    runnerAnimator = avatar.animator;
  }).catch(error => console.warn('Runner avatar unavailable', error));

  const wallGeo = roundedWallGeo(TILE * .92, .43, TILE * .92);
  const capGeo = roundedWallGeo(TILE * .97, .10, TILE * .97, .07);
  const wallMats = { moss: null, grass: null, rock: null };
  let wallMat = null;
  const wallTopMat = masonry;
  const pelletMat = new THREE.MeshStandardMaterial({ color: 0xd7b77a, emissive: 0xd7b77a, emissiveIntensity: .55, roughness: .35 });
  const powerMat = new THREE.MeshPhysicalMaterial({ color: 0x8fb3d9, emissive: 0x4a78c2, emissiveIntensity: .78, roughness: .2, clearcoat: 1 });
  const keyLight = new THREE.PointLight(0xd8e8ff, 0, 14); keyLight.position.set(0, 4, 0); scene.add(keyLight);
  const themeProps = [];

  function applyCourseTheme(c) {
    floorMat.map?.dispose(); floorMat.map = pavingTexture(c.floor); floorMat.map.wrapS = floorMat.map.wrapT = THREE.RepeatWrapping; floorMat.map.repeat.set(4, 3); floorMat.needsUpdate = true;
    const [set, color] = c.wall;
    wallMat = wallMats[set] || (wallMats[set] = pbr(set, { repeat: 1, color, map: false, roughness: .8 }));
    wallMat.color.setHex(color);
    masonry.color.setHex(c.cap);
    pelletMat.color.setHex(c.spore); pelletMat.emissive.setHex(c.spore);
    keyLight.color.setHex(c.light); keyLight.intensity = 18;
    for (const p of themeProps) scene.remove(p);
    themeProps.length = 0;
    const add = o => { scene.add(o); themeProps.push(o); return o; };
    const ring = [[-6.9, -3], [-6.9, 3], [6.9, -3], [6.9, 3], [-3.5, -5.1], [0, -5.1], [3.5, -5.1], [-3.5, 5.1], [3.5, 5.1]];
    if (c.props === 'lanterns') {
      for (const [lx, lz] of ring) {
        const post = add(new THREE.Mesh(new THREE.CylinderGeometry(.03, .04, 1.1, 8), brass)); post.position.set(lx, .45, lz);
        const lamp = add(new THREE.Mesh(new THREE.SphereGeometry(.13, 14, 10), new THREE.MeshBasicMaterial({ color: 0xd7b77a, toneMapped: false }))); lamp.position.set(lx, 1.05, lz);
        const glow = add(glowSprite('#d7b77a', 1.1, .5)); glow.position.set(lx, 1.05, lz);
      }
    } else if (c.props === 'arches') {
      for (const [lx, lz] of ring) {
        const arch = add(new THREE.Mesh(new THREE.TorusGeometry(.42, .035, 8, 24, Math.PI), brass));
        arch.position.set(lx, .55, lz); arch.rotation.y = Math.abs(lx) > 6 ? Math.PI / 2 : 0;
        for (const side of [-1, 1]) {
          const leg = add(new THREE.Mesh(new THREE.CylinderGeometry(.03, .03, .55, 6), brass));
          leg.position.set(lx + (Math.abs(lx) > 6 ? 0 : side * .42), .27, lz + (Math.abs(lx) > 6 ? side * .42 : 0));
        }
      }
      for (const [lx, lz] of ring.slice(0, 4)) {
        const urn = add(new THREE.Mesh(new THREE.CylinderGeometry(.22, .14, .4, 14), masonry)); urn.position.set(lx, .2, lz);
        const fern = add(new THREE.Mesh(new THREE.ConeGeometry(.32, .6, 7), new THREE.MeshStandardMaterial({ color: 0x3f9a5a, roughness: .8 }))); fern.position.set(lx, .7, lz);
      }
    } else if (c.props === 'crystals') {
      const crystalMat = new THREE.MeshPhysicalMaterial({ color: 0xb48aff, emissive: 0x6a2aff, emissiveIntensity: .45, roughness: .1, clearcoat: 1, transparent: true, opacity: .9 });
      for (const [lx, lz] of ring) for (let k = 0; k < 3; k++) {
        const crystal = add(new THREE.Mesh(new THREE.ConeGeometry(.12 + k * .03, .6 + k * .25, 6), crystalMat));
        crystal.position.set(lx + (k - 1) * .16, .25 + k * .1, lz + (k % 2) * .1); crystal.rotation.z = (k - 1) * .3;
      }
    } else {
      const hedge = new THREE.MeshStandardMaterial({ color: 0x2e6b3a, roughness: .9 });
      for (const [lx, lz] of ring) {
        const planter = add(new THREE.Mesh(new THREE.BoxGeometry(.4, .3, .4), masonry)); planter.position.set(lx, .15, lz);
        const ball = add(new THREE.Mesh(new THREE.SphereGeometry(.3, 14, 10), hedge)); ball.position.set(lx, .55, lz);
        const top = add(new THREE.Mesh(new THREE.SphereGeometry(.18, 12, 8), hedge)); top.position.set(lx, .9, lz);
      }
    }
  }

  let walls, caps, pellets, powers, pelletSlots = new Map(), map, remaining = 0;
  const beetles = [], decor = [];
  const fruit = bonusFruit(); scene.add(fruit); fruit.visible = false;
  let x = 7, y = 9, dirName = 'right', score = 0, lives = 3, level = 1, state = 'ready', time = 0, bugClock = 0, power = 0, invuln = 0, chain = 0, disposed = false, generation = 0, fruitNext = 7;
  let queuedTurn = null, lastInput = null, queueUntil = 0, levelStarted = 0, paused = false;

  // Continuous tile-traversal state for arcade maze glide & synced arrival
  let moving = false, moveFromX = 7, moveFromY = 9, moveToX = 7, moveToY = 9, moveProgress = 0, stepDur = .125, arrivedOnTile = true, runHold = 0;

  // Spore Dash: a short burst of speed + phase shield on a cooldown.
  let dash = 0, dashCooldown = 0, streak = 0, lastPelletAt = -9, dashes = 0;
  const DASH_TIME = 1.15, DASH_COOLDOWN = 6;
  let course = courses[0];

  // Live Spore Dash cooldown arc HUD indicator
  const dashHud = document.createElement('div');
  dashHud.style.cssText = 'position:fixed;bottom:max(14px,env(safe-area-inset-bottom));left:50%;transform:translateX(-50%);z-index:18;display:none;align-items:center;gap:8px;padding:6px 12px 6px 8px;border-radius:999px;background:rgba(13,19,36,.88);border:1px solid rgba(143,179,217,.45);box-shadow:0 4px 16px rgba(0,0,0,.45);pointer-events:none;font-family:system-ui,sans-serif;color:#e2e8f0;font-size:11px;font-weight:800;letter-spacing:.07em;white-space:nowrap';
  dashHud.innerHTML = `<svg width="24" height="24" viewBox="0 0 24 24" style="display:block"><circle cx="12" cy="12" r="9" fill="none" stroke="rgba(143,179,217,.22)" stroke-width="3"/><circle data-arc cx="12" cy="12" r="9" fill="none" stroke="#8fb3d9" stroke-width="3" stroke-linecap="round" stroke-dasharray="56.55" stroke-dashoffset="0" transform="rotate(-90 12 12)"/></svg><span data-lbl>DASH READY</span>`;
  document.body.append(dashHud);
  const dashArc = dashHud.querySelector('[data-arc]');
  const dashLbl = dashHud.querySelector('[data-lbl]');
  const ARC_CIRC = 56.55;

  function updateDashHud() {
    const show = state === 'playing' && !paused;
    dashHud.style.display = show ? 'flex' : 'none';
    if (!show) return;
    if (dash > 0) {
      const frac = dash / DASH_TIME;
      dashArc.setAttribute('stroke', '#d7b77a');
      dashArc.setAttribute('stroke-dashoffset', (ARC_CIRC * (1 - frac)).toFixed(2));
      dashLbl.textContent = 'PHASE SHIELD';
      dashLbl.style.color = '#d7b77a';
      dashHud.style.borderColor = 'rgba(215,183,122,.8)';
    } else if (dashCooldown > 0) {
      const readyFrac = 1 - dashCooldown / DASH_COOLDOWN;
      dashArc.setAttribute('stroke', '#4a78c2');
      dashArc.setAttribute('stroke-dashoffset', (ARC_CIRC * (1 - readyFrac)).toFixed(2));
      dashLbl.textContent = `DASH ${Math.ceil(dashCooldown)}s`;
      dashLbl.style.color = '#94a3b8';
      dashHud.style.borderColor = 'rgba(74,120,194,.4)';
    } else {
      dashArc.setAttribute('stroke', '#8fb3d9');
      dashArc.setAttribute('stroke-dashoffset', '0');
      dashLbl.textContent = 'DASH READY';
      dashLbl.style.color = '#e2e8f0';
      dashHud.style.borderColor = 'rgba(143,179,217,.65)';
    }
  }

  const overlay = document.createElement('div');
  overlay.style.cssText = 'position:fixed;inset:0;display:none;align-items:center;justify-content:center;pointer-events:auto;z-index:20;font-family:system-ui,sans-serif;background:rgba(4,8,18,.68);backdrop-filter:blur(4px)';
  document.body.append(overlay);
  function showLevelComplete(bonusPts, bonusTickets) {
    overlay.innerHTML = `<div style="background:rgba(13,19,36,.96);border:2px solid #d7b77a;border-radius:16px;padding:22px 28px;text-align:center;color:#fff;box-shadow:0 0 36px rgba(215,183,122,.35);max-width:380px">
      <div style="font-size:26px;font-weight:900;color:#d7b77a;letter-spacing:1.5px">LEVEL ${level} COMPLETE!</div>
      <div style="margin-top:4px;color:#cbd5e1">${course.name} · Up next ${courses[level % courses.length].name}</div>
      <div style="margin-top:8px;font-size:14px;color:#8fb3d9">ALL PELLETS COLLECTED</div>
      <div style="margin-top:12px;font-size:15px;color:#e2e8f0">Bonus: <b style="color:#8fc4a4">+${bonusPts} PTS</b> · <b style="color:#d7b77a">+${bonusTickets} TICKETS</b></div>
      <div style="margin-top:6px;font-size:12px;color:#94a3b8">Total Score: ${score}</div>
      <button data-next-lvl="1" style="margin-top:16px;padding:10px 22px;border-radius:10px;border:0;background:linear-gradient(90deg,#8fb3d9,#8fc4a4);color:#04101d;font-weight:900;font-size:14px;cursor:pointer">NEXT LEVEL (SPACE)</button>
    </div>`;
    overlay.style.display = 'flex';
  }
  function hideOverlay() { overlay.style.display = 'none'; overlay.innerHTML = ''; }
  function advanceLevel() {
    if (state !== 'levelcomplete') return;
    hideOverlay();
    level++;
    state = 'playing';
    build();
  }
  overlay.addEventListener('click', e => {
    if (e.target.closest('[data-next-lvl]')) advanceLevel();
  });

  const dummy = new THREE.Object3D();
  const place = (mesh, i, gx, gy, scale = 1) => {
    dummy.position.copy(pos(gx, gy));
    dummy.position.y = mesh === walls?.mesh ? .28 : mesh === caps?.mesh ? .066 : .13;
    dummy.scale.setScalar(scale); dummy.updateMatrix(); mesh.setMatrixAt(i, dummy.matrix);
  };

  function removeLevel() {
    for (const part of [walls, caps, pellets, powers]) if (part) { scene.remove(part.mesh); if (part !== walls && part !== caps) part.mesh.geometry.dispose(); }
    for (const bug of beetles) scene.remove(bug.mesh); beetles.length = 0;
    for (const d of decor) scene.remove(d); decor.length = 0;
  }

  function resetRunnerStep(gx, gy) {
    x = gx; y = gy;
    moveFromX = gx; moveFromY = gy;
    moveToX = gx; moveToY = gy;
    moveProgress = 0;
    moving = false;
    arrivedOnTile = true;
    runHold = 0;
    firefly.position.copy(pos(gx, gy));
  }

  function build() {
    removeLevel(); generation++; const currentGeneration = generation;
    course = courses[(level - 1) % courses.length];
    scene.background.setHex(course.sky);
    scene.fog.color.copy(scene.background);
    applyCourseTheme(course);
    map = maze(1984 + level * 307, course.loops);
    dirName = 'right'; power = 0; chain = 0; bugClock = 0; invuln = 0;
    queuedTurn = null;
    lastInput = null;
    levelStarted = time;
    resetRunnerStep(7, 9);

    // BFS from spawn (7, 9) so every pellet is guaranteed reachable
    const reachable = new Set([idx(x, y)]);
    const bfs = [[x, y]];
    for (let i = 0; i < bfs.length; i++) {
      const [cx, cy] = bfs[i];
      for (const n of neighbors(map, cx, cy)) {
        const k = idx(n.x, n.y);
        if (!reachable.has(k)) { reachable.add(k); bfs.push([n.x, n.y]); }
      }
    }
    const wallCells = [], pelletCells = [], powerCells = [];
    for (let gy = 0; gy < H; gy++) for (let gx = 0; gx < W; gx++) {
      if (!map[idx(gx, gy)]) wallCells.push([gx, gy]);
      else if (!(gx === 7 && gy === 9) && reachable.has(idx(gx, gy))) ((gx === 1 || gx === 13) && (gy === 1 || gy === 9) ? powerCells : pelletCells).push([gx, gy]);
    }
    const make = (geometry, material, cells) => ({ mesh: new THREE.InstancedMesh(geometry, material, cells.length), cells });
    walls = make(wallGeo, wallMat, wallCells);
    caps = make(capGeo, wallTopMat, wallCells);
    pellets = make(new THREE.SphereGeometry(.07, 10, 8), pelletMat, pelletCells);
    powers = make(new THREE.IcosahedronGeometry(.16, 1), powerMat, powerCells);
    pelletSlots = new Map(); remaining = pelletCells.length + powerCells.length;
    for (const part of [walls, caps, pellets, powers]) {
      part.cells.forEach(([gx, gy], i) => { place(part.mesh, i, gx, gy); if (part === pellets || part === powers) pelletSlots.set(idx(gx, gy), { part, i, power: part === powers }); });
      part.mesh.instanceMatrix.needsUpdate = true; scene.add(part.mesh);
    }
    const corners = [[1, 1], [13, 1], [1, 9], [13, 9]];
    const rivals = ['raccoon', 'robot', 'spider', 'bat'];
    for (const [i, asset] of rivals.entries()) {
      const [bx, by] = course.patrols[i];
      const root = new THREE.Group();
      root.position.copy(pos(bx, by)); scene.add(root);
      const bug = { x: bx, y: by, mesh: root, scatter: corners[i], role: i, active: true, eaten: false, stun: 0 };
      beetles.push(bug);
      model(asset, { height: i === 1 ? .69 : .58 }).then(figure => {
        if (disposed || generation !== currentGeneration) return;
        root.add(figure);
        bug.animator = new Animator(figure);
        bug.animator.play(i === 3 ? 'Flying' : 'Walking', { fade: 0 });
      }).catch(error => console.warn('Garden rival unavailable', error));
    }
    for (const [dx, dz] of [[-7.05, -4.4], [7.05, -4.4], [-7.05, 4.4], [7.05, 4.4]]) {
      model('mushroom', { height: 1.05 }).then(figure => { if (disposed || generation !== currentGeneration) return; figure.position.set(dx, 0, dz); scene.add(figure); decor.push(figure); }).catch(() => {});
    }

    // Subtle dynamic warp/spore burst on course progression
    if (level > 1) {
      fx.ring(firefly.position, course.spore, 1.35, .5);
      fx.burst(firefly.position, course.spore, 22, { speed: 2.2 });
      for (const sx of [-1, 1]) {
        const portalPos = new THREE.Vector3(sx * 6.55, .42, 0);
        fx.ring(portalPos, 0x8fb3d9, .95, .45);
        fx.burst(portalPos, 0x8fb3d9, 10, { speed: 1.6 });
      }
    }

    fruit.visible = false; fruitNext = time + 1; fruit.position.copy(pos(7, 5)); fruit.position.y = .28;
    ctx.hud({ score, hi: Save.hi('spore-runner'), level: `LEVEL ${level} · ${remaining} DOTS`, lives: '♥'.repeat(lives), title: course.name.toUpperCase() });
    updateDashHud();
  }

  function spiritTarget(bug) {
    if (bug.eaten) return { x: 7, y: 5 };
    // Every new board opens with room to steer before the rivals start chasing.
    if (((time - levelStarted) % 22) < Math.max(4, 7 - level * .6))
      return { x: bug.scatter[0], y: bug.scatter[1] };
    const [dx, dy] = dirs[dirName] || [0, 0];
    if (bug.role === 0) return { x, y };
    if (bug.role === 1) return { x: THREE.MathUtils.clamp(x + dx * 3, 1, W - 2), y: THREE.MathUtils.clamp(y + dy * 3, 1, H - 2) };
    if (bug.role === 2) return { x: THREE.MathUtils.clamp(14 - x, 1, W - 2), y: THREE.MathUtils.clamp(10 - y, 1, H - 2) };
    const dist = Math.abs(bug.x - x) + Math.abs(bug.y - y);
    return dist > 5 ? { x, y } : { x: bug.scatter[0], y: bug.scatter[1] };
  }

  function pickup() {
    if (state !== 'playing') return;
    const slot = pelletSlots.get(idx(x, y)); if (!slot) return;
    pelletSlots.delete(idx(x, y)); remaining--;
    place(slot.part.mesh, slot.i, x, y, .001); slot.part.mesh.instanceMatrix.needsUpdate = true;
    score += slot.power ? 50 : 10; Audio.sfx(slot.power ? 'power' : 'chomp');
    streak = time - lastPelletAt < .45 ? streak + 1 : 1; lastPelletAt = time;
    if (streak >= 10 && streak % 10 === 0) { score += streak * 5; fx.burst(firefly.position, course.spore, 10, { speed: 1.5 }); }
    if (slot.power) { power = Math.max(3.5, 7 - (level - 1) * 0.4); chain = 0; fx.ring(firefly.position, 0x8fb3d9, .85); }
    if (score >= 10000) ctx.achieve('spore-runner:score');
    hudLine();
    if (remaining === 0) {
      const bonusPts = level * 250;
      const bonusTickets = Math.min(35, 5 + level * 2);
      score += bonusPts;
      Save.addTickets(bonusTickets);
      ctx.hud({ score, level: `LEVEL ${level} COMPLETE!` });
      Audio.sfx('levelup');
      fx.burst(firefly.position, 0xd7b77a, 28);
      state = 'levelcomplete';
      updateDashHud();
      showLevelComplete(bonusPts, bonusTickets);
    }
  }

  function hudLine() {
    const dashText = dash > 0 ? 'DASH!' : dashCooldown > 0 ? `DASH ${Math.ceil(dashCooldown)}s` : 'DASH READY';
    ctx.hud({ score, level: `LEVEL ${level} · ${remaining} DOTS · ${dashText}${streak >= 10 ? ` · STREAK ${streak}` : ''}` });
  }

  function hurt() {
    if (invuln > 0) return;
    lives--; invuln = 2; dash = 0; streak = 0; Audio.sfx('die'); fx.explosion(firefly.position, 0x8fb3d9, .7);
    resetRunnerStep(7, 9);
    queuedTurn = null;
    lastInput = null;
    ctx.hud({ lives: '♥'.repeat(Math.max(lives, 0)) });
    if (lives <= 0) { state = 'over'; updateDashHud(); ctx.gameOver(score); }
  }

  function collision() {
    for (const bug of beetles) {
      if (!bug.active || bug.eaten || bug.x !== x || bug.y !== y) continue;
      if (power > 0) {
        bug.eaten = true; bug.stun = 0; chain++; score += 200 * 2 ** (chain - 1);
        Audio.sfx('pop'); fx.burst(bug.mesh.position, 0x8fb3d9, 20); ctx.hud({ score });
        if (chain === 4) ctx.achieve('spore-runner:chain');
      } else if (dash > 0) {
        // Spore Dash phase-shield + micro-stun pulse
        if (bug.stun <= 0) {
          bug.stun = 2.0;
          score += 75;
          invuln = Math.max(invuln, .45);
          Audio.sfx('zap', { vol: .32 });
          fx.ring(bug.mesh.position, 0x4a78c2, 1.0, .38);
          fx.burst(bug.mesh.position, 0x8fb3d9, 16, { speed: 2.2 });
          ctx.hud({ score });
        }
      } else {
        hurt();
      }
    }
  }

  function stepDuration() {
    return (.125 - Math.min(.027, (level - 1) * .003)) * (dash > 0 ? .6 : 1);
  }

  function startStepTo(next, carryProgress = 0) {
    // Emit subtle warp burst when crossing the side portal tunnel
    if (Math.abs(next.x - x) > 1) {
      fx.ring(pos(next.x, next.y), 0x8fb3d9, .85, .35);
      fx.burst(pos(next.x, next.y), 0x4a78c2, 10, { speed: 1.8 });
    }
    moveFromX = x; moveFromY = y;
    moveToX = next.x; moveToY = next.y;
    dirName = next.d;
    stepDur = stepDuration();
    moveProgress = Math.min(.95, carryProgress);
    moving = true;
    arrivedOnTile = false;
  }

  function arriveAtTile(tx, ty) {
    x = tx; y = ty;
    arrivedOnTile = true;
    pickup();
    if (state !== 'playing') return;
    collision();
    if (state !== 'playing') return;
    if (fruit.visible && x === 7 && y === 5) {
      fruit.visible = false; fruitNext = time + 18; score += 500;
      Audio.sfx('pickup'); fx.burst(fruit.position, 0xff4062, 24);
      ctx.hud({ score });
    }
  }

  function update(dt) {
    if (paused) return;
    if (state === 'levelcomplete') {
      dt = Math.min(dt, .05);
      fx.update(dt, camera);
      if (Input.pressed('fire') || Input.pressed('interact')) advanceLevel();
      return;
    }
    if (state !== 'playing') return;
    dt = Math.min(dt, .05); time += dt; bugClock -= dt; power -= dt; invuln -= dt;

    if (!fruit.visible && time >= fruitNext) {
      fruit.visible = true;
      fx.burst(fruit.position, 0xd7b77a, 10, { speed: 1.2 });
    }
    if (fruit.visible) { fruit.rotation.y += dt * 1.7; fruit.position.y = .28 + Math.sin(time * 5) * .055; }

    // Pulse corner power orbs.
    if (powers) {
      const s = 1 + Math.sin(time * 6) * .22;
      powers.cells.forEach(([gx, gy], i) => {
        if (pelletSlots.has(idx(gx, gy))) { place(powers.mesh, i, gx, gy, s); }
      });
      powers.mesh.instanceMatrix.needsUpdate = true;
    }

    const prevDash = dash;
    dash = Math.max(0, dash - dt);
    if (dashCooldown > 0) { dashCooldown = Math.max(0, dashCooldown - dt); if (dashCooldown === 0) hudLine(); }
    if (prevDash > 0 && dash === 0) hudLine();
    if (Input.pressed('fire') && dashCooldown <= 0) {
      dash = DASH_TIME; dashCooldown = DASH_COOLDOWN; dashes++;
      Audio.sfx('power'); fx.ring(firefly.position, 0x4a78c2, .85);
      fx.burst(firefly.position, 0x8fb3d9, 14, { speed: 2.0 });
      hudLine();
    }
    updateDashHud();

    // Update runner sapphire dash aura & lantern glow
    dashAura.visible = dash > 0;
    if (dash > 0) {
      dashRing.rotation.z = time * 5.5;
      const pulse = 1 + Math.sin(time * 18) * .12;
      dashRing.scale.setScalar(pulse);
      dashRingMat.opacity = .55 + Math.sin(time * 14) * .25;
      dashGlow.material.opacity = .55 + Math.sin(time * 12) * .2;
    }
    if (lanternProp) {
      lanternProp.orb.rotation.y = time * 2.4;
      const lanternScale = dash > 0 ? 1.35 : 1 + Math.sin(time * 5) * .1;
      lanternProp.halo.scale.setScalar(.62 * lanternScale);
    }

    const direction = Input.dir4();
    const fresh = Object.keys(dirs).find(key => Input.pressed(key));
    const requested = fresh || (direction !== lastInput ? direction : null);
    if (requested) {
      queuedTurn = requested;
      queueUntil = time + .78;
    }
    lastInput = direction;
    if (queuedTurn && time > queueUntil) queuedTurn = null;

    // Instant 180-degree reversal mid-corridor
    const revIntent = requested || direction;
    if (moving && revIntent && revIntent === opposite[dirName]) {
      const tmpX = moveFromX, tmpY = moveFromY;
      moveFromX = moveToX; moveFromY = moveToY;
      moveToX = tmpX; moveToY = tmpY;
      dirName = revIntent;
      moveProgress = Math.max(0, 1 - moveProgress);
      if (moveProgress < .55) {
        x = moveFromX; y = moveFromY;
        arrivedOnTile = true;
      }
      if (queuedTurn === revIntent) queuedTurn = null;
    }

    // Continuous classic maze movement & synced tile arrival
    if (moving) {
      stepDur = stepDuration();
      moveProgress += dt / stepDur;
      if (!arrivedOnTile && moveProgress >= .55) {
        arriveAtTile(moveToX, moveToY);
        if (state !== 'playing') return;
      }
      while (moving && moveProgress >= 1) {
        const carry = moveProgress - 1;
        if (!arrivedOnTile) {
          arriveAtTile(moveToX, moveToY);
          if (state !== 'playing') return;
        }
        const paths = neighbors(map, x, y);
        const next = paths.find(path => path.d === queuedTurn)
          || paths.find(path => path.d === direction)
          || paths.find(path => path.d === dirName);
        if (next) {
          if (next.d === queuedTurn) queuedTurn = null;
          startStepTo(next, carry);
        } else {
          moving = false;
          moveProgress = 0;
          moveFromX = moveToX = x;
          moveFromY = moveToY = y;
        }
      }
    } else {
      const paths = neighbors(map, x, y);
      const next = paths.find(path => path.d === queuedTurn)
        || paths.find(path => path.d === direction);
      if (next) {
        if (next.d === queuedTurn) queuedTurn = null;
        startStepTo(next, 0);
      }
    }

    // Smooth visual position synced to step progress (including side warp wrap)
    if (moving) {
      const pFrom = pos(moveFromX, moveFromY);
      const pTo = pos(moveToX, moveToY);
      if (Math.abs(moveToX - moveFromX) > 1) {
        const dirSign = moveToX === 0 ? 1 : -1;
        let gx = moveFromX + dirSign * moveProgress;
        if (gx < -.5) gx += W;
        if (gx >= W - .5) gx -= W;
        firefly.position.set((gx - 7) * TILE, .35, pFrom.z);
      } else {
        firefly.position.lerpVectors(pFrom, pTo, THREE.MathUtils.clamp(moveProgress, 0, 1));
      }
      runHold = .14;
    } else {
      firefly.position.copy(pos(x, y));
      runHold = Math.max(0, runHold - dt);
    }

    const faceMap = { up: Math.PI, down: 0, left: -Math.PI / 2, right: Math.PI / 2 };
    const turn = (faceMap[dirName] ?? 0) - firefly.rotation.y;
    firefly.rotation.y += Math.atan2(Math.sin(turn), Math.cos(turn)) * (1 - Math.exp(-dt * 24));
    runnerAnimator?.play((moving || runHold > 0) ? 'Running' : 'Idle', { fade: .08, speed: dash > 0 ? 1.5 : power > 0 ? 1.36 : 1.15 });
    runnerAnimator?.update(dt);
    firefly.visible = invuln <= 0 || Save.settings.reducedMotion || Math.floor(time * 8) % 2 === 0;
    if (dash > 0 && Math.floor(time * 30) !== Math.floor((time - dt) * 30)) fx.burst(firefly.position, 0x8fb3d9, 2, { speed: .4 });
    if (pellets) pellets.mesh.position.y = Math.sin(time * 3) * .025;

    for (const bug of beetles) if (bug.stun > 0) bug.stun = Math.max(0, bug.stun - dt);
    if (bugClock <= 0) {
      bugClock = power > 0 ? .49 : Math.max(.225, .43 - (level - 1) * .024);
      for (const bug of beetles) if (bug.active && bug.stun <= 0) {
        const next = nextStep(map, bug, spiritTarget(bug), power > 0 && !bug.eaten);
        if (next.x !== bug.x || next.y !== bug.y) {
          const dx = next.x - bug.x;
          bug.mesh.rotation.y = Math.atan2(Math.abs(dx) > 1 ? -Math.sign(dx) : dx, next.y - bug.y);
        }
        bug.x = next.x; bug.y = next.y;
        if (bug.eaten && bug.x === 7 && bug.y === 5) bug.eaten = false;
        collision();
      }
    }
    for (const bug of beetles) if (bug.active) {
      const targetP = pos(bug.x, bug.y);
      if (bug.mesh.position.distanceTo(targetP) > 4) bug.mesh.position.copy(targetP);
      else bug.mesh.position.lerp(targetP, Math.min(1, dt * 9));
      if (bug.stun <= 0) bug.animator?.update(dt);
      else bug.mesh.rotation.y += dt * 7;
      const blink = power > 0 && power < 2 && Math.floor(time * 8) % 2 === 0;
      bug.mesh.visible = !blink || Save.settings.reducedMotion;
      if (!bug.eyes) {
        bug.eyes = new THREE.Group();
        for (const ex of [-.08, .08]) {
          const eye = new THREE.Mesh(new THREE.SphereGeometry(.07, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffffff }));
          const pupil = new THREE.Mesh(new THREE.SphereGeometry(.035, 8, 6), new THREE.MeshBasicMaterial({ color: 0x1a2a6a }));
          eye.position.set(ex, .32, 0); pupil.position.set(ex, .32, .05); bug.eyes.add(eye, pupil);
        }
        bug.halo = new THREE.Mesh(new THREE.RingGeometry(.28, .35, 24), new THREE.MeshBasicMaterial({ color: 0x6ab8ff, transparent: true, opacity: .85, side: THREE.DoubleSide, depthWrite: false }));
        bug.halo.rotation.x = -Math.PI / 2; bug.halo.position.y = .03;
        bug.mesh.add(bug.eyes, bug.halo);
      }
      bug.eyes.visible = bug.eaten;
      bug.halo.visible = (power > 0 || bug.stun > 0) && !bug.eaten;
      if (bug.halo.visible) bug.halo.material.color.setHex(bug.stun > 0 ? 0x4a78c2 : 0x8fb3d9);
      bug.mesh.children.forEach(child => { if (child !== bug.eyes && child !== bug.halo) child.visible = !bug.eaten; });
      bug.mesh.scale.setScalar(power > 0 && !bug.eaten ? .79 : 1);
      bug.mesh.position.y = bug.role === 3 ? .38 + Math.sin(time * 6) * .07 : 0;
    }
    fx.update(dt, camera);
  }

  return { id: 'spore-runner', title: 'SPORE RUNNER', scene, camera,
    start() { state = 'playing'; Save.countPlay('spore-runner'); ctx.achieve('spore-runner:play'); build(); },
    update, render() {}, pause() { paused = true; updateDashHud(); }, resume() { paused = false; updateDashHud(); },
    restart() { hideOverlay(); score = 0; lives = 3; level = 1; time = 0; paused = false; dash = 0; dashCooldown = 0; streak = 0; state = 'playing'; build(); },
    dispose() { disposed = true; removeResizeListener?.(); hideOverlay(); overlay.remove(); dashHud.remove(); fx.dispose(); removeLevel(); for (const p of themeProps) scene.remove(p); disposeTree(scene); wallGeo.dispose(); capGeo.dispose(); },
    qaCompleteBoard() {
      if (state !== 'playing') return false;
      for (const cell of [...pelletSlots.keys()]) {
        if (state !== 'playing') break;
        x = cell % W;
        y = Math.floor(cell / W);
        firefly.position.copy(pos(x, y));
        pickup();
      }
      return state === 'levelcomplete';
    },
    qaHurt() {
      if (state !== 'playing') return false;
      hurt();
      return true;
    },
    qa() {
      return {
        id: 'spore-runner', score, lives, level, state,
        enemies: beetles.filter(b => b.active && !b.eaten).length,
        course: course.name,
        mazeSize: [W, H],
        pellets: [...pelletSlots].map(([cell, slot]) => ({ cell, power: slot.power })),
        rivals: beetles.map(bug => ({ cell: idx(bug.x, bug.y), eaten: bug.eaten, stunned: bug.stun > 0 })),
        remaining, cell: [x, y], direction: dirName, queuedTurn, avatarReady: !!runnerAnimator, fruitVisible: fruit.visible, invuln, shotsFired: 0, bullets: 0,
        player: firefly.position.toArray(), elapsed: time, power, dash, dashCooldown, dashes, streak, theme: course.props,
        mapSignature: [...map].map(cell => cell ? '1' : '0').join(''),
        camera: { aspect: camera.aspect, fov: camera.fov, position: camera.position.toArray() },
        boardCorners: [[0, 0], [W - 1, 0], [0, H - 1], [W - 1, H - 1]].map(([gx, gy]) =>
          pos(gx, gy).project(camera).toArray(),
        ),
      };
    },
  };
}

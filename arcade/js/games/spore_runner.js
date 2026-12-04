import * as THREE from 'three';
import { Input } from '../core/input.js';
import { Audio } from '../core/audio.js';
import { Save } from '../core/save.js';
import { Fx, glowSprite } from '../core/fx.js';
import { model } from '../core/assets.js';

const W = 15, H = 11, TILE = .86;
const idx = (x, y) => y * W + x;
const pos = (x, y) => new THREE.Vector3((x - 7) * TILE, .35, (y - 5) * TILE);
const dirs = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
const neighbors = (map, x, y) => Object.entries(dirs).map(([d, [dx, dy]]) => {
  let nx = x + dx, ny = y + dy;
  if (y === 5 && nx < 0) nx = W - 1;
  if (y === 5 && nx >= W) nx = 0;
  return { d, x: nx, y: ny };
}).filter(n => n.x >= 0 && n.x < W && n.y >= 0 && n.y < H && map[idx(n.x, n.y)] === 1);

function lanternSpirit(color) {
  const root = new THREE.Group();
  const robe = new THREE.MeshPhysicalMaterial({ color, emissive: color, emissiveIntensity: .52, roughness: .28, clearcoat: .75 });
  root.userData.robe = robe;
  root.userData.color = color;
  const body = new THREE.Mesh(new THREE.LatheGeometry([
    new THREE.Vector2(0, .27), new THREE.Vector2(.14, .25), new THREE.Vector2(.24, .15),
    new THREE.Vector2(.26, -.02), new THREE.Vector2(.24, -.21), new THREE.Vector2(.21, -.24),
  ], 18), robe);
  root.userData.body = body;
  root.add(body);
  const skirt = [];
  for (let i = 0; i < 6; i++) {
    const a = i * Math.PI * 2 / 6;
    const scallop = new THREE.Mesh(new THREE.SphereGeometry(.062, 10, 8), robe);
    scallop.position.set(Math.cos(a) * .18, -.22, Math.sin(a) * .18);
    root.add(scallop); skirt.push(scallop);
  }
  root.userData.skirt = skirt;
  const white = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const pupil = new THREE.MeshBasicMaterial({ color: 0x151e4b });
  const eyes = new THREE.Group();
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(.072, 12, 8), white);
    eye.scale.z = .55; eye.position.set(side * .09, .085, .218); eyes.add(eye);
    const dot = new THREE.Mesh(new THREE.SphereGeometry(.035, 10, 8), pupil);
    dot.position.set(side * .09, .085, .258); eyes.add(dot);
  }
  root.add(eyes);
  root.userData.eyes = eyes;
  return root;
}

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

function maze(seed) {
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
    if (map[idx(x, y)] || rand() >= .2) continue;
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
  for (let head = 0; head < queue.length; head++) {
    const node = queue[head];
    if (node.x === target.x && node.y === target.y) break;
    for (const n of neighbors(map, node.x, node.y)) {
      const key = idx(n.x, n.y); if (seen.has(key)) continue;
      seen.add(key); parent.set(key, idx(node.x, node.y)); queue.push(n);
    }
  }
  let key = idx(target.x, target.y), previous = parent.get(key);
  if (previous === undefined) return available[Math.floor(Math.random() * available.length)];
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
  const scene = new THREE.Scene(); scene.background = new THREE.Color('#040812');
  scene.fog = new THREE.FogExp2('#06101e', .028);
  scene.add(new THREE.HemisphereLight(0x90e0ff, 0x071522, 2.2));
  const moon = new THREE.DirectionalLight(0xc2daff, 2.2); moon.position.set(-5, 12, -6); scene.add(moon);
  for (const [x, z, c] of [[-5, -4, 0x39ff9a], [5, -4, 0xff4fd8], [-5, 4, 0x39d8ff], [5, 4, 0xffd86b]]) {
    const light = new THREE.PointLight(c, 8, 6.5, 2); light.position.set(x, 2, z); scene.add(light);
  }
  const floor = new THREE.Mesh(new THREE.BoxGeometry(14.6, .2, 11.4), new THREE.MeshPhysicalMaterial({ color: 0x03060d, roughness: .22, metalness: .42, clearcoat: .8 }));
  floor.position.y = -.1; scene.add(floor);
  // Subtle neon maze floor rim and wrap tunnel portal arches.
  const rimMat = new THREE.MeshBasicMaterial({ color: 0x246bff, toneMapped: false });
  for (const z of [-5.5, 5.5]) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(13.8, .05, .08), rimMat);
    bar.position.set(0, .03, z); scene.add(bar);
  }
  for (const sx of [-1, 1]) {
    const portal = new THREE.Mesh(new THREE.TorusGeometry(.42, .055, 8, 20, Math.PI), new THREE.MeshBasicMaterial({ color: 0x4af7ff, toneMapped: false }));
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
    const boardDepth = H * TILE * Math.sin(cameraElevation) + 1.1;
    const distance = Math.max(
      boardWidth / (2 * tanHalfFov * aspect * horizontalSafeArea),
      boardDepth / (2 * tanHalfFov * verticalSafeArea),
    );
    camera.aspect = aspect;
    camera.position.set(0, Math.sin(cameraElevation) * distance, Math.cos(cameraElevation) * distance);
    camera.lookAt(0, 0, 0);
    camera.updateProjectionMatrix();
  }
  fitBoard();
  const removeResizeListener = ctx.renderer.onResize?.((width, height) => fitBoard(width, height));
  const fx = new Fx(scene, ctx.renderer.preset.particles, 450);

  // Articulated chomping yellow Pac-hero.
  const firefly = new THREE.Group(); scene.add(firefly);
  const heroMat = new THREE.MeshPhysicalMaterial({ color: 0xffd62e, emissive: 0xa65200, emissiveIntensity: .45, roughness: .22, clearcoat: 1, side: THREE.DoubleSide });
  const upperJaw = new THREE.Mesh(new THREE.SphereGeometry(.3, 22, 14, 0, Math.PI * 2, 0, Math.PI * .52), heroMat);
  const lowerJaw = new THREE.Mesh(new THREE.SphereGeometry(.3, 22, 14, 0, Math.PI * 2, Math.PI * .48, Math.PI * .52), heroMat);
  firefly.add(upperJaw); firefly.add(lowerJaw);
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0x111122 });
  for (const sx of [-1, 1]) {
    const e = new THREE.Mesh(new THREE.SphereGeometry(.04, 8, 6), eyeMat);
    e.position.set(sx * .11, .16, .22); upperJaw.add(e);
  }
  const lamp = glowSprite('#ffdc60', .68, .5); lamp.position.y = .12; firefly.add(lamp);

  const wallGeo = roundedWallGeo(TILE * .92, .68, TILE * .92);
  const capGeo = roundedWallGeo(TILE * .94, .06, TILE * .94);
  const wallMat = new THREE.MeshPhysicalMaterial({ color: 0x1656de, emissive: 0x072684, emissiveIntensity: .75, metalness: .2, roughness: .26, clearcoat: .95 });
  const wallTopMat = new THREE.MeshBasicMaterial({ color: 0x54a2ff, toneMapped: false });
  const pelletMat = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
  const powerMat = new THREE.MeshBasicMaterial({ color: 0xff94e4, toneMapped: false });

  let walls, caps, pellets, powers, pelletSlots = new Map(), map, remaining = 0;
  const beetles = [], decor = [];
  const fruit = bonusFruit(); scene.add(fruit); fruit.visible = false;
  let x = 7, y = 9, dirName = 'right', score = 0, lives = 3, level = 1, state = 'ready', time = 0, moveClock = 0, bugClock = 0, power = 0, invuln = 0, chain = 0, disposed = false, generation = 0, fruitNext = 7, chompAngle = .3;
  let levelCompleteTimer = 0;

  const overlay = document.createElement('div');
  overlay.style.cssText = 'position:fixed;inset:0;display:none;align-items:center;justify-content:center;pointer-events:auto;z-index:20;font-family:system-ui,sans-serif;background:rgba(4,8,18,.68);backdrop-filter:blur(4px)';
  document.body.appendChild(overlay);
  function showLevelComplete(bonusPts, bonusTickets) {
    overlay.innerHTML = `<div style="background:rgba(10,16,34,.96);border:2px solid #ffe448;border-radius:16px;padding:22px 28px;text-align:center;color:#fff;box-shadow:0 0 36px rgba(255,228,72,.35);max-width:380px">
      <div style="font-size:26px;font-weight:900;color:#ffe448;letter-spacing:1.5px">LEVEL ${level} COMPLETE!</div>
      <div style="margin-top:8px;font-size:14px;color:#3ff6ff">ALL PELLETS COLLECTED</div>
      <div style="margin-top:12px;font-size:15px;color:#e2e8f0">Bonus: <b style="color:#59ff9f">+${bonusPts} PTS</b> · <b style="color:#ffe448">+${bonusTickets} TICKETS</b></div>
      <div style="margin-top:6px;font-size:12px;color:#94a3b8">Total Score: ${score}</div>
      <button data-next-lvl="1" style="margin-top:16px;padding:10px 22px;border-radius:10px;border:0;background:linear-gradient(90deg,#3ff6ff,#59ff9f);color:#04101d;font-weight:900;font-size:14px;cursor:pointer">NEXT LEVEL (SPACE)</button>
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
    dummy.position.y = mesh === walls?.mesh ? .36 : mesh === caps?.mesh ? .73 : .15;
    dummy.scale.setScalar(scale); dummy.updateMatrix(); mesh.setMatrixAt(i, dummy.matrix);
  };
  function removeLevel() {
    for (const part of [walls, caps, pellets, powers]) if (part) { scene.remove(part.mesh); if (part !== walls && part !== caps) part.mesh.geometry.dispose(); }
    for (const bug of beetles) scene.remove(bug.mesh); beetles.length = 0;
    for (const d of decor) scene.remove(d); decor.length = 0;
  }
  function build() {
    removeLevel(); generation++; const currentGeneration = generation;
    map = maze(1984 + level * 307); x = 7; y = 9; dirName = 'right'; power = 0; chain = 0; moveClock = 0; bugClock = 0; invuln = 0;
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
    pellets = make(new THREE.SphereGeometry(.058, 8, 6), pelletMat, pelletCells);
    powers = make(new THREE.SphereGeometry(.17, 12, 8), powerMat, powerCells);
    pelletSlots = new Map(); remaining = pelletCells.length + powerCells.length;
    for (const part of [walls, caps, pellets, powers]) {
      part.cells.forEach(([gx, gy], i) => { place(part.mesh, i, gx, gy); if (part === pellets || part === powers) pelletSlots.set(idx(gx, gy), { part, i, power: part === powers }); });
      part.mesh.instanceMatrix.needsUpdate = true; scene.add(part.mesh);
    }
    const corners = [[1, 1], [13, 1], [1, 9], [13, 9]];
    for (let i = 0; i < 4; i++) {
      const bx = [3, 5, 9, 11][i], by = 1;
      const root = lanternSpirit([0xff5478, 0x55e4ff, 0xffaa40, 0xd47fff][i]);
      root.position.copy(pos(bx, by)); scene.add(root);
      beetles.push({ x: bx, y: by, mesh: root, home: [7, 5], scatter: corners[i], role: i, active: true, eaten: false });
    }
    for (const [dx, dz] of [[-7.05, -4.4], [7.05, -4.4], [-7.05, 4.4], [7.05, 4.4]]) {
      model('mushroom', { height: 1.05 }).then(figure => { if (disposed || generation !== currentGeneration) return; figure.position.set(dx, 0, dz); scene.add(figure); decor.push(figure); }).catch(() => {});
    }
    firefly.position.copy(pos(x, y));
    fruit.visible = false; fruitNext = time + 1; fruit.position.copy(pos(7, 5)); fruit.position.y = .28;
    ctx.hud({ score, hi: Save.hi('spore-runner'), level: `LEVEL ${level} · ${remaining} DOTS`, lives: '♥'.repeat(lives), title: 'SPORE RUNNER' });
  }
  function spiritTarget(bug) {
    if (bug.eaten) return { x: 7, y: 5 };
    // Scatter for first 4s of every 20s cycle, then personality chase.
    if ((time % 20) < 4) return { x: bug.scatter[0], y: bug.scatter[1] };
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
    if (slot.power) { power = Math.max(3.5, 7 - (level - 1) * 0.4); chain = 0; fx.ring(firefly.position, 0xff94e4, .8); }
    if (score >= 10000) ctx.achieve('spore-runner:score');
    ctx.hud({ score, level: `LEVEL ${level} · ${remaining} DOTS` });
    if (remaining === 0) {
      const bonusPts = level * 250;
      const bonusTickets = Math.min(35, 5 + level * 2);
      score += bonusPts;
      Save.addTickets(bonusTickets);
      ctx.hud({ score, level: `LEVEL ${level} COMPLETE!` });
      Audio.sfx('levelup');
      fx.burst(firefly.position, 0xffe448, 28);
      state = 'levelcomplete';
      levelCompleteTimer = 3.5;
      showLevelComplete(bonusPts, bonusTickets);
    }
  }
  function hurt() {
    if (invuln > 0) return;
    lives--; invuln = 2; Audio.sfx('die'); fx.explosion(firefly.position, 0x59ff9f, .7);
    x = 7; y = 9; firefly.position.copy(pos(x, y));
    ctx.hud({ lives: '♥'.repeat(Math.max(lives, 0)) });
    if (lives <= 0) { state = 'over'; ctx.gameOver(score); }
  }
  function collision() {
    for (const bug of beetles) if (bug.active && !bug.eaten && bug.x === x && bug.y === y) {
      if (power > 0) {
        bug.eaten = true; chain++; score += 200 * 2 ** (chain - 1);
        Audio.sfx('pop'); fx.burst(bug.mesh.position, 0xff68e6, 20); ctx.hud({ score });
        if (chain === 4) ctx.achieve('spore-runner:chain');
      } else hurt();
    }
  }
  function update(dt) {
    if (state === 'levelcomplete') {
      dt = Math.min(dt, .05);
      fx.update(dt, camera);
      levelCompleteTimer -= dt;
      if (Input.pressed('fire') || Input.pressed('interact') || levelCompleteTimer <= 0) advanceLevel();
      return;
    }
    if (state !== 'playing') return;
    dt = Math.min(dt, .05); time += dt; moveClock -= dt; bugClock -= dt; power -= dt; invuln -= dt;
    if (!fruit.visible && time >= fruitNext) fruit.visible = true;
    if (fruit.visible) { fruit.rotation.y += dt * 1.7; fruit.position.y = .28 + Math.sin(time * 5) * .055; }
    // Pulse corner power orbs.
    if (powers) {
      const s = 1 + Math.sin(time * 6) * .22;
      powers.cells.forEach(([gx, gy], i) => {
        if (pelletSlots.has(idx(gx, gy))) { place(powers.mesh, i, gx, gy, s); }
      });
      powers.mesh.instanceMatrix.needsUpdate = true;
    }
    const direction = Input.dir4();
    if (direction && moveClock <= 0) {
      const n = neighbors(map, x, y).find(n => n.d === direction);
      if (n) {
        dirName = direction; x = n.x; y = n.y; moveClock = .13 - Math.min(.04, level * .006); pickup();
        if (state !== 'playing') return;
        collision();
        if (state !== 'playing') return;
        if (fruit.visible && x === 7 && y === 5) { fruit.visible = false; fruitNext = time + 18; score += 500; Audio.sfx('pickup'); fx.burst(fruit.position, 0xff4062, 24); ctx.hud({ score }); }
      }
    }
    const goal = pos(x, y);
    if (firefly.position.distanceTo(goal) > 4) firefly.position.copy(goal);
    else firefly.position.lerp(goal, Math.min(1, dt * 16));
    firefly.position.y = .35 + Math.sin(time * 12) * .03;
    const faceMap = { up: Math.PI, down: 0, left: -Math.PI / 2, right: Math.PI / 2 };
    firefly.rotation.y = faceMap[dirName] ?? 0;
    chompAngle = .08 + Math.abs(Math.sin(time * 14)) * .45;
    upperJaw.rotation.x = -chompAngle;
    lowerJaw.rotation.x = chompAngle;
    firefly.visible = invuln <= 0 || Math.floor(time * 12) % 2 === 0;
    if (bugClock <= 0) {
      bugClock = power > 0 ? .46 : .34 - Math.min(.14, level * .02);
      for (const bug of beetles) if (bug.active) {
        const next = nextStep(map, bug, spiritTarget(bug), power > 0 && !bug.eaten);
        bug.x = next.x; bug.y = next.y;
        if (bug.eaten && bug.x === 7 && bug.y === 5) bug.eaten = false;
        collision();
      }
    }
    for (const bug of beetles) if (bug.active) {
      const targetP = pos(bug.x, bug.y);
      if (bug.mesh.position.distanceTo(targetP) > 4) bug.mesh.position.copy(targetP);
      else bug.mesh.position.lerp(targetP, Math.min(1, dt * 9));
      const robe = bug.mesh.userData.robe;
      const bodyVisible = !bug.eaten;
      bug.mesh.userData.body.visible = bodyVisible;
      bug.mesh.userData.skirt.forEach(s => { s.visible = bodyVisible; });
      const blink = power > 0 && power < 2 && Math.floor(time * 10) % 2 === 0;
      const color = power > 0 ? (blink ? 0xddeeff : 0x3558ff) : bug.mesh.userData.color;
      if (robe.color.getHex() !== color) { robe.color.setHex(color); robe.emissive.setHex(color); }
      bug.mesh.scale.setScalar(power > 0 && !bug.eaten ? .86 : 1);
      bug.mesh.position.y = .35 + Math.sin(time * 7 + bug.role) * .04;
    }
    fx.update(dt, camera);
  }
  return { id: 'spore-runner', title: 'SPORE RUNNER', scene, camera,
    start() { state = 'playing'; Save.countPlay('spore-runner'); ctx.achieve('spore-runner:play'); build(); },
    update, render() {}, pause() { state = 'paused'; }, resume() { if (state === 'paused') state = 'playing'; },
    restart() { hideOverlay(); score = 0; lives = 3; level = 1; time = 0; levelCompleteTimer = 0; state = 'playing'; build(); },
    dispose() { disposed = true; removeResizeListener?.(); hideOverlay(); overlay.remove(); fx.dispose(); removeLevel(); scene.remove(firefly); floor.geometry.dispose(); wallGeo.dispose(); capGeo.dispose(); },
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
        remaining, fruitVisible: fruit.visible, chompAngle, invuln, shotsFired: 0, bullets: 0,
        player: firefly.position.toArray(), elapsed: time, power,
        mapSignature: [...map].map(cell => cell ? '1' : '0').join(''),
        camera: { aspect: camera.aspect, fov: camera.fov, position: camera.position.toArray() },
        boardCorners: [[0, 0], [W - 1, 0], [0, H - 1], [W - 1, H - 1]].map(([gx, gy]) =>
          pos(gx, gy).project(camera).toArray(),
        ),
      };
    },
  };
}

import * as THREE from 'three';
import { Input } from '../core/input.js';
import { Audio } from '../core/audio.js';
import { Save } from '../core/save.js';
import { Fx } from '../core/fx.js';
import { Animator, disposeTree, model, pbr } from '../core/assets.js';
import { loadCustomAvatar } from '../lobby/avatar.js';

const W = 15, H = 11, TILE = .86;
const idx = (x, y) => y * W + x;
const pos = (x, y) => new THREE.Vector3((x - 7) * TILE, .35, (y - 5) * TILE);
const dirs = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
const courses = [
  { name: 'Lantern Garden', loops: .20, sky: 0x302a21, patrols: [[3, 1], [5, 1], [9, 1], [11, 1]] },
  { name: 'Sapphire Conservatory', loops: .28, sky: 0x17283c, patrols: [[13, 3], [1, 3], [11, 1], [3, 7]] },
  { name: 'Amethyst Grotto', loops: .13, sky: 0x2c203a, patrols: [[11, 7], [3, 3], [9, 1], [1, 7]] },
  { name: 'Emerald Labyrinth', loops: .10, sky: 0x162f2b, patrols: [[3, 7], [11, 7], [13, 5], [1, 1]] },
];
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
  const scene = new THREE.Scene(); scene.background = new THREE.Color('#302a21');
  scene.fog = new THREE.Fog('#302a21', 24, 49);
  scene.add(new THREE.HemisphereLight(0xffe9c5, 0x56564b, 1.8));
  const sun = new THREE.DirectionalLight(0xffdfaa, 2.05); sun.position.set(-6, 13, 7); scene.add(sun);
  const floor = new THREE.Mesh(new THREE.BoxGeometry(14.15, .2, 10.65), pbr('bricks', { repeat: 7, color: 0xad9271, roughness: .86 }));
  floor.position.y = -.1; scene.add(floor);
  const masonry = pbr('bricks', { color: 0x99876f, roughness: .8 });
  const brass = new THREE.MeshStandardMaterial({ color: 0x9d7851, metalness: .55, roughness: .36 });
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
  let runnerAnimator = null;
  loadCustomAvatar(Save.settings.avatar).then(avatar => {
    if (disposed) return;
    avatar.root.scale.setScalar(.51);
    avatar.root.position.y = -.35;
    firefly.add(avatar.root);
    runnerAnimator = avatar.animator;
  }).catch(error => console.warn('Runner avatar unavailable', error));

  const wallGeo = roundedWallGeo(TILE * .92, .43, TILE * .92);
  const capGeo = roundedWallGeo(TILE * .97, .10, TILE * .97, .07);
  const wallMat = pbr('moss', { color: 0x798244, roughness: .89 });
  const wallTopMat = masonry;
  const pelletMat = new THREE.MeshStandardMaterial({ color: 0xf4ca76, emissive: 0x6d411b, emissiveIntensity: .28, metalness: .62, roughness: .31 });
  const powerMat = new THREE.MeshStandardMaterial({ color: 0xe5bf88, emissive: 0xa86a3b, emissiveIntensity: .65, metalness: .36, roughness: .29 });

  let walls, caps, pellets, powers, pelletSlots = new Map(), map, remaining = 0;
  const beetles = [], decor = [];
  const fruit = bonusFruit(); scene.add(fruit); fruit.visible = false;
  let x = 7, y = 9, dirName = 'right', score = 0, lives = 3, level = 1, state = 'ready', time = 0, moveClock = 0, bugClock = 0, power = 0, invuln = 0, chain = 0, disposed = false, generation = 0, fruitNext = 7;
  let queuedTurn = null, lastInput = null, queueUntil = 0, levelStarted = 0, paused = false;
  let course = courses[0];

  const overlay = document.createElement('div');
  overlay.style.cssText = 'position:fixed;inset:0;display:none;align-items:center;justify-content:center;pointer-events:auto;z-index:20;font-family:system-ui,sans-serif;background:rgba(4,8,18,.68);backdrop-filter:blur(4px)';
  document.body.appendChild(overlay);
  function showLevelComplete(bonusPts, bonusTickets) {
    overlay.innerHTML = `<div style="background:rgba(10,16,34,.96);border:2px solid #ffe448;border-radius:16px;padding:22px 28px;text-align:center;color:#fff;box-shadow:0 0 36px rgba(255,228,72,.35);max-width:380px">
      <div style="font-size:26px;font-weight:900;color:#ffe448;letter-spacing:1.5px">LEVEL ${level} COMPLETE!</div>
      <div style="margin-top:4px;color:#cbd5e1">${course.name} · Up next ${courses[level % courses.length].name}</div>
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
    dummy.position.y = mesh === walls?.mesh ? .28 : mesh === caps?.mesh ? .066 : .13;
    dummy.scale.setScalar(scale); dummy.updateMatrix(); mesh.setMatrixAt(i, dummy.matrix);
  };
  function removeLevel() {
    for (const part of [walls, caps, pellets, powers]) if (part) { scene.remove(part.mesh); if (part !== walls && part !== caps) part.mesh.geometry.dispose(); }
    for (const bug of beetles) scene.remove(bug.mesh); beetles.length = 0;
    for (const d of decor) scene.remove(d); decor.length = 0;
  }
  function build() {
    removeLevel(); generation++; const currentGeneration = generation;
    course = courses[(level - 1) % courses.length];
    scene.background.setHex(course.sky);
    scene.fog.color.copy(scene.background);
    map = maze(1984 + level * 307, course.loops); x = 7; y = 9; dirName = 'right'; power = 0; chain = 0; moveClock = 0; bugClock = 0; invuln = 0;
    queuedTurn = null;
    lastInput = null;
    levelStarted = time;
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
    pellets = make(new THREE.CylinderGeometry(.081, .081, .031, 12), pelletMat, pelletCells);
    powers = make(new THREE.IcosahedronGeometry(.14, 1), powerMat, powerCells);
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
      const bug = { x: bx, y: by, mesh: root, scatter: corners[i], role: i, active: true, eaten: false };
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
    firefly.position.copy(pos(x, y));
    fruit.visible = false; fruitNext = time + 1; fruit.position.copy(pos(7, 5)); fruit.position.y = .28;
    ctx.hud({ score, hi: Save.hi('spore-runner'), level: `LEVEL ${level} · ${remaining} DOTS`, lives: '♥'.repeat(lives), title: course.name.toUpperCase() });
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
      showLevelComplete(bonusPts, bonusTickets);
    }
  }
  function hurt() {
    if (invuln > 0) return;
    lives--; invuln = 2; Audio.sfx('die'); fx.explosion(firefly.position, 0x59ff9f, .7);
    x = 7; y = 9; firefly.position.copy(pos(x, y));
    moveClock = 0;
    queuedTurn = null;
    lastInput = null;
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
    if (paused) return;
    if (state === 'levelcomplete') {
      dt = Math.min(dt, .05);
      fx.update(dt, camera);
      if (Input.pressed('fire') || Input.pressed('interact')) advanceLevel();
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
    const fresh = Object.keys(dirs).find(key => Input.pressed(key));
    const requested = fresh || (direction !== lastInput ? direction : null);
    if (requested) {
      queuedTurn = requested;
      queueUntil = time + .62;
    }
    lastInput = direction;
    if (queuedTurn && time > queueUntil) queuedTurn = null;
    if ((direction || queuedTurn) && moveClock <= 0) {
      const paths = neighbors(map, x, y);
      const n = paths.find(path => path.d === queuedTurn) || paths.find(path => path.d === direction)
        || paths.find(path => path.d === dirName);
      if (n) {
        if (n.d === queuedTurn) queuedTurn = null;
        dirName = n.d; x = n.x; y = n.y; moveClock = .125 - Math.min(.027, (level - 1) * .003);
        pickup();
        if (state !== 'playing') return;
        collision();
        if (state !== 'playing') return;
        if (fruit.visible && x === 7 && y === 5) { fruit.visible = false; fruitNext = time + 18; score += 500; Audio.sfx('pickup'); fx.burst(fruit.position, 0xff4062, 24); ctx.hud({ score }); }
      }
    }
    const goal = pos(x, y);
    if (firefly.position.distanceTo(goal) > 4) firefly.position.copy(goal);
    else firefly.position.lerp(goal, 1 - Math.exp(-dt * 20));
    firefly.position.y = .35;
    const faceMap = { up: Math.PI, down: 0, left: -Math.PI / 2, right: Math.PI / 2 };
    const turn = (faceMap[dirName] ?? 0) - firefly.rotation.y;
    firefly.rotation.y += Math.atan2(Math.sin(turn), Math.cos(turn)) * (1 - Math.exp(-dt * 22));
    runnerAnimator?.play(moveClock > 0 ? 'Running' : 'Idle', { fade: .08, speed: power > 0 ? 1.36 : 1.13 });
    runnerAnimator?.update(dt);
    firefly.visible = invuln <= 0 || Save.settings.reducedMotion || Math.floor(time * 8) % 2 === 0;
    if (bugClock <= 0) {
      bugClock = power > 0 ? .49 : Math.max(.225, .43 - (level - 1) * .024);
      for (const bug of beetles) if (bug.active) {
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
      bug.animator?.update(dt);
      const blink = power > 0 && power < 2 && Math.floor(time * 8) % 2 === 0;
      bug.mesh.visible = !bug.eaten && (!blink || Save.settings.reducedMotion);
      bug.mesh.scale.setScalar(power > 0 && !bug.eaten ? .79 : 1);
      bug.mesh.position.y = bug.role === 3 ? .38 + Math.sin(time * 6) * .07 : 0;
    }
    fx.update(dt, camera);
  }
  return { id: 'spore-runner', title: 'SPORE RUNNER', scene, camera,
    start() { state = 'playing'; Save.countPlay('spore-runner'); ctx.achieve('spore-runner:play'); build(); },
    update, render() {}, pause() { paused = true; }, resume() { paused = false; },
    restart() { hideOverlay(); score = 0; lives = 3; level = 1; time = 0; paused = false; state = 'playing'; build(); },
    dispose() { disposed = true; removeResizeListener?.(); hideOverlay(); overlay.remove(); fx.dispose(); removeLevel(); disposeTree(scene); wallGeo.dispose(); capGeo.dispose(); },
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
        rivals: beetles.map(bug => ({ cell: idx(bug.x, bug.y), eaten: bug.eaten })),
        remaining, cell: [x, y], direction: dirName, queuedTurn, avatarReady: !!runnerAnimator, fruitVisible: fruit.visible, invuln, shotsFired: 0, bullets: 0,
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

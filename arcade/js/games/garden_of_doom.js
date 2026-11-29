import * as THREE from 'three';
import { Input } from '../core/input.js';
import { Audio } from '../core/audio.js';
import { Save } from '../core/save.js';
import { Fx, glowSprite } from '../core/fx.js';
import { model, pbr, disposeTree, Animator } from '../core/assets.js';

const clamp = THREE.MathUtils.clamp;
const LANES = 5, COLS = 9, TILE = 1.24;
const laneZ = lane => -2.48 + lane * TILE;
const colX = col => -4.6 + col * TILE;
const PROGRESS_KEY = 'retroarcade3d_doom_v1';

const PLANTS = [
  { id: 'pea', name: 'Pea-Pod', cost: 50, cd: 3.0, hp: 5, rate: 1.25, color: 0x52eb64 },
  { id: 'sun', name: 'Sunblossom', cost: 50, cd: 4.0, hp: 4, rate: 6.5, color: 0xffdc48 },
  { id: 'nut', name: 'Acorn Wall', cost: 50, cd: 6.0, hp: 16, rate: 999, color: 0xb8763e },
  { id: 'frost', name: 'Frost-Mint', cost: 100, cd: 5.0, hp: 5, rate: 1.4, color: 0x58e4ff },
  { id: 'boom', name: 'Blast-Berry', cost: 125, cd: 7.5, hp: 99, rate: 0.9, color: 0xff4668 },
];

function loadProgress() {
  try {
    const p = JSON.parse(localStorage.getItem(PROGRESS_KEY) || 'null');
    if (p && Number.isFinite(p.unlocked)) return { unlocked: clamp(p.unlocked, 1, 30), cleared: p.cleared || {} };
  } catch {}
  return { unlocked: 1, cleared: {} };
}
function saveProgress(p) {
  try { localStorage.setItem(PROGRESS_KEY, JSON.stringify(p)); } catch {}
}

function buildPlantMesh(def) {
  const g = new THREE.Group();
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x2ba844, roughness: .55 });
  for (let i = 0; i < 4; i++) {
    const leaf = new THREE.Mesh(new THREE.SphereGeometry(.2, 8, 6), leafMat);
    leaf.scale.set(1.5, .28, .85);
    const a = i * Math.PI / 2 + .4;
    leaf.position.set(Math.cos(a) * .22, .08, Math.sin(a) * .22);
    leaf.rotation.y = -a;
    g.add(leaf);
  }
  if (def.id === 'nut') {
    const shell = new THREE.Mesh(new THREE.SphereGeometry(.34, 14, 10), new THREE.MeshStandardMaterial({ color: 0x9b6232, roughness: .65 }));
    shell.scale.set(1, 1.25, .95); shell.position.y = .38; g.add(shell);
    const cap = new THREE.Mesh(new THREE.SphereGeometry(.32, 12, 8, 0, Math.PI * 2, 0, Math.PI * .45), new THREE.MeshStandardMaterial({ color: 0x623b1c, roughness: .7 }));
    cap.position.y = .52; g.add(cap);
    for (const sx of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(.055, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffffff }));
      eye.position.set(sx * .11, .42, .28); g.add(eye);
      const pup = new THREE.Mesh(new THREE.SphereGeometry(.028, 6, 4), new THREE.MeshBasicMaterial({ color: 0x111 }));
      pup.position.set(sx * .11, .42, .32); g.add(pup);
    }
    g.userData.head = shell;
  } else if (def.id === 'boom') {
    for (const sx of [-1, 1]) {
      const berry = new THREE.Mesh(new THREE.SphereGeometry(.22, 12, 10), new THREE.MeshPhysicalMaterial({ color: 0xff3258, emissive: 0x7a0c20, emissiveIntensity: .6, roughness: .22, clearcoat: 1 }));
      berry.position.set(sx * .18, .26, 0); g.add(berry);
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(.025, .03, .3, 6), leafMat);
      stem.position.set(sx * .1, .52, 0); stem.rotation.z = sx * .35; g.add(stem);
    }
    g.userData.head = g;
  } else {
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(.055, .075, .44, 8), leafMat);
    stem.position.y = .26; g.add(stem);
    const head = new THREE.Group(); head.position.y = .55; g.add(head);
    const headMat = new THREE.MeshPhysicalMaterial({ color: def.color, emissive: def.color, emissiveIntensity: .32, roughness: .28, clearcoat: .7 });
    if (def.id === 'sun') {
      const core = new THREE.Mesh(new THREE.SphereGeometry(.2, 12, 10), new THREE.MeshStandardMaterial({ color: 0x6e401c, roughness: .6 }));
      core.scale.z = .55; head.add(core);
      for (let i = 0; i < 8; i++) {
        const a = i * Math.PI * 2 / 8;
        const petal = new THREE.Mesh(new THREE.SphereGeometry(.11, 8, 6), headMat);
        petal.scale.set(1.3, .7, .4); petal.position.set(Math.cos(a) * .24, Math.sin(a) * .24, 0); petal.rotation.z = a; head.add(petal);
      }
    } else {
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(.22, 14, 10), headMat);
      head.add(bulb);
      const snout = new THREE.Mesh(new THREE.CylinderGeometry(.11, .14, .24, 10), headMat);
      snout.rotation.z = -Math.PI / 2; snout.position.set(.2, 0, 0); head.add(snout);
      for (const sz of [-1, 1]) {
        const eye = new THREE.Mesh(new THREE.SphereGeometry(.045, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffffff }));
        eye.position.set(.08, .12, sz * .14); head.add(eye);
      }
    }
    g.userData.head = head;
  }
  return g;
}

function buildMower() {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(.65, .28, .55), new THREE.MeshPhysicalMaterial({ color: 0xe63946, metalness: .45, roughness: .25, clearcoat: .8 }));
  body.position.y = .22; g.add(body);
  const motor = new THREE.Mesh(new THREE.CylinderGeometry(.14, .16, .2, 10), new THREE.MeshStandardMaterial({ color: 0xc8d2e0, metalness: .8, roughness: .2 }));
  motor.position.y = .42; g.add(motor);
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(.025, .025, .65, 8), new THREE.MeshStandardMaterial({ color: 0xd0d4de, metalness: .7 }));
  handle.rotation.z = .65; handle.position.set(-.34, .5, 0); g.add(handle);
  for (const sx of [-.22, .22]) for (const sz of [-.3, .3]) {
    const w = new THREE.Mesh(new THREE.CylinderGeometry(.12, .12, .07, 10), new THREE.MeshStandardMaterial({ color: 0x1a1a1e, roughness: .7 }));
    w.rotation.x = Math.PI / 2; w.position.set(sx, .12, sz); g.add(w);
  }
  return g;
}

export function createGardenOfDoom(ctx) {
  const id = 'garden-of-doom';
  const scene = new THREE.Scene(); scene.background = new THREE.Color('#28649e'); scene.fog = new THREE.Fog('#28649e', 20, 48);
  scene.add(new THREE.HemisphereLight(0xd8f0ff, 0x244a28, 2.4));
  const sunLight = new THREE.DirectionalLight(0xfff0c8, 2.2); sunLight.position.set(-5, 11, 6); scene.add(sunLight);
  const camera = new THREE.PerspectiveCamera(48, innerWidth / innerHeight, .1, 70);
  camera.position.set(0, 10.6, 13.8); camera.lookAt(0, .1, .2);

  // Rolling garden hills, sun disc, trees, picket fence, cottage with clean pitched roof
  const backdropHills = new THREE.Mesh(new THREE.SphereGeometry(14, 24, 12, 0, Math.PI * 2, 0, Math.PI * .35), new THREE.MeshStandardMaterial({ color: 0x2e7a3b, roughness: .9 }));
  backdropHills.position.set(0, -11, -24); backdropHills.scale.set(1.5, .8, .6); scene.add(backdropHills);
  const skySun = new THREE.Mesh(new THREE.SphereGeometry(1.4, 16, 12), new THREE.MeshBasicMaterial({ color: 0xffe878 }));
  skySun.position.set(7.5, 8.5, -18); scene.add(skySun);
  for (const [tx, tz] of [[-7.2, -5.2], [-2.5, -5.5], [3.5, -5.4], [7.8, -5.0]]) {
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(.18, .25, 1.4, 8), pbr('wood', { color: 0x6b4428 }));
    trunk.position.set(tx, .7, tz); scene.add(trunk);
    const foliage = new THREE.Mesh(new THREE.SphereGeometry(.95, 12, 10), new THREE.MeshStandardMaterial({ color: 0x2d8f3c, roughness: .8 }));
    foliage.position.set(tx, 1.85, tz); scene.add(foliage);
  }
  const ground = new THREE.Mesh(new THREE.BoxGeometry(16, .22, 10.5), pbr('soil', { repeat: 5, color: 0x5c4430 }));
  ground.position.y = -.14; scene.add(ground);
  const lawnA = pbr('grass', { repeat: 1, color: 0x4cc456 });
  const lawnB = pbr('grass', { repeat: 1, color: 0x3ca446 });
  const tileGeo = new THREE.BoxGeometry(TILE * .96, .06, TILE * .96);
  for (let r = 0; r < LANES; r++) for (let c = 0; c < COLS; c++) {
    const tile = new THREE.Mesh(tileGeo, (r + c) % 2 ? lawnA : lawnB);
    tile.position.set(colX(c), 0, laneZ(r));
    scene.add(tile);
  }
  const fenceMat = new THREE.MeshStandardMaterial({ color: 0xf0eadc, roughness: .6 });
  for (let x = -5.8; x <= 6.2; x += .55) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(.16, .85, .08), fenceMat);
    post.position.set(x, .42, -3.35); scene.add(post);
  }
  const rail = new THREE.Mesh(new THREE.BoxGeometry(12.5, .1, .06), fenceMat);
  rail.position.set(.2, .52, -3.38); scene.add(rail);
  const shed = new THREE.Mesh(new THREE.BoxGeometry(1.7, 1.75, 7.2), pbr('wood', { repeat: 2, color: 0x9b643b }));
  shed.position.set(-6.9, .86, 0); scene.add(shed);
  const roof = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.25, 7.4, 3), new THREE.MeshStandardMaterial({ color: 0xc83e3e, roughness: .55 }));
  roof.rotation.x = Math.PI / 2; roof.rotation.y = Math.PI; roof.scale.set(1.15, 1, .65); roof.position.set(-6.9, 2.08, 0); scene.add(roof);
  const path = new THREE.Mesh(new THREE.BoxGeometry(2.8, .05, 7.5), pbr('rock', { repeat: 3, color: 0x6c6e7a }));
  path.position.set(7.2, .01, 0); scene.add(path);

  const fx = new Fx(scene, ctx.renderer.preset.particles, 650);
  const cursor = new THREE.Mesh(new THREE.BoxGeometry(TILE * .92, .08, TILE * .92), new THREE.MeshBasicMaterial({ color: 0x90ffaa, transparent: true, opacity: .45 }));
  cursor.position.y = .06; scene.add(cursor);

  const peaGeo = new THREE.SphereGeometry(.14, 10, 8);
  const peaMat = new THREE.MeshBasicMaterial({ color: 0x7eff72, toneMapped: false });
  const frostMat = new THREE.MeshBasicMaterial({ color: 0x62e8ff, toneMapped: false });
  const sunGeo = new THREE.SphereGeometry(.26, 12, 10);
  const sunMat = new THREE.MeshBasicMaterial({ color: 0xffe448, toneMapped: false });

  const dock = document.createElement('div');
  dock.id = 'doom-dock';
  dock.style.cssText = 'position:fixed;bottom:14px;left:50%;transform:translateX(-50%);display:flex;gap:8px;z-index:25;background:rgba(12,16,24,.88);padding:8px 12px;border-radius:12px;border:1px solid rgba(120,255,154,.4);font-family:monospace;color:#fff;align-items:center';
  document.body.appendChild(dock);

  const progress = loadProgress();
  let currentLevel = progress.unlocked;
  let selectedCard = 0, cursorLane = 2, cursorCol = 2;
  let plants = [], enemies = [], shots = [], sunOrbs = [], mowers = [], cooldowns = PLANTS.map(() => 0);
  let score = 0, lives = 1, sun = 100, state = 'ready', elapsed = 0, spawnTimer = 2.5, skySunTimer = 5, spawnedCount = 0, totalWave = 10, shotsFired = 0, disposed = false;

  const ENEMY_TYPES = [
    { id: 'zombie', asset: 'monster', hp: 5, speed: .45, dmg: 1, height: .95, score: 80, tint: 0x68c47a },
    { id: 'cone', asset: 'monster', hp: 10, speed: .42, dmg: 1, height: 1.05, score: 130, tint: 0xff9a38, armor: true },
    { id: 'bug', asset: 'emperor_scorpion', hp: 7, speed: .78, dmg: 1.4, height: .75, score: 140, tint: 0xc858ff },
    { id: 'gator', asset: 'gator', hp: 16, speed: .36, dmg: 2, height: 1.05, score: 220, tint: 0x4ad86a },
    { id: 'boss', asset: 'gator', hp: 42, speed: .28, dmg: 3, height: 1.55, score: 800, tint: 0xff4268, boss: true },
  ];

  function renderDock() {
    if (state !== 'playing' && state !== 'paused') { dock.style.display = 'none'; return; }
    dock.style.display = 'flex';
    dock.innerHTML = `<span style="color:#ffe448;font-weight:bold;margin-right:6px">☀ ${sun}</span>` +
      PLANTS.map((p, i) => {
        const cd = Math.ceil(cooldowns[i]);
        const ready = cd <= 0 && sun >= p.cost;
        return `<button data-card="${i}" style="padding:5px 8px;border-radius:8px;border:2px solid ${i === selectedCard ? '#78ff9a' : '#334'};background:${ready ? '#1a2d24' : '#181820'};color:${ready ? '#fff' : '#888'};cursor:pointer;font-size:11px;min-width:74px">
          <div><b>${i + 1}. ${p.name}</b></div><div>☀${p.cost}${cd > 0 ? ` (${cd}s)` : ''}</div></button>`;
      }).join('') +
      `<button data-lvl="1" style="margin-left:6px;padding:5px 8px;border-radius:8px;border:1px solid #556;background:#1a2230;color:#9cf;cursor:pointer;font-size:11px">LVL ${currentLevel}/30</button>`;
  }
  dock.addEventListener('click', e => {
    const c = e.target.closest('[data-card]');
    if (c) { selectedCard = Number(c.dataset.card); Audio.sfx('select'); renderDock(); return; }
    if (e.target.closest('[data-lvl]')) openLevelSelect();
  });

  function openLevelSelect() {
    state = 'paused';
    const overlay = document.createElement('div');
    overlay.id = 'doom-levels';
    overlay.style.cssText = 'position:fixed;inset:0;background:rgba(6,10,18,.88);z-index:40;display:flex;flex-direction:column;align-items:center;justify-content:center;color:#fff;font-family:monospace';
    const btns = Array.from({ length: 30 }, (_, i) => {
      const lv = i + 1, ok = lv <= progress.unlocked, done = !!progress.cleared[lv];
      return `<button data-lv="${lv}" ${ok ? '' : 'disabled'} style="width:48px;height:42px;border-radius:8px;border:1px solid ${done ? '#78ff9a' : '#456'};background:${lv === currentLevel ? '#2a5a42' : ok ? '#182430' : '#111'};color:${ok ? '#fff' : '#555'};cursor:${ok ? 'pointer' : 'default'};font-weight:bold">${lv}${done ? '✓' : ''}</button>`;
    }).join('');
    overlay.innerHTML = `<h2 style="margin-bottom:12px">GARDEN OF DOOM · SELECT LEVEL (1–30)</h2><div style="display:grid;grid-template-columns:repeat(6,52px);gap:8px">${btns}</div><button id="doom-close-lv" style="margin-top:16px;padding:8px 18px;border-radius:8px;background:#78ff9a;color:#08120c;font-weight:bold;border:0;cursor:pointer">RESUME</button>`;
    document.body.appendChild(overlay);
    overlay.addEventListener('click', e => {
      const b = e.target.closest('[data-lv]');
      if (b && !b.disabled) { currentLevel = Number(b.dataset.lv); overlay.remove(); state = 'playing'; build(); return; }
      if (e.target.id === 'doom-close-lv') { overlay.remove(); state = 'playing'; }
    });
  }

  function hud() {
    ctx.hud({ score, hi: Save.hi(id), level: `LVL ${currentLevel}/30 · ☀${sun}`, lives: `MOWERS ${mowers.filter(m => !m.used).length}/5`, title: 'GARDEN OF DOOM' });
    renderDock();
  }

  function spawnSun(x, z, fromSky = false) {
    const mesh = new THREE.Mesh(sunGeo, sunMat);
    mesh.add(glowSprite('#ffe448', 1.1, .55));
    mesh.position.set(x, fromSky ? 6 : .8, z);
    scene.add(mesh);
    sunOrbs.push({ mesh, targetY: .45, life: 9 });
  }

  function collectAllNearbySun() {
    for (let i = sunOrbs.length - 1; i >= 0; i--) {
      const o = sunOrbs[i];
      if (o.mesh.position.distanceTo(cursor.position) < 2.2 || o.life < 6.2) {
        sun += 25; Audio.sfx('pickup'); fx.burst(o.mesh.position, 0xffe448, 8);
        scene.remove(o.mesh); sunOrbs.splice(i, 1); hud();
      }
    }
  }

  function plantAt(col, lane) {
    const def = PLANTS[selectedCard];
    if (cooldowns[selectedCard] > 0 || sun < def.cost) { Audio.sfx('hit', { vol: .3 }); return false; }
    if (plants.some(p => p.col === col && p.lane === lane)) return false;
    sun -= def.cost;
    cooldowns[selectedCard] = def.cd;
    const mesh = buildPlantMesh(def);
    mesh.position.set(colX(col), 0, laneZ(lane));
    scene.add(mesh);
    plants.push({ mesh, def, col, lane, hp: def.hp, timer: def.id === 'boom' ? 0.85 : def.rate * .4, eatClock: 0 });
    shotsFired++; Audio.sfx('power'); fx.ring(mesh.position, def.color, .65); hud();
    return true;
  }

  function spawnEnemy(forceType = null) {
    const lane = Math.floor(Math.random() * LANES);
    const isBossLevel = currentLevel % 5 === 0 && spawnedCount === totalWave - 1;
    let type = forceType;
    if (!type) {
      if (isBossLevel) type = ENEMY_TYPES[4];
      else {
        const pool = [ENEMY_TYPES[0]];
        if (currentLevel >= 2) pool.push(ENEMY_TYPES[1]);
        if (currentLevel >= 4) pool.push(ENEMY_TYPES[2]);
        if (currentLevel >= 7) pool.push(ENEMY_TYPES[3]);
        type = pool[Math.floor(Math.random() * pool.length)];
      }
    }
    const mesh = new THREE.Group();
    mesh.position.set(6.8, .02, laneZ(lane));
    mesh.rotation.y = -Math.PI / 2;
    scene.add(mesh);
    const fallback = new THREE.Mesh(new THREE.CapsuleGeometry(.22, .45, 4, 8), new THREE.MeshStandardMaterial({ color: type.tint, roughness: .4 }));
    fallback.position.y = .45; mesh.add(fallback);
    const item = { mesh, type, lane, hp: type.hp + Math.floor(currentLevel * .35), maxHp: type.hp + Math.floor(currentLevel * .35), speed: type.speed + Math.min(.35, currentLevel * .012), chill: 0, anim: null, alive: true };
    enemies.push(item);
    spawnedCount++;
    model(type.asset, { height: type.height }).then(fig => {
      if (disposed || !enemies.includes(item)) return;
      fig.traverse(o => { o.userData.sharedAsset = true; });
      mesh.add(fig); fallback.visible = false;
      item.anim = new Animator(fig); item.anim.play('Walk');
    }).catch(() => {});
  }

  function clearBoard() {
    for (const p of plants) scene.remove(p.mesh); plants = [];
    for (const e of enemies) scene.remove(e.mesh); enemies = [];
    for (const s of shots) scene.remove(s.mesh); shots = [];
    for (const o of sunOrbs) scene.remove(o.mesh); sunOrbs = [];
    for (const m of mowers) scene.remove(m.mesh); mowers = [];
  }

  function build() {
    clearBoard();
    sun = 100 + Math.min(100, currentLevel * 5);
    cooldowns = PLANTS.map(() => 0);
    spawnedCount = 0;
    totalWave = 6 + currentLevel * 2;
    spawnTimer = 0.8;
    skySunTimer = 3.5;
    for (let lane = 0; lane < LANES; lane++) {
      const m = buildMower();
      m.position.set(-5.7, 0, laneZ(lane));
      scene.add(m);
      mowers.push({ mesh: m, lane, active: false, used: false });
    }
    hud();
    Audio.sfx('levelup');
  }

  function update(dt) {
    if (state !== 'playing') return;
    dt = Math.min(dt, .05); elapsed += dt; spawnTimer -= dt; skySunTimer -= dt;
    for (let i = 0; i < cooldowns.length; i++) cooldowns[i] = Math.max(0, cooldowns[i] - dt);

    if (Input.pressed('left')) cursorCol = Math.max(0, cursorCol - 1);
    if (Input.pressed('right')) cursorCol = Math.min(COLS - 1, cursorCol + 1);
    if (Input.pressed('up')) cursorLane = Math.max(0, cursorLane - 1);
    if (Input.pressed('down')) cursorLane = Math.min(LANES - 1, cursorLane + 1);
    if (Input.pressed('alt')) { selectedCard = (selectedCard + 1) % PLANTS.length; Audio.sfx('select'); renderDock(); }
    cursor.position.set(colX(cursorCol), .06, laneZ(cursorLane));

    if (Input.pressed('fire')) {
      collectAllNearbySun();
      plantAt(cursorCol, cursorLane);
    }

    if (skySunTimer <= 0) {
      spawnSun(colX(Math.floor(Math.random() * COLS)), laneZ(Math.floor(Math.random() * LANES)), true);
      skySunTimer = 6.5;
    }
    for (let i = sunOrbs.length - 1; i >= 0; i--) {
      const o = sunOrbs[i]; o.life -= dt;
      if (o.mesh.position.y > o.targetY) o.mesh.position.y -= dt * 2.2;
      o.mesh.rotation.y += dt * 2;
      if (o.life < 6.5 && o.mesh.position.distanceTo(cursor.position) < 1.8) {
        sun += 25; Audio.sfx('pickup'); fx.burst(o.mesh.position, 0xffe448, 8);
        scene.remove(o.mesh); sunOrbs.splice(i, 1); hud(); continue;
      }
      if (o.life <= 0) { scene.remove(o.mesh); sunOrbs.splice(i, 1); }
    }

    if (spawnTimer <= 0 && spawnedCount < totalWave) {
      spawnEnemy();
      spawnTimer = Math.max(.75, 3.2 - currentLevel * .08);
    }

    for (let i = plants.length - 1; i >= 0; i--) {
      const p = plants[i]; p.timer -= dt;
      if (p.def.id === 'sun') {
        p.mesh.userData.head.rotation.z += dt * .8;
        if (p.timer <= 0) { p.timer = p.def.rate; spawnSun(colX(p.col) + .2, laneZ(p.lane), false); }
      } else if (p.def.id === 'boom') {
        p.mesh.scale.setScalar(1 + Math.sin(elapsed * 22) * .12);
        if (p.timer <= 0) {
          fx.explosion(p.mesh.position, 0xff4668, 1.5); Audio.sfx('explode');
          for (const e of enemies) {
            if (e.alive && Math.abs(e.lane - p.lane) <= 1 && Math.abs(e.mesh.position.x - colX(p.col)) < 2.2) {
              e.hp -= 18;
              if (e.hp <= 0) { e.alive = false; e.mesh.visible = false; score += e.type.score; }
            }
          }
          scene.remove(p.mesh); plants.splice(i, 1); hud();
        }
      } else if (p.def.id === 'pea' || p.def.id === 'frost') {
        const hasTarget = enemies.some(e => e.alive && e.lane === p.lane && e.mesh.position.x > colX(p.col));
        if (hasTarget && p.timer <= 0) {
          p.timer = p.def.rate;
          const m = new THREE.Mesh(peaGeo, p.def.id === 'frost' ? frostMat : peaMat);
          m.position.set(colX(p.col) + .35, .52, laneZ(p.lane)); scene.add(m);
          shots.push({ mesh: m, lane: p.lane, frost: p.def.id === 'frost', dmg: 1 });
          Audio.sfx('pew', { vol: .35 });
        }
      }
    }

    for (let i = shots.length - 1; i >= 0; i--) {
      const s = shots[i]; s.mesh.position.x += dt * 7.5;
      if (s.mesh.position.x > 7.2) { scene.remove(s.mesh); shots.splice(i, 1); continue; }
      const hit = enemies.find(e => e.alive && e.lane === s.lane && Math.abs(e.mesh.position.x - s.mesh.position.x) < .42);
      if (hit) {
        hit.hp -= s.dmg;
        if (s.frost) hit.chill = 3.5;
        fx.burst(s.mesh.position, s.frost ? 0x62e8ff : 0x7eff72, 6); Audio.sfx('hit');
        scene.remove(s.mesh); shots.splice(i, 1);
        if (hit.hp <= 0) {
          hit.alive = false; hit.mesh.visible = false; score += hit.type.score;
          fx.explosion(hit.mesh.position, hit.type.tint, .55); Audio.sfx('pop');
          if (score >= 10000) ctx.achieve(`${id}:score`);
          hud();
        }
      }
    }

    for (const m of mowers) {
      if (!m.active) continue;
      m.mesh.position.x += dt * 8.5;
      for (const e of enemies) {
        if (e.alive && e.lane === m.lane && Math.abs(e.mesh.position.x - m.mesh.position.x) < .65) {
          e.alive = false; e.mesh.visible = false; score += e.type.score;
          fx.explosion(e.mesh.position, 0xff6248, .55); Audio.sfx('explode');
        }
      }
      if (m.mesh.position.x > 7.5) { m.active = false; m.mesh.visible = false; }
    }

    for (let i = enemies.length - 1; i >= 0; i--) {
      const e = enemies[i];
      if (!e.alive) { scene.remove(e.mesh); enemies.splice(i, 1); continue; }
      e.anim?.update(dt);
      e.chill = Math.max(0, e.chill - dt);
      const plant = plants.find(p => p.lane === e.lane && Math.abs(colX(p.col) - e.mesh.position.x) < .48);
      if (plant) {
        plant.eatClock += dt;
        if (plant.eatClock > .7) {
          plant.eatClock = 0; plant.hp -= e.type.dmg;
          fx.burst(plant.mesh.position, 0xff8080, 5); Audio.sfx('chomp', { vol: .4 });
          if (plant.hp <= 0) { scene.remove(plant.mesh); plants.splice(plants.indexOf(plant), 1); }
        }
      } else {
        e.mesh.position.x -= e.speed * (e.chill > 0 ? .45 : 1) * dt;
      }
      if (e.mesh.position.x < -5.3) {
        const m = mowers[e.lane];
        if (m && !m.used) { m.used = true; m.active = true; Audio.sfx('whoosh'); hud(); }
        else if (e.mesh.position.x < -6.1) {
          lives = 0; state = 'over'; Audio.sfx('die'); dock.style.display = 'none'; ctx.gameOver(score); return;
        }
      }
    }

    if (spawnedCount >= totalWave && enemies.length === 0) {
      progress.cleared[currentLevel] = true;
      if (currentLevel >= progress.unlocked && currentLevel < 30) progress.unlocked = currentLevel + 1;
      saveProgress(progress);
      ctx.achieve(`${id}:wave`);
      score += 500 + currentLevel * 50;
      if (currentLevel >= 30) { state = 'over'; dock.style.display = 'none'; ctx.gameOver(score); return; }
      currentLevel++;
      build();
    }

    fx.update(dt, camera);
  }

  return { id, title: 'GARDEN OF DOOM', scene, camera,
    start() { state = 'playing'; Save.countPlay(id); ctx.achieve(`${id}:play`); build(); },
    update, render() {},
    pause() { state = 'paused'; renderDock(); },
    resume() { if (state === 'paused') { state = 'playing'; renderDock(); } },
    restart() { score = 0; lives = 1; elapsed = 0; shotsFired = 0; state = 'playing'; build(); },
    dispose() { disposed = true; dock.remove(); document.getElementById('doom-levels')?.remove(); fx.dispose(); disposeTree(scene); peaGeo.dispose(); peaMat.dispose(); frostMat.dispose(); sunGeo.dispose(); sunMat.dispose(); },
    qa() { return { id, score, lives, level: currentLevel, state, enemies: enemies.length, plants: plants.length, shots: shots.length, shotsFired, bullets: shots.length, sun, mowersLeft: mowers.filter(m => !m.used).length, player: cursor.position.toArray(), elapsed }; },
  };
}

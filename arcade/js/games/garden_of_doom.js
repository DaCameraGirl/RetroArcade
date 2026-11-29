import * as THREE from 'three';
import { Input } from '../core/input.js';
import { Audio } from '../core/audio.js';
import { Save } from '../core/save.js';
import { Fx } from '../core/fx.js';
import { pbr, disposeTree } from '../core/assets.js';
import { WORLDS, PLANTS, levelConfig } from './doom/data.js';
import { buildPlantModel, buildGnomeModel, buildZombieModel, buildWorldScenery } from './doom/models.js';

const clamp = THREE.MathUtils.clamp;
const LANES = 5, COLS = 9, TILE = 1.24;
const laneZ = lane => -2.48 + lane * TILE;
const colX = col => -4.6 + col * TILE;
const PROGRESS_KEY = 'retroarcade3d_doom_v2';

function loadProgress() {
  try {
    const p = JSON.parse(localStorage.getItem(PROGRESS_KEY) || 'null');
    if (p && Number.isFinite(p.unlocked)) return { unlocked: clamp(p.unlocked, 1, 30), stars: p.stars || {} };
  } catch {}
  try {
    const old = JSON.parse(localStorage.getItem('retroarcade3d_doom_v1') || 'null');
    if (old && Number.isFinite(old.unlocked)) return { unlocked: clamp(old.unlocked, 1, 30), stars: {} };
  } catch {}
  return { unlocked: 1, stars: {} };
}
function saveProgress(p) {
  try { localStorage.setItem(PROGRESS_KEY, JSON.stringify(p)); } catch {}
}

function buildMower() {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(.7, .3, .58), new THREE.MeshPhysicalMaterial({ color: 0xe63946, metalness: .45, roughness: .25, clearcoat: .8 }));
  body.position.y = .22; g.add(body);
  const motor = new THREE.Mesh(new THREE.CylinderGeometry(.15, .17, .22, 10), new THREE.MeshStandardMaterial({ color: 0xc8d2e0, metalness: .8, roughness: .2 }));
  motor.position.y = .43; g.add(motor);
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(.028, .028, .68, 8), new THREE.MeshStandardMaterial({ color: 0xd0d4de, metalness: .7 }));
  handle.rotation.z = .65; handle.position.set(-.36, .52, 0); g.add(handle);
  for (const sx of [-.24, .24]) for (const sz of [-.32, .32]) {
    const w = new THREE.Mesh(new THREE.CylinderGeometry(.13, .13, .08, 10), new THREE.MeshStandardMaterial({ color: 0x1a1a1e, roughness: .7 }));
    w.rotation.x = Math.PI / 2; w.position.set(sx, .13, sz); g.add(w);
  }
  return g;
}

export function createGardenOfDoom(ctx) {
  const id = 'garden-of-doom';
  const scene = new THREE.Scene(); scene.background = new THREE.Color('#2d70b3'); scene.fog = new THREE.Fog('#2d70b3', 18, 45);
  const hemiLight = new THREE.HemisphereLight(0xd8f0ff, 0x244a28, 2.5);
  scene.add(hemiLight);
  const sunLight = new THREE.DirectionalLight(0xfff0c8, 2.3); sunLight.position.set(-5, 11, 6); scene.add(sunLight);
  const cursorLight = new THREE.PointLight(0xfff2b0, 0, 8);
  cursorLight.position.set(0, 2.5, 0); scene.add(cursorLight);

  const camera = new THREE.PerspectiveCamera(46, innerWidth / innerHeight, .1, 70);
  camera.position.set(0, 9.6, 12.6); camera.lookAt(0, .2, .2);

  const worldGroup = new THREE.Group(); scene.add(worldGroup);
  const tileGroup = new THREE.Group(); scene.add(tileGroup);
  const tileGeo = new THREE.BoxGeometry(TILE * .96, .06, TILE * .96);

  const fx = new Fx(scene, ctx.renderer.preset.particles, 750);
  const cursor = new THREE.Mesh(new THREE.BoxGeometry(TILE * .92, .09, TILE * .92), new THREE.MeshBasicMaterial({ color: 0x90ffaa, transparent: true, opacity: .55 }));
  cursor.position.y = .06; scene.add(cursor);

  const peaGeo = new THREE.SphereGeometry(.16, 12, 10);
  const spikeGeo = new THREE.ConeGeometry(.09, .36, 6); spikeGeo.rotateZ(-Math.PI / 2);
  const melonGeo = new THREE.SphereGeometry(.26, 12, 10);
  const peaMat = new THREE.MeshBasicMaterial({ color: 0x7eff72, toneMapped: false });
  const frostMat = new THREE.MeshBasicMaterial({ color: 0x62e8ff, toneMapped: false });
  const pumpkinMat = new THREE.MeshBasicMaterial({ color: 0xff7818, toneMapped: false });
  const melonMat = new THREE.MeshBasicMaterial({ color: 0x38d848, toneMapped: false });
  const roseMat = new THREE.MeshBasicMaterial({ color: 0xff3068, toneMapped: false });
  const cocoMat = new THREE.MeshStandardMaterial({ color: 0x7c4820, roughness: .75 });
  const sunGeo = new THREE.SphereGeometry(.3, 14, 10);
  const sunMat = new THREE.MeshBasicMaterial({ color: 0xffe448, toneMapped: false });
  const cloudGeo = new THREE.SphereGeometry(.55, 10, 8);
  const cloudMat = new THREE.MeshBasicMaterial({ color: 0x62f568, transparent: true, opacity: .38 });

  const dock = document.createElement('div');
  dock.id = 'doom-dock';
  dock.style.cssText = 'position:fixed;bottom:10px;left:50%;transform:translateX(-50%);display:flex;gap:5px;flex-wrap:wrap;justify-content:center;max-width:96vw;z-index:25;background:rgba(12,16,24,.92);padding:7px 10px;border-radius:12px;border:1px solid rgba(120,255,154,.45);font-family:monospace;color:#fff;align-items:center';
  document.body.appendChild(dock);

  const progress = loadProgress();
  let currentLevel = progress.unlocked;
  let selectedCard = 0, cursorLane = 2, cursorCol = 2;
  let plants = [], enemies = [], shots = [], sunOrbs = [], mowers = [], obstacles = [], poisonClouds = [], beams = [], gnomes = [];
  let cooldowns = PLANTS.map(() => 0);
  let mysteryDeck = null, mysteryTimer = 10;
  let score = 0, lives = 1, sun = 150, state = 'ready', elapsed = 0, spawnTimer = 1, skySunTimer = 4, spawnedCount = 0, totalWave = 10, shotsFired = 0, lc = levelConfig(1), bossActive = false;

  const ZOMBIE_TYPES = [
    { id: 'walker', hp: 5, speed: .45, dmg: 1, scale: 1.05, score: 80, skin: 0x70b868, cloth: 0x48587a },
    { id: 'cone', hp: 10, speed: .42, dmg: 1, scale: 1.08, score: 130, skin: 0x70b868, cloth: 0x5c4878, armor: 'cone' },
    { id: 'bucket', hp: 16, speed: .38, dmg: 1.2, scale: 1.1, score: 180, skin: 0x68a864, cloth: 0x3a485a, armor: 'bucket' },
    { id: 'runner', hp: 5, speed: .95, dmg: 1.2, scale: 1.0, score: 140, skin: 0x82c46a, cloth: 0xc83848, fast: true },
    { id: 'crawler', hp: 6, speed: .78, dmg: 1.0, scale: .92, score: 130, skin: 0x5c9858, cloth: 0x3b483a, crawl: true },
    { id: 'giant', hp: 28, speed: .28, dmg: 2.5, scale: 1.48, score: 350, skin: 0x589852, cloth: 0x683828, giant: true },
  ];

  function unlockedPlants() {
    const base = PLANTS.filter(p => p.unlock <= Math.max(currentLevel, progress.unlocked));
    if (lc.missionId === 'mystery' && mysteryDeck) return mysteryDeck;
    return base;
  }

  function rollMysteryDeck() {
    const pool = PLANTS.filter(p => p.unlock <= Math.max(currentLevel, progress.unlocked));
    const copy = [...pool].sort(() => Math.random() - .5);
    mysteryDeck = copy.slice(0, Math.min(5, copy.length));
  }

  function renderDock() {
    if (state !== 'playing' && state !== 'paused') { dock.style.display = 'none'; return; }
    dock.style.display = 'flex';
    const avail = unlockedPlants();
    if (selectedCard >= avail.length) selectedCard = 0;
    const existing = plants.find(p => p.col === cursorCol && p.lane === cursorLane);
    const upHint = existing && existing.tier < 3 ? ` · UP T${existing.tier + 1}(☀${existing.tier * 75})` : '';
    dock.innerHTML = `<span style="color:#ffe448;font-weight:bold;margin-right:4px">☀ ${sun}</span>` +
      avail.map((p, i) => {
        const cd = Math.ceil(cooldowns[PLANTS.indexOf(p)]);
        const ready = cd <= 0 && sun >= p.cost;
        return `<button data-card="${i}" title="${p.desc}" style="padding:4px 6px;border-radius:7px;border:2px solid ${i === selectedCard ? '#78ff9a' : '#334'};background:${ready ? '#1a2d24' : '#181820'};color:${ready ? '#fff' : '#888'};cursor:pointer;font-size:10px;min-width:66px">
          <div><b>${p.name}</b></div><div>☀${p.cost}${cd > 0 ? ` (${cd}s)` : ''}</div></button>`;
      }).join('') +
      `<span style="font-size:10px;color:#9ef">${upHint}</span>` +
      `<button data-lvl="1" style="margin-left:4px;padding:4px 8px;border-radius:7px;border:1px solid #556;background:#1a2230;color:#9cf;cursor:pointer;font-size:10px">CAMPAIGN ${currentLevel}/30</button>`;
  }
  dock.addEventListener('click', e => {
    const c = e.target.closest('[data-card]');
    if (c) { selectedCard = Number(c.dataset.card); Audio.sfx('select'); renderDock(); return; }
    if (e.target.closest('[data-lvl]')) openCampaign();
  });

  function openCampaign() {
    state = 'paused';
    const overlay = document.createElement('div');
    overlay.id = 'doom-levels';
    overlay.style.cssText = 'position:fixed;inset:0;background:rgba(6,10,18,.92);z-index:40;display:flex;flex-direction:column;align-items:center;justify-content:center;color:#fff;font-family:monospace;overflow:auto;padding:16px';
    const worldsHtml = WORLDS.map((w, wi) => {
      const lvBtns = Array.from({ length: 5 }, (_, si) => {
        const lv = wi * 5 + si + 1;
        const cfg = levelConfig(lv);
        const open = lv <= progress.unlocked;
        const stars = progress.stars[lv] || 0;
        const starStr = stars ? '★'.repeat(stars) : (cfg.isBoss ? 'BOSS' : cfg.mission.label.split(' ')[0].toUpperCase());
        return `<button data-lv="${lv}" ${open ? '' : 'disabled'} style="padding:7px 9px;border-radius:7px;border:1px solid ${lv === currentLevel ? '#78ff9a' : open ? '#4a607a' : '#262b36'};background:${open ? '#182432' : '#101218'};color:${open ? '#fff' : '#555'};cursor:${open ? 'pointer' : 'not-allowed'};font-size:11px;min-width:86px">
          <div>Lv ${lv}</div><div style="color:${cfg.isBoss ? '#ff6278' : '#ffe448'};font-size:9px">${starStr}</div></button>`;
      }).join('');
      return `<div style="background:rgba(255,255,255,.04);border:1px solid #303a4c;border-radius:10px;padding:10px 12px;margin:5px;width:min(520px,92vw)">
        <div style="font-weight:bold;color:#78ff9a;margin-bottom:6px">World ${wi + 1}: ${w.name} — Boss: ${w.bossName}</div>
        <div style="display:flex;gap:6px;flex-wrap:wrap">${lvBtns}</div>
      </div>`;
    }).join('');
    overlay.innerHTML = `<div style="font-size:18px;font-weight:bold;margin-bottom:8px;color:#ffe448">GARDEN OF DOOM — 6-WORLD CAMPAIGN</div>
      ${worldsHtml}
      <button id="doom-close-lv" style="margin-top:10px;padding:8px 18px;border-radius:8px;border:1px solid #78ff9a;background:#1a3026;color:#fff;cursor:pointer">Resume</button>`;
    document.body.appendChild(overlay);
    overlay.addEventListener('click', e => {
      const btn = e.target.closest('[data-lv]');
      if (btn && !btn.disabled) {
        currentLevel = Number(btn.dataset.lv);
        overlay.remove(); state = 'playing'; build();
      } else if (e.target.id === 'doom-close-lv') {
        overlay.remove(); state = 'playing'; renderDock();
      }
    });
  }

  function hud() {
    ctx.hud({
      score,
      hi: Save.hi(id),
      lives: `☀${sun} · MOW:${mowers.filter(m => !m.used).length}`,
      level: `LV ${currentLevel}/30 · ${lc.world.name} · ${lc.mission.label}`,
      title: 'GARDEN OF DOOM',
    });
    renderDock();
  }

  function spawnSun(x, z, fromSky = false, amount = 25) {
    const m = new THREE.Mesh(sunGeo, sunMat);
    m.position.set(x, fromSky ? 4.8 : .95, z);
    scene.add(m);
    sunOrbs.push({ mesh: m, targetY: .42, life: 7.5, amount });
  }

  function collectAllNearbySun() {
    for (let i = sunOrbs.length - 1; i >= 0; i--) {
      const o = sunOrbs[i];
      if (o.mesh.position.distanceTo(cursor.position) < 2.2) {
        sun += o.amount; Audio.sfx('pickup'); fx.burst(o.mesh.position, 0xffe448, 8);
        scene.remove(o.mesh); sunOrbs.splice(i, 1); hud();
      }
    }
  }

  function plantOrUpgradeAt(col, lane) {
    if (obstacles.some(o => o.col === col && o.lane === lane) || gnomes.some(g => g.col === col && g.lane === lane)) {
      Audio.sfx('hit', { vol: .25 }); return false;
    }
    const existing = plants.find(p => p.col === col && p.lane === lane);
    if (existing) {
      if (existing.tier >= 3) return false;
      const upCost = existing.tier * 75;
      if (sun < upCost) { Audio.sfx('hit', { vol: .25 }); return false; }
      sun -= upCost; existing.tier++; existing.hp += 6; existing.maxHp += 6;
      existing.mesh.userData.tierCrown.visible = true;
      existing.mesh.scale.setScalar(1.2 + existing.tier * .08);
      Audio.sfx('power'); fx.ring(existing.mesh.position, 0xffe048, .9); hud();
      return true;
    }
    const avail = unlockedPlants();
    const def = avail[selectedCard] || avail[0];
    const cdIdx = PLANTS.indexOf(def);
    if (cooldowns[cdIdx] > 0 || sun < def.cost) { Audio.sfx('hit', { vol: .3 }); return false; }
    sun -= def.cost;
    cooldowns[cdIdx] = def.cd;
    const mesh = buildPlantModel(def);
    mesh.position.set(colX(col), 0, laneZ(lane));
    scene.add(mesh);
    plants.push({ mesh, def, col, lane, tier: 1, hp: def.hp, maxHp: def.hp, timer: def.id === 'jalapeno' ? .7 : def.rate * .35, eatClock: 0, recoil: 0, hurtFlash: 0 });
    shotsFired++; Audio.sfx('power'); fx.ring(mesh.position, def.color, .75); hud();
    return true;
  }

  function spawnZombie(forceBoss = false, forceLane = null) {
    const lane = forceLane !== null ? forceLane : Math.floor(Math.random() * LANES);
    const isBoss = forceBoss || (lc.isBoss && spawnedCount === totalWave - 1);
    let type;
    if (isBoss) {
      type = {
        id: 'boss', hp: 45 + currentLevel * 2, speed: .26, dmg: 3.5, scale: 1.65, score: 1200,
        skin: lc.world.bossColor, cloth: 0x24182c, boss: true, worldIdx: lc.worldIdx,
      };
      if (!bossActive) { bossActive = true; Audio.playMusic('g-doom-boss'); }
    } else if (lc.missionId === 'stampede') {
      type = Math.random() < .65 ? ZOMBIE_TYPES[3] : ZOMBIE_TYPES[4];
    } else {
      const pool = [ZOMBIE_TYPES[0]];
      if (currentLevel >= 2) pool.push(ZOMBIE_TYPES[1]);
      if (currentLevel >= 4) pool.push(ZOMBIE_TYPES[3]);
      if (currentLevel >= 6) pool.push(ZOMBIE_TYPES[2]);
      if (currentLevel >= 8) pool.push(ZOMBIE_TYPES[4]);
      if (currentLevel >= 12) pool.push(ZOMBIE_TYPES[5]);
      type = pool[Math.floor(Math.random() * pool.length)];
    }

    const mesh = buildZombieModel(type);
    mesh.position.set(6.8, .02, laneZ(lane));
    mesh.rotation.y = Math.PI;
    scene.add(mesh);

    const hpBar = new THREE.Mesh(new THREE.BoxGeometry(.7, .09, .06), new THREE.MeshBasicMaterial({ color: 0x52eb64 }));
    hpBar.position.set(0, 1.55 * (type.scale || 1), 0); hpBar.visible = !!type.boss; mesh.add(hpBar);
    const iceShell = new THREE.Mesh(new THREE.BoxGeometry(.65, 1.1 * (type.scale || 1), .65), new THREE.MeshPhysicalMaterial({ color: 0x70ecff, transparent: true, opacity: .35, roughness: .1 }));
    iceShell.position.y = .65 * (type.scale || 1); iceShell.visible = false; mesh.add(iceShell);

    const maxHp = type.hp + Math.floor(currentLevel * .4);
    enemies.push({ mesh, type, lane, hp: maxHp, maxHp, speed: type.speed + Math.min(.35, currentLevel * .01), chill: 0, poison: 0, rooted: 0, alive: true, dying: 0, hpBar, iceShell, bossClock: 6 });
    spawnedCount++;
  }

  function clearBoard() {
    for (const p of plants) scene.remove(p.mesh); plants = [];
    for (const e of enemies) scene.remove(e.mesh); enemies = [];
    for (const s of shots) scene.remove(s.mesh); shots = [];
    for (const o of sunOrbs) scene.remove(o.mesh); sunOrbs = [];
    for (const m of mowers) scene.remove(m.mesh); mowers = [];
    for (const ob of obstacles) scene.remove(ob.mesh); obstacles = [];
    for (const pc of poisonClouds) scene.remove(pc.mesh); poisonClouds = [];
    for (const b of beams) scene.remove(b.mesh); beams = [];
    for (const gn of gnomes) scene.remove(gn.mesh); gnomes = [];
  }

  function build() {
    clearBoard();
    lc = levelConfig(currentLevel);
    bossActive = false;
    mysteryDeck = null; mysteryTimer = 10;
    if (lc.missionId === 'mystery') rollMysteryDeck();

    const isMidnight = lc.missionId === 'midnight';
    scene.background.set(isMidnight ? '#060812' : lc.world.sky);
    scene.fog.color.set(isMidnight ? '#060812' : lc.world.fog);
    scene.fog.near = isMidnight ? 8 : 18;
    scene.fog.far = isMidnight ? 22 : 45;
    hemiLight.intensity = isMidnight ? .45 : 2.5;
    sunLight.intensity = isMidnight ? .35 : 2.3;
    cursorLight.intensity = isMidnight ? 4.5 : 0;

    buildWorldScenery(worldGroup, lc.worldIdx, lc.world);

    while (tileGroup.children.length) tileGroup.remove(tileGroup.children[0]);
    const lawnA = pbr('grass', { repeat: 1, color: lc.world.lawnA });
    const lawnB = pbr('grass', { repeat: 1, color: lc.world.lawnB });
    for (let r = 0; r < LANES; r++) for (let c = 0; c < COLS; c++) {
      const tile = new THREE.Mesh(tileGeo, (r + c) % 2 ? lawnA : lawnB);
      tile.position.set(colX(c), 0, laneZ(r));
      tileGroup.add(tile);
    }

    sun = lc.startSun;
    cooldowns = PLANTS.map(() => 0);
    spawnedCount = 0;
    totalWave = lc.waveCount;
    spawnTimer = .8;
    skySunTimer = lc.missionId === 'limited' ? 99999 : 3.5;

    for (const ob of lc.obstacles) {
      let mesh;
      if (ob.kind === 'toxic' || ob.kind === 'hose') {
        mesh = new THREE.Mesh(new THREE.CylinderGeometry(.52, .52, .06, 16), new THREE.MeshPhysicalMaterial({ color: ob.kind === 'toxic' ? 0x48ff68 : 0x2288dd, emissive: ob.kind === 'toxic' ? 0x186224 : 0x0, roughness: .15, clearcoat: 1 }));
        mesh.position.set(colX(ob.col), .04, laneZ(ob.lane));
      } else if (ob.kind === 'grave' || ob.kind === 'crate' || ob.kind === 'outpost') {
        const c = ob.kind === 'outpost' ? 0x883858 : ob.kind === 'grave' ? 0x565a6a : 0x9b643b;
        mesh = new THREE.Mesh(new THREE.BoxGeometry(.58, .85, .36), pbr('rock', { color: c }));
        mesh.position.set(colX(ob.col), .42, laneZ(ob.lane));
      } else {
        mesh = new THREE.Mesh(new THREE.DodecahedronGeometry(.46, 1), pbr('rock', { color: ob.kind === 'hay' ? 0xd4a848 : 0x76726a }));
        mesh.position.set(colX(ob.col), .38, laneZ(ob.lane));
      }
      scene.add(mesh);
      obstacles.push({ ...ob, mesh });
    }

    if (lc.missionId === 'rescue') {
      for (const lane of [1, 3]) {
        const gm = buildGnomeModel();
        gm.position.set(colX(0), 0, laneZ(lane));
        scene.add(gm);
        gnomes.push({ mesh: gm, col: 0, lane, hp: 10 });
      }
    }

    for (let lane = 0; lane < LANES; lane++) {
      const m = buildMower();
      m.position.set(-5.7, 0, laneZ(lane));
      scene.add(m);
      mowers.push({ mesh: m, lane, active: false, used: false });
    }
    hud();
    Audio.sfx('levelup');
  }

  function damageEnemy(hit, dmg, { frost = false, poison = false, root = 0, knock = 0 } = {}) {
    hit.hp -= dmg;
    if (frost) hit.chill = 3.5;
    if (poison) hit.poison = 4.0;
    if (root > 0 && !hit.type.boss) hit.rooted = Math.max(hit.rooted, root);
    if (knock > 0 && !hit.type.boss) hit.mesh.position.x = Math.min(6.9, hit.mesh.position.x + knock);
    if (hit.mesh.userData.helmet && hit.hp <= hit.maxHp * .65) hit.mesh.userData.helmet.visible = false;
    if (hit.hp <= hit.maxHp * .55 && !hit.mesh.userData.pantsDropped) {
      hit.mesh.userData.dropPants?.();
      fx.burst(hit.mesh.position, 0xffeff6, 6);
    }
    hit.hpBar.visible = true;
    hit.hpBar.scale.x = Math.max(.05, hit.hp / hit.maxHp);
    hit.hpBar.material.color.setHex(hit.hp / hit.maxHp < .35 ? 0xff4668 : 0x52eb64);
    if (hit.hp <= 0 && hit.alive) {
      hit.alive = false; hit.dying = .45; score += hit.type.score;
      fx.explosion(hit.mesh.position, hit.type.skin || 0x70b868, .65); Audio.sfx('pop');
      if (score >= 10000) ctx.achieve(`${id}:score`);
      hud();
    }
  }

  function update(dt) {
    if (state !== 'playing') return;
    dt = Math.min(dt, .05); elapsed += dt; spawnTimer -= dt; skySunTimer -= dt;
    for (let i = 0; i < cooldowns.length; i++) cooldowns[i] = Math.max(0, cooldowns[i] - dt);

    if (lc.missionId === 'mystery') {
      mysteryTimer -= dt;
      if (mysteryTimer <= 0) { mysteryTimer = 10; rollMysteryDeck(); renderDock(); }
    }

    if (Input.pressed('left')) { cursorCol = Math.max(0, cursorCol - 1); renderDock(); }
    if (Input.pressed('right')) { cursorCol = Math.min(COLS - 1, cursorCol + 1); renderDock(); }
    if (Input.pressed('up')) { cursorLane = Math.max(0, cursorLane - 1); renderDock(); }
    if (Input.pressed('down')) { cursorLane = Math.min(LANES - 1, cursorLane + 1); renderDock(); }
    if (Input.pressed('alt')) { selectedCard = (selectedCard + 1) % unlockedPlants().length; Audio.sfx('select'); renderDock(); }
    cursor.position.set(colX(cursorCol), .06, laneZ(cursorLane));
    cursorLight.position.set(cursor.position.x, 2.5, cursor.position.z);

    if (Input.pressed('fire')) {
      collectAllNearbySun();
      plantOrUpgradeAt(cursorCol, cursorLane);
    }

    if (skySunTimer <= 0) {
      spawnSun(colX(Math.floor(Math.random() * COLS)), laneZ(Math.floor(Math.random() * LANES)), true);
      skySunTimer = 6.0;
    }
    for (let i = sunOrbs.length - 1; i >= 0; i--) {
      const o = sunOrbs[i]; o.life -= dt;
      if (o.mesh.position.y > o.targetY) o.mesh.position.y -= dt * 2.2;
      o.mesh.rotation.y += dt * 2;
      if (o.life < 6.5 && o.mesh.position.distanceTo(cursor.position) < 2.0) {
        sun += o.amount; Audio.sfx('pickup'); fx.burst(o.mesh.position, 0xffe448, 8);
        scene.remove(o.mesh); sunOrbs.splice(i, 1); hud(); continue;
      }
      if (o.life <= 0) { scene.remove(o.mesh); sunOrbs.splice(i, 1); }
    }

    if (spawnTimer <= 0 && spawnedCount < totalWave) {
      spawnZombie();
      spawnTimer = lc.spawnInterval;
    }

    for (let i = plants.length - 1; i >= 0; i--) {
      const p = plants[i]; p.timer -= dt;
      p.recoil = Math.max(0, p.recoil - dt * 5);
      p.hurtFlash = Math.max(0, p.hurtFlash - dt * 4);
      const head = p.mesh.userData.head;
      if (head) head.rotation.z = Math.sin(elapsed * 2.5 + p.col) * .06 + p.recoil * .25 + Math.sin(p.hurtFlash * 20) * .15;

      const pid = p.def.id;
      if (pid === 'savage_sun') {
        if (head) head.rotation.x += dt * .7;
        const biteTarget = enemies.find(e => e.alive && e.lane === p.lane && Math.abs(e.mesh.position.x - colX(p.col)) < 1.35);
        if (biteTarget && (p.biteClock = (p.biteClock || 0) - dt) <= 0) {
          p.biteClock = 1.1; p.recoil = 1; Audio.sfx('chomp');
          damageEnemy(biteTarget, 4 * p.tier); fx.burst(biteTarget.mesh.position, 0xffdc48, 8);
        }
        if (p.timer <= 0) { p.timer = p.def.rate; spawnSun(colX(p.col) + .2, laneZ(p.lane), false, 25 * p.tier); }
      } else if (pid === 'jalapeno') {
        p.mesh.scale.setScalar(1.2 + Math.sin(elapsed * 26) * .18);
        if (p.timer <= 0) {
          fx.explosion(p.mesh.position, 0xff3818, 2.2); Audio.sfx('explode');
          const flame = new THREE.Mesh(new THREE.BoxGeometry(12, .55, .95), new THREE.MeshBasicMaterial({ color: 0xff4818, transparent: true, opacity: .82 }));
          flame.position.set(.5, .45, laneZ(p.lane)); scene.add(flame); beams.push({ mesh: flame, life: .45 });
          for (const e of enemies) if (e.alive && e.lane === p.lane) damageEnemy(e, 26 * p.tier);
          for (let oi = obstacles.length - 1; oi >= 0; oi--) {
            if (obstacles[oi].kind === 'outpost' && obstacles[oi].lane === p.lane) {
              scene.remove(obstacles[oi].mesh); obstacles.splice(oi, 1);
            }
          }
          scene.remove(p.mesh); plants.splice(i, 1);
        }
      } else if (pid === 'orchid') {
        if (p.timer <= 0) {
          const nearby = enemies.filter(e => e.alive && e.mesh.position.distanceTo(p.mesh.position) < 4.6).slice(0, 3);
          if (nearby.length) {
            p.timer = p.def.rate / (1 + (p.tier - 1) * .2); p.recoil = 1; Audio.sfx('laser');
            for (const target of nearby) {
              damageEnemy(target, 2.4 * p.tier);
              const arc = new THREE.Mesh(new THREE.BoxGeometry(p.mesh.position.distanceTo(target.mesh.position), .06, .06), frostMat);
              arc.position.copy(p.mesh.position).lerp(target.mesh.position, .5); arc.position.y = .65;
              arc.lookAt(target.mesh.position.x, .65, target.mesh.position.z); arc.rotateY(Math.PI / 2);
              scene.add(arc); beams.push({ mesh: arc, life: .16 });
            }
          }
        }
      } else if (pid === 'toxic') {
        if (p.timer <= 0 && enemies.some(e => e.alive && e.lane === p.lane && e.mesh.position.x > colX(p.col) && e.mesh.position.x < colX(p.col) + 4.8)) {
          p.timer = p.def.rate; p.recoil = 1; Audio.sfx('whoosh', { vol: .3 });
          const cm = new THREE.Mesh(cloudGeo, cloudMat);
          cm.position.set(colX(p.col) + 1.9, .55, laneZ(p.lane)); scene.add(cm);
          poisonClouds.push({ mesh: cm, lane: p.lane, life: 3.8 });
        }
      } else if (pid === 'doomtrap') {
        const melee = enemies.find(e => e.alive && e.lane === p.lane && e.mesh.position.x > colX(p.col) - .2 && e.mesh.position.x - colX(p.col) < 1.8);
        if (melee && p.timer <= 0) {
          p.timer = p.def.rate; p.recoil = 1; Audio.sfx('chomp');
          damageEnemy(melee, melee.type.boss ? 9 * p.tier : 999);
          fx.burst(melee.mesh.position, 0xff4898, 14);
        }
      } else if (pid === 'ivy') {
        const melee = enemies.find(e => e.alive && e.lane === p.lane && Math.abs(e.mesh.position.x - colX(p.col)) < 1.85);
        if (melee && p.timer <= 0) {
          p.timer = p.def.rate; p.recoil = 1; Audio.sfx('hit');
          damageEnemy(melee, 2 * p.tier, { root: 2.6 });
          fx.ring(melee.mesh.position, 0x2a9d48, .75);
        }
      } else if (pid === 'cactus' || pid === 'frost' || pid === 'rose' || pid === 'coconut' || pid === 'pumpkin' || pid === 'melon') {
        const hasTarget = enemies.some(e => e.alive && e.lane === p.lane && e.mesh.position.x > colX(p.col))
          || obstacles.some(o => o.kind === 'outpost' && o.lane === p.lane && colX(o.col) > colX(p.col));
        if (hasTarget && p.timer <= 0) {
          p.timer = p.def.rate / (1 + (p.tier - 1) * .22); p.recoil = 1;
          const geo = pid === 'cactus' ? spikeGeo : (pid === 'pumpkin' || pid === 'melon' || pid === 'coconut') ? melonGeo : peaGeo;
          const mat = pid === 'frost' ? frostMat : pid === 'pumpkin' ? pumpkinMat : pid === 'melon' ? melonMat : pid === 'rose' ? roseMat : pid === 'coconut' ? cocoMat : peaMat;
          const m = new THREE.Mesh(geo, mat);
          m.position.set(colX(p.col) + .45, pid === 'coconut' ? .28 : .65, laneZ(p.lane)); scene.add(m);
          shots.push({
            mesh: m, lane: p.lane, owner: p,
            frost: pid === 'frost',
            splash: pid === 'pumpkin' || pid === 'melon',
            pierce: pid === 'cactus' ? 2 : pid === 'coconut' ? 4 : 1,
            knock: pid === 'coconut' ? .7 : pid === 'melon' ? .4 : 0,
            lifesteal: pid === 'rose',
            hitSet: new Set(),
            dmg: pid === 'pumpkin' ? 5 * p.tier : pid === 'melon' ? 4 * p.tier : pid === 'coconut' ? 3.5 * p.tier : (pid === 'cactus' ? 1.6 : 1.3) * p.tier,
          });
          Audio.sfx('pew', { vol: .35 });
        }
      }
    }

    for (let i = beams.length - 1; i >= 0; i--) {
      beams[i].life -= dt;
      if (beams[i].life <= 0) { scene.remove(beams[i].mesh); beams.splice(i, 1); }
    }
    for (let i = poisonClouds.length - 1; i >= 0; i--) {
      const pc = poisonClouds[i]; pc.life -= dt; pc.mesh.rotation.y += dt;
      for (const e of enemies) if (e.alive && e.lane === pc.lane && Math.abs(e.mesh.position.x - pc.mesh.position.x) < 1.3) damageEnemy(e, dt * 1.9, { poison: true });
      if (pc.life <= 0) { scene.remove(pc.mesh); poisonClouds.splice(i, 1); }
    }

    for (let i = shots.length - 1; i >= 0; i--) {
      const s = shots[i]; s.mesh.position.x += dt * 7.8;
      if (s.knock && !s.splash) s.mesh.rotation.z -= dt * 10;
      if (s.mesh.position.x > 7.2) { scene.remove(s.mesh); shots.splice(i, 1); continue; }

      const obHit = obstacles.find(o => o.kind === 'outpost' && o.lane === s.lane && Math.abs(colX(o.col) - s.mesh.position.x) < .5);
      if (obHit) {
        obHit.hp -= s.dmg; fx.burst(s.mesh.position, 0xff4898, 6); Audio.sfx('hit');
        if (obHit.hp <= 0) { scene.remove(obHit.mesh); obstacles.splice(obstacles.indexOf(obHit), 1); fx.explosion(obHit.mesh.position, 0x9b5de5, .8); }
        scene.remove(s.mesh); shots.splice(i, 1); continue;
      }

      const hit = enemies.find(e => e.alive && !s.hitSet.has(e) && e.lane === s.lane && Math.abs(e.mesh.position.x - s.mesh.position.x) < .5);
      if (hit) {
        s.hitSet.add(hit);
        if (s.splash) {
          fx.explosion(s.mesh.position, 0xff7818, 1.35); Audio.sfx('explode');
          for (const e of enemies) if (e.alive && Math.abs(e.lane - s.lane) <= 1 && Math.abs(e.mesh.position.x - s.mesh.position.x) < 1.65) damageEnemy(e, s.dmg, { knock: s.knock });
          scene.remove(s.mesh); shots.splice(i, 1);
        } else {
          damageEnemy(hit, s.dmg, { frost: s.frost, knock: s.knock });
          if (s.lifesteal && s.owner) {
            s.owner.hp = Math.min(s.owner.maxHp, s.owner.hp + 1.2);
            fx.burst(s.owner.mesh.position, 0xff3068, 5);
          }
          fx.burst(s.mesh.position, s.frost ? 0x62e8ff : 0x7eff72, 7); Audio.sfx('hit');
          s.pierce--;
          if (s.pierce <= 0) { scene.remove(s.mesh); shots.splice(i, 1); }
        }
      }
    }

    for (const m of mowers) {
      if (!m.active) continue;
      m.mesh.position.x += dt * 8.5;
      for (const e of enemies) if (e.alive && e.lane === m.lane && Math.abs(e.mesh.position.x - m.mesh.position.x) < .7) damageEnemy(e, 999);
      if (m.mesh.position.x > 7.5) { m.active = false; m.mesh.visible = false; }
    }

    for (let i = enemies.length - 1; i >= 0; i--) {
      const e = enemies[i];
      if (!e.alive) {
        e.dying -= dt; e.mesh.rotation.z += dt * 8; e.mesh.scale.multiplyScalar(Math.max(0.01, 1 - dt * 3));
        if (e.dying <= 0) { scene.remove(e.mesh); enemies.splice(i, 1); }
        continue;
      }
      e.chill = Math.max(0, e.chill - dt);
      e.rooted = Math.max(0, e.rooted - dt);
      e.iceShell.visible = e.chill > 0;
      if (e.poison > 0) { e.poison -= dt; damageEnemy(e, dt * 1.2); }
      if (e.type.boss) {
        e.bossClock -= dt;
        if (e.bossClock <= 0) {
          e.bossClock = 7.0; fx.ring(e.mesh.position, lc.world.bossColor, 1.6); Audio.sfx('ufo');
          spawnZombie(false, Math.max(0, e.lane - 1));
          spawnZombie(false, Math.min(LANES - 1, e.lane + 1));
          totalWave += 2;
        }
      }
      const plant = plants.find(p => p.lane === e.lane && Math.abs(colX(p.col) - e.mesh.position.x) < .54);
      const gnome = gnomes.find(g => g.lane === e.lane && Math.abs(colX(g.col) - e.mesh.position.x) < .54);
      e.mesh.userData.updateAnim?.(elapsed + i, !!(plant || gnome));
      if (plant) {
        plant.eatClock += dt;
        if (plant.eatClock > .65) {
          plant.eatClock = 0; plant.hp -= e.type.dmg; plant.hurtFlash = 1;
          fx.burst(plant.mesh.position, 0xff8080, 6); Audio.sfx('chomp', { vol: .4 });
          if (plant.hp <= 0) { scene.remove(plant.mesh); plants.splice(plants.indexOf(plant), 1); renderDock(); }
        }
      } else if (gnome) {
        gnome.hp -= dt * e.type.dmg * 1.6;
        if (gnome.hp <= 0) {
          lives = 0; state = 'over'; Audio.sfx('die'); dock.style.display = 'none'; ctx.gameOver(score); return;
        }
      } else if (e.rooted <= 0) {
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
      const mowersLeft = mowers.filter(m => !m.used).length;
      const stars = mowersLeft >= 5 ? 3 : mowersLeft >= 3 ? 2 : 1;
      progress.stars[currentLevel] = Math.max(progress.stars[currentLevel] || 0, stars);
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
    dispose() { dock.remove(); document.getElementById('doom-levels')?.remove(); fx.dispose(); disposeTree(scene); peaGeo.dispose(); spikeGeo.dispose(); melonGeo.dispose(); peaMat.dispose(); frostMat.dispose(); pumpkinMat.dispose(); melonMat.dispose(); roseMat.dispose(); cocoMat.dispose(); sunGeo.dispose(); sunMat.dispose(); cloudGeo.dispose(); cloudMat.dispose(); },
    qaSetLevel(lv) { currentLevel = clamp(lv, 1, 30); build(); },
    qaSpawnBoss() { spawnZombie(true, 2); },
    qa() { return { id, score, lives, level: currentLevel, world: lc.world.name, mission: lc.missionId, state, enemies: enemies.length, plants: plants.length, unlockedPlants: unlockedPlants().length, obstacles: obstacles.length, sig: `${lc.world.id}:${lc.missionId}:${totalWave}:${sun}:${obstacles.map(o=>o.col+'-'+o.lane+o.kind[0]).join(',')}`, shots: shots.length, shotsFired, bullets: shots.length, sun, mowersLeft: mowers.filter(m => !m.used).length, player: cursor.position.toArray(), elapsed }; },
  };
}

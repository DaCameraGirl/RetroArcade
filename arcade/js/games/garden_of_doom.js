import * as THREE from 'three';
import { Input } from '../core/input.js';
import { Audio } from '../core/audio.js';
import { Save } from '../core/save.js';
import { Fx } from '../core/fx.js';
import { pbr, disposeTree } from '../core/assets.js';
import { attachArcadePlayerAvatar, avatarBone } from '../lobby/avatar.js';
import { WORLDS, PLANTS, TUTORIAL_STEPS, STAR_UPGRADES, getActiveUpgrades, levelConfig } from './doom/data.js';
import { buildPlantModel, buildGiantSunflower, buildGnomeModel, buildZombieModel, buildWorldScenery, buildObstacleModel, buildGuardianStaff } from './doom/models.js';
import { createDoomUI } from './doom/ui.js';

const clamp = THREE.MathUtils.clamp;
const LANES = 5, COLS = 9, TILE = 1.24;
const laneZ = lane => -2.48 + lane * TILE;
const colX = col => -4.6 + col * TILE;
const PROGRESS_KEY = 'retroarcade3d_doom_v2';

function loadProgress() {
  try {
    const p = JSON.parse(localStorage.getItem(PROGRESS_KEY) || 'null');
    if (p && Number.isFinite(p.unlocked)) {
      const stars = {};
      for (let level = 1; level <= 30; level++) {
        const rating = p.stars?.[level];
        if (Number.isInteger(rating) && rating >= 1 && rating <= 3) stars[level] = rating;
      }
      return { unlocked: clamp(Math.floor(p.unlocked), 1, 30), stars, tutDone: !!p.tutDone };
    }
  } catch {}
  return { unlocked: 1, stars: {}, tutDone: false };
}
function saveProgress(p) {
  try { localStorage.setItem(PROGRESS_KEY, JSON.stringify(p)); } catch {}
}

function buildMower(reinforced = false) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(.7, .3, .58), new THREE.MeshPhysicalMaterial({ color: 0x244886, metalness: .5, roughness: .24, clearcoat: .85 }));
  body.position.y = .22; g.add(body);
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(.72, .06, .6), new THREE.MeshStandardMaterial({ color: 0xd7b77a, metalness: .82, roughness: .22 }));
  stripe.position.y = .14; g.add(stripe);
  const crest = new THREE.Mesh(new THREE.ConeGeometry(.11, .22, 4), new THREE.MeshStandardMaterial({ color: 0xd7b77a, metalness: .9, roughness: .18 }));
  crest.rotation.z = -Math.PI / 2; crest.position.set(.42, .24, 0); crest.visible = reinforced; g.add(crest);
  const motor = new THREE.Mesh(new THREE.CylinderGeometry(.15, .17, .22, 10), new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: .82, roughness: .2 }));
  motor.position.y = .43; g.add(motor);
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(.028, .028, .68, 8), new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: .72 }));
  handle.rotation.z = .65; handle.position.set(-.36, .52, 0); g.add(handle);
  const wheels = [];
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x161d2c, roughness: .7 });
  const spokeMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: .75, roughness: .25 });
  for (const sx of [-.24, .24]) for (const sz of [-.32, .32]) {
    const wp = new THREE.Group();
    wp.position.set(sx, .13, sz);
    const w = new THREE.Mesh(new THREE.CylinderGeometry(.13, .13, .08, 12), tireMat);
    w.rotation.x = Math.PI / 2; wp.add(w);
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(.2, .035, .095), spokeMat);
    wp.add(spoke);
    g.add(wp);
    wheels.push(wp);
  }
  g.userData.wheels = wheels;
  g.userData.crest = crest;
  return g;
}

const CHORUS_LYRICS = [
  "I'm a giant sunflower, watch those zombies cower!",
  "Photosynthesis power — it's my munching hour!",
  "Drop your polka-dot pants and do the garden dance!",
];

function playSunflowerChorus() {
  const line = CHORUS_LYRICS[Math.floor(Math.random() * CHORUS_LYRICS.length)];
  try {
    if (typeof speechSynthesis !== 'undefined' && !Save.settings.muted) {
      const u = new SpeechSynthesisUtterance(line);
      u.pitch = 1.25; u.rate = 1.05;
      speechSynthesis.speak(u);
    }
  } catch {}
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx || Save.settings.muted) return line;
    const ac = playSunflowerChorus._ac || (playSunflowerChorus._ac = new Ctx());
    if (ac.state === 'suspended') ac.resume();
    const notes = [523.25, 659.25, 783.99, 1046.5, 987.77, 783.99, 880, 1046.5];
    const now = ac.currentTime;
    notes.forEach((freq, i) => {
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = i % 2 === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, now + i * 0.14);
      gain.gain.setValueAtTime(0.001, now + i * 0.14);
      gain.gain.exponentialRampToValueAtTime(0.14 * Save.settings.master, now + i * 0.14 + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.14 + 0.13);
      osc.connect(gain); gain.connect(ac.destination);
      osc.start(now + i * 0.14); osc.stop(now + i * 0.14 + 0.14);
    });
  } catch {}
  return line;
}

export function createGardenOfDoom(ctx) {
  const id = 'garden-of-doom';
  const scene = new THREE.Scene(); scene.background = new THREE.Color('#1d4a7e'); scene.fog = new THREE.Fog('#235288', 18, 45);
  const hemiLight = new THREE.HemisphereLight(0xd8f0ff, 0x1c2e38, 2.5);
  scene.add(hemiLight);
  const sunLight = new THREE.DirectionalLight(0xfff0c8, 2.4); sunLight.position.set(-5, 11, 6); scene.add(sunLight);
  const cursorLight = new THREE.PointLight(0xfff2b0, 0, 8);
  cursorLight.position.set(0, 2.5, 0); scene.add(cursorLight);

  const camera = new THREE.PerspectiveCamera(45, innerWidth / innerHeight, .1, 80);
  camera.userData.customFit = true;
  const boardCorners = [
    ...[-6.15, 7.05].flatMap(x => [-3.65, 4.25].map(z => new THREE.Vector3(x, 0, z))),
    new THREE.Vector3(-5.65, 2.55, -3.55),
    new THREE.Vector3(-5.55, 2.35, 4.05),
    new THREE.Vector3(6.85, 2.75, -2.5),
    new THREE.Vector3(6.85, 2.75, 2.5),
  ];
  const projectedCorner = new THREE.Vector3();
  let viewportWidth = 0, viewportHeight = 0;
  let priorTop = 0, priorBottom = 0;
  let midnight = false;
  function fitFog() {
    const distance = camera.position.length();
    scene.fog.near = midnight ? Math.max(8, distance - 3) : Math.max(18, distance + 1);
    scene.fog.far = midnight ? Math.max(22, distance + 12) : Math.max(45, distance + 24);
  }
  function fitBoardCamera({ topEdge = 0, bottomEdge = 0 } = {}) {
    if (viewportWidth === innerWidth && viewportHeight === innerHeight && priorTop === topEdge && priorBottom === bottomEdge) return;
    viewportWidth = innerWidth;
    viewportHeight = Math.max(1, innerHeight);
    priorTop = topEdge;
    priorBottom = bottomEdge;
    const aspect = viewportWidth / viewportHeight;
    camera.aspect = aspect;
    camera.fov = aspect < 1 ? 56 : 45;
    const top = topEdge > 0 ? Math.min(viewportHeight * .42, topEdge + 8) : Math.min(104, viewportHeight * .24);
    const bottom = bottomEdge > 0 ? Math.min(viewportHeight * .35, bottomEdge + 8) : Math.min(82, viewportHeight * .22);
    camera.setViewOffset(viewportWidth, viewportHeight, 0, (bottom - top) / 2, viewportWidth, viewportHeight);
    for (let scale = 1; scale <= 5.5; scale += .06) {
      camera.position.set(.45, 9.0 * scale, 9.6 * scale);
      camera.lookAt(.45, .25, .2);
      camera.updateMatrixWorld();
      if (boardCorners.every(corner => {
        projectedCorner.copy(corner).project(camera);
        const y = (1 - projectedCorner.y) * viewportHeight / 2;
        return Math.abs(projectedCorner.x) < .94 && y > top && y < viewportHeight - bottom;
      })) break;
    }
    fitFog();
  }
  fitBoardCamera();
  const playerAv = attachArcadePlayerAvatar(scene, Save.settings.avatar, { name: 'Garden of Doom player', position: [-5.55, 0, 4.05], rotationY: Math.PI - 0.58, scale: 1.32, grip: 'mallet' });
  const avPlinth = new THREE.Mesh(new THREE.CylinderGeometry(.56, .64, .06, 8), new THREE.MeshStandardMaterial({ color: 0x1e2c44, roughness: .7, metalness: .25 }));
  avPlinth.position.set(-5.55, .02, 4.05); scene.add(avPlinth);
  const avPlinthTrim = new THREE.Mesh(new THREE.TorusGeometry(.57, .022, 6, 16), new THREE.MeshStandardMaterial({ color: 0xd7b77a, metalness: .85, roughness: .22 }));
  avPlinthTrim.rotation.x = Math.PI / 2; avPlinthTrim.position.set(-5.55, .05, 4.05); scene.add(avPlinthTrim);
  let staffGroup = null;
  function syncAvatarEquipment() {
    if (staffGroup || !playerAv.ready) return;
    const avRoot = scene.getObjectByName('Garden of Doom player');
    if (!avRoot) return;
    const hand = avatarBone(avRoot, 'RightHand', 'MiddleHand.R', 'Palm.R');
    if (!hand) return;
    staffGroup = buildGuardianStaff();
    staffGroup.position.set(0.02, 0.04, 0.02);
    staffGroup.rotation.set(Math.PI * 0.48, 0, -0.14);
    hand.add(staffGroup);
  }

  const worldGroup = new THREE.Group(); scene.add(worldGroup);
  const tileGroup = new THREE.Group(); scene.add(tileGroup);
  const tileGeo = new THREE.BoxGeometry(TILE * .96, .06, TILE * .96);

  const giantSun = buildGiantSunflower();
  giantSun.position.set(-5.65, 0, -3.55);
  scene.add(giantSun);

  const fx = new Fx(scene, ctx.renderer.preset.particles, 750);
  const cursorMat = new THREE.MeshBasicMaterial({ color: 0x48b884, transparent: true, opacity: .6 });
  const cursor = new THREE.Mesh(new THREE.BoxGeometry(TILE * .92, .09, TILE * .92), cursorMat);
  cursor.position.y = .06; scene.add(cursor);

  const tutRing = new THREE.Mesh(
    new THREE.RingGeometry(.42, .56, 24),
    new THREE.MeshBasicMaterial({ color: 0xd7b77a, side: THREE.DoubleSide, transparent: true, opacity: .9 })
  );
  tutRing.rotation.x = -Math.PI / 2; tutRing.position.y = .1; tutRing.visible = false;
  scene.add(tutRing);

  const peaGeo = new THREE.SphereGeometry(.16, 12, 10);
  const spikeGeo = new THREE.ConeGeometry(.09, .36, 6); spikeGeo.rotateZ(-Math.PI / 2);
  const melonGeo = new THREE.SphereGeometry(.26, 12, 10);
  const peaMat = new THREE.MeshBasicMaterial({ color: 0x58c488, toneMapped: false });
  const frostMat = new THREE.MeshBasicMaterial({ color: 0x70b8f0, toneMapped: false });
  const pumpkinMat = new THREE.MeshBasicMaterial({ color: 0xe88a32, toneMapped: false });
  const melonMat = new THREE.MeshBasicMaterial({ color: 0x369e66, toneMapped: false });
  const roseMat = new THREE.MeshBasicMaterial({ color: 0xd83a68, toneMapped: false });
  const cocoMat = new THREE.MeshStandardMaterial({ color: 0x5a687c, roughness: .45, metalness: .35 });
  const sunGeo = new THREE.SphereGeometry(.34, 14, 10);
  const sunMat = new THREE.MeshBasicMaterial({ color: 0xd7b77a, toneMapped: false });
  const cloudGeo = new THREE.SphereGeometry(.55, 10, 8);
  const cloudMat = new THREE.MeshBasicMaterial({ color: 0x4ca882, transparent: true, opacity: .38 });

  const progress = loadProgress();
  let activeUpgrades = getActiveUpgrades(progress);
  let currentLevel = progress.unlocked;
  let selectedCard = 0, cursorLane = 2, cursorCol = 2, shovelMode = false;
  let plants = [], enemies = [], shots = [], sunOrbs = [], mowers = [], obstacles = [], poisonClouds = [], beams = [], gnomes = [], tileMeshes = [];
  let cooldowns = PLANTS.map(() => 0);
  let mysteryDeck = null, mysteryTimer = 10;
  let score = 0, lives = 1, sun = 150, state = 'menu', elapsed = 0, spawnTimer = 1, skySunTimer = 4, spawnedCount = 0, defeatedCount = 0, totalWave = 10, shotsFired = 0, lc = levelConfig(1), bossActive = false;
  let missionStartScore = 0;
  let chorusCd = 0, singTimer = 0, waveWarned = false;
  let uiTimer = 0;
  let avPlantPulse = 0, avAltPulse = 0;
  let tutorialActive = false, tutStep = 0;

  const ZOMBIE_TYPES = [
    { id: 'walker', hp: 5, speed: .45, dmg: 1, scale: 1.05, score: 80, skin: 0x629678, cloth: 0x3b4d70 },
    { id: 'cone', hp: 10, speed: .42, dmg: 1, scale: 1.08, score: 130, skin: 0x629678, cloth: 0x4a3d6e, armor: 'cone' },
    { id: 'bucket', hp: 16, speed: .38, dmg: 1.2, scale: 1.1, score: 180, skin: 0x5c8c72, cloth: 0x304056, armor: 'bucket' },
    { id: 'runner', hp: 5, speed: .95, dmg: 1.2, scale: 1.0, score: 140, skin: 0x6da082, cloth: 0xb0324e, fast: true },
    { id: 'crawler', hp: 6, speed: .78, dmg: 1.0, scale: .92, score: 130, skin: 0x4e7864, cloth: 0x2d3f4a, crawl: true },
    { id: 'giant', hp: 28, speed: .28, dmg: 2.5, scale: 1.48, score: 350, skin: 0x4a7460, cloth: 0x34425c, giant: true },
  ];

  function unlockedPlants() {
    if (tutorialActive) return PLANTS.slice(0, 2);
    const base = PLANTS.filter(p => p.unlock <= Math.max(currentLevel, progress.unlocked));
    if (lc.missionId === 'mystery' && mysteryDeck) return mysteryDeck;
    return base;
  }

  function rollMysteryDeck() {
    const previous = mysteryDeck?.[selectedCard];
    const [sunflower, cactus, ...pool] = PLANTS.filter(p => p.unlock <= Math.max(currentLevel, progress.unlocked));
    const draw = [sunflower, cactus];
    while (draw.length < 5 && pool.length) draw.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
    mysteryDeck = draw;
    selectedCard = Math.max(0, draw.indexOf(previous));
  }

  const outpostsLeft = () => obstacles.filter(o => o.kind === 'outpost').length;
  let modalReturn = null;
  let missionResult = null;

  function openMap() {
    const previous = state;
    modalReturn = () => {
      state = previous;
      if (state === 'menu') ui.showTitleMenu(progress);
      else if (state === 'mission-intro') ui.showBriefing(lc, tutorialActive, progress);
      else if (missionResult) ui.showResult(missionResult);
      syncUI();
    };
    if (state === 'playing') state = 'paused';
    syncUI();
    ui.showWorldMap(progress, currentLevel, previous === 'playing' ? 'RESUME' : 'BACK');
  }

  const ui = createDoomUI({
    selectCard(idx) {
      shovelMode = false;
      selectedCard = idx;
      Audio.sfx('select');
      syncUI();
    },
    pickLevel(lv) {
      if (lv > progress.unlocked) return;
      tutorialActive = false;
      currentLevel = lv;
      score = 0;
      build(true);
    },
    refresh() { syncUI(); },
    action(act) {
      if (act === 'start-tut' || act === 'tut') {
        tutorialActive = true; score = 0; currentLevel = 1; build(true);
      }
      else if (act === 'start-camp') { tutorialActive = false; score = 0; currentLevel = progress.unlocked; build(true); }
      else if (act === 'open-map' || act === 'map') openMap();
      else if (act === 'begin-mission') { ui.hideModal(); state = 'playing'; syncUI(); }
      else if (act === 'help') {
        const previous = state;
        modalReturn = () => { state = previous; syncUI(); };
        state = 'paused';
        syncUI();
        ui.showHelp();
      }
      else if (act === 'close-modal') {
        const restore = modalReturn;
        modalReturn = null;
        ui.hideModal();
        restore?.();
      }
      else if (act === 'skip-tut') { tutorialActive = false; currentLevel = progress.unlocked; progress.tutDone = true; saveProgress(progress); build(true); }
      else if (act === 'restart' || act === 'retry-mission') { ui.hideModal(); score = missionStartScore; build(false); }
      else if (act === 'pause' && (state === 'playing' || state === 'paused')) {
        state = state === 'paused' ? 'playing' : 'paused';
        syncUI();
      }
      else if (act === 'shovel') { shovelMode = !shovelMode; avAltPulse = 0.25; Audio.sfx('select'); syncUI(); }
      else if (act === 'upgrade') { plantOrUpgradeAt(cursorCol, cursorLane, true); }
      else if (act === 'special') { activateChorus(); }
      else if (act === 'next-mission') {
        if (state !== 'complete') return;
        ui.hideModal();
        if (tutorialActive) { tutorialActive = false; progress.tutDone = true; saveProgress(progress); currentLevel = progress.unlocked; score = 0; }
        else currentLevel = Math.min(30, currentLevel + 1);
        build(true);
      } else if (act === 'finish-game') { ui.hideModal(); state = 'over'; ctx.gameOver(score); }
    },
  });

  function upgradeCostFor(plant) {
    if (!plant || plant.tier >= 3) return 0;
    const discount = !tutorialActive && activeUpgrades.has('golden_fertilizer') ? 15 : 0;
    return Math.max(15, plant.tier * 75 - discount);
  }

  function syncUI() {
    const avail = unlockedPlants();
    if (selectedCard >= avail.length) selectedCard = 0;
    const hoveredPlant = plants.find(p => p.col === cursorCol && p.lane === cursorLane) || null;
    ui.render({
      state, lc, sun, cooldowns, avail, selectedCard, shovelMode, hoveredPlant, upgradeCost: upgradeCostFor(hoveredPlant),
      chorusCd, tutorialActive, tutStep,
      defeated: defeatedCount, totalWave, outpostsLeft: outpostsLeft(), mowersLeft: mowers.filter(m => !m.used).length,
    });
  }

  function hud() {
    ctx.hud({
      score,
      hi: Save.hi(id),
      lives: `☀${sun} · MOW:${mowers.filter(m => !m.used).length}`,
      level: tutorialActive ? 'TUTORIAL' : `LV ${currentLevel}/30 · ${lc.world.name}`,
      title: 'GARDEN OF DOOM',
    });
    syncUI();
  }

  function spawnSun(x, z, fromSky = false, amount = 25) {
    const m = new THREE.Mesh(sunGeo, sunMat);
    m.position.set(x, fromSky ? 4.8 : .95, z);
    scene.add(m);
    let marker = null;
    if (fromSky) {
      marker = new THREE.Group();
      marker.position.set(x, 0.05, z);
      const ring = new THREE.Mesh(new THREE.RingGeometry(.28, .42, 20), new THREE.MeshBasicMaterial({ color: 0xd8bd72, side: THREE.DoubleSide, transparent: true, opacity: .85 }));
      ring.rotation.x = -Math.PI / 2;
      marker.add(ring);
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(.06, .34, 4.5, 10, 1, true), new THREE.MeshBasicMaterial({ color: 0xd8bd72, transparent: true, opacity: .16, side: THREE.DoubleSide, depthWrite: false }));
      beam.position.y = 2.25;
      marker.add(beam);
      scene.add(marker);
    }
    sunOrbs.push({ mesh: m, marker, targetY: .42, life: 9.0, amount });
  }

  function collectSunOrb(index) {
    const o = sunOrbs[index];
    if (!o) return;
    sun += o.amount; Audio.sfx('pickup'); fx.burst(o.mesh.position, 0xd7b77a, 8);
    avPlantPulse = Math.max(avPlantPulse, 0.28);
    scene.remove(o.mesh);
    if (o.marker) removeOwned(o.marker);
    sunOrbs.splice(index, 1);
    if (tutorialActive && tutStep === 0) advanceTutorial(1);
    hud();
  }

  function collectAllNearbySun() {
    for (let i = sunOrbs.length - 1; i >= 0; i--) {
      const p = sunOrbs[i].mesh.position;
      if (Math.hypot(p.x - cursor.position.x, p.z - cursor.position.z) < 2.2) collectSunOrb(i);
    }
  }

  function advanceTutorial(nextStep) {
    tutStep = nextStep;
    if (tutStep === 2) {
      spawnZombie(false, 2);
      ui.showWave('TUTORIAL ZOMBIE APPROACHING LANE 3!');
    } else if (tutStep === 3) {
      sun = Math.max(sun, 100);
    } else if (tutStep === 4) {
      sun = Math.max(sun, 125);
      chorusCd = 0;
    } else if (tutStep === 6) {
      sun = Math.max(sun, 75);
      spawnZombie(false, 2);
      spawnZombie(false, 3);
    }
    syncUI();
  }

  function activateChorus() {
    if (state !== 'playing' || chorusCd > 0 || sun < 100) { Audio.sfx('hit', { vol: .25 }); return false; }
    const sovereign = !tutorialActive && activeUpgrades.has('sovereign_chorus');
    sun -= 100; chorusCd = sovereign ? 11 : 14; singTimer = 2.8;
    avAltPulse = 0.9;
    const lyric = playSunflowerChorus();
    fx.ring(giantSun.position, 0xd7b77a, 2.6);
    fx.burst(giantSun.position.clone().add(new THREE.Vector3(0, 1.8, 0)), 0xd7b77a, 18);
    for (const p of plants) {
      p.hp = sovereign ? p.maxHp : Math.min(p.maxHp, p.hp + 3);
      p.timer = Math.min(p.timer, 0.1);
      fx.burst(p.mesh.position, 0xd7b77a, 6);
    }
    for (const e of enemies) {
      if (e.alive) {
        damageEnemy(e, sovereign ? 14 : 8);
        e.chill = Math.max(e.chill, sovereign ? 3.4 : 2.2);
      }
    }
    ui.showWave(`🌻 "${lyric.toUpperCase()}" 🎵`, 2800);
    if (tutorialActive && tutStep === 4) advanceTutorial(5);
    hud();
    return true;
  }

  function tileValidStatus(col, lane) {
    if (obstacles.some(o => o.col === col && o.lane === lane) || gnomes.some(g => g.col === col && g.lane === lane)) return 'blocked';
    const existing = plants.find(p => p.col === col && p.lane === lane);
    if (shovelMode) return existing ? 'shovel' : 'blocked';
    if (existing) {
      if (existing.tier >= 3) return 'blocked';
      return sun >= upgradeCostFor(existing) ? 'upgrade' : 'blocked';
    }
    const avail = unlockedPlants();
    const def = avail[selectedCard] || avail[0];
    const cdIdx = PLANTS.indexOf(def);
    return (cooldowns[cdIdx] <= 0 && sun >= def.cost) ? 'valid' : 'blocked';
  }

  function plantOrUpgradeAt(col, lane, upgradeOnly = false) {
    if (state !== 'playing') return false;
    if (obstacles.some(o => o.col === col && o.lane === lane) || gnomes.some(g => g.col === col && g.lane === lane)) {
      Audio.sfx('hit', { vol: .25 }); return false;
    }
    const existing = plants.find(p => p.col === col && p.lane === lane);
    if (shovelMode) {
      if (!existing) return false;
      const refund = Math.floor(existing.def.cost * 0.5);
      sun += refund;
      removeOwned(existing.mesh);
      plants.splice(plants.indexOf(existing), 1);
      shovelMode = false;
      avAltPulse = 0.42;
      Audio.sfx('pop');
      fx.burst(existing.mesh.position, 0xd7b77a, 8);
      if (tutorialActive && tutStep === 5) advanceTutorial(6);
      hud();
      return true;
    }
    if (existing) {
      if (existing.tier >= 3) return false;
      const upCost = upgradeCostFor(existing);
      if (sun < upCost) { Audio.sfx('hit', { vol: .25 }); return false; }
      const hpGain = !tutorialActive && activeUpgrades.has('golden_fertilizer') ? 9 : 6;
      sun -= upCost; existing.tier++; existing.hp += hpGain; existing.maxHp += hpGain;
      existing.mesh.userData.tierCrown.visible = true;
      existing.mesh.scale.setScalar(1.2 + existing.tier * .08);
      avPlantPulse = 0.45;
      Audio.sfx('power'); fx.ring(existing.mesh.position, 0xd7b77a, .9);
      if (tutorialActive && tutStep === 3) advanceTutorial(4);
      hud();
      return true;
    }
    if (upgradeOnly) return false;
    const avail = unlockedPlants();
    const def = avail[selectedCard] || avail[0];
    const cdIdx = PLANTS.indexOf(def);
    if (cooldowns[cdIdx] > 0 || sun < def.cost) { Audio.sfx('hit', { vol: .3 }); return false; }
    sun -= def.cost;
    cooldowns[cdIdx] = def.cd;
    const mesh = buildPlantModel(def);
    mesh.position.set(colX(col), 0, laneZ(lane));
    scene.add(mesh);
    plants.push({ mesh, def, col, lane, tier: 1, hp: def.hp, maxHp: def.hp, timer: def.id === 'jalapeno' ? .7 : def.rate * .35, eatClock: 0, recoil: 0, hurtFlash: 0, swallow: 0 });
    avPlantPulse = 0.42;
    shotsFired++; Audio.sfx('power'); fx.ring(mesh.position, def.color, .75);
    if (tutorialActive && tutStep === 1 && def.id === 'savage_sun') advanceTutorial(2);
    else if (tutorialActive && tutStep === 2 && def.id === 'cactus') advanceTutorial(3);
    hud();
    return true;
  }

  function spawnZombie(forceBoss = false, forceLane = null, reinforcement = false) {
    const lane = forceLane ?? lc.openingLanes[spawnedCount] ?? Math.floor(Math.random() * LANES);
    const isBoss = forceBoss || (!reinforcement && !tutorialActive && lc.isBoss && spawnedCount === totalWave - 1);
    let type;
    if (isBoss) {
      type = { id: 'boss', hp: 45 + currentLevel * 2, speed: .26, dmg: 3.5, scale: 1.65, score: 1200, skin: lc.world.bossColor, cloth: 0x24182c, boss: true, worldIdx: lc.worldIdx };
      if (!bossActive) {
        bossActive = true;
        Audio.playMusic('g-doom-boss');
        fx.ring(new THREE.Vector3(6.8, .3, laneZ(lane)), lc.world.bossColor, 2.6);
        ui.showWave(`👑 BOSS BATTLE: ${lc.world.bossName.toUpperCase()}! 👑`, 3200);
      }
    } else if (tutorialActive) {
      type = ZOMBIE_TYPES[0];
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

    const maxHp = tutorialActive ? 4 : type.hp + Math.floor(currentLevel * .4);
    enemies.push({ mesh, type, lane, hp: maxHp, maxHp, speed: type.speed + Math.min(.35, currentLevel * .01), chill: 0, poison: 0, rooted: 0, alive: true, dying: 0, hpBar, iceShell, bossClock: 6 });
    spawnedCount++;
  }

  function removeOwned(mesh) {
    scene.remove(mesh);
    disposeTree(mesh);
  }

  function removeBeam(mesh) {
    scene.remove(mesh);
    mesh.geometry.dispose();
    if (mesh.material !== frostMat) mesh.material.dispose();
  }

  function clearBoard() {
    for (const p of plants) removeOwned(p.mesh); plants = [];
    for (const e of enemies) removeOwned(e.mesh); enemies = [];
    for (const s of shots) scene.remove(s.mesh); shots = [];
    for (const o of sunOrbs) { scene.remove(o.mesh); if (o.marker) removeOwned(o.marker); } sunOrbs = [];
    for (const m of mowers) removeOwned(m.mesh); mowers = [];
    for (const ob of obstacles) removeOwned(ob.mesh); obstacles = [];
    for (const pc of poisonClouds) scene.remove(pc.mesh); poisonClouds = [];
    for (const b of beams) removeBeam(b.mesh); beams = [];
    for (const gn of gnomes) removeOwned(gn.mesh); gnomes = [];
  }

  function build(showBrief = false) {
    clearBoard();
    missionStartScore = score;
    modalReturn = null;
    missionResult = null;
    lives = 1; elapsed = 0; singTimer = 0; shotsFired = 0; tutStep = 0; uiTimer = 0;
    selectedCard = 0; cursorLane = 2; cursorCol = 2;
    tutRing.visible = false;
    ui.clearWave();
    Audio.playMusic('g-doom');
    lc = levelConfig(currentLevel);
    bossActive = false; shovelMode = false; waveWarned = false;
    mysteryDeck = null; mysteryTimer = 10;
    if (!tutorialActive && lc.missionId === 'mystery') rollMysteryDeck();

    midnight = !tutorialActive && lc.missionId === 'midnight';
    scene.background.set(midnight ? '#060812' : lc.world.sky);
    scene.fog.color.set(midnight ? '#060812' : lc.world.fog);
    fitFog();
    hemiLight.intensity = midnight ? .55 : 2.5;
    sunLight.intensity = midnight ? .42 : 2.4;
    cursorLight.intensity = midnight ? 4.5 : 0;

    if (worldGroup.userData.worldIdx !== lc.worldIdx) {
      disposeTree(worldGroup);
      buildWorldScenery(worldGroup, lc.worldIdx, lc.world);
      worldGroup.userData.worldIdx = lc.worldIdx;
      disposeTree(tileGroup);
      tileGroup.clear();
      tileMeshes = [];
      const lawnA = pbr('grass', { repeat: 1, color: lc.world.lawnA });
      const lawnB = pbr('grass', { repeat: 1, color: lc.world.lawnB });
      for (let r = 0; r < LANES; r++) for (let c = 0; c < COLS; c++) {
        const tile = new THREE.Mesh(tileGeo, (r + c) % 2 ? lawnA : lawnB);
        tile.position.set(colX(c), 0, laneZ(r));
        tile.userData = { col: c, lane: r };
        tileGroup.add(tile);
        tileMeshes.push(tile);
      }
      tileGroup.updateMatrixWorld(true);
    }

    sun = tutorialActive ? 125 : lc.startSun;
    cooldowns = PLANTS.map(() => 0);
    spawnedCount = 0; defeatedCount = 0; chorusCd = 0;
    totalWave = tutorialActive ? 3 : lc.waveCount;
    spawnTimer = tutorialActive ? Infinity : lc.setupTime;
    skySunTimer = (!tutorialActive && lc.missionId === 'limited') ? 99999 : 3.5;

    if (!tutorialActive) {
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
          const gm = buildGnomeModel(); gm.position.set(colX(0), 0, laneZ(lane)); scene.add(gm);
          gnomes.push({ mesh: gm, col: 0, lane, hp: 10 });
        }
      }
    } else {
      spawnSun(colX(2), laneZ(2), true, 25);
    }

    for (let lane = 0; lane < LANES; lane++) {
      const m = buildMower(); m.position.set(-5.7, 0, laneZ(lane)); scene.add(m);
      mowers.push({ mesh: m, lane, active: false, used: false });
    }

    if (showBrief) {
      state = 'mission-intro';
      ui.showBriefing(lc, tutorialActive);
    } else {
      state = 'playing';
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
      hit.alive = false; hit.dying = .45; score += hit.type.score; defeatedCount++;
      fx.explosion(hit.mesh.position, hit.type.skin || 0x70b868, .65); Audio.sfx('pop');
      if (score >= 10000) ctx.achieve(`${id}:score`);
      hud();
    }
  }

  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();

  function pickAtPointer() {
    ndc.set(Input.pointer.ndcX, Input.pointer.ndcY);
    raycaster.setFromCamera(ndc, camera);
    const orbTargets = sunOrbs.flatMap(({ mesh, marker }) => {
      mesh.updateWorldMatrix(true, false);
      marker?.updateWorldMatrix(true, true);
      return marker ? [mesh, marker.children[0]] : [mesh];
    });
    const orbHits = raycaster.intersectObjects(orbTargets, false);
    if (orbHits.length) {
      const idx = sunOrbs.findIndex(o => o.mesh === orbHits[0].object || o.marker?.children[0] === orbHits[0].object);
      if (idx >= 0) { collectSunOrb(idx); return true; }
    }
    const tileHits = raycaster.intersectObjects(tileMeshes, false);
    if (tileHits.length) {
      const { col, lane } = tileHits[0].object.userData;
      cursorCol = col; cursorLane = lane;
      plantOrUpgradeAt(col, lane);
      return true;
    }
    return false;
  }

  function updateHover() {
    if (!Input.pointer.moved) return;
    ndc.set(Input.pointer.ndcX, Input.pointer.ndcY);
    raycaster.setFromCamera(ndc, camera);
    const tileHits = raycaster.intersectObjects(tileMeshes, false);
    if (tileHits.length) {
      const { col, lane } = tileHits[0].object.userData;
      if (col !== cursorCol || lane !== cursorLane) { cursorCol = col; cursorLane = lane; syncUI(); }
    }
  }

  function update(dt) {
    fitBoardCamera(ui.boardMargins());
    giantSun.userData.updateSing?.(elapsed, singTimer > 0);
    if (singTimer > 0 && Math.random() < .25) {
      fx.burst(giantSun.position.clone().add(new THREE.Vector3((Math.random() - .5) * .9, 1.9, (Math.random() - .5) * .5)), 0xd8bd72, 2);
    }
    singTimer = Math.max(0, singTimer - dt);

    if (state !== 'playing') return;
    dt = Math.min(dt, .05); elapsed += dt; spawnTimer -= dt; skySunTimer -= dt; chorusCd = Math.max(0, chorusCd - dt);
    worldGroup.userData.animate?.(elapsed);
    for (let i = 0; i < cooldowns.length; i++) cooldowns[i] = Math.max(0, cooldowns[i] - dt);

    if (!tutorialActive && lc.missionId === 'mystery') {
      mysteryTimer -= dt;
      if (mysteryTimer <= 0) { mysteryTimer = 10; rollMysteryDeck(); syncUI(); }
    }

    updateHover();
    if (Input.pointer.clicked) pickAtPointer();

    if (Input.pressed('left')) { cursorCol = Math.max(0, cursorCol - 1); syncUI(); }
    if (Input.pressed('right')) { cursorCol = Math.min(COLS - 1, cursorCol + 1); syncUI(); }
    if (Input.pressed('up')) { cursorLane = Math.max(0, cursorLane - 1); syncUI(); }
    if (Input.pressed('down')) { cursorLane = Math.min(LANES - 1, cursorLane + 1); syncUI(); }
    if (Input.pressed('alt')) { shovelMode = false; selectedCard = (selectedCard + 1) % unlockedPlants().length; Audio.sfx('select'); syncUI(); }
    if (Input.pressed('interact')) activateChorus();

    cursor.position.set(colX(cursorCol), .06, laneZ(cursorLane));
    cursorLight.position.set(cursor.position.x, 2.5, cursor.position.z);
    const status = tileValidStatus(cursorCol, cursorLane);
    cursorMat.color.setHex(status === 'valid' ? 0x52ff7a : status === 'upgrade' ? 0xd8bd72 : status === 'shovel' ? 0xff8844 : 0xff4668);

    if (tutorialActive) {
      if (tutStep === 0 && sunOrbs.length === 0) advanceTutorial(1);
      if (tutStep === 1 && plants.some(p => p.def.id === 'savage_sun')) advanceTutorial(2);
      if (tutStep === 2 && plants.some(p => p.def.id === 'cactus')) advanceTutorial(3);
      if (tutStep === 3 && plants.some(p => p.tier >= 2)) advanceTutorial(4);
    }

    const stepDef = tutorialActive ? TUTORIAL_STEPS[tutStep] : null;
    if (stepDef?.tile) {
      tutRing.visible = true;
      tutRing.position.set(colX(stepDef.tile[0]), .1, laneZ(stepDef.tile[1]));
      tutRing.scale.setScalar(1 + Math.sin(elapsed * 8) * .12);
    } else tutRing.visible = false;

    if (Input.pressed('fire')) {
      const before = sunOrbs.length;
      collectAllNearbySun();
      if (sunOrbs.length === before) plantOrUpgradeAt(cursorCol, cursorLane);
    }

    if (skySunTimer <= 0) {
      spawnSun(colX(Math.floor(Math.random() * COLS)), laneZ(Math.floor(Math.random() * LANES)), true);
      skySunTimer = 6.0;
    }
    for (let i = sunOrbs.length - 1; i >= 0; i--) {
      const o = sunOrbs[i]; o.life -= dt;
      if (o.mesh.position.y > o.targetY) o.mesh.position.y -= dt * 2.2;
      else if (o.marker) { removeOwned(o.marker); o.marker = null; }
      if (o.marker) o.marker.children[0].scale.setScalar(1 + Math.sin(elapsed * 8) * 0.12);
      o.mesh.rotation.y += dt * 2;
      if (o.life < 7.8 && o.mesh.position.distanceTo(cursor.position) < 1.8) { collectSunOrb(i); continue; }
      if (o.life <= 0) { scene.remove(o.mesh); if (o.marker) removeOwned(o.marker); sunOrbs.splice(i, 1); }
    }

    if (!tutorialActive && spawnTimer <= 0 && spawnedCount < totalWave) {
      if (spawnedCount === 0) ui.showWave(`FIRST CONTACT · LANE ${lc.openingLanes[0] + 1}`);
      if (!waveWarned && spawnedCount >= Math.floor(totalWave * .65)) {
        waveWarned = true;
        ui.showWave('⚠️ HUGE ZOMBIE WAVE APPROACHING!');
      }
      spawnZombie();
      spawnTimer = lc.spawnInterval;
    }

    for (let i = plants.length - 1; i >= 0; i--) {
      const p = plants[i]; p.timer -= dt;
      p.recoil = Math.max(0, p.recoil - dt * 5);
      p.hurtFlash = Math.max(0, p.hurtFlash - dt * 4);
      p.swallow = Math.max(0, (p.swallow || 0) - dt * 2);
      const head = p.mesh.userData.head;
      if (head) head.rotation.z = Math.sin(elapsed * 3.0 + p.col) * .08 + p.recoil * .25 + Math.sin(p.hurtFlash * 20) * .15;
      if (p.mesh.userData.jaw) p.mesh.userData.jaw.position.y = -.12 - Math.abs(Math.sin(elapsed * 5 + p.col)) * .05;
      if (p.mesh.userData.arms) p.mesh.userData.arms.forEach((a, idx) => { a.rotation.z = Math.sin(elapsed * 4 + idx) * .18; });
      if (p.mesh.userData.upperJaw && p.mesh.userData.lowerJaw) {
        const chomp = p.swallow > 0 ? Math.sin(p.swallow * Math.PI * 3) * .55 : Math.sin(elapsed * 3) * .08;
        p.mesh.userData.upperJaw.rotation.z = Math.max(0, chomp);
        p.mesh.userData.lowerJaw.rotation.z = -Math.max(0, chomp);
      }
      if (p.mesh.userData.cap) p.mesh.userData.cap.scale.setScalar(1 + p.recoil * .25);

      const pid = p.def.id;
      if (pid === 'savage_sun') {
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
          for (let oi = obstacles.length - 1; oi >= 0; oi--) if (obstacles[oi].kind === 'outpost' && obstacles[oi].lane === p.lane) { removeOwned(obstacles[oi].mesh); obstacles.splice(oi, 1); }
          removeOwned(p.mesh); plants.splice(i, 1);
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
          p.timer = p.def.rate; p.recoil = 1; p.swallow = 1; Audio.sfx('chomp');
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
            mesh: m, lane: p.lane, owner: p, frost: pid === 'frost', splash: pid === 'pumpkin' || pid === 'melon',
            pierce: pid === 'cactus' ? 2 : pid === 'coconut' ? 4 : 1, knock: pid === 'coconut' ? .7 : pid === 'melon' ? .4 : 0, lifesteal: pid === 'rose',
            hitSet: new Set(), dmg: pid === 'pumpkin' ? 5 * p.tier : pid === 'melon' ? 4 * p.tier : pid === 'coconut' ? 3.5 * p.tier : (pid === 'cactus' ? 1.6 : 1.3) * p.tier,
          });
          Audio.sfx('pew', { vol: .35 });
        }
      }
    }

    for (let i = beams.length - 1; i >= 0; i--) { beams[i].life -= dt; if (beams[i].life <= 0) { removeBeam(beams[i].mesh); beams.splice(i, 1); } }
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
        if (obHit.hp <= 0) { removeOwned(obHit.mesh); obstacles.splice(obstacles.indexOf(obHit), 1); fx.explosion(obHit.mesh.position, 0x9b5de5, .8); }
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
          if (s.lifesteal && s.owner) { s.owner.hp = Math.min(s.owner.maxHp, s.owner.hp + 1.2); fx.burst(s.owner.mesh.position, 0xff3068, 5); }
          fx.burst(s.mesh.position, s.frost ? 0x62e8ff : 0x7eff72, 7); Audio.sfx('hit');
          if (--s.pierce <= 0) { scene.remove(s.mesh); shots.splice(i, 1); }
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
        if (e.dying <= 0) { removeOwned(e.mesh); enemies.splice(i, 1); }
        continue;
      }
      e.chill = Math.max(0, e.chill - dt); e.rooted = Math.max(0, e.rooted - dt); e.iceShell.visible = e.chill > 0;
      if (e.poison > 0) {
        e.poison -= dt;
        damageEnemy(e, dt * 1.2);
        if (!e.alive) continue;
      }
      if (e.type.boss) {
        if (!e.enraged && e.hp < e.maxHp * 0.5) {
          e.enraged = true;
          e.speed *= 1.28;
          fx.ring(e.mesh.position, 0xff3b52, 2.4);
          Audio.sfx('siren');
          ui.showWave(`👑 ${lc.world.bossName.toUpperCase()} ENRAGED! 👑`, 2400);
        }
        e.bossClock -= dt;
        if (e.bossClock <= 0) {
          e.bossClock = e.enraged ? 5.2 : 7.0;
          fx.ring(e.mesh.position, lc.world.bossColor, 1.8); Audio.sfx('ufo');
          spawnZombie(false, Math.max(0, e.lane - 1), true);
          spawnZombie(false, Math.min(LANES - 1, e.lane + 1), true);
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
          if (plant.hp <= 0) { removeOwned(plant.mesh); plants.splice(plants.indexOf(plant), 1); syncUI(); }
        }
      } else if (gnome) {
        gnome.hp -= dt * e.type.dmg * 1.6;
        if (gnome.hp <= 0) { loseMission(); return; }
      } else if (e.rooted <= 0) {
        e.mesh.position.x -= e.speed * (e.chill > 0 ? .45 : 1) * dt;
      }
      if (e.mesh.position.x < -5.3) {
        const m = mowers[e.lane];
        if (m && !m.used) { m.used = true; m.active = true; Audio.sfx('whoosh'); hud(); }
        else if (e.mesh.position.x < -6.1) { loseMission(); return; }
      }
    }

    const done = enemies.length === 0 && (tutorialActive ? tutStep >= 6 : spawnedCount >= totalWave && outpostsLeft() === 0);
    if (done) {
      const mowersLeft = mowers.filter(m => !m.used).length;
      const stars = mowersLeft >= 5 ? 3 : mowersLeft >= 3 ? 2 : 1;
      if (!tutorialActive) {
        progress.stars[currentLevel] = Math.max(progress.stars[currentLevel] || 0, stars);
        if (currentLevel >= progress.unlocked && currentLevel < 30) progress.unlocked = currentLevel + 1;
      } else {
        progress.tutDone = true;
      }
      saveProgress(progress);
      ctx.achieve(`${id}:wave`);
      score += 500 + currentLevel * 50;
      const unlockedPlant = !tutorialActive ? PLANTS.find(p => p.unlock === currentLevel + 1) : null;
      state = 'complete';
      syncUI();
      missionResult = { win: true, lv: currentLevel, stars, score, unlockedPlant, isTutorial: tutorialActive };
      ui.showResult(missionResult);
      return;
    }

    uiTimer -= dt;
    if (uiTimer <= 0) {
      uiTimer = .1;
      syncUI();
    }
    playerAv.update(dt, Input.axis(), Input.down('fire'), Input.down('alt'));
    fx.update(dt, camera);
  }

  function loseMission() {
    lives = 0;
    state = 'over';
    Audio.sfx('die');
    syncUI();
    missionResult = { win: false, lv: currentLevel, score };
    ui.showResult(missionResult);
  }

  const onKey = e => {
    if (state !== 'playing' || e.repeat) return;
    if (e.code === 'KeyR') { shovelMode = !shovelMode; Audio.sfx('select'); syncUI(); }
    else if (e.code === 'KeyF') activateChorus();
    else if (e.code.startsWith('Digit')) {
      const idx = Number(e.code.slice(5)) - 1;
      const avail = unlockedPlants();
      if (idx >= 0 && idx < avail.length) { shovelMode = false; selectedCard = idx; Audio.sfx('select'); syncUI(); }
    }
  };
  window.addEventListener('keydown', onKey);

  return { id, title: 'GARDEN OF DOOM', scene, camera,
    start() {
      Save.countPlay(id); ctx.achieve(`${id}:play`);
      build(false);
      state = 'menu';
      syncUI();
      ui.showTitleMenu(progress);
    },
    update, render() {},
    pause() { if (state === 'playing') { state = 'paused'; syncUI(); } },
    resume() { if (state === 'paused' && !modalReturn) { state = 'playing'; syncUI(); } },
    restart() { score = missionStartScore; ui.hideModal(); build(false); },
    dispose() { playerAv.dispose(); window.removeEventListener('keydown', onKey); ui.dispose(); fx.dispose(); disposeTree(scene); peaGeo.dispose(); spikeGeo.dispose(); melonGeo.dispose(); peaMat.dispose(); frostMat.dispose(); pumpkinMat.dispose(); melonMat.dispose(); roseMat.dispose(); cocoMat.dispose(); sunGeo.dispose(); sunMat.dispose(); cloudGeo.dispose(); cloudMat.dispose(); },
    qaSetLevel(lv) { tutorialActive = false; ui.hideModal(); currentLevel = clamp(lv, 1, 30); build(false); },
    qaSpawnBoss() { spawnZombie(true, 2); },
    qaBoard() {
      return {
        enemies: enemies.filter(e => e.alive).map(e => ({ lane: e.lane, x: e.mesh.position.x, hp: e.hp, boss: !!e.type.boss })),
        orbs: sunOrbs.map(o => (o.marker ? o.marker.children[0] : o.mesh).getWorldPosition(new THREE.Vector3()).toArray()),
        plants: plants.map(({ col, lane, tier, def }) => ({ col, lane, tier, seed: def.id })),
        blocked: [...obstacles, ...gnomes].map(({ col, lane }) => ({ col, lane })),
        seeds: unlockedPlants().map(p => ({ id: p.id, cost: p.cost, ready: cooldowns[PLANTS.indexOf(p)] <= 0 })),
        defended: mowers.map(m => !m.used),
      };
    },
    qaCompleteWave() {
      tutorialActive = false;
      spawnedCount = defeatedCount = totalWave;
      for (const e of enemies) removeOwned(e.mesh);
      enemies = [];
    },
    qa() { return { id, score, lives, level: currentLevel, world: lc.world.name, mission: lc.missionId, state, tutorialActive, tutStep, enemies: enemies.length, plants: plants.length, unlockedPlants: unlockedPlants().length, obstacles: obstacles.length, spawnedCount, openingLanes: lc.openingLanes, layout: lc.obstacles.map(({ col, lane, kind }) => [col, lane, kind]), sig: `${lc.world.id}:${lc.missionId}:${totalWave}:${sun}:${obstacles.map(o=>o.col+'-'+o.lane+o.kind[0]).join(',')}`, shots: shots.length, shotsFired, bullets: shots.length, sun, mowersLeft: mowers.filter(m => !m.used).length, player: cursor.position.toArray(), elapsed }; },
  };
}

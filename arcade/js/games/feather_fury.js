import * as THREE from 'three';
import { Input } from '../core/input.js';
import { Audio } from '../core/audio.js';
import { Save } from '../core/save.js';
import { Fx } from '../core/fx.js';
import { pbr, disposeTree } from '../core/assets.js';
import { attachArcadePlayerAvatar } from '../lobby/avatar.js';

const clamp = THREE.MathUtils.clamp;
const PROGRESS_KEY = 'retroarcade3d_feather_v1';
const SLING_X = -5.6, SLING_Y = 1.45, GRAV = -12.5;

const BIRD_TYPES = [
  { id: 'red', name: 'Crimson', color: 0xff3b52, accent: 0xffe478, radius: .28, mass: 1.0, ability: 'impact' },
  { id: 'blue', name: 'Azure', color: 0x45c8ff, accent: 0xffffff, radius: .23, mass: .75, ability: 'split' },
  { id: 'yellow', name: 'Volt', color: 0xffe438, accent: 0xff8a20, radius: .26, mass: 1.1, ability: 'boost' },
  { id: 'bomb', name: 'Boomer', color: 0x262834, accent: 0xff5a20, radius: .33, mass: 1.4, ability: 'explode' },
];

const MAT_INFO = {
  wood: { color: 0xb8763e, hp: 3, score: 60 },
  ice: { color: 0x80e8ff, hp: 2, score: 50 },
  stone: { color: 0x7b8090, hp: 6, score: 100 },
  metal: { color: 0x475569, hp: 9, score: 140 },
  tnt: { color: 0xff3b28, hp: 1, score: 150 },
};

function loadProgress() {
  try {
    const p = JSON.parse(localStorage.getItem(PROGRESS_KEY) || 'null');
    if (p && Number.isFinite(p.unlocked)) return { unlocked: clamp(p.unlocked, 1, 30), stars: p.stars || {} };
  } catch {}
  return { unlocked: 1, stars: {} };
}
function saveProgress(p) {
  try { localStorage.setItem(PROGRESS_KEY, JSON.stringify(p)); } catch {}
}

function buildBirdMesh(type) {
  const g = new THREE.Group();
  const r = type.radius * 1.25;
  const body = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 12), new THREE.MeshPhysicalMaterial({ color: type.color, roughness: .58, clearcoat: .12 }));
  g.add(body);
  const belly = new THREE.Mesh(new THREE.SphereGeometry(r * .75, 12, 8), new THREE.MeshStandardMaterial({ color: 0xf6eedc, roughness: .5 }));
  belly.position.set(.05, -r * .25, 0); g.add(belly);
  const beak = new THREE.Mesh(new THREE.ConeGeometry(r * .34, r * .8, 6), new THREE.MeshStandardMaterial({ color: 0xffb838, roughness: .4 }));
  beak.rotation.z = -Math.PI / 2; beak.position.set(r * .98, -r * .06, 0); g.add(beak);
  const wings = [];
  for (const sz of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(r * .24, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffffff }));
    eye.position.set(r * .65, r * .22, sz * r * .36); g.add(eye);
    const pup = new THREE.Mesh(new THREE.SphereGeometry(r * .12, 6, 4), new THREE.MeshBasicMaterial({ color: 0x111 }));
    pup.position.set(r * .83, r * .22, sz * r * .39); g.add(pup);
    const brow = new THREE.Mesh(new THREE.BoxGeometry(r * .38, r * .09, r * .1), new THREE.MeshStandardMaterial({ color: 0x111827 }));
    brow.position.set(r * .74, r * .44, sz * r * .36); brow.rotation.x = sz * -.28; g.add(brow);
    const wing = new THREE.Mesh(new THREE.BoxGeometry(r * .95, r * .14, r * .48), new THREE.MeshStandardMaterial({ color: type.color }));
    wing.position.set(-r * .1, 0, sz * r * .95); wing.rotation.y = sz * -.3; g.add(wing);
    wings.push(wing);
  }
  g.userData.wings = wings;
  const crest = new THREE.Mesh(new THREE.ConeGeometry(r * .24, r * .7, 6), new THREE.MeshStandardMaterial({ color: type.accent }));
  crest.position.set(-r * .1, r * 1.08, 0); g.add(crest);
  const tail = new THREE.Mesh(new THREE.BoxGeometry(r * .7, r * .12, r * .4), new THREE.MeshStandardMaterial({ color: 0x1b1d28 }));
  tail.position.set(-r * 1.05, r * .05, 0); g.add(tail);
  return g;
}

function buildTargetMesh(isBoss) {
  const g = new THREE.Group();
  const r = (isBoss ? .48 : .36);
  const body = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 12), new THREE.MeshPhysicalMaterial({ color: 0x5be255, roughness: .28, clearcoat: .65 }));
  g.add(body);
  const snout = new THREE.Mesh(new THREE.CylinderGeometry(r * .44, r * .48, r * .28, 12), new THREE.MeshStandardMaterial({ color: 0x92fa7e }));
  snout.rotation.z = Math.PI / 2; snout.position.set(-r * .85, -r * .05, 0); g.add(snout);
  for (const sz of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(r * .22, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffffff }));
    eye.position.set(-r * .6, r * .25, sz * r * .46); g.add(eye);
    const pup = new THREE.Mesh(new THREE.SphereGeometry(r * .11, 6, 4), new THREE.MeshBasicMaterial({ color: 0x111 }));
    pup.position.set(-r * .78, r * .25, sz * r * .48); g.add(pup);
    const ear = new THREE.Mesh(new THREE.SphereGeometry(r * .2, 8, 6), new THREE.MeshStandardMaterial({ color: 0x4cc446 }));
    ear.position.set(-r * .1, r * .88, sz * r * .55); g.add(ear);
  }
  if (isBoss) {
    const crown = new THREE.Mesh(new THREE.ConeGeometry(.26, .36, 6), new THREE.MeshStandardMaterial({ color: 0xffe048, metalness: .75, roughness: .2 }));
    crown.position.y = r * 1.15; g.add(crown);
  }
  return g;
}

function levelBlueprint(lv) {
  const blocks = [], targets = [];
  const arch = (lv - 1) % 10;
  const matA = lv % 3 === 0 ? 'stone' : lv % 2 === 0 ? 'ice' : 'wood';
  const matB = lv > 20 ? 'metal' : lv > 12 ? 'stone' : lv > 6 ? 'wood' : 'ice';
  const baseX = 1.3 + ((lv * 7) % 11) * .16;

  if (arch === 0) {
    // Classic Multi-Story Tower + Side Guard Bunker
    const floors = 2 + Math.min(2, Math.floor((lv + 1) / 6));
    for (let f = 0; f < floors; f++) {
      const y0 = f * 1.15;
      blocks.push({ x: baseX - .65, y: y0 + .45, w: .24, h: .9, mat: f === 0 ? matB : matA });
      blocks.push({ x: baseX + .65, y: y0 + .45, w: .24, h: .9, mat: f === 0 ? matB : matA });
      blocks.push({ x: baseX, y: y0 + 1.0, w: 1.6, h: .2, mat: matA });
      targets.push({ x: baseX, y: y0 + .32, boss: lv % 5 === 0 && f === floors - 1 });
    }
    blocks.push({ x: baseX + 2.2, y: .55, w: .32, h: 1.1, mat: 'stone' });
    blocks.push({ x: baseX + 3.4, y: .55, w: .32, h: 1.1, mat: 'stone' });
    blocks.push({ x: baseX + 2.8, y: 1.2, w: 1.5, h: .2, mat: 'wood' });
    targets.push({ x: baseX + 2.8, y: .32, boss: false });
  } else if (arch === 1) {
    // Twin Keeps with Bridge
    for (const dx of [0, 2.6]) {
      blocks.push({ x: baseX + dx - .55, y: .45, w: .24, h: .9, mat: matB });
      blocks.push({ x: baseX + dx + .55, y: .45, w: .24, h: .9, mat: matB });
      blocks.push({ x: baseX + dx, y: 1.0, w: 1.35, h: .2, mat: matA });
      targets.push({ x: baseX + dx, y: .32, boss: false });
    }
    blocks.push({ x: baseX + 1.3, y: 1.2, w: 2.2, h: .2, mat: 'wood' });
    targets.push({ x: baseX + 1.3, y: 1.55, boss: lv % 5 === 0 });
  } else if (arch === 2) {
    // Stepped Pyramid
    for (let step = 0; step < 3; step++) {
      const cx = baseX + step * 1.15, h = 1 + (step === 1 ? 1 : 0);
      for (let f = 0; f < h; f++) {
        blocks.push({ x: cx - .45, y: f * 1.1 + .45, w: .22, h: .9, mat: step === 1 ? matB : matA });
        blocks.push({ x: cx + .45, y: f * 1.1 + .45, w: .22, h: .9, mat: step === 1 ? matB : matA });
        blocks.push({ x: cx, y: f * 1.1 + 1.0, w: 1.15, h: .2, mat: matA });
      }
      targets.push({ x: cx, y: .32, boss: step === 1 && lv % 5 === 0 });
    }
  } else if (arch === 3) {
    // Ice Vault & Stone Shield Wall
    blocks.push({ x: baseX - .8, y: .75, w: .28, h: 1.5, mat: 'stone' });
    blocks.push({ x: baseX + .8, y: .45, w: .24, h: .9, mat: 'ice' });
    blocks.push({ x: baseX + 2.0, y: .45, w: .24, h: .9, mat: 'ice' });
    blocks.push({ x: baseX + 1.4, y: 1.0, w: 1.5, h: .2, mat: 'ice' });
    blocks.push({ x: baseX + 1.4, y: 1.55, w: .24, h: .9, mat: 'wood' });
    targets.push({ x: baseX + 1.4, y: .32, boss: false });
    targets.push({ x: baseX + 1.4, y: 2.2, boss: lv % 5 === 0 });
  } else if (arch === 4) {
    // Elevated Sky Archway
    for (const dx of [-.7, .7, 2.2]) {
      blocks.push({ x: baseX + dx, y: .6, w: .26, h: 1.2, mat: 'stone' });
    }
    blocks.push({ x: baseX + .75, y: 1.3, w: 3.3, h: .22, mat: 'wood' });
    blocks.push({ x: baseX + .2, y: 1.85, w: .22, h: .9, mat: matA });
    blocks.push({ x: baseX + 1.3, y: 1.85, w: .22, h: .9, mat: matA });
    blocks.push({ x: baseX + .75, y: 2.4, w: 1.4, h: .2, mat: matB });
    targets.push({ x: baseX, y: .32, boss: false });
    targets.push({ x: baseX + .75, y: 1.65, boss: lv % 5 === 0 });
  } else if (arch === 5) {
    // Triple Pillar Gauntlet
    for (let i = 0; i < 3; i++) {
      const cx = baseX + i * 1.45;
      blocks.push({ x: cx, y: .55 + i * .25, w: .32, h: 1.1 + i * .5, mat: i === 0 ? 'stone' : i === 1 ? 'wood' : 'ice' });
      targets.push({ x: cx + .55, y: .32, boss: i === 2 && lv % 5 === 0 });
    }
  } else if (arch === 6) {
    // Bunker & Lookout Tower
    blocks.push({ x: baseX, y: .45, w: .26, h: .9, mat: 'stone' });
    blocks.push({ x: baseX + 1.2, y: .45, w: .26, h: .9, mat: 'stone' });
    blocks.push({ x: baseX + .6, y: 1.0, w: 1.55, h: .22, mat: 'stone' });
    targets.push({ x: baseX + .6, y: .32, boss: false });
    for (let f = 0; f < 2; f++) {
      blocks.push({ x: baseX + 2.4, y: f * 1.1 + .45, w: .24, h: .9, mat: 'wood' });
      blocks.push({ x: baseX + 3.4, y: f * 1.1 + .45, w: .24, h: .9, mat: 'wood' });
      blocks.push({ x: baseX + 2.9, y: f * 1.1 + 1.0, w: 1.3, h: .2, mat: 'ice' });
    }
    targets.push({ x: baseX + 2.9, y: 1.45, boss: lv % 5 === 0 });
  } else if (arch === 7) {
    // Suspension Bridge + TNT Underbelly
    blocks.push({ x: baseX - .9, y: .75, w: .3, h: 1.5, mat: 'metal' });
    blocks.push({ x: baseX + 2.5, y: .75, w: .3, h: 1.5, mat: 'metal' });
    blocks.push({ x: baseX + .8, y: 1.6, w: 3.7, h: .22, mat: 'wood' });
    blocks.push({ x: baseX + .8, y: .32, w: .55, h: .55, mat: 'tnt' });
    targets.push({ x: baseX + .1, y: 1.95, boss: false });
    targets.push({ x: baseX + 1.5, y: 1.95, boss: lv % 5 === 0 });
  } else if (arch === 8) {
    // Domino Pillars & Watchtower
    for (let d = 0; d < 4; d++) {
      blocks.push({ x: baseX - .5 + d * .65, y: .65, w: .22, h: 1.3, mat: d === 0 ? 'wood' : matA });
    }
    blocks.push({ x: baseX + 2.6, y: .45, w: .26, h: .9, mat: 'stone' });
    blocks.push({ x: baseX + 3.6, y: .45, w: .26, h: .9, mat: 'stone' });
    blocks.push({ x: baseX + 3.1, y: 1.0, w: 1.4, h: .2, mat: 'wood' });
    targets.push({ x: baseX + 3.1, y: .32, boss: false });
    targets.push({ x: baseX + 3.1, y: 1.4, boss: lv % 5 === 0 });
  } else {
    // Citadel Fortress
    for (let f = 0; f < 3; f++) {
      const y0 = f * 1.1;
      blocks.push({ x: baseX - .8, y: y0 + .45, w: .26, h: .9, mat: f === 0 ? 'metal' : matA });
      blocks.push({ x: baseX + .8, y: y0 + .45, w: .26, h: .9, mat: f === 0 ? 'metal' : matA });
      blocks.push({ x: baseX, y: y0 + 1.0, w: 1.9, h: .2, mat: matB });
    }
    blocks.push({ x: baseX + 2.3, y: .45, w: .26, h: .9, mat: 'ice' });
    blocks.push({ x: baseX + 3.3, y: .45, w: .26, h: .9, mat: 'ice' });
    blocks.push({ x: baseX + 2.8, y: 1.0, w: 1.3, h: .2, mat: 'wood' });
    targets.push({ x: baseX, y: .32, boss: false });
    targets.push({ x: baseX, y: 2.55, boss: true });
    targets.push({ x: baseX + 2.8, y: .32, boss: false });
  }

  // Distinct bird squads per level
  const squads = [
    [0, 1, 2, 3],
    [1, 1, 2, 3],
    [2, 2, 0, 3],
    [3, 0, 1, 2],
    [0, 2, 3, 3],
  ];
  const birdOrder = squads[(lv - 1) % squads.length];
  return { blocks, targets, birdOrder, arch };
}

export function createFeatherFury(ctx) {
  const id = 'feather-fury';
  const scene = new THREE.Scene(); scene.background = new THREE.Color('#7f9aa7'); scene.fog = new THREE.Fog('#7f9aa7', 22, 52);
  scene.add(new THREE.HemisphereLight(0xd8f0ff, 0x264422, 2.4));
  const sun = new THREE.DirectionalLight(0xfff0c4, 2.2); sun.position.set(-6, 11, 8); scene.add(sun);
  const camera = new THREE.PerspectiveCamera(48, innerWidth / innerHeight, .1, 80);
  camera.position.set(0, 4.4, 15.6);
  const playerAv = attachArcadePlayerAvatar(scene, Save.settings.avatar, { name: 'Feather Fury player', position: [-7.6, -0.5, 7.6], rotationY: Math.PI - 0.5, scale: 1.45, grip: 'blaster' }); camera.lookAt(0, 2.1, 0);

  // Sky sun, clouds, rolling hills, trees, detailed slingshot + elastic bands
  const sunDisc = new THREE.Mesh(new THREE.SphereGeometry(1.4, 16, 12), new THREE.MeshBasicMaterial({ color: 0xffe878 }));
  sunDisc.position.set(-7.5, 7.8, -18); scene.add(sunDisc);
  const cloudMat = new THREE.MeshStandardMaterial({ color: 0xf4f8ff, roughness: .9 });
  for (const [cx, cy, cz] of [[-5, 6.2, -10], [2.5, 7.0, -12], [7.5, 5.8, -11]]) {
    const cl = new THREE.Group(); cl.position.set(cx, cy, cz);
    for (let k = -1; k <= 1; k++) {
      const p = new THREE.Mesh(new THREE.SphereGeometry(.7 - Math.abs(k) * .16, 10, 8), cloudMat);
      p.position.set(k * .6, Math.abs(k) * -.1, 0); p.scale.set(1.3, .75, .8); cl.add(p);
    }
    scene.add(cl);
  }
  for (const [hx, hy, hz, r, col] of [[-6, -1.0, -10, 6.5, 0x358f44], [2, -1.2, -12, 7.5, 0x2a783a], [8, -1.0, -11, 6.0, 0x358f44]]) {
    const hill = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 10), new THREE.MeshStandardMaterial({ color: col, roughness: .88 }));
    hill.position.set(hx, hy, hz); hill.scale.set(1, .65, .45); scene.add(hill);
  }
  for (const [tx, tz] of [[-7.6, -2.8], [-2.0, -3.2], [6.8, -2.9]]) {
    const tr = new THREE.Mesh(new THREE.CylinderGeometry(.14, .2, 1.1, 8), pbr('wood', { color: 0x6b4428 }));
    tr.position.set(tx, .55, tz); scene.add(tr);
    const crown = new THREE.Mesh(new THREE.ConeGeometry(.75, 1.5, 8), new THREE.MeshStandardMaterial({ color: 0x2e8e3d, roughness: .78 }));
    crown.position.set(tx, 1.65, tz); scene.add(crown);
  }

  const ground = new THREE.Mesh(new THREE.BoxGeometry(20, .8, 6), pbr('grass', { repeat: 6, color: 0x718b54, roughness: .91 }));
  ground.position.set(0, -.4, 0); scene.add(ground);
  const dirt = new THREE.Mesh(new THREE.BoxGeometry(20, 1.4, 6.1), pbr('soil', { repeat: 4, color: 0x6b4628 }));
  dirt.position.set(0, -1.4, 0); scene.add(dirt);
  const slingMat = pbr('wood', { color: 0x844c26 });
  const basePedestal = new THREE.Mesh(new THREE.CylinderGeometry(.42, .52, .22, 12), pbr('rock', { color: 0x6a6e7a }));
  basePedestal.position.set(SLING_X, .11, 0); scene.add(basePedestal);
  const post = new THREE.Mesh(new THREE.CylinderGeometry(.1, .13, 1.1, 10), slingMat);
  post.position.set(SLING_X, .65, 0); scene.add(post);
  for (const sz of [-1, 1]) {
    const fork = new THREE.Mesh(new THREE.CylinderGeometry(.055, .085, .68, 8), slingMat);
    fork.position.set(SLING_X, 1.32, sz * .2); fork.rotation.x = sz * .32; scene.add(fork);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(.022, .022, .42, 6), new THREE.MeshStandardMaterial({ color: 0x3b1f14, roughness: .8 }));
    band.position.set(SLING_X - .14, 1.48, sz * .16); band.rotation.z = Math.PI / 2; scene.add(band);
  }

  const dots = [];
  const dotGeo = new THREE.SphereGeometry(.07, 8, 6);
  const dotMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .7 });
  for (let i = 0; i < 14; i++) {
    const d = new THREE.Mesh(dotGeo, dotMat); scene.add(d); dots.push(d);
  }

  const fx = new Fx(scene, ctx.renderer.preset.particles, 700);
  const progress = loadProgress();
  let currentLevel = progress.unlocked;

  const dock = document.createElement('div');
  dock.id = 'feather-dock';
  dock.style.cssText = 'position:fixed;bottom:max(14px, env(safe-area-inset-bottom));left:50%;transform:translateX(-50%);display:flex;gap:8px;flex-wrap:wrap;justify-content:center;max-width:calc(100vw - 24px);z-index:25;background:rgba(12,16,24,.88);padding:8px 12px;border-radius:12px;border:1px solid rgba(98,200,255,.4);font-family:monospace;color:#fff;align-items:center;font-size:12px';
  document.body.appendChild(dock);

  let blocks = [], targets = [], activeBirds = [], queue = [];
  let aimAngle = .62, aimPower = 13.8;
  let score = 0, state = 'ready', elapsed = 0, shotsFired = 0, settleTimer = 0, abilityUsed = false, slowMo = 0;
  let readyBird = null;

  function renderDock() {
    if (state !== 'playing' && state !== 'paused') { dock.style.display = 'none'; return; }
    dock.style.display = 'flex';
    const stars = progress.stars[currentLevel] || 0;
    const nextName = queue[0]?.name || (activeBirds.length ? 'In Flight (Space: Ability)' : 'Done');
    dock.innerHTML = `<span><b>LVL ${currentLevel}/30</b> ${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}</span>` +
      `<span>Next: <b>${nextName}</b> (${queue.length} left)</span>` +
      `<button id="ff-launch" style="padding:5px 10px;border-radius:8px;background:#ff4a6a;color:#fff;border:0;font-weight:bold;cursor:pointer">LAUNCH / ABILITY</button>` +
      `<button id="ff-lvls" style="padding:5px 10px;border-radius:8px;background:#1d2b40;color:#8cf;border:1px solid #468;cursor:pointer">LEVELS</button>`;
  }
  dock.addEventListener('click', e => {
    if (e.target.id === 'ff-launch') triggerFire();
    if (e.target.id === 'ff-lvls') openLevelSelect();
  });

  function openLevelSelect() {
    state = 'paused';
    const overlay = document.createElement('div');
    overlay.id = 'feather-levels';
    overlay.style.cssText = 'position:fixed;inset:0;background:rgba(6,10,18,.88);z-index:40;display:flex;flex-direction:column;align-items:center;justify-content:flex-start;padding:max(16px, env(safe-area-inset-top)) 14px max(16px, env(safe-area-inset-bottom));overflow-y:auto;-webkit-overflow-scrolling:touch;touch-action:pan-y;color:#fff;font-family:monospace';
    const btns = Array.from({ length: 30 }, (_, i) => {
      const lv = i + 1, ok = lv <= progress.unlocked, st = progress.stars[lv] || 0;
      return `<button data-lv="${lv}" ${ok ? '' : 'disabled'} style="min-width:46px;height:46px;border-radius:8px;border:1px solid ${st ? '#d8bd72' : '#456'};background:${lv === currentLevel ? '#2a4a68' : ok ? '#182430' : '#111'};color:${ok ? '#fff' : '#555'};cursor:${ok ? 'pointer' : 'default'};font-weight:bold">${lv}<br><small style="color:#d8bd72">${'★'.repeat(st)}</small></button>`;
    }).join('');
    overlay.innerHTML = `<h2 style="margin:auto 0 12px;text-align:center;font-size:clamp(14px,3.5vw,20px)">FEATHER FURY · SELECT LEVEL (1–30)</h2><div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(46px,1fr));gap:8px;width:min(380px,92vw)">${btns}</div><button id="ff-close-lv" style="margin:16px 0 auto;padding:10px 20px;min-height:44px;border-radius:8px;background:#62c8ff;color:#08121c;font-weight:bold;border:0;cursor:pointer">RESUME</button>`;
    document.body.appendChild(overlay);
    overlay.addEventListener('click', e => {
      const b = e.target.closest('[data-lv]');
      if (b && !b.disabled) { currentLevel = Number(b.dataset.lv); overlay.remove(); state = 'playing'; build(); return; }
      if (e.target.id === 'ff-close-lv') { overlay.remove(); state = 'playing'; }
    });
  }

  function hud() {
    ctx.hud({ score, hi: Save.hi(id), level: `STAGE ${currentLevel}/30`, lives: `BIRDS ${queue.length + activeBirds.length}`, title: 'FEATHER FURY' });
    renderDock();
  }

  function loadNextBird() {
    if (readyBird) { scene.remove(readyBird.mesh); readyBird = null; }
    if (!queue.length) return;
    const type = queue[0];
    const mesh = buildBirdMesh(type);
    mesh.position.set(SLING_X, SLING_Y, 0);
    scene.add(mesh);
    readyBird = { type, mesh };
    abilityUsed = false;
    hud();
  }

  function build() {
    for (const b of blocks) scene.remove(b.mesh); blocks = [];
    for (const t of targets) scene.remove(t.mesh); targets = [];
    for (const b of activeBirds) scene.remove(b.mesh); activeBirds = [];
    if (readyBird) { scene.remove(readyBird.mesh); readyBird = null; }

    const bp = levelBlueprint(currentLevel);
    const skyColors = ['#7f9aa7', '#ad8575', '#394652'];
    const sc = skyColors[Math.floor((currentLevel - 1) / 10) % 3];
    scene.background.set(sc); scene.fog.color.set(sc);
    const woodMat = pbr('wood', { color: 0xc48248 });
    const stoneMat = pbr('rock', { color: 0x7e8392 });
    const iceMat = new THREE.MeshPhysicalMaterial({ color: 0x88ebff, roughness: .12, transparent: true, opacity: .8, clearcoat: 1 });
    const tntMat = new THREE.MeshStandardMaterial({ color: 0xff3824, emissive: 0x550800, roughness: .4 });
    if (currentLevel >= 2) bp.blocks.push({ x: bp.blocks[0]?.x ?? 2.2, y: .32, w: .48, h: .48, mat: 'tnt' });
    for (const bd of bp.blocks) {
      const info = MAT_INFO[bd.mat];
      const mat = bd.mat === 'wood' ? woodMat : bd.mat === 'stone' ? stoneMat : bd.mat === 'tnt' ? tntMat : iceMat;
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(bd.w, bd.h, .65), mat);
      mesh.position.set(bd.x, bd.y, 0); scene.add(mesh);
      blocks.push({ mesh, ...bd, hp: info.hp, vy: 0, score: info.score });
    }
    if (currentLevel >= 3) bp.targets.push({ x: (bp.targets[0]?.x ?? 2.5) + .8, y: 2.8, boss: false, fly: true });
    for (const td of bp.targets) {
      const mesh = buildTargetMesh(td.boss);
      mesh.position.set(td.x, td.y, 0); scene.add(mesh);
      targets.push({ mesh, hp: td.boss ? 5 : 2, vy: 0, alive: true, boss: td.boss, fly: !!td.fly, baseX: td.x, baseY: td.y });
    }
    queue = (bp.birdOrder || [0, 1, 2, 3]).map(idx => BIRD_TYPES[idx]);
    aimAngle = .62; aimPower = 13.8; settleTimer = 0;
    loadNextBird();
    Audio.sfx('levelup');
  }

  function triggerFire() {
    if (state !== 'playing') return;
    if (readyBird) {
      const type = queue.shift();
      const mesh = readyBird.mesh;
      readyBird = null;
      const vx = Math.cos(aimAngle) * aimPower;
      const vy = Math.sin(aimAngle) * aimPower;
      activeBirds.push({ type, mesh, vx, vy, age: 0 });
      shotsFired++; settleTimer = 0;
      Audio.sfx('whoosh');
      hud();
      return;
    }
    if (activeBirds.length && !abilityUsed) {
      abilityUsed = true;
      const lead = activeBirds[0];
      if (lead.type.ability === 'split') {
        Audio.sfx('power');
        for (const dy of [-2.2, 2.2]) {
          const m = buildBirdMesh(lead.type); m.position.copy(lead.mesh.position); scene.add(m);
          activeBirds.push({ type: lead.type, mesh: m, vx: lead.vx * 1.05, vy: lead.vy + dy, age: 0 });
        }
      } else if (lead.type.ability === 'boost') {
        Audio.sfx('laser'); lead.vx *= 1.75; lead.vy *= .6;
        fx.burst(lead.mesh.position, 0xffe438, 16);
      } else if (lead.type.ability === 'explode') {
        explodeAt(lead.mesh.position, 2.2, 8);
      }
    }
  }

  function explodeAt(pos, rad, dmg) {
    slowMo = .55;
    fx.explosion(pos, 0xff6238, 1.6); Audio.sfx('explode');
    for (let i = blocks.length - 1; i >= 0; i--) {
      const b = blocks[i];
      if (b.mesh.position.distanceTo(pos) < rad) {
        b.hp -= dmg;
        if (b.hp <= 0) {
          const wasTnt = b.mat === 'tnt';
          const bPos = b.mesh.position.clone();
          score += b.score; fx.burst(bPos, MAT_INFO[b.mat].color, 10); scene.remove(b.mesh); blocks.splice(i, 1);
          if (wasTnt) explodeAt(bPos, 2.3, 8);
        }
      }
    }
    for (const t of targets) {
      if (t.alive && t.mesh.position.distanceTo(pos) < rad) {
        t.hp -= dmg;
        if (t.hp <= 0) { t.alive = false; t.mesh.visible = false; score += t.boss ? 800 : 250; fx.explosion(t.mesh.position, 0x5be255, .6); }
      }
    }
    hud();
  }

  function update(dt) {
    if (state !== 'playing') return;
    const rawDt = Math.min(dt, .05);
    slowMo = Math.max(0, slowMo - rawDt);
    dt = rawDt * (slowMo > 0 ? .32 : 1);
    elapsed += dt;

    const a = Input.axis();
    if (readyBird) {
      aimAngle = clamp(aimAngle + a.y * dt * 1.1, .18, 1.32);
      aimPower = clamp(aimPower + a.x * dt * 6.5, 7, 19);
      if (Input.pointer.down && !Input.pointer.moved) {
        aimAngle = clamp(.3 + (Input.pointer.ndcY + 1) * .45, .18, 1.32);
        aimPower = clamp(10 + (1 - Input.pointer.ndcX) * 4.5, 7, 19);
      }
      const vx = Math.cos(aimAngle) * aimPower, vy = Math.sin(aimAngle) * aimPower;
      dots.forEach((d, i) => {
        const t = (i + 1) * .085;
        d.visible = true;
        d.position.set(SLING_X + vx * t, SLING_Y + vy * t + .5 * GRAV * t * t, 0);
      });
    } else {
      dots.forEach(d => { d.visible = false; });
    }

    if (Input.pressed('fire')) triggerFire();

    for (let i = activeBirds.length - 1; i >= 0; i--) {
      const b = activeBirds[i]; b.age += dt;
      b.vy += GRAV * dt;
      b.mesh.position.x += b.vx * dt;
      b.mesh.position.y += b.vy * dt;
      b.mesh.rotation.z -= dt * 3.5;
      if (b.mesh.userData.wings) {
        const flap = Math.sin(b.age * 22) * .45;
        b.mesh.userData.wings[0].rotation.z = flap;
        b.mesh.userData.wings[1].rotation.z = -flap;
      }
      if (b.age < 1.5 && Math.random() < .45) fx.trail(b.mesh.position, b.type.color, .18, .22);

      if (b.mesh.position.y <= b.type.radius) {
        b.mesh.position.y = b.type.radius;
        b.vy = -b.vy * .42; b.vx *= .65;
        if (Math.abs(b.vy) < .6) b.vy = 0;
      }

      for (let j = blocks.length - 1; j >= 0; j--) {
        const blk = blocks[j];
        const dx = b.mesh.position.x - blk.mesh.position.x;
        const dy = b.mesh.position.y - blk.mesh.position.y;
        if (Math.abs(dx) < blk.w * .5 + b.type.radius && Math.abs(dy) < blk.h * .5 + b.type.radius) {
          const speed = Math.hypot(b.vx, b.vy);
          const dmg = Math.max(1, Math.round(speed * b.type.mass * .32));
          blk.hp -= dmg;
          blk.vx = (blk.vx || 0) + b.vx * .22;
          // Realistic normal-based bounce
          if (Math.abs(dx) / (blk.w * .5) > Math.abs(dy) / (blk.h * .5)) {
            b.vx = -b.vx * .42;
          } else {
            b.vy = -b.vy * .42; b.vx *= .7;
          }
          if (blk.mesh.material?.color) blk.mesh.material.color.lerp(new THREE.Color(0x1f2937), .22);
          Audio.sfx('brick');
          if (b.type.ability === 'explode' && !abilityUsed) { abilityUsed = true; explodeAt(b.mesh.position, 2.2, 7); }
          if (blk.hp <= 0) {
            const wasTnt = blk.mat === 'tnt';
            const bPos = blk.mesh.position.clone();
            score += blk.score; fx.burst(bPos, MAT_INFO[blk.mat].color, 12);
            scene.remove(blk.mesh); blocks.splice(j, 1);
            if (wasTnt) explodeAt(bPos, 2.3, 8);
            hud();
          }
        }
      }

      for (const t of targets) {
        if (t.alive && t.fly) {
          t.mesh.position.x = t.baseX + Math.sin(elapsed * 2.1) * .95;
          t.mesh.position.y = t.baseY + Math.cos(elapsed * 3.0) * .42;
        }
        if (t.alive && b.mesh.position.distanceTo(t.mesh.position) < b.type.radius + (t.boss ? .42 : .3)) {
          t.hp -= 3;
          if (t.hp <= 0) {
            if (t.boss) slowMo = .6;
            t.alive = false; t.mesh.visible = false; score += t.boss ? 800 : 250;
            fx.explosion(t.mesh.position, 0x5be255, .65); Audio.sfx('pop'); hud();
          }
        }
      }

      if (b.age > 5.5 || Math.abs(b.mesh.position.x) > 12 || (Math.hypot(b.vx, b.vy) < .35 && b.age > 1.2)) {
        scene.remove(b.mesh); activeBirds.splice(i, 1);
      }
    }

    for (const blk of blocks) {
      if (blk.vx) {
        blk.mesh.position.x += blk.vx * dt;
        blk.mesh.rotation.z -= blk.vx * dt * .6;
        blk.vx *= Math.pow(.08, dt);
        if (Math.abs(blk.vx) < .05) blk.vx = 0;
      }
      const minY = blk.h * .5;
      let support = minY;
      for (const other of blocks) {
        if (other !== blk && other.mesh.position.y < blk.mesh.position.y && Math.abs(other.mesh.position.x - blk.mesh.position.x) < (other.w + blk.w) * .48) {
          support = Math.max(support, other.mesh.position.y + other.h * .5 + blk.h * .5);
        }
      }
      if (blk.mesh.position.y > support + .02) { blk.vy += GRAV * dt; blk.mesh.position.y = Math.max(support, blk.mesh.position.y + blk.vy * dt); }
      else {
        if (blk.vy < -3.5) { blk.hp -= 1; Audio.sfx('hit', { vol: .3 }); }
        blk.vy = 0;
      }
    }
    for (const t of targets) {
      if (!t.alive) continue;
      const r = t.boss ? .42 : .3;
      let support = r;
      for (const blk of blocks) {
        if (blk.mesh.position.y < t.mesh.position.y && Math.abs(blk.mesh.position.x - t.mesh.position.x) < blk.w * .55) {
          support = Math.max(support, blk.mesh.position.y + blk.h * .5 + r);
        }
      }
      if (t.mesh.position.y > support + .02) { t.vy += GRAV * dt; t.mesh.position.y = Math.max(support, t.mesh.position.y + t.vy * dt); }
      else {
        if (t.vy < -4.0) { t.hp -= 2; if (t.hp <= 0) { t.alive = false; t.mesh.visible = false; score += t.boss ? 800 : 250; Audio.sfx('pop'); hud(); } }
        t.vy = 0;
      }
    }

    if (targets.every(t => !t.alive)) {
      const stars = Math.min(3, 1 + queue.length);
      progress.stars[currentLevel] = Math.max(progress.stars[currentLevel] || 0, stars);
      if (currentLevel >= progress.unlocked && currentLevel < 30) progress.unlocked = currentLevel + 1;
      saveProgress(progress);
      score += queue.length * 400;
      if (score >= 15000) ctx.achieve(`${id}:score`);
      if (stars === 3) ctx.achieve(`${id}:stars`);
      if (currentLevel >= 30) { state = 'over'; dock.style.display = 'none'; ctx.gameOver(score); return; }
      currentLevel++; build(); return;
    }

    if (!readyBird && activeBirds.length === 0) {
      settleTimer += dt;
      if (settleTimer > .7) {
        if (queue.length > 0) loadNextBird();
        else { state = 'over'; Audio.sfx('die'); dock.style.display = 'none'; ctx.gameOver(score); }
      }
    }

    playerAv.update(dt, Input.axis(), Input.down('fire'), Input.down('alt'));
    fx.update(dt, camera);
  }

  return { id, title: 'FEATHER FURY', scene, camera,
    start() { state = 'playing'; Save.countPlay(id); ctx.achieve(`${id}:play`); build(); },
    update, render() {},
    pause() { state = 'paused'; renderDock(); },
    resume() { if (state === 'paused') { state = 'playing'; renderDock(); } },
    restart() { score = 0; elapsed = 0; shotsFired = 0; state = 'playing'; build(); },
    dispose() { playerAv.dispose(); dock.remove(); document.getElementById('feather-levels')?.remove(); fx.dispose(); disposeTree(scene); dotGeo.dispose(); dotMat.dispose(); },
    qa() { return { id, score, lives: queue.length + activeBirds.length, level: currentLevel, state, enemies: targets.filter(t => t.alive).length, blocks: blocks.length, sig: `${blocks.length}:${targets.length}:${queue.map(b=>b.id[0]).join('')}:${blocks.map(b=>b.x.toFixed(2)+b.mat[0]).join(',')}`, shotsFired, bullets: activeBirds.length, aimAngle, aimPower, player: [SLING_X, SLING_Y, 0], elapsed }; },
  };
}

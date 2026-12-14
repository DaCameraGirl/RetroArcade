import * as THREE from 'three';
import { Input, isTouch } from '../core/input.js';
import { Audio, TRACKS } from '../core/audio.js';
import { Save } from '../core/save.js';
import { Fx } from '../core/fx.js';
import { disposeTree } from '../core/assets.js';
import { loadCustomAvatar, avatarBone, avatarArm, poseAvatarFingers, EQUIPMENT_GRIPS } from '../lobby/avatar.js';

// Luxury Grand Retro Arcade stage palette (sapphire, rosewood/burgundy, champagne gold, emerald)
const LANES = [-1.8, -0.6, 0.6, 1.8];
const COLS = [0x5b8fd9, 0xd96b8e, 0xd9b86c, 0x5ab891];
const KEY_LABELS = ['A', 'S', 'D', 'F'];
const css = c => '#' + c.toString(16).padStart(6, '0');

const SONGS = [
  { id: 'starlight-carpet', title: 'Starlight Carpet', mood: 'Warm Lounge' },
  { id: 'neon-drive', title: 'Grand Drive', mood: 'Smooth Groove' },
  { id: 'laser-lounge', title: 'Sapphire Lounge', mood: 'Club Classic' },
  { id: 'g-rhythm', title: 'Grand Beatdown', mood: 'Stage Anthem' },
  { id: 'token-rush', title: 'Token Rush', mood: 'Finale Tempo' },
].map(s => {
  const t = TRACKS.find(tr => tr.id === s.id);
  return { ...s, bpm: t?.bpm || 120 };
});

const DIFFICULTIES = {
  beginner: { label: 'BEGINNER', perfect: 0.08, great: 0.14, good: 0.21, lives: 10, maxTier: 0, speedMul: 0.8, failProtected: true },
  intermediate: { label: 'INTERMEDIATE', perfect: 0.055, great: 0.105, good: 0.16, lives: 6, maxTier: 2, speedMul: 1.0, failProtected: false },
  expert: { label: 'EXPERT', perfect: 0.04, great: 0.08, good: 0.125, lives: 5, maxTier: 3, speedMul: 1.15, failProtected: false },
};

const RHYTHMS = [
  [[0, 2], [0, 1, 2], [0, 2, 3], [0, 1, 2, 3]],
  [[0, 1, 2, 3], [0, 1, 2, 3.5], [0, 1.5, 2, 3], [0, 1, 2.5, 3]],
  [[0, 1, 2, 2.5, 3], [0, 1, 1.5, 2, 3], [0, 0.5, 1, 2, 3], [0, 1, 2, 3, 3.5]],
  [[0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5], [0, 0.75, 1.5, 2, 2.5, 3, 3.5], [0, 0.5, 1, 1.75, 2.5, 3, 3.5]],
];

const SHAPES = [
  [0, 1, 2, 3, 2, 1, 0, 1],
  [3, 2, 1, 0, 1, 2, 3, 2],
  [0, 2, 1, 3, 0, 2, 1, 3],
  [1, 2, 1, 2, 0, 3, 0, 3],
  [0, 3, 1, 2, 0, 3, 1, 2],
  [2, 1, 3, 0, 2, 1, 3, 0],
];

function seeded(n) { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }

function buildStage(scene) {
  const stageMat = new THREE.MeshStandardMaterial({ color: 0x161b28, roughness: 0.34, metalness: 0.35 });
  const floorMat = new THREE.MeshStandardMaterial({ color: 0x101420, roughness: 0.62, metalness: 0.22 });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xc9a95c, roughness: 0.28, metalness: 0.85 });
  const drapeMat = new THREE.MeshStandardMaterial({ color: 0x3b1a2a, roughness: 0.88, metalness: 0.05 });
  const speakerMat = new THREE.MeshStandardMaterial({ color: 0x1b202e, roughness: 0.68 });
  const coneMat = new THREE.MeshStandardMaterial({ color: 0x343b4d, roughness: 0.42, metalness: 0.35 });
  const place = (geometry, material, x, y, z) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    scene.add(mesh);
    return mesh;
  };
  place(new THREE.PlaneGeometry(42, 42), floorMat, 0, -0.24, 0).rotation.x = -Math.PI / 2;
  place(new THREE.BoxGeometry(15.4, 0.42, 5.8), stageMat, 0, -0.03, -11.3);
  // Brass stage edge lip
  const lip = place(new THREE.BoxGeometry(15.4, 0.07, 0.08), new THREE.MeshBasicMaterial({ color: 0xd9b86c, toneMapped: false }), 0, 0.14, -8.4);

  // Velvet theater side drapes
  for (const side of [-1, 1]) {
    place(new THREE.BoxGeometry(2.6, 8.2, 0.6), drapeMat, side * 8.1, 3.8, -12.6);
    place(new THREE.CylinderGeometry(0.11, 0.11, 7.6, 12), brassMat, side * 6.8, 3.6, -12.2);
  }
  // Overhead brass lighting truss arch
  place(new THREE.BoxGeometry(14.6, 0.16, 0.32), brassMat, 0, 7.1, -12.4);

  // Luxury acoustic towers
  for (const side of [-1, 1]) {
    for (let level = 0; level < 3; level++) {
      const box = place(new THREE.BoxGeometry(1.5, 1.05, 1.05), speakerMat, side * 5.65, 0.72 + level * 1.1, -10.5);
      for (const [cx, cy, r] of [[-0.34, 0.16, 0.24], [0.34, 0.16, 0.24], [0, -0.28, 0.16]]) {
        const cone = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 0.7, 0.06, 18), coneMat);
        cone.rotation.x = Math.PI / 2;
        cone.position.set(cx, cy, 0.54);
        box.add(cone);
      }
    }
  }
  return { lip };
}

export function createRhythmBeatdown(ctx) {
  const id = 'rhythm-beatdown';
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#0e1322');
  scene.fog = new THREE.Fog('#0e1322', 18, 42);
  scene.add(new THREE.HemisphereLight(0xfff0da, 0x241d2a, 1.1));
  const { lip } = buildStage(scene);

  // Stage backdrop canvas driven by the beat clock
  const wallCanvas = document.createElement('canvas');
  wallCanvas.width = 640; wallCanvas.height = 300;
  const wall = wallCanvas.getContext('2d');
  const wallTexture = new THREE.CanvasTexture(wallCanvas);
  wallTexture.colorSpace = THREE.SRGBColorSpace;
  const wallMesh = new THREE.Mesh(new THREE.PlaneGeometry(12.6, 5.9), new THREE.MeshBasicMaterial({ map: wallTexture, toneMapped: false }));
  wallMesh.position.set(0, 3.6, -14.0);
  scene.add(wallMesh);
  const wallFrame = new THREE.Mesh(new THREE.BoxGeometry(13.0, 6.3, 0.2), new THREE.MeshStandardMaterial({ color: 0xc9a95c, metalness: 0.72, roughness: 0.3 }));
  wallFrame.position.set(0, 3.6, -14.18);
  scene.add(wallFrame);

  // Stage floor illuminated tiles
  const tileCols = 10, tileRows = 4;
  const tiles = new THREE.InstancedMesh(new THREE.BoxGeometry(0.98, 0.04, 0.98), new THREE.MeshBasicMaterial({ toneMapped: false }), tileCols * tileRows);
  const tileMatrix = new THREE.Matrix4(), tileColor = new THREE.Color();
  for (let r = 0; r < tileRows; r++) {
    for (let c = 0; c < tileCols; c++) {
      tileMatrix.makeTranslation((c - (tileCols - 1) / 2) * 1.02, 0.2, -12.9 + r * 1.02);
      tiles.setMatrixAt(r * tileCols + c, tileMatrix);
      tiles.setColorAt(r * tileCols + c, tileColor.setHex(0x161b2a));
    }
  }
  scene.add(tiles);

  // Warm concert spotlights + gentle sweeping cones
  const keySpot = new THREE.SpotLight(0xfff3dc, 165, 28, Math.PI / 7, 0.55);
  keySpot.position.set(0, 9.2, -6); keySpot.target.position.set(0, 1.0, -10.8);
  scene.add(keySpot, keySpot.target);
  const washSpot = new THREE.SpotLight(0xd9b86c, 95, 28, Math.PI / 4.2, 0.8);
  washSpot.position.set(0, 8.6, -7); washSpot.target.position.set(0, 0, -12.5);
  scene.add(washSpot, washSpot.target);
  const beamGeo = new THREE.ConeGeometry(0.85, 7.6, 16, 1, true).translate(0, -3.8, 0);
  const beams = [-4.8, -2.4, 2.4, 4.8].map((x, i) => {
    const mat = new THREE.MeshBasicMaterial({ color: COLS[i % 4], transparent: true, opacity: 0.06, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    const beam = new THREE.Mesh(beamGeo, mat);
    beam.position.set(x, 6.9, -12.4);
    scene.add(beam);
    return { beam, mat, phase: i * 1.1 };
  });

  // Performer avatar on stage
  let dancer = null, disposed = false;
  loadCustomAvatar(Save.settings.avatar).then(avatar => {
    if (disposed) { disposeTree(avatar.root); return; }
    const bone = (...names) => {
      const b = avatarBone(avatar.root, ...names);
      return b && { bone: b, rest: b.quaternion.clone() };
    };
    const armRigs = [avatarArm(avatar.root, 'Left'), avatarArm(avatar.root, 'Right')];
    armRigs.forEach(rig => { if (rig) poseAvatarFingers(rig, EQUIPMENT_GRIPS.relaxed); });
    dancer = {
      ...avatar,
      arms: [bone('LeftArm', 'UpperArm.L'), bone('RightArm', 'UpperArm.R')],
      armRigs,
      fore: [bone('LeftForeArm', 'LowerArm.L'), bone('RightForeArm', 'LowerArm.R')],
      spine: bone('Spine1', 'Spine', 'Abdomen'),
      head: bone('Head', 'Neck'),
      lastBeatGrip: null,
    };
    avatar.root.position.set(0, 0.19, -10.8);
    avatar.root.scale.multiplyScalar(1.22);
    avatar.root.name = 'Rhythm performer';
    scene.add(avatar.root);
  }).catch(() => {});

  const camera = new THREE.PerspectiveCamera(48, innerWidth / innerHeight, 0.1, 60);
  camera.userData.customFit = true;
  let fittedAspect = 0;
  camera.position.set(0, 6.5, 8.2);
  camera.lookAt(0, 0.4, -3.6);

  // Dark sapphire glass note highway with champagne gold outer rails
  const highway = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.2, 12.2), new THREE.MeshStandardMaterial({ color: 0x0f1526, roughness: 0.2, metalness: 0.55 }));
  highway.position.set(0, -0.1, -2.5);
  scene.add(highway);
  const laneFloors = LANES.map((x, i) => {
    const mat = new THREE.MeshBasicMaterial({ color: COLS[i], transparent: true, opacity: 0.08, toneMapped: false, depthWrite: false });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1.14, 11.8), mat);
    m.rotation.x = -Math.PI / 2; m.position.set(x, 0.006, -2.55);
    scene.add(m);
    return mat;
  });
  for (const [i, x] of [-2.43, -1.2, 0, 1.2, 2.43].entries()) {
    const edge = i === 0 || i === 4;
    const rail = new THREE.Mesh(new THREE.BoxGeometry(edge ? 0.07 : 0.025, 0.025, 11.8), new THREE.MeshBasicMaterial({ color: edge ? 0xd9b86c : 0x3b4866, toneMapped: false }));
    rail.position.set(x, 0.012, -2.55);
    scene.add(rail);
  }

  // Hit line bar across all lanes
  const hitLine = new THREE.Mesh(new THREE.BoxGeometry(4.92, 0.03, 0.08), new THREE.MeshBasicMaterial({ color: 0xf4e4bc, toneMapped: false }));
  hitLine.position.set(0, 0.018, 2.2);
  scene.add(hitLine);

  const beatLineGeo = new THREE.PlaneGeometry(4.86, 0.035);
  const beatLines = Array.from({ length: 12 }, () => {
    const mat = new THREE.MeshBasicMaterial({ color: 0x6b7ca6, transparent: true, opacity: 0.48, toneMapped: false, depthWrite: false });
    const m = new THREE.Mesh(beatLineGeo, mat);
    m.rotation.x = -Math.PI / 2; m.position.y = 0.01;
    scene.add(m);
    return m;
  });

  // Large, clear timing target receptors
  const receptors = LANES.map((lx, i) => {
    const group = new THREE.Group();
    group.position.set(lx, 0.025, 2.2);
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.32, 0.45, 32), new THREE.MeshBasicMaterial({ color: COLS[i], side: THREE.DoubleSide, toneMapped: false }));
    ring.rotation.x = -Math.PI / 2;
    const disc = new THREE.Mesh(new THREE.CircleGeometry(0.32, 32), new THREE.MeshBasicMaterial({ color: COLS[i], transparent: true, opacity: 0.18, toneMapped: false }));
    disc.rotation.x = -Math.PI / 2; disc.position.y = -0.002;
    const beamMat = new THREE.MeshBasicMaterial({ color: COLS[i], transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
    const beam = new THREE.Mesh(new THREE.PlaneGeometry(1.12, 6.2), beamMat);
    beam.position.set(0, 0.02, -3.1); beam.rotation.x = -Math.PI / 2;
    group.add(ring, disc, beam);
    scene.add(group);
    ring.userData.group = group;
    return { group, ring, disc, beamMat, flash: 0, scale: 1 };
  });

  const fx = new Fx(scene, ctx.renderer.preset.particles, 280);
  const noteGeometry = new THREE.CylinderGeometry(0.38, 0.34, 0.17, 6);
  const capGeometry = new THREE.CylinderGeometry(0.22, 0.28, 0.06, 6);
  const noteMaterials = COLS.map(color => new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.65, metalness: 0.35, roughness: 0.22 }));
  const capMaterial = new THREE.MeshBasicMaterial({ color: 0xfff8e7, toneMapped: false });

  // State
  let selectedSongIdx = 3; // g-rhythm default
  let diffKey = 'beginner';
  let practiceMode = false;
  let latencyMs = 0;
  let phase = 'setup'; // 'setup' | 'playing' | 'results'
  let songId = SONGS[selectedSongIdx].id;
  let quarter = 60 / SONGS[selectedSongIdx].bpm;
  let stageLength = quarter * 32;
  let travelTime = 4 * quarter;
  let firstNote = 4 * quarter;
  let songDurationSec = 64;

  let notes = [], score = 0, lives = 10, combo = 0, maxCombo = 0, shotsFired = 0, beat = 0;
  let measure = 0, measureQueue = [];
  let paused = false, over = false, elapsed = 0, feedback = '', feedbackUntil = 0, audioOrigin = null;
  let judged = 0, accuracyPoints = 0, groove = 0, wallClock = 0;
  const counts = { perfect: 0, great: 0, good: 0, early: 0, late: 0, miss: 0, offbeat: 0 };
  const strikes = [-Infinity, -Infinity, -Infinity, -Infinity];
  const stageAt = time => 1 + Math.floor(Math.max(0, time) / stageLength);

  // Judgment overlay
  const judge = document.createElement('div');
  judge.className = 'rhythm-judge';
  judge.innerHTML = '<div class="rj-word"></div><div class="rj-timing"></div><div class="rj-combo"></div><div class="rj-stats"></div><div class="rj-groove"><i></i></div>';
  document.body.append(judge);
  const [jWord, jTiming, jCombo, jStats, jGroove] = judge.children;

  // Interactive Setup / Tutorial Overlay
  const setupEl = document.createElement('div');
  setupEl.style.cssText = 'position:fixed;inset:0;z-index:35;display:flex;align-items:center;justify-content:center;padding:14px;background:rgba(10,14,26,.78);backdrop-filter:blur(6px);font-family:system-ui,sans-serif;color:#f8f5ee';
  document.body.append(setupEl);

  // Results Overlay
  const resultsEl = document.createElement('div');
  resultsEl.style.cssText = 'position:fixed;inset:0;z-index:36;display:none;align-items:center;justify-content:center;padding:14px;background:rgba(10,14,26,.85);backdrop-filter:blur(6px);font-family:system-ui,sans-serif;color:#f8f5ee';
  document.body.append(resultsEl);

  // Lane Tap Pads
  const pads = document.createElement('div');
  pads.className = 'rhythm-pads';
  pads.setAttribute('aria-label', 'Rhythm lanes');
  for (const [lane, key] of KEY_LABELS.entries()) {
    const pad = document.createElement('button');
    pad.textContent = key;
    pad.style.setProperty('--lane', css(COLS[lane]));
    pad.setAttribute('aria-label', `Play lane ${lane + 1}`);
    pad.addEventListener('pointerdown', e => {
      if (e.button !== 0) return;
      e.preventDefault();
      if (phase === 'playing') triggerLane(lane);
      else demoTap(lane);
    });
    pad.addEventListener('keydown', e => {
      if (e.code !== 'Space' && e.code !== 'Enter') return;
      e.preventDefault();
      e.stopPropagation();
      if (!e.repeat && phase === 'playing') triggerLane(lane);
    });
    pads.append(pad);
  }
  document.body.append(pads);
  if (!isTouch()) pads.classList.add('rhythm-pads--desktop');

  function songTime() {
    const t = Audio.musicTime(songId);
    if (t === null) return null;
    audioOrigin ??= Math.floor(Math.max(0, t - elapsed) / quarter) * quarter;
    return Math.max(elapsed, t - audioOrigin);
  }

  const keyLanes = { KeyA: 0, ArrowLeft: 0, KeyS: 1, ArrowDown: 1, KeyD: 2, ArrowUp: 2, KeyF: 3, ArrowRight: 3, KeyJ: 1, KeyK: 2, KeyL: 3 };
  const onKey = e => {
    if (paused || e.repeat || !(e.code in keyLanes)) return;
    if (e.target?.closest?.('button, input, textarea, select') && !pads.contains(e.target)) return;
    e.preventDefault();
    if (phase === 'playing') triggerLane(keyLanes[e.code]);
    else if (phase === 'setup') demoTap(keyLanes[e.code]);
  };
  window.addEventListener('keydown', onKey);

  function demoTap(lane) {
    receptors[lane].scale = 1.35;
    receptors[lane].flash = 1;
    strikes[lane] = elapsed;
    Audio.sfx('coin', { vol: 0.2 });
    const d = setupEl.querySelector(`[data-rb-demo="${lane}"]`);
    if (d) {
      d.style.transform = 'scale(1.12)';
      d.textContent = '✓ ' + KEY_LABELS[lane];
      setTimeout(() => { if (d) { d.style.transform = ''; d.textContent = KEY_LABELS[lane]; } }, 260);
    }
  }

  function showJudgment(word, cls, timing = '') {
    jWord.textContent = word;
    jWord.className = `rj-word rj-${cls}`;
    void jWord.offsetWidth;
    jWord.classList.add('rj-pop');
    jTiming.textContent = timing;
  }

  function refreshStats() {
    jCombo.textContent = combo >= 2 ? `${combo} COMBO` : '';
    jCombo.classList.toggle('rj-hot', combo >= 25);
    const accuracy = judged ? Math.round(accuracyPoints / judged * 1000) / 10 : 100;
    jStats.textContent = `${DIFFICULTIES[diffKey].label}${practiceMode ? ' · PRACTICE' : ''}  ·  ACC ${accuracy.toFixed(1)}%  ·  MAX ${maxCombo}`;
    jGroove.firstChild.style.width = `${Math.round(groove * 100)}%`;
  }

  function renderSetup() {
    const song = SONGS[selectedSongIdx];
    const diffBtns = Object.entries(DIFFICULTIES).map(([k, d]) =>
      `<button data-rb="diff:${k}" style="padding:7px 10px;border-radius:8px;border:1px solid ${diffKey === k ? '#d9b86c' : '#334155'};background:${diffKey === k ? '#d9b86c' : '#161e32'};color:${diffKey === k ? '#0f172a' : '#f1f5f9'};font-weight:800;font-size:11px;cursor:pointer">${d.label}</button>`
    ).join('');
    const songOpts = SONGS.map((s, idx) =>
      `<button data-rb="song:${idx}" style="padding:6px 9px;border-radius:8px;border:1px solid ${idx === selectedSongIdx ? '#5ab891' : '#334155'};background:${idx === selectedSongIdx ? 'rgba(90,184,145,.2)' : '#111827'};color:#f8f5ee;font-size:11px;text-align:left;cursor:pointer">
        <b>${s.title}</b><div style="font-size:10px;color:#94a3b8">${s.bpm} BPM · ${s.mood}</div>
      </button>`
    ).join('');
    const demoBtns = KEY_LABELS.map((lbl, i) =>
      `<button data-rb-demo="${i}" data-rb="demo:${i}" style="width:48px;height:48px;border-radius:50%;border:3px solid ${css(COLS[i])};background:rgba(15,23,42,.9);color:#fff;font-weight:900;font-size:16px;cursor:pointer;transition:transform .12s">${lbl}</button>`
    ).join('');

    setupEl.innerHTML = `
      <div style="max-width:520px;width:100%;background:rgba(15,22,38,.96);border:2px solid #c9a95c;border-radius:16px;padding:18px;box-shadow:0 20px 60px rgba(0,0,0,.6)">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">
          <div style="font-size:19px;font-weight:900;letter-spacing:.06em;color:#d9b86c">RHYTHM BEATDOWN</div>
          <span style="font-size:11px;color:#94a3b8">${song.bpm} BPM</span>
        </div>
        <p style="margin:0 0 12px;font-size:13px;line-height:1.45;color:#e2e8f0">
          Hit each colored gem right as it crosses the <b>gold ring</b>. Press <b>A · S · D · F</b> (or Arrow keys / tap the pads below).
        </p>
        <div style="display:flex;gap:10px;justify-content:center;align-items:center;margin-bottom:12px;padding:8px;background:rgba(8,12,24,.6);border-radius:10px">
          <span style="font-size:11px;color:#94a3b8;margin-right:4px">Try them:</span>${demoBtns}
        </div>
        <div style="font-size:11px;color:#d9b86c;font-weight:700;margin-bottom:5px;letter-spacing:.08em">SELECT TRACK</div>
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(145px,1fr));gap:6px;margin-bottom:12px">${songOpts}</div>
        <div style="font-size:11px;color:#d9b86c;font-weight:700;margin-bottom:5px;letter-spacing:.08em">DIFFICULTY</div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:12px">
          ${diffBtns}
          <button data-rb="practice" style="padding:7px 10px;border-radius:8px;border:1px solid ${practiceMode ? '#5b8fd9' : '#334155'};background:${practiceMode ? 'rgba(91,143,217,.25)' : '#161e32'};color:#f8f5ee;font-weight:700;font-size:11px;cursor:pointer">${practiceMode ? '✓ ' : ''}PRACTICE (NO FAIL)</button>
        </div>
        <div style="display:flex;align-items:center;gap:8px;margin-bottom:14px;font-size:11px;color:#cbd5e1">
          <span>Sync Calibration:</span>
          <input data-rb-lat type="range" min="-150" max="150" step="10" value="${latencyMs}" style="flex:1">
          <span style="min-width:48px;text-align:right;font-family:ui-monospace,monospace">${latencyMs > 0 ? '+' : ''}${latencyMs}ms</span>
        </div>
        <button data-rb="start" style="width:100%;padding:12px;border-radius:10px;border:none;background:linear-gradient(90deg,#c9a95c,#e5ca84);color:#0f172a;font-size:15px;font-weight:900;letter-spacing:.08em;cursor:pointer">START PERFORMANCE</button>
      </div>
    `;
  }

  setupEl.addEventListener('click', e => {
    const btn = e.target.closest('[data-rb]');
    if (!btn) return;
    e.stopPropagation();
    const act = btn.dataset.rb;
    if (act.startsWith('diff:')) { diffKey = act.split(':')[1]; renderSetup(); Audio.sfx('select'); }
    else if (act.startsWith('song:')) { selectedSongIdx = Number(act.split(':')[1]); renderSetup(); Audio.sfx('select'); }
    else if (act === 'practice') { practiceMode = !practiceMode; renderSetup(); Audio.sfx('select'); }
    else if (act.startsWith('demo:')) { demoTap(Number(act.split(':')[1])); }
    else if (act === 'start') { startPerformance(); Audio.sfx('start'); }
  });
  setupEl.addEventListener('input', e => {
    if (e.target.matches('[data-rb-lat]')) {
      latencyMs = Number(e.target.value) || 0;
      const lbl = e.target.nextElementSibling;
      if (lbl) lbl.textContent = `${latencyMs > 0 ? '+' : ''}${latencyMs}ms`;
    }
  });

  function showResults() {
    phase = 'results';
    over = true;
    pads.hidden = true;
    judge.hidden = true;
    const accuracy = judged ? (accuracyPoints / judged) * 100 : 100;
    const grade = accuracy >= 95 ? 'S' : accuracy >= 88 ? 'A' : accuracy >= 75 ? 'B' : accuracy >= 60 ? 'C' : 'D';
    resultsEl.style.display = 'flex';
    resultsEl.innerHTML = `
      <div style="max-width:420px;width:100%;background:rgba(15,22,38,.96);border:2px solid #d9b86c;border-radius:16px;padding:22px;text-align:center">
        <div style="font-size:12px;letter-spacing:.14em;color:#d9b86c;font-weight:800">PERFORMANCE COMPLETE</div>
        <div style="font-size:64px;font-weight:900;color:#5ab891;line-height:1.1;margin:6px 0">${grade}</div>
        <div style="font-size:26px;font-weight:900;color:#f8f5ee;margin-bottom:4px">${score.toLocaleString()} PTS</div>
        <div style="font-size:13px;color:#cbd5e1;margin-bottom:14px">${SONGS[selectedSongIdx].title} · ${DIFFICULTIES[diffKey].label} · ${accuracy.toFixed(1)}% ACC</div>
        <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:6px;margin-bottom:16px;font-size:12px">
          <div style="background:#0f172a;padding:8px;border-radius:8px"><b style="color:#5ab891">${counts.perfect}</b><div>Perfect</div></div>
          <div style="background:#0f172a;padding:8px;border-radius:8px"><b style="color:#5b8fd9">${counts.great}</b><div>Great</div></div>
          <div style="background:#0f172a;padding:8px;border-radius:8px"><b style="color:#d9b86c">${counts.good}</b><div>Good</div></div>
          <div style="background:#0f172a;padding:8px;border-radius:8px"><b style="color:#94a3b8">${counts.early}</b><div>Early</div></div>
          <div style="background:#0f172a;padding:8px;border-radius:8px"><b style="color:#94a3b8">${counts.late}</b><div>Late</div></div>
          <div style="background:#0f172a;padding:8px;border-radius:8px"><b style="color:#d96b8e">${counts.miss}</b><div>Miss</div></div>
        </div>
        <div style="display:flex;gap:8px;justify-content:center">
          <button data-rb-res="again" style="flex:1;padding:10px;border-radius:8px;border:none;background:#d9b86c;color:#0f172a;font-weight:900;cursor:pointer">PLAY AGAIN</button>
          <button data-rb-res="menu" style="flex:1;padding:10px;border-radius:8px;border:1px solid #475569;background:#1e293b;color:#f8f5ee;font-weight:800;cursor:pointer">CHANGE SONG</button>
          <button data-rb-res="finish" style="flex:1;padding:10px;border-radius:8px;border:1px solid #5ab891;background:#0f172a;color:#5ab891;font-weight:800;cursor:pointer">FINISH</button>
        </div>
      </div>
    `;
  }

  resultsEl.addEventListener('click', e => {
    const act = e.target.closest('[data-rb-res]')?.dataset.rbRes;
    if (!act) return;
    if (act === 'again') { resultsEl.style.display = 'none'; startPerformance(); }
    else if (act === 'menu') { resultsEl.style.display = 'none'; openSetup(); }
    else if (act === 'finish') { resultsEl.style.display = 'none'; ctx.gameOver(score); }
  });

  function clearChart() {
    for (const n of notes) scene.remove(n.mesh);
    notes = [];
    measureQueue = [];
    measure = 0;
  }

  function openSetup() {
    clearChart();
    phase = 'setup';
    over = false;
    paused = false;
    setupEl.style.display = 'flex';
    resultsEl.style.display = 'none';
    pads.hidden = true;
    judge.hidden = true;
    renderSetup();
  }

  function startPerformance() {
    clearChart();
    const song = SONGS[selectedSongIdx];
    const diff = DIFFICULTIES[diffKey];
    songId = song.id;
    quarter = 60 / song.bpm;
    stageLength = quarter * 32;
    travelTime = Math.max(1.2, (4 * quarter) / diff.speedMul);
    firstNote = 4 * quarter;
    score = 0;
    lives = diff.lives;
    combo = 0;
    maxCombo = 0;
    shotsFired = 0;
    beat = 0;
    judged = 0;
    accuracyPoints = 0;
    groove = 0;
    for (const k in counts) counts[k] = 0;
    audioOrigin = null;
    elapsed = 0;
    feedback = '';
    feedbackUntil = 0;
    over = false;
    paused = false;
    phase = 'playing';
    strikes.fill(-Infinity);
    setupEl.style.display = 'none';
    resultsEl.style.display = 'none';
    pads.hidden = false;
    judge.hidden = false;
    Audio.playMusic(songId);
    jWord.textContent = 'READY';
    jWord.className = 'rj-word rj-ready';
    jTiming.textContent = `${song.title} · ${diff.label}`;
    refreshStats();
    ctx.hud({ score, lives: practiceMode ? '∞' : lives, level: `${diff.label} · x0` });
  }

  function triggerLane(lane) {
    if (paused || over || phase !== 'playing') return;
    shotsFired++;
    const receptor = receptors[lane];
    receptor.scale = 1.32;
    const diff = DIFFICULTIES[diffKey];
    const now = (songTime() ?? elapsed) - latencyMs / 1000;
    strikes[lane] = now;
    feedbackUntil = now + 0.55;
    let hit = null;
    let timingError = diff.good;
    for (const note of notes) {
      const error = Math.abs(note.time - now);
      if (note.lane === lane && error <= timingError) { hit = note; timingError = error; }
    }
    if (hit) {
      const signed = now - hit.time;
      scene.remove(hit.mesh);
      notes.splice(notes.indexOf(hit), 1);
      combo++;
      maxCombo = Math.max(maxCombo, combo);
      const grade = timingError <= diff.perfect ? 'perfect' : timingError <= diff.great ? 'great' : 'good';
      counts[grade]++;
      if (grade !== 'perfect') { if (signed < 0) counts.early++; else counts.late++; }
      judged++;
      accuracyPoints += grade === 'perfect' ? 1 : grade === 'great' ? 0.8 : 0.55;
      feedback = grade.toUpperCase();
      score += (grade === 'perfect' ? 300 : grade === 'great' ? 200 : 100) + Math.min(250, combo * 15);
      groove = Math.min(1, groove + (grade === 'perfect' ? 0.04 : 0.025));
      if (groove >= 1 && lives < diff.lives) { lives++; groove = 0; showJudgment('LIFE UP', 'life'); }
      else showJudgment(feedback, grade, grade === 'perfect' ? 'ON BEAT' : `${signed < 0 ? 'EARLY' : 'LATE'} ${Math.round(Math.abs(signed) * 1000)} ms`);
      if (combo >= 15) ctx.achieve(`${id}:combo`);
      receptor.flash = 1;
      fx.burst(receptor.group.position, COLS[lane], grade === 'perfect' ? 18 : 10, { speed: 3.0 });
      Audio.sfx(grade === 'perfect' ? 'coin' : 'tick');
    } else {
      combo = 0;
      counts.offbeat++;
      feedback = 'OFF BEAT';
      showJudgment('OFF BEAT', 'off', 'Wait for the ring');
      Audio.sfx('blip', { vol: 0.18 });
    }
    refreshStats();
  }

  function scheduleMeasure() {
    const diff = DIFFICULTIES[diffKey];
    const start = firstNote + measure * 4 * quarter;
    const tier = Math.min(diff.maxTier, Math.max(0, stageAt(start) - 1));
    const rhythms = RHYTHMS[tier];
    const rhythm = measure === 0 ? RHYTHMS[0][0] : rhythms[Math.floor(seeded(measure) * rhythms.length)];
    const shape = measure === 0 ? SHAPES[0] : SHAPES[Math.floor(seeded(measure + 99) * SHAPES.length)];
    for (const [i, offset] of rhythm.entries()) {
      measureQueue.push({ time: start + offset * quarter, lane: shape[i % shape.length] });
    }
    measure++;
  }

  function drawWall(time, stage, downbeat) {
    const w = wallCanvas.width, h = wallCanvas.height;
    const grad = wall.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, '#131d36');
    grad.addColorStop(1, '#26182c');
    wall.fillStyle = grad;
    wall.fillRect(0, 0, w, h);
    const bars = 28;
    for (let i = 0; i < bars; i++) {
      const v = (0.22 + 0.78 * Math.abs(Math.sin(time * 2.8 + i * 0.65))) * (0.45 + downbeat * 0.55);
      const bh = v * h * 0.52;
      wall.fillStyle = css(COLS[i % 4]);
      wall.globalAlpha = 0.5;
      wall.fillRect(i * w / bars + 3, h - bh, w / bars - 6, bh);
    }
    wall.globalAlpha = 1;
    wall.strokeStyle = `rgba(217,184,108,${0.25 + downbeat * 0.55})`;
    wall.lineWidth = 4;
    wall.beginPath(); wall.arc(w / 2, h * 0.45, 42 + downbeat * 26, 0, Math.PI * 2); wall.stroke();
    wall.font = 'bold 46px Georgia, serif';
    wall.textAlign = 'center';
    wall.fillStyle = '#f8f5ee';
    wall.fillText('RHYTHM BEATDOWN', w / 2, h * 0.22 + 12);
    wall.font = '600 20px system-ui, sans-serif';
    wall.fillStyle = '#d9b86c';
    wall.fillText(`${SONGS[selectedSongIdx].title.toUpperCase()}  ·  STAGE ${stage}  ·  ${combo} COMBO`, w / 2, h * 0.22 + 44);
    wallTexture.needsUpdate = true;
  }

  function animateDancer(dt, beatPos, downbeat) {
    if (!dancer) return;
    dancer.animator.update(dt);
    const sway = Math.sin(beatPos * Math.PI / 2);
    const bounce = Math.abs(Math.sin(beatPos * Math.PI));
    const lastStrike = Math.max(...strikes);
    const gesture = Math.max(0, 1 - (elapsed - lastStrike) * 5.5);
    const move = Math.floor(beatPos / 8) % 3;
    dancer.root.position.x = sway * 0.24;
    dancer.root.position.y = 0.19 + bounce * 0.06;
    dancer.root.rotation.y = move === 2 ? Math.sin(beatPos * Math.PI / 4) * 0.45 : 0;
    dancer.arms.forEach((arm, i) => {
      if (!arm) return;
      arm.bone.quaternion.copy(arm.rest);
      const side = i ? 1 : -1;
      if (move === 0) arm.bone.rotateX(side * 0.3 * sway - gesture * 0.35);
      else if (move === 1) arm.bone.rotateZ(side * (-0.85 - 0.35 * Math.max(0, Math.sin(beatPos * Math.PI + i * Math.PI))));
      else arm.bone.rotateX(-0.5 - 0.45 * Math.max(0, Math.sin(beatPos * Math.PI + i * Math.PI)));
    });
    dancer.fore.forEach((fore, i) => {
      if (!fore) return;
      fore.bone.quaternion.copy(fore.rest);
      fore.bone.rotateX(-0.35 - 0.32 * Math.abs(Math.sin(beatPos * Math.PI + i)));
    });
    if (dancer.spine) { dancer.spine.bone.quaternion.copy(dancer.spine.rest); dancer.spine.bone.rotateZ(sway * 0.08); dancer.spine.bone.rotateX(downbeat * 0.06); }
    if (dancer.head) { dancer.head.bone.quaternion.copy(dancer.head.rest); dancer.head.bone.rotateX(bounce * 0.14 - 0.04); }
    if (dancer.armRigs) {
      const punch = gesture > 0.35 || downbeat > 0.5;
      if (dancer.lastBeatGrip !== punch) {
        dancer.lastBeatGrip = punch;
        dancer.armRigs.forEach(rig => { if (rig) poseAvatarFingers(rig, punch ? EQUIPMENT_GRIPS.mallet : EQUIPMENT_GRIPS.relaxed); });
      }
    }
  }

  function update(dt) {
    if (paused || over) return;
    dt = Math.min(dt, 0.04);
    elapsed = phase === 'playing' ? (songTime() ?? elapsed + dt) : elapsed + dt;

    const stage = stageAt(elapsed);
    const aspect = innerWidth / innerHeight;
    if (fittedAspect !== aspect) {
      fittedAspect = aspect;
      camera.aspect = aspect;
      const narrowFit = Math.max(1, 0.9 / aspect);
      const wide = aspect >= 0.75;
      camera.fov = wide ? 56 : 46;
      camera.position.set(0, (wide ? 6.8 : 6.1) + (narrowFit - 1) * 1.6, (wide ? 8.6 : 7.5) + (narrowFit - 1) * 3.2);
      camera.lookAt(0, wide ? 0.6 : 0, wide ? -4.5 : -0.4);
      camera.updateProjectionMatrix();
    }

    const beatPos = elapsed / quarter;
    const downbeat = Math.pow(1 - (beatPos % 1), 6);
    for (const [lane, r] of receptors.entries()) {
      r.scale = THREE.MathUtils.damp(r.scale, 1, 12, dt);
      r.ring.scale.setScalar(r.scale);
      r.flash = Math.max(0, r.flash - dt * 5);
      r.beamMat.opacity = r.flash * 0.42;
      r.disc.material.opacity = 0.18 + r.flash * 0.55 + (elapsed - strikes[lane] < 0.14 ? 0.25 : 0);
      laneFloors[lane].opacity = 0.07 + r.flash * 0.18 + downbeat * 0.03;
    }

    keySpot.intensity = 145 + 35 * downbeat;
    washSpot.color.setHex(COLS[Math.floor(beatPos / 4) % 4]);
    lip.material.color.setHex(downbeat > 0.35 ? 0xfff0c8 : 0xd9b86c);
    for (const b of beams) {
      b.beam.rotation.z = Math.sin(elapsed * 0.6 + b.phase) * 0.42;
      b.beam.rotation.x = 0.24 + Math.cos(elapsed * 0.45 + b.phase) * 0.22;
      b.mat.opacity = 0.035 + downbeat * 0.06;
    }
    for (let r = 0; r < tileRows; r++) {
      for (let c = 0; c < tileCols; c++) {
        const wave = Math.sin(c * 0.8 - beatPos * Math.PI + r * 0.6);
        const on = wave > 0.55 - downbeat * 0.4;
        tiles.setColorAt(r * tileCols + c, tileColor.setHex(on ? COLS[(c + Math.floor(beatPos)) % 4] : 0x161b2a).multiplyScalar(on ? 0.55 + downbeat * 0.4 : 1));
      }
    }
    tiles.instanceColor.needsUpdate = true;
    wallClock += dt;
    if (wallClock > 1 / 24) { wallClock = 0; drawWall(elapsed, stage, downbeat); }
    animateDancer(dt, beatPos, downbeat);

    if (phase !== 'playing') { fx.update(dt, camera); return; }

    for (const [lane, pad] of Array.from(pads.children).entries()) {
      pad.classList.toggle('is-struck', elapsed - strikes[lane] < 0.16);
    }
    if (Input.pressed('fire')) {
      const a = Input.axis();
      const lane = a.x < -0.3 ? 0 : a.x > 0.3 ? 3 : (a.y > 0.3 ? 2 : 1);
      triggerLane(lane);
    }

    while (!measureQueue.length || measureQueue[measureQueue.length - 1].time - travelTime <= elapsed + quarter * 4) {
      if (measureQueue.length > 64) break;
      scheduleMeasure();
    }
    while (measureQueue.length && measureQueue[0].time - travelTime <= elapsed) {
      const { time, lane } = measureQueue.shift();
      const m = new THREE.Mesh(noteGeometry, noteMaterials[lane]);
      const cap = new THREE.Mesh(capGeometry, capMaterial);
      cap.position.y = 0.1; m.add(cap);
      m.position.set(LANES[lane], 0.1, -8.5);
      scene.add(m);
      notes.push({ mesh: m, lane, time });
      beat++;
    }

    for (const n of notes) {
      n.mesh.position.z = 2.2 + (elapsed - n.time) / travelTime * 10.7;
      n.mesh.rotation.y = elapsed * 1.4;
    }

    const firstLine = Math.floor(elapsed / quarter);
    beatLines.forEach((line, i) => {
      const lineBeat = firstLine + i;
      const z = 2.2 + (elapsed - lineBeat * quarter) / travelTime * 10.7;
      line.visible = z > -8.6 && z < 2.6;
      line.position.set(0, 0.01, z);
      line.material.opacity = lineBeat % 4 === 0 ? 0.72 : 0.25;
      line.scale.y = lineBeat % 4 === 0 ? 2 : 1;
    });

    const diff = DIFFICULTIES[diffKey];
    while (notes.length && notes[0].time < elapsed - diff.good) {
      scene.remove(notes.shift().mesh);
      combo = 0;
      counts.miss++;
      judged++;
      groove = Math.max(0, groove - 0.12);
      feedback = 'MISS';
      feedbackUntil = elapsed + 0.55;
      showJudgment('MISS', 'miss');
      if (!practiceMode && !(diff.failProtected && elapsed < 15)) {
        lives--;
        Audio.sfx('die', { vol: 0.4 });
        if (lives <= 0) { showResults(); return; }
      }
      refreshStats();
    }

    if (elapsed >= songDurationSec && !practiceMode) {
      showResults();
      return;
    }

    fx.update(dt, camera);
    ctx.hud({ score, lives: practiceMode ? '∞' : lives, level: `${diff.label} · x${combo}${elapsed < feedbackUntil ? ' · ' + feedback : ''}` });
  }

  return {
    id, title: 'RHYTHM BEATDOWN', scene, camera,
    start() { Save.countPlay(id); ctx.achieve(`${id}:play`); openSetup(); },
    update, render() {},
    pause() { paused = true; pads.hidden = true; judge.hidden = true; },
    resume() { paused = false; if (phase === 'playing') { pads.hidden = false; judge.hidden = false; } },
    restart() { startPerformance(); },
    dispose() {
      disposed = true;
      window.removeEventListener('keydown', onKey);
      pads.remove(); judge.remove(); setupEl.remove(); resultsEl.remove();
      clearChart();
      noteGeometry.dispose(); capGeometry.dispose(); capMaterial.dispose();
      noteMaterials.forEach(m => m.dispose());
      fx.dispose();
      disposeTree(scene);
    },
    qa() {
      return {
        id, score, lives, phase, diffKey, practiceMode, songId, latencyMs,
        level: stageAt(elapsed), shotsFired, combo, maxCombo, feedback, counts: { ...counts },
        accuracy: judged ? accuracyPoints / judged : 1, groove,
        nextNote: notes[0]?.time, nextLane: notes[0]?.lane, bullets: 0, player: [0, 0, 2.2], elapsed,
      };
    },
    qaStart() { startPerformance(); },
  };
}

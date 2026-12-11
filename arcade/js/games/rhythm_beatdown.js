import * as THREE from 'three';
import { Input, isTouch } from '../core/input.js';
import { Audio, TRACKS } from '../core/audio.js';
import { Save } from '../core/save.js';
import { Fx, glowSprite } from '../core/fx.js';
import { canvasTexture, disposeTree } from '../core/assets.js';
import { loadCustomAvatar, avatarBone } from '../lobby/avatar.js';

// Lane palette: jewel tones read clearly against the graphite stage without
// turning the whole room neon.
const LANES = [-1.8, -.6, .6, 1.8];
const COLS = [0x4f8cff, 0xff5fa2, 0xffc94a, 0x3fe0a0];
const css = c => '#' + c.toString(16).padStart(6, '0');

// Timing windows in seconds. GOOD matches the original hit window.
const WINDOWS = { perfect: .045, great: .09, good: .14 };

// Measure rhythms in quarter-note offsets, grouped by stage. Every stage keeps
// to single notes so each beat asks for one decisive strike.
const RHYTHMS = [
  [[0, 1, 2, 3], [0, 1, 2, 3], [0, 1, 2, 3.5], [0, 1, 2.5, 3]],
  [[0, 1, 2, 2.5, 3], [0, 1, 1.5, 2, 3], [0, .5, 1, 2, 3], [0, 1, 2, 3, 3.5]],
  [[0, .5, 1, 2, 2.5, 3], [0, 1, 1.5, 2, 2.5, 3, 3.5], [0, .5, 1, 1.5, 2, 3], [0, 1, 1.5, 2.5, 3, 3.5]],
  [[0, .5, 1, 1.5, 2, 2.5, 3, 3.5], [0, .75, 1.5, 2, 2.5, 3, 3.5], [0, .5, 1, 1.75, 2.5, 3, 3.5], [0, .5, 1.5, 2, 2.5, 3.25, 3.5]],
];
// Lane shapes: stairs, rolls, trills and jumps across the highway.
const SHAPES = [
  [0, 1, 2, 3, 2, 1, 0, 1], [3, 2, 1, 0, 1, 2, 3, 2], [0, 2, 1, 3, 0, 2, 1, 3], [1, 2, 1, 2, 0, 3, 0, 3],
  [0, 3, 1, 2, 0, 3, 1, 2], [2, 1, 3, 0, 2, 1, 3, 0], [0, 1, 0, 2, 0, 3, 0, 1], [3, 1, 2, 0, 3, 1, 2, 0],
];

function seeded(n) { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }

function buildStage(scene) {
  const stageMat = new THREE.MeshStandardMaterial({ color: 0x0d0f15, roughness: .32, metalness: .45 });
  const floorMat = new THREE.MeshStandardMaterial({ color: 0x0a0b10, roughness: .55, metalness: .3 });
  const trussMat = new THREE.MeshStandardMaterial({ color: 0x9aa2ad, roughness: .3, metalness: .95 });
  const speakerMat = new THREE.MeshStandardMaterial({ color: 0x14161c, roughness: .7 });
  const coneMat = new THREE.MeshStandardMaterial({ color: 0x26292f, roughness: .45, metalness: .3 });
  const place = (geometry, material, x, y, z) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z); scene.add(mesh); return mesh;
  };
  place(new THREE.PlaneGeometry(40, 40), floorMat, 0, -.24, 0).rotation.x = -Math.PI / 2;
  place(new THREE.BoxGeometry(15, .42, 5.6), stageMat, 0, -.03, -11.3);
  // Stage lip LED strip
  const lip = place(new THREE.BoxGeometry(15, .06, .06), new THREE.MeshBasicMaterial({ color: 0x8f7cff, toneMapped: false }), 0, .12, -8.49);
  // Truss: two towers and a header with cross bracing
  const chord = (len, axis) => new THREE.CylinderGeometry(.045, .045, len, 8).rotateZ(axis === 'x' ? Math.PI / 2 : 0);
  for (const side of [-1, 1]) for (const dz of [-.25, .25]) for (const dx of [-.25, .25]) place(chord(7.2, 'y'), trussMat, side * 7 + dx, 3.4, -12.6 + dz);
  for (const dz of [-.25, .25]) for (const dy of [-.25, .25]) place(chord(14.5, 'x'), trussMat, 0, 7 + dy, -12.6 + dz);
  for (let i = -7; i <= 7; i += .5) {
    const brace = place(new THREE.CylinderGeometry(.02, .02, .72, 6), trussMat, i, 7, -12.6);
    brace.rotation.x = Math.PI / 4 * (Math.round(i * 2) % 2 ? 1 : -1);
  }
  // Speaker stacks
  for (const side of [-1, 1]) for (let level = 0; level < 3; level++) {
    const box = place(new THREE.BoxGeometry(1.6, 1.1, 1.1), speakerMat, side * 5.7, .73 + level * 1.12, -10.4);
    for (const [cx, cy, r] of [[-.36, .18, .26], [.36, .18, .26], [0, -.3, .18]]) {
      const cone = new THREE.Mesh(new THREE.CylinderGeometry(r, r * .7, .06, 20), coneMat);
      cone.rotation.x = Math.PI / 2; cone.position.set(cx, cy, .56); box.add(cone);
    }
  }
  return { lip };
}

export function createRhythmBeatdown(ctx) {
  const id = 'rhythm-beatdown';
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#07080d');
  scene.fog = new THREE.Fog('#07080d', 18, 40);
  scene.add(new THREE.HemisphereLight(0xc8d2ff, 0x16121e, .85));
  const { lip } = buildStage(scene);

  // LED video wall behind the performer; redrawn from the beat clock.
  const wallCanvas = document.createElement('canvas');
  wallCanvas.width = 640; wallCanvas.height = 300;
  const wall = wallCanvas.getContext('2d');
  const wallTexture = new THREE.CanvasTexture(wallCanvas);
  wallTexture.colorSpace = THREE.SRGBColorSpace;
  const wallMesh = new THREE.Mesh(new THREE.PlaneGeometry(12.8, 6), new THREE.MeshBasicMaterial({ map: wallTexture, toneMapped: false }));
  wallMesh.position.set(0, 3.55, -14.1); scene.add(wallMesh);
  const wallFrame = new THREE.Mesh(new THREE.BoxGeometry(13.2, 6.4, .2), new THREE.MeshStandardMaterial({ color: 0x0c0d12, roughness: .6 }));
  wallFrame.position.set(0, 3.55, -14.25); scene.add(wallFrame);

  // LED floor tiles in front of the performer.
  const tileCols = 10, tileRows = 4;
  const tiles = new THREE.InstancedMesh(new THREE.BoxGeometry(.98, .04, .98), new THREE.MeshBasicMaterial({ toneMapped: false }), tileCols * tileRows);
  const tileMatrix = new THREE.Matrix4(), tileColor = new THREE.Color();
  for (let r = 0; r < tileRows; r++) for (let c = 0; c < tileCols; c++) {
    tileMatrix.makeTranslation((c - (tileCols - 1) / 2) * 1.02, .2, -12.9 + r * 1.02);
    tiles.setMatrixAt(r * tileCols + c, tileMatrix);
    tiles.setColorAt(r * tileCols + c, tileColor.setHex(0x111320));
  }
  scene.add(tiles);

  // Two real spotlights on the performer plus six sweeping beam cones.
  const keySpot = new THREE.SpotLight(0xf3eaff, 160, 26, Math.PI / 7, .55);
  keySpot.position.set(0, 9, -6); keySpot.target.position.set(0, 1, -10.8);
  scene.add(keySpot, keySpot.target);
  const washSpot = new THREE.SpotLight(0x8f7cff, 90, 28, Math.PI / 4.5, .8);
  washSpot.position.set(0, 8.5, -7); washSpot.target.position.set(0, 0, -12.5);
  scene.add(washSpot, washSpot.target);
  const beamGeo = new THREE.ConeGeometry(.9, 8, 20, 1, true).translate(0, -4, 0);
  const beams = [-5.5, -3.3, -1.1, 1.1, 3.3, 5.5].map((x, i) => {
    const mat = new THREE.MeshBasicMaterial({ color: COLS[i % 4], transparent: true, opacity: .07, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    const beam = new THREE.Mesh(beamGeo, mat);
    beam.position.set(x, 6.75, -12.6); scene.add(beam);
    const head = new THREE.Mesh(new THREE.CylinderGeometry(.18, .22, .32, 12), new THREE.MeshStandardMaterial({ color: 0x1a1c22, metalness: .6, roughness: .4 }));
    head.position.set(x, 6.65, -12.6); scene.add(head);
    return { beam, mat, phase: i * .9, x };
  });

  let dancer, disposed = false;
  loadCustomAvatar(Save.settings.avatar).then(avatar => {
    if (disposed) return;
    const bone = (...names) => {
      const b = avatarBone(avatar.root, ...names);
      return b && { bone: b, rest: b.quaternion.clone() };
    };
    dancer = { ...avatar,
      arms: [bone('LeftArm', 'UpperArm.L'), bone('RightArm', 'UpperArm.R')],
      fore: [bone('LeftForeArm', 'LowerArm.L'), bone('RightForeArm', 'LowerArm.R')],
      spine: bone('Spine1', 'Spine', 'Abdomen'), head: bone('Head', 'Neck') };
    avatar.root.position.set(0, .19, -10.8);
    avatar.root.scale.multiplyScalar(1.25);
    avatar.root.name = 'Rhythm performer';
    scene.add(avatar.root);
  }).catch(error => console.warn('Rhythm performer unavailable', error));

  const camera = new THREE.PerspectiveCamera(46, 1, .1, 60);
  camera.userData.customFit = true;
  let fittedAspect = 0;
  camera.position.set(0, 6.15, 7.4);
  camera.lookAt(0, 0, -2.0);

  // Note highway: dark glass with glowing lane rails.
  const highway = new THREE.Mesh(new THREE.BoxGeometry(5.2, .2, 12.2), new THREE.MeshStandardMaterial({ color: 0x0b0d16, roughness: .18, metalness: .6 }));
  highway.position.set(0, -.1, -2.5); scene.add(highway);
  const laneFloors = LANES.map((x, i) => {
    const mat = new THREE.MeshBasicMaterial({ color: COLS[i], transparent: true, opacity: .05, toneMapped: false, depthWrite: false });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1.14, 11.8), mat);
    m.rotation.x = -Math.PI / 2; m.position.set(x, .006, -2.55); scene.add(m);
    return mat;
  });
  for (const [i, x] of [-2.43, -1.2, 0, 1.2, 2.43].entries()) {
    const edge = i === 0 || i === 4;
    const rail = new THREE.Mesh(new THREE.BoxGeometry(edge ? .06 : .022, .02, 11.8),
      new THREE.MeshBasicMaterial({ color: edge ? 0x8f7cff : 0x3a3f5c, toneMapped: false }));
    rail.position.set(x, .012, -2.55); scene.add(rail);
  }
  // Scrolling measure/beat lines
  const beatLineGeo = new THREE.PlaneGeometry(4.86, .035);
  const beatLines = Array.from({ length: 12 }, () => {
    const mat = new THREE.MeshBasicMaterial({ color: 0x5d6a9a, transparent: true, opacity: .5, toneMapped: false, depthWrite: false });
    const m = new THREE.Mesh(beatLineGeo, mat);
    m.rotation.x = -Math.PI / 2; m.position.y = .01; scene.add(m);
    return m;
  });

  const receptors = LANES.map((lx, i) => {
    const group = new THREE.Group();
    group.position.set(lx, .02, 2.2);
    const ring = new THREE.Mesh(new THREE.RingGeometry(.3, .4, 32), new THREE.MeshBasicMaterial({ color: COLS[i], side: THREE.DoubleSide, toneMapped: false }));
    ring.rotation.x = -Math.PI / 2;
    const disc = new THREE.Mesh(new THREE.CircleGeometry(.3, 32), new THREE.MeshBasicMaterial({ color: COLS[i], transparent: true, opacity: .15, toneMapped: false }));
    disc.rotation.x = -Math.PI / 2; disc.position.y = -.002;
    const beamMat = new THREE.MeshBasicMaterial({ color: COLS[i], transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
    const beam = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 6), beamMat);
    beam.position.set(0, .02, -3); beam.rotation.x = -Math.PI / 2;
    group.add(ring, disc, beam);
    scene.add(group);
    // Kept on the ring so older QA can read receptor scale.
    ring.userData.group = group;
    return { group, ring, disc, beamMat, flash: 0, scale: 1 };
  });

  const fx = new Fx(scene, ctx.renderer.preset.particles, 320);
  // Gem notes: faceted body with a bright cap
  const noteGeometry = new THREE.CylinderGeometry(.34, .3, .16, 6);
  const capGeometry = new THREE.CylinderGeometry(.2, .26, .05, 6);
  const noteMaterials = COLS.map(color => new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: .75, metalness: .4, roughness: .2 }));
  const capMaterial = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
  const track = 'g-rhythm';
  const quarter = 60 / TRACKS.find(song => song.id === track).bpm;
  const stageLength = quarter * 32;
  const travelTime = 4 * quarter;
  const hitWindow = WINDOWS.good;
  const firstNote = 5 * quarter;
  let notes = [], score = 0, lives = 5, combo = 0, maxCombo = 0, shotsFired = 0, beat = 0;
  let measure = 0, measureQueue = [];
  let paused = false, over = false, elapsed = 0, feedback = '', feedbackUntil = 0, audioOrigin = null;
  let judged = 0, accuracyPoints = 0, groove = 0, wallClock = 0;
  const counts = { perfect: 0, great: 0, good: 0, miss: 0, offbeat: 0 };
  const strikes = [-Infinity, -Infinity, -Infinity, -Infinity];
  const stageAt = time => 1 + Math.floor(Math.max(0, time) / stageLength);

  // Judgment, combo and accuracy overlay
  const judge = document.createElement('div');
  judge.className = 'rhythm-judge';
  judge.innerHTML = '<div class="rj-word"></div><div class="rj-timing"></div><div class="rj-combo"></div><div class="rj-stats"></div><div class="rj-groove"><i></i></div>';
  document.body.append(judge);
  const [jWord, jTiming, jCombo, jStats, jGroove] = judge.children;

  const pads = document.createElement('div');
  pads.className = 'rhythm-pads';
  pads.setAttribute('aria-label', 'Rhythm lanes');
  for (const [lane, key] of ['A', 'S', 'D', 'F'].entries()) {
    const pad = document.createElement('button');
    pad.textContent = key;
    pad.style.setProperty('--lane', css(COLS[lane]));
    pad.setAttribute('aria-label', `Play lane ${lane + 1}`);
    pad.addEventListener('pointerdown', e => {
      if (e.button !== 0) return;
      e.preventDefault();
      triggerLane(lane);
    });
    pad.addEventListener('keydown', e => {
      if (e.code !== 'Space' && e.code !== 'Enter') return;
      e.preventDefault();
      e.stopPropagation();
      if (!e.repeat) triggerLane(lane);
    });
    pad.addEventListener('click', e => { if (e.detail === 0) triggerLane(lane); });
    pads.append(pad);
  }
  document.body.append(pads);
  if (!isTouch()) pads.classList.add('rhythm-pads--desktop');

  function songTime() {
    const t = Audio.musicTime(track);
    if (t === null) return null;
    audioOrigin ??= Math.floor(Math.max(0, t - elapsed) / quarter) * quarter;
    return Math.max(elapsed, t - audioOrigin);
  }

  const keyLanes = { KeyA: 0, ArrowLeft: 0, KeyS: 1, ArrowDown: 1, KeyD: 2, ArrowUp: 2, KeyF: 3, ArrowRight: 3, KeyJ: 1, KeyK: 2, KeyL: 3 };
  const onKey = e => {
    if (paused || over || e.repeat || !(e.code in keyLanes)) return;
    if (e.target?.closest?.('button, input, textarea, select') && !pads.contains(e.target)) return;
    e.preventDefault();
    triggerLane(keyLanes[e.code]);
  };
  window.addEventListener('keydown', onKey);

  function showJudgment(word, cls, timing = '') {
    jWord.textContent = word;
    jWord.className = `rj-word rj-${cls}`;
    void jWord.offsetWidth;
    jWord.classList.add('rj-pop');
    jTiming.textContent = timing;
  }
  function refreshStats() {
    jCombo.textContent = combo >= 4 ? `${combo} COMBO` : '';
    jCombo.classList.toggle('rj-hot', combo >= 50);
    const accuracy = judged ? Math.round(accuracyPoints / judged * 1000) / 10 : 100;
    jStats.textContent = `ACC ${accuracy.toFixed(1)}%  ·  MAX ${maxCombo}`;
    jGroove.firstChild.style.width = `${Math.round(groove * 100)}%`;
  }

  function triggerLane(lane) {
    if (paused || over) return;
    shotsFired++;
    const receptor = receptors[lane];
    receptor.scale = 1.3;
    const now = songTime() ?? elapsed;
    strikes[lane] = now;
    feedbackUntil = now + .55;
    let hit = null;
    let timingError = hitWindow;
    for (const note of notes) {
      const error = Math.abs(note.time - now);
      if (note.lane === lane && error <= timingError) { hit = note; timingError = error; }
    }
    if (hit) {
      const signed = now - hit.time;
      scene.remove(hit.mesh);
      notes.splice(notes.indexOf(hit), 1);
      combo++; maxCombo = Math.max(maxCombo, combo);
      const grade = timingError <= WINDOWS.perfect ? 'perfect' : timingError <= WINDOWS.great ? 'great' : 'good';
      counts[grade]++;
      judged++;
      accuracyPoints += grade === 'perfect' ? 1 : grade === 'great' ? .8 : .5;
      feedback = grade.toUpperCase();
      score += (grade === 'perfect' ? 300 : grade === 'great' ? 200 : 100) + Math.min(200, combo * 15);
      groove = Math.min(1, groove + (grade === 'perfect' ? .03 : .02));
      if (groove >= 1 && lives < 5) { lives++; groove = 0; showJudgment('LIFE UP', 'life'); }
      else showJudgment(feedback, grade, grade === 'perfect' ? '' : `${signed < 0 ? 'EARLY' : 'LATE'} ${Math.round(Math.abs(signed) * 1000)} ms`);
      if (combo >= 15) ctx.achieve(`${id}:combo`);
      receptor.flash = 1;
      fx.burst(receptor.group.position, COLS[lane], grade === 'perfect' ? 20 : 12, { speed: grade === 'perfect' ? 3.4 : 2.4 });
      Audio.sfx(grade === 'perfect' ? 'coin' : 'tick');
    } else {
      combo = 0;
      counts.offbeat++;
      feedback = 'OFF BEAT';
      showJudgment('OFF BEAT', 'off');
      Audio.sfx('blip', { vol: .2 });
    }
    refreshStats();
  }

  function scheduleMeasure() {
    const start = firstNote + measure * 4 * quarter;
    const stage = stageAt(start);
    const tier = Math.min(RHYTHMS.length - 1, stage - 1);
    const rhythms = RHYTHMS[tier];
    const rhythm = measure === 0 ? RHYTHMS[0][0] : rhythms[Math.floor(seeded(measure) * rhythms.length)];
    const shape = measure === 0 ? SHAPES[0] : SHAPES[Math.floor(seeded(measure + 99) * SHAPES.length)];
    for (const [i, offset] of rhythm.entries()) measureQueue.push({ time: start + offset * quarter, lane: shape[i % shape.length] });
    measure++;
  }

  function reset() {
    for (const n of notes) scene.remove(n.mesh);
    notes = []; measureQueue = []; measure = 0;
    score = 0; lives = 5; combo = 0; maxCombo = 0; shotsFired = 0; beat = 0;
    judged = 0; accuracyPoints = 0; groove = 0;
    for (const k in counts) counts[k] = 0;
    audioOrigin = null;
    over = false; paused = false; elapsed = 0; feedback = ''; feedbackUntil = 0;
    strikes.fill(-Infinity);
    for (const pad of pads.children) pad.classList.remove('is-struck');
    pads.hidden = false; judge.hidden = false;
    jWord.textContent = 'READY'; jWord.className = 'rj-word rj-ready'; jTiming.textContent = '';
    refreshStats();
    ctx.hud({ score, lives, level: 'COMBO x0' });
  }

  function drawWall(time, stage, downbeat) {
    const w = wallCanvas.width, h = wallCanvas.height;
    const grad = wall.createLinearGradient(0, 0, w, h);
    const hue = (time * 12 + stage * 40) % 360;
    grad.addColorStop(0, `hsl(${hue},55%,${10 + downbeat * 8}%)`);
    grad.addColorStop(1, `hsl(${(hue + 70) % 360},60%,${6 + downbeat * 6}%)`);
    wall.fillStyle = grad; wall.fillRect(0, 0, w, h);
    // Spectrum bars driven by beat phase
    const bars = 32;
    for (let i = 0; i < bars; i++) {
      const v = (.25 + .75 * Math.abs(Math.sin(time * 3.1 + i * .7 + Math.sin(i) * 2))) * (.45 + downbeat * .55);
      const bh = v * h * .55;
      wall.fillStyle = css(COLS[i % 4]);
      wall.globalAlpha = .55;
      wall.fillRect(i * w / bars + 3, h - bh, w / bars - 6, bh);
    }
    wall.globalAlpha = 1;
    // Ring pulse
    wall.strokeStyle = `rgba(255,255,255,${.15 + downbeat * .6})`;
    wall.lineWidth = 4;
    wall.beginPath(); wall.arc(w / 2, h * .42, 40 + downbeat * 30, 0, Math.PI * 2); wall.stroke();
    wall.font = 'bold 54px system-ui, sans-serif'; wall.textAlign = 'center';
    wall.fillStyle = '#f5f1ff';
    wall.fillText('RHYTHM BEATDOWN', w / 2, h * .2 + 20);
    wall.font = '600 22px system-ui, sans-serif'; wall.fillStyle = 'rgba(230,225,255,.8)';
    wall.fillText(`STAGE ${stage}  ·  ${combo} COMBO`, w / 2, h * .2 + 52);
    wallTexture.needsUpdate = true;
  }

  function animateDancer(dt, beatPos, downbeat) {
    if (!dancer) return;
    dancer.animator.update(dt);
    const sway = Math.sin(beatPos * Math.PI / 2);
    const bounce = Math.abs(Math.sin(beatPos * Math.PI));
    const lastStrike = Math.max(...strikes);
    const gesture = Math.max(0, 1 - (elapsed - lastStrike) * 6);
    const move = Math.floor(beatPos / 8) % 3; // change choreography every two measures
    dancer.root.position.x = sway * .22;
    dancer.root.position.y = .19 + bounce * .06;
    dancer.root.rotation.y = move === 2 ? Math.sin(beatPos * Math.PI / 4) * .5 : 0;
    dancer.arms.forEach((arm, i) => {
      if (!arm) return;
      arm.bone.quaternion.copy(arm.rest);
      const side = i ? 1 : -1;
      if (move === 0) arm.bone.rotateX(side * .3 * sway - gesture * .3);
      else if (move === 1) { arm.bone.rotateZ(side * (-.9 - .35 * Math.max(0, Math.sin(beatPos * Math.PI + i * Math.PI)))); }
      else arm.bone.rotateX(-.5 - .5 * Math.max(0, Math.sin(beatPos * Math.PI + i * Math.PI)));
    });
    dancer.fore.forEach((fore, i) => {
      if (!fore) return;
      fore.bone.quaternion.copy(fore.rest);
      fore.bone.rotateX(-.35 - .35 * Math.abs(Math.sin(beatPos * Math.PI + i)));
    });
    if (dancer.spine) { dancer.spine.bone.quaternion.copy(dancer.spine.rest); dancer.spine.bone.rotateZ(sway * .08); dancer.spine.bone.rotateX(downbeat * .06); }
    if (dancer.head) { dancer.head.bone.quaternion.copy(dancer.head.rest); dancer.head.bone.rotateX(bounce * .14 - .04); }
  }

  function update(dt) {
    if (paused || over) return;
    elapsed = songTime() ?? elapsed + dt;

    const stage = stageAt(elapsed);
    const aspect = innerWidth / innerHeight;
    if (fittedAspect !== aspect) {
      fittedAspect = aspect;
      camera.aspect = aspect;
      const narrowFit = Math.max(1, .9 / aspect);
      // Wider lens and a lower, more frontal angle so the stage, video wall
      // and performer sit in frame above the note highway.
      const wide = aspect >= .75;
      camera.fov = wide ? 58 : 46;
      camera.position.set(0, (wide ? 7.0 : 6.15) + (narrowFit - 1) * 1.75, (wide ? 8.7 : 7.4) + (narrowFit - 1) * 3.45);
      camera.lookAt(0, wide ? .6 : 0, wide ? -4.6 : -.35);
      camera.updateProjectionMatrix();
    }
    const beatPos = elapsed / quarter;
    const downbeat = Math.pow(1 - beatPos % 1, 6);
    const barAccent = Math.pow(1 - (beatPos / 4) % 1, 8);

    for (const [lane, r] of receptors.entries()) {
      r.scale = THREE.MathUtils.damp(r.scale, 1, 12, dt);
      r.ring.scale.setScalar(r.scale);
      r.flash = Math.max(0, r.flash - dt * 5);
      r.beamMat.opacity = r.flash * .45;
      r.disc.material.opacity = .15 + r.flash * .6 + (elapsed - strikes[lane] < .12 ? .25 : 0);
      laneFloors[lane].opacity = .05 + r.flash * .2 + downbeat * .03;
    }
    // Lighting rig follows the beat
    keySpot.intensity = 140 + 40 * downbeat;
    washSpot.color.setHex(COLS[Math.floor(beatPos / 4) % 4]);
    washSpot.intensity = 60 + 70 * barAccent;
    lip.material.color.setHex(COLS[Math.floor(beatPos) % 4]);
    for (const b of beams) {
      b.beam.rotation.z = Math.sin(elapsed * .7 + b.phase) * .5;
      b.beam.rotation.x = .25 + Math.cos(elapsed * .5 + b.phase) * .25;
      b.mat.opacity = .04 + downbeat * .08 + (stage >= 3 ? .03 : 0);
    }
    for (let r = 0; r < tileRows; r++) for (let c = 0; c < tileCols; c++) {
      const wave = Math.sin(c * .8 - beatPos * Math.PI + r * .6);
      const on = wave > .55 - downbeat * .4;
      tiles.setColorAt(r * tileCols + c, tileColor.setHex(on ? COLS[(c + Math.floor(beatPos)) % 4] : 0x111320).multiplyScalar(on ? .55 + downbeat * .45 : 1));
    }
    tiles.instanceColor.needsUpdate = true;
    wallClock += dt;
    if (wallClock > 1 / 30) { wallClock = 0; drawWall(elapsed, stage, downbeat); }
    animateDancer(dt, beatPos, downbeat);

    for (const [lane, pad] of Array.from(pads.children).entries()) {
      pad.classList.toggle('is-struck', elapsed - strikes[lane] < .16);
    }
    if (Input.pressed('fire')) {
      const a = Input.axis();
      const lane = a.x < -.3 ? 0 : a.x > .3 ? 3 : (a.y > .3 ? 2 : 1);
      triggerLane(lane);
    }

    // Spawn notes a full travel time ahead of their beat.
    while (!measureQueue.length || measureQueue[measureQueue.length - 1].time - travelTime <= elapsed + quarter * 4) {
      if (measureQueue.length > 64) break;
      scheduleMeasure();
    }
    while (measureQueue.length && measureQueue[0].time - travelTime <= elapsed) {
      const { time, lane } = measureQueue.shift();
      const m = new THREE.Mesh(noteGeometry, noteMaterials[lane]);
      const cap = new THREE.Mesh(capGeometry, capMaterial);
      cap.position.y = .1; m.add(cap);
      m.position.set(LANES[lane], .09, -8.5); scene.add(m);
      notes.push({ mesh: m, lane, time });
      beat++;
    }

    for (const n of notes) {
      n.mesh.position.z = 2.2 + (elapsed - n.time) / travelTime * 10.7;
      n.mesh.rotation.y = elapsed * 1.5;
    }
    // Beat lines scroll with the chart
    const firstLine = Math.floor(elapsed / quarter);
    beatLines.forEach((line, i) => {
      const lineBeat = firstLine + i;
      const z = 2.2 + (elapsed - lineBeat * quarter) / travelTime * 10.7;
      line.visible = z > -8.6 && z < 2.6;
      line.position.set(0, .01, z);
      line.material.opacity = lineBeat % 4 === 0 ? .75 : .28;
      line.scale.y = lineBeat % 4 === 0 ? 2 : 1;
    });
    while (notes.length && notes[0].time < elapsed - hitWindow) {
      scene.remove(notes.shift().mesh);
      combo = 0; lives--; feedback = 'MISS'; counts.miss++; judged++;
      groove = Math.max(0, groove - .15);
      feedbackUntil = elapsed + .55;
      showJudgment('MISS', 'miss');
      refreshStats();
      Audio.sfx('die');
      if (lives <= 0) {
        over = true; pads.hidden = true;
        const accuracy = judged ? accuracyPoints / judged : 0;
        const grade = accuracy >= .95 ? 'S' : accuracy >= .88 ? 'A' : accuracy >= .75 ? 'B' : accuracy >= .6 ? 'C' : 'D';
        showJudgment(`GRADE ${grade}`, 'grade', `${counts.perfect} PERFECT · ${counts.great} GREAT · ${counts.good} GOOD`);
        ctx.gameOver(score);
        return;
      }
    }

    fx.update(dt, camera);
    ctx.hud({ score, lives, level: `STAGE ${stage} · x${combo}${elapsed < feedbackUntil ? ' · ' + feedback : ''}` });
  }

  return {
    id, title: 'RHYTHM BEATDOWN', scene, camera,
    start() { Save.countPlay(id); ctx.achieve(`${id}:play`); reset(); },
    update, render() {},
    pause() { paused = true; pads.hidden = true; judge.hidden = true; },
    resume() { paused = false; pads.hidden = over; judge.hidden = false; },
    restart() { reset(); },
    dispose() {
      disposed = true;
      window.removeEventListener('keydown', onKey);
      pads.remove(); judge.remove();
      for (const note of notes) scene.remove(note.mesh);
      noteGeometry.dispose(); capGeometry.dispose(); capMaterial.dispose();
      noteMaterials.forEach(material => material.dispose());
      fx.dispose();
      disposeTree(scene);
    },
    qa() {
      return { id, score, lives, level: stageAt(elapsed), shotsFired, combo, maxCombo, feedback, counts: { ...counts },
        accuracy: judged ? accuracyPoints / judged : 1, groove,
        nextNote: notes[0]?.time, nextLane: notes[0]?.lane, bullets: 0, player: [0, 0, 2.2], elapsed };
    },
  };
}

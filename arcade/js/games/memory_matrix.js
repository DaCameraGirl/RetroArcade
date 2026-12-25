// MEMORY MATRIX: an original sequence-recall game on a grid of sapphire
// crystal tiles set in a champagne-gold frame. The board plays a sequence; the
// player repeats it. Each cleared round adds a step, and the grid grows from
// 3x3 to 4x4 to 5x5. A wrong tile costs a life; three lives per run.
import * as THREE from 'three';
import { Input } from '../core/input.js';
import { Audio } from '../core/audio.js';
import { Save } from '../core/save.js';
import { disposeTree } from '../core/assets.js';

const clamp = THREE.MathUtils.clamp;
// Every tile rests as the same sapphire glass; each lights in its own jewel tone.
const BASE = 0x16285a;
const PALETTE = [0x5b8cff, 0xe2c27c, 0x9cc4ec, 0xd696ae, 0x78c29c];

export function gridSizeForRound(round) { return round < 4 ? 3 : round < 8 ? 4 : 5; }
export function sequenceLengthForRound(round) { return 2 + round; }
export function scoreForStep(round, combo) { return 10 * round + 5 * Math.min(combo, 20); }

export function createMemoryMatrix(ctx) {
  const id = 'memory-matrix';
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x070d1f);
  scene.fog = new THREE.Fog(0x070d1f, 14, 30);
  const camera = new THREE.PerspectiveCamera(46, innerWidth / innerHeight, .1, 60);
  camera.position.set(0, 9.2, 6.4); camera.lookAt(0, 0, 0);

  scene.environment = ctx.renderer?.envMap || null;
  scene.environmentIntensity = .35;
  scene.add(new THREE.HemisphereLight(0x9fb6ff, 0x0a0f22, .55));
  const key = new THREE.DirectionalLight(0xfff1d6, 1.5); key.position.set(3, 9, 5); scene.add(key);
  const rim = new THREE.DirectionalLight(0x6f8fe8, .7); rim.position.set(-6, 4, -6); scene.add(rim);
  // Light that rises under whichever tile is lit.
  const tileLight = new THREE.PointLight(0xffffff, 0, 4.5, 2); tileLight.position.y = .9; scene.add(tileLight);

  const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.MeshStandardMaterial({ color: 0x0b1430, roughness: .55, metalness: .2, envMapIntensity: .25 }));
  floor.rotation.x = -Math.PI / 2; floor.position.y = -.05; scene.add(floor);
  const frameMat = new THREE.MeshStandardMaterial({ color: 0xe0c27e, metalness: 1, roughness: .22, emissive: 0x3a2a0c, emissiveIntensity: .35 });
  const frame = new THREE.Mesh(new THREE.BoxGeometry(8.6, .18, 8.6), new THREE.MeshStandardMaterial({ color: 0x111b3d, metalness: .5, roughness: .4 }));
  frame.position.y = .02; scene.add(frame);
  for (const [w, d, x, z] of [[8.8, .14, 0, 4.35], [8.8, .14, 0, -4.35], [.14, 8.8, 4.35, 0], [.14, 8.8, -4.35, 0]]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(w, .3, d), frameMat); rail.position.set(x, .12, z); scene.add(rail);
  }

  // Rounded-corner tile with a champagne inlay ring.
  const shape = new THREE.Shape(); { const r = .12, h = .5; shape.moveTo(-h + r, -h); shape.lineTo(h - r, -h); shape.quadraticCurveTo(h, -h, h, -h + r); shape.lineTo(h, h - r); shape.quadraticCurveTo(h, h, h - r, h); shape.lineTo(-h + r, h); shape.quadraticCurveTo(-h, h, -h, h - r); shape.lineTo(-h, -h + r); shape.quadraticCurveTo(-h, -h, -h + r, -h); }
  const tileGeo = new THREE.ExtrudeGeometry(shape, { depth: .16, bevelEnabled: true, bevelThickness: .04, bevelSize: .04, bevelSegments: 2, curveSegments: 6 });
  tileGeo.rotateX(-Math.PI / 2); tileGeo.translate(0, -.08, 0);
  const inlayGeo = new THREE.RingGeometry(.3, .33, 4, 1, Math.PI / 4); inlayGeo.rotateX(-Math.PI / 2);
  const inlayMat = new THREE.MeshStandardMaterial({ color: 0xe0c27e, metalness: 1, roughness: .3, emissive: 0x2a1e08, emissiveIntensity: .5 });
  // Short-lived sparks for a cleared round.
  const sparkGeo = new THREE.OctahedronGeometry(.06);
  const sparkMat = new THREE.MeshBasicMaterial({ color: 0xf2dc9e, transparent: true });
  const sparks = [];
  function burst(x, z, n = 18) {
    for (let k = 0; k < n; k++) {
      const m = new THREE.Mesh(sparkGeo, sparkMat); m.position.set(x, .5, z);
      const a = Math.random() * Math.PI * 2, s = 1.5 + Math.random() * 2.5;
      sparks.push({ m, v: new THREE.Vector3(Math.cos(a) * s, 2 + Math.random() * 2.5, Math.sin(a) * s), life: .9 }); scene.add(m);
    }
  }
  let shake = 0, wrongTile = -1;
  const board = new THREE.Group(); scene.add(board);
  let tiles = [];
  const cursorMat = new THREE.MeshBasicMaterial({ color: 0xfff4d6, transparent: true, opacity: .55 });
  const cursor = new THREE.Mesh(new THREE.RingGeometry(.5, .6, 4, 1, Math.PI / 4), cursorMat);
  cursor.rotation.x = -Math.PI / 2; scene.add(cursor);

  let state = 'ready', score = 0, lives = 3, round = 1, combo = 0, size = 3;
  let sequence = [], inputIdx = 0, showIdx = 0, showClock = 0, phase = 'show', cx = 1, cz = 1, moveClock = 0;
  let mistakes = 0, steps = 0, disposed = false, best = 0;
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();

  function speed() { const d = Save.settings?.difficulty; return d === 'easy' ? 1.3 : d === 'hard' ? .75 : 1; }

  function buildBoard() {
    for (const t of tiles) { board.remove(t.mesh); t.mesh.material.dispose(); }
    tiles = [];
    size = gridSizeForRound(round);
    const span = 7.2, cell = span / size, w = cell * .86;
    for (let z = 0; z < size; z++) for (let x = 0; x < size; x++) {
      const color = PALETTE[(x + z * 2) % PALETTE.length];
      const mat = new THREE.MeshStandardMaterial({ color: BASE, roughness: .14, metalness: .35, emissive: color, emissiveIntensity: .03 });
      const mesh = new THREE.Mesh(tileGeo, mat);
      mesh.scale.set(w, 1, w);
      const inlay = new THREE.Mesh(inlayGeo, inlayMat); inlay.position.y = .125; inlay.raycast = () => {}; mesh.add(inlay);
      mesh.position.set(-span / 2 + cell * (x + .5), .24, -span / 2 + cell * (z + .5));
      mesh.userData.idx = tiles.length;
      board.add(mesh);
      tiles.push({ mesh, glow: 0, x, z, color: new THREE.Color(color) });
    }
    cx = clamp(cx, 0, size - 1); cz = clamp(cz, 0, size - 1);
    cursor.scale.setScalar(w);
  }

  function newRound() {
    buildBoard();
    const len = sequenceLengthForRound(round);
    // Extend the previous pattern when the grid did not change size so recall builds on itself.
    if (sequence.length && sequence.every(i => i < tiles.length) && sequence.length < len) {
      while (sequence.length < len) sequence.push(Math.floor(Math.random() * tiles.length));
    } else {
      sequence = Array.from({ length: len }, () => Math.floor(Math.random() * tiles.length));
    }
    phase = 'show'; showIdx = 0; showClock = .9 * speed(); inputIdx = 0;
  }

  function flash(i, strength = 1) { if (tiles[i]) tiles[i].glow = strength; }

  function choose(i) {
    if (phase !== 'input' || i == null) return;
    flash(i);
    if (i === sequence[inputIdx]) {
      inputIdx++; combo++; steps++;
      score += scoreForStep(round, combo);
      Audio.sfx('blip', { rate: 1 + (i % 5) * .12, vol: .6 });
      if (inputIdx >= sequence.length) {
        Audio.sfx('levelup', { vol: .6 });
        if (round === 5) ctx.achieve(`${id}:recall`);
        round++; phase = 'pause'; showClock = 1.1;
        const last = tiles[i]; if (last) burst(last.mesh.position.x, last.mesh.position.z, 26);
      }
    } else {
      mistakes++; lives--; combo = 0;
      Audio.sfx('denied', { vol: .7 });
      flash(sequence[inputIdx], 1.4); wrongTile = i; shake = .35;
      if (lives <= 0) { state = 'over'; phase = 'done'; best = Math.max(best, score); ctx.gameOver(score); return; }
      phase = 'replay'; showClock = 1.2;
    }
    if (score >= 4000) ctx.achieve(`${id}:score`);
  }

  function pickTileFromPointer() {
    camera.updateMatrixWorld();
    ray.setFromCamera(ndc.set(Input.pointer.ndcX, Input.pointer.ndcY), camera);
    const hit = ray.intersectObjects(board.children, false)[0];
    return hit ? hit.object.userData.idx : null;
  }

  function hud() {
    const status = phase === 'show' ? 'WATCH' : phase === 'input' ? `REPEAT ${inputIdx}/${sequence.length}` : phase === 'replay' ? 'TRY AGAIN' : 'NICE';
    ctx.hud({ score, hi: Save.hi(id), level: `ROUND ${round} · ${size}×${size} · ${status}`, lives: '♥'.repeat(Math.max(0, lives)), title: 'MEMORY MATRIX' });
  }

  function update(dt) {
    if (disposed) return;
    dt = Math.min(dt, .05);
    const base = new THREE.Color(BASE), red = new THREE.Color(0xc0485a);
    let brightest = null;
    tiles.forEach((t, k) => {
      t.glow = Math.max(0, t.glow - dt * 2.6);
      const g = Math.min(1, t.glow);
      t.mesh.material.color.copy(base).lerp(k === wrongTile && g > 0 ? red : t.color, g * .85);
      t.mesh.material.emissive.copy(k === wrongTile && g > 0 ? red : t.color);
      t.mesh.material.emissiveIntensity = .03 + t.glow * 1.4;
      t.mesh.position.y = .24 + t.glow * .1;
      if (!brightest || t.glow > brightest.glow) brightest = t;
    });
    if (brightest && brightest.glow > .02) { tileLight.position.x = brightest.mesh.position.x; tileLight.position.z = brightest.mesh.position.z; tileLight.color.copy(brightest.mesh.material.emissive); }
    tileLight.intensity = brightest ? brightest.glow * 6 : 0;
    if (wrongTile >= 0 && !(tiles[wrongTile]?.glow > 0)) wrongTile = -1;
    for (let k = sparks.length - 1; k >= 0; k--) {
      const s = sparks[k]; s.life -= dt; s.v.y -= 9 * dt; s.m.position.addScaledVector(s.v, dt); s.m.rotation.y += dt * 6;
      if (s.life <= 0) { scene.remove(s.m); sparks.splice(k, 1); }
    }
    sparkMat.opacity = .9;
    shake = Math.max(0, shake - dt);
    camera.position.x = shake ? Math.sin(performance.now() * .06) * shake * .25 : 0;
    camera.lookAt(0, 0, 0);
    // Cursor breathes so the selection reads on every tile colour.
    cursorMat.opacity = .45 + Math.sin(performance.now() * .006) * .2;
    if (state !== 'playing') { hud(); return; }

    if (phase === 'show' || phase === 'replay') {
      showClock -= dt;
      if (showClock <= 0) {
        if (phase === 'replay') { phase = 'show'; showIdx = 0; showClock = .5; }
        else if (showIdx < sequence.length) {
          flash(sequence[showIdx]); Audio.sfx('tick', { rate: 1 + (sequence[showIdx] % 5) * .12, vol: .5 });
          showIdx++; showClock = .62 * speed();
        } else { phase = 'input'; inputIdx = 0; }
      }
    } else if (phase === 'pause') {
      showClock -= dt; if (showClock <= 0) newRound();
    } else if (phase === 'input') {
      const a = Input.axis();
      moveClock -= dt;
      if (moveClock <= 0 && (Math.abs(a.x) > .4 || Math.abs(a.y) > .4)) {
        if (Math.abs(a.x) > .4) cx = clamp(cx + Math.sign(a.x), 0, size - 1);
        if (Math.abs(a.y) > .4) cz = clamp(cz - Math.sign(a.y), 0, size - 1);
        moveClock = .16;
      }
      if (Math.abs(a.x) < .2 && Math.abs(a.y) < .2) moveClock = 0;
      if (Input.pointer.clicked) {
        const i = pickTileFromPointer();
        if (i != null) { cx = tiles[i].x; cz = tiles[i].z; choose(i); }
      } else if (Input.pressed('fire')) choose(cz * size + cx);
    }
    const sel = tiles[cz * size + cx];
    cursor.visible = phase === 'input' && !!sel;
    if (sel) cursor.position.set(sel.mesh.position.x, .5, sel.mesh.position.z);
    hud();
  }

  function reset() { score = 0; lives = 3; round = 1; combo = 0; mistakes = 0; steps = 0; sequence = []; state = 'playing'; newRound(); }

  buildBoard();
  return { id, title: 'MEMORY MATRIX', scene, camera,
    start() { Save.countPlay(id); ctx.achieve(`${id}:play`); reset(); },
    update, render() {}, pause() { if (state === 'playing') state = 'paused'; }, resume() { if (state === 'paused') state = 'playing'; },
    restart: reset,
    dispose() { disposed = true; for (const t of tiles) t.mesh.material.dispose(); tileGeo.dispose(); inlayGeo.dispose(); inlayMat.dispose(); sparkGeo.dispose(); sparkMat.dispose(); cursorMat.dispose(); disposeTree(scene); },
    qa() { return { id, score, lives, level: round, state, phase, size, sequence: [...sequence], inputIdx, mistakes, steps, cursor: [cx, cz] }; },
    qaChoose(i) { choose(i); },
  };
}

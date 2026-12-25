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
const PALETTE = [0x4f7df3, 0xd8bd72, 0x8fb3d9, 0xc48b9f, 0x6fae8c];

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

  scene.add(new THREE.HemisphereLight(0x9fb6ff, 0x0a0f22, .7));
  const key = new THREE.DirectionalLight(0xfff1d6, 1.4); key.position.set(3, 9, 5); scene.add(key);

  const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.MeshStandardMaterial({ color: 0x0b1430, roughness: .35, metalness: .4 }));
  floor.rotation.x = -Math.PI / 2; floor.position.y = -.05; scene.add(floor);
  const frameMat = new THREE.MeshStandardMaterial({ color: 0xd8bd72, metalness: .9, roughness: .28 });
  const frame = new THREE.Mesh(new THREE.BoxGeometry(8.6, .18, 8.6), new THREE.MeshStandardMaterial({ color: 0x111b3d, metalness: .5, roughness: .4 }));
  frame.position.y = .02; scene.add(frame);
  for (const [w, d, x, z] of [[8.8, .14, 0, 4.35], [8.8, .14, 0, -4.35], [.14, 8.8, 4.35, 0], [.14, 8.8, -4.35, 0]]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(w, .3, d), frameMat); rail.position.set(x, .12, z); scene.add(rail);
  }

  const tileGeo = new THREE.BoxGeometry(1, .22, 1);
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
      const mat = new THREE.MeshStandardMaterial({ color, roughness: .18, metalness: .25, emissive: color, emissiveIntensity: .05, transparent: true, opacity: .92 });
      const mesh = new THREE.Mesh(tileGeo, mat);
      mesh.scale.set(w, 1, w);
      mesh.position.set(-span / 2 + cell * (x + .5), .24, -span / 2 + cell * (z + .5));
      mesh.userData.idx = tiles.length;
      board.add(mesh);
      tiles.push({ mesh, glow: 0, x, z });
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
      }
    } else {
      mistakes++; lives--; combo = 0;
      Audio.sfx('denied', { vol: .7 });
      flash(sequence[inputIdx], 1.4);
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
    for (const t of tiles) {
      t.glow = Math.max(0, t.glow - dt * 2.6);
      t.mesh.material.emissiveIntensity = .05 + t.glow * 1.6;
      t.mesh.position.y = .24 + t.glow * .12;
    }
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
    dispose() { disposed = true; for (const t of tiles) t.mesh.material.dispose(); tileGeo.dispose(); cursorMat.dispose(); disposeTree(scene); },
    qa() { return { id, score, lives, level: round, state, phase, size, sequence: [...sequence], inputIdx, mistakes, steps, cursor: [cx, cz] }; },
    qaChoose(i) { choose(i); },
  };
}

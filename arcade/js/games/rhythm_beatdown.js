import * as THREE from 'three';
import { Input, isTouch } from '../core/input.js';
import { Audio, TRACKS } from '../core/audio.js';
import { Save } from '../core/save.js';
import { Fx } from '../core/fx.js';
import { disposeTree } from '../core/assets.js';

export function createRhythmBeatdown(ctx) {
  const id = 'rhythm-beatdown';
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#231e1a');
  scene.add(new THREE.HemisphereLight(0xffe7c7, 0x574348, 1.65));

  const camera = new THREE.PerspectiveCamera(46, 1, .1, 60);
  camera.userData.customFit = true;
  let fittedAspect = 0;
  camera.position.set(0, 4.4, 5.2);
  camera.lookAt(0, 0, -2.0);

  const LANES = [-1.8, -.6, .6, 1.8];
  const COLS = [0x72afbc, 0xd68b89, 0xe8bd72, 0x8cb684];
  const deck = new THREE.Mesh(new THREE.BoxGeometry(5.2, .16, 12), new THREE.MeshStandardMaterial({ color: 0x38312f, roughness: .57 }));
  deck.position.set(0, -.08, -2.5); scene.add(deck);
  const stripMat = new THREE.MeshStandardMaterial({ color: 0x806c5e, metalness: .45, roughness: .55 });
  for (const x of [-2.48, -1.2, 0, 1.2, 2.48]) {
    const strip = new THREE.Mesh(new THREE.BoxGeometry(.022, .014, 11.65), stripMat);
    strip.position.set(x, .012, -2.55); scene.add(strip);
  }

  const receptors = LANES.map((lx, i) => {
    const r = new THREE.Mesh(new THREE.RingGeometry(.28, .38, 20), new THREE.MeshBasicMaterial({ color: COLS[i], side: THREE.DoubleSide, toneMapped: false }));
    r.rotation.x = -Math.PI / 2; r.position.set(lx, .02, 2.2); scene.add(r);
    return r;
  });

  const fx = new Fx(scene, ctx.renderer.preset.particles, 240);
  const noteGeometry = new THREE.CylinderGeometry(.3, .3, .14, 20);
  const noteMaterials = COLS.map(color => new THREE.MeshBasicMaterial({ color, toneMapped: false }));
  const chart = [0, 2, 1, 3, 2, 0, 3, 1, 0, 1, 2, 3, 1, 3, 2, 0];
  const track = 'g-rhythm';
  const quarter = 60 / TRACKS.find(song => song.id === track).bpm;
  const travelTime = 4 * quarter;
  const hitWindow = .14;
  let notes = [], score = 0, lives = 5, combo = 0, shotsFired = 0, beat = 0, nextBeat = 0;
  let paused = false, over = false, elapsed = 0, feedback = '', audioOrigin = null;

  const pads = document.createElement('div');
  pads.className = 'rhythm-pads';
  pads.setAttribute('aria-label', 'Rhythm lanes');
  for (const [lane, key] of ['A', 'S', 'D', 'F'].entries()) {
    const pad = document.createElement('button');
    pad.textContent = key;
    pad.style.setProperty('--lane', '#' + COLS[lane].toString(16).padStart(6, '0'));
    pad.setAttribute('aria-label', `Play lane ${lane + 1}`);
    pad.addEventListener('pointerdown', e => {
      e.preventDefault();
      triggerLane(lane);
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

  const keyLanes = { KeyA: 0, ArrowLeft: 0, KeyS: 1, ArrowDown: 1, KeyD: 2, ArrowUp: 2, KeyF: 3, ArrowRight: 3 };
  const onKey = e => {
    if (!e.repeat && e.code in keyLanes && !e.target?.closest?.('button, input, textarea, select')) {
      triggerLane(keyLanes[e.code]);
    }
  };
  window.addEventListener('keydown', onKey);

  function triggerLane(lane) {
    if (paused || over) return;
    shotsFired++;
    receptors[lane].scale.setScalar(1.35);
    const now = songTime() ?? elapsed;
    const hit = notes.find(n => n.lane === lane && Math.abs(n.time - now) <= hitWindow);
    if (hit) {
      scene.remove(hit.mesh);
      notes.splice(notes.indexOf(hit), 1);
      combo++;
      const perfect = Math.abs(hit.time - now) <= .065;
      feedback = perfect ? 'PERFECT' : 'GOOD';
      score += (perfect ? 150 : 100) + Math.min(200, combo * 15);
      if (combo >= 15) ctx.achieve(`${id}:combo`);
      fx.burst(receptors[lane].position, COLS[lane], 12);
      Audio.sfx('coin');
    } else {
      combo = 0;
      feedback = 'OFF BEAT';
      Audio.sfx('blip', { vol: .2 });
    }
  }

  function reset() {
    for (const n of notes) scene.remove(n.mesh);
    notes = [];
    score = 0; lives = 5; combo = 0; shotsFired = 0; beat = 0; nextBeat = 5 * quarter;
    audioOrigin = null;
    over = false; paused = false; elapsed = 0; feedback = '';
    pads.hidden = false;
    ctx.hud({ score, lives, level: 'COMBO x0' });
  }

  function update(dt) {
    if (paused || over) return;
    elapsed = songTime() ?? elapsed + dt;

    const stage = 1 + Math.floor(elapsed / 16);
    const portrait = innerWidth < innerHeight;
    const aspect = innerWidth / innerHeight;
    if (fittedAspect !== aspect) {
      fittedAspect = aspect;
      camera.aspect = aspect;
      camera.position.set(0, portrait ? 7.8 : 4.4, portrait ? 10.6 : 5.2);
      camera.lookAt(0, 0, -2);
      camera.updateProjectionMatrix();
    }
    receptors.forEach(r => r.scale.setScalar(THREE.MathUtils.damp(r.scale.x, 1, 12, dt)));
    if (Input.pressed('fire')) {
      const a = Input.axis();
      const lane = a.x < -.3 ? 0 : a.x > .3 ? 3 : (a.y > .3 ? 2 : 1);
      triggerLane(lane);
    }

    while (nextBeat - travelTime <= elapsed) {
      const lane = chart[beat++ % chart.length];
      const m = new THREE.Mesh(noteGeometry, noteMaterials[lane]);
      m.position.set(LANES[lane], .08, -8.5); scene.add(m);
      notes.push({ mesh: m, lane, time: nextBeat });
      const subdivision = stage >= 3 ? 2 : stage === 2 ? 4 : Infinity;
      nextBeat += beat % subdivision === 0 ? quarter / 2 : quarter;
    }

    for (const n of notes) {
      n.mesh.position.z = 2.2 + (elapsed - n.time) / travelTime * 10.7;
    }
    while (notes.length && notes[0].time < elapsed - hitWindow) {
      scene.remove(notes.shift().mesh);
      combo = 0; lives--; feedback = 'MISS';
      Audio.sfx('die');
      if (lives <= 0) { over = true; pads.hidden = true; ctx.gameOver(score); return; }
    }

    fx.update(dt, camera);
    ctx.hud({ score, lives, level: `STAGE ${stage} · x${combo}${feedback ? ' · ' + feedback : ''}` });
  }

  return {
    id, title: 'RHYTHM BEATDOWN', scene, camera,
    start() { Save.countPlay(id); ctx.achieve(`${id}:play`); reset(); },
    update, render() {},
    pause() { paused = true; pads.hidden = true; }, resume() { paused = false; pads.hidden = over; }, restart() { reset(); },
    dispose() {
      window.removeEventListener('keydown', onKey);
      pads.remove();
      for (const note of notes) scene.remove(note.mesh);
      noteGeometry.dispose();
      noteMaterials.forEach(material => material.dispose());
      fx.dispose();
      disposeTree(scene);
    },
    qa() { return { id, score, lives, level: 1 + Math.floor(elapsed / 16), shotsFired, combo, feedback, nextNote: notes[0]?.time, bullets: 0, player: [0, 0, 2.2], elapsed }; },
  };
}

import * as THREE from 'three';
import { Input, isTouch } from '../core/input.js';
import { Audio, TRACKS } from '../core/audio.js';
import { Save } from '../core/save.js';
import { Fx } from '../core/fx.js';
import { canvasTexture, disposeTree, pbr } from '../core/assets.js';
import { loadCustomAvatar } from '../lobby/avatar.js';

function buildTheater(scene) {
  const timber = pbr('wood', { color: 0x89664b, repeat: 4, roughness: .58, normalScale: .55 });
  const bronze = new THREE.MeshStandardMaterial({ color: 0xad8350, metalness: .65, roughness: .39 });
  const velvet = new THREE.MeshStandardMaterial({ color: 0x632d25, roughness: .92, side: THREE.DoubleSide });
  function place(geometry, material, x, y, z) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    scene.add(mesh);
    return mesh;
  }
  place(new THREE.PlaneGeometry(23, 29), timber, 0, -.24, 0).rotation.x = -Math.PI / 2;
  place(new THREE.BoxGeometry(15, .3, 5.3), timber, 0, .04, -11.24);
  place(new THREE.BoxGeometry(15, .045, .085), bronze, 0, .19, -8.59);
  for (const side of [-1, 1]) {
    const curtain = new THREE.PlaneGeometry(6.3, 4.9, 94, 10);
    const vertices = curtain.getAttribute('position');
    for (let i = 0; i < vertices.count; i++) {
      const x = vertices.getX(i), y = vertices.getY(i);
      const pleat = Math.cos(x * 13) * .16 + Math.cos(x * 5) * .025;
      vertices.setXYZ(i, x + side * (.08 * y * y - .11 * y), y + Math.cos(x * 13) * .032, pleat);
    }
    curtain.computeVertexNormals();
    place(curtain, velvet, side * 3.15, 2.65, -13.55);
    place(new THREE.CylinderGeometry(.20, .24, 4.9, 22), timber, side * 6.55, 2.60, -12.6);
    for (const y of [.28, .44, 4.91]) place(new THREE.CylinderGeometry(.29, .31, .084, 24), bronze, side * 6.55, y, -12.6);
    const light = new THREE.SpotLight(0xffcc94, 122, 23, Math.PI / 5.5, .65);
    light.position.set(side * 3.4, 6.8, -6);
    light.target.position.set(side * 1.7, 1.05, -11.7);
    scene.add(light, light.target);
  }
  const footlight = new THREE.SpotLight(0xffd6a4, 116, 19, Math.PI / 5.8, .65);
  footlight.position.set(0, 6.8, -6.2);
  footlight.target.position.set(0, .5, -10.8);
  scene.add(footlight, footlight.target);
  const sign = canvasTexture(768, 112, (g, w, h) => {
    g.fillStyle = '#30251f';
    g.fillRect(0, 0, w, h);
    g.strokeStyle = '#ab8b60';
    g.strokeRect(9, 9, w - 18, h - 18);
    g.font = '45px Georgia';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = '#ead8b9';
    g.fillText('RHYTHM BEATDOWN', w / 2, h / 2);
  });
  place(new THREE.PlaneGeometry(3.9, .57), new THREE.MeshStandardMaterial({ map: sign }), 0, 4.15, -13.18);
  return footlight;
}

export function createRhythmBeatdown(ctx) {
  const id = 'rhythm-beatdown';
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#231e1a');
  scene.add(new THREE.HemisphereLight(0xffe7c7, 0x574348, 1.65));
  const footlight = buildTheater(scene);
  let dancer, disposed = false;
  loadCustomAvatar(Save.settings.avatar).then(avatar => {
    if (disposed) return;
    const arm = (female, male) => avatar.root.getObjectByName(female) || avatar.root.getObjectByName(male);
    const arms = [arm('LeftArm', 'UpperArm.L'), arm('RightArm', 'UpperArm.R')]
      .map(bone => bone && { bone, rest: bone.quaternion.clone() });
    dancer = { ...avatar, arms };
    avatar.root.position.set(0, .19, -10.8);
    avatar.root.name = 'Rhythm performer';
    scene.add(avatar.root);
  }).catch(error => console.warn('Rhythm performer unavailable', error));

  const camera = new THREE.PerspectiveCamera(46, 1, .1, 60);
  camera.userData.customFit = true;
  let fittedAspect = 0;
  camera.position.set(0, 6.15, 7.4);
  camera.lookAt(0, 0, -2.0);

  const LANES = [-1.8, -.6, .6, 1.8];
  const COLS = [0x72afbc, 0xd68b89, 0xe8bd72, 0x8cb684];
  const deck = new THREE.Mesh(new THREE.BoxGeometry(5.2, .28, 12), pbr('wood', { color: 0x9d7857, repeat: 3, roughness: .51 }));
  deck.position.set(0, -.14, -2.5); scene.add(deck);
  const stripMat = new THREE.MeshStandardMaterial({ color: 0xc29a60, metalness: .55, roughness: .43 });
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
  const stageLength = quarter * 32;
  const travelTime = 4 * quarter;
  const hitWindow = .14;
  let notes = [], score = 0, lives = 5, combo = 0, shotsFired = 0, beat = 0, nextBeat = 0;
  let paused = false, over = false, elapsed = 0, feedback = '', feedbackUntil = 0, audioOrigin = null;
  const strikes = [-Infinity, -Infinity, -Infinity, -Infinity];
  const stageAt = time => 1 + Math.floor(time / stageLength);

  const pads = document.createElement('div');
  pads.className = 'rhythm-pads';
  pads.setAttribute('aria-label', 'Rhythm lanes');
  for (const [lane, key] of ['A', 'S', 'D', 'F'].entries()) {
    const pad = document.createElement('button');
    pad.textContent = key;
    pad.style.setProperty('--lane', '#' + COLS[lane].toString(16).padStart(6, '0'));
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

  const keyLanes = { KeyA: 0, ArrowLeft: 0, KeyS: 1, ArrowDown: 1, KeyD: 2, ArrowUp: 2, KeyF: 3, ArrowRight: 3 };
  const onKey = e => {
    if (paused || over || e.repeat || !(e.code in keyLanes)) return;
    if (e.target?.closest?.('button, input, textarea, select') && !pads.contains(e.target)) return;
    e.preventDefault();
    triggerLane(keyLanes[e.code]);
  };
  window.addEventListener('keydown', onKey);

  function triggerLane(lane) {
    if (paused || over) return;
    shotsFired++;
    receptors[lane].scale.setScalar(1.35);
    const now = songTime() ?? elapsed;
    strikes[lane] = now;
    feedbackUntil = now + .55;
    let hit = null;
    let timingError = hitWindow;
    for (const note of notes) {
      const error = Math.abs(note.time - now);
      if (note.lane === lane && error <= timingError) {
        hit = note;
        timingError = error;
      }
    }
    if (hit) {
      scene.remove(hit.mesh);
      notes.splice(notes.indexOf(hit), 1);
      combo++;
      const perfect = timingError <= .065;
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
    over = false; paused = false; elapsed = 0; feedback = ''; feedbackUntil = 0;
    strikes.fill(-Infinity);
    for (const pad of pads.children) pad.classList.remove('is-struck');
    pads.hidden = false;
    ctx.hud({ score, lives, level: 'COMBO x0' });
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
      camera.position.set(0, 6.15 + (narrowFit - 1) * 1.75, 7.4 + (narrowFit - 1) * 3.45);
      camera.lookAt(0, 0, aspect < .75 ? -.35 : -2);
      camera.updateProjectionMatrix();
    }
    receptors.forEach(r => r.scale.setScalar(THREE.MathUtils.damp(r.scale.x, 1, 12, dt)));
    const measure = elapsed / quarter;
    const downbeat = Math.pow(1 - measure % 1, 6);
    footlight.intensity = 106 + 20 * downbeat;
    if (dancer) {
      const sway = Math.sin(measure * Math.PI / 2);
      const gesture = Math.max(0, 1 - (elapsed - Math.max(...strikes)) * 7);
      dancer.animator.update(dt);
      dancer.root.position.x = sway * .16;
      dancer.root.rotation.z = sway * .04;
      dancer.arms.forEach((arm, index) => {
        if (!arm) return;
        arm.bone.quaternion.copy(arm.rest);
        arm.bone.rotateX((index ? .23 : -.23) * sway - gesture * .21);
      });
    }
    for (const [lane, pad] of Array.from(pads.children).entries()) {
      pad.classList.toggle('is-struck', elapsed - strikes[lane] < .16);
    }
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
      const noteStage = stageAt(nextBeat);
      const subdivision = noteStage >= 3 ? 2 : noteStage === 2 ? 4 : Infinity;
      nextBeat += beat % subdivision === 0 ? quarter / 2 : quarter;
    }

    for (const n of notes) {
      n.mesh.position.z = 2.2 + (elapsed - n.time) / travelTime * 10.7;
    }
    while (notes.length && notes[0].time < elapsed - hitWindow) {
      scene.remove(notes.shift().mesh);
      combo = 0; lives--; feedback = 'MISS';
      feedbackUntil = elapsed + .55;
      Audio.sfx('die');
      if (lives <= 0) { over = true; pads.hidden = true; ctx.gameOver(score); return; }
    }

    fx.update(dt, camera);
    ctx.hud({ score, lives, level: `STAGE ${stage} · x${combo}${elapsed < feedbackUntil ? ' · ' + feedback : ''}` });
  }

  return {
    id, title: 'RHYTHM BEATDOWN', scene, camera,
    start() { Save.countPlay(id); ctx.achieve(`${id}:play`); reset(); },
    update, render() {},
    pause() { paused = true; pads.hidden = true; }, resume() { paused = false; pads.hidden = over; }, restart() { reset(); },
    dispose() {
      disposed = true;
      window.removeEventListener('keydown', onKey);
      pads.remove();
      for (const note of notes) scene.remove(note.mesh);
      noteGeometry.dispose();
      noteMaterials.forEach(material => material.dispose());
      fx.dispose();
      disposeTree(scene);
    },
    qa() { return { id, score, lives, level: stageAt(elapsed), shotsFired, combo, feedback, nextNote: notes[0]?.time, nextLane: notes[0]?.lane, bullets: 0, player: [0, 0, 2.2], elapsed }; },
  };
}

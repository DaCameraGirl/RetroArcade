import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { Input } from '../core/input.js';
import { Audio } from '../core/audio.js';
import { Save } from '../core/save.js';
import { Fx } from '../core/fx.js';
import { pbr, canvasTexture, disposeTree } from '../core/assets.js';

const clamp = THREE.MathUtils.clamp;

export function createTargetGallery(ctx) {
  const id = 'target-gallery';
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#141d30');
  scene.add(new THREE.HemisphereLight(0xe1edff, 0x425766, 2));
  const key = new THREE.DirectionalLight(0xfff2dc, 1.9);
  key.position.set(-3, 6, 4);
  scene.add(key);

  const camera = new THREE.PerspectiveCamera(44, innerWidth / innerHeight, .1, 60);
  camera.userData.customFit = true;
  function fit(width = innerWidth, height = innerHeight) {
    camera.aspect = width / height;
    const safeWidth = 3.97 / (.87 * Math.tan(THREE.MathUtils.degToRad(camera.fov * .5)) * camera.aspect);
    camera.position.set(0, 2.2, Math.max(6.4, safeWidth - 2.95));
    camera.lookAt(0, 1.77, -4.3);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  }
  fit();
  const removeResizeListener = ctx.renderer.onResize?.(fit);

  const steel = pbr('brushed', { color: 0x77879b, metal: true, roughness: .38 });
  const graphite = new THREE.MeshStandardMaterial({ color: 0x222d3f, roughness: .43, metalness: .34 });
  const ceramic = new THREE.MeshStandardMaterial({ color: 0xbccedf, roughness: .36, metalness: .20 });
  const blue = new THREE.MeshStandardMaterial({ color: 0x3388bd, emissive: 0x14496e, emissiveIntensity: .56, roughness: .31, metalness: .38 });
  const gold = new THREE.MeshStandardMaterial({ color: 0xf3ba62, emissive: 0x81591a, emissiveIntensity: .48, roughness: .30, metalness: .52 });
  const violet = new THREE.MeshStandardMaterial({ color: 0x8878bd, emissive: 0x403466, emissiveIntensity: .48, roughness: .30, metalness: .40 });
  const light = new THREE.MeshBasicMaterial({ color: '#ccedff' });
  const lamp = new THREE.MeshBasicMaterial({ color: '#a2bad9' });
  function panel(parent, dimensions, position, material, bevel = .018) {
    const mesh = new THREE.Mesh(new RoundedBoxGeometry(...dimensions, 2, bevel), material);
    mesh.position.set(...position);
    parent.add(mesh);
    return mesh;
  }

  const floor = new THREE.Mesh(new THREE.BoxGeometry(11, .20, 26), pbr('bricks', { color: 0x536478, repeat: 5, roughness: .85 }));
  floor.position.set(0, -.12, 2);
  scene.add(floor);
  panel(scene, [9.3, 5.3, .24], [0, 2.63, -6.30], graphite);
  for (const sign of [-1, 1]) {
    panel(scene, [.24, 5.1, 24], [sign * 4.61, 2.55, 3.2], graphite);
    panel(scene, [.07, .055, 20], [sign * 4.46, 3.17, 2.1], lamp);
  }
  for (let column = 0; column < 9; column++) {
    const x = (column - 4) * 1.015;
    panel(scene, [.94, 3.48, .08], [x, 2.06, -6.1], column % 2 ? steel : graphite);
    panel(scene, [.035, 3.35, .12], [x + .48, 2.06, -6.01], lamp);
  }
  const occluders = [];
  for (const [index, z] of [-2.94, -3.96, -5.27].entries()) {
    occluders.push(panel(scene, [8.22, .15, .46], [0, .32 + index * .23, z], steel));
    panel(scene, [7.94, .038, .035], [0, .365 + index * .23, z + .239], lamp);
  }
  const marquee = canvasTexture(768, 120, (g, w, h) => {
    g.fillStyle = '#18263c'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#7999c0'; g.lineWidth = 4; g.strokeRect(5, 5, w - 10, h - 10);
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#dceafa';
    g.font = '600 44px Georgia'; g.fillText('Laser Target Gallery', w / 2, h / 2);
  });
  const header = new THREE.Mesh(new THREE.PlaneGeometry(6.3, .98), new THREE.MeshBasicMaterial({ map: marquee }));
  header.position.set(0, 4.21, -6.06);
  scene.add(header);

  const crosshair = new THREE.Mesh(new THREE.RingGeometry(.038, .053, 30),
    new THREE.MeshBasicMaterial({ color: 0xcfe8ff, side: THREE.DoubleSide, depthTest: false, toneMapped: false }));
  const pip = new THREE.Mesh(new THREE.CircleGeometry(.011, 12), crosshair.material);
  crosshair.add(pip);
  crosshair.renderOrder = 15;
  pip.renderOrder = 16;
  scene.add(crosshair);

  // The cabinet's optical wand follows the reticle near the bottom of the view.
  const wand = new THREE.Group();
  panel(wand, [.19, .19, .56], [0, 0, .16], graphite, .035);
  panel(wand, [.214, .18, .065], [0, .014, .407], steel, .022);
  panel(wand, [.082, .04, .38], [0, .095, .17], blue, .015);
  const lens = new THREE.Mesh(new THREE.SphereGeometry(.048, 14, 10), light);
  lens.scale.z = .25;
  lens.position.z = .449;
  wand.add(lens);
  scene.add(wand);
  const traceGeometry = new THREE.BufferGeometry();
  traceGeometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3));
  const traceMaterial = new THREE.LineBasicMaterial({ color: '#9dd9ff', transparent: true, depthWrite: false });
  const trace = new THREE.Line(traceGeometry, traceMaterial);
  trace.frustumCulled = false;
  trace.visible = false;
  scene.add(trace);
  const indicator = document.createElement('div');
  indicator.className = 'gallery-shot-status';
  indicator.setAttribute('role', 'status');
  document.body.appendChild(indicator);

  const fx = new Fx(scene, ctx.renderer.preset.particles, 240);
  const reticle = new THREE.Vector2();
  const ray = new THREE.Raycaster();
  const wandRay = new THREE.Raycaster();
  const wandPoint = new THREE.Vector2(.29, -.70);
  const impact = new THREE.Vector3();
  const muzzle = new THREE.Vector3();
  const targetPos = new THREE.Vector3();
  const hitTargets = [];
  let targets = [], score = 0, level = 1, hitsInWave = 0, timeLeft = 45, shotsFired = 0;
  let spawnT = 0, paused = false, over = false, elapsed = 0, feedback = 0, lastShot = null, spawned = 0;

  function makeTarget(accent) {
    const model = new THREE.Group();
    panel(model, [.63, .55, .23], [0, -.045, 0], ceramic, .08);
    panel(model, [.35, .28, .22], [0, .319, 0], graphite, .055);
    panel(model, [.26, .055, .058], [0, .328, .12], accent, .015);
    const plate = new THREE.Mesh(new THREE.CylinderGeometry(.186, .205, .07, 24), accent);
    plate.position.set(0, -.012, .142);
    plate.rotation.x = Math.PI / 2;
    model.add(plate);
    const trim = new THREE.Mesh(new THREE.TorusGeometry(.13, .014, 8, 28), steel);
    trim.position.set(0, -.012, .184);
    model.add(trim);
    for (const sign of [-1, 1]) {
      panel(model, [.115, .39, .20], [sign * .376, -.10, -.025], graphite, .039);
      panel(model, [.085, .16, .062], [sign * .378, -.065, .081], accent, .022);
    }
    return model;
  }
  const samples = [makeTarget(blue), makeTarget(gold), makeTarget(violet)];
  const waveName = wave => wave === 1 ? 'Rail Sweep' : wave === 2 ? 'Crossing Sweep' : 'Vertical Sweep';

  function spawnTarget() {
    const isGold = Math.random() < .22;
    const profile = level >= 3 && spawned % 3 === 0 ? 'lift' : level >= 2 && spawned % 2 === 0 ? 'crosser' : 'rail';
    const mesh = samples[isGold ? 1 : profile === 'lift' ? 2 : 0].clone();
    const lane = spawned % 3;
    const origin = (Math.random() - .5) * 1.28;
    const direction = spawned % 2 === 0 ? 1 : -1;
    const laneStart = [-1.85, 0, 1.85][lane];
    const scale = isGold ? .86 : profile === 'lift' ? .91 : 1;
    mesh.scale.setScalar(scale);
    const target = {
      mesh, x: profile === 'crosser' ? direction * -2.7 + origin * .25 : laneStart + origin,
      y: 1.04 + lane * .44 + Math.random() * .30, z: -3.28 - lane * .84,
      vx: direction * (profile === 'lift' ? .18 : .53 + Math.min(level, 12) * .19 + Math.random() * .37),
      gold: isGold, profile, phase: spawned * 1.75,
      life: Math.max(2, 4.32 - level * .21), age: 0,
    };
    spawned++;
    target.hitMeshes = mesh.children;
    for (const item of target.hitMeshes) item.userData.target = target;
    mesh.position.set(target.x, target.y - .24, target.z);
    scene.add(mesh);
    targets.push(target);
  }

  function reset() {
    for (const target of targets) scene.remove(target.mesh);
    targets = [];
    reticle.set(0, 0);
    score = 0; level = 1; hitsInWave = 0; timeLeft = 45; shotsFired = 0;
    spawnT = .1; over = false; paused = false; elapsed = feedback = 0; lastShot = null; spawned = 0;
    trace.visible = false;
    indicator.textContent = 'Aim at a target and fire';
    indicator.dataset.result = '';
    for (let i = 0; i < 4; i++) spawnTarget();
    ctx.hud({ score, lives: 3, level: 'RAIL SWEEP · 45s' });
  }

  function pointWand(dt) {
    camera.updateMatrixWorld();
    ray.setFromCamera(reticle, camera);
    ray.ray.at(4.5, crosshair.position);
    crosshair.quaternion.copy(camera.quaternion);
    wandRay.setFromCamera(wandPoint, camera);
    wandRay.ray.at(1.23, wand.position);
    if (feedback > 0) wand.position.addScaledVector(wandRay.ray.direction, -Math.min(.095, feedback * .24));
    ray.ray.at(9, targetPos);
    wand.lookAt(targetPos);
    wand.updateMatrixWorld(true);
    if (feedback > 0) feedback = Math.max(0, feedback - dt);
    trace.visible = feedback > 0;
    traceMaterial.opacity = Math.min(1, feedback * 6);
  }

  function fire() {
    shotsFired++;
    hitTargets.splice(0, hitTargets.length, ...occluders);
    for (const rail of occluders) rail.updateMatrixWorld(true);
    for (const target of targets) {
      target.mesh.updateMatrixWorld(true);
      hitTargets.push(...target.hitMeshes);
    }
    const traceHit = ray.intersectObjects(hitTargets, false)[0];
    const target = traceHit?.object.userData.target;
    const points = target ? (target.gold ? 400 : 150) * level : 0;
    if (traceHit) impact.copy(traceHit.point);
    else ray.ray.at(camera.position.z + 6, impact);
    lens.getWorldPosition(muzzle);
    const pos = traceGeometry.getAttribute('position');
    pos.setXYZ(0, muzzle.x, muzzle.y, muzzle.z);
    pos.setXYZ(1, impact.x, impact.y, impact.z);
    pos.needsUpdate = true;
    feedback = .24;
    trace.visible = true;
    traceMaterial.color.set(target ? (target.gold ? '#ffdf9c' : '#a3ffe2') : '#92bcff');
    crosshair.material.color.copy(traceMaterial.color);
    lastShot = { points, position: impact.toArray(), gold: !!target?.gold };
    indicator.textContent = points ? `+${points} · ${target.gold ? 'Gold target' : 'Hit'}` : 'Miss';
    indicator.dataset.result = points ? 'hit' : 'miss';
    Audio.sfx('laser');
    if (!target) return;
    targets.splice(targets.indexOf(target), 1);
    scene.remove(target.mesh);
    score += points;
    hitsInWave++;
    if (hitsInWave >= 8) {
      level++;
      hitsInWave = 0;
      timeLeft = Math.min(60, timeLeft + 12);
      indicator.textContent = `+${points} · ${waveName(level)} · +12s`;
      spawnT = Math.min(spawnT, .12);
      Audio.sfx('power');
    }
    if (target.gold) ctx.achieve(`${id}:gold`);
    fx.burst(impact, target.gold ? 0xffd18d : 0x90e7fa, 18);
    Audio.sfx('hit');
  }

  function update(dt) {
    if (paused || over) return;
    dt = Math.min(dt, .04); elapsed += dt;
    timeLeft = Math.max(0, timeLeft - dt);
    if (timeLeft <= 0) { over = true; ctx.gameOver(score); return; }
    const a = Input.axis();
    if (Input.pointer.moved && document.elementFromPoint(Input.pointer.x, Input.pointer.y)?.id === 'gl') {
      reticle.set(clamp(Input.pointer.ndcX, -.98, .98), clamp(Input.pointer.ndcY, -.94, .95));
    }
    else {
      reticle.x = clamp(reticle.x + a.x * dt * 1.53, -.98, .98);
      reticle.y = clamp(reticle.y + a.y * dt * 1.73, -.94, .95);
    }
    pointWand(dt);
    if (Input.pressed('fire') || Input.pointer.clicked) fire();
    if (feedback === 0) crosshair.material.color.setHex(0xcfe8ff);

    spawnT -= dt;
    if (spawnT <= 0 && targets.length < 6) { spawnTarget(); spawnT = Math.max(.47, .86 - level * .04); }
    targets = targets.filter(target => {
      target.age += dt;
      if (target.age >= target.life) { scene.remove(target.mesh); return false; }
      target.x = clamp(target.x + target.vx * dt, -3.32, 3.32);
      if (Math.abs(target.x) >= 3.32) target.vx = -Math.sign(target.x) * Math.abs(target.vx);
      const pop = THREE.MathUtils.smoothstep(target.age, 0, .34);
      const exit = THREE.MathUtils.smoothstep(target.age, target.life - .30, target.life);
      const lift = target.profile === 'lift' ? Math.sin(target.age * 2.8 + target.phase) * .49 : 0;
      target.mesh.position.set(target.x, target.y + lift - (1 - pop + exit) * .63, target.z);
      target.mesh.rotation.z = Math.sin(elapsed * 5 + target.phase) * .065;
      return true;
    });

    fx.update(dt, camera);
    ctx.hud({ score, lives: Math.ceil(timeLeft / 15), level: `WAVE ${level} · ${waveName(level)} · ${Math.ceil(timeLeft)}s` });
  }

  return {
    id, title: 'LASER TARGET GALLERY', scene, camera,
    start() { Save.countPlay(id); ctx.achieve(`${id}:play`); reset(); },
    update, render() {},
    pause() { paused = true; indicator.hidden = true; },
    resume() { paused = false; indicator.hidden = false; },
    restart() { indicator.hidden = false; reset(); },
    dispose() {
      removeResizeListener?.(); indicator.remove(); fx.dispose();
      for (const target of samples) disposeTree(target);
      disposeTree(scene);
    },
    qa() {
      return { id, score, lives: Math.ceil(timeLeft / 15), level, shotsFired, bullets: 0, state: over ? 'over' : 'playing',
        player: crosshair.position.toArray(), elapsed, lastShot, timeLeft,
        targets: targets.filter(target => target.age >= .18).map(target => ({
          screen: target.mesh.getWorldPosition(new THREE.Vector3()).project(camera).toArray().slice(0, 2),
          gold: target.gold,
          profile: target.profile,
        })) };
    },
  };
}

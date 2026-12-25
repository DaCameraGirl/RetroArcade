import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { Input } from '../core/input.js';
import { Audio } from '../core/audio.js';
import { Save } from '../core/save.js';
import { Fx, glowSprite } from '../core/fx.js';
import { canvasTexture, disposeTree } from '../core/assets.js';
import { attachArcadePlayerAvatar } from '../lobby/avatar.js';

const clamp = THREE.MathUtils.clamp;

// Each wave restages the gallery with its own painted sky and bulb colour.
const THEMES = [
  { name: 'Midway Dusk', sky: ['#1b2a4a', '#5a3a62', '#c9775a'], hills: ['#1d3b3a', '#14282c'], bulb: 0xffd58a, moon: '#ffe8c2' },
  { name: 'Moonlit Pier', sky: ['#081428', '#123459', '#2f6a86'], hills: ['#10303f', '#0a1f2a'], bulb: 0xbfe6ff, moon: '#f2f6ff' },
  { name: 'Starlight Finale', sky: ['#120a24', '#2c1650', '#5b2a6e'], hills: ['#251a3e', '#160f28'], bulb: 0xffb3d9, moon: '#ffe0f0' },
  { name: 'Aurora Encore', sky: ['#04161a', '#0f3a3a', '#2c7a5e'], hills: ['#0f2a26', '#08181a'], bulb: 0xb8ffd8, moon: '#e8fff4' },
];
const waveName = wave => {
  const base = wave === 1 ? 'Rail Sweep' : wave === 2 ? 'Crossing Sweep' : 'Vertical Sweep';
  return wave <= 3 ? base : `${THEMES[(wave - 1) % THEMES.length].name}`;
};

function duckShape() {
  const s = new THREE.Shape();
  s.absellipse(0, 0, .34, .19, 0, Math.PI * 2, false, 0);
  const head = new THREE.Shape(); head.absarc(.25, .2, .12, 0, Math.PI * 2, false);
  const beak = new THREE.Shape(); beak.moveTo(.34, .23); beak.lineTo(.48, .19); beak.lineTo(.34, .15); beak.closePath();
  const tail = new THREE.Shape(); tail.moveTo(-.3, .02); tail.lineTo(-.46, .16); tail.lineTo(-.36, -.06); tail.closePath();
  return [s, head, beak, tail];
}
function starShape() {
  const s = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? .14 : .33, a = i / 10 * Math.PI * 2 + Math.PI / 2;
    if (i) s.lineTo(Math.cos(a) * r, Math.sin(a) * r); else s.moveTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  s.closePath();
  return [s];
}
function owlShape() {
  const body = new THREE.Shape(); body.absellipse(0, 0, .25, .32, 0, Math.PI * 2, false, 0);
  const earL = new THREE.Shape(); earL.moveTo(-.2, .2); earL.lineTo(-.15, .44); earL.lineTo(-.04, .27); earL.closePath();
  const earR = new THREE.Shape(); earR.moveTo(.2, .2); earR.lineTo(.15, .44); earR.lineTo(.04, .27); earR.closePath();
  return [body, earL, earR];
}

export function createTargetGallery(ctx) {
  const id = 'target-gallery';
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#0e1220');
  scene.add(new THREE.HemisphereLight(0xe8eeff, 0x2a2030, 1.35));
  const key = new THREE.SpotLight(0xffe9c8, 70, 18, Math.PI / 4, .6);
  key.position.set(0, 5.6, 1.5); key.target.position.set(0, 1.5, -4);
  scene.add(key, key.target);
  const fillL = new THREE.PointLight(0xffc98a, 6, 9); fillL.position.set(-3.6, .5, -2.2); scene.add(fillL);
  const fillR = new THREE.PointLight(0xffc98a, 6, 9); fillR.position.set(3.6, .5, -2.2); scene.add(fillR);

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

  const burgundy = new THREE.MeshStandardMaterial({ color: 0x5c1a2c, roughness: .55, metalness: .1 });
  const goldLeaf = new THREE.MeshStandardMaterial({ color: 0xd9b25e, roughness: .3, metalness: .85 });
  const teal = new THREE.MeshStandardMaterial({ color: 0x163f44, roughness: .8 });
  const steel = new THREE.MeshStandardMaterial({ color: 0x5f6875, roughness: .35, metalness: .8 });
  const cream = new THREE.MeshStandardMaterial({ color: 0xf1e6cf, roughness: .45, metalness: .25 });
  const graphite = new THREE.MeshStandardMaterial({ color: 0x3a4252, roughness: .4, metalness: .45 });
  function panel(parent, dimensions, position, material, bevel = .018) {
    const mesh = new THREE.Mesh(new RoundedBoxGeometry(...dimensions, 2, bevel), material);
    mesh.position.set(...position);
    parent.add(mesh);
    return mesh;
  }

  // Floor and booth walls
  const floorTex = canvasTexture(256, 256, (g, w, h) => {
    g.fillStyle = '#1a1d2a'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#23283a';
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) if ((x + y) % 2) g.fillRect(x * 32, y * 32, 32, 32);
  });
  floorTex.wrapS = floorTex.wrapT = THREE.RepeatWrapping; floorTex.repeat.set(5, 12);
  const floor = new THREE.Mesh(new THREE.BoxGeometry(11, .20, 26), new THREE.MeshStandardMaterial({ map: floorTex, roughness: .7 }));
  floor.position.set(0, -.12, 2);
  scene.add(floor);
  for (const sign of [-1, 1]) {
    panel(scene, [.24, 5.1, 24], [sign * 4.61, 2.55, 3.2], teal);
    panel(scene, [.08, 5.1, .2], [sign * 4.48, 2.55, -1.2], goldLeaf);
  }

  // Painted backdrop: sky, moon, two layers of hills and drifting clouds.
  const skyCanvas = document.createElement('canvas'); skyCanvas.width = 1024; skyCanvas.height = 512;
  const skyTex = new THREE.CanvasTexture(skyCanvas); skyTex.colorSpace = THREE.SRGBColorSpace;
  const backdrop = new THREE.Mesh(new THREE.PlaneGeometry(9.2, 5.2), new THREE.MeshBasicMaterial({ map: skyTex }));
  backdrop.position.set(0, 2.6, -6.25); scene.add(backdrop);
  const hillMats = [0, 1].map(() => new THREE.MeshStandardMaterial({ roughness: .9 }));
  const hillLayers = [0, 1].map(layer => {
    const s = new THREE.Shape();
    s.moveTo(-4.6, 0);
    for (let i = 0; i <= 24; i++) {
      const x = -4.6 + i * 9.2 / 24;
      s.lineTo(x, .55 + layer * -.15 + Math.sin(i * (layer ? .9 : .55) + layer) * .28 + Math.sin(i * 2.3) * .08);
    }
    s.lineTo(4.6, 0); s.closePath();
    const m = new THREE.Mesh(new THREE.ShapeGeometry(s), hillMats[layer]);
    m.position.set(0, .2 + layer * .05, -6.1 + layer * .5);
    scene.add(m);
    return m;
  });
  const cloudTex = canvasTexture(256, 96, (g, w, h) => {
    g.fillStyle = 'rgba(240,236,255,.85)';
    for (const [x, y, r] of [[60, 60, 30], [100, 45, 38], [150, 55, 32], [190, 62, 24], [120, 68, 30]]) { g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); }
  });
  const clouds = [-2.6, .4, 3.1].map((x, i) => {
    const c = new THREE.Mesh(new THREE.PlaneGeometry(1.5, .56), new THREE.MeshBasicMaterial({ map: cloudTex, transparent: true, opacity: .55, depthWrite: false }));
    c.position.set(x, 3.8 + i * .25, -6.0); scene.add(c);
    return c;
  });

  // Proscenium arch, marquee and chasing bulbs
  panel(scene, [9.3, .7, .4], [0, 4.6, -2.3], burgundy);
  panel(scene, [9.4, .08, .44], [0, 4.23, -2.3], goldLeaf);
  for (const sign of [-1, 1]) {
    panel(scene, [.6, 5, .4], [sign * 4.3, 2.5, -2.3], burgundy);
    panel(scene, [.08, 5, .44], [sign * 3.98, 2.5, -2.3], goldLeaf);
    // Drapes
    const drape = new THREE.PlaneGeometry(.5, 4.3, 12, 4);
    const v = drape.getAttribute('position');
    for (let i = 0; i < v.count; i++) v.setZ(i, Math.cos(v.getX(i) * 22) * .05);
    drape.computeVertexNormals();
    const d = new THREE.Mesh(drape, new THREE.MeshStandardMaterial({ color: 0x7a1f34, roughness: .9, side: THREE.DoubleSide }));
    d.position.set(sign * 3.82, 2.55, -2.45); scene.add(d);
  }
  const marquee = canvasTexture(1024, 160, (g, w, h) => {
    g.fillStyle = '#2a0d18'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#d9b25e'; g.lineWidth = 6; g.strokeRect(8, 8, w - 16, h - 16);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = 'italic 700 64px Georgia'; g.fillStyle = '#f6e7c4';
    g.fillText('Grand Midway Gallery', w / 2, h * .46);
    g.font = '600 24px system-ui'; g.fillStyle = '#d9b25e';
    g.fillText('LASER TARGET  ·  EST. RETROARCADE GRAND', w / 2, h * .82);
  });
  const header = new THREE.Mesh(new THREE.PlaneGeometry(5.6, .88), new THREE.MeshBasicMaterial({ map: marquee }));
  header.position.set(0, 4.6, -2.08);
  scene.add(header);
  const bulbGeo = new THREE.SphereGeometry(.045, 8, 6);
  const bulbs = [];
  for (let i = 0; i < 34; i++) {
    const t = i / 33;
    const x = -4.1 + t * 8.2;
    const mat = new THREE.MeshBasicMaterial({ color: 0xffd58a, toneMapped: false });
    const b = new THREE.Mesh(bulbGeo, mat); b.position.set(x, 5.02, -2.08); scene.add(b);
    bulbs.push(mat);
  }

  // Target rails: steel tracks with a moving chain belt and a front skirt.
  const chainTex = canvasTexture(128, 16, (g, w, h) => {
    g.fillStyle = '#20252e'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#8c95a3';
    for (let x = 0; x < w; x += 16) { g.fillRect(x + 2, 4, 10, 8); }
  });
  chainTex.wrapS = THREE.RepeatWrapping; chainTex.repeat.set(14, 1);
  const chainMat = new THREE.MeshStandardMaterial({ map: chainTex, roughness: .5, metalness: .6 });
  const occluders = [];
  const chains = [];
  for (const [index, z] of [-2.94, -3.96, -5.27].entries()) {
    const skirt = panel(scene, [8.22, .15, .46], [0, .32 + index * .23, z], index % 2 ? burgundy : teal);
    occluders.push(skirt);
    panel(scene, [7.94, .03, .03], [0, .405 + index * .23, z + .235], goldLeaf);
    const chain = new THREE.Mesh(new THREE.PlaneGeometry(7.9, .06), chainMat.clone());
    chain.material.map = chainTex.clone(); chain.material.map.needsUpdate = true;
    chain.position.set(0, .35 + index * .23, z + .236); scene.add(chain);
    chains.push(chain.material.map);
  }

  // Front counter with a velvet top
  panel(scene, [8.6, .9, .7], [0, .45, 1.9], burgundy);
  panel(scene, [8.7, .06, .78], [0, .92, 1.9], new THREE.MeshStandardMaterial({ color: 0x163f44, roughness: .95 }));
  panel(scene, [8.7, .05, .05], [0, .97, 1.55], goldLeaf);

  const crosshair = new THREE.Mesh(new THREE.RingGeometry(.038, .053, 30),
    new THREE.MeshBasicMaterial({ color: 0xffe9c4, side: THREE.DoubleSide, depthTest: false, toneMapped: false }));
  const pip = new THREE.Mesh(new THREE.CircleGeometry(.011, 12), crosshair.material);
  crosshair.add(pip);
  crosshair.renderOrder = 15;
  pip.renderOrder = 16;
  scene.add(crosshair);

  // Light rifle: graphite stock, brass bands and a lens at the muzzle.
  const wand = new THREE.Group();
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(.028, .034, .62, 14), steel);
  barrel.rotation.x = Math.PI / 2; barrel.position.z = .36; wand.add(barrel);
  panel(wand, [.11, .14, .34], [0, -.02, .02], graphite, .03);
  const stock = panel(wand, [.09, .17, .36], [0, -.08, -.28], graphite, .04);
  stock.rotation.x = -.18;
  for (const z of [.18, .44]) {
    const band = new THREE.Mesh(new THREE.TorusGeometry(.036, .009, 6, 16), goldLeaf);
    band.position.z = z; wand.add(band);
  }
  panel(wand, [.03, .045, .12], [0, .075, .16], goldLeaf, .01);
  const lens = new THREE.Mesh(new THREE.SphereGeometry(.03, 14, 10), new THREE.MeshBasicMaterial({ color: '#ffe2b0', toneMapped: false }));
  lens.scale.z = .3;
  lens.position.z = .67;
  wand.add(lens);
  const flash = glowSprite('#ffd8a0', .5, 0);
  flash.position.z = .72; wand.add(flash);
  wand.scale.setScalar(.72);
  scene.add(wand);
  const traceGeometry = new THREE.BufferGeometry();
  traceGeometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3));
  const traceMaterial = new THREE.LineBasicMaterial({ color: '#ffd8a0', transparent: true, depthWrite: false });
  const trace = new THREE.Line(traceGeometry, traceMaterial);
  trace.frustumCulled = false;
  trace.visible = false;
  scene.add(trace);
  const indicator = document.createElement('div');
  indicator.className = 'gallery-shot-status';
  indicator.setAttribute('role', 'status');
  document.body.appendChild(indicator);

  const playerAv = attachArcadePlayerAvatar(scene, Save.settings.avatar, { name: 'Target Gallery player', position: [-3.4, -0.6, 4.4], rotationY: Math.PI - 0.55, scale: 1.25, grip: 'blaster' });
  const fx = new Fx(scene, ctx.renderer.preset.particles, 260);
  const reticle = new THREE.Vector2();
  const ray = new THREE.Raycaster();
  const wandRay = new THREE.Raycaster();
  const wandPoint = new THREE.Vector2(.29, -.70);
  const impact = new THREE.Vector3();
  const muzzle = new THREE.Vector3();
  const targetPos = new THREE.Vector3();
  const hitTargets = [];
  let targets = [], falling = [], score = 0, level = 1, hitsInWave = 0, timeLeft = 45, shotsFired = 0;
  let spawnT = 0, paused = false, over = false, elapsed = 0, feedback = 0, lastShot = null, spawned = 0;
  let streak = 0, bestStreak = 0, hits = 0, themeIndex = -1;

  // Bullseye decal shared by every target
  const bullseye = canvasTexture(128, 128, (g, w) => {
    for (const [r, c] of [[62, '#f6efe0'], [50, '#b3263a'], [38, '#f6efe0'], [26, '#b3263a'], [13, '#f6efe0']]) {
      g.fillStyle = c; g.beginPath(); g.arc(w / 2, w / 2, r, 0, Math.PI * 2); g.fill();
    }
  });
  const bullMat = new THREE.MeshStandardMaterial({ map: bullseye, roughness: .4, metalness: .2, transparent: true });
  const extrude = { depth: .05, bevelEnabled: true, bevelSize: .012, bevelThickness: .01, bevelSegments: 1, curveSegments: 14 };
  const kinds = {
    duck: { geo: new THREE.ExtrudeGeometry(duckShape(), extrude), mat: cream, eye: [.28, .24], bull: [-.02, .0, .15] },
    star: { geo: new THREE.ExtrudeGeometry(starShape(), extrude), mat: new THREE.MeshStandardMaterial({ color: 0x5fb6c9, roughness: .35, metalness: .5 }), bull: [0, 0, .13] },
    owl: { geo: new THREE.ExtrudeGeometry(owlShape(), extrude), mat: new THREE.MeshStandardMaterial({ color: 0x9c7fd0, roughness: .4, metalness: .35 }), eye: [-.09, .1], eye2: [.09, .1], bull: [0, -.1, .12] },
    gold: { geo: new THREE.ExtrudeGeometry(duckShape(), extrude), mat: new THREE.MeshStandardMaterial({ color: 0xf3c25e, emissive: 0x8a6418, emissiveIntensity: .9, roughness: .25, metalness: .7 }), eye: [.28, .24], bull: [-.02, 0, .15] },
  };
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0x111111 });
  const postMat = steel;
  function makeTarget(kind) {
    const k = kinds[kind];
    const model = new THREE.Group();
    const body = new THREE.Mesh(k.geo, k.mat);
    body.position.z = -.025;
    model.add(body);
    const bull = new THREE.Mesh(new THREE.CircleGeometry(k.bull[2], 24), bullMat);
    bull.position.set(k.bull[0], k.bull[1], .04);
    model.add(bull);
    for (const e of [k.eye, k.eye2].filter(Boolean)) {
      const eye = new THREE.Mesh(new THREE.CircleGeometry(.025, 10), eyeMat);
      eye.position.set(e[0], e[1], .04); model.add(eye);
    }
    const post = new THREE.Mesh(new THREE.CylinderGeometry(.022, .022, .5, 8), postMat);
    post.position.y = -.42; model.add(post);
    return model;
  }
  const samples = { rail: makeTarget('duck'), gold: makeTarget('gold'), lift: makeTarget('owl'), crosser: makeTarget('star') };

  function applyTheme(wave) {
    const index = (wave - 1) % THEMES.length;
    if (index === themeIndex) return;
    themeIndex = index;
    const t = THEMES[index];
    const g = skyCanvas.getContext('2d');
    const grad = g.createLinearGradient(0, 0, 0, 512);
    grad.addColorStop(0, t.sky[0]); grad.addColorStop(.6, t.sky[1]); grad.addColorStop(1, t.sky[2]);
    g.fillStyle = grad; g.fillRect(0, 0, 1024, 512);
    for (let i = 0; i < 160; i++) { g.fillStyle = `rgba(255,255,255,${i % 4 ? .35 : .8})`; g.fillRect((i * 151) % 1024, (i * 83) % 300, 2, 2); }
    const moon = g.createRadialGradient(780, 120, 8, 780, 120, 70);
    moon.addColorStop(0, t.moon); moon.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = moon; g.beginPath(); g.arc(780, 120, 70, 0, Math.PI * 2); g.fill();
    g.fillStyle = t.moon; g.beginPath(); g.arc(780, 120, 38, 0, Math.PI * 2); g.fill();
    skyTex.needsUpdate = true;
    hillMats[0].color.set(t.hills[0]); hillMats[1].color.set(t.hills[1]);
    bulbs.forEach(m => m.color.setHex(t.bulb));
  }

  function spawnTarget() {
    const isGold = Math.random() < .22;
    const profile = level >= 3 && spawned % 3 === 0 ? 'lift' : level >= 2 && spawned % 2 === 0 ? 'crosser' : 'rail';
    const mesh = samples[isGold ? 'gold' : profile].clone();
    const lane = spawned % 3;
    const origin = (Math.random() - .5) * 1.28;
    const direction = spawned % 2 === 0 ? 1 : -1;
    const laneStart = [-1.85, 0, 1.85][lane];
    const scale = isGold ? .95 : profile === 'lift' ? 1.05 : 1.1;
    mesh.scale.setScalar(scale);
    const target = {
      mesh, x: profile === 'crosser' ? direction * -2.7 + origin * .25 : laneStart + origin,
      y: 1.04 + lane * .44 + Math.random() * .30, z: -3.28 - lane * .84,
      vx: direction * (profile === 'lift' ? .18 : .53 + Math.min(level, 12) * .19 + Math.random() * .37),
      gold: isGold, profile, phase: spawned * 1.75, scale,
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
    for (const f of falling) scene.remove(f.mesh);
    targets = []; falling = [];
    reticle.set(0, 0);
    score = 0; level = 1; hitsInWave = 0; timeLeft = 45; shotsFired = 0;
    streak = 0; bestStreak = 0; hits = 0;
    spawnT = .1; over = false; paused = false; elapsed = feedback = 0; lastShot = null; spawned = 0;
    trace.visible = false;
    themeIndex = -1; applyTheme(1);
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
    if (feedback > 0) wand.position.addScaledVector(wandRay.ray.direction, -Math.min(.11, feedback * .3));
    ray.ray.at(9, targetPos);
    wand.lookAt(targetPos);
    if (feedback > 0) wand.rotateX(-feedback * .5);
    wand.updateMatrixWorld(true);
    if (feedback > 0) feedback = Math.max(0, feedback - dt);
    flash.material.opacity = Math.max(0, feedback * 5 - .4);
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
    traceMaterial.color.set(target ? (target.gold ? '#ffdf9c' : '#ffe9c4') : '#9fb6d9');
    crosshair.material.color.copy(traceMaterial.color);
    lastShot = { points, position: impact.toArray(), gold: !!target?.gold, bullseye: traceHit?.object.material === bullMat };
    Audio.sfx('laser');
    if (!target) {
      streak = 0;
      indicator.textContent = 'Miss';
      indicator.dataset.result = 'miss';
      if (traceHit) { fx.burst(impact, 0x9fb6d9, 6, { speed: 1.2 }); Audio.sfx('tick', { vol: .4 }); }
      return;
    }
    targets.splice(targets.indexOf(target), 1);
    // Knock the tin target over backwards on its post instead of deleting it.
    for (const item of target.hitMeshes) item.userData.target = null;
    falling.push({ mesh: target.mesh, t: 0, spin: (Math.random() - .5) * 2 });
    score += points;
    hits++;
    hitsInWave++;
    streak++; bestStreak = Math.max(bestStreak, streak);
    let note = `+${points} · ${target.gold ? 'Golden goose' : lastShot.bullseye ? 'Bullseye' : 'Hit'}`;
    // Streaks buy time on the clock rather than points.
    if (streak > 0 && streak % 5 === 0) { timeLeft = Math.min(75, timeLeft + 3); note += ` · STREAK ${streak} +3s`; Audio.sfx('extra'); }
    if (hitsInWave >= 8) {
      level++;
      hitsInWave = 0;
      timeLeft = Math.min(60, timeLeft + 12);
      note = `+${points} · ${waveName(level)} · +12s`;
      spawnT = Math.min(spawnT, .12);
      applyTheme(level);
      Audio.sfx('power');
    }
    indicator.textContent = note;
    indicator.dataset.result = 'hit';
    if (target.gold) ctx.achieve(`${id}:gold`);
    fx.burst(impact, target.gold ? 0xffd18d : 0xffe9c4, 18);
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
    if (feedback === 0) crosshair.material.color.setHex(0xffe9c4);

    // Scenery motion: chains run, clouds drift, hills sway, bulbs chase.
    chains.forEach((tex, i) => { tex.offset.x = (tex.offset.x + dt * (i % 2 ? -.35 : .35)) % 1; });
    clouds.forEach((c, i) => { c.position.x += dt * (.08 + i * .03); if (c.position.x > 4.2) c.position.x = -4.2; });
    hillLayers.forEach((h, i) => { h.position.x = Math.sin(elapsed * (.3 + i * .2)) * .06; });
    const chase = Math.floor(elapsed * 10);
    bulbs.forEach((m, i) => { m.color.setHex((i + chase) % 3 === 0 ? 0xffffff : THEMES[Math.max(0, themeIndex)].bulb); });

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
      // Ducks face their direction of travel; stars spin; owls bob.
      target.mesh.scale.x = target.scale * (target.profile === 'rail' || target.gold ? Math.sign(target.vx) || 1 : 1);
      target.mesh.rotation.z = target.profile === 'crosser' ? elapsed * 1.6 : Math.sin(elapsed * 5 + target.phase) * .065;
      return true;
    });
    falling = falling.filter(f => {
      f.t += dt;
      f.mesh.rotation.x = -Math.min(1.5, f.t * 7);
      f.mesh.rotation.y += f.spin * dt;
      f.mesh.position.y -= dt * f.t * 2.2;
      if (f.t > .7) { scene.remove(f.mesh); return false; }
      return true;
    });

    playerAv.update(dt, Input.axis(), Input.down('fire'), Input.down('alt'));
    fx.update(dt, camera);
    const accuracy = shotsFired ? Math.round(hits / shotsFired * 100) : 100;
    ctx.hud({ score, lives: Math.ceil(timeLeft / 15), level: `WAVE ${level} · ${waveName(level)} · ${Math.ceil(timeLeft)}s · ${accuracy}%${streak >= 3 ? ` · STREAK ${streak}` : ''}` });
  }

  return {
    id, title: 'LASER TARGET GALLERY', scene, camera,
    start() { Save.countPlay(id); ctx.achieve(`${id}:play`); reset(); },
    update, render() {},
    pause() { paused = true; indicator.hidden = true; },
    resume() { paused = false; indicator.hidden = false; },
    restart() { indicator.hidden = false; reset(); },
    dispose() {
      playerAv.dispose(); removeResizeListener?.(); indicator.remove(); fx.dispose();
      for (const target of Object.values(samples)) disposeTree(target);
      disposeTree(scene);
    },
    qa() {
      return { id, score, lives: Math.ceil(timeLeft / 15), level, shotsFired, bullets: 0, state: over ? 'over' : 'playing',
        player: crosshair.position.toArray(), elapsed, lastShot, timeLeft, streak, bestStreak, hits,
        targets: targets.filter(target => target.age >= .18).map(target => ({
          screen: target.mesh.getWorldPosition(new THREE.Vector3()).project(camera).toArray().slice(0, 2),
          gold: target.gold,
          profile: target.profile,
        })) };
    },
  };
}

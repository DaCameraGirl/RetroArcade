import * as THREE from 'three';
import { Input } from '../core/input.js';
import { Audio } from '../core/audio.js';
import { Save } from '../core/save.js';
import { Fx } from '../core/fx.js';
import { canvasTexture, disposeTree } from '../core/assets.js';
import { createEquipmentAvatar, poseTableAvatar } from '../lobby/avatar.js';

const clamp = THREE.MathUtils.clamp;
const W = 2.2, D = 11.2, PR = .18;
const zones = [[-4.7, 3], [-3.4, 2], [-1.8, 1]];
const FOUL_Z = 2.86;
const FRICTION = 4.35;          // constant deceleration of a waxed puck
const PRESENTATION_Z = 4.84;
const CHARGE_PERIOD = 1.7;      // seconds for the meter to rise and fall

const zonePoints = z => (z - PR < -D / 2 ? 4 : zones.find(([edge]) => z + PR < edge)?.[1] ?? 0);

// Competition board: ivory maple, jewel-tone scoring bands, white lines.
function makeShuffleboardTexture() {
  return canvasTexture(256, 1024, (g, w, h) => {
    g.fillStyle = '#d8bf8e';
    g.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 2) {
      g.fillStyle = `rgba(${150 + (x * 37) % 40},${120 + (x * 53) % 30},80,${.035 + ((x * 13) % 7) / 260})`;
      g.fillRect(x, 0, 1, h);
    }
    for (let x = 0; x < w; x += 32) { g.fillStyle = 'rgba(90,60,30,.06)'; g.fillRect(x, 0, 1, h); }
    const zy = z => h * (z + D / 2) / D;
    const bands = [[-D / 2, zones[0][0], 'rgba(35,78,165,.55)'], [zones[0][0], zones[1][0], 'rgba(24,120,96,.48)'], [zones[1][0], zones[2][0], 'rgba(150,40,60,.38)']];
    for (const [a, b, c] of bands) { g.fillStyle = c; g.fillRect(0, zy(a), w, zy(b) - zy(a)); }
    g.strokeStyle = '#ffffff';
    g.lineWidth = 3;
    for (const [z, points] of zones) {
      const y = zy(z);
      g.beginPath(); g.moveTo(6, y); g.lineTo(w - 6, y); g.stroke();
      g.fillStyle = 'rgba(20,32,60,.78)';
      g.font = 'bold 46px Georgia, serif';
      g.textAlign = 'center';
      g.fillText(points, w / 2, y - 14);
    }
    g.fillStyle = 'rgba(20,32,60,.55)'; g.font = 'bold 22px Georgia, serif';
    g.fillText('4 · HANGER', w / 2, 22);
    g.strokeStyle = '#1b3d75';
    g.setLineDash([14, 10]);
    g.lineWidth = 3;
    g.beginPath(); g.moveTo(6, zy(FOUL_Z)); g.lineTo(w - 6, zy(FOUL_Z)); g.stroke();
    g.setLineDash([]);
    g.fillStyle = 'rgba(20,32,60,.55)'; g.font = '600 16px system-ui';
    g.fillText('FOUL LINE', w / 2, zy(FOUL_Z) + 20);
  });
}

function labelSprite() {
  const canvas = document.createElement('canvas'); canvas.width = 128; canvas.height = 64;
  const tex = new THREE.CanvasTexture(canvas); tex.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }));
  sprite.scale.set(.55, .275, 1); sprite.renderOrder = 20;
  sprite.userData.draw = (text, color) => {
    const g = canvas.getContext('2d');
    g.clearRect(0, 0, 128, 64);
    if (!text) { tex.needsUpdate = true; return; }
    g.fillStyle = 'rgba(10,14,24,.82)';
    g.beginPath(); g.roundRect(14, 8, 100, 48, 14); g.fill();
    g.fillStyle = color; g.font = 'bold 34px system-ui'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(text, 64, 33);
    tex.needsUpdate = true;
  };
  return sprite;
}

export function createNeonShuffleboard(ctx) {
  const id = 'neon-shuffleboard';
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#0f131c');
  scene.fog = new THREE.Fog('#0f131c', 18, 40);
  scene.add(new THREE.HemisphereLight(0xdfe6ff, 0x1a1c24, 1.0));
  const key = new THREE.DirectionalLight(0xfff4e2, 1.2); key.position.set(2, 9, 5); scene.add(key);
  for (const z of [-3.4, .2, 3.4]) {
    const pool = new THREE.SpotLight(0xffe6c4, 18, 9, Math.PI / 4.2, .6);
    pool.position.set(0, 3.5, z); pool.target.position.set(0, 0, z);
    scene.add(pool, pool.target);
  }

  const camera = new THREE.PerspectiveCamera(46, 1, .1, 60);
  camera.userData.customFit = true;
  let fittedAspect = 0;
  camera.position.set(3.1, 5.6, 11.4);
  camera.lookAt(0, -.1, .55);

  const board = new THREE.Mesh(
    new THREE.BoxGeometry(W, .18, D),
    new THREE.MeshPhysicalMaterial({ map: makeShuffleboardTexture(), roughness: .3, clearcoat: .7, clearcoatRoughness: .12, envMapIntensity: .4 })
  );
  board.position.set(0, -.09, 0); scene.add(board);

  // Black lacquer cabinet with chrome trim, legs and climate knobs
  const lacquer = new THREE.MeshStandardMaterial({ color: 0x12141b, roughness: .3, metalness: .3 });
  const chrome = new THREE.MeshStandardMaterial({ color: 0xd6dbe2, roughness: .16, metalness: 1 });
  const floorTex = canvasTexture(256, 256, (g, w, h) => {
    g.fillStyle = '#1b1f29'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#262b38'; g.lineWidth = 3;
    for (let i = 0; i <= 4; i++) { g.beginPath(); g.moveTo(i * 64, 0); g.lineTo(i * 64, h); g.moveTo(0, i * 64); g.lineTo(w, i * 64); g.stroke(); }
  });
  floorTex.wrapS = floorTex.wrapT = THREE.RepeatWrapping; floorTex.repeat.set(8, 8);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(25, 24), new THREE.MeshStandardMaterial({ map: floorTex, roughness: .55, metalness: .1 }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -1.24;
  scene.add(floor);
  const body = new THREE.Mesh(new THREE.BoxGeometry(W + 1.0, .5, D + 1.0), lacquer);
  body.position.y = -.47; scene.add(body);
  for (const sx of [-1.42, 1.42]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(.22, .34, D + .9), lacquer);
    rail.position.set(sx, -.08, 0); scene.add(rail);
    const trim = new THREE.Mesh(new THREE.BoxGeometry(.24, .025, D + .92), chrome);
    trim.position.set(sx, .095, 0); scene.add(trim);
    for (const z of [-4.4, -1.5, 1.5, 4.4]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(.07, .09, .55, 14), chrome);
      leg.position.set(sx * .92, -.98, z); scene.add(leg);
    }
  }
  for (const z of [-2, 2]) {
    const knob = new THREE.Mesh(new THREE.CylinderGeometry(.08, .08, .06, 16), chrome);
    knob.rotation.z = Math.PI / 2; knob.position.set(1.56, -.45, z); scene.add(knob);
  }
  const gutter = new THREE.Mesh(new THREE.BoxGeometry(W + .9, .08, D + .9), new THREE.MeshStandardMaterial({ color: 0x0b0c10, roughness: .9 }));
  gutter.position.set(0, -.22, 0); scene.add(gutter);
  // Pendant lamps over the table
  for (const z of [-3.4, .2, 3.4]) {
    const shade = new THREE.Mesh(new THREE.ConeGeometry(.42, .32, 24, 1, true), new THREE.MeshStandardMaterial({ color: 0x1b2b4f, roughness: .4, metalness: .5, side: THREE.DoubleSide }));
    shade.position.set(0, 3.6, z); scene.add(shade);
    const glow = new THREE.Mesh(new THREE.CircleGeometry(.36, 20), new THREE.MeshBasicMaterial({ color: 0xffefd2, toneMapped: false }));
    glow.rotation.x = Math.PI / 2; glow.position.set(0, 3.45, z); scene.add(glow);
    const cord = new THREE.Mesh(new THREE.CylinderGeometry(.012, .012, 1.6, 6), chrome);
    cord.position.set(0, 4.55, z); scene.add(cord);
  }

  // Lounge back wall: navy panels with chrome reveals and a lit sign.
  const wallMat = new THREE.MeshStandardMaterial({ color: 0x18233d, roughness: .6, metalness: .1 });
  const wall = new THREE.Mesh(new THREE.BoxGeometry(18, 7, .3), wallMat);
  wall.position.set(0, 2.25, -7.4); scene.add(wall);
  for (let i = -4; i <= 4; i++) {
    const reveal = new THREE.Mesh(new THREE.BoxGeometry(.04, 5.6, .05), chrome);
    reveal.position.set(i * 2, 2.1, -7.22); scene.add(reveal);
  }
  const signTex = canvasTexture(768, 128, (g, w, h) => {
    g.fillStyle = '#0d1426'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#d6b25e'; g.lineWidth = 4; g.strokeRect(6, 6, w - 12, h - 12);
    g.font = 'italic 700 58px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#f1e3c0';
    g.fillText('The Shuffleboard Lounge', w / 2, h / 2);
  });
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(4.2, .7), new THREE.MeshBasicMaterial({ map: signTex }));
  sign.position.set(0, 3.7, -7.2); scene.add(sign);

  // Abacus scoreboard: beads slide across as points are banked (one bead = 100).
  const abacus = new THREE.Group();
  abacus.position.set(0, 2.7, -7.0);
  scene.add(abacus);
  for (const y of [.18, -.18]) {
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(.018, .018, 3.4, 8), chrome);
    rod.rotation.z = Math.PI / 2; rod.position.y = y; abacus.add(rod);
  }
  for (const x of [-1.75, 1.75]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(.08, .6, .08), lacquer);
    post.position.x = x; abacus.add(post);
  }
  const beadGeo = new THREE.SphereGeometry(.075, 14, 10);
  beadGeo.scale(1, .8, .8);
  const beadRows = [0x2b5eb4, 0xb3263a].map((color, row) => Array.from({ length: 21 }, (_, i) => {
    const bead = new THREE.Mesh(beadGeo, new THREE.MeshStandardMaterial({ color, roughness: .3, metalness: .2 }));
    bead.position.set(-1.6 + i * .155, row ? -.18 : .18, 0);
    bead.userData.home = -1.6 + i * .155;
    abacus.add(bead);
    return bead;
  }));

  // Salt shimmer on the board
  const saltGeo = new THREE.BufferGeometry();
  const saltPts = [];
  for (let i = 0; i < 650; i++) saltPts.push((Math.random() - .5) * (W - .15), .012, (Math.random() - .5) * (D - .3));
  saltGeo.setAttribute('position', new THREE.Float32BufferAttribute(saltPts, 3));
  scene.add(new THREE.Points(saltGeo, new THREE.PointsMaterial({ color: 0xffffff, size: .03, transparent: true, opacity: .6 })));

  const aimArrow = new THREE.Mesh(new THREE.ConeGeometry(.1, .4, 8), new THREE.MeshBasicMaterial({ color: 0x2b5eb4 }));
  aimArrow.rotation.x = -Math.PI / 2; scene.add(aimArrow);
  // Predicted stopping point while charging
  const ghost = new THREE.Mesh(new THREE.RingGeometry(PR * .85, PR, 28), new THREE.MeshBasicMaterial({ color: 0x2b5eb4, transparent: true, opacity: .7, depthWrite: false }));
  ghost.rotation.x = -Math.PI / 2; ghost.visible = false; scene.add(ghost);

  // Power meter and callouts
  const ui = document.createElement('div');
  ui.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:24;font-family:system-ui,sans-serif';
  ui.innerHTML = `<div class="sb-meter" style="position:fixed;left:50%;bottom:calc(86px + env(safe-area-inset-bottom));transform:translateX(-50%);width:min(320px,70vw);height:14px;border-radius:7px;background:#0b0e16e6;border:1px solid #6d7fa8;overflow:hidden">
      <i style="display:block;height:100%;width:0;background:linear-gradient(90deg,#1e8c6e,#c48c30,#b3263a)"></i></div>
    <div class="sb-help" style="position:fixed;left:50%;bottom:calc(104px + env(safe-area-inset-bottom));transform:translateX(-50%);color:#dfe6f5;font-size:12px;text-shadow:0 1px 4px #000;white-space:nowrap">HOLD SPACE / DRAG BACK · RELEASE TO SLIDE · ← → AIM</div>
    <div class="sb-call" style="position:fixed;left:50%;top:22%;transform:translateX(-50%);font:800 clamp(20px,4vw,34px) system-ui;color:#ffd36a;text-shadow:0 2px 12px #000;opacity:0;transition:opacity .25s;text-align:center"></div>`;
  document.body.appendChild(ui);
  const meterFill = ui.querySelector('.sb-meter i');
  const meter = ui.querySelector('.sb-meter');
  const help = ui.querySelector('.sb-help');
  const call = ui.querySelector('.sb-call');
  let callTimer = 0;
  function callout(text, color = '#ffd36a', time = 1.6) { call.textContent = text; call.style.color = color; call.style.opacity = '1'; callTimer = time; }

  const fx = new Fx(scene, ctx.renderer.preset.particles, 220);
  const aimRay = new THREE.Raycaster();
  const boardPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const aimPoint = new THREE.Vector3();
  const pointer = new THREE.Vector2();
  let pucks = [], activePuck = null, aimX = 0, pwr = .62, turn = 1, pucksLeft = 8, frame = 1;
  let score = 0, botScore = 0, shotsFired = 0, botTimer = 0, paused = false, over = false, elapsed = 0;
  let charging = false, charge = 0, chargeT = 0, dragStartZ = null, knockOffs = 0, hangers = 0;
  const slider = createEquipmentAvatar(scene, Save.settings.avatar, 'Shuffleboard player', 1.35);
  const slideGrip = new THREE.Vector3();
  let deliveryAge = Infinity;
  let deliveredPuck = null;

  function makePuck(owner) {
    const col = owner === 1 ? 0x2b5eb4 : 0xb3263a;
    const grp = new THREE.Group();
    const base = new THREE.Mesh(new THREE.CylinderGeometry(PR, PR * .98, .08, 26), chrome);
    base.position.y = .04; grp.add(base);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(PR * .78, PR * .78, .04, 26), new THREE.MeshPhysicalMaterial({ color: col, roughness: .25, clearcoat: 1 }));
    cap.position.y = .09; grp.add(cap);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(PR * .45, .01, 6, 24), chrome);
    ring.rotation.x = Math.PI / 2; ring.position.y = .112; grp.add(ring);
    const label = labelSprite();
    label.position.y = .42; grp.add(label);
    grp.position.set(aimX, 0, 4.4);
    scene.add(grp);
    return { mesh: grp, owner, x: aimX, z: 4.4, vx: 0, vz: 0, spin: 0, active: true, label, shown: null };
  }

  function moving() { return pucks.some(p => p.active && (Math.abs(p.vx) > .04 || Math.abs(p.vz) > .04)); }

  function updateAbacus() {
    const bank = [score, botScore].map(v => Math.min(20, Math.floor(v / 100)));
    beadRows.forEach((row, r) => row.forEach((bead, i) => {
      const counted = i >= 21 - bank[r];
      const target = counted ? bead.userData.home + .55 : bead.userData.home - .0;
      bead.position.x += (target - bead.position.x) * .15;
      bead.userData.counted = counted;
    }));
  }

  // Leader-only scoring: pucks of the leading colour score for every one
  // that lies ahead of the opponent's best puck.
  function frameScore() {
    let f1 = 0, f2 = 0;
    const ranked = pucks.filter(p => p.active).sort((a, b) => a.z - b.z);
    const leader = ranked[0];
    if (!leader) return { f1, f2 };
    const rival = ranked.find(p => p.owner !== leader.owner);
    for (const p of ranked) {
      if (p.owner !== leader.owner || (rival && p.z >= rival.z - .001)) break;
      const pts = zonePoints(p.z);
      if (p.owner === 1) f1 += pts * 100; else f2 += pts * 100;
    }
    return { f1, f2 };
  }

  function nextTurn() {
    pucksLeft--;
    if (pucksLeft <= 0) {
      const { f1, f2 } = frameScore();
      score += f1; botScore += f2;
      if (f1 >= 300) ctx.achieve(`${id}:hanger`);
      callout(f1 ? `FRAME ${frame} · YOU +${f1}` : f2 ? `FRAME ${frame} · BOT +${f2}` : `FRAME ${frame} · NO SCORE`, f1 ? '#7fd6ff' : f2 ? '#ff8a9a' : '#dfe6f5', 2.2);
      Audio.sfx(f1 ? 'cheer' : 'tick');
      frame++;
      if (frame > 3) { over = true; ctx.gameOver(score); return; }
      for (const p of pucks) scene.remove(p.mesh);
      pucks = []; pucksLeft = 8;
    }
    turn = turn === 1 ? 2 : 1;
    activePuck = makePuck(turn);
    pucks.push(activePuck);
    botTimer = .9;
  }

  function reset() {
    for (const p of pucks) scene.remove(p.mesh);
    pucks = []; score = 0; botScore = 0; frame = 1; pucksLeft = 8; turn = 1; shotsFired = 0;
    aimX = 0; pwr = .62; over = false; paused = false; elapsed = 0;
    charging = false; charge = 0; dragStartZ = null; knockOffs = 0; hangers = 0;
    deliveryAge = Infinity;
    deliveredPuck = null;
    activePuck = makePuck(1); pucks.push(activePuck);
    ctx.hud({ score, lives: 3, level: 'FRAME 1/3 · YOUR SHOT' });
  }

  function slide(slidePwr, xPos, english = 0) {
    if (!activePuck) return;
    if (turn === 1) {
      deliveryAge = 0;
      deliveredPuck = activePuck;
    }
    activePuck.x = xPos;
    activePuck.vz = -(5.6 + slidePwr * 4.4);
    activePuck.vx = english;
    activePuck.spin = english * 6;
    activePuck = null;
    shotsFired++;
    charging = false; charge = 0;
    Audio.sfx('whoosh', { vol: .45 });
  }

  // Ping-pong charge: rises over the first half period then falls, so the
  // release has to be timed.
  const chargeAt = t => {
    const phase = (t / CHARGE_PERIOD) % 1;
    return .3 + .7 * (phase < .5 ? phase * 2 : 2 - phase * 2);
  };
  const predictStop = power => PRESENTATION_Z - (5.6 + power * 4.4) ** 2 / (2 * FRICTION);

  function update(dt) {
    if (paused || over) return;
    dt = Math.min(dt, .04); elapsed += dt;

    const aspect = innerWidth / innerHeight;
    if (fittedAspect !== aspect) {
      fittedAspect = aspect;
      camera.aspect = aspect;
      camera.position.set(aspect < 1 ? .5 : 3.1, aspect < 1 ? 6.7 : 5.6, aspect < 1 ? 11.7 : 11.4);
      camera.lookAt(0, -.1, .55);
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();
    }
    if (callTimer > 0) { callTimer -= dt; if (callTimer <= 0) call.style.opacity = '0'; }
    let reach = 0;
    if (activePuck) {
      if (turn === 1) {
        const a = Input.axis();
        aimX = clamp(aimX + a.x * dt * 1.8, -.8, .8);
        pwr = clamp(pwr + a.y * dt * .5, 0, 1);
        if (Input.pointer.moved || Input.pointer.down) {
          pointer.set(Input.pointer.ndcX, Input.pointer.ndcY);
          aimRay.setFromCamera(pointer, camera);
          if (aimRay.ray.intersectPlane(boardPlane, aimPoint)) {
            if (!charging) aimX = clamp(aimPoint.x, -.8, .8);
            if (charging && dragStartZ !== null) charge = clamp(.3 + (aimPoint.z - dragStartZ) * .45, .3, 1);
          }
        }
        // Keyboard: hold to charge, release to slide.
        if (Input.pressed('fire') && !charging) { charging = true; chargeT = 0; dragStartZ = null; }
        if (Input.pointer.clicked && !charging && aimRay.ray.intersectPlane(boardPlane, aimPoint)) {
          // A click without a drag slides at the preset power.
          slide(pwr, aimX);
        }
        if (Input.pointer.down && !charging && Input.pointer.moved && aimRay.ray.intersectPlane(boardPlane, aimPoint)) {
          charging = true; chargeT = 0; dragStartZ = aimPoint.z;
        }
        if (charging && activePuck) {
          if (dragStartZ === null) { chargeT += dt; charge = chargeAt(chargeT); }
          const held = dragStartZ === null ? Input.down('fire') : Input.pointer.down;
          if (!held) slide(charge, aimX, (Math.random() - .5) * .08);
        }
        reach = charging ? -.32 * charge : 0;
        if (activePuck) { activePuck.x = aimX; activePuck.mesh.position.x = aimX; }
        aimArrow.visible = true; aimArrow.position.set(aimX, .14, 3.8);
        ghost.visible = charging;
        if (charging) ghost.position.set(aimX, .01, Math.max(-D / 2 + .1, predictStop(charge)));
      } else {
        aimArrow.visible = false; ghost.visible = false;
        botTimer -= dt;
        if (botTimer <= 0) slide(.52 + Math.random() * .25, (Math.random() - .5) * 1.1, (Math.random() - .5) * .3);
      }
    } else {
      aimArrow.visible = false; ghost.visible = false;
    }
    meter.style.opacity = turn === 1 && activePuck ? '1' : '.35';
    help.style.opacity = turn === 1 && activePuck && !charging ? '1' : '0';
    meterFill.style.width = `${Math.round((charging ? charge : pwr) * 100)}%`;

    deliveryAge += dt;
    if (turn === 1 && (activePuck || deliveryAge < .36)) {
      const push = activePuck ? reach : .29 * Math.sin(Math.PI * deliveryAge / .36);
      if (activePuck) activePuck.mesh.position.z = PRESENTATION_Z - push * .6;
      poseTableAvatar(slider, slideGrip.set(aimX, .12, PRESENTATION_Z - push), -1.24, D / 2 + .51, 1, 1.72);
    } else slider.hide();
    const steps = Math.max(1, Math.ceil(dt * 180));
    for (let step = 0; step < steps; step++) simulate(dt / steps);
    if (deliveredPuck && deliveryAge < .16) {
      deliveredPuck.mesh.position.z = THREE.MathUtils.lerp(PRESENTATION_Z, deliveredPuck.z,
        THREE.MathUtils.smoothstep(deliveryAge, 0, .16));
    } else deliveredPuck = null;

    // Live point labels on resting pucks that are currently scoring.
    const resting = !moving();
    const { f1, f2 } = resting ? frameScore() : { f1: 0, f2: 0 };
    const leadOwner = f1 ? 1 : f2 ? 2 : 0;
    for (const p of pucks) {
      if (!p.active || p === activePuck) { if (p.shown !== '') { p.label.userData.draw(''); p.shown = ''; } continue; }
      const pts = zonePoints(p.z);
      const text = resting && pts && p.owner === leadOwner ? `+${pts}` : '';
      if (text !== p.shown) { p.label.userData.draw(text, p.owner === 1 ? '#7fd6ff' : '#ff8a9a'); p.shown = text; }
      p.mesh.rotation.y += p.spin * dt;
      p.spin *= Math.max(0, 1 - dt * 1.5);
    }
    updateAbacus();
    if (!activePuck && !moving()) nextTurn();
    fx.update(dt, camera);
    ctx.hud({ score, lives: Math.max(1, 4 - frame), level: `FRAME ${Math.min(frame, 3)}/3 · ${turn === 1 ? (activePuck ? `POWER ${Math.round((charging ? charge : pwr) * 100)}%` : 'SLIDING') : 'BOT'} · BOT ${botScore}` });
  }

  function simulate(dt) {
    for (const p of pucks) {
      if (!p.active) continue;
      p.x += p.vx * dt; p.z += p.vz * dt;
      const speed = Math.hypot(p.vx, p.vz);
      const damp = speed > 0 ? Math.max(0, 1 - FRICTION * dt / speed) : 0;
      p.vx *= damp; p.vz *= damp;
      if (Math.hypot(p.vx, p.vz) < .04) {
        if (p.vx || p.vz) {
          p.vx = 0; p.vz = 0;
          if (p.z - PR < -D / 2 + .25 && p.z > -D / 2) { hangers++; callout('HANGER! · 4', '#ffd36a'); Audio.sfx('coin'); }
        }
      }
      if (Math.abs(p.x) > W / 2 || p.z < -D / 2 || p.z > D / 2) {
        p.active = false; p.mesh.visible = false;
        fx.burst(p.mesh.position, 0xb3263a, 8);
        Audio.sfx('thud', { vol: .5 });
        if (p.knockedBy && p.knockedBy !== p.owner) { knockOffs++; callout('KNOCK-OFF!', p.knockedBy === 1 ? '#7fd6ff' : '#ff8a9a'); }
      } else {
        p.mesh.position.set(p.x, .05, p.z);
      }
    }

    for (let i = 0; i < pucks.length; i++) {
      const a = pucks[i]; if (!a.active) continue;
      for (let j = i + 1; j < pucks.length; j++) {
        const b = pucks[j]; if (!b.active) continue;
        const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz);
        if (d > 0 && d < PR * 2) {
          const nx = dx / d, nz = dz / d, ov = PR * 2 - d;
          a.x -= nx * ov * .5; a.z -= nz * ov * .5;
          b.x += nx * ov * .5; b.z += nz * ov * .5;
          const dot = (a.vx - b.vx) * nx + (a.vz - b.vz) * nz;
          if (dot > 0) {
            a.vx -= dot * nx * .92; a.vz -= dot * nz * .92;
            b.vx += dot * nx * .92; b.vz += dot * nz * .92;
            const striker = Math.hypot(a.vx, a.vz) < Math.hypot(b.vx, b.vz) ? a : b;
            const struck = striker === a ? b : a;
            struck.knockedBy = striker === a ? a.owner : b.owner;
            a.spin += (Math.random() - .5) * 4; b.spin += (Math.random() - .5) * 4;
            Audio.sfx('poolClack', { vol: .5 });
            fx.burst(new THREE.Vector3((a.x + b.x) / 2, .1, (a.z + b.z) / 2), 0xdfe6f5, 5, { speed: 1.2 });
          }
        }
      }
    }
  }

  return {
    id, title: 'GRAND SHUFFLEBOARD', scene, camera,
    start() { Save.countPlay(id); ctx.achieve(`${id}:play`); reset(); },
    update, render() {},
    pause() { paused = true; ui.hidden = true; }, resume() { paused = false; ui.hidden = false; }, restart() { reset(); },
    dispose() { slider.dispose(); ui.remove(); fx.dispose(); disposeTree(scene); },
    qa() {
      return { id, score, botScore, lives: 4 - frame, level: frame, turn, pucksLeft, ready: !!activePuck, shotsFired, bullets: 0,
        player: [aimX, .05, 4.4], elapsed, charging, charge, knockOffs, hangers,
        abacus: beadRows.map(row => row.filter(b => b.userData.counted).length) };
    },
  };
}

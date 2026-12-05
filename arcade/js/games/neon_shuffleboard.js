import * as THREE from 'three';
import { Input } from '../core/input.js';
import { Audio } from '../core/audio.js';
import { Save } from '../core/save.js';
import { Fx } from '../core/fx.js';
import { pbr, canvasTexture, disposeTree } from '../core/assets.js';

const clamp = THREE.MathUtils.clamp;

function makeShuffleboardTexture() {
  return canvasTexture(256, 1024, (g, w, h) => {
    g.fillStyle = '#9c6633';
    g.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 24) {
      g.fillStyle = (x / 24) % 2 === 0 ? 'rgba(255,235,195,0.08)' : 'rgba(60,30,10,0.08)';
      g.fillRect(x, 0, 24, h);
    }
    // Painted scoring zones (top = 3, mid = 2, lower = 1, foul line)
    g.strokeStyle = '#fef08a';
    g.lineWidth = 6;
    for (const [yFrac, lbl] of [[0.08, '3'], [0.20, '2'], [0.34, '1']]) {
      const y = h * yFrac;
      g.beginPath(); g.moveTo(10, y); g.lineTo(w - 10, y); g.stroke();
      g.fillStyle = 'rgba(255,248,210,0.85)';
      g.font = 'bold 42px Georgia, serif';
      g.textAlign = 'center';
      g.fillText(lbl, w / 2, y - 16);
    }
    g.strokeStyle = '#38bdf8';
    g.setLineDash([14, 10]);
    g.beginPath(); g.moveTo(10, h * 0.72); g.lineTo(w - 10, h * 0.72); g.stroke();
    g.setLineDash([]);
  });
}

export function createNeonShuffleboard(ctx) {
  const id = 'neon-shuffleboard';
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#090414');
  scene.add(new THREE.HemisphereLight(0xd8e8ff, 0x201038, 2.2));
  const key = new THREE.DirectionalLight(0xfff4d8, 1.9); key.position.set(2, 9, 5); scene.add(key);

  const camera = new THREE.PerspectiveCamera(46, innerWidth / innerHeight, .1, 60);
  camera.position.set(0, 3.6, 6.8);
  camera.lookAt(0, .2, -2.5);

  const W = 2.2, D = 11.2, PR = .18;
  const board = new THREE.Mesh(
    new THREE.BoxGeometry(W, .18, D),
    new THREE.MeshPhysicalMaterial({ map: makeShuffleboardTexture(), roughness: .22, clearcoat: .85 })
  );
  board.position.set(0, -.09, 0); scene.add(board);

  // Oak gutter cradle & overhead table lamp
  const cradleMat = pbr('wood', { color: 0x3b1f12, repeat: 2 });
  for (const sx of [-1.42, 1.42]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(.22, .34, D + .9), cradleMat);
    rail.position.set(sx, -.08, 0); scene.add(rail);
  }
  const lampBar = new THREE.Mesh(new THREE.BoxGeometry(2.6, .12, 8.2), new THREE.MeshStandardMaterial({ color: 0xb45309, metalness: .75, roughness: .25 }));
  lampBar.position.set(0, 2.75, -1.5); scene.add(lampBar);

  // Salt/sand wax shimmer on the board
  const saltGeo = new THREE.BufferGeometry();
  const saltPts = [];
  for (let i = 0; i < 650; i++) saltPts.push((Math.random() - .5) * (W - .15), .012, (Math.random() - .5) * (D - .3));
  saltGeo.setAttribute('position', new THREE.Float32BufferAttribute(saltPts, 3));
  scene.add(new THREE.Points(saltGeo, new THREE.PointsMaterial({ color: 0xf8fafc, size: .035, transparent: true, opacity: .75 })));

  // Zone lines (1, 2, 3 points)
  for (const [z, col] of [[-1.8, 0x3ff6ff], [-3.4, 0xff4fd8], [-4.7, 0xffe448]]) {
    const ln = new THREE.Mesh(new THREE.BoxGeometry(W, .012, .05), new THREE.MeshBasicMaterial({ color: col }));
    ln.position.set(0, .008, z); scene.add(ln);
  }
  const gutter = new THREE.Mesh(new THREE.BoxGeometry(W + .9, .08, D + .9), new THREE.MeshStandardMaterial({ color: 0x161224, roughness: .9 }));
  gutter.position.set(0, -.22, 0); scene.add(gutter);

  const aimArrow = new THREE.Mesh(new THREE.ConeGeometry(.1, .4, 8), new THREE.MeshBasicMaterial({ color: 0x3ff6ff }));
  aimArrow.rotation.x = -Math.PI / 2; scene.add(aimArrow);

  const fx = new Fx(scene, ctx.renderer.preset.particles, 220);
  let pucks = [], activePuck = null, aimX = 0, pwr = .62, turn = 1, pucksLeft = 8, frame = 1;
  let score = 0, botScore = 0, shotsFired = 0, botTimer = 0, paused = false, over = false, elapsed = 0;

  function makePuck(owner) {
    const col = owner === 1 ? 0x3ff6ff : 0xff4fd8;
    const grp = new THREE.Group();
    const base = new THREE.Mesh(new THREE.CylinderGeometry(PR, PR, .08, 22), new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: .88, roughness: .18 }));
    base.position.y = .04; grp.add(base);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(PR * .76, PR * .76, .04, 22), new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: .35, roughness: .25 }));
    cap.position.y = .09; grp.add(cap);
    grp.position.set(aimX, 0, 4.4);
    scene.add(grp);
    return { mesh: grp, owner, x: aimX, z: 4.4, vx: 0, vz: 0, active: true };
  }

  function moving() { return pucks.some(p => p.active && (Math.abs(p.vx) > .04 || Math.abs(p.vz) > .04)); }

  function nextTurn() {
    pucksLeft--;
    if (pucksLeft <= 0) {
      // Score frame
      let f1 = 0, f2 = 0;
      for (const p of pucks) {
        if (!p.active) continue;
        const pts = p.z < -4.7 ? 3 : p.z < -3.4 ? 2 : p.z < -1.8 ? 1 : 0;
        if (p.owner === 1) f1 += pts * 100; else f2 += pts * 100;
      }
      score += f1; botScore += f2;
      if (f1 >= 300) ctx.achieve(`${id}:hanger`);
      Audio.sfx('cheer');
      frame++;
      if (frame > 3) { over = true; ctx.gameOver(score); return; }
      for (const p of pucks) scene.remove(p.mesh);
      pucks = []; pucksLeft = 8;
    }
    turn = turn === 1 ? 2 : 1;
    activePuck = makePuck(turn);
    pucks.push(activePuck);
    botTimer = .65;
  }

  function reset() {
    for (const p of pucks) scene.remove(p.mesh);
    pucks = []; score = 0; botScore = 0; frame = 1; pucksLeft = 8; turn = 1; shotsFired = 0;
    aimX = 0; pwr = .62; over = false; paused = false; elapsed = 0;
    activePuck = makePuck(1); pucks.push(activePuck);
    ctx.hud({ score, lives: 3, level: 'FRAME 1/3 · YOUR SHOT' });
  }

  function slide(slidePwr, xPos) {
    if (!activePuck) return;
    activePuck.x = xPos;
    activePuck.vx = (Math.random() - .5) * .12;
    activePuck.vz = -(6.2 + slidePwr * 6.5);
    activePuck = null;
    shotsFired++;
    Audio.sfx('hit');
  }

  function update(dt) {
    if (paused || over) return;
    dt = Math.min(dt, .04); elapsed += dt;

    const wasMoving = moving();
    if (activePuck) {
      if (turn === 1) {
        const a = Input.axis();
        aimX = clamp(aimX + a.x * dt * 1.8, -.8, .8);
        pwr = clamp(pwr + a.y * dt * .5, .35, .95);
        if (Input.pointer.moved) aimX = clamp(Input.pointer.ndcX * .9, -.8, .8);
        activePuck.x = aimX; activePuck.mesh.position.x = aimX;
        aimArrow.visible = true; aimArrow.position.set(aimX, .14, 3.8);
        if (Input.pressed('fire') || Input.pointer.clicked) slide(pwr, aimX);
      } else {
        aimArrow.visible = false;
        botTimer -= dt;
        if (botTimer <= 0) slide(.52 + Math.random() * .25, (Math.random() - .5) * 1.1);
      }
    } else {
      aimArrow.visible = false;
    }

    for (const p of pucks) {
      if (!p.active) continue;
      p.x += p.vx * dt; p.z += p.vz * dt;
      const damp = Math.pow(.28, dt);
      p.vx *= damp; p.vz *= damp;
      if (Math.hypot(p.vx, p.vz) < .04) { p.vx = 0; p.vz = 0; }
      if (Math.abs(p.x) > W / 2 - PR * .4 || p.z < -D / 2 + PR * .4 || p.z > D / 2) {
        p.active = false; p.mesh.visible = false;
        fx.burst(p.mesh.position, 0xff4a3f, 8);
        Audio.sfx('die', { vol: .3 });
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
            Audio.sfx('poolClack', { vol: .4 });
          }
        }
      }
    }

    if (!activePuck && wasMoving && !moving()) nextTurn();
    fx.update(dt, camera);
    ctx.hud({ score, lives: Math.max(1, 4 - frame), level: `FRAME ${frame}/3 · ${turn === 1 ? 'YOUR SHOT' : 'BOT'}` });
  }

  return {
    id, title: 'NEON SHUFFLEBOARD', scene, camera,
    start() { Save.countPlay(id); ctx.achieve(`${id}:play`); reset(); },
    update, render() {},
    pause() { paused = true; }, resume() { paused = false; }, restart() { reset(); },
    dispose() { fx.dispose(); disposeTree(scene); },
    qa() { return { id, score, lives: 4 - frame, level: frame, shotsFired, bullets: 0, player: [aimX, .05, 4.4], elapsed }; },
  };
}

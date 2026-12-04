import * as THREE from 'three';
import { Input } from '../core/input.js';
import { Audio } from '../core/audio.js';
import { Save } from '../core/save.js';
import { Fx } from '../core/fx.js';
import { pbr, canvasTexture, disposeTree } from '../core/assets.js';

const clamp = THREE.MathUtils.clamp;

const VEHICLES = [
  { id: 'valkyrie', name: 'Valkyrie GT', color: 0x3ff6ff, accent: 0xf8fafc, maxSpd: 34, accel: 20, turn: 2.35, grip: 0.92 },
  { id: 'formula', name: 'Apex Formula', color: 0xef4444, accent: 0xffe448, maxSpd: 36, accel: 22, turn: 2.65, grip: 0.95 },
  { id: 'interceptor', name: 'Neon Interceptor', color: 0xff4fd8, accent: 0x1e293b, maxSpd: 38.5, accel: 19, turn: 2.2, grip: 0.89 },
  { id: 'titan', name: 'Titan Drift', color: 0x39ff9a, accent: 0x0f172a, maxSpd: 33, accel: 24, turn: 2.5, grip: 0.86 },
];

const CIRCUITS = [
  {
    id: 'harbor', name: 'Harbor Neon Circuit', sky: '#09071d', ground: 0x0b1628, curb: 0x3ff6ff, width: 9.5,
    pts: [[0, 42], [28, 42], [44, 24], [38, 0], [46, -26], [24, -44], [-10, -38], [-38, -42], [-46, -12], [-34, 14], [-40, 34], [-20, 44]],
  },
  {
    id: 'canyon', name: 'Sunset Canyon', sky: '#240c1e', ground: 0x2b1610, curb: 0xff8a3f, width: 8.8,
    pts: [[0, 44], [32, 40], [46, 12], [20, 6], [42, -22], [18, -44], [-14, -28], [-38, -44], [-48, -14], [-22, 4], [-44, 28], [-22, 44]],
  },
  {
    id: 'speedway', name: 'Cyber Speedway', sky: '#060314', ground: 0x120a24, curb: 0xff4fd8, width: 10.5,
    pts: [[0, 38], [36, 38], [52, 18], [52, -18], [36, -38], [0, -38], [-36, -38], [-52, -18], [-52, 18], [-36, 38]],
  },
  {
    id: 'alpine', name: 'Alpine Switchback', sky: '#0a1829', ground: 0x11202c, curb: 0x39ff9a, width: 8.5,
    pts: [[0, 46], [24, 42], [44, 28], [26, 10], [46, -10], [32, -36], [4, -44], [-14, -22], [-36, -40], [-48, -12], [-28, 12], [-42, 36]],
  },
];

const DIFFS = {
  rookie: { label: 'Rookie', aiSpeed: 0.78 },
  pro: { label: 'Pro', aiSpeed: 0.90 },
  master: { label: 'Master', aiSpeed: 1.01 },
};

function makeAsphaltTexture() {
  return canvasTexture(256, 256, (g, w, h) => {
    g.fillStyle = '#1e2230';
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 600; i++) {
      const v = 25 + (i % 24);
      g.fillStyle = `rgb(${v},${v + 2},${v + 8})`;
      g.fillRect((i * 73) % w, (i * 137) % h, 2, 2);
    }
    g.fillStyle = 'rgba(255,255,255,0.28)';
    g.fillRect(w * 0.49, 0, 4, h * 0.45);
  });
}

function buildCarMesh(color, accent) {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshPhysicalMaterial({ color, metalness: 0.65, roughness: 0.2, clearcoat: 1 });
  const accMat = new THREE.MeshStandardMaterial({ color: accent, metalness: 0.5, roughness: 0.3 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.6 });

  const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.36, 3.2), bodyMat);
  chassis.position.y = 0.34;
  g.add(chassis);

  const nose = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.22, 0.8), accMat);
  nose.position.set(0, 0.28, -1.65);
  g.add(nose);

  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.34, 1.25), darkMat);
  cabin.position.set(0, 0.62, 0.1);
  g.add(cabin);

  const wing = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.08, 0.42), accMat);
  wing.position.set(0, 0.72, 1.42);
  g.add(wing);

  const wheelGeo = new THREE.CylinderGeometry(0.28, 0.28, 0.24, 12);
  wheelGeo.rotateZ(Math.PI / 2);
  for (const [wx, wz] of [[-0.82, -1.0], [0.82, -1.0], [-0.82, 1.0], [0.82, 1.0]]) {
    const w = new THREE.Mesh(wheelGeo, darkMat);
    w.position.set(wx, 0.28, wz);
    g.add(w);
  }
  return g;
}

export function createApexGP(ctx) {
  const id = 'apex-gp';
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#09071d');
  scene.fog = new THREE.Fog('#09071d', 36, 125);
  const hemi = new THREE.HemisphereLight(0xd8e8ff, 0x161224, 2.0);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff1d6, 1.8);
  sun.position.set(18, 35, 14);
  scene.add(sun);

  const camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.1, 200);

  const trackGroup = new THREE.Group();
  scene.add(trackGroup);

  // Detailed 3D Cockpit overlay group attached to camera when in cockpit view
  const cockpitGroup = new THREE.Group();
  const dash = new THREE.Mesh(
    new THREE.BoxGeometry(1.3, 0.28, 0.5),
    new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.4, metalness: 0.5 })
  );
  dash.position.set(0, -0.44, -0.78);
  cockpitGroup.add(dash);
  const wheelPivot = new THREE.Group();
  wheelPivot.position.set(0, -0.32, -0.56);
  const steerRim = new THREE.Mesh(
    new THREE.TorusGeometry(0.15, 0.022, 8, 20),
    new THREE.MeshStandardMaterial({ color: 0x3ff6ff, emissive: 0x0e7490, roughness: 0.3 })
  );
  wheelPivot.add(steerRim);
  const steerSpoke = new THREE.Mesh(
    new THREE.BoxGeometry(0.26, 0.035, 0.02),
    new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.7 })
  );
  wheelPivot.add(steerSpoke);
  cockpitGroup.add(wheelPivot);
  cockpitGroup.visible = false;
  camera.add(cockpitGroup);
  scene.add(camera);

  const fx = new Fx(scene, ctx.renderer.preset.particles, 320);
  const asphaltTex = makeAsphaltTexture();

  const ui = document.createElement('div');
  ui.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:26;font-family:system-ui,sans-serif;color:#fff';
  document.body.appendChild(ui);

  let mode = 'race'; // 'race' | 'timetrial' | 'championship'
  let difficulty = 'pro';
  let circuitIdx = 0;
  let vehicleIdx = 0;
  let camMode = 'chase'; // 'chase' | 'cockpit'
  let state = 'menu'; // 'menu' | 'racing' | 'over'
  let paused = false;
  let elapsed = 0;
  let lapTime = 0, bestLap = null, totalLaps = 3;
  let shotsFired = 0;
  let champRound = 0, champPoints = 0;

  let spline = null, samples = [], trackWidth = 9.5;
  let cars = []; // index 0 = player, 1..3 = AI

  function buildTrack() {
    while (trackGroup.children.length) trackGroup.remove(trackGroup.children[0]);
    const c = CIRCUITS[circuitIdx];
    trackWidth = c.width;
    scene.background.set(c.sky);
    scene.fog.color.set(c.sky);

    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(240, 240),
      new THREE.MeshStandardMaterial({ color: c.ground, roughness: 0.92 })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.05;
    trackGroup.add(ground);

    const vecs = c.pts.map(([x, z]) => new THREE.Vector3(x, 0, z));
    spline = new THREE.CatmullRomCurve3(vecs, true, 'catmullrom', 0.45);
    samples = spline.getSpacedPoints(180);

    // Build ribbon road + neon curbs
    const roadMat = new THREE.MeshStandardMaterial({ map: asphaltTex, roughness: 0.55 });
    const curbMat = new THREE.MeshBasicMaterial({ color: c.curb, toneMapped: false });
    const segGeo = new THREE.BoxGeometry(trackWidth, 0.08, 2.4);
    const curbGeo = new THREE.BoxGeometry(0.45, 0.16, 2.4);

    for (let i = 0; i < samples.length - 1; i += 2) {
      const p = samples[i];
      const next = samples[(i + 1) % (samples.length - 1)];
      const ang = Math.atan2(next.x - p.x, next.z - p.z);
      const seg = new THREE.Mesh(segGeo, roadMat);
      seg.position.set(p.x, 0, p.z);
      seg.rotation.y = ang;
      trackGroup.add(seg);

      const nx = Math.cos(ang), nz = -Math.sin(ang);
      for (const side of [-1, 1]) {
        const curb = new THREE.Mesh(curbGeo, curbMat);
        curb.position.set(p.x + nx * side * (trackWidth * 0.5 + 0.25), 0.05, p.z + nz * side * (trackWidth * 0.5 + 0.25));
        curb.rotation.y = ang;
        trackGroup.add(curb);
      }
    }

    // Start/Finish Gantry
    const sp = samples[0], sn = samples[1];
    const sAng = Math.atan2(sn.x - sp.x, sn.z - sp.z);
    const gantry = new THREE.Group();
    gantry.position.set(sp.x, 0, sp.z);
    gantry.rotation.y = sAng;
    const gMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.7 });
    const postL = new THREE.Mesh(new THREE.BoxGeometry(0.5, 4.2, 0.5), gMat); postL.position.set(-trackWidth * 0.55, 2.1, 0);
    const postR = new THREE.Mesh(new THREE.BoxGeometry(0.5, 4.2, 0.5), gMat); postR.position.set(trackWidth * 0.55, 2.1, 0);
    const banner = new THREE.Mesh(new THREE.BoxGeometry(trackWidth + 1.4, 0.9, 0.4), new THREE.MeshBasicMaterial({ color: 0xffe448, toneMapped: false }));
    banner.position.set(0, 4.1, 0);
    gantry.add(postL, postR, banner);
    trackGroup.add(gantry);
  }

  function closestTrackSample(x, z) {
    let bestI = 0, bestD = Infinity;
    for (let i = 0; i < samples.length - 1; i++) {
      const dx = x - samples[i].x, dz = z - samples[i].z;
      const d = dx * dx + dz * dz;
      if (d < bestD) { bestD = d; bestI = i; }
    }
    return { idx: bestI, dist: Math.sqrt(bestD) };
  }

  function startRace() {
    buildTrack();
    for (const c of cars) scene.remove(c.mesh);
    cars = [];
    lapTime = 0;
    bestLap = null;
    elapsed = 0;
    shotsFired = 0;

    const p0 = samples[0], p1 = samples[2];
    const startAngle = Math.atan2(p0.x - p1.x, p0.z - p1.z);
    const count = mode === 'timetrial' ? 1 : 4;
    for (let i = 0; i < count; i++) {
      const vSpec = i === 0 ? VEHICLES[vehicleIdx] : VEHICLES[(vehicleIdx + i) % VEHICLES.length];
      const mesh = buildCarMesh(vSpec.color, vSpec.accent);
      const row = Math.floor(i / 2);
      const col = (i % 2 === 0 ? -1.8 : 1.8);
      const backIdx = (samples.length - 1 - row * 3) % (samples.length - 1);
      const bp = samples[backIdx];
      const nx = Math.cos(startAngle), nz = -Math.sin(startAngle);
      mesh.position.set(bp.x + nx * col, 0.04, bp.z + nz * col);
      mesh.rotation.y = startAngle;
      scene.add(mesh);
      cars.push({
        isPlayer: i === 0,
        spec: vSpec,
        mesh,
        vx: 0, vz: 0,
        speed: 0,
        angle: startAngle,
        steer: 0,
        boost: 1.0,
        lap: 1,
        checkpoint: 0,
        sampleIdx: backIdx,
        progress: 0,
        finished: false,
      });
    }
    state = 'racing';
    renderUI();
  }

  function renderUI() {
    if (state === 'menu') {
      const cBtns = CIRCUITS.map((c, i) => `<button data-circ="${i}" style="padding:5px 9px;border-radius:6px;border:1px solid ${circuitIdx === i ? '#3ff6ff' : '#334155'};background:${circuitIdx === i ? '#0e7490' : '#0f172a'};color:#fff;cursor:pointer;font-size:11px">${c.name}</button>`).join('');
      const vBtns = VEHICLES.map((v, i) => `<button data-veh="${i}" style="padding:5px 9px;border-radius:6px;border:1px solid ${vehicleIdx === i ? '#ffe448' : '#334155'};background:${vehicleIdx === i ? '#713f12' : '#0f172a'};color:#fff;cursor:pointer;font-size:11px">${v.name}</button>`).join('');
      const dBtns = Object.entries(DIFFS).map(([k, v]) => `<button data-diff="${k}" style="padding:4px 9px;border-radius:6px;border:1px solid ${difficulty === k ? '#39ff9a' : '#334155'};background:${difficulty === k ? '#065f46' : '#0f172a'};color:#fff;cursor:pointer;font-size:11px">${v.label}</button>`).join('');
      ui.innerHTML = `<div style="position:fixed;inset:0;display:flex;align-items:center;justify-content:center;padding:12px;background:rgba(5,8,18,0.82);pointer-events:auto">
        <div style="max-width:560px;width:100%;max-height:90dvh;overflow-y:auto;-webkit-overflow-scrolling:touch;touch-action:pan-y;background:rgba(12,18,34,0.96);border:2px solid #3ff6ff;border-radius:16px;padding:18px 20px">
          <div style="font-size:22px;font-weight:bold;color:#3ff6ff;margin-bottom:4px">APEX GRAND PRIX · MOTORSPORT PAVILION</div>
          <div style="font-size:11px;color:#94a3b8;margin-bottom:12px">4 Circuits · 4 Vehicles · Cockpit &amp; Chase Cam · W/S Throttle/Brake · A/D Steer · Space Boost · C Cam</div>
          <div style="margin-bottom:10px;font-size:12px">Circuit: <div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:4px">${cBtns}</div></div>
          <div style="margin-bottom:10px;font-size:12px">Vehicle: <div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:4px">${vBtns}</div></div>
          <div style="margin-bottom:14px;font-size:12px">AI Difficulty: <span style="display:inline-flex;gap:6px;margin-left:6px">${dBtns}</span></div>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <button data-start="race" style="flex:1;padding:10px;border-radius:10px;background:#3ff6ff;color:#051018;font-weight:bold;border:0;cursor:pointer">SINGLE RACE</button>
            <button data-start="championship" style="flex:1;padding:10px;border-radius:10px;background:#ffe448;color:#111;font-weight:bold;border:0;cursor:pointer">CHAMPIONSHIP</button>
            <button data-start="timetrial" style="flex:1;padding:10px;border-radius:10px;background:#ff4fd8;color:#fff;font-weight:bold;border:0;cursor:pointer">TIME TRIAL</button>
          </div>
        </div>
      </div>`;
      return;
    }

    const p = cars[0];
    if (!p) return;
    const sorted = [...cars].sort((a, b) => b.progress - a.progress);
    const pos = sorted.indexOf(p) + 1;
    const kmh = Math.round(Math.abs(p.speed) * 6.2);
    ui.innerHTML = `
      <div class="game-top-bar" style="position:fixed;top:52px;left:50%;transform:translateX(-50%);max-width:calc(100vw - 24px);display:flex;gap:10px;flex-wrap:wrap;justify-content:center;align-items:center;background:rgba(9,12,26,0.88);padding:6px 12px;border-radius:10px;border:1px solid #3ff6ff;font-size:12px;pointer-events:auto">
        <span style="color:#ffe448;font-weight:bold">${mode === 'timetrial' ? 'TIME TRIAL' : `POS ${pos}/${cars.length}`}</span>
        <span style="color:#3ff6ff">LAP ${Math.min(p.lap, totalLaps)}/${totalLaps}</span>
        <span>${kmh} KM/H</span>
        <span style="color:#39ff9a">BOOST ${Math.round(p.boost * 100)}%</span>
        ${bestLap ? `<span style="color:#ff4fd8">BEST ${bestLap.toFixed(1)}s</span>` : ''}
        <button data-cam="1" style="padding:3px 8px;border-radius:6px;background:#1e293b;color:#3ff6ff;border:1px solid #475569;cursor:pointer;font-size:11px">${camMode.toUpperCase()} (C)</button>
        <button data-menu="1" style="padding:3px 8px;border-radius:6px;background:#1e293b;color:#cbd5e1;border:1px solid #475569;cursor:pointer;font-size:11px">GARAGE</button>
      </div>
    `;
  }

  ui.addEventListener('click', e => {
    const circ = e.target.closest('[data-circ]')?.dataset.circ;
    if (circ !== undefined) { circuitIdx = Number(circ); renderUI(); return; }
    const veh = e.target.closest('[data-veh]')?.dataset.veh;
    if (veh !== undefined) { vehicleIdx = Number(veh); renderUI(); return; }
    const diff = e.target.closest('[data-diff]')?.dataset.diff;
    if (diff) { difficulty = diff; renderUI(); return; }
    const st = e.target.closest('[data-start]')?.dataset.start;
    if (st) { mode = st; champRound = 0; champPoints = 0; startRace(); return; }
    if (e.target.closest('[data-cam]')) { camMode = camMode === 'chase' ? 'cockpit' : 'chase'; renderUI(); return; }
    if (e.target.closest('[data-menu]')) { state = 'menu'; renderUI(); return; }
  });

  function update(dt) {
    if (paused || state !== 'racing') return;
    dt = Math.min(dt, 0.04);
    elapsed += dt;
    lapTime += dt;

    if (Input.pressed('view')) { camMode = camMode === 'chase' ? 'cockpit' : 'chase'; }

    const p = cars[0];
    for (const c of cars) {
      let throttle = 0, steerIn = 0, boosting = false;
      if (c.isPlayer) {
        const a = Input.axis();
        throttle = a.y;
        steerIn = -a.x;
        if ((Input.down('fire') || Input.pointer.down) && c.boost > 0.05) {
          boosting = true;
          c.boost = Math.max(0, c.boost - dt * 0.45);
          shotsFired++;
        } else {
          c.boost = Math.min(1, c.boost + dt * 0.14);
        }
      } else {
        // AI follows track spline ahead
        const lookIdx = (c.sampleIdx + 5) % (samples.length - 1);
        const target = samples[lookIdx];
        const desiredAngle = Math.atan2(c.mesh.position.x - target.x, c.mesh.position.z - target.z);
        let diff = desiredAngle - c.angle;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        steerIn = clamp(diff * 1.8, -1, 1);
        throttle = DIFFS[difficulty].aiSpeed * (Math.abs(diff) > 0.55 ? 0.68 : 0.96);
      }

      const topSpd = c.spec.maxSpd * (boosting ? 1.28 : 1.0);
      if (throttle > 0.05) c.speed = Math.min(topSpd, c.speed + c.spec.accel * throttle * dt);
      else if (throttle < -0.05) c.speed = Math.max(-10, c.speed + c.spec.accel * 1.3 * throttle * dt);
      else c.speed *= (1 - 1.4 * dt);

      c.steer = THREE.MathUtils.lerp(c.steer, steerIn, dt * 8);
      const steerFactor = clamp(Math.abs(c.speed) / 8, 0.15, 1.0) * (c.speed >= 0 ? 1 : -1);
      c.angle += c.steer * c.spec.turn * steerFactor * dt;

      const fxDir = -Math.sin(c.angle), fzDir = -Math.cos(c.angle);
      c.vx = THREE.MathUtils.lerp(c.vx, fxDir * c.speed, c.spec.grip * dt * 8);
      c.vz = THREE.MathUtils.lerp(c.vz, fzDir * c.speed, c.spec.grip * dt * 8);
      c.mesh.position.x += c.vx * dt;
      c.mesh.position.z += c.vz * dt;
      c.mesh.rotation.y = c.angle;

      // Track boundary collision
      const near = closestTrackSample(c.mesh.position.x, c.mesh.position.z);
      const halfW = trackWidth * 0.5 - 0.6;
      if (near.dist > halfW) {
        const sp = samples[near.idx];
        const rx = sp.x - c.mesh.position.x, rz = sp.z - c.mesh.position.z;
        const rlen = Math.hypot(rx, rz) || 1;
        c.mesh.position.x = sp.x - (rx / rlen) * halfW;
        c.mesh.position.z = sp.z - (rz / rlen) * halfW;
        c.speed *= 0.84;
        if (c.isPlayer && Math.abs(c.speed) > 8) fx.burst(c.mesh.position, 0xffe448, 4);
      }

      // Checkpoint & Lap tracking
      const nLen = samples.length - 1;
      c.sampleIdx = near.idx;
      const quarter = Math.floor((near.idx / nLen) * 4);
      if (quarter === (c.checkpoint + 1) % 4) {
        c.checkpoint = quarter;
        if (quarter === 0 && c.sampleIdx < 12) {
          c.lap++;
          if (c.isPlayer) {
            if (!bestLap || lapTime < bestLap) bestLap = lapTime;
            lapTime = 0;
            Audio.sfx('power');
            if (c.lap > totalLaps) {
              c.finished = true;
              const sorted = [...cars].sort((a, b) => b.progress - a.progress);
              const pos = sorted.indexOf(c) + 1;
              const raceScore = Math.max(400, (5 - pos) * 1200 + Math.floor(Math.max(0, 120 - elapsed) * 20));
              if (pos === 1) ctx.achieve(`${id}:win`);
              if (mode === 'championship' && champRound < CIRCUITS.length - 1) {
                champPoints += (5 - pos) * 10;
                champRound++;
                circuitIdx = champRound;
                startRace();
                return;
              }
              state = 'over';
              ctx.gameOver(raceScore + champPoints * 20);
              return;
            }
          }
        }
      }
      c.progress = c.lap * nLen + c.sampleIdx;
    }

    // Car-to-car collisions
    for (let i = 0; i < cars.length; i++) {
      for (let j = i + 1; j < cars.length; j++) {
        const a = cars[i], b = cars[j];
        const dx = b.mesh.position.x - a.mesh.position.x;
        const dz = b.mesh.position.z - a.mesh.position.z;
        const d = Math.hypot(dx, dz);
        if (d < 1.8 && d > 0.01) {
          const push = (1.8 - d) * 0.5;
          a.mesh.position.x -= (dx / d) * push;
          a.mesh.position.z -= (dz / d) * push;
          b.mesh.position.x += (dx / d) * push;
          b.mesh.position.z += (dz / d) * push;
          a.speed *= 0.94;
          b.speed *= 0.94;
          fx.burst(a.mesh.position, 0x3ff6ff, 5);
        }
      }
    }

    // Camera (Cockpit vs Chase)
    const px = p.mesh.position.x, pz = p.mesh.position.z;
    const fxDir = -Math.sin(p.angle), fzDir = -Math.cos(p.angle);
    if (camMode === 'cockpit') {
      cockpitGroup.visible = true;
      p.mesh.visible = false;
      wheelPivot.rotation.z = p.steer * 0.65;
      camera.position.set(px, 0.92, pz);
      camera.lookAt(px + fxDir * 14, 0.85, pz + fzDir * 14);
    } else {
      cockpitGroup.visible = false;
      p.mesh.visible = true;
      const desired = new THREE.Vector3(px - fxDir * 5.8, 2.5, pz - fzDir * 5.8);
      camera.position.lerp(desired, 1 - Math.exp(-dt * 10));
      camera.lookAt(px + fxDir * 4.5, 0.7, pz + fzDir * 4.5);
    }

    fx.update(dt, camera);
    const sorted = [...cars].sort((a, b) => b.progress - a.progress);
    const pos = sorted.indexOf(p) + 1;
    const liveScore = Math.floor(p.progress * 12);
    ctx.hud({ score: liveScore, lives: `P${pos}`, level: `LAP ${Math.min(p.lap, totalLaps)}/${totalLaps}` });
    if (Math.floor(elapsed * 5) !== Math.floor((elapsed - dt) * 5)) renderUI();
  }

  return {
    id,
    title: 'APEX GRAND PRIX',
    scene,
    camera,
    start() { Save.countPlay(id); ctx.achieve(`${id}:play`); state = 'menu'; buildTrack(); renderUI(); },
    update,
    render() {},
    pause() { paused = true; ui.style.display = 'none'; },
    resume() { paused = false; ui.style.display = 'block'; },
    restart() { startRace(); },
    dispose() { ui.remove(); fx.dispose(); disposeTree(scene); },
    qa() {
      const p = cars[0];
      return {
        id,
        score: p ? Math.floor(p.progress * 12) : 0,
        level: p ? p.lap : 1,
        lives: totalLaps,
        mode,
        circuit: CIRCUITS[circuitIdx].id,
        vehicle: VEHICLES[vehicleIdx].id,
        camMode,
        shotsFired,
        player: p ? [p.mesh.position.x, p.mesh.position.y, p.mesh.position.z] : [0, 0, 0],
        elapsed,
      };
    },
    qaStartRace(m = 'race') { mode = m; startRace(); },
  };
}

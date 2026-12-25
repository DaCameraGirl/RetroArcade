import * as THREE from 'three';
import { Input } from '../core/input.js';
import { Audio } from '../core/audio.js';
import { Save } from '../core/save.js';
import { Fx } from '../core/fx.js';
import { pbr, disposeTree } from '../core/assets.js';
import { createEquipmentAvatar, poseAvatarArm, poseAthleticStance, EQUIPMENT_GRIPS } from '../lobby/avatar.js';

const clamp = THREE.MathUtils.clamp;

const DIFFICULTIES = {
  easy:   { label: 'Easy',   maxPuck: 7.4,  baseHit: 3.6, botSpeed: 2.9, botReact: 0.24, botError: 0.34, winScore: 7 },
  medium: { label: 'Medium', maxPuck: 9.4,  baseHit: 4.5, botSpeed: 4.6, botReact: 0.13, botError: 0.16, winScore: 7 },
  hard:   { label: 'Hard',   maxPuck: 11.4, baseHit: 5.4, botSpeed: 6.5, botReact: 0.06, botError: 0.07, winScore: 7 },
  expert: { label: 'Expert', maxPuck: 13.4, baseHit: 6.2, botSpeed: 8.6, botReact: 0.02, botError: 0.02, winScore: 7 },
};

export function createNeonAirHockey(ctx) {
  const id = 'neon-air-hockey';
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#141a26');
  scene.fog = new THREE.Fog('#141a26', 24, 52);
  scene.add(new THREE.HemisphereLight(0xeef2fb, 0x39404f, 1.35));
  const key = new THREE.DirectionalLight(0xfff4e4, 1.65);
  key.position.set(3, 15, 7);
  scene.add(key);
  // Two warm lamps over the playfield, as a linear pendant would cast.
  const LAMP = 7;
  const p1GlowLight = new THREE.PointLight(0xfff1dc, LAMP, 12, 1.6);
  p1GlowLight.position.set(0, 4.2, 1.8);
  scene.add(p1GlowLight);
  const p2GlowLight = new THREE.PointLight(0xfff1dc, LAMP, 12, 1.6);
  p2GlowLight.position.set(0, 4.2, -1.8);
  scene.add(p2GlowLight);

  const camera = new THREE.PerspectiveCamera(46, innerWidth / innerHeight, .1, 80);
  // Landscape: a three-quarter view from behind the player. Portrait phones
  // get a steeper view so the long table fills the tall screen.
  camera.userData.customFit = true;
  let framedAspect = 0;
  function frameCamera() {
    const aspect = innerWidth / Math.max(1, innerHeight);
    if (Math.abs(aspect - framedAspect) < .01) return;
    framedAspect = aspect;
    if (aspect < .9) {
      const width = 6.2, fov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(27))));
      const vfov = Math.max(fov, THREE.MathUtils.radToDeg(2 * Math.atan((width / 2) / (11.6 * aspect))));
      camera.fov = Math.min(80, vfov);
      camera.position.set(0.35, 11.4, 6.8);
      camera.lookAt(0, 0, 0.35);
    } else {
      camera.fov = 46;
      camera.position.set(2.2, 13.4, 11.2);
      camera.lookAt(0, -.9, -.2);
    }
  }
  frameCamera();

  // Play dimensions are unchanged. The table is built at real proportions
  // (a 2.3 m tournament table is 3.2 units per metre here), so people are
  // drawn at FIG scale, stand at their ends, and table height is real.
  const W = 4.2, D = 7.4, GOAL_W = 1.5, PR = .19, MR = .29;
  const FIG = 3.3, FLOOR_Y = -2.6, STAND_Z = D / 2 + .7;
  // A player can lean about 0.9 m past the end rail, so mallets stay in reach.
  const REACH_Z = .8;

  const lacquer = new THREE.MeshStandardMaterial({ color: 0x14171e, roughness: .26, metalness: .18 });
  // Brass reads as brass with or without an environment map (phones run without).
  const brass = new THREE.MeshStandardMaterial({ color: 0xdcc38c, metalness: .5, roughness: .34 });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), pbr('carpet', { color: 0x2a303c, repeat: 7, roughness: .9 }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = FLOOR_Y;
  scene.add(floor);
  const rug = new THREE.Mesh(new THREE.PlaneGeometry(W + 6.5, D + 7.5), new THREE.MeshStandardMaterial({ color: 0x1c2640, roughness: .95 }));
  rug.rotation.x = -Math.PI / 2; rug.position.y = FLOOR_Y + .01; scene.add(rug);
  const rugBorder = new THREE.Mesh(new THREE.RingGeometry(.98, 1, 4, 1, Math.PI / 4), new THREE.MeshStandardMaterial({ color: 0xb89a5c, roughness: .6, metalness: .3 }));
  rugBorder.rotation.x = -Math.PI / 2; rugBorder.scale.set((W + 6.1) / Math.SQRT2, (D + 7.1) / Math.SQRT2, 1);
  rugBorder.position.y = FLOOR_Y + .02; scene.add(rugBorder);

  // Playfield: ivory lacquer with a fine air-hole grid and painted markings.
  const field = document.createElement('canvas'); field.width = 1024; field.height = Math.round(1024 * D / W);
  {
    const g = field.getContext('2d'), fw = field.width, fh = field.height, u = fw / W;
    const grd = g.createLinearGradient(0, 0, fw, fh); grd.addColorStop(0, '#f4f1ea'); grd.addColorStop(1, '#e9e5dc');
    g.fillStyle = grd; g.fillRect(0, 0, fw, fh);
    g.fillStyle = 'rgba(70,72,80,.32)';
    for (let y = 10; y < fh; y += 20) for (let x = 10 + ((y / 20) % 2) * 10; x < fw; x += 20) { g.beginPath(); g.arc(x, y, 1.4, 0, 7); g.fill(); }
    const cx = fw / 2, cy = fh / 2;
    g.lineCap = 'round';
    g.strokeStyle = '#7c1f2f'; g.lineWidth = .05 * u; g.beginPath(); g.moveTo(0, cy); g.lineTo(fw, cy); g.stroke();
    g.strokeStyle = '#24345a'; g.lineWidth = .035 * u;
    g.beginPath(); g.arc(cx, cy, .66 * u, 0, 7); g.stroke();
    g.beginPath(); g.arc(cx, cy, .07 * u, 0, 7); g.fillStyle = '#24345a'; g.fill();
    for (const s of [-1, 1]) {
      const gy = cy + s * D / 2 * u;
      g.beginPath(); g.arc(cx, gy, GOAL_W * .55 * u, s > 0 ? Math.PI : 0, s > 0 ? Math.PI * 2 : Math.PI); g.stroke();
      g.strokeStyle = '#7c1f2f'; g.lineWidth = .025 * u;
      g.beginPath(); g.moveTo(0, cy + s * D * .2 * u); g.lineTo(fw, cy + s * D * .2 * u); g.stroke();
      g.strokeStyle = '#24345a'; g.lineWidth = .035 * u;
    }
    g.strokeStyle = 'rgba(36,52,90,.55)'; g.lineWidth = .02 * u; g.strokeRect(.06 * u, .06 * u, fw - .12 * u, fh - .12 * u);
  }
  const fieldTex = new THREE.CanvasTexture(field); fieldTex.colorSpace = THREE.SRGBColorSpace; fieldTex.anisotropy = 4;
  const deck = new THREE.Mesh(new THREE.BoxGeometry(W, .12, D), [lacquer, lacquer, new THREE.MeshPhysicalMaterial({ map: fieldTex, roughness: .32, clearcoat: .6, clearcoatRoughness: .18 }), lacquer, lacquer, lacquer]);
  deck.position.y = -.06;
  scene.add(deck);

  // Rails: black lacquer with brushed brass caps; the end rails leave real
  // goal openings with a brass crossbar and a dark slot beneath.
  const railMat = lacquer;
  for (const sx of [-1, 1]) {
    const r = new THREE.Mesh(new THREE.BoxGeometry(.26, .34, D + .52), railMat);
    r.position.set(sx * (W / 2 + .13), .09, 0); scene.add(r);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(.06, .02, D + .5), brass);
    cap.position.set(sx * (W / 2 + .05), .265, 0); scene.add(cap);
  }
  const endSeg = (W - GOAL_W) / 2;
  for (const sz of [-1, 1]) {
    for (const sx of [-1, 1]) {
      const r = new THREE.Mesh(new THREE.BoxGeometry(endSeg + .26, .34, .26), railMat);
      r.position.set(sx * (GOAL_W / 2 + (endSeg + .26) / 2), .09, sz * (D / 2 + .13)); scene.add(r);
      const cap = new THREE.Mesh(new THREE.BoxGeometry(endSeg + .2, .02, .06), brass);
      cap.position.set(r.position.x, .265, sz * (D / 2 + .05)); scene.add(cap);
    }
    const bar = new THREE.Mesh(new THREE.BoxGeometry(GOAL_W + .04, .06, .26), brass);
    bar.position.set(0, .24, sz * (D / 2 + .13)); scene.add(bar);
    const slot = new THREE.Mesh(new THREE.BoxGeometry(GOAL_W, .2, .26), new THREE.MeshBasicMaterial({ color: 0x050608 }));
    slot.position.set(0, .0, sz * (D / 2 + .13)); scene.add(slot);
    // Puck return tray on the apron below each goal.
    const tray = new THREE.Mesh(new THREE.BoxGeometry(.9, .14, .34), lacquer);
    tray.position.set(0, -.62, sz * (D / 2 + .42)); scene.add(tray);
    const trayLip = new THREE.Mesh(new THREE.BoxGeometry(.94, .03, .36), brass);
    trayLip.position.set(0, -.54, sz * (D / 2 + .42)); scene.add(trayLip);
  }

  // Cabinet body, champagne band, tapered legs with brass sabots.
  const body = new THREE.Mesh(new THREE.BoxGeometry(W + .5, 1.0, D + .5), lacquer);
  body.position.y = -.62; scene.add(body);
  for (const y of [-.2, -1.06]) {
    const band = new THREE.Mesh(new THREE.BoxGeometry(W + .54, .035, D + .54), brass);
    band.position.y = y; scene.add(band);
  }
  const panelMat = new THREE.MeshStandardMaterial({ color: 0x1c2130, roughness: .34, metalness: .12 });
  for (const sx of [-1, 1]) for (const z of [-D / 4, D / 4]) {
    const inset = new THREE.Mesh(new THREE.BoxGeometry(.02, .56, D / 2 - .6), panelMat);
    inset.position.set(sx * (W / 2 + .26), -.63, z); scene.add(inset);
  }
  const legH = -1.12 - FLOOR_Y;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(.16, .1, legH, 4), lacquer);
    leg.rotation.y = Math.PI / 4; leg.position.set(sx * (W / 2 - .05), FLOOR_Y + legH / 2, sz * (D / 2 - .25)); scene.add(leg);
    const foot = new THREE.Mesh(new THREE.CylinderGeometry(.115, .12, .14, 4), brass);
    foot.rotation.y = Math.PI / 4; foot.position.set(leg.position.x, FLOOR_Y + .07, leg.position.z); scene.add(foot);
  }

  // Integrated scoring: amber digit displays set into both side rails.
  const scoreCanvas = document.createElement('canvas'); scoreCanvas.width = 256; scoreCanvas.height = 224;
  const scoreTex = new THREE.CanvasTexture(scoreCanvas); scoreTex.colorSpace = THREE.SRGBColorSpace;
  const scoreMat = new THREE.MeshBasicMaterial({ map: scoreTex });
  let scoreFlash = 0;
  function drawScore(a, b) {
    const g = scoreCanvas.getContext('2d');
    g.fillStyle = '#07080b'; g.fillRect(0, 0, 256, 224);
    g.strokeStyle = '#c9ab6e'; g.lineWidth = 5; g.strokeRect(3, 3, 250, 218);
    g.font = "600 26px Georgia, serif"; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#c9b38a';
    g.fillText('HOUSE', 128, 34); g.fillText('YOU', 128, 190);
    g.font = "700 64px 'Courier New', monospace"; g.fillStyle = scoreFlash > 0 ? '#fff1cf' : '#f0b45c';
    g.fillText(String(b).padStart(2, '0'), 128, 84); g.fillText(String(a).padStart(2, '0'), 128, 142);
    g.fillStyle = 'rgba(201,171,110,.5)'; g.fillRect(40, 112, 176, 2);
    scoreTex.needsUpdate = true;
  }
  // Each unit sits on the side rail at the centre line, its glass tilted up
  // toward the near player so both scores read from the table.
  for (const sx of [-1, 1]) {
    const housing = new THREE.Group();
    housing.position.set(sx * (W / 2 + .2), .27, 0); housing.rotation.x = -.55; scene.add(housing);
    const box = new THREE.Mesh(new THREE.BoxGeometry(.34, .5, .16), lacquer); box.position.set(0, .25, 0); housing.add(box);
    const face = new THREE.Mesh(new THREE.PlaneGeometry(.3, .26), scoreMat); face.position.set(0, .27, .081); housing.add(face);
    const lip = new THREE.Mesh(new THREE.BoxGeometry(.36, .02, .18), brass); lip.position.set(0, .51, 0); housing.add(lip);
  }
  drawScore(0, 0);

  // Puck: red polycarbonate with a moulded top ring.
  const puckGroup = new THREE.Group();
  const puckBody = new THREE.Mesh(
    new THREE.CylinderGeometry(PR, PR, .09, 32),
    new THREE.MeshPhysicalMaterial({ color: 0xa3202c, roughness: 0.3, clearcoat: .5, clearcoatRoughness: .3 })
  );
  puckBody.position.y = .05;
  puckGroup.add(puckBody);
  const puckRim = new THREE.Mesh(
    new THREE.TorusGeometry(PR * 0.72, 0.012, 8, 32),
    new THREE.MeshStandardMaterial({ color: 0x7d1820, roughness: .4 })
  );
  puckRim.rotation.x = Math.PI / 2;
  puckRim.position.y = .095;
  puckGroup.add(puckRim);
  const puckShadow = new THREE.Mesh(
    new THREE.CircleGeometry(PR * 1.28, 20),
    new THREE.MeshBasicMaterial({ color: 0x0a0c12, transparent: true, opacity: 0.32, depthWrite: false })
  );
  puckShadow.rotation.x = -Math.PI / 2;
  puckShadow.position.y = 0.012;
  scene.add(puckShadow);
  scene.add(puckGroup);

  const makeMallet = col => {
    const g = new THREE.Group();
    const shadow = new THREE.Mesh(
      new THREE.CircleGeometry(MR * 1.18, 20),
      new THREE.MeshBasicMaterial({ color: 0x0a0c12, transparent: true, opacity: 0.3, depthWrite: false })
    );
    shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.011; g.add(shadow);
    const plastic = new THREE.MeshPhysicalMaterial({ color: col, roughness: .34, clearcoat: .6, clearcoatRoughness: .25 });
    const base = new THREE.Mesh(new THREE.CylinderGeometry(MR, MR * 1.04, .12, 32), plastic);
    base.position.y = .065; g.add(base);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(MR * 0.8, 0.018, 8, 32), brass);
    ring.rotation.x = Math.PI / 2; ring.position.y = .128; g.add(ring);
    const knob = new THREE.Mesh(new THREE.CylinderGeometry(.1, .12, .2, 24), plastic);
    knob.position.y = .22; g.add(knob);
    const knobTop = new THREE.Mesh(new THREE.SphereGeometry(.1, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), plastic);
    knobTop.position.y = .32; g.add(knobTop);
    scene.add(g);
    return g;
  };
  const p1Mesh = makeMallet(0x24345a);
  const p2Mesh = makeMallet(0x6e1f36);
  const playerFigure = createEquipmentAvatar(scene, Save.settings.avatar, 'Air Hockey player', FIG);
  const opponentFigure = createEquipmentAvatar(scene, { gender: 'male', outfit: 'smart', hairStyle: 'short', skinColor: '#bd8461', hairColor: '#17110e', clothingColor: '#34383f', pantsColor: '#1a2033' }, 'Air Hockey opponent', FIG);
  const malletGrip = new THREE.Vector3();
  const stance = { p1: -0.36, p2: 0.36 };
  const stanceZ = { p1: STAND_Z, p2: STAND_Z };
  const railRest = new THREE.Vector3(), restPole = new THREE.Vector3(), gripPole = new THREE.Vector3(), gripFingers = new THREE.Vector3();
  // Each player stands on their right-shoulder side, steps forward dynamically
  // as the mallet pushes toward center, bends into an athletic stance, and
  // keeps the free hand planted along the end rail for balance.
  function poseFigure(fig, key, m, side, dt) {
    const targetX = clamp(m.x - side * 0.36, -W / 2 - 0.3, W / 2 + 0.3);
    const dampK = 1 - Math.exp(-dt * 16);
    stance[key] += (targetX - stance[key]) * dampK;
    const push = clamp((D / 2 - Math.abs(m.z)) / (D / 2 - REACH_Z), 0, 1);
    const targetZ = THREE.MathUtils.lerp(STAND_Z, 3.55, push);
    stanceZ[key] += (targetZ - stanceZ[key]) * dampK;
    const reach = Math.abs(side * stanceZ[key] - m.z);
    const lean = clamp(0.22 + (reach - 0.85) * 0.34, 0.22, 0.88);
    const rig = fig.pose(stance[key], FLOOR_Y, side * stanceZ[key], side === 1 ? Math.PI : 0, lean, true);
    if (!rig) return;
    const dx = m.x - stance[key];
    const lateralLean = clamp(-side * (dx * 0.36 + m.vx * 0.025), -0.35, 0.35);
    const coilY = clamp(-side * (dx * 0.32 - push * 0.12), -0.45, 0.45);
    poseAthleticStance(rig, {
      crouch: 0.22 + push * 0.26,
      stride: push * 0.34,
      leanX: lateralLean,
      leanY: coilY,
      floorY: FLOOR_Y,
    });
    malletGrip.set(m.x, 0.34, m.z);
    gripPole.set(side * 1.2, -0.4, side * 0.8);
    gripFingers.copy(malletGrip).add(restPole.set(0, -0.3, -side * 0.3));
    poseAvatarArm(rig.right, malletGrip, gripPole, gripFingers, EQUIPMENT_GRIPS.mallet);
    railRest.set(clamp(stance[key] - side * 0.22, -1.8, 1.8), 0.28, side * (D / 2 + 0.16));
    poseAvatarArm(rig.left, railRest, restPole.set(-side * 0.8, -0.35, side * 0.5), null, EQUIPMENT_GRIPS.relaxed);
  }

  const fx = new Fx(scene, ctx.renderer.preset.particles, 280);
  let mode = 'bot'; // 'bot' | '2p' | 'practice'
  let difficulty = 'easy'; // Default to Easy for comfortable recreational play
  let state = 'menu'; // 'menu' | 'playing' | 'goal' | 'paused' | 'over'
  let p1 = { x: 0, z: 2.5, vx: 0, vz: 0 }, p2 = { x: 0, z: -2.5, vx: 0, vz: 0 };
  let pk = { x: 0, z: 0, vx: 0, vz: 0 };
  let p1Goals = 0, p2Goals = 0, score = 0, lives = 5, shotsFired = 0, elapsed = 0;
  let goalTimer = 0, goalMsg = '', botClock = 0, botErr = 0, botTargetX = 0, botTargetZ = -2.75;
  let p1SurgeTimer = 0, p2SurgeTimer = 0;
  let pointerActive = false, pointerTargetX = 0, pointerTargetZ = 2.5;

  // Separate 2P key tracking so P1 (WASD/Mouse) and P2 (Arrows) don't collide
  const keys = new Set();
  const onKeyDown = e => keys.add(e.code);
  const onKeyUp = e => keys.delete(e.code);
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);

  const ui = document.createElement('div');
  ui.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:12;font-family:system-ui,sans-serif;color:#fff';
  document.body.appendChild(ui);

  function renderUI() {
    if (state === 'menu') {
      ui.style.pointerEvents = 'auto';
      ui.innerHTML = `<div style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center;padding:12px;background:rgba(8,10,16,.62);backdrop-filter:blur(5px)">
        <div style="max-width:460px;width:100%;max-height:90dvh;overflow-y:auto;-webkit-overflow-scrolling:touch;touch-action:pan-y;background:linear-gradient(180deg,rgba(24,30,44,.97),rgba(14,18,28,.97));border:1px solid rgba(201,171,110,.65);border-radius:14px;padding:20px 22px;box-shadow:0 18px 48px rgba(0,0,0,.45)">
          <div style="font:600 26px Georgia,'Times New Roman',serif;color:#ead9ad;letter-spacing:.6px">Grand Air Hockey</div>
          <div style="font-size:12px;color:#a9b3c4;margin-top:4px;letter-spacing:.4px">Tournament table · first to seven · Easy is the default</div>
          <div style="margin-top:14px">
            <div style="font-size:12px;color:#cbd5e1;margin-bottom:6px">Difficulty:</div>
            <div style="display:flex;gap:6px;flex-wrap:wrap">
              ${['easy', 'medium', 'hard', 'expert'].map(d => `<button data-diff="${d}" style="flex:1;min-width:74px;padding:7px 8px;border-radius:8px;border:1px solid ${difficulty === d ? '#c9ab6e' : '#3a4356'};background:${difficulty === d ? 'linear-gradient(180deg,#e2c98f,#b8924f)' : '#1b2131'};color:${difficulty === d ? '#14171e' : '#cbd5e1'};font-weight:700;font-size:12px;cursor:pointer">${DIFFICULTIES[d].label}</button>`).join('')}
            </div>
          </div>
          <div style="display:flex;gap:8px;margin-top:16px;flex-wrap:wrap">
            <button data-mode="bot" style="flex:1;min-width:120px;padding:11px;border-radius:10px;border:0;background:linear-gradient(180deg,#e2c98f,#b8924f);color:#14171e;font-weight:800;cursor:pointer">VS BOT</button>
            <button data-mode="2p" style="flex:1;min-width:120px;padding:11px;border-radius:10px;border:0;background:#24345a;color:#f3efe7;font-weight:800;border:1px solid #3d5287;cursor:pointer">2-PLAYER</button>
            <button data-mode="practice" style="flex:1;min-width:120px;padding:11px;border-radius:10px;border:1px solid rgba(201,171,110,.7);background:transparent;color:#e2c98f;font-weight:800;cursor:pointer">PRACTICE</button>
          </div>
          <div style="margin-top:12px;font-size:11px;color:#94a3b8;line-height:1.5">
            <b>P1:</b> Mouse or WASD (SPACE to dash)<br>
            <b>P2 (2-Player):</b> Arrow Keys (ENTER to dash)<br>
            <b>Practice:</b> Unlimited rallies to master bank shots
          </div>
        </div>
      </div>`;
      return;
    }
    ui.style.pointerEvents = 'none';
    ui.innerHTML = `
      <div class="game-top-bar" style="position:absolute;top:64px;left:50%;transform:translateX(-50%);max-width:calc(100vw - 24px);display:flex;gap:8px;flex-wrap:nowrap;white-space:nowrap;justify-content:center;align-items:center;background:rgba(14,18,28,.86);border:1px solid rgba(201,171,110,.45);border-radius:12px;padding:6px 14px;font-size:13px">
        <span style="color:#e8eefb;font-weight:800">YOU ${p1Goals}</span>
        <span style="color:#94a3b8">vs</span>
        <span style="color:#e8d6a8;font-weight:800">${mode === 'practice' ? 'WALL' : (mode === '2p' ? 'P2' : 'HOUSE')} ${p2Goals}</span>
        <span style="padding:2px 8px;border-radius:6px;background:#1b2131;color:#e2c98f;font-size:11px;font-weight:800">${mode === 'practice' ? 'PRACTICE' : DIFFICULTIES[difficulty].label.toUpperCase()}</span>
        <button data-menu="1" style="pointer-events:auto;padding:3px 9px;border-radius:6px;border:1px solid #475569;background:#0f172a;color:#cbd5e1;font-size:11px;cursor:pointer">MODE</button>
      </div>
      ${state === 'goal' ? `<div style="position:absolute;top:40%;left:50%;transform:translate(-50%,-50%);background:rgba(14,18,28,.92);border:1px solid rgba(201,171,110,.75);border-radius:12px;padding:14px 28px;text-align:center;box-shadow:0 12px 36px rgba(0,0,0,.4)">
        <div style="font:600 28px Georgia,serif;color:#ead9ad">${goalMsg}</div>
      </div>` : ''}
    `;
  }

  ui.addEventListener('click', e => {
    const d = e.target.closest('[data-diff]')?.dataset.diff;
    if (d && DIFFICULTIES[d]) { difficulty = d; renderUI(); return; }
    const m = e.target.closest('[data-mode]')?.dataset.mode;
    if (m) { mode = m; Input.clear(); reset(); state = 'playing'; renderUI(); return; }
    if (e.target.closest('[data-menu]')) { state = 'menu'; renderUI(); }
  });

  const raycaster = new THREE.Raycaster();
  const tablePlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const pointerWorld = new THREE.Vector3();

  function resetPuck(dir = 1) {
    pk.x = 0; pk.z = 0;
    const spd = DIFFICULTIES[difficulty].baseHit * 0.68;
    pk.vx = (Math.random() - .5) * 1.4;
    pk.vz = dir * spd;
    p1SurgeTimer = 0; p2SurgeTimer = 0;
  }

  function reset() {
    p1 = { x: 0, z: 2.5, vx: 0, vz: 0 };
    p2 = { x: 0, z: -2.5, vx: 0, vz: 0 };
    p1Goals = 0; p2Goals = 0; score = 0; lives = 5; shotsFired = 0; elapsed = 0;
    goalTimer = 0; goalMsg = '';
    botClock = 0; botErr = 0; botTargetX = 0; botTargetZ = -2.65;
    p1SurgeTimer = 0; p2SurgeTimer = 0;
    pointerActive = false; pointerTargetX = 0; pointerTargetZ = p1.z;
    stance.p1 = p1.x - 0.36; stance.p2 = p2.x + 0.36;
    const initZ = THREE.MathUtils.lerp(STAND_Z, 3.55, clamp((D / 2 - Math.abs(p1.z)) / (D / 2 - REACH_Z), 0, 1));
    stanceZ.p1 = initZ; stanceZ.p2 = initZ;
    p2Mesh.visible = mode !== 'practice';
    p1Mesh.position.set(p1.x, 0, p1.z); p2Mesh.position.set(p2.x, 0, p2.z);
    resetPuck(1);
    updateHUD();
  }

  function updateHUD() {
    drawScore(p1Goals, p2Goals);
    const opp = mode === 'practice' ? 'WALL' : (mode === '2p' ? 'P2' : 'BOT');
    ctx.hud({
      score,
      lives: mode === 'practice' ? 5 : Math.max(0, 7 - p2Goals),
      level: `${mode === 'practice' ? 'PRACTICE' : DIFFICULTIES[difficulty].label.toUpperCase()} · ${p1Goals}-${p2Goals} ${opp}`,
      title: 'GRAND AIR HOCKEY',
    });
  }

  function hitMallet(m, r, prof) {
    const dx = pk.x - m.x, dz = pk.z - m.z;
    const dist = Math.hypot(dx, dz);
    if (dist > 0 && dist < PR + r) {
      const nx = dx / dist, nz = dz / dist;
      pk.x = m.x + nx * (PR + r + .012);
      pk.z = m.z + nz * (PR + r + .012);
      const mvx = clamp(m.vx, -8.5, 8.5);
      const mvz = clamp(m.vz, -8.5, 8.5);
      const rel = Math.hypot(pk.vx - mvx * 0.55, pk.vz - mvz * 0.55);
      const speed = clamp(Math.max(prof.baseHit, rel * 0.92 + 1.4), prof.baseHit, prof.maxPuck);
      pk.vx = nx * speed + mvx * 0.22;
      pk.vz = nz * speed + mvz * 0.22;
      const total = Math.hypot(pk.vx, pk.vz);
      if (total > prof.maxPuck) {
        pk.vx = (pk.vx / total) * prof.maxPuck;
        pk.vz = (pk.vz / total) * prof.maxPuck;
      }
      shotsFired++;
      fx.burst(puckGroup.position, 0xf3efe7, 5);
      Audio.sfx('hit', { vol: .4 });
    }
  }

  function poseFigures(dt) {
    poseFigure(playerFigure, 'p1', p1, 1, dt);
    if (mode === 'practice') opponentFigure.hide();
    else poseFigure(opponentFigure, 'p2', p2, -1, dt);
  }

  function update(dt) {
    frameCamera();
    // Both players are at the table on the mode menu too.
    if (state === 'menu') { poseFigures(Math.min(dt, .04)); return; }
    if (state === 'paused' || state === 'over') return;
    dt = Math.min(dt, .04);
    elapsed += dt;

    if (state === 'goal') {
      goalTimer -= dt;
      scoreFlash = Math.sin(elapsed * 14) > 0 ? 1 : 0; drawScore(p1Goals, p2Goals);
      poseFigures(dt);
      fx.update(dt, camera);
      if (goalTimer <= 0) {
        scoreFlash = 0; drawScore(p1Goals, p2Goals);
        state = 'playing';
        renderUI();
      }
      return;
    }

    const prof = DIFFICULTIES[difficulty];

    // P1 Control: smooth table-plane pointer/touch drag OR virtual stick / WASD
    const stickAxis = Input.axis();
    let kx = 0, ky = 0;
    if (keys.has('KeyA') || (mode !== '2p' && keys.has('ArrowLeft'))) kx -= 1;
    if (keys.has('KeyD') || (mode !== '2p' && keys.has('ArrowRight'))) kx += 1;
    if (keys.has('KeyW') || (mode !== '2p' && keys.has('ArrowUp'))) ky += 1;
    if (keys.has('KeyS') || (mode !== '2p' && keys.has('ArrowDown'))) ky -= 1;
    const ax = mode === '2p' ? (Input.stick.active ? Input.stick.x : kx) : (Math.abs(stickAxis.x) > 0.05 ? stickAxis.x : kx);
    const ay = mode === '2p' ? (Input.stick.active ? Input.stick.y : ky) : (Math.abs(stickAxis.y) > 0.05 ? stickAxis.y : ky);
    const manualAxis = Math.abs(ax) > 0.04 || Math.abs(ay) > 0.04;
    if (manualAxis) {
      pointerActive = false;
    } else if (mode !== '2p' && (Input.pointer.moved || Input.pointer.down)) {
      camera.updateMatrixWorld();
      raycaster.setFromCamera(new THREE.Vector2(Input.pointer.ndcX, Input.pointer.ndcY), camera);
      if (raycaster.ray.intersectPlane(tablePlane, pointerWorld)) {
        pointerTargetX = clamp(pointerWorld.x, -W / 2 + MR, W / 2 - MR);
        pointerTargetZ = clamp(pointerWorld.z, REACH_Z, D / 2 - MR);
        pointerActive = true;
      }
    }
    if (Input.pressed('fire')) {
      p1SurgeTimer = 0.12;
      shotsFired++;
    }
    let p1BaseVx = 0, p1BaseVz = 0;
    if (manualAxis) {
      const len = Math.max(1, Math.hypot(ax, ay));
      p1BaseVx = (ax / len) * 6.8;
      p1BaseVz = -(ay / len) * 6.8;
    } else if (pointerActive && mode !== '2p') {
      const blend = (1 - Math.exp(-dt * 24)) / Math.max(1e-4, dt);
      p1BaseVx = (pointerTargetX - p1.x) * blend;
      p1BaseVz = p1SurgeTimer > 0 ? 0 : (pointerTargetZ - p1.z) * blend;
      if (!Input.pointer.down && p1SurgeTimer > 0) pointerTargetZ = p1.z;
      if (!Input.pointer.down && Math.hypot(pointerTargetX - p1.x, pointerTargetZ - p1.z) < 0.015) {
        pointerActive = false;
      }
    }

    // P2 / Bot / Practice Control
    let p2BaseVx = 0, p2BaseVz = 0;
    if (mode === '2p') {
      let bx = 0, by = 0;
      if (keys.has('ArrowLeft') || keys.has('KeyJ')) bx -= 1;
      if (keys.has('ArrowRight') || keys.has('KeyL')) bx += 1;
      if (keys.has('ArrowUp') || keys.has('KeyI')) by += 1;
      if (keys.has('ArrowDown') || keys.has('KeyK')) by -= 1;
      const len = Math.hypot(bx, by) || 1;
      if (bx || by) {
        p2BaseVx = (bx / len) * 6.8;
        p2BaseVz = -(by / len) * 6.8;
      }
      if (keys.has('Enter') && p2SurgeTimer <= 0) p2SurgeTimer = 0.12;
    } else if (mode === 'bot') {
      botClock -= dt;
      const botTick = botClock <= 0;
      if (botTick) {
        botClock = prof.botReact;
        botErr = (Math.random() - .5) * prof.botError;
      }
      const puckBehindBot = pk.z < p2.z + PR * 0.5;
      if (puckBehindBot) {
        // Flank around the puck in X before dropping behind it so the bot never knocks it into its own goal.
        const clearDist = PR + MR + 0.24;
        const canFlankOut = Math.abs(pk.x) + clearDist < W / 2 - MR;
        const flankDir = canFlankOut ? (pk.x >= 0 ? 1 : -1) : (pk.x >= 0 ? -1 : 1);
        const flankX = clamp(pk.x + flankDir * clearDist, -W / 2 + MR, W / 2 - MR);
        const xClear = Math.abs(p2.x - pk.x) >= PR + MR + 0.14;
        botTargetX = flankX;
        botTargetZ = xClear
          ? clamp(pk.z - 0.36, -D / 2 + MR, -REACH_Z)
          : Math.max(p2.z, clamp(pk.z + PR + MR + 0.18, -D / 2 + MR, -REACH_Z));
      } else if (botTick) {
        botTargetX = pk.z < 0 ? clamp(pk.x + botErr, -W / 2 + MR, W / 2 - MR) : clamp(pk.x * .35 + botErr * .5, -1.1, 1.1);
        botTargetZ = pk.z < -REACH_Z ? clamp(pk.z - .22, -D / 2 + MR, -REACH_Z) : -2.65;
      }
      p2BaseVx = clamp((botTargetX - p2.x) / Math.max(dt, 0.008), -prof.botSpeed, prof.botSpeed);
      p2BaseVz = clamp((botTargetZ - p2.z) / Math.max(dt, 0.008), -prof.botSpeed * 0.85, prof.botSpeed * 0.85);
    }

    // Sub-stepped mallet surge + puck physics so fast strikes never tunnel
    const SUB = 3;
    const sdt = dt / SUB;
    for (let s = 0; s < SUB; s++) {
      const p1SurgeStep = p1SurgeTimer > 0 ? Math.min(sdt, p1SurgeTimer) : 0;
      p1SurgeTimer -= p1SurgeStep;
      const p1Ox = p1.x, p1Oz = p1.z;
      p1.x = clamp(p1.x + p1BaseVx * sdt, -W / 2 + MR, W / 2 - MR);
      p1.z = clamp(p1.z + p1BaseVz * sdt - p1SurgeStep * 3.8, REACH_Z, D / 2 - MR);
      p1.vx = (p1.x - p1Ox) / Math.max(0.004, sdt);
      p1.vz = (p1.z - p1Oz) / Math.max(0.004, sdt);

      if (mode !== 'practice') {
        const p2SurgeStep = p2SurgeTimer > 0 ? Math.min(sdt, p2SurgeTimer) : 0;
        p2SurgeTimer -= p2SurgeStep;
        const p2Ox = p2.x, p2Oz = p2.z;
        p2.x = clamp(p2.x + p2BaseVx * sdt, -W / 2 + MR, W / 2 - MR);
        p2.z = clamp(p2.z + p2BaseVz * sdt + p2SurgeStep * 3.8, -D / 2 + MR, -REACH_Z);
        p2.vx = (p2.x - p2Ox) / Math.max(0.004, sdt);
        p2.vz = (p2.z - p2Oz) / Math.max(0.004, sdt);
      }

      pk.x += pk.vx * sdt;
      pk.z += pk.vz * sdt;
      pk.vx *= Math.pow(.88, sdt);
      pk.vz *= Math.pow(.88, sdt);

      if (pk.x < -W / 2 + PR) { pk.x = -W / 2 + PR; pk.vx = Math.abs(pk.vx) * .92; Audio.sfx('blip'); }
      if (pk.x > W / 2 - PR) { pk.x = W / 2 - PR; pk.vx = -Math.abs(pk.vx) * .92; Audio.sfx('blip'); }

      if (pk.z < -D / 2 + PR) {
        if (mode !== 'practice' && Math.abs(pk.x) < GOAL_W / 2) {
          p1Goals++; score += 300;
          fx.burst(puckGroup.position, 0xd8bd72, 18);
          Audio.sfx('cheer');
          updateHUD();
          if (p1Goals >= prof.winScore) {
            state = 'over';
            ctx.achieve(`${id}:win`);
            ctx.gameOver(score + (difficulty === 'expert' ? 800 : difficulty === 'hard' ? 500 : 300));
            return;
          }
          state = 'goal'; goalTimer = 1.1; goalMsg = 'Goal! +300';
          resetPuck(1);
          renderUI();
          break;
        } else {
          pk.z = -D / 2 + PR;
          pk.vz = Math.abs(pk.vz) * .92;
          if (mode === 'practice') { score += 10; updateHUD(); Audio.sfx('blip'); }
        }
      } else if (pk.z > D / 2 - PR) {
        if (Math.abs(pk.x) < GOAL_W / 2) {
          if (mode === 'practice') {
            resetPuck(1);
          } else {
            p2Goals++; lives = Math.max(0, prof.winScore - p2Goals);
            fx.burst(puckGroup.position, 0xc9ab6e, 16);
            Audio.sfx('die');
            updateHUD();
            if (p2Goals >= prof.winScore) {
              state = 'over';
              ctx.gameOver(score);
              return;
            }
            state = 'goal'; goalTimer = 1.1; goalMsg = mode === '2p' ? 'Player 2 scores' : 'The house scores';
            resetPuck(-1);
            renderUI();
            break;
          }
        } else {
          pk.z = D / 2 - PR;
          pk.vz = -Math.abs(pk.vz) * .92;
        }
      }

      hitMallet(p1, MR, prof);
      if (mode !== 'practice') hitMallet(p2, MR, prof);
    }

    p1Mesh.position.set(p1.x, 0, p1.z);
    p2Mesh.position.set(p2.x, 0, p2.z);
    poseFigures(dt);
    puckGroup.position.set(pk.x, 0, pk.z);
    puckShadow.position.set(pk.x + 0.04, 0.012, pk.z + 0.04);
    fx.update(dt, camera);
  }

  return {
    id, title: 'GRAND AIR HOCKEY', scene, camera,
    start() { Save.countPlay(id); ctx.achieve(`${id}:play`); reset(); state = 'menu'; renderUI(); },
    update, render() {},
    pause() { if (state === 'playing' || state === 'goal') state = 'paused'; },
    resume() { if (state === 'paused') state = 'playing'; },
    restart() { reset(); state = 'playing'; renderUI(); },
    dispose() {
      playerFigure.dispose();
      opponentFigure.dispose();
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      ui.remove();
      fx.dispose();
      disposeTree(scene);
    },
    qa() {
      return {
        id, state, mode, difficulty, score, lives, level: p1Goals + 1,
        p1Goals, p2Goals, puckSpeed: Math.hypot(pk.vx, pk.vz),
        shotsFired, bullets: 0, player: [p1.x, 0, p1.z], elapsed,
      };
    },
  };
}

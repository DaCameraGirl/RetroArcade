import * as THREE from 'three';
import { Input } from '../core/input.js';
import { Audio } from '../core/audio.js';
import { Fx } from '../core/fx.js';
import { canvasTexture, disposeTree } from '../core/assets.js';
import { Save } from '../core/save.js';
import { createEquipmentAvatar, applyEquipmentPhase, EQUIPMENT_GRIPS } from '../lobby/avatar.js';

const clamp = THREE.MathUtils.clamp;

const CLUBS = [
  { name: 'DRIVER', maxPower: 34, loft: 0.34, roll: 0.72 },
  { name: '3-WOOD', maxPower: 28, loft: 0.42, roll: 0.65 },
  { name: '5-IRON', maxPower: 22, loft: 0.56, roll: 0.55 },
  { name: 'WEDGE', maxPower: 14, loft: 0.78, roll: 0.35 },
  { name: 'PUTTER', maxPower: 9.5, loft: 0.02, roll: 0.92 },
];

const HOLES = [
  { name: 'Hole 1 · Emerald Welcome', par: 3, tee: [0, 22], cup: [0, -18], dogleg: 0, bunkers: [[-4.5, -12, 2.4]], water: [], trees: [[-8, 6], [8, 2], [-7, -8], [7, -14]] },
  { name: 'Hole 2 · Pine Corridor', par: 4, tee: [0, 28], cup: [3.5, -24], dogleg: 2.5, bunkers: [[-3.5, -4, 2.6], [6.5, -18, 2.2]], water: [], trees: [[-7, 12], [7, 10], [-7, -10], [8, -6], [0, -30]] },
  { name: 'Hole 3 · Lagoon Carry', par: 3, tee: [0, 22], cup: [0, -19], dogleg: 0, bunkers: [[4.5, -16, 2.1]], water: [[0, -2, 11, 5.5]], trees: [[-8, 8], [8, 8], [-7, -15], [7, -15]] },
  { name: 'Hole 4 · Sunset Dogleg', par: 4, tee: [-4, 28], cup: [6, -24], dogleg: 4.5, bunkers: [[2, 0, 2.5], [9, -18, 2.4]], water: [[-6, -12, 5.5, 6]], trees: [[-9, 10], [8, 12], [-3, -24], [10, -8]] },
  { name: 'Hole 5 · Twin Bunkers', par: 3, tee: [0, 21], cup: [-2, -18], dogleg: -1.5, bunkers: [[-5, -13, 2.3], [2.5, -13, 2.3]], water: [], trees: [[-8, 4], [8, 4], [-7, -22], [6, -22]] },
  { name: 'Hole 6 · Ridgecrest', par: 5, tee: [0, 32], cup: [-3, -28], dogleg: -3.5, bunkers: [[4, 4, 2.8], [-6, -18, 2.6]], water: [[5.5, -12, 5, 6]], trees: [[-9, 14], [9, 12], [-9, -8], [8, -24]] },
  { name: 'Hole 7 · Island Green', par: 3, tee: [0, 22], cup: [0, -17], dogleg: 0, bunkers: [], water: [[-7, -17, 4.2, 6.5], [7, -17, 4.2, 6.5], [0, -5, 10, 4.5]], trees: [[-9, 8], [9, 8]] },
  { name: 'Hole 8 · Royal Bend', par: 4, tee: [5, 28], cup: [-5, -24], dogleg: -4.2, bunkers: [[-1, -2, 2.5], [-8, -19, 2.2]], water: [[6, -10, 5, 5.5]], trees: [[9, 10], [-8, 12], [-9, -6], [3, -26]] },
  { name: 'Hole 9 · Championship Finale', par: 5, tee: [0, 32], cup: [0, -28], dogleg: 2.0, bunkers: [[-5, -2, 2.6], [5, -14, 2.6], [-4, -23, 2.1]], water: [[6.5, -24, 4.5, 5]], trees: [[-9, 14], [9, 14], [-8, -12], [8, -4]] },
];

function makeFairwayTexture() {
  const tex = canvasTexture(256, 512, (g, w, h) => {
    for (let y = 0; y < h; y += 32) {
      g.fillStyle = (y / 32) % 2 === 0 ? '#2ea843' : '#259138';
      g.fillRect(0, y, w, 32);
    }
    for (let i = 0; i < 900; i++) {
      g.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.05)';
      g.fillRect((i * 73) % w, (i * 139) % h, 2, 2);
    }
  });
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 5);
  return tex;
}

function makeSandTexture() {
  const tex = canvasTexture(128, 128, (g, w, h) => {
    g.fillStyle = '#ebd08c';
    g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 8) {
      g.fillStyle = 'rgba(180,140,70,0.16)';
      g.fillRect(0, y, w, 3);
    }
    for (let i = 0; i < 400; i++) {
      g.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.12)' : 'rgba(140,100,40,0.12)';
      g.fillRect((i * 53) % w, (i * 97) % h, 2, 2);
    }
  });
  return tex;
}

export function createRoyalGreensGolf(ctx) {
  const id = 'royal-greens-golf';
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#a2b6c1');
  scene.fog = new THREE.Fog('#8bd4ff', 36, 95);
  scene.add(new THREE.HemisphereLight(0xf5f1df, 0x596547, 1.65));
  const sun = new THREE.DirectionalLight(0xfff5d6, 2.0);
  sun.position.set(14, 26, 12);
  scene.add(sun);

  const camera = new THREE.PerspectiveCamera(48, innerWidth / innerHeight, 0.1, 140);
  const fx = new Fx(scene, ctx.renderer.preset.particles, 240);

  const courseGroup = new THREE.Group();
  scene.add(courseGroup);

  // Ball & shadow
  const BALL_R = 0.13;
  const ball = new THREE.Mesh(
    new THREE.SphereGeometry(BALL_R, 16, 14),
    new THREE.MeshPhysicalMaterial({ color: 0xf8fafc, roughness: 0.22, clearcoat: 0.85 })
  );
  scene.add(ball);
  const fairwayTex = makeFairwayTexture();
  const sandTex = makeSandTexture();
  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.16, 12),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.35 })
  );
  shadow.rotation.x = -Math.PI / 2;
  scene.add(shadow);

  // Aim arrow & trajectory dots
  const aimArrow = new THREE.Mesh(
    new THREE.ConeGeometry(0.16, 0.7, 8),
    new THREE.MeshBasicMaterial({ color: 0xd8bd72 })
  );
  aimArrow.rotation.x = -Math.PI / 2;
  scene.add(aimArrow);

  const trajDots = [];
  for (let i = 0; i < 12; i++) {
    const d = new THREE.Mesh(new THREE.SphereGeometry(0.05, 6, 6), new THREE.MeshBasicMaterial({ color: 0x6fae8c, transparent: true, opacity: 0.75 - i * 0.05 }));
    scene.add(d);
    trajDots.push(d);
  }

  // UI Overlay
  const ui = document.createElement('div');
  ui.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:20;font-family:system-ui,sans-serif;color:#fff';
  ui.innerHTML = `
    <div class="game-top-bar" style="position:fixed;top:56px;left:50%;transform:translateX(-50%);max-width:calc(100vw - 24px);display:flex;gap:6px;pointer-events:auto;background:rgba(8,20,14,.9);padding:6px 10px;border-radius:12px;border:1px solid rgba(57,255,154,.45);align-items:center;font-size:12px;flex-wrap:wrap;justify-content:center">
      <button data-rg="mode:tour" style="background:#6fae8c;color:#052e16;border:none;border-radius:6px;padding:6px 8px;min-height:34px;font-weight:800;cursor:pointer">9-HOLE TOUR</button>
      <button data-rg="mode:range" style="background:#1e293b;color:#fff;border:none;border-radius:6px;padding:6px 8px;min-height:34px;font-weight:700;cursor:pointer">DRIVING RANGE</button>
      <button data-rg="mode:mini" style="background:#1e293b;color:#fff;border:none;border-radius:6px;padding:6px 8px;min-height:34px;font-weight:700;cursor:pointer">MINI GOLF</button>
      <span style="opacity:.4">|</span>
      <button data-rg="club" style="background:#0f172a;color:#d8bd72;border:1px solid #d8bd72;border-radius:6px;padding:6px 8px;min-height:34px;font-weight:700;cursor:pointer">CLUB: DRIVER</button>
      <button data-rg="traj" style="background:#0f172a;color:#8fb3d9;border:1px solid #8fb3d9;border-radius:6px;padding:6px 8px;min-height:34px;font-weight:700;cursor:pointer">ARC: ON</button>
      <button data-rg="diff" style="background:#0f172a;color:#fff;border:1px solid #64748b;border-radius:6px;padding:6px 8px;min-height:34px;font-weight:700;cursor:pointer">EASY</button>
    </div>
    <div id="rg-info" style="position:fixed;top:102px;left:16px;background:rgba(8,20,14,.84);padding:8px 12px;border-radius:10px;border:1px solid rgba(57,255,154,.3);font-size:12px;line-height:1.45"></div>
    <div id="rg-banner" style="position:fixed;top:120px;left:50%;transform:translateX(-50%);max-width:calc(100vw - 24px);text-align:center;font-size:24px;font-weight:900;color:#d8bd72;text-shadow:0 2px 12px rgba(0,0,0,.9);opacity:0;transition:opacity .25s"></div>
    <div class="game-power-bar" style="position:fixed;bottom:68px;left:50%;transform:translateX(-50%);width:min(260px,calc(100vw - 32px));height:18px;background:rgba(8,20,14,.92);border:2px solid #475569;border-radius:10px;overflow:hidden">
      <div id="rg-power" style="height:100%;width:0%;background:linear-gradient(90deg,#6fae8c,#d8bd72,#ff3b52)"></div>
    </div>
  `;
  document.body.appendChild(ui);

  let mode = 'tour', difficulty = 'easy', showTraj = true;
  let holeIdx = 0, clubIdx = 0, strokes = 0, totalStrokes = 0, totalPar = 0, score = 0;
  let shotsFired = 0, bannerTimer = 0;
  let aimAngle = 0, power = 0, powerDir = 1, charging = false, wasDown = false;
  let moving = false, windX = 0, windZ = 0, roundComplete = false;
  const ballPos = new THREE.Vector3();
  const ballVel = new THREE.Vector3();
  const lastSafe = new THREE.Vector3();
  const strikeAnchor = new THREE.Vector3();
  const golfer = createEquipmentAvatar(scene, Save.settings.avatar, 'Royal Greens golfer');
  const club = new THREE.Group();
  club.name = 'Golf club';
  const shaftMat = new THREE.MeshStandardMaterial({ color: 0xb7babe, metalness: .82, roughness: .25 });
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(.016, .012, .93, 12), shaftMat);
  shaft.position.y = .48;
  club.add(shaft);
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(.027, .025, .22, 12),
    new THREE.MeshStandardMaterial({ color: 0x26282a, roughness: .74 }));
  grip.position.y = .95;
  club.add(grip);
  const clubHead = new THREE.Mesh(new THREE.BoxGeometry(.19, .054, .10), shaftMat);
  clubHead.position.x = -.06;
  club.add(clubHead);
  club.visible = false;
  scene.add(club);
  const clubUp = new THREE.Vector3(0, 1, 0);
  const forward = new THREE.Vector3(), stanceSide = new THREE.Vector3(), shaftAngle = new THREE.Vector3();
  let strokeAge = Infinity, strokeAim = 0, backswing = 0;
  let curHole = HOLES[0];
  let miniWalls = [];

  function setBanner(text, color = '#d8bd72') {
    const el = ui.querySelector('#rg-banner');
    if (!el) return;
    el.textContent = text;
    el.style.color = color;
    el.style.opacity = '1';
    bannerTimer = 2.0;
  }

  function terrainHeight(x, z) {
    if (mode === 'mini' || mode === 'range') return 0;
    return Math.sin(x * 0.14 + holeIdx) * 0.28 + Math.cos(z * 0.09) * 0.22;
  }

  function buildCourse() {
    while (courseGroup.children.length) {
      const c = courseGroup.children[0];
      courseGroup.remove(c);
      disposeTree(c);
    }
    miniWalls = [];

    // Rough base
    const rough = new THREE.Mesh(
      new THREE.PlaneGeometry(44, 78),
      new THREE.MeshStandardMaterial({ color: 0x256d2c, roughness: 0.92 })
    );
    rough.rotation.x = -Math.PI / 2;
    rough.position.y = -0.02;
    courseGroup.add(rough);

    if (mode === 'range') {
      curHole = { name: 'Driving Range', par: 3, tee: [0, 26], cup: [0, -24], dogleg: 0, bunkers: [], water: [], trees: [[-12, 0], [12, 0], [-12, -16], [12, -16]] };
      for (const [rz, col, lbl] of [[6, 0x6fae8c], [-6, 0xd8bd72], [-20, 0xc48b9f]]) {
        const ring = new THREE.Mesh(new THREE.RingGeometry(2.4, 2.75, 28), new THREE.MeshBasicMaterial({ color: col, side: THREE.DoubleSide }));
        ring.rotation.x = -Math.PI / 2;
        ring.position.set(0, 0.03, rz);
        courseGroup.add(ring);
      }
      const fw = new THREE.Mesh(new THREE.PlaneGeometry(14, 62), new THREE.MeshStandardMaterial({ color: 0x2fa844, roughness: 0.85 }));
      fw.rotation.x = -Math.PI / 2;
      fw.position.y = 0.01;
      courseGroup.add(fw);
    } else if (mode === 'mini') {
      curHole = { name: 'Royal Mini Golf', par: 3, tee: [0, 14], cup: [0, -14], dogleg: 0, bunkers: [], water: [], trees: [] };
      const lane = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.1, 32), new THREE.MeshStandardMaterial({ color: 0x5b7756, roughness: .91 }));
      lane.position.y = -0.04;
      courseGroup.add(lane);
      const borderMat = new THREE.MeshStandardMaterial({ color: 0x9e957a, metalness: .52, roughness: .48 });
      for (const [bx, bz, bw, bd] of [[-2.7, 0, 0.3, 32], [2.7, 0, 0.3, 32], [0, -16.1, 5.7, 0.3], [0, 16.1, 5.7, 0.3], [-1.1, 2, 1.8, 0.4], [1.1, -5, 1.8, 0.4]]) {
        const w = new THREE.Mesh(new THREE.BoxGeometry(bw, 0.45, bd), borderMat);
        w.position.set(bx, 0.22, bz);
        courseGroup.add(w);
        miniWalls.push({ x: bx, z: bz, hx: bw * 0.5, hz: bd * 0.5 });
      }
    } else {
      curHole = HOLES[holeIdx];
      // Mowed striped fairway strip
      const fw = new THREE.Mesh(new THREE.PlaneGeometry(8.8, 56), new THREE.MeshStandardMaterial({ map: fairwayTex, roughness: 0.78 }));
      fw.rotation.x = -Math.PI / 2;
      fw.position.set(curHole.dogleg * 0.4, 0.01, 0);
      courseGroup.add(fw);

      // Putting green + darker fringe collar
      const fringe = new THREE.Mesh(new THREE.CircleGeometry(6.3, 32), new THREE.MeshStandardMaterial({ color: 0x268a39, roughness: 0.8 }));
      fringe.rotation.x = -Math.PI / 2;
      fringe.position.set(curHole.cup[0], 0.015, curHole.cup[1]);
      courseGroup.add(fringe);

      const green = new THREE.Mesh(new THREE.CircleGeometry(5.8, 32), new THREE.MeshStandardMaterial({ color: 0x45d15c, roughness: 0.65 }));
      green.rotation.x = -Math.PI / 2;
      green.position.set(curHole.cup[0], 0.02, curHole.cup[1]);
      courseGroup.add(green);

      // Tee-box markers + parked 3D Golf Cart
      for (const sx of [-1.4, 1.4]) {
        const teeMk = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), new THREE.MeshStandardMaterial({ color: 0xd8bd72, roughness: 0.3 }));
        teeMk.position.set(curHole.tee[0] + sx, 0.12, curHole.tee[1]);
        courseGroup.add(teeMk);
      }
      const cart = new THREE.Group();
      cart.position.set(curHole.tee[0] - 4.2, 0, curHole.tee[1] + 1.2);
      cart.rotation.y = 0.35;
      const cBody = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.55, 2.2), new THREE.MeshPhysicalMaterial({ color: 0xf8fafc, roughness: 0.25, clearcoat: 0.8 }));
      cBody.position.y = 0.55; cart.add(cBody);
      const cRoof = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.08, 1.85), new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 }));
      cRoof.position.set(0, 1.82, -0.05); cart.add(cRoof);
      for (const [px, pz] of [[-0.58, 0.72], [0.58, 0.72], [-0.58, -0.82], [0.58, -0.82]]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.05, 8), new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.6 }));
        post.position.set(px, 1.32, pz); cart.add(post);
      }
      for (const [wx, wz] of [[-0.68, 0.72], [0.68, 0.72], [-0.68, -0.75], [0.68, -0.75]]) {
        const w = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.16, 12), new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.85 }));
        w.rotation.z = Math.PI / 2; w.position.set(wx, 0.24, wz); cart.add(w);
      }
      const bag = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.14, 0.75, 10), new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.5 }));
      bag.position.set(0.22, 0.95, -0.95); bag.rotation.x = -0.25; cart.add(bag);
      courseGroup.add(cart);

      // Bunkers with rippled sand texture & grass lip
      for (const [bx, bz, br] of curHole.bunkers) {
        const sand = new THREE.Mesh(new THREE.CircleGeometry(br, 24), new THREE.MeshStandardMaterial({ map: sandTex, roughness: 0.95 }));
        sand.rotation.x = -Math.PI / 2;
        sand.position.set(bx, 0.025, bz);
        courseGroup.add(sand);
        const lip = new THREE.Mesh(new THREE.TorusGeometry(br, 0.14, 6, 24), new THREE.MeshStandardMaterial({ color: 0x2d8a3e, roughness: 0.88 }));
        lip.rotation.x = Math.PI / 2;
        lip.position.set(bx, 0.03, bz);
        courseGroup.add(lip);
      }

      // Water hazards with reflective shimmer
      for (const [wx, wz, ww, wd] of curHole.water) {
        const pond = new THREE.Mesh(new THREE.PlaneGeometry(ww, wd), new THREE.MeshPhysicalMaterial({ color: 0x0284c7, roughness: 0.08, metalness: 0.15, clearcoat: 1.0, transparent: true, opacity: 0.88 }));
        pond.rotation.x = -Math.PI / 2;
        pond.position.set(wx, 0.015, wz);
        courseGroup.add(pond);
      }
    }

    // Multi-tier lush trees
    for (const [tx, tz] of curHole.trees) {
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.32, 1.9, 10), new THREE.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.9 }));
      trunk.position.set(tx, 0.95, tz);
      courseGroup.add(trunk);
      for (const [oy, r, col] of [[2.2, 1.45, 0x15803d], [3.1, 1.15, 0x16a34a], [3.9, 0.8, 0x22c55e]]) {
        const crown = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 1), new THREE.MeshStandardMaterial({ color: col, roughness: 0.82 }));
        crown.position.set(tx, oy, tz);
        courseGroup.add(crown);
      }
    }

    // Cup & Flagstick
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.04, 16), new THREE.MeshBasicMaterial({ color: 0x0a0a0a }));
    cup.position.set(curHole.cup[0], 0.025, curHole.cup[1]);
    courseGroup.add(cup);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 2.5, 8), new THREE.MeshStandardMaterial({ color: 0xf8fafc }));
    pole.position.set(curHole.cup[0], 1.25, curHole.cup[1]);
    courseGroup.add(pole);
    const flag = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.38, 0.02), new THREE.MeshBasicMaterial({ color: 0xff3b52 }));
    flag.position.set(curHole.cup[0] + 0.33, 2.25, curHole.cup[1]);
    courseGroup.add(flag);
  }

  function autoSelectClub() {
    if (mode === 'mini') { clubIdx = 4; return; }
    const dist = Math.hypot(curHole.cup[0] - ballPos.x, curHole.cup[1] - ballPos.z);
    if (dist < 8) clubIdx = 4;
    else if (dist < 16) clubIdx = 3;
    else if (dist < 24) clubIdx = 2;
    else if (dist < 32) clubIdx = 1;
    else clubIdx = 0;
  }

  function setupHole() {
    strokeAge = Infinity;
    backswing = 0;
    buildCourse();
    strokes = 0;
    moving = false;
    ballPos.set(curHole.tee[0], terrainHeight(curHole.tee[0], curHole.tee[1]) + BALL_R, curHole.tee[1]);
    lastSafe.copy(ballPos);
    ball.position.copy(ballPos);
    aimAngle = Math.atan2(curHole.cup[0] - ballPos.x, curHole.cup[1] - ballPos.z);
    const windScale = difficulty === 'easy' ? 0.6 : 1.8;
    windX = (Math.random() - 0.5) * windScale;
    windZ = (Math.random() - 0.5) * windScale;
    autoSelectClub();
    syncButtons();
  }

  function syncButtons() {
    ui.querySelectorAll('[data-rg^="mode:"]').forEach(b => {
      const m = b.dataset.rg.split(':')[1];
      b.style.background = m === mode ? '#6fae8c' : '#1e293b';
      b.style.color = m === mode ? '#052e16' : '#fff';
    });
    const cBtn = ui.querySelector('[data-rg="club"]');
    if (cBtn) cBtn.textContent = `CLUB: ${CLUBS[clubIdx].name}`;
    const tBtn = ui.querySelector('[data-rg="traj"]');
    if (tBtn) tBtn.textContent = `ARC: ${showTraj ? 'ON' : 'OFF'}`;
    const dBtn = ui.querySelector('[data-rg="diff"]');
    if (dBtn) dBtn.textContent = difficulty.toUpperCase();
  }

  function startSession() {
    holeIdx = 0;
    totalStrokes = 0;
    totalPar = 0;
    score = 0;
    shotsFired = 0;
    roundComplete = false;
    setupHole();
  }

  function finishHole() {
    const diff = strokes - curHole.par;
    const holePts = Math.max(80, 320 - diff * 110);
    score += holePts;
    totalStrokes += strokes;
    totalPar += curHole.par;
    if (diff <= -1) ctx.achieve('royal-greens-golf:birdie');
    if (score >= 1200) ctx.achieve('royal-greens-golf:score');
    fx.burst(new THREE.Vector3(curHole.cup[0], 0.4, curHole.cup[1]), 0x6fae8c, 24);
    Audio.sfx('cheer');
    const label = strokes === 1 ? 'HOLE IN ONE!' : diff <= -2 ? 'EAGLE!' : diff === -1 ? 'BIRDIE!' : diff === 0 ? 'PAR' : `+${diff} BOGEY`;
    setBanner(`${label} (+${holePts})`, diff <= 0 ? '#6fae8c' : '#d8bd72');

    if (mode === 'tour') {
      holeIdx++;
      if (holeIdx >= HOLES.length) {
        roundComplete = true;
        updateHud();
        ctx.gameOver(score);
        return true;
      }
      setupHole();
    } else if (mode === 'range') {
      score += 150;
      setupHole();
    } else {
      roundComplete = true;
      updateHud();
      ctx.gameOver(score);
      return true;
    }
    return false;
  }

  function qaFinishHole() {
    strokes = curHole.par;
    return finishHole();
  }

  ui.addEventListener('click', e => {
    const btn = e.target.closest('[data-rg]');
    if (!btn) return;
    e.stopPropagation();
    const act = btn.dataset.rg;
    if (act.startsWith('mode:')) {
      mode = act.split(':')[1];
      startSession();
    } else if (act === 'club') {
      clubIdx = (clubIdx + 1) % CLUBS.length;
      syncButtons();
    } else if (act === 'traj') {
      showTraj = !showTraj;
      syncButtons();
    } else if (act === 'diff') {
      difficulty = difficulty === 'easy' ? 'pro' : 'easy';
      syncButtons();
    }
    Audio.sfx('select');
  });

  function swing() {
    if (moving) return;
    moving = true;
    strokes++;
    shotsFired++;
    lastSafe.copy(ballPos);
    strikeAnchor.copy(ballPos);
    strokeAim = aimAngle;
    strokeAge = 0;
    const club = CLUBS[clubIdx];
    const spd = club.maxPower * (0.28 + power * 0.72);
    ballVel.set(Math.sin(aimAngle) * spd, spd * club.loft, Math.cos(aimAngle) * spd);
    Audio.sfx('hit');
  }

  function addressBall(dt) {
    strokeAge += dt;
    const visible = !moving || strokeAge < .55;
    const aim = moving ? strokeAim : aimAngle;
    const anchor = moving ? strikeAnchor : ballPos;
    forward.set(Math.sin(aim), 0, Math.cos(aim));
    stanceSide.set(Math.cos(aim), 0, -Math.sin(aim));
    const x = anchor.x + stanceSide.x * .72, z = anchor.z + stanceSide.z * .72;
    const follow = moving ? Math.sin(clamp(strokeAge / .67, 0, 1) * Math.PI / 2) : 0;
    backswing = THREE.MathUtils.damp(backswing, charging && !moving ? Math.max(.13, power) : 0, 12, dt);
    const putter = clubIdx === CLUBS.length - 1;
    const rig = golfer.pose(x, terrainHeight(x, z), z, aim - Math.PI / 2 + follow * .38, .30 - follow * .18, visible);
    club.visible = !!rig;
    if (!rig) return;
    const amplitude = putter ? .34 : 1;
    clubHead.scale.set(1, putter ? .7 : 1, putter ? .83 : 1);
    club.position.copy(anchor).addScaledVector(forward, -.15 + amplitude * (follow * .85 - backswing * .66));
    club.position.addScaledVector(stanceSide, amplitude * follow * .43);
    club.position.y += -.06 + amplitude * (.86 * follow + .49 * backswing);
    shaftAngle.copy(stanceSide).multiplyScalar(.42 + follow * .2)
      .addScaledVector(forward, (backswing - follow) * .48);
    shaftAngle.y = .83 - amplitude * follow * .45;
    club.quaternion.setFromUnitVectors(clubUp, shaftAngle.normalize());
    const rightGrip = club.localToWorld(new THREE.Vector3(0, .91, 0));
    const leftGrip = club.localToWorld(new THREE.Vector3(0, 1.025, 0));
    const swingPhase = follow > 0.2 ? 'followThrough' : backswing > 0.15 ? 'prepare' : follow > 0.01 ? 'action' : 'idle';
    applyEquipmentPhase(rig, 'club', swingPhase, 1, {
      right: rightGrip,
      rightPole: forward.clone().multiplyScalar(-1).addScaledVector(clubUp, -.35),
      left: leftGrip,
      leftPole: forward.clone().addScaledVector(clubUp, -.45),
      leftGrip: EQUIPMENT_GRIPS.club,
    });
  }

  function updateHud() {
    const distYards = Math.round(Math.hypot(curHole.cup[0] - ballPos.x, curHole.cup[1] - ballPos.z) * 5);
    const info = ui.querySelector('#rg-info');
    if (info) {
      info.innerHTML = `<b>${curHole.name}</b> (Par ${curHole.par})<br>Distance: <b>${distYards} yds</b> · Wind: <b>${Math.round(Math.hypot(windX, windZ) * 4)} mph</b><br>Strokes: <b>${strokes}</b> · Score: <b>${score}</b>`;
    }
    ctx.hud({
      score,
      level: mode === 'tour' ? `HOLE ${holeIdx + 1}/9` : mode.toUpperCase(),
      lives: `PAR ${curHole.par}`,
      extra: `STROKES ${strokes}`,
    });
  }

  return {
    id, scene, camera,
    start() { startSession(); updateHud(); },
    pause() {},
    resume() {},
    restart() { startSession(); updateHud(); },
    dispose() { golfer.dispose(); ui.remove(); disposeTree(scene); },
    qaFinishHole,
    qa: () => ({ id, score, level: holeIdx + 1, strokes, totalStrokes, totalPar, shotsFired, mode, difficulty, club: CLUBS[clubIdx].name, power, moving, roundComplete }),
    update(dt) {
      if (bannerTimer > 0) {
        bannerTimer -= dt;
        if (bannerTimer <= 0) {
          const el = ui.querySelector('#rg-banner');
          if (el) el.style.opacity = '0';
        }
      }
      if (Input.pressed('special') || Input.pressed('alt')) {
        clubIdx = (clubIdx + 1) % CLUBS.length;
        syncButtons();
      }

      const moveX = Input.axis().x;
      if (!moving) {
        if (Math.abs(moveX) > 0.05) aimAngle -= moveX * dt * 1.45;
        else if (Math.abs(Input.look.dx) > 0) aimAngle -= Input.look.dx * 0.0025;

        const fireHeld = Input.down('fire') || Input.pointer.down;
        if (fireHeld) {
          charging = true;
          power += powerDir * dt * 1.1;
          if (power >= 1) { power = 1; powerDir = -1; }
          if (power <= 0.05) { power = 0.05; powerDir = 1; }
        } else if (charging && wasDown) {
          charging = false;
          swing();
          power = 0;
          powerDir = 1;
        }
        wasDown = fireHeld;

        aimArrow.visible = true;
        aimArrow.position.set(ballPos.x + Math.sin(aimAngle) * 1.1, ballPos.y + 0.15, ballPos.z + Math.cos(aimAngle) * 1.1);
        aimArrow.rotation.z = -aimAngle;

        const club = CLUBS[clubIdx];
        const previewSpd = club.maxPower * (charging ? 0.28 + power * 0.72 : 0.72);
        for (let i = 0; i < trajDots.length; i++) {
          trajDots[i].visible = showTraj;
          if (showTraj) {
            const t = (i + 1) * 0.09;
            trajDots[i].position.set(
              ballPos.x + Math.sin(aimAngle) * previewSpd * t,
              Math.max(0.05, ballPos.y + previewSpd * club.loft * t - 0.5 * 9.8 * t * t),
              ballPos.z + Math.cos(aimAngle) * previewSpd * t
            );
          }
        }
      } else {
        aimArrow.visible = false;
        trajDots.forEach(d => { d.visible = false; });

        // Ball physics
        const groundY = terrainHeight(ballPos.x, ballPos.z) + BALL_R;
        if (ballPos.y > groundY + 0.04) {
          ballVel.y -= 9.8 * dt;
          ballVel.x += windX * dt * 0.45;
          ballVel.z += windZ * dt * 0.45;
        }
        ballPos.addScaledVector(ballVel, dt);

        // Mini golf bumper collisions
        for (const w of miniWalls) {
          if (Math.abs(ballPos.x - w.x) < w.hx + BALL_R && Math.abs(ballPos.z - w.z) < w.hz + BALL_R) {
            const dx = Math.abs(ballPos.x - w.x) / w.hx;
            const dz = Math.abs(ballPos.z - w.z) / w.hz;
            if (dx > dz) {
              ballVel.x = -ballVel.x * 0.85;
              ballPos.x = w.x + Math.sign(ballPos.x - w.x || 1) * (w.hx + BALL_R);
            } else {
              ballVel.z = -ballVel.z * 0.85;
              ballPos.z = w.z + Math.sign(ballPos.z - w.z || 1) * (w.hz + BALL_R);
            }
            Audio.sfx('hit');
          }
        }

        const gy = terrainHeight(ballPos.x, ballPos.z) + BALL_R;
        if (ballPos.y <= gy) {
          ballPos.y = gy;
          if (ballVel.y < -1.2) {
            ballVel.y = -ballVel.y * 0.42;
            Audio.sfx('hit');
          } else {
            ballVel.y = 0;
          }
          // Surface friction
          const inBunker = curHole.bunkers.some(([bx, bz, br]) => Math.hypot(ballPos.x - bx, ballPos.z - bz) < br);
          const drag = inBunker ? 0.82 : 0.965;
          ballVel.x *= Math.pow(drag, dt * 60);
          ballVel.z *= Math.pow(drag, dt * 60);
        }

        // Water hazard check
        const inWater = curHole.water.some(([wx, wz, ww, wd]) => Math.abs(ballPos.x - wx) < ww * 0.5 && Math.abs(ballPos.z - wz) < wd * 0.5);
        if (inWater && ballPos.y <= gy + 0.08) {
          moving = false;
          strokes++;
          ballPos.copy(lastSafe);
          ballVel.set(0, 0, 0);
          setBanner('WATER HAZARD! +1 PENALTY', '#8fb3d9');
          Audio.sfx('lose');
          if (mode === 'tour' && strokes >= curHole.par + 5) {
            finishHole();
            return;
          }
        }

        const outOfBounds = mode === 'tour' &&
          (Math.abs(ballPos.x) > 22 || Math.abs(ballPos.z) > 39);
        if (outOfBounds && moving) {
          moving = false;
          strokes++;
          ballPos.copy(lastSafe);
          ballVel.set(0, 0, 0);
          setBanner('OUT OF BOUNDS! +1 PENALTY', '#ff7a2f');
          Audio.sfx('lose');
          if (strokes >= curHole.par + 5) {
            finishHole();
            return;
          }
        }

        // Cup capture
        const cupDist = Math.hypot(ballPos.x - curHole.cup[0], ballPos.z - curHole.cup[1]);
        const cupR = difficulty === 'easy' ? 0.55 : 0.38;
        const speedH = Math.hypot(ballVel.x, ballVel.z);
        if (!inWater && !outOfBounds && cupDist < cupR && speedH < 6.8 && ballPos.y <= gy + 0.35) {
          moving = false;
          ballVel.set(0, 0, 0);
          if (finishHole()) return;
        } else if (speedH < 0.14 && ballPos.y <= gy + 0.02) {
          moving = false;
          ballVel.set(0, 0, 0);
          autoSelectClub();
          syncButtons();
          if (mode === 'tour' && strokes >= curHole.par + 5) {
            setBanner(`MAX ${strokes} · PICK UP`, '#ff7a2f');
            if (finishHole()) return;
          }
        }
      }

      ball.position.copy(ballPos);
      addressBall(dt);
      shadow.position.set(ballPos.x, terrainHeight(ballPos.x, ballPos.z) + 0.03, ballPos.z);
      const pEl = ui.querySelector('#rg-power');
      if (pEl) pEl.style.width = `${Math.round(power * 100)}%`;

      // Smooth ball-following camera
      const followWeight = moving ? THREE.MathUtils.smoothstep(strokeAge, .24, .63) : 1;
      const subject = moving ? strikeAnchor.clone().lerp(ballPos, followWeight) : ballPos;
      const camBack = moving ? 5.2 + 1.3 * followWeight : 5.2;
      const targetCam = new THREE.Vector3(
        subject.x - Math.sin(aimAngle) * camBack,
        subject.y + 3.2,
        subject.z - Math.cos(aimAngle) * camBack
      );
      camera.position.lerp(targetCam, clamp(dt * 4.5, 0, 1));
      camera.lookAt(subject.x, subject.y + 0.4, subject.z);

      fx.update(dt);
      updateHud();
    },
  };
}

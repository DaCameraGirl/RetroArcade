import * as THREE from 'three';
import { Input } from '../core/input.js';
import { Audio } from '../core/audio.js';
import { Save } from '../core/save.js';
import { Fx } from '../core/fx.js';
import { canvasTexture, disposeTree } from '../core/assets.js';
import { avatarBone, loadCustomAvatar } from '../lobby/avatar.js';

const clamp = THREE.MathUtils.clamp;
const damp = THREE.MathUtils.damp;

const CAB_W = 3.8;
const CAB_D = 3.0;
const CAB_H = 3.0;
const CHUTE_X = -1.25;
const CHUTE_Z = 0.92;
const CHUTE_R = 0.56;
const RAIL_Y = 2.72;
const REST_Y = 2.28;
const DROP_Y = 0.42;

const PRIZE_CATALOG = [
  { id: 'cheetah-plush', name: 'Royal Cheetah Plush', rarity: 'rare', pts: 600, weight: 1.08, grip: 0.78, color: 0xd9a84e },
  { id: 'crown-bear', name: 'Crown Velvet Bear', rarity: 'rare', pts: 550, weight: 1.05, grip: 0.80, color: 0x243a63 },
  { id: 'panda-plush', name: 'Bamboo Panda Plush', rarity: 'uncommon', pts: 350, weight: 0.96, grip: 0.88, color: 0xf4f1ea },
  { id: 'bunny-plush', name: 'Pearl Bunny Plush', rarity: 'uncommon', pts: 320, weight: 0.90, grip: 0.90, color: 0xe6d8cc },
  { id: 'teddy-champagne', name: 'Champagne Teddy', rarity: 'common', pts: 200, weight: 0.88, grip: 0.94, color: 0xc9a87c },
  { id: 'teddy-rose', name: 'Rosewood Teddy', rarity: 'common', pts: 200, weight: 0.88, grip: 0.94, color: 0xa66a78 },
  { id: 'teddy-cocoa', name: 'Velvet Cocoa Teddy', rarity: 'common', pts: 220, weight: 0.90, grip: 0.92, color: 0x735241 },
];

const RARITY_COLOR = { common: '#94a3b8', uncommon: '#6fae8c', rare: '#d9b86c' };

function cheetahTexture() {
  return canvasTexture(256, 256, (g, w, h) => {
    g.fillStyle = '#dfb057';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#241a12';
    for (let i = 0; i < 42; i++) {
      const x = ((i * 61) % (w - 20)) + 10;
      const y = ((i * 97) % (h - 20)) + 10;
      const r = 4 + (i % 5);
      g.beginPath();
      g.ellipse(x, y, r * 1.15, r * 0.85, (i % 6) * 0.5, 0, Math.PI * 2);
      g.fill();
      if (i % 3 === 0) {
        g.fillStyle = '#a8742a';
        g.beginPath(); g.arc(x, y, r * 0.45, 0, Math.PI * 2); g.fill();
        g.fillStyle = '#241a12';
      }
    }
  });
}

function marqueeTexture() {
  return canvasTexture(512, 96, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, w, h);
    gr.addColorStop(0, '#121c33'); gr.addColorStop(0.5, '#1e2c4a'); gr.addColorStop(1, '#121c33');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#d9b86c'; g.lineWidth = 6; g.strokeRect(5, 5, w - 10, h - 10);
    g.fillStyle = '#f8f5ee'; g.font = 'bold 34px Georgia, serif'; g.textAlign = 'center';
    g.fillText('GRAND CLAW BOUTIQUE', w / 2, h * 0.64);
  });
}

function createPlushGeometries() {
  return {
    torso: new THREE.SphereGeometry(0.21, 12, 10),
    belly: new THREE.SphereGeometry(0.13, 10, 8),
    head: new THREE.SphereGeometry(0.175, 12, 10),
    snout: new THREE.SphereGeometry(0.068, 8, 6),
    nose: new THREE.SphereGeometry(0.024, 6, 6),
    patch: new THREE.SphereGeometry(0.045, 6, 6),
    eye: new THREE.SphereGeometry(0.022, 6, 6),
    glint: new THREE.SphereGeometry(0.008, 4, 4),
    bunnyEar: new THREE.CapsuleGeometry(0.042, 0.19, 4, 8),
    bunnyInner: new THREE.CapsuleGeometry(0.024, 0.14, 4, 6),
    ear: new THREE.SphereGeometry(0.06, 8, 6),
    earInner: new THREE.SphereGeometry(0.032, 6, 6),
    arm: new THREE.CapsuleGeometry(0.052, 0.12, 4, 6),
    leg: new THREE.CapsuleGeometry(0.06, 0.11, 4, 6),
    tail: new THREE.CapsuleGeometry(0.03, 0.26, 4, 6),
    tailTip: new THREE.SphereGeometry(0.034, 6, 6),
    crown: new THREE.CylinderGeometry(0.085, 0.072, 0.08, 8),
    collar: new THREE.TorusGeometry(0.12, 0.018, 6, 16),
  };
}

function buildPlushMesh(def, cheetahTex, geos, sharedMats) {
  const g = new THREE.Group();
  const isCheetah = def.id === 'cheetah-plush';
  const isPanda = def.id === 'panda-plush';
  const isBunny = def.id === 'bunny-plush';
  const isCrown = def.id === 'crown-bear';

  if (!sharedMats.bodies[def.id]) {
    sharedMats.bodies[def.id] = isCheetah
      ? new THREE.MeshStandardMaterial({ map: cheetahTex, roughness: 0.88 })
      : new THREE.MeshStandardMaterial({ color: def.color, roughness: 0.86, metalness: 0.02 });
  }
  const bodyMat = sharedMats.bodies[def.id];
  const { darkMat, bellyLight, bellyDark, pinkMat, goldMat, glintMat } = sharedMats;
  const bellyMat = isPanda ? bellyDark : bellyLight;

  const torso = new THREE.Mesh(geos.torso, bodyMat);
  torso.scale.set(0.95, 1.08, 0.85); torso.position.y = 0.21; g.add(torso);
  const belly = new THREE.Mesh(geos.belly, bellyMat);
  belly.scale.set(0.9, 1.05, 0.45); belly.position.set(0, 0.20, 0.14); g.add(belly);
  const head = new THREE.Mesh(geos.head, bodyMat);
  head.position.set(0, 0.46, 0.02); g.add(head);
  const snout = new THREE.Mesh(geos.snout, isPanda ? bellyLight : bellyMat);
  snout.scale.set(1.2, 0.85, 0.95); snout.position.set(0, 0.42, 0.16); g.add(snout);
  const nose = new THREE.Mesh(geos.nose, darkMat);
  nose.position.set(0, 0.445, 0.215); g.add(nose);

  for (const sx of [-1, 1]) {
    if (isPanda) {
      const patch = new THREE.Mesh(geos.patch, darkMat);
      patch.scale.set(1.0, 1.15, 0.4); patch.position.set(sx * 0.062, 0.485, 0.162); g.add(patch);
    }
    const eye = new THREE.Mesh(geos.eye, darkMat);
    eye.position.set(sx * 0.062, 0.49, 0.175); g.add(eye);
    const glint = new THREE.Mesh(geos.glint, glintMat);
    glint.position.set(sx * 0.062 + 0.007, 0.498, 0.193); g.add(glint);
  }

  if (isBunny) {
    for (const sx of [-1, 1]) {
      const ear = new THREE.Mesh(geos.bunnyEar, bodyMat);
      ear.position.set(sx * 0.085, 0.68, -0.02); ear.rotation.z = sx * 0.14; g.add(ear);
      const inner = new THREE.Mesh(geos.bunnyInner, pinkMat);
      inner.position.set(sx * 0.085, 0.68, 0.01); inner.rotation.z = sx * 0.14; g.add(inner);
    }
  } else {
    const earMat = isPanda ? darkMat : bodyMat;
    for (const sx of [-1, 1]) {
      const ear = new THREE.Mesh(geos.ear, earMat);
      ear.scale.set(isCheetah ? 0.93 : 1, isCheetah ? 0.93 : 1, 0.65); ear.position.set(sx * 0.125, 0.60, 0.0); g.add(ear);
      const inner = new THREE.Mesh(geos.earInner, isCheetah ? darkMat : pinkMat);
      inner.position.set(sx * 0.125, 0.60, 0.032); g.add(inner);
    }
  }

  const limbMat = isPanda ? darkMat : bodyMat;
  for (const sx of [-1, 1]) {
    const arm = new THREE.Mesh(geos.arm, limbMat);
    arm.position.set(sx * 0.21, 0.26, 0.06); arm.rotation.z = sx * 0.45; arm.rotation.x = -0.3; g.add(arm);
    const leg = new THREE.Mesh(geos.leg, limbMat);
    leg.position.set(sx * 0.11, 0.08, 0.14); leg.rotation.x = Math.PI / 2 - 0.15; g.add(leg);
  }

  if (isCheetah) {
    const tail = new THREE.Mesh(geos.tail, bodyMat);
    tail.position.set(0.08, 0.18, -0.22); tail.rotation.x = -0.85; tail.rotation.z = -0.35; g.add(tail);
    const tip = new THREE.Mesh(geos.tailTip, darkMat);
    tip.position.set(0.16, 0.29, -0.34); g.add(tip);
  }
  if (isCrown) {
    const crown = new THREE.Mesh(geos.crown, goldMat);
    crown.position.set(0, 0.66, 0.01); g.add(crown);
  }
  if (def.rarity === 'rare') {
    const collar = new THREE.Mesh(geos.collar, goldMat);
    collar.rotation.x = Math.PI / 2; collar.position.set(0, 0.34, 0.02); g.add(collar);
  }
  g.traverse(o => { if (o.isMesh) o.userData.sharedAsset = true; });
  return g;
}

export function createClawCraneMania(ctx) {
  const id = 'claw-crane-mania';
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#1a1f2d');
  scene.fog = new THREE.Fog('#1a1f2d', 12, 28);

  scene.add(new THREE.HemisphereLight(0xfff4df, 0x3b3532, 1.45));
  const key = new THREE.DirectionalLight(0xfff6e5, 2.0);
  key.position.set(4, 9, 6);
  scene.add(key);
  const cabLight = new THREE.PointLight(0xffefc8, 6.5, 9, 1.6);
  cabLight.position.set(0, 2.75, 0.2);
  scene.add(cabLight);

  const camera = new THREE.PerspectiveCamera(44, innerWidth / innerHeight, 0.1, 40);
  let camView = 'front'; // 'front' | 'side' | 'top'
  const camViews = {
    front: { pos: new THREE.Vector3(0, 2.65, 5.9), look: new THREE.Vector3(0, 1.35, 0) },
    side: { pos: new THREE.Vector3(5.2, 2.35, 1.4), look: new THREE.Vector3(0, 1.2, 0) },
    top: { pos: new THREE.Vector3(0, 5.4, 2.1), look: new THREE.Vector3(0, 0.6, 0) },
  };
  camera.position.copy(camViews.front.pos);
  camera.lookAt(camViews.front.look);

  // Materials
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xc9a95c, metalness: 0.82, roughness: 0.24 });
  const walnutMat = new THREE.MeshStandardMaterial({ color: 0x3b2820, roughness: 0.55, metalness: 0.08 });
  const feltMat = new THREE.MeshStandardMaterial({ color: 0x18384a, roughness: 0.92 });
  const glassMat = new THREE.MeshPhysicalMaterial({ color: 0xdff0ff, transparent: true, opacity: 0.14, roughness: 0.05, metalness: 0.08, clearcoat: 1, depthWrite: false });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xdce3eb, metalness: 0.9, roughness: 0.16 });

  // Luxury cabinet base & floor felt
  const pedestal = new THREE.Mesh(new THREE.BoxGeometry(CAB_W + 0.36, 1.2, CAB_D + 0.36), walnutMat);
  pedestal.position.y = -0.66;
  scene.add(pedestal);
  const floor = new THREE.Mesh(new THREE.BoxGeometry(CAB_W, 0.12, CAB_D), feltMat);
  floor.position.y = -0.06;
  scene.add(floor);
  const goldTrim = new THREE.Mesh(new THREE.BoxGeometry(CAB_W + 0.42, 0.09, CAB_D + 0.42), brassMat);
  goldTrim.position.y = -0.08;
  scene.add(goldTrim);

  // Four brass corner pillars & roof canopy
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.14, CAB_H, 0.14), brassMat);
      post.position.set(sx * (CAB_W / 2 + 0.05), CAB_H / 2, sz * (CAB_D / 2 + 0.05));
      scene.add(post);
    }
  }
  const roof = new THREE.Mesh(new THREE.BoxGeometry(CAB_W + 0.44, 0.56, CAB_D + 0.44), walnutMat);
  roof.position.y = CAB_H + 0.28;
  scene.add(roof);
  const marquee = new THREE.Mesh(new THREE.PlaneGeometry(CAB_W + 0.1, 0.48), new THREE.MeshBasicMaterial({ map: marqueeTexture() }));
  marquee.position.set(0, CAB_H + 0.28, CAB_D / 2 + 0.23);
  scene.add(marquee);

  // Glass enclosure panels
  const backPanel = new THREE.Mesh(new THREE.PlaneGeometry(CAB_W, CAB_H), new THREE.MeshStandardMaterial({ color: 0x101828, roughness: 0.35, metalness: 0.4 }));
  backPanel.position.set(0, CAB_H / 2, -CAB_D / 2);
  scene.add(backPanel);
  for (const sx of [-1, 1]) {
    const sideGlass = new THREE.Mesh(new THREE.PlaneGeometry(CAB_D, CAB_H), glassMat);
    sideGlass.rotation.y = -sx * Math.PI / 2;
    sideGlass.position.set(sx * CAB_W / 2, CAB_H / 2, 0);
    scene.add(sideGlass);
  }
  const frontGlass = new THREE.Mesh(new THREE.PlaneGeometry(CAB_W, CAB_H), glassMat);
  frontGlass.position.set(0, CAB_H / 2, CAB_D / 2);
  scene.add(frontGlass);

  // Prize Delivery Chute (front-left) with hinged flap
  const chuteBox = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.52, 0.96), brassMat);
  chuteBox.position.set(CHUTE_X, 0.26, CHUTE_Z);
  scene.add(chuteBox);
  const chuteHole = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.56, 0.78), new THREE.MeshStandardMaterial({ color: 0x090d14, roughness: 0.95 }));
  chuteHole.position.set(CHUTE_X, 0.27, CHUTE_Z);
  scene.add(chuteHole);
  const chuteFlap = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.04, 0.70), new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4, metalness: 0.5 }));
  chuteFlap.position.set(CHUTE_X, 0.50, CHUTE_Z);
  scene.add(chuteFlap);

  // Moving Chrome Gantry Rails (X beam + Z trolley)
  const xRail = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, CAB_W - 0.1, 12), chromeMat);
  xRail.rotation.z = Math.PI / 2;
  xRail.position.set(0, RAIL_Y, 0);
  scene.add(xRail);
  const trolley = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.14, 0.28), brassMat);
  trolley.position.set(0, RAIL_Y, 0);
  scene.add(trolley);

  // Articulated 3-prong Claw Assembly
  const clawGroup = new THREE.Group();
  scene.add(clawGroup);
  const cableGeo = new THREE.CylinderGeometry(0.018, 0.018, 1, 8);
  cableGeo.translate(0, 0.5, 0);
  const cable = new THREE.Mesh(cableGeo, chromeMat);
  clawGroup.add(cable);
  const clawHead = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 0.20, 14), brassMat);
  clawGroup.add(clawHead);

  const prongs = [];
  for (let i = 0; i < 3; i++) {
    const a = (i * Math.PI * 2) / 3;
    const pivot = new THREE.Group();
    pivot.rotation.y = a;
    pivot.position.set(Math.cos(a) * 0.11, -0.08, Math.sin(a) * 0.11);
    const upper = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.26, 0.04), chromeMat);
    upper.position.set(0.06, -0.11, 0);
    upper.rotation.z = 0.45;
    const lower = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.22, 0.036), chromeMat);
    lower.position.set(0.08, -0.30, 0);
    lower.rotation.z = -0.38;
    pivot.add(upper, lower);
    clawGroup.add(pivot);
    prongs.push(pivot);
  }

  // Drop target reticle projected on floor directly below claw
  const reticle = new THREE.Mesh(
    new THREE.RingGeometry(0.18, 0.24, 24),
    new THREE.MeshBasicMaterial({ color: 0xd9b86c, transparent: true, opacity: 0.72, side: THREE.DoubleSide })
  );
  reticle.rotation.x = -Math.PI / 2;
  reticle.position.y = 0.02;
  scene.add(reticle);

  // Overlay UI
  const ui = document.createElement('div');
  ui.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:20;font-family:system-ui,sans-serif;color:#f8f5ee';
  ui.innerHTML = `
    <div class="game-top-bar" style="position:fixed;top:54px;left:50%;transform:translateX(-50%);display:flex;gap:6px;flex-wrap:wrap;justify-content:center;pointer-events:auto;background:rgba(13,20,36,.9);padding:6px 10px;border-radius:12px;border:1px solid rgba(217,184,108,.45);font-size:12px;align-items:center">
      <button data-cc="cam:front" style="background:#d9b86c;color:#0f172a;border:none;border-radius:6px;padding:5px 9px;font-weight:800;cursor:pointer">FRONT</button>
      <button data-cc="cam:side" style="background:#1e293b;color:#f8f5ee;border:none;border-radius:6px;padding:5px 9px;font-weight:700;cursor:pointer">SIDE</button>
      <button data-cc="cam:top" style="background:#1e293b;color:#f8f5ee;border:none;border-radius:6px;padding:5px 9px;font-weight:700;cursor:pointer">TOP</button>
      <span style="opacity:.35">|</span>
      <button data-cc="inv" style="background:#0f172a;color:#d9b86c;border:1px solid #d9b86c;border-radius:6px;padding:5px 9px;font-weight:700;cursor:pointer">COLLECTION</button>
    </div>
    <div id="cc-callout" style="position:fixed;top:114px;left:50%;transform:translateX(-50%);font-size:20px;font-weight:900;color:#d9b86c;text-shadow:0 2px 12px rgba(0,0,0,.9);opacity:0;transition:opacity .2s;text-align:center"></div>
    <div style="position:fixed;bottom:64px;left:50%;transform:translateX(-50%);pointer-events:auto;display:flex;gap:10px;align-items:center">
      <button data-cc="drop" style="padding:10px 24px;border-radius:999px;border:2px solid #f8f5ee;background:linear-gradient(90deg,#c9a95c,#e5ca84);color:#0f172a;font-size:14px;font-weight:900;letter-spacing:.08em;cursor:pointer;box-shadow:0 8px 24px rgba(0,0,0,.45)">DROP CLAW</button>
    </div>
    <div id="cc-inv" style="display:none;position:fixed;inset:0;background:rgba(10,14,26,.82);backdrop-filter:blur(5px);align-items:center;justify-content:center;padding:16px;pointer-events:auto;z-index:35"></div>
  `;
  document.body.appendChild(ui);

  const cheetahTex = cheetahTexture();
  const plushGeos = createPlushGeometries();
  const plushMats = {
    bodies: {},
    darkMat: new THREE.MeshStandardMaterial({ color: 0x1d1917, roughness: 0.72 }),
    bellyLight: new THREE.MeshStandardMaterial({ color: 0xf4ece0, roughness: 0.9 }),
    bellyDark: new THREE.MeshStandardMaterial({ color: 0x1f2328, roughness: 0.9 }),
    pinkMat: new THREE.MeshStandardMaterial({ color: 0xdba0ab, roughness: 0.85 }),
    goldMat: new THREE.MeshStandardMaterial({ color: 0xd9b86c, metalness: 0.85, roughness: 0.22 }),
    glintMat: new THREE.MeshBasicMaterial({ color: 0xffffff }),
  };
  let disposed = false, operatorAv = null, opLeft = null, opLeftRest = null, opRight = null, opRightRest = null, opSpine = null, opSpineRest = null, opDropPulse = 0;
  loadCustomAvatar(Save.settings.avatar).then(av => {
    if (disposed) { disposeTree(av.root); return; }
    av.root.name = 'Claw machine operator';
    av.root.position.set(-2.35, -1.2, 2.0);
    av.root.rotation.y = Math.PI - 0.55;
    opLeft = avatarBone(av.root, 'LeftArm', 'UpperArm.L'); opLeftRest = opLeft?.quaternion.clone() || null;
    opRight = avatarBone(av.root, 'RightArm', 'UpperArm.R'); opRightRest = opRight?.quaternion.clone() || null;
    opSpine = avatarBone(av.root, 'Spine1', 'Spine', 'Abdomen'); opSpineRest = opSpine?.quaternion.clone() || null;
    operatorAv = av;
    scene.add(av.root);
  }).catch(() => {});
  const fx = new Fx(scene, ctx.renderer.preset.particles, 200);
  let prizes = [], cx = 0, cy = REST_Y, cz = 0, phase = 'aim', grabTarget = null, grabOffset = new THREE.Vector3();
  let clawOpen = 0.72, gripSlipped = false, gripQuality = 0, calloutTimer = 0, flapAngle = 0;
  let score = 0, tries = 8, pitLevel = 1, shotsFired = 0, paused = false, over = false, elapsed = 0;

  function setCallout(text, color = '#d9b86c') {
    const el = ui.querySelector('#cc-callout');
    if (!el) return;
    el.textContent = text;
    el.style.color = color;
    el.style.opacity = '1';
    calloutTimer = 1.6;
  }

  function renderInventory() {
    const box = ui.querySelector('#cc-inv');
    if (!box) return;
    const inv = Save.getClawInventory();
    const cards = PRIZE_CATALOG.map(p => {
      const count = inv[p.id] || 0;
      return `<div style="background:#0f172a;border:1px solid ${count ? RARITY_COLOR[p.rarity] : '#334155'};border-radius:10px;padding:10px;text-align:center;opacity:${count ? 1 : 0.55}">
        <div style="font-size:10px;font-weight:800;color:${RARITY_COLOR[p.rarity]};letter-spacing:.08em">${p.rarity.toUpperCase()}</div>
        <div style="font-size:12px;font-weight:800;margin:4px 0;color:#f8f5ee">${p.name}</div>
        <div style="font-size:12px;color:#d9b86c">Owned: ${count}</div>
      </div>`;
    }).join('');
    box.innerHTML = `<div style="max-width:480px;width:100%;background:#131b2e;border:2px solid #c9a95c;border-radius:16px;padding:18px">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px">
        <b style="color:#d9b86c;font-size:15px;letter-spacing:.06em">PLUSH COLLECTION</b>
        <button data-cc="inv-close" style="background:#1e293b;color:#fff;border:none;border-radius:6px;padding:5px 10px;cursor:pointer">CLOSE</button>
      </div>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:8px">${cards}</div>
    </div>`;
  }

  ui.addEventListener('click', e => {
    const btn = e.target.closest('[data-cc]');
    if (!btn) return;
    e.stopPropagation();
    const act = btn.dataset.cc;
    if (act.startsWith('cam:')) {
      camView = act.split(':')[1];
      ui.querySelectorAll('[data-cc^="cam:"]').forEach(b => {
        const active = b.dataset.cc === act;
        b.style.background = active ? '#d9b86c' : '#1e293b';
        b.style.color = active ? '#0f172a' : '#f8f5ee';
      });
      Audio.sfx('select');
    } else if (act === 'drop') {
      startDrop();
    } else if (act === 'inv') {
      renderInventory();
      ui.querySelector('#cc-inv').style.display = 'flex';
    } else if (act === 'inv-close') {
      ui.querySelector('#cc-inv').style.display = 'none';
    }
  });

  function spawnPrizes() {
    for (const p of prizes) scene.remove(p.mesh);
    prizes = [];
    // Always guarantee at least 1 collectible Cheetah plush & 1 Crown Bear per cabinet pit
    const layout = [
      PRIZE_CATALOG[0], // Cheetah plush (rare)
      PRIZE_CATALOG[1], // Crown bear (rare)
      PRIZE_CATALOG[2], // Panda
      PRIZE_CATALOG[3], // Bunny
      PRIZE_CATALOG[4], PRIZE_CATALOG[5], PRIZE_CATALOG[6],
      PRIZE_CATALOG[4], PRIZE_CATALOG[5], PRIZE_CATALOG[2],
    ];
    let placed = 0;
    for (let row = 0; row < 3 && placed < layout.length; row++) {
      for (let col = 0; col < 4 && placed < layout.length; col++) {
        const px = -1.25 + col * 0.85 + (Math.random() - 0.5) * 0.14;
        const pz = -1.0 + row * 0.92 + (Math.random() - 0.5) * 0.12;
        // Keep prize chute clear
        if (Math.hypot(px - CHUTE_X, pz - CHUTE_Z) < CHUTE_R + 0.32) continue;
        const def = layout[placed++];
        const mesh = buildPlushMesh(def, cheetahTex, plushGeos, plushMats);
        mesh.position.set(px, 0, pz);
        mesh.rotation.y = (Math.random() - 0.5) * 1.4;
        scene.add(mesh);
        prizes.push({ def, mesh, x: px, y: 0, z: pz, vy: 0, pts: def.pts, rare: def.rarity === 'rare', active: true, delivered: false });
      }
    }
  }

  function startDrop() {
    if (phase !== 'aim' || paused || over) return;
    phase = 'drop';
    shotsFired++;
    gripSlipped = false;
    grabTarget = null;
    Audio.sfx('blip');
  }

  function reset() {
    score = 0; tries = 8; pitLevel = 1; shotsFired = 0;
    cx = 0; cy = REST_Y; cz = 0; phase = 'aim'; grabTarget = null; clawOpen = 0.72;
    over = false; paused = false; elapsed = 0;
    spawnPrizes();
    ctx.hud({ score, lives: tries, level: `PIT 1 · TRIES: ${tries}` });
  }

  function update(dt) {
    if (paused || over) return;
    dt = Math.min(dt, 0.04);
    elapsed += dt;

    if (calloutTimer > 0) {
      calloutTimer -= dt;
      if (calloutTimer <= 0) {
        const el = ui.querySelector('#cc-callout');
        if (el) el.style.opacity = '0';
      }
    }

    // Smooth camera view transition & operator avatar reaction
    if (operatorAv) {
      operatorAv.animator.update(dt);
      operatorAv.root.rotation.y = damp(operatorAv.root.rotation.y, Math.PI - 0.55 - cx * 0.14, 5, dt);
    }
    const cv = camViews[camView] || camViews.front;
    camera.position.lerp(cv.pos, clamp(dt * 4.5, 0, 1));
    camera.lookAt(cv.look);

    // Chute flap settle
    flapAngle = damp(flapAngle, 0, 6, dt);
    chuteFlap.rotation.x = flapAngle;

    if (phase === 'aim') {
      clawOpen = damp(clawOpen, 0.72, 6, dt);
      const a = Input.axis();
      cx = clamp(cx + a.x * dt * 2.1, -(CAB_W / 2 - 0.34), CAB_W / 2 - 0.34);
      cz = clamp(cz - a.y * dt * 2.1, -(CAB_D / 2 - 0.34), CAB_D / 2 - 0.34);
      if (Input.pressed('fire')) startDrop();
      if (Input.pressed('alt')) {
        camView = camView === 'front' ? 'side' : camView === 'side' ? 'top' : 'front';
        ui.querySelectorAll('[data-cc^="cam:"]').forEach(b => {
          const active = b.dataset.cc === `cam:${camView}`;
          b.style.background = active ? '#d9b86c' : '#1e293b';
          b.style.color = active ? '#0f172a' : '#f8f5ee';
        });
        Audio.sfx('select');
      }
    } else if (phase === 'drop') {
      clawOpen = damp(clawOpen, 0.88, 7, dt);
      cy -= dt * 2.1;
      if (cy <= DROP_Y) {
        cy = DROP_Y;
        phase = 'grab';
      }
    } else if (phase === 'grab') {
      clawOpen = damp(clawOpen, 0.14, 7, dt);
      if (clawOpen < 0.22) {
        // Legitimate horizontal alignment check
        let best = null, bestDist = 0.44;
        for (const p of prizes) {
          if (!p.active || p.delivered) continue;
          const d = Math.hypot(p.x - cx, p.z - cz);
          if (d < bestDist) { bestDist = d; best = p; }
        }
        if (best) {
          gripQuality = clamp(1 - bestDist / 0.46, 0.15, 1) * best.def.grip;
          if (gripQuality > 0.30) {
            grabTarget = best;
            grabOffset.set(best.x - cx, -0.44, best.z - cz);
            Audio.sfx('power');
          } else {
            Audio.sfx('hit');
            setCallout('NEAR MISS!', '#94a3b8');
          }
        } else {
          Audio.sfx('hit');
        }
        phase = 'lift';
      }
    } else if (phase === 'lift') {
      cy += dt * 1.9;
      if (grabTarget) {
        grabTarget.x = cx + grabOffset.x * 0.4;
        grabTarget.z = cz + grabOffset.z * 0.4;
        grabTarget.y = Math.max(0, cy - 0.56);
        grabTarget.mesh.position.set(grabTarget.x, grabTarget.y, grabTarget.z);
        // Poorly centered heavy grabs may legitimately slip mid-lift
        if (!gripSlipped && cy > 1.35 && gripQuality < 0.52 && Math.random() < dt * 0.75) {
          gripSlipped = true;
          grabTarget = null;
          setCallout('SLIPPED!', '#d96b8e');
          Audio.sfx('denied', { vol: 0.4 });
        }
      }
      if (cy >= REST_Y) { cy = REST_Y; phase = 'return'; }
    } else if (phase === 'return') {
      const dx = CHUTE_X - cx, dz = CHUTE_Z - cz;
      const dist = Math.hypot(dx, dz);
      if (dist > 0.06) {
        cx += (dx / dist) * dt * 2.0;
        cz += (dz / dist) * dt * 2.0;
        if (grabTarget) {
          grabTarget.x = cx;
          grabTarget.z = cz;
          grabTarget.y = cy - 0.56;
          grabTarget.mesh.position.set(grabTarget.x, grabTarget.y, grabTarget.z);
        }
      } else {
        phase = 'release';
      }
    } else if (phase === 'release') {
      clawOpen = damp(clawOpen, 0.85, 8, dt);
      if (grabTarget) {
        grabTarget.vy = -1.2;
        grabTarget.delivered = true;
        grabTarget = null;
      }
      if (clawOpen > 0.78) {
        tries--;
        if (prizes.every(p => !p.active)) {
          pitLevel++;
          tries += 4;
          spawnPrizes();
          setCallout(`PIT ${pitLevel}! +4 TRIES`, '#6fae8c');
          Audio.sfx('power');
        }
        if (tries <= 0) { over = true; ctx.gameOver(score); return; }
        phase = 'aim';
      }
    }

    // Gravity & chute delivery registration for all unheld prizes
    for (const p of prizes) {
      if (!p.active || p === grabTarget) continue;
      if (p.y > 0 || p.vy !== 0) {
        p.vy -= 9.8 * dt;
        p.y += p.vy * dt;
        if (p.delivered && p.y <= 0.42 && Math.hypot(p.x - CHUTE_X, p.z - CHUTE_Z) < CHUTE_R) {
          // Legitimately delivered into chute!
          p.active = false;
          p.mesh.visible = false;
          flapAngle = -0.65;
          score += p.pts;
          const owned = Save.addClawPrize(p.def.id);
          if (p.rare) ctx.achieve(`${id}:grab`);
          fx.burst(new THREE.Vector3(CHUTE_X, 0.55, CHUTE_Z), 0xd9b86c, 20);
          Audio.sfx('cheer');
          setCallout(`WON ${p.def.name.toUpperCase()}! (+${p.pts} · #${owned})`, RARITY_COLOR[p.def.rarity]);
        } else if (p.y <= 0) {
          p.y = 0;
          p.vy = 0;
        }
        p.mesh.position.set(p.x, p.y, p.z);
      }
    }

    // Update gantry rails, cable, lighting feedback & claw prongs
    cabLight.intensity = damp(cabLight.intensity, grabTarget ? 9.5 : phase === 'drop' ? 7.8 : 6.5, 6, dt);
    xRail.position.z = cz;
    trolley.position.set(cx, RAIL_Y, cz);
    clawGroup.position.set(cx, cy, cz);
    cable.scale.y = Math.max(0.05, RAIL_Y - cy);
    prongs.forEach(pr => { pr.rotation.z = clawOpen * 0.48; });
    reticle.position.set(cx, 0.02, cz);
    reticle.visible = phase === 'aim';
    if (operatorAv) {
      operatorAv.animator.update(dt);
      opDropPulse = damp(opDropPulse, phase === 'drop' || phase === 'grab' ? 1 : 0, 12, dt);
      const nx = clamp(cx / 1.4, -1, 1), nz = clamp(cz / 1.1, -1, 1);
      if (opSpine && opSpineRest) {
        opSpine.quaternion.copy(opSpineRest);
        opSpine.rotateZ(-nx * 0.14);
        opSpine.rotateX(0.08 + opDropPulse * 0.16 + nz * 0.06);
      }
      if (opLeft && opLeftRest) {
        opLeft.quaternion.copy(opLeftRest);
        opLeft.rotateX(-0.52 + nz * 0.22);
        opLeft.rotateZ(nx * 0.22);
      }
      if (opRight && opRightRest) {
        opRight.quaternion.copy(opRightRest);
        opRight.rotateX(-0.44 - opDropPulse * 0.42);
      }
    }

    fx.update(dt, camera);
    ctx.hud({ score, lives: tries, level: `PIT ${pitLevel} · TRIES: ${tries}` });
  }

  return {
    id, title: 'GRAND CLAW BOUTIQUE', scene, camera,
    start() { Save.countPlay(id); ctx.achieve(`${id}:play`); reset(); },
    update, render() {},
    pause() { paused = true; },
    resume() { paused = false; },
    restart() { reset(); },
    dispose() {
      disposed = true;
      ui.remove();
      Object.values(plushGeos).forEach(g => g.dispose());
      Object.values(plushMats.bodies).forEach(m => m.dispose());
      for (const k of ['darkMat', 'bellyLight', 'bellyDark', 'pinkMat', 'goldMat', 'glintMat']) plushMats[k].dispose();
      cheetahTex.dispose();
      fx.dispose();
      disposeTree(scene);
    },
    qa() {
      return {
        id, score, lives: tries, level: pitLevel, shotsFired, phase, camView,
        bullets: 0, player: [cx, cy, cz], elapsed,
        prizeCount: prizes.filter(p => p.active).length,
        hasCheetah: prizes.some(p => p.active && p.def.id === 'cheetah-plush'),
        inventory: Save.getClawInventory(),
      };
    },
  };
}

import * as THREE from 'three';
import { Input } from '../core/input.js';
import { Audio } from '../core/audio.js';
import { Save } from '../core/save.js';
import { Fx } from '../core/fx.js';
import { canvasTexture, disposeTree } from '../core/assets.js';

const clamp = THREE.MathUtils.clamp;

const VEHICLES = [
  { id: 'valkyrie', name: 'Valkyrie GT', style: 'gt', color: 0x3ff6ff, accent: 0xf8fafc, caliper: 0xff3fb4, maxSpd: 34.5, accel: 20.5, turn: 2.38, grip: 0.92 },
  { id: 'formula', name: 'Apex Formula', style: 'formula', color: 0xef4444, accent: 0xffe448, caliper: 0xffe448, maxSpd: 36.5, accel: 22.5, turn: 2.68, grip: 0.95 },
  { id: 'interceptor', name: 'Neon Interceptor', style: 'hyper', color: 0xff4fd8, accent: 0x1e293b, caliper: 0x3ff6ff, maxSpd: 38.8, accel: 19.5, turn: 2.24, grip: 0.90 },
  { id: 'titan', name: 'Titan Drift', style: 'drift', color: 0x39ff9a, accent: 0x0f172a, caliper: 0xff8a3f, maxSpd: 33.5, accel: 24.5, turn: 2.52, grip: 0.87 },
];

const CIRCUITS = [
  {
    id: 'harbor', name: 'Harbor Neon Circuit', sky: '#09071d', ground: 0x0b1628, curb: 0x3ff6ff, width: 9.8,
    pts: [[0, 42], [28, 42], [44, 24], [38, 0], [46, -26], [24, -44], [-10, -38], [-38, -42], [-46, -12], [-34, 14], [-40, 34], [-20, 44]],
  },
  {
    id: 'canyon', name: 'Sunset Canyon', sky: '#240c1e', ground: 0x2b1610, curb: 0xff8a3f, width: 9.0,
    pts: [[0, 44], [32, 40], [46, 12], [20, 6], [42, -22], [18, -44], [-14, -28], [-38, -44], [-48, -14], [-22, 4], [-44, 28], [-22, 44]],
  },
  {
    id: 'speedway', name: 'Cyber Speedway', sky: '#060314', ground: 0x120a24, curb: 0xff4fd8, width: 10.6,
    pts: [[0, 38], [36, 38], [52, 18], [52, -18], [36, -38], [0, -38], [-36, -38], [-52, -18], [-52, 18], [-36, 38]],
  },
  {
    id: 'alpine', name: 'Alpine Switchback', sky: '#0a1829', ground: 0x11202c, curb: 0x39ff9a, width: 8.8,
    pts: [[0, 46], [24, 42], [44, 28], [26, 10], [46, -10], [32, -36], [4, -44], [-14, -22], [-36, -40], [-48, -12], [-28, 12], [-42, 36]],
  },
];

const DIFFS = {
  rookie: { label: 'Rookie', aiSpeed: 0.84, aiBoost: 0.25 },
  pro: { label: 'Pro', aiSpeed: 0.95, aiBoost: 0.60 },
  master: { label: 'Master', aiSpeed: 1.04, aiBoost: 0.90 },
};

function makeAsphaltTexture() {
  const tex = canvasTexture(256, 256, (g, w, h) => {
    g.fillStyle = '#1b202e';
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 900; i++) {
      const v = 22 + (i % 26);
      g.fillStyle = `rgb(${v},${v + 3},${v + 9})`;
      g.fillRect((i * 73) % w, (i * 137) % h, 2, 2);
    }
    // Subtle racing-line tire wear & dashed center stripe
    g.fillStyle = 'rgba(10,12,20,0.22)';
    g.fillRect(w * 0.22, 0, w * 0.14, h);
    g.fillRect(w * 0.64, 0, w * 0.14, h);
    g.fillStyle = 'rgba(255,255,255,0.26)';
    g.fillRect(w * 0.49, 12, 5, h * 0.36);
    g.fillRect(w * 0.49, h * 0.56, 5, h * 0.36);
  });
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function makeCheckeredTexture() {
  return canvasTexture(256, 64, (g, w, h) => {
    const sq = 16;
    for (let y = 0; y < h; y += sq) {
      for (let x = 0; x < w; x += sq) {
        g.fillStyle = ((x / sq + y / sq) % 2 === 0) ? '#f8fafc' : '#0f172a';
        g.fillRect(x, y, sq, sq);
      }
    }
    g.fillStyle = 'rgba(63,246,255,0.85)';
    g.fillRect(0, 0, w, 5);
    g.fillRect(0, h - 5, w, 5);
  });
}

function makeShadowTexture() {
  return canvasTexture(128, 256, (g, w, h) => {
    const grad = g.createRadialGradient(w / 2, h / 2, 10, w / 2, h / 2, h * 0.48);
    grad.addColorStop(0, 'rgba(0,0,0,0.68)');
    grad.addColorStop(0.55, 'rgba(0,0,0,0.36)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, w, h);
  });
}

function extrudeCenteredX(pts, width, bevel = 0.03) {
  const shape = new THREE.Shape();
  shape.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) shape.lineTo(pts[i][0], pts[i][1]);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: width,
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
    curveSegments: 8,
  });
  // Extrude is in XY with depth along Z; rotate so profile X->Z (length), Y->Y (height), depth->X (width)
  geo.rotateY(Math.PI / 2);
  geo.translate(-width / 2, 0, 0);
  geo.computeVertexNormals();
  return geo;
}

function buildWheel(radius, width, caliperColor, shared) {
  const steerPivot = new THREE.Group();
  const spinGroup = new THREE.Group();
  steerPivot.add(spinGroup);

  const tireGeo = new THREE.CylinderGeometry(radius, radius, width, 20);
  tireGeo.rotateZ(Math.PI / 2);
  const tire = new THREE.Mesh(tireGeo, shared.tireMat);
  spinGroup.add(tire);

  const shoulderGeo = new THREE.TorusGeometry(radius * 0.78, width * 0.14, 8, 20);
  shoulderGeo.rotateY(Math.PI / 2);
  for (const s of [-1, 1]) {
    const sh = new THREE.Mesh(shoulderGeo, shared.tireMat);
    sh.position.x = s * (width * 0.38);
    spinGroup.add(sh);
  }

  const rimGeo = new THREE.CylinderGeometry(radius * 0.62, radius * 0.62, width * 0.86, 16);
  rimGeo.rotateZ(Math.PI / 2);
  spinGroup.add(new THREE.Mesh(rimGeo, shared.darkRimMat));

  const spokeGeo = new THREE.BoxGeometry(width * 0.9, radius * 0.11, radius * 1.16);
  for (let i = 0; i < 5; i++) {
    const spoke = new THREE.Mesh(spokeGeo, shared.alloyMat);
    spoke.rotation.x = (i * Math.PI) / 5;
    spinGroup.add(spoke);
  }

  const hubGeo = new THREE.CylinderGeometry(radius * 0.16, radius * 0.16, width * 0.96, 10);
  hubGeo.rotateZ(Math.PI / 2);
  spinGroup.add(new THREE.Mesh(hubGeo, shared.alloyMat));

  // Brake disc & caliper (stationary inside steerPivot, does not spin with wheel)
  const discGeo = new THREE.CylinderGeometry(radius * 0.5, radius * 0.5, width * 0.2, 14);
  discGeo.rotateZ(Math.PI / 2);
  steerPivot.add(new THREE.Mesh(discGeo, shared.discMat));

  const caliperMat = new THREE.MeshStandardMaterial({ color: caliperColor, metalness: 0.4, roughness: 0.35 });
  const caliper = new THREE.Mesh(new THREE.BoxGeometry(width * 0.26, radius * 0.34, radius * 0.24), caliperMat);
  caliper.position.set(0, radius * 0.22, radius * 0.28);
  steerPivot.add(caliper);

  return { steerPivot, spinGroup };
}

function buildCarMesh(spec, shadowTex) {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const isFormula = spec.style === 'formula';
  const isHyper = spec.style === 'hyper';

  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: spec.color,
    metalness: 0.68,
    roughness: 0.2,
    clearcoat: 1.0,
    clearcoatRoughness: 0.12,
  });
  const accMat = new THREE.MeshPhysicalMaterial({
    color: spec.accent,
    metalness: 0.55,
    roughness: 0.25,
    clearcoat: 0.8,
  });
  const carbonMat = new THREE.MeshStandardMaterial({ color: 0x111827, metalness: 0.35, roughness: 0.48 });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x071324,
    metalness: 0.15,
    roughness: 0.08,
    clearcoat: 1.0,
    transparent: true,
    opacity: 0.9,
  });
  const headMat = new THREE.MeshBasicMaterial({ color: 0xe0f8ff, toneMapped: false });
  const brakeMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xdc2626,
    emissiveIntensity: 1.0,
    roughness: 0.25,
  });
  const flameMat = new THREE.MeshBasicMaterial({
    color: 0x3ff6ff,
    transparent: true,
    opacity: 0.85,
    toneMapped: false,
  });

  const wheelShared = {
    tireMat: new THREE.MeshStandardMaterial({ color: 0x14161c, roughness: 0.86, metalness: 0.05 }),
    darkRimMat: new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.38, metalness: 0.72 }),
    alloyMat: new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.2, metalness: 0.88 }),
    discMat: new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.35, metalness: 0.82 }),
  };

  // Ground shadow plane
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(2.35, 4.15),
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.025;
  root.add(shadow);

  // Carbon-fiber aerodynamic floor / undertray & splitter
  const floorGeo = extrudeCenteredX([
    [1.82, 0.09], [1.72, 0.15], [-1.72, 0.15], [-1.88, 0.10], [-1.88, 0.06], [1.82, 0.06],
  ], isFormula ? 1.38 : 1.66, 0.015);
  bodyGroup.add(new THREE.Mesh(floorGeo, carbonMat));

  // Main sculpted fuselage / monocoque side profile (-Z is forward)
  const hullProfile = isFormula
    ? [[1.62, 0.14], [1.72, 0.22], [1.15, 0.34], [0.45, 0.44], [-0.35, 0.56], [-1.25, 0.48], [-1.52, 0.34], [-1.52, 0.16]]
    : [[1.68, 0.15], [1.76, 0.28], [1.22, 0.44], [0.55, 0.50], [-0.45, 0.56], [-1.32, 0.50], [-1.62, 0.38], [-1.62, 0.16]];
  const hullWidth = isFormula ? 0.74 : 1.38;
  bodyGroup.add(new THREE.Mesh(extrudeCenteredX(hullProfile, hullWidth, 0.045), bodyMat));

  // Tapered aerodynamic nose cone
  const noseGeo = extrudeCenteredX(
    [[1.82, 0.13], [1.76, 0.23], [0.95, 0.43], [0.95, 0.15]],
    isFormula ? 0.42 : 0.96,
    0.035
  );
  bodyGroup.add(new THREE.Mesh(noseGeo, accMat));

  // Sculpted sidepods with recessed dark cooling intakes
  const podProfile = [[0.85, 0.14], [0.72, 0.38], [-0.55, 0.42], [-1.15, 0.28], [-1.15, 0.14]];
  const podGeo = extrudeCenteredX(podProfile, isFormula ? 0.36 : 0.22, 0.03);
  const podX = isFormula ? 0.54 : 0.72;
  for (const side of [-1, 1]) {
    const pod = new THREE.Mesh(podGeo, bodyMat);
    pod.position.x = side * podX;
    bodyGroup.add(pod);

    const intake = new THREE.Mesh(new THREE.BoxGeometry(isFormula ? 0.26 : 0.16, 0.16, 0.12), carbonMat);
    intake.position.set(side * podX, 0.28, -0.76);
    bodyGroup.add(intake);
  }

  // Canopy / Cockpit + Halo or Roof Scoop
  if (isFormula) {
    const airbox = new THREE.Mesh(
      extrudeCenteredX([[0.15, 0.54], [-0.15, 0.80], [-0.95, 0.58], [-0.95, 0.46]], 0.34, 0.025),
      accMat
    );
    bodyGroup.add(airbox);

    const halo = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.028, 8, 18, Math.PI), carbonMat);
    halo.rotation.x = Math.PI / 2 - 0.18;
    halo.position.set(0, 0.56, -0.15);
    bodyGroup.add(halo);

    const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 10), accMat);
    helmet.position.set(0, 0.54, 0.05);
    bodyGroup.add(helmet);
  } else {
    const canopyGeo = extrudeCenteredX(
      isHyper
        ? [[0.78, 0.44], [0.22, 0.74], [-0.48, 0.72], [-1.12, 0.48], [-1.12, 0.38]]
        : [[0.72, 0.46], [0.18, 0.78], [-0.52, 0.76], [-1.06, 0.48], [-1.06, 0.40]],
      0.92,
      0.035
    );
    bodyGroup.add(new THREE.Mesh(canopyGeo, glassMat));

    const scoop = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.09, 0.56), accMat);
    scoop.position.set(0, 0.79, 0.26);
    bodyGroup.add(scoop);
  }

  // Front wing / splitter + endplates
  const frontWing = new THREE.Mesh(new THREE.BoxGeometry(isFormula ? 1.82 : 1.72, 0.04, 0.36), carbonMat);
  frontWing.position.set(0, 0.11, -1.78);
  bodyGroup.add(frontWing);
  for (const side of [-1, 1]) {
    const endPlate = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.18, 0.42), accMat);
    endPlate.position.set(side * (isFormula ? 0.91 : 0.86), 0.17, -1.78);
    bodyGroup.add(endPlate);
  }

  // Multi-element rear wing + swan-neck pylons + endplates
  const wingY = isFormula ? 0.78 : 0.76;
  const wingZ = 1.54;
  const mainPlane = new THREE.Mesh(new THREE.BoxGeometry(1.64, 0.045, 0.28), accMat);
  mainPlane.position.set(0, wingY, wingZ);
  mainPlane.rotation.x = 0.14;
  bodyGroup.add(mainPlane);

  const upperFlap = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.035, 0.14), bodyMat);
  upperFlap.position.set(0, wingY + 0.08, wingZ + 0.11);
  upperFlap.rotation.x = 0.28;
  bodyGroup.add(upperFlap);

  for (const side of [-1, 1]) {
    const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.34, 0.18), carbonMat);
    pylon.position.set(side * 0.32, wingY - 0.16, wingZ - 0.04);
    pylon.rotation.x = 0.22;
    bodyGroup.add(pylon);

    const endPlate = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.32, 0.44), carbonMat);
    endPlate.position.set(side * 0.83, wingY - 0.02, wingZ + 0.02);
    bodyGroup.add(endPlate);
  }

  // Rear diffuser fins
  for (const dx of [-0.34, 0, 0.34]) {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.14, 0.34), carbonMat);
    fin.position.set(dx, 0.14, 1.66);
    bodyGroup.add(fin);
  }

  // Headlight blades & rear brake light bar
  for (const side of [-1, 1]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.045, 0.14), headMat);
    hl.position.set(side * (isFormula ? 0.36 : 0.56), 0.26, -1.64);
    hl.rotation.y = side * -0.18;
    bodyGroup.add(hl);
  }
  const brakeBar = new THREE.Mesh(new THREE.BoxGeometry(isFormula ? 0.34 : 1.18, 0.055, 0.06), brakeMat);
  brakeBar.position.set(0, 0.34, 1.63);
  bodyGroup.add(brakeBar);

  // Twin exhaust tips & nitro afterburner cones
  const flameMeshes = [];
  const pipeGeo = new THREE.CylinderGeometry(0.055, 0.065, 0.22, 10);
  pipeGeo.rotateX(Math.PI / 2);
  const flameGeo = new THREE.ConeGeometry(0.08, 0.58, 10);
  flameGeo.rotateX(Math.PI / 2);
  flameGeo.translate(0, 0, 0.29);
  for (const side of [-1, 1]) {
    const pipe = new THREE.Mesh(pipeGeo, wheelShared.alloyMat);
    pipe.position.set(side * 0.22, 0.22, 1.66);
    bodyGroup.add(pipe);

    const flame = new THREE.Mesh(flameGeo, flameMat);
    flame.position.set(side * 0.22, 0.22, 1.72);
    flame.visible = false;
    bodyGroup.add(flame);
    flameMeshes.push(flame);
  }

  // Realistic 4-wheel assembly (front wheels steer, all 4 spin)
  const steerPivots = [];
  const spinGroups = [];
  const wheelX = isFormula ? 0.86 : 0.84;
  const frontZ = -1.12;
  const rearZ = 1.08;
  for (const [wx, wz, isFront, radius, width] of [
    [-wheelX, frontZ, true, 0.31, 0.24],
    [wheelX, frontZ, true, 0.31, 0.24],
    [-wheelX, rearZ, false, 0.33, 0.30],
    [wheelX, rearZ, false, 0.33, 0.30],
  ]) {
    const w = buildWheel(radius, width, spec.caliper, wheelShared);
    w.steerPivot.position.set(wx, radius, wz);
    if (wx < 0) w.steerPivot.rotation.y = Math.PI;
    root.add(w.steerPivot);
    if (isFront) steerPivots.push({ pivot: w.steerPivot, baseYaw: wx < 0 ? Math.PI : 0 });
    spinGroups.push({ group: w.spinGroup, dir: wx < 0 ? 1 : -1, radius });
  }

  return { group: root, bodyGroup, steerPivots, spinGroups, brakeMat, flameMeshes };
}

function buildRibbonTrack(samples, trackWidth, curbColor, asphaltTex, checkTex) {
  const group = new THREE.Group();
  const n = samples.length - 1;

  // Continuous asphalt ribbon BufferGeometry
  const pos = [];
  const uv = [];
  const idx = [];
  const curbPos = [[], []];
  const curbCol = [[], []];
  const curbIdx = [[], []];
  const cMain = new THREE.Color(curbColor);
  const cAlt = new THREE.Color(0xf8fafc);

  let distAcc = 0;
  for (let i = 0; i <= n; i++) {
    const p = samples[i % n];
    const next = samples[(i + 1) % n];
    const prev = samples[(i - 1 + n) % n];
    if (i > 0) distAcc += p.distanceTo(samples[(i - 1) % n]);

    const tx = next.x - prev.x;
    const tz = next.z - prev.z;
    const tlen = Math.hypot(tx, tz) || 1;
    // Right-hand normal in XZ
    const nx = -tz / tlen;
    const nz = tx / tlen;
    const hw = trackWidth * 0.5;

    pos.push(p.x - nx * hw, 0.01, p.z - nz * hw);
    pos.push(p.x + nx * hw, 0.01, p.z + nz * hw);
    const vCoord = distAcc / 8;
    uv.push(0, vCoord, 1, vCoord);

    const stripe = (Math.floor(i / 2) % 2 === 0) ? cMain : cAlt;
    for (let s = 0; s < 2; s++) {
      const sign = s === 0 ? -1 : 1;
      const inner = hw;
      const outer = hw + 0.55;
      curbPos[s].push(p.x + nx * sign * inner, 0.03, p.z + nz * sign * inner);
      curbPos[s].push(p.x + nx * sign * outer, 0.05, p.z + nz * sign * outer);
      curbCol[s].push(stripe.r, stripe.g, stripe.b, stripe.r, stripe.g, stripe.b);
    }

    if (i < n) {
      const b = i * 2;
      idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
      for (let s = 0; s < 2; s++) {
        curbIdx[s].push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
      }
    }
  }

  const roadGeo = new THREE.BufferGeometry();
  roadGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  roadGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  roadGeo.setIndex(idx);
  roadGeo.computeVertexNormals();
  group.add(new THREE.Mesh(roadGeo, new THREE.MeshStandardMaterial({ map: asphaltTex, roughness: 0.56, metalness: 0.08 })));

  const curbMat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, toneMapped: false });
  for (let s = 0; s < 2; s++) {
    const cg = new THREE.BufferGeometry();
    cg.setAttribute('position', new THREE.Float32BufferAttribute(curbPos[s], 3));
    cg.setAttribute('color', new THREE.Float32BufferAttribute(curbCol[s], 3));
    cg.setIndex(curbIdx[s]);
    cg.computeVertexNormals();
    group.add(new THREE.Mesh(cg, curbMat));
  }

  // Trackside neon light pylons for speed reference
  const postMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.7, roughness: 0.35 });
  const beaconMat = new THREE.MeshBasicMaterial({ color: curbColor, toneMapped: false });
  const postGeo = new THREE.BoxGeometry(0.18, 2.2, 0.18);
  const beaconGeo = new THREE.BoxGeometry(0.24, 0.45, 0.24);
  for (let i = 6; i < n; i += 10) {
    const p = samples[i];
    const next = samples[(i + 1) % n];
    const tx = next.x - p.x, tz = next.z - p.z;
    const tlen = Math.hypot(tx, tz) || 1;
    const nx = -tz / tlen, nz = tx / tlen;
    const side = (i % 20 === 6) ? 1 : -1;
    const px = p.x + nx * side * (trackWidth * 0.5 + 1.15);
    const pz = p.z + nz * side * (trackWidth * 0.5 + 1.15);
    const post = new THREE.Mesh(postGeo, postMat);
    post.position.set(px, 1.1, pz);
    group.add(post);
    const beacon = new THREE.Mesh(beaconGeo, beaconMat);
    beacon.position.set(px, 2.35, pz);
    group.add(beacon);
  }

  // Start / Finish Gantry with checkered banner & start lights
  const sp = samples[0], sn = samples[1];
  const sAng = Math.atan2(sn.x - sp.x, sn.z - sp.z);
  const gantry = new THREE.Group();
  gantry.position.set(sp.x, 0, sp.z);
  gantry.rotation.y = sAng;
  const gMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.75, roughness: 0.3 });
  const postL = new THREE.Mesh(new THREE.BoxGeometry(0.45, 4.4, 0.45), gMat);
  postL.position.set(-trackWidth * 0.56, 2.2, 0);
  const postR = new THREE.Mesh(new THREE.BoxGeometry(0.45, 4.4, 0.45), gMat);
  postR.position.set(trackWidth * 0.56, 2.2, 0);
  const banner = new THREE.Mesh(
    new THREE.BoxGeometry(trackWidth + 1.6, 0.95, 0.36),
    new THREE.MeshBasicMaterial({ map: checkTex, toneMapped: false })
  );
  banner.position.set(0, 4.2, 0);
  gantry.add(postL, postR, banner);

  const lightMat = new THREE.MeshBasicMaterial({ color: 0x39ff9a, toneMapped: false });
  const lightGeo = new THREE.SphereGeometry(0.14, 8, 8);
  for (let l = -2; l <= 2; l++) {
    const pod = new THREE.Mesh(lightGeo, lightMat);
    pod.position.set(l * 0.55, 3.6, 0.22);
    gantry.add(pod);
  }
  group.add(gantry);

  return group;
}

export function createApexGP(ctx) {
  const id = 'apex-gp';
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#09071d');
  scene.fog = new THREE.Fog('#09071d', 40, 140);
  const hemi = new THREE.HemisphereLight(0xd8e8ff, 0x161224, 2.1);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff1d6, 1.9);
  sun.position.set(18, 35, 14);
  scene.add(sun);

  const camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.1, 220);

  const trackGroup = new THREE.Group();
  scene.add(trackGroup);

  // Detailed 3D F1/GT Cockpit overlay attached to camera in cockpit view
  const cockpitGroup = new THREE.Group();
  const dash = new THREE.Mesh(
    new THREE.BoxGeometry(1.36, 0.26, 0.46),
    new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.38, metalness: 0.55 })
  );
  dash.position.set(0, -0.44, -0.78);
  cockpitGroup.add(dash);

  const noseTip = new THREE.Mesh(
    extrudeCenteredX([[0.6, 0.0], [0.0, 0.18], [-0.4, 0.18], [-0.4, 0.0]], 0.44, 0.02),
    new THREE.MeshPhysicalMaterial({ color: 0x3ff6ff, metalness: 0.65, roughness: 0.2, clearcoat: 1 })
  );
  noseTip.position.set(0, -0.52, -1.35);
  cockpitGroup.add(noseTip);

  const wheelPivot = new THREE.Group();
  wheelPivot.position.set(0, -0.31, -0.55);
  const steerRim = new THREE.Mesh(
    new THREE.TorusGeometry(0.15, 0.024, 8, 22),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45, metalness: 0.4 })
  );
  wheelPivot.add(steerRim);
  const steerSpoke = new THREE.Mesh(
    new THREE.BoxGeometry(0.27, 0.042, 0.024),
    new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.78, roughness: 0.2 })
  );
  wheelPivot.add(steerSpoke);
  const steerLed = new THREE.Mesh(
    new THREE.BoxGeometry(0.12, 0.018, 0.028),
    new THREE.MeshBasicMaterial({ color: 0x3ff6ff, toneMapped: false })
  );
  steerLed.position.set(0, 0.04, 0.005);
  wheelPivot.add(steerLed);
  cockpitGroup.add(wheelPivot);
  cockpitGroup.visible = false;
  camera.add(cockpitGroup);
  scene.add(camera);

  const fx = new Fx(scene, ctx.renderer.preset.particles, 320);
  const asphaltTex = makeAsphaltTexture();
  const checkTex = makeCheckeredTexture();
  const shadowTex = makeShadowTexture();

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

  let spline = null, samples = [], trackWidth = 9.8;
  let cars = []; // index 0 = player, 1..3 = AI

  function buildTrack() {
    while (trackGroup.children.length) trackGroup.remove(trackGroup.children[0]);
    const c = CIRCUITS[circuitIdx];
    trackWidth = c.width;
    scene.background.set(c.sky);
    scene.fog.color.set(c.sky);

    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(250, 250),
      new THREE.MeshStandardMaterial({ color: c.ground, roughness: 0.92 })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.04;
    trackGroup.add(ground);

    const vecs = c.pts.map(([x, z]) => new THREE.Vector3(x, 0, z));
    spline = new THREE.CatmullRomCurve3(vecs, true, 'catmullrom', 0.45);
    samples = spline.getSpacedPoints(220);

    trackGroup.add(buildRibbonTrack(samples, trackWidth, c.curb, asphaltTex, checkTex));
  }

  function closestTrackSample(x, z) {
    let bestI = 0, bestD = Infinity;
    const n = samples.length - 1;
    for (let i = 0; i < n; i++) {
      const dx = x - samples[i].x, dz = z - samples[i].z;
      const d = dx * dx + dz * dz;
      if (d < bestD) { bestD = d; bestI = i; }
    }
    return { idx: bestI, dist: Math.sqrt(bestD) };
  }

  function startRace() {
    buildTrack();
    for (const c of cars) scene.remove(c.rig.group);
    cars = [];
    lapTime = 0;
    bestLap = null;
    elapsed = 0;
    shotsFired = 0;

    noseTip.material.color.setHex(VEHICLES[vehicleIdx].color);

    const p0 = samples[0], p1 = samples[2];
    const startAngle = Math.atan2(p0.x - p1.x, p0.z - p1.z);
    const count = mode === 'timetrial' ? 1 : 4;
    const nx = Math.cos(startAngle), nz = -Math.sin(startAngle);
    for (let i = 0; i < count; i++) {
      const vSpec = i === 0 ? VEHICLES[vehicleIdx] : VEHICLES[(vehicleIdx + i) % VEHICLES.length];
      const rig = buildCarMesh(vSpec, shadowTex);
      const row = Math.floor(i / 2);
      const col = (i % 2 === 0 ? -1.85 : 1.85);
      const backIdx = (samples.length - 1 - row * 4) % (samples.length - 1);
      const bp = samples[backIdx];
      rig.group.position.set(bp.x + nx * col, 0.02, bp.z + nz * col);
      rig.group.rotation.y = startAngle;
      scene.add(rig.group);
      cars.push({
        isPlayer: i === 0,
        spec: vSpec,
        rig,
        mesh: rig.group,
        vx: 0, vz: 0,
        speed: 0,
        angle: startAngle,
        steer: 0,
        wheelSpin: 0,
        boost: 1.0,
        laneOffset: (i % 2 === 0 ? -1.35 : 1.35),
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
          <div style="font-size:11px;color:#94a3b8;margin-bottom:12px">4 Circuits · 4 Aero Racers · Cockpit &amp; Chase Cam · W/S Throttle/Brake · A/D Steer · Space Boost · C Cam</div>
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
    const kmh = Math.round(Math.abs(p.speed) * 6.4);
    ui.innerHTML = `
      <div class="game-top-bar" style="position:fixed;top:52px;left:50%;transform:translateX(-50%);max-width:calc(100vw - 24px);display:flex;gap:10px;flex-wrap:wrap;justify-content:center;align-items:center;background:rgba(9,12,26,0.88);padding:6px 12px;border-radius:10px;border:1px solid #3ff6ff;font-size:12px;pointer-events:auto">
        <span style="color:#ffe448;font-weight:bold">${mode === 'timetrial' ? 'TIME TRIAL' : `POS ${pos}/${cars.length}`}</span>
        <span style="color:#3ff6ff">LAP ${Math.min(p.lap, totalLaps)}/${totalLaps}</span>
        <span>${kmh} KM/H</span>
        <span style="color:#39ff9a">BOOST ${Math.round(p.boost * 100)}%</span>
        ${bestLap ? `<span style="color:#ff4fd8">BEST ${bestLap.toFixed(1)}s</span>` : ''}
        <button data-cam="1" style="padding:3px 8px;border-radius:6px;background:#1e293b;color:#3ff6ff;border:1px solid #475669;cursor:pointer;font-size:11px">${camMode.toUpperCase()} (C)</button>
        <button data-menu="1" style="padding:3px 8px;border-radius:6px;background:#1e293b;color:#cbd5e1;border:1px solid #475669;cursor:pointer;font-size:11px">GARAGE</button>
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

  function computeAiControls(c, dt) {
    const nLen = samples.length - 1;
    const lookIdx = (c.sampleIdx + 6) % nLen;
    const farIdx = (c.sampleIdx + 14) % nLen;
    const target = samples[lookIdx];
    const farTarget = samples[farIdx];

    // Lateral overtaking avoidance if a slower car is directly ahead
    let avoidOffset = c.laneOffset;
    for (const other of cars) {
      if (other === c) continue;
      const dx = other.mesh.position.x - c.mesh.position.x;
      const dz = other.mesh.position.z - c.mesh.position.z;
      const d = Math.hypot(dx, dz);
      if (d < 6.5) {
        const fwdDot = dx * (-Math.sin(c.angle)) + dz * (-Math.cos(c.angle));
        if (fwdDot > 0.5) {
          const rightDot = dx * Math.cos(c.angle) - dz * Math.sin(c.angle);
          avoidOffset = rightDot >= 0 ? -2.0 : 2.0;
          break;
        }
      }
    }

    const tx = farTarget.x - target.x;
    const tz = farTarget.z - target.z;
    const tlen = Math.hypot(tx, tz) || 1;
    const nx = -tz / tlen, nz = tx / tlen;
    const aimX = target.x + nx * avoidOffset;
    const aimZ = target.z + nz * avoidOffset;

    const desiredAngle = Math.atan2(c.mesh.position.x - aimX, c.mesh.position.z - aimZ);
    let diff = desiredAngle - c.angle;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;

    const farAngle = Math.atan2(target.x - farTarget.x, target.z - farTarget.z);
    let curve = farAngle - desiredAngle;
    while (curve > Math.PI) curve -= Math.PI * 2;
    while (curve < -Math.PI) curve += Math.PI * 2;

    const diffCfg = DIFFS[difficulty];
    // Gentle competitive pacing relative to player
    const gap = (cars[0].progress - c.progress) / nLen;
    const paceMod = difficulty === 'rookie' ? 1.0 : clamp(1.0 + gap * 0.18, 0.92, 1.08);
    const cornerThrottle = Math.abs(curve) > 0.45 ? 0.72 : (Math.abs(diff) > 0.45 ? 0.76 : 0.98);
    const throttle = diffCfg.aiSpeed * paceMod * cornerThrottle;
    const steerIn = clamp(diff * 2.05, -1, 1);

    let boosting = false;
    if (Math.abs(curve) < 0.14 && Math.abs(diff) < 0.18 && c.boost > 0.45 && Math.random() < diffCfg.aiBoost) {
      boosting = true;
    }
    if (boosting) c.boost = Math.max(0, c.boost - dt * 0.42);
    else c.boost = Math.min(1, c.boost + dt * 0.14);

    return { throttle, steerIn, boosting };
  }

  function update(dt) {
    if (paused || state !== 'racing') return;
    dt = Math.min(dt, 0.04);
    elapsed += dt;
    lapTime += dt;

    if (Input.pressed('view')) { camMode = camMode === 'chase' ? 'cockpit' : 'chase'; }

    const p = cars[0];
    const nLen = samples.length - 1;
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
        ({ throttle, steerIn, boosting } = computeAiControls(c, dt));
      }

      // Slipstream draft check
      let drafting = false;
      if (c.speed > 14) {
        const fx = -Math.sin(c.angle), fz = -Math.cos(c.angle);
        for (const other of cars) {
          if (other === c) continue;
          const dx = other.mesh.position.x - c.mesh.position.x;
          const dz = other.mesh.position.z - c.mesh.position.z;
          const fwd = dx * fx + dz * fz;
          const lat = Math.abs(dx * Math.cos(c.angle) - dz * Math.sin(c.angle));
          if (fwd > 2.5 && fwd < 10.5 && lat < 1.35) { drafting = true; break; }
        }
      }

      const topSpd = c.spec.maxSpd * (boosting ? 1.28 : 1.0) * (drafting ? 1.07 : 1.0);
      if (throttle > 0.05) c.speed = Math.min(topSpd, c.speed + c.spec.accel * throttle * dt);
      else if (throttle < -0.05) c.speed = Math.max(-10, c.speed + c.spec.accel * 1.35 * throttle * dt);
      else c.speed *= (1 - 1.35 * dt);

      c.steer = THREE.MathUtils.lerp(c.steer, steerIn, dt * 8.5);
      const steerFactor = clamp(Math.abs(c.speed) / 8, 0.15, 1.0) * (c.speed >= 0 ? 1 : -1);
      c.angle += c.steer * c.spec.turn * steerFactor * dt;

      const fxDir = -Math.sin(c.angle), fzDir = -Math.cos(c.angle);
      c.vx = THREE.MathUtils.lerp(c.vx, fxDir * c.speed, c.spec.grip * dt * 8.5);
      c.vz = THREE.MathUtils.lerp(c.vz, fzDir * c.speed, c.spec.grip * dt * 8.5);
      c.mesh.position.x += c.vx * dt;
      c.mesh.position.z += c.vz * dt;
      c.mesh.rotation.y = c.angle;

      // Animate wheel steering, wheel rotation, body roll/pitch, brake lights, and nitro flames
      c.wheelSpin += c.speed * dt * 3.1;
      for (const sp of c.rig.steerPivots) sp.pivot.rotation.y = sp.baseYaw + c.steer * 0.42;
      for (const sg of c.rig.spinGroups) sg.group.rotation.x = sg.dir * c.wheelSpin;
      c.rig.bodyGroup.rotation.z = THREE.MathUtils.lerp(c.rig.bodyGroup.rotation.z, -c.steer * clamp(c.speed / 28, 0, 1) * 0.08, dt * 10);
      c.rig.bodyGroup.rotation.x = THREE.MathUtils.lerp(c.rig.bodyGroup.rotation.x, (throttle < -0.1 ? 0.04 : boosting ? -0.035 : 0), dt * 10);
      c.rig.brakeMat.emissiveIntensity = throttle < -0.1 ? 3.2 : 0.9;
      for (const fl of c.rig.flameMeshes) {
        fl.visible = boosting;
        if (boosting) fl.scale.set(1, 1, 0.8 + Math.random() * 0.5);
      }

      // Track boundary collision
      const near = closestTrackSample(c.mesh.position.x, c.mesh.position.z);
      const halfW = trackWidth * 0.5 - 0.55;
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
      c.sampleIdx = near.idx;
      const quarter = Math.floor((near.idx / nLen) * 4);
      if (quarter === (c.checkpoint + 1) % 4) {
        c.checkpoint = quarter;
        if (quarter === 0 && c.sampleIdx < 14) {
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
        if (d < 1.85 && d > 0.01) {
          const push = (1.85 - d) * 0.5;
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

    // Camera (Cockpit vs Chase) with speed FOV feel
    const px = p.mesh.position.x, pz = p.mesh.position.z;
    const fxDir = -Math.sin(p.angle), fzDir = -Math.cos(p.angle);
    const targetFov = 62 + clamp(p.speed / p.spec.maxSpd, 0, 1.3) * 7;
    camera.fov = THREE.MathUtils.lerp(camera.fov, targetFov, dt * 6);
    camera.updateProjectionMatrix();

    if (camMode === 'cockpit') {
      cockpitGroup.visible = true;
      p.mesh.visible = false;
      wheelPivot.rotation.z = p.steer * 0.65;
      camera.position.set(px, 0.92, pz);
      camera.lookAt(px + fxDir * 14, 0.85, pz + fzDir * 14);
    } else {
      cockpitGroup.visible = false;
      p.mesh.visible = true;
      const desired = new THREE.Vector3(px - fxDir * 5.6, 2.35, pz - fzDir * 5.6);
      camera.position.lerp(desired, 1 - Math.exp(-dt * 11));
      camera.lookAt(px + fxDir * 4.8, 0.68, pz + fzDir * 4.8);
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

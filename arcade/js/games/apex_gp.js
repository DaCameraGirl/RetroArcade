import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { Input, isTouch } from '../core/input.js';
import { Audio } from '../core/audio.js';
import { Save } from '../core/save.js';
import { Fx } from '../core/fx.js';
import { canvasTexture, disposeTree, loadModel } from '../core/assets.js';
import { loadCustomAvatar } from '../lobby/avatar.js';

const clamp = THREE.MathUtils.clamp;

const VEHICLES = [
  { id: 'valkyrie', name: 'Valkyrie GT3 RS', model: 'apex_gt3', style: 'gt', color: 0x3ff6ff, accent: 0xf8fafc, caliper: 0xff3fb4, maxSpd: 35.6, accel: 22.2, brake: 33, turn: 2.49, fastTurn: .73, grip: .95, handling: 'Predictable turn-in and strong braking' },
  { id: 'formula', name: 'Apex Formula F1', model: 'apex_formula', style: 'formula', color: 0xef4444, accent: 0xffe448, caliper: 0xffe448, maxSpd: 36.0, accel: 22.5, brake: 35, turn: 2.47, fastTurn: .79, grip: .94, handling: 'Quick through fast bends and under braking' },
  { id: 'interceptor', name: 'Neon Interceptor', model: 'apex_hyper', style: 'hyper', color: 0xff4fd8, accent: 0x1e293b, caliper: 0x3ff6ff, maxSpd: 38.3, accel: 20.8, brake: 30, turn: 2.30, fastTurn: .71, grip: .88, handling: 'High top speed with stable sweeping turns' },
  { id: 'titan', name: 'Titan LMDh', model: 'apex_prototype', style: 'prototype', color: 0x39ff9a, accent: 0x0f172a, caliper: 0xff8a3f, maxSpd: 35.0, accel: 24.2, brake: 34, turn: 2.47, fastTurn: .75, grip: .97, handling: 'Strong traction when exiting corners' },
  { id: 'diablo', name: 'Diablo V12', model: 'apex_bull', style: 'bull', color: 0xf97316, accent: 0x0f172a, caliper: 0xffe448, maxSpd: 39.0, accel: 21.4, brake: 29, turn: 2.27, fastTurn: .69, grip: .86, handling: 'Highest top speed, with earlier braking points' },
  { id: 'trident', name: 'Trident MC', model: 'apex_trident', style: 'trident', color: 0x2563eb, accent: 0xf8fafc, caliper: 0x3ff6ff, maxSpd: 37.1, accel: 22.0, brake: 32, turn: 2.43, fastTurn: .72, grip: .92, handling: 'All-round pace for mixed circuits' },
  { id: 'stuttgart', name: 'Stuttgart 911', model: 'apex_stuttgart', style: 'stuttgart', color: 0xcbd5e1, accent: 0x84cc16, caliper: 0x84cc16, maxSpd: 35.6, accel: 23.4, brake: 33.5, turn: 2.61, fastTurn: .70, grip: .95, handling: 'Quick turn-in for tight corners' },
  { id: 'hellfire', name: 'Hellfire V8', model: 'apex_blower', style: 'blower', color: 0x1e293b, accent: 0xe11d48, caliper: 0xef4444, maxSpd: 36.8, accel: 25.2, brake: 28, turn: 2.31, fastTurn: .67, grip: .84, handling: 'Fastest launch, with more weight in corners' },
];

const CIRCUITS = [
  {
    id: 'harbor', name: 'Harbor Neon Circuit', sky: '#697884', ground: 0x343438, curb: 0x446479, width: 9.8,
    pts: [[0, 42], [28, 42], [44, 24], [38, 0], [46, -26], [24, -44], [-10, -38], [-38, -42], [-46, -12], [-34, 14], [-40, 34], [-20, 44]],
  },
  {
    id: 'canyon', name: 'Sunset Canyon', sky: '#8c7062', ground: 0x584333, curb: 0x995541, width: 9.0,
    pts: [[0, 44], [32, 40], [46, 12], [20, 6], [42, -22], [18, -44], [-14, -28], [-38, -44], [-48, -14], [-22, 4], [-44, 28], [-22, 44]],
  },
  {
    id: 'speedway', name: 'Cyber Speedway', sky: '#262e38', ground: 0x2b3436, curb: 0x6d555f, width: 10.6,
    pts: [[0, 38], [36, 38], [52, 18], [52, -18], [36, -38], [0, -38], [-36, -38], [-52, -18], [-52, 18], [-36, 38]],
  },
  {
    id: 'alpine', name: 'Alpine Switchback', sky: '#7e8f96', ground: 0x35423b, curb: 0x6f815f, width: 8.8,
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
    g.fillStyle = 'rgba(220,212,190,0.75)';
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

function buildGlbCarRig(spec, shadowTex) {
  const root = new THREE.Group();
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(2.45, 4.65),
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.02;
  root.add(shadow);

  const rig = {
    group: root,
    bodyGroup: null,
    steerPivots: [],
    spinGroups: [],
    brakeMat: null,
    flameMeshes: [],
  };

  loadModel(spec.model).then(g => {
    const model = SkeletonUtils.clone(g.scene);
    model.traverse(o => {
      if (o.isMesh) {
        o.castShadow = false;
        o.receiveShadow = false;
        if (o.material) o.material.envMapIntensity = 1.45;
      }
      if (o.name === 'BodyGroup') rig.bodyGroup = o;
      else if (o.name === 'Steer_FL' || o.name === 'Steer_FR') rig.steerPivots.push({ pivot: o, baseYaw: 0 });
      else if (o.name === 'Wheel_FL' || o.name === 'Wheel_FR' || o.name === 'Wheel_RL' || o.name === 'Wheel_RR') {
        rig.spinGroups.push({ group: o, dir: -1 });
      } else if (o.name === 'BrakeLights' && o.isMesh) {
        o.material = o.material.clone();
        rig.brakeMat = o.material;
      } else if (o.name === 'NitroFlame_-1' || o.name === 'NitroFlame_1') {
        o.visible = false;
        rig.flameMeshes.push(o);
      }
    });
    root.add(model);
  });

  return rig;
}

function buildRaceFacilities(circuit, gantry) {
  const { id, width, curb, name } = circuit;
  const colors = {
    harbor: [0xa9bcc8, 0x273e51, 0x5c7d88],
    canyon: [0xbd9b80, 0x503735, 0x9f5d43],
    speedway: [0x8890a2, 0x313047, 0x707caa],
    alpine: [0xb4bdad, 0x35493d, 0x6a806a],
  }[id];
  const concrete = new THREE.MeshStandardMaterial({ color: colors[0], roughness: .77 });
  const frame = new THREE.MeshStandardMaterial({ color: colors[1], roughness: .59, metalness: .31 });
  const accent = new THREE.MeshStandardMaterial({ color: colors[2], roughness: .53 });
  const glass = new THREE.MeshPhysicalMaterial({ color: 0x526c84, roughness: .26, metalness: .28, clearcoat: .7 });
  const matte = new THREE.MeshStandardMaterial({ color: 0x141c25, roughness: .83 });
  const light = new THREE.MeshBasicMaterial({ color: 0xeddfc7 });
  const side = width * .5 + 4.6;
  const facility = new THREE.Group();
  facility.name = 'Apex start straight facilities';
  gantry.add(facility);

  const panel = (material, dimensions, position) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(...dimensions), material);
    mesh.position.set(...position);
    facility.add(mesh);
    return mesh;
  };
  const lettering = canvasTexture(768, 128, (g, w, h) => {
    g.fillStyle = '#141e2b'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#e9e4d7'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = 'bold 37px system-ui';
    g.fillText(name.toUpperCase(), w * .5, h * .48, w - 40);
    g.fillStyle = '#' + curb.toString(16).padStart(6, '0');
    g.fillRect(22, h - 22, w - 44, 4);
  });
  const circuitSign = new THREE.Mesh(new THREE.PlaneGeometry(width * .75, .62), new THREE.MeshBasicMaterial({ map: lettering }));
  circuitSign.rotation.y = Math.PI;
  circuitSign.position.set(0, 4.2, -.193);
  facility.add(circuitSign);

  const standZ = -2;
  panel(concrete, [7.6, .32, 21.5], [side + 3.6, .16, standZ]);
  for (let row = 0; row < 5; row++) {
    const step = .48 * (row + 1);
    panel(concrete, [1.35, step, 20.8], [side + .74 + row * 1.36, step / 2 + .31, standZ]);
  }
  const seats = new THREE.InstancedMesh(new RoundedBoxGeometry(.38, .23, .5, 2, .045), accent, 130);
  const people = new THREE.InstancedMesh(new THREE.CapsuleGeometry(.13, .25, 2, 5), concrete, 60);
  const transform = new THREE.Object3D();
  let person = 0;
  for (let row = 0; row < 5; row++) for (let seat = 0; seat < 26; seat++) {
    const z = standZ - 9.5 + seat * .76;
    const x = side + .68 + row * 1.36;
    const y = .92 + row * .48;
    transform.position.set(x, y, z);
    transform.updateMatrix();
    seats.setMatrixAt(row * 26 + seat, transform.matrix);
    if ((seat * 13 + row * 19) % 7 < 3 && person < 60) {
      transform.position.set(x - .14, y + .24, z);
      transform.updateMatrix();
      people.setMatrixAt(person, transform.matrix);
      people.setColorAt(person++, new THREE.Color([0x607c9c, 0x9d5f47, 0xc19b71, 0x30343c][(row + seat) % 4]));
    }
  }
  people.count = person;
  facility.add(seats, people);
  for (const z of [-12.5, -5.5, 1.5, 8.5]) {
    panel(frame, [.22, 5.05, .22], [side + 7.1, 2.52, z]);
    panel(light, [2.25, .053, .095], [side + 3.55, 4.86, z]);
  }
  panel(frame, [8.4, .16, 22.0], [side + 3.2, 5, standZ]).rotation.z = .065;
  panel(glass, [.082, .83, 20.9], [side + .03, .82, standZ]);

  const pitZ = 2.1;
  panel(concrete, [6.5, 2.91, 20.2], [-side - 3.5, 1.45, pitZ]);
  panel(frame, [7.0, .24, 20.9], [-side - 3.25, 3.0, pitZ]);
  panel(glass, [3.9, .87, 18.4], [-side - 3.5, 3.57, pitZ]);
  panel(frame, [4.3, .15, 19.0], [-side - 3.5, 4.05, pitZ]);
  for (let bay = 0; bay < 5; bay++) {
    const z = pitZ - 8 + bay * 4;
    panel(frame, [.23, 2.22, 3.41], [-side - .20, 1.11, z]);
    panel(matte, [.07, 1.95, 2.92], [-side - .062, .99, z]);
    panel(accent, [.1, .23, 2.92], [-side - .04, 2.36, z]);
    panel(light, [.43, .064, 2.3], [-side + .61, 2.71, z]);
  }
}

function buildCircuitHorizon(circuit) {
  const group = new THREE.Group();
  group.name = 'Apex circuit horizon';
  const alignment = new THREE.Object3D();
  const form = {
    harbor: { geometry: () => new THREE.BoxGeometry(), color: 0x678196, spread: [8, 13, 10], base: [5, 3, 5] },
    canyon: { geometry: () => new THREE.DodecahedronGeometry(.72, 0), color: 0xa17252, spread: [14, 14, 11], base: [10, 4, 7] },
    speedway: { geometry: () => new THREE.BoxGeometry(), color: 0x485275, spread: [7, 16, 6], base: [3, 6, 3] },
    alpine: { geometry: () => new THREE.ConeGeometry(.68, 1.4, 7), color: 0x365a47, spread: [3, 9, 3], base: [4, 6, 4] },
  }[circuit.id];
  const material = new THREE.MeshStandardMaterial({ color: form.color, roughness: .92, flatShading: true });
  if (circuit.id === 'harbor' || circuit.id === 'speedway') {
    material.map = canvasTexture(128, 192, (g, w, h) => {
      g.fillStyle = '#a7b1b9'; g.fillRect(0, 0, w, h);
      for (let row = 0; row < 12; row++) for (let column = 0; column < 7; column++) {
        const illuminated = circuit.id === 'speedway' && (row * 13 + column * 7) % 9 === 0;
        g.fillStyle = illuminated ? '#f3deaf' : '#465161';
        g.fillRect(6 + column * 18, 10 + row * 14, 10, 7);
      }
      g.fillStyle = '#757e89'; g.fillRect(0, h - 14, w, 2);
    });
  }
  const instances = new THREE.InstancedMesh(form.geometry(), material, 36);
  const tint = new THREE.Color();
  for (let i = 0; i < instances.count; i++) {
    const angle = i * 2.399963;
    const radius = 66 + (i * 11 % 25);
    const scale = form.base.map((base, axis) => base + ((i * (13 + axis * 6)) % 17) / 16 * form.spread[axis]);
    const height = scale[1] * (circuit.id === 'alpine' ? .65 : .42);
    alignment.position.set(Math.cos(angle) * radius, height, Math.sin(angle) * radius);
    alignment.rotation.y = angle;
    alignment.scale.set(...scale);
    alignment.updateMatrix();
    instances.setMatrixAt(i, alignment.matrix);
    instances.setColorAt(i, tint.setScalar(.58 + ((i * 9) % 13) * .029));
  }
  group.add(instances);
  return group;
}

function buildRibbonTrack(samples, trackWidth, curbColor, asphaltTex, checkTex, circuit) {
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

  // The runoff remains visible between the curb and the raceway barrier.
  const barrierMat = new THREE.MeshStandardMaterial({ color: 0x80929e, metalness: .68, roughness: .36 });
  const serviceMat = new THREE.MeshStandardMaterial({ color: 0x344252, metalness: .33, roughness: .48 });
  const spacing = 4;
  const barrierCount = Math.floor(n / spacing) * 2;
  const beams = new THREE.InstancedMesh(new THREE.BoxGeometry(1, .20, .13), barrierMat, barrierCount * 2);
  const braces = new THREE.InstancedMesh(new THREE.BoxGeometry(.11, .92, .15), serviceMat, barrierCount);
  const marker = new THREE.Object3D();
  let barrier = 0;
  const verge = (i, side) => {
    const p = samples[i], q = samples[(i + 1) % n];
    const span = Math.hypot(q.x - p.x, q.z - p.z) || 1;
    const gap = side * (trackWidth * .5 + 3.5);
    return [p.x - (q.z - p.z) / span * gap, p.z + (q.x - p.x) / span * gap];
  };
  for (const side of [-1, 1]) {
    for (let i = 0; i + spacing <= n; i += spacing) {
      const [x, z] = verge(i, side);
      const [nx, nz] = verge((i + spacing) % n, side);
      const span = Math.hypot(nx - x, nz - z);
      marker.rotation.y = Math.atan2(z - nz, nx - x);
      marker.scale.set(span + .10, 1, 1);
      for (const [row, height] of [.41, .72].entries()) {
        marker.position.set((x + nx) * .5, height, (z + nz) * .5);
        marker.updateMatrix();
        beams.setMatrixAt(barrier * 2 + row, marker.matrix);
      }
      marker.position.set(x, .46, z);
      marker.scale.set(1, 1, 1);
      marker.updateMatrix();
      braces.setMatrixAt(barrier++, marker.matrix);
    }
  }
  beams.instanceMatrix.needsUpdate = true;
  braces.instanceMatrix.needsUpdate = true;
  group.add(beams, braces);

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
  buildRaceFacilities(circuit, gantry);

  return group;
}

export function createApexGP(ctx) {
  const id = 'apex-gp';
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#09071d');
  scene.fog = new THREE.Fog('#09071d', 40, 140);
  const hemi = new THREE.HemisphereLight(0xf3ecdf, 0x4b5357, 1.8);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff1d6, 1.9);
  sun.position.set(18, 35, 14);
  scene.add(sun);
  const rimLight = new THREE.DirectionalLight(0xd2dfec, 0.72);
  rimLight.position.set(-16, 14, -22);
  scene.add(rimLight);
  Promise.all(VEHICLES.map(v => loadModel(v.model))).catch(() => {});

  const camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.1, 220);
  camera.userData.customFit = true;

  const trackGroup = new THREE.Group();
  scene.add(trackGroup);

  // Detailed 3D F1/GT Cockpit overlay attached to camera in cockpit view
  const cockpitGroup = new THREE.Group();
  const dash = new THREE.Mesh(
    new RoundedBoxGeometry(1.56, .28, .52, 3, .10),
    new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.38, metalness: 0.55 })
  );
  dash.position.set(0, -0.44, -0.78);
  cockpitGroup.add(dash);

  const noseTip = new THREE.Mesh(
    new RoundedBoxGeometry(1.32, .16, .87, 3, .07),
    new THREE.MeshPhysicalMaterial({ color: 0x3ff6ff, metalness: 0.65, roughness: 0.2, clearcoat: 1 })
  );
  noseTip.position.set(0, -.51, -1.26);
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
  const garage = new THREE.Group();
  const turntable = new THREE.Mesh(
    new THREE.CylinderGeometry(2.85, 2.96, .19, 56),
    new THREE.MeshStandardMaterial({ color: 0x233241, metalness: .42, roughness: .39 }),
  );
  turntable.position.y = -.096;
  const rim = new THREE.Mesh(
    new THREE.RingGeometry(2.72, 2.78, 64),
    new THREE.MeshBasicMaterial({ color: 0xa9bfce, side: THREE.DoubleSide }),
  );
  rim.rotation.x = -Math.PI / 2;
  rim.position.y = .006;
  garage.add(turntable, rim);
  scene.add(garage);
  const previewRigs = new Map();
  let previewRig;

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
  let driverAvatar = null, boardingTime = 0, smokeClock = 0;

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
    trackGroup.add(buildCircuitHorizon(c));

    const vecs = c.pts.map(([x, z]) => new THREE.Vector3(x, 0, z));
    spline = new THREE.CatmullRomCurve3(vecs, true, 'catmullrom', 0.45);
    samples = spline.getSpacedPoints(220);

    trackGroup.add(buildRibbonTrack(samples, trackWidth, c.curb, asphaltTex, checkTex, c));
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

  function startRace(instant = false) {
    paused = false;
    ui.style.display = 'block';
    garage.visible = false;
    trackGroup.visible = true;
    camera.fov = 62;
    camera.updateProjectionMatrix();
    buildTrack();
    for (const c of cars) scene.remove(c.rig.group);
    cockpitGroup.visible = false;
    if (driverAvatar) { scene.remove(driverAvatar.root); driverAvatar = null; }
    cars = [];
    lapTime = 0;
    bestLap = null;
    elapsed = 0;
    shotsFired = 0;
    boardingTime = 0;

    noseTip.material.color.setHex(VEHICLES[vehicleIdx].color);

    const p0 = samples[0], p1 = samples[2];
    const startAngle = Math.atan2(p0.x - p1.x, p0.z - p1.z);
    const count = mode === 'timetrial' ? 1 : 4;
    const nx = Math.cos(startAngle), nz = -Math.sin(startAngle);
    for (let i = 0; i < count; i++) {
      const vSpec = i === 0 ? VEHICLES[vehicleIdx] : VEHICLES[(vehicleIdx + i) % VEHICLES.length];
      const rig = buildGlbCarRig(vSpec, shadowTex);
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
        progress: -row * 4,
        finishPlace: 0,
      });
    }
    if (instant) {
      state = 'racing';
    } else {
      state = 'boarding';
      const pCar = cars[0];
      loadCustomAvatar(Save.settings.avatar).then(av => {
        if (state !== 'boarding' || cars[0] !== pCar) return;
        driverAvatar = av;
        av.root.position.set(pCar.mesh.position.x - nx * 2.1, 0, pCar.mesh.position.z - nz * 2.1);
        av.root.rotation.y = startAngle + Math.PI * 0.5;
        av.animator.play('Walk', { fade: 0 });
        scene.add(av.root);
      }).catch(() => {});
    }
    renderUI();
  }

  function renderUI() {
    if (state === 'boarding') {
      ui.innerHTML = `<div class="game-top-bar" style="position:fixed;top:56px;left:50%;transform:translateX(-50%);background:rgba(9,12,26,0.9);padding:8px 16px;border-radius:10px;border:1px solid #ffe448;font-size:13px;font-weight:bold;color:#ffe448">ENTERING ${VEHICLES[vehicleIdx].name.toUpperCase()}...</div>`;
      return;
    }
    if (state === 'menu') {
      const spec = VEHICLES[vehicleIdx];
      if (!previewRigs.has(spec.id)) {
        const rig = buildGlbCarRig(spec, shadowTex);
        rig.group.name = 'Apex garage ' + spec.id;
        rig.group.rotation.y = -.52;
        previewRigs.set(spec.id, rig);
        garage.add(rig.group);
      }
      previewRig = previewRigs.get(spec.id);
      for (const rig of previewRigs.values()) rig.group.visible = rig === previewRig;
      garage.visible = true;
      trackGroup.visible = false;
      cockpitGroup.visible = false;
      for (const car of cars) car.mesh.visible = false;
      scene.background.setHex(0x162436);
      scene.fog.color.copy(scene.background);
      ctx.hud({ score: 0, level: 'GARAGE', lives: '' });
      const portrait = camera.aspect < .95;
      const shortScreen = innerHeight < 540;
      const scrollTop = ui.querySelector('[data-apex-options]')?.scrollTop ?? 0;
      const cBtns = CIRCUITS.map((c, i) => `<button data-circ="${i}" style="padding:5px 9px;border-radius:6px;border:1px solid ${circuitIdx === i ? '#3ff6ff' : '#334155'};background:${circuitIdx === i ? '#0e7490' : '#0f172a'};color:#fff;cursor:pointer;font-size:11px">${c.name}</button>`).join('');
      const vBtns = VEHICLES.map((v, i) => `<button data-veh="${i}" style="padding:5px 9px;border-radius:6px;border:1px solid ${vehicleIdx === i ? '#ffe448' : '#334155'};background:${vehicleIdx === i ? '#713f12' : '#0f172a'};color:#fff;cursor:pointer;font-size:11px">${v.name}</button>`).join('');
      const dBtns = Object.entries(DIFFS).map(([k, v]) => `<button data-diff="${k}" style="padding:4px 9px;border-radius:6px;border:1px solid ${difficulty === k ? '#39ff9a' : '#334155'};background:${difficulty === k ? '#065f46' : '#0f172a'};color:#fff;cursor:pointer;font-size:11px">${v.label}</button>`).join('');
      ui.innerHTML = `<div style="position:fixed;inset:0;display:flex;align-items:${portrait || shortScreen ? 'end' : 'center'};justify-content:flex-end;padding:12px;pointer-events:auto">
        <div style="max-width:min(100%, 535px);width:${portrait ? '100%' : '46vw'};max-height:${portrait ? '53dvh' : shortScreen ? 'calc(100dvh - 108px)' : '89dvh'};display:flex;flex-direction:column;overflow:hidden;background:rgba(12,18,34,0.96);border:1px solid #65839c;border-radius:16px">
          <div data-apex-options style="min-height:0;overflow-y:auto;overscroll-behavior:contain;-webkit-overflow-scrolling:touch;touch-action:pan-y;padding:14px 17px 0">
          <div style="font-size:${shortScreen ? 17 : 21}px;font-weight:700;color:#d8edf9;margin-bottom:9px">Motorsport pavilion</div>
          <div style="margin-bottom:10px;font-size:12px">Circuit: <div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:4px">${cBtns}</div></div>
          <div style="margin-bottom:10px;font-size:12px">Vehicle: <div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:4px">${vBtns}</div>
            <div aria-live="polite" style="margin-top:6px;color:#b9c8d8">${VEHICLES[vehicleIdx].handling}</div>
          </div>
          <div style="margin-bottom:14px;font-size:12px">AI Difficulty: <span style="display:inline-flex;gap:6px;margin-left:6px">${dBtns}</span></div>
          </div>
          <div style="display:flex;gap:7px;flex-wrap:wrap;flex-shrink:0;border-top:1px solid #42536c;padding:9px 11px;background:#172338">
            <button data-start="race" style="flex:1;min-height:44px;padding:5px;border-radius:8px;background:#94cfe3;color:#081829;font-size:11px;font-weight:bold;border:0;cursor:pointer">SINGLE RACE</button>
            <button data-start="championship" style="flex:1;min-height:44px;padding:5px;border-radius:8px;background:#d0b887;color:#1b1621;font-size:11px;font-weight:bold;border:0;cursor:pointer">CHAMPIONSHIP</button>
            <button data-start="timetrial" style="flex:1;min-height:44px;padding:5px;border-radius:8px;background:#b6acd7;color:#19142e;font-size:11px;font-weight:bold;border:0;cursor:pointer">TIME TRIAL</button>
          </div>
        </div>
      </div>`;
      ui.querySelector('[data-apex-options]').scrollTop = scrollTop;
      return;
    }

    const p = cars[0];
    if (!p) return;
    ui.innerHTML = `
      <div class="game-top-bar" id="apex-race-bar" style="position:fixed;top:52px;left:50%;transform:translateX(-50%);max-width:calc(100vw - 24px);display:flex;gap:10px;flex-wrap:wrap;justify-content:center;align-items:center;background:rgba(9,12,26,0.88);padding:6px 12px;border-radius:10px;border:1px solid #3ff6ff;font-size:12px;pointer-events:auto">
        <span data-race="position" style="color:#ffe448;font-weight:bold"></span>
        <span data-race="lap" style="color:#3ff6ff"></span>
        <span data-race="speed"></span>
        <span data-race="boost" style="color:#39ff9a"></span>
        <span data-race="best" style="color:#ff4fd8"></span>
        <button data-cam="1" style="padding:3px 8px;border-radius:6px;background:#1e293b;color:#3ff6ff;border:1px solid #475669;cursor:pointer;font-size:11px">${camMode.toUpperCase()} (C)</button>
        <button data-menu="1" style="padding:3px 8px;border-radius:6px;background:#1e293b;color:#cbd5e1;border:1px solid #475669;cursor:pointer;font-size:11px">GARAGE</button>
      </div>
    `;
    updateRaceHud(p, racePosition(p));
  }

  function updateRaceHud(p, position) {
    const details = {
      position: mode === 'timetrial' ? 'TIME TRIAL' : `POS ${position}/${cars.length}`,
      lap: `LAP ${Math.min(p.lap, totalLaps)}/${totalLaps}`,
      speed: `${Math.round(Math.abs(p.speed) * 6.4)} KM/H`,
      boost: `BOOST ${Math.round(p.boost * 100)}%`,
      best: bestLap ? `BEST ${bestLap.toFixed(1)}s` : '',
    };
    for (const [key, value] of Object.entries(details)) {
      const label = ui.querySelector(`[data-race="${key}"]`);
      if (label) {
        label.textContent = value;
        label.hidden = !value;
      }
    }
  }

  const removeResizeListener = ctx.renderer.onResize?.((width, height) => {
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    if (state === 'menu') renderUI();
  });

  ui.addEventListener('click', e => {
    const circ = e.target.closest('[data-circ]')?.dataset.circ;
    if (circ !== undefined) { circuitIdx = Number(circ); renderUI(); return; }
    const veh = e.target.closest('[data-veh]')?.dataset.veh;
    if (veh !== undefined) { vehicleIdx = Number(veh); renderUI(); return; }
    const diff = e.target.closest('[data-diff]')?.dataset.diff;
    if (diff) { difficulty = diff; renderUI(); return; }
    const st = e.target.closest('[data-start]')?.dataset.start;
    if (st) {
      mode = st;
      champRound = 0;
      champPoints = 0;
      if (mode === 'championship') circuitIdx = 0;
      startRace();
      return;
    }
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
    const steerIn = clamp(diff * 2.05, -1, 1);

    let boosting = false;
    if (Math.abs(curve) < 0.14 && Math.abs(diff) < 0.18 && c.boost > 0.45 && Math.random() < diffCfg.aiBoost) {
      boosting = true;
    }
    if (boosting) c.boost = Math.max(0, c.boost - dt * 0.42);
    else c.boost = Math.min(1, c.boost + dt * 0.14);

    const targetSpeed = c.spec.maxSpd * diffCfg.aiSpeed * paceMod * cornerThrottle * (boosting ? 1.16 : 1);
    const throttle = clamp((targetSpeed - c.speed) / 4.5, -.85, 1);
    return { throttle, steerIn, boosting };
  }

  function racePosition(car) {
    if (car.finishPlace) return car.finishPlace;
    return 1 + cars.filter(other => other !== car && (other.finishPlace || other.progress > car.progress)).length;
  }

  function update(dt) {
    if (paused) return;
    dt = Math.min(dt, 0.04);

    if (state === 'menu') {
      camera.aspect = innerWidth / innerHeight;
      const portrait = camera.aspect < .95;
      camera.fov = portrait ? 53 : 42;
      camera.updateProjectionMatrix();
      camera.position.set(5.95, 3.65, portrait ? 8.9 : 6.85);
      camera.lookAt(portrait ? 0 : 1.25 * camera.aspect, portrait ? -2.35 : .3, portrait ? 0 : -1.05 * camera.aspect);
      if (previewRig && !Save.settings.reducedMotion) previewRig.group.rotation.y += dt * .34;
      return;
    }

    if (state === 'boarding') {
      boardingTime += dt;
      const p = cars[0];
      if (p) {
        const nx = Math.cos(p.angle), nz = -Math.sin(p.angle);
        const fxDir = -Math.sin(p.angle), fzDir = -Math.cos(p.angle);
        const approach = clamp(boardingTime / .68, 0, 1);
        const seating = THREE.MathUtils.smoothstep(boardingTime, .68, 1.30);
        if (driverAvatar) {
          driverAvatar.animator.update(dt);
          const side = THREE.MathUtils.lerp(-2.1, -1.02, approach) * (1 - seating);
          driverAvatar.root.position.set(
            p.mesh.position.x + nx * side - fxDir * .23 * seating,
            -.35 * seating,
            p.mesh.position.z + nz * side - fzDir * .23 * seating
          );
          if (boardingTime >= .68) {
            driverAvatar.root.rotation.y = p.angle + Math.PI * (.5 + .5 * seating);
            driverAvatar.animator.play('Sit', { fade: .22, once: true });
          }
          driverAvatar.root.visible = seating < .85;
        }
        const portrait = camera.aspect < 1;
        const sideDistance = portrait ? 6.2 : 4.2;
        const rearDistance = portrait ? 4.5 : 2.6;
        camera.fov = portrait ? 86 : 60;
        camera.position.set(
          p.mesh.position.x - nx * sideDistance - fxDir * rearDistance,
          portrait ? 2.35 : 1.75,
          p.mesh.position.z - nz * sideDistance - fzDir * rearDistance
        );
        camera.lookAt(p.mesh.position.x, 0.65, p.mesh.position.z);
      }
      if (boardingTime >= 1.35) {
        if (driverAvatar) { scene.remove(driverAvatar.root); driverAvatar = null; }
        state = 'racing';
        Audio.sfx('power');
        renderUI();
      }
      return;
    }

    if (state !== 'racing') return;
    elapsed += dt;
    lapTime += dt;
    smokeClock += dt;

    if (Input.pressed('view') || Input.pressed('camReset')) { camMode = camMode === 'chase' ? 'cockpit' : 'chase'; renderUI(); }

    const p = cars[0];
    const nLen = samples.length - 1;
    for (const c of cars) {
      if (c.finishPlace) continue;
      let throttle = 0, steerIn = 0, boosting = false;
      if (c.isPlayer) {
        const a = Input.axis();
        throttle = isTouch() && Input.down('fire') && a.y > -.15 ? 1 : a.y;
        steerIn = -a.x;
        if ((isTouch() ? Input.down('alt') : Input.down('fire') || Input.pointer.down) && c.boost > 0.05) {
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
      else if (throttle < -0.05) {
        const deceleration = c.speed > 0 ? c.spec.brake : 18;
        c.speed = Math.max(c.speed > 0 ? 0 : -10, c.speed + deceleration * throttle * dt);
      }
      else c.speed *= (1 - 1.35 * dt);

      c.steer = THREE.MathUtils.lerp(c.steer, steerIn, dt * 8.5);
      const speed = Math.abs(c.speed);
      const fastSteer = THREE.MathUtils.lerp(1, c.spec.fastTurn, clamp((speed - 12) / 24, 0, 1));
      const steerFactor = Math.min(speed / 8, 1) * fastSteer * Math.sign(c.speed);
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
      if (c.rig.bodyGroup) {
        c.rig.bodyGroup.rotation.z = THREE.MathUtils.lerp(c.rig.bodyGroup.rotation.z, -c.steer * clamp(c.speed / 28, 0, 1) * 0.06, dt * 10);
        c.rig.bodyGroup.rotation.x = THREE.MathUtils.lerp(c.rig.bodyGroup.rotation.x, (throttle < -0.1 ? 0.035 : boosting ? -0.03 : 0), dt * 10);
      }
      if (c.rig.brakeMat) c.rig.brakeMat.emissiveIntensity = throttle < -0.1 ? 4.0 : 1.2;
      for (const fl of c.rig.flameMeshes) {
        fl.visible = boosting;
        if (boosting) fl.scale.set(1, 1, 0.8 + Math.random() * 0.5);
      }

      // Exhaust & tire smoke particles
      if (smokeClock > 0.06) {
        const bx = c.mesh.position.x - fxDir * 1.95;
        const bz = c.mesh.position.z - fzDir * 1.95;
        if (boosting || (throttle > 0.25 && Math.abs(c.speed) < 16)) {
          fx.burst(new THREE.Vector3(bx, 0.22, bz), boosting ? 0x3ff6ff : 0x94a3b8, 2);
        }
        if (Math.abs(c.steer) > 0.35 && Math.abs(c.speed) > 15) {
          const rx = Math.cos(c.angle) * 0.78, rz = -Math.sin(c.angle) * 0.78;
          fx.burst(new THREE.Vector3(bx - rx, 0.12, bz - rz), 0xe2e8f0, 2);
          fx.burst(new THREE.Vector3(bx + rx, 0.12, bz + rz), 0xe2e8f0, 2);
        }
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
        if (quarter === 0) {
          c.lap++;
          if (c.isPlayer) {
            if (!bestLap || lapTime < bestLap) bestLap = lapTime;
            lapTime = 0;
            Audio.sfx('power');
          }
        }
      }
      const behindLine = c.checkpoint === 0 && quarter === 3;
      c.progress = (c.lap - 1 - Number(behindLine)) * nLen + c.sampleIdx;
      if (c.lap > totalLaps) c.finishPlace = 1 + cars.filter(other => other.finishPlace).length;
    }
    if (p.finishPlace) {
      const place = p.finishPlace;
      const raceScore = Math.max(400, (5 - place) * 1200 + Math.floor(Math.max(0, 120 - elapsed) * 20));
      if (place === 1) ctx.achieve(`${id}:win`);
      if (mode === 'championship') {
        champPoints += (5 - place) * 10;
        if (champRound < CIRCUITS.length - 1) {
          circuitIdx = ++champRound;
          startRace();
          return;
        }
      }
      state = 'over';
      ctx.gameOver(raceScore + champPoints * 20);
      return;
    }

    // Car-to-car collisions
    for (let i = 0; i < cars.length; i++) {
      for (let j = i + 1; j < cars.length; j++) {
        const a = cars[i], b = cars[j];
        if (a.finishPlace || b.finishPlace) continue;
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
    const portraitFov = 2 * THREE.MathUtils.radToDeg(Math.atan(Math.tan(THREE.MathUtils.degToRad(targetFov / 2)) * .95 / camera.aspect));
    camera.fov = THREE.MathUtils.lerp(camera.fov, clamp(portraitFov, targetFov, 98), dt * 6);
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

    if (smokeClock > 0.06) smokeClock = 0;
    fx.update(dt, camera);
    const pos = racePosition(p);
    const liveScore = Math.max(0, Math.floor(p.progress * 12));
    ctx.hud({ score: liveScore, lives: `P${pos}`, level: `LAP ${Math.min(p.lap, totalLaps)}/${totalLaps}` });
    if (Math.floor(elapsed * 8) !== Math.floor((elapsed - dt) * 8)) updateRaceHud(p, pos);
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
    restart() {
      if (mode === 'championship' && state === 'over') {
        champRound = 0;
        champPoints = 0;
        circuitIdx = 0;
      }
      startRace();
    },
    dispose() { state = 'disposed'; removeResizeListener?.(); ui.remove(); fx.dispose(); disposeTree(scene); },
    qa() {
      const p = cars[0];
      return {
        id,
        score: p ? Math.max(0, Math.floor(p.progress * 12)) : 0,
        level: p ? p.lap : 1,
        lives: totalLaps,
        mode,
        circuit: CIRCUITS[circuitIdx].id,
        vehicle: VEHICLES[vehicleIdx].id,
        previewLoaded: state === 'menu' && !!previewRig?.bodyGroup,
        camMode,
        state, rigLoaded: !!p?.rig.bodyGroup, boardingAvatar: !!driverAvatar,
        speed: p?.speed ?? 0, steering: p?.steer ?? 0,
        heading: p?.angle ?? 0, sampleIndex: p?.sampleIdx ?? 0,
        finishPlace: p?.finishPlace ?? 0, bestLap, champRound, champPoints,
        shotsFired,
        player: p ? [p.mesh.position.x, p.mesh.position.y, p.mesh.position.z] : [0, 0, 0],
        elapsed,
      };
    },
    qaTrack() { return samples.slice(0, -1).map(point => [point.x, point.z]); },
    qaStartRace(m = 'race') { mode = m; startRace(true); },
  };
}

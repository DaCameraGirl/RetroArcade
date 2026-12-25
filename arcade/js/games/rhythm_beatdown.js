import * as THREE from 'three';
import { Input, isTouch } from '../core/input.js';
import { Audio, TRACKS } from '../core/audio.js';
import { Save } from '../core/save.js';
import { Fx } from '../core/fx.js';
import { disposeTree } from '../core/assets.js';
import { loadCustomAvatar, avatarBone, avatarArm, poseAvatarFingers, EQUIPMENT_GRIPS } from '../lobby/avatar.js';

// Luxury Grand Retro Arcade stage palette (sapphire, rosewood/burgundy, champagne gold, emerald)
const LANES = [-1.8, -0.6, 0.6, 1.8];
const COLS = [0x4a78c2, 0xd96b8e, 0xd7b77a, 0x5ab891];
const KEY_LABELS = ['A', 'S', 'D', 'F'];
const HIT_Z = 2.2;
const SPAWN_Z = -5.6;
const TRAVEL_DIST = HIT_Z - SPAWN_Z;
const css = c => '#' + c.toString(16).padStart(6, '0');

const SONGS = [
  { id: 'starlight-carpet', title: 'Starlight Carpet', mood: 'Warm Lounge' },
  { id: 'neon-drive', title: 'Grand Drive', mood: 'Smooth Groove' },
  { id: 'laser-lounge', title: 'Sapphire Lounge', mood: 'Club Classic' },
  { id: 'g-rhythm', title: 'Grand Beatdown', mood: 'Stage Anthem' },
  { id: 'token-rush', title: 'Token Rush', mood: 'Finale Tempo' },
].map(s => {
  const t = TRACKS.find(tr => tr.id === s.id);
  return { ...s, bpm: t?.bpm || 120 };
});

const DIFFICULTIES = {
  beginner: { label: 'BEGINNER', perfect: 0.085, great: 0.145, good: 0.215, lives: 10, speedMul: 0.82, failProtected: true },
  intermediate: { label: 'INTERMEDIATE', perfect: 0.06, great: 0.11, good: 0.165, lives: 6, speedMul: 1.0, failProtected: false },
  expert: { label: 'EXPERT', perfect: 0.042, great: 0.082, good: 0.13, lives: 5, speedMul: 1.16, failProtected: false },
};

// Distinct per-song chart structures aligned to each track's tempo, groove & 4-bar phrasing.
// Each motif note: [beatOffset, lane, holdBeats (optional), chordLane (optional)]
const SONG_CHARTS = {
  'starlight-carpet': {
    bars: 24, // 96 beats (~55.4s @ 104 BPM)
    chorusBar: 8,
    climaxBar: 16,
    motifs: {
      intro: [
        [[0, 0, 1.5], [2, 2, 1.5]],
        [[0, 1, 1.0], [1.5, 2], [2.5, 3, 1.0]],
        [[0, 2, 1.5], [2, 1], [3, 0]],
        [[0, 0], [1, 1], [2, 2, 1.5]],
      ],
      verse: [
        [[0, 0, 1.0], [1.5, 1], [2, 2, 1.0], [3.5, 3]],
        [[0, 3, 1.0], [1.5, 2], [2, 1], [3, 0, 0.75]],
        [[0, 1], [1, 2], [2, 3, 1.25], [3.5, 1]],
        [[0, 0, 0.75], [1, 2], [2, 1], [3, 2], [3.5, 3]],
      ],
      chorus: [
        [[0, 0, 1.25, 3], [1.5, 1], [2, 2, 1.25], [3.5, 1]],
        [[0, 1, 0, 2], [1, 3], [2, 0, 1.0, 3], [3.5, 2]],
        [[0, 0], [0.5, 1], [1, 2], [2, 3, 1.25, 0], [3.5, 2]],
        [[0, 2, 1.0, 1], [1.5, 0], [2, 3, 1.25], [3.5, 1]],
      ],
    },
  },
  'neon-drive': {
    bars: 28, // 112 beats (~56.9s @ 118 BPM)
    chorusBar: 8,
    climaxBar: 20,
    motifs: {
      intro: [
        [[0, 0], [1, 2], [2, 1], [3, 3]],
        [[0, 0], [1, 1], [2, 2, 1.25], [3.5, 3]],
        [[0, 3], [1, 1], [2, 2], [3, 0]],
        [[0, 0, 0.75], [1, 2], [2, 3], [3, 1]],
      ],
      verse: [
        [[0, 0], [1, 2], [1.5, 1], [2, 3], [3, 2], [3.5, 0]],
        [[0, 1, 0.75], [1, 3], [2, 0], [2.5, 2], [3, 1], [3.5, 3]],
        [[0, 2], [0.5, 3], [1, 1], [2, 0, 1.0], [3.5, 2]],
        [[0, 0], [1, 2], [2, 1, 0, 2], [3, 3], [3.5, 1]],
      ],
      chorus: [
        [[0, 0, 0, 2], [1, 1, 0, 3], [2, 0, 1.0], [3, 2], [3.5, 3]],
        [[0, 1, 0, 3], [0.5, 2], [1, 0], [2, 1, 0, 2], [2.5, 3], [3, 2], [3.5, 0]],
        [[0, 3, 0.75, 0], [1, 2], [1.5, 1], [2, 0, 0, 3], [3, 2], [3.5, 1]],
        [[0, 0], [0.5, 1], [1, 2, 0, 3], [2, 1, 1.25, 0], [3.5, 2]],
      ],
    },
  },
  'laser-lounge': {
    bars: 28, // 112 beats (~54.2s @ 124 BPM)
    chorusBar: 8,
    climaxBar: 16,
    motifs: {
      intro: [
        [[0, 1], [1.5, 2], [2.5, 0], [3.5, 3]],
        [[0, 0, 1.25], [1.5, 3], [2.5, 2], [3.5, 1]],
        [[0, 2], [1, 0], [2, 3, 1.0], [3.5, 1]],
        [[0, 1], [1.5, 3], [2, 2], [3, 0]],
      ],
      verse: [
        [[0, 0], [0.75, 2], [1.5, 1], [2.5, 3], [3, 2], [3.5, 0]],
        [[0, 3, 0.75], [1, 1], [1.5, 2], [2.5, 0], [3, 1], [3.5, 3]],
        [[0, 1], [0.5, 2], [1.5, 3, 1.0], [2.75, 1], [3.5, 0]],
        [[0, 2], [1, 0], [1.5, 3], [2, 1, 0.75], [3, 2], [3.5, 3]],
      ],
      chorus: [
        [[0, 0, 0, 3], [0.75, 1], [1.5, 2, 0, 3], [2.5, 1], [3, 0], [3.5, 2]],
        [[0, 1, 0.75, 2], [1, 3], [1.5, 0], [2, 3, 0, 1], [2.75, 2], [3.5, 0]],
        [[0, 0], [0.5, 1], [1, 2], [1.5, 3, 1.0, 0], [3, 2], [3.5, 1]],
        [[0, 2, 0, 0], [0.75, 3], [1.5, 1, 0, 2], [2.5, 0], [3, 3, 0.75]],
      ],
    },
  },
  'g-rhythm': {
    bars: 32, // 128 beats (60.0s @ 128 BPM)
    chorusBar: 8,
    climaxBar: 20,
    motifs: {
      intro: [
        [[0, 0], [1, 1], [2, 2], [3, 3]],
        [[0, 3], [1, 2], [2, 1, 1.0], [3.5, 0]],
        [[0, 0, 0.75], [1, 2], [2, 1], [3, 3]],
        [[0, 1], [1, 2], [2, 0, 0, 3], [3, 2]],
      ],
      verse: [
        [[0, 0], [0.5, 1], [1, 2], [2, 3, 0.75], [3, 2], [3.5, 1]],
        [[0, 3], [0.5, 2], [1, 1], [2, 0], [2.5, 2], [3, 1], [3.5, 3]],
        [[0, 0, 1.0], [1.5, 2], [2, 3], [2.5, 1], [3, 2], [3.5, 0]],
        [[0, 1, 0, 2], [1, 0], [1.5, 3], [2, 2], [2.5, 1], [3, 0, 0.75]],
      ],
      chorus: [
        [[0, 0, 0, 3], [0.5, 1], [1, 2], [1.5, 3], [2, 1, 1.0, 2], [3.5, 0]],
        [[0, 0, 0, 2], [0.5, 3], [1, 1, 0, 3], [2, 2], [2.5, 0], [3, 1], [3.5, 3]],
        [[0, 3, 0, 1], [0.5, 2], [1, 0, 0.75], [2, 3, 0, 0], [2.5, 2], [3, 1], [3.5, 0]],
        [[0, 0], [0.5, 1], [1, 2], [1.5, 3], [2, 0, 1.25, 3], [3.5, 2]],
      ],
    },
  },
  'token-rush': {
    bars: 36, // 144 beats (57.6s @ 150 BPM)
    chorusBar: 8,
    climaxBar: 20,
    motifs: {
      intro: [
        [[0, 0], [1, 2], [2, 1], [3, 3]],
        [[0, 3], [1, 1], [2, 2], [3, 0]],
        [[0, 0], [0.5, 2], [1, 1], [2, 3, 1.0], [3.5, 1]],
        [[0, 1], [1, 3], [2, 0], [2.5, 2], [3, 3]],
      ],
      verse: [
        [[0, 0], [0.5, 1], [1, 2], [1.5, 3], [2, 2], [2.5, 1], [3, 0], [3.5, 2]],
        [[0, 3], [0.5, 2], [1, 0], [1.5, 1], [2, 3, 0.75], [3, 2], [3.5, 0]],
        [[0, 1], [0.5, 2], [1, 1], [1.5, 0], [2, 2], [2.5, 3], [3, 1], [3.5, 2]],
        [[0, 0, 0, 3], [1, 1], [1.5, 2], [2, 3], [2.5, 1], [3, 0], [3.5, 3]],
      ],
      chorus: [
        [[0, 0, 0, 3], [0.5, 1], [1, 2, 0, 3], [1.5, 0], [2, 1], [2.5, 2], [3, 3, 0.75, 0]],
        [[0, 1, 0, 2], [0.5, 3], [1, 0], [1.5, 2], [2, 0, 0, 3], [2.5, 1], [3, 2], [3.5, 3]],
        [[0, 3], [0.5, 2], [1, 1], [1.5, 0], [2, 1, 0, 2], [2.5, 3], [3, 0, 0.75, 3]],
        [[0, 0, 0, 2], [0.5, 1], [1, 3, 0, 1], [1.5, 2], [2, 0], [2.5, 3], [3, 1, 0.75, 2]],
      ],
    },
  },
};

function buildStage(scene) {
  const stageMat = new THREE.MeshStandardMaterial({ color: 0x131b2e, roughness: 0.34, metalness: 0.35 });
  const floorMat = new THREE.MeshStandardMaterial({ color: 0x0d1324, roughness: 0.62, metalness: 0.22 });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xd7b77a, roughness: 0.26, metalness: 0.85 });
  const sapphireMat = new THREE.MeshStandardMaterial({ color: 0x1c3158, roughness: 0.28, metalness: 0.45 });
  const drapeMat = new THREE.MeshStandardMaterial({ color: 0x451a2d, roughness: 0.88, metalness: 0.05 });
  const speakerMat = new THREE.MeshStandardMaterial({ color: 0x161f33, roughness: 0.62, metalness: 0.2 });
  const coneMat = new THREE.MeshStandardMaterial({ color: 0x3b4863, roughness: 0.38, metalness: 0.45 });
  const dustMat = new THREE.MeshStandardMaterial({ color: 0xc9a467, roughness: 0.25, metalness: 0.82 });
  const place = (geometry, material, x, y, z) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    scene.add(mesh);
    return mesh;
  };

  place(new THREE.PlaneGeometry(44, 44), floorMat, 0, -0.24, 0).rotation.x = -Math.PI / 2;
  // Stage deck brought closer so performer sits right behind the highway lip at z = -5.5
  place(new THREE.BoxGeometry(15.2, 0.44, 6.4), stageMat, 0, -0.02, -8.7);
  const lip = place(new THREE.BoxGeometry(15.2, 0.075, 0.09), new THREE.MeshBasicMaterial({ color: 0xd7b77a, toneMapped: false }), 0, 0.17, -5.5);

  // Raised luxury spotlight plinth at z = -6.2
  const plinthGroup = new THREE.Group();
  plinthGroup.position.set(0, 0.2, -6.2);
  const plinthBase = new THREE.Mesh(new THREE.CylinderGeometry(1.38, 1.54, 0.14, 24), sapphireMat);
  plinthBase.position.y = 0.07;
  const plinthTop = new THREE.Mesh(new THREE.CylinderGeometry(1.22, 1.28, 0.08, 24), stageMat);
  plinthTop.position.y = 0.18;
  const plinthTrim = new THREE.Mesh(new THREE.TorusGeometry(1.25, 0.032, 10, 48), brassMat);
  plinthTrim.rotation.x = Math.PI / 2;
  plinthTrim.position.y = 0.22;
  const plinthGlowMat = new THREE.MeshBasicMaterial({ color: 0x4a78c2, transparent: true, opacity: 0.72, toneMapped: false });
  const plinthGlow = new THREE.Mesh(new THREE.RingGeometry(0.95, 1.18, 36), plinthGlowMat);
  plinthGlow.rotation.x = -Math.PI / 2;
  plinthGlow.position.y = 0.225;
  plinthGroup.add(plinthBase, plinthTop, plinthTrim, plinthGlow);
  scene.add(plinthGroup);

  // Velvet theater side drapes & brass truss
  for (const side of [-1, 1]) {
    place(new THREE.BoxGeometry(2.4, 7.8, 0.55), drapeMat, side * 7.2, 3.6, -9.8);
    place(new THREE.CylinderGeometry(0.11, 0.11, 7.4, 12), brassMat, side * 5.9, 3.5, -9.4);
  }
  place(new THREE.BoxGeometry(13.0, 0.16, 0.3), brassMat, 0, 6.8, -9.4);

  // 6 Luxury acoustic speaker cabinets (3 stacked per side) with animated cones
  const speakerCones = [];
  for (const side of [-1, 1]) {
    for (let level = 0; level < 3; level++) {
      const box = place(new THREE.BoxGeometry(1.42, 0.98, 0.98), speakerMat, side * 4.85, 0.7 + level * 1.04, -7.8);
      box.rotation.y = -side * 0.24;
      const trim = new THREE.Mesh(new THREE.BoxGeometry(1.46, 0.04, 1.0), brassMat);
      trim.position.y = 0.49;
      box.add(trim);
      for (const [cx, cy, r, role] of [[-0.32, 0.14, 0.22, 'sub'], [0.32, 0.14, 0.22, 'sub'], [0, -0.25, 0.15, 'tweet']]) {
        const cone = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 0.68, 0.06, 18), coneMat);
        cone.rotation.x = Math.PI / 2;
        cone.position.set(cx, cy, 0.51);
        const cap = new THREE.Mesh(new THREE.SphereGeometry(r * 0.34, 10, 8), dustMat);
        cap.position.y = 0.03;
        cone.add(cap);
        box.add(cone);
        speakerCones.push({ cone, baseZ: 0.51, role, level });
      }
    }
  }
  return { lip, speakerCones, plinthGlowMat };
}

function makeBaton(accentHex) {
  const group = new THREE.Group();
  const handle = new THREE.Mesh(
    new THREE.CylinderGeometry(0.022, 0.018, 0.34, 10),
    new THREE.MeshStandardMaterial({ color: 0x182238, roughness: 0.3, metalness: 0.7 }),
  );
  handle.position.y = 0.14;
  const collar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.028, 0.028, 0.04, 12),
    new THREE.MeshStandardMaterial({ color: 0xd7b77a, roughness: 0.24, metalness: 0.85 }),
  );
  collar.position.y = 0.29;
  const tip = new THREE.Mesh(
    new THREE.SphereGeometry(0.042, 12, 10),
    new THREE.MeshBasicMaterial({ color: accentHex, toneMapped: false }),
  );
  tip.position.y = 0.34;
  group.add(handle, collar, tip);
  return group;
}

export function createRhythmBeatdown(ctx) {
  const id = 'rhythm-beatdown';
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#0d1324');
  scene.fog = new THREE.Fog('#0d1324', 18, 42);
  scene.add(new THREE.HemisphereLight(0xeef2ff, 0x1c253d, 1.15));
  const { lip, speakerCones, plinthGlowMat } = buildStage(scene);

  // Stage backdrop canvas driven by the beat clock & combo energy
  const wallCanvas = document.createElement('canvas');
  wallCanvas.width = 640; wallCanvas.height = 300;
  const wall = wallCanvas.getContext('2d');
  const wallTexture = new THREE.CanvasTexture(wallCanvas);
  wallTexture.colorSpace = THREE.SRGBColorSpace;
  const wallMesh = new THREE.Mesh(new THREE.PlaneGeometry(11.6, 5.4), new THREE.MeshBasicMaterial({ map: wallTexture, toneMapped: false }));
  wallMesh.position.set(0, 3.4, -10.8);
  scene.add(wallMesh);
  const wallFrame = new THREE.Mesh(new THREE.BoxGeometry(12.0, 5.8, 0.2), new THREE.MeshStandardMaterial({ color: 0xd7b77a, metalness: 0.75, roughness: 0.28 }));
  wallFrame.position.set(0, 3.4, -10.96);
  scene.add(wallFrame);

  // Stage floor illuminated tiles
  const tileCols = 10, tileRows = 3;
  const tiles = new THREE.InstancedMesh(new THREE.BoxGeometry(0.96, 0.04, 0.96), new THREE.MeshBasicMaterial({ toneMapped: false }), tileCols * tileRows);
  const tileMatrix = new THREE.Matrix4(), tileColor = new THREE.Color();
  for (let r = 0; r < tileRows; r++) {
    for (let c = 0; c < tileCols; c++) {
      tileMatrix.makeTranslation((c - (tileCols - 1) / 2) * 1.0, 0.21, -9.8 + r * 1.0);
      tiles.setMatrixAt(r * tileCols + c, tileMatrix);
      tiles.setColorAt(r * tileCols + c, tileColor.setHex(0x15223d));
    }
  }
  scene.add(tiles);

  // Warm concert spotlights + sweeping cones
  const keySpot = new THREE.SpotLight(0xfff1d6, 175, 26, Math.PI / 7, 0.5);
  keySpot.position.set(0, 8.6, -2.5); keySpot.target.position.set(0, 1.0, -6.2);
  scene.add(keySpot, keySpot.target);
  const washSpot = new THREE.SpotLight(0xd7b77a, 95, 26, Math.PI / 4, 0.78);
  washSpot.position.set(0, 8.2, -4.2); washSpot.target.position.set(0, 0.5, -9.5);
  scene.add(washSpot, washSpot.target);
  const beamGeo = new THREE.ConeGeometry(0.82, 7.2, 16, 1, true).translate(0, -3.6, 0);
  const beams = [-4.2, -1.9, 1.9, 4.2].map((x, i) => {
    const mat = new THREE.MeshBasicMaterial({ color: COLS[i % 4], transparent: true, opacity: 0.07, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    const beam = new THREE.Mesh(beamGeo, mat);
    beam.position.set(x, 6.7, -9.4);
    scene.add(beam);
    return { beam, mat, phase: i * 1.1 };
  });

  // Performer avatar on raised spotlight plinth at z = -6.2
  let dancer = null, disposed = false;
  loadCustomAvatar(Save.settings.avatar).then(avatar => {
    if (disposed) { disposeTree(avatar.root); return; }
    const bone = (...names) => {
      const b = avatarBone(avatar.root, ...names);
      return b && { bone: b, rest: b.quaternion.clone() };
    };
    const armRigs = [avatarArm(avatar.root, 'Left'), avatarArm(avatar.root, 'Right')];
    armRigs.forEach(rig => { if (rig) poseAvatarFingers(rig, EQUIPMENT_GRIPS.mallet); });
    const leftHand = avatarBone(avatar.root, 'LeftHand', 'Palm.L');
    const rightHand = avatarBone(avatar.root, 'RightHand', 'Palm.R');
    if (leftHand) {
      const batonL = makeBaton(0x8fb3d9);
      batonL.rotation.x = Math.PI / 2;
      batonL.position.set(0, 0.05, 0.03);
      leftHand.add(batonL);
    }
    if (rightHand) {
      const batonR = makeBaton(0xd7b77a);
      batonR.rotation.x = Math.PI / 2;
      batonR.position.set(0, 0.05, 0.03);
      rightHand.add(batonR);
    }
    dancer = {
      ...avatar,
      arms: [bone('LeftArm', 'UpperArm.L'), bone('RightArm', 'UpperArm.R')],
      armRigs,
      fore: [bone('LeftForeArm', 'LowerArm.L'), bone('RightForeArm', 'LowerArm.R')],
      legs: [bone('LeftUpLeg', 'UpperLeg.L'), bone('RightUpLeg', 'UpperLeg.R')],
      knees: [bone('LeftLeg', 'LowerLeg.L'), bone('RightLeg', 'LowerLeg.R')],
      hips: bone('Hips', 'Pelvis'),
      spine: bone('Spine1', 'Spine', 'Abdomen'),
      head: bone('Head', 'Neck'),
      lastBeatGrip: null,
    };
    avatar.root.position.set(0, 0.42, -6.2);
    avatar.root.scale.multiplyScalar(1.2);
    avatar.root.name = 'Rhythm performer';
    scene.add(avatar.root);
  }).catch(() => {});

  const camera = new THREE.PerspectiveCamera(48, innerWidth / innerHeight, 0.1, 60);
  camera.userData.customFit = true;
  let fittedAspect = 0;
  camera.position.set(0, 6.8, 9.2);
  camera.lookAt(0, 0.45, -3.0);

  // Dark sapphire glass note highway with champagne gold outer rails
  const highway = new THREE.Mesh(
    new THREE.BoxGeometry(5.2, 0.2, 8.8),
    new THREE.MeshStandardMaterial({ color: 0x0f172b, roughness: 0.2, metalness: 0.55 }),
  );
  highway.position.set(0, -0.1, -1.2);
  scene.add(highway);
  const laneFloors = LANES.map((x, i) => {
    const mat = new THREE.MeshBasicMaterial({ color: COLS[i], transparent: true, opacity: 0.09, toneMapped: false, depthWrite: false });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1.14, 8.5), mat);
    m.rotation.x = -Math.PI / 2; m.position.set(x, 0.006, -1.25);
    scene.add(m);
    return mat;
  });
  for (const [i, x] of [-2.43, -1.2, 0, 1.2, 2.43].entries()) {
    const edge = i === 0 || i === 4;
    const rail = new THREE.Mesh(
      new THREE.BoxGeometry(edge ? 0.075 : 0.025, 0.025, 8.5),
      new THREE.MeshBasicMaterial({ color: edge ? 0xd7b77a : 0x33476b, toneMapped: false }),
    );
    rail.position.set(x, 0.012, -1.25);
    scene.add(rail);
  }

  // Hit line bar across all lanes
  const hitLine = new THREE.Mesh(new THREE.BoxGeometry(4.94, 0.03, 0.085), new THREE.MeshBasicMaterial({ color: 0xf4e4bc, toneMapped: false }));
  hitLine.position.set(0, 0.018, HIT_Z);
  scene.add(hitLine);

  const beatLineGeo = new THREE.PlaneGeometry(4.86, 0.035);
  const beatLines = Array.from({ length: 12 }, () => {
    const mat = new THREE.MeshBasicMaterial({ color: 0x6b7ca6, transparent: true, opacity: 0.45, toneMapped: false, depthWrite: false });
    const m = new THREE.Mesh(beatLineGeo, mat);
    m.rotation.x = -Math.PI / 2; m.position.y = 0.01;
    scene.add(m);
    return m;
  });

  // Large, clear timing target receptors + lane surge beams
  const receptors = LANES.map((lx, i) => {
    const group = new THREE.Group();
    group.position.set(lx, 0.025, HIT_Z);
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.32, 0.46, 32), new THREE.MeshBasicMaterial({ color: COLS[i], side: THREE.DoubleSide, toneMapped: false }));
    ring.rotation.x = -Math.PI / 2;
    const disc = new THREE.Mesh(new THREE.CircleGeometry(0.32, 32), new THREE.MeshBasicMaterial({ color: COLS[i], transparent: true, opacity: 0.18, toneMapped: false }));
    disc.rotation.x = -Math.PI / 2; disc.position.y = -0.002;
    const beamMat = new THREE.MeshBasicMaterial({ color: COLS[i], transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
    const beam = new THREE.Mesh(new THREE.PlaneGeometry(1.12, 7.6), beamMat);
    beam.position.set(0, 0.022, -3.8); beam.rotation.x = -Math.PI / 2;
    group.add(ring, disc, beam);
    scene.add(group);
    ring.userData.group = group;
    return { group, ring, disc, beamMat, flash: 0, surge: 0, scale: 1 };
  });

  const fx = new Fx(scene, ctx.renderer.preset.particles, 340);
  const noteGeometry = new THREE.CylinderGeometry(0.38, 0.34, 0.17, 6);
  const capGeometry = new THREE.CylinderGeometry(0.22, 0.28, 0.06, 6);
  const tailGeo = new THREE.BoxGeometry(0.34, 0.045, 1);
  const tailSpineGeo = new THREE.BoxGeometry(0.11, 0.055, 1);
  const noteMaterials = COLS.map(color => new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.68, metalness: 0.35, roughness: 0.22 }));
  const tailMaterials = COLS.map(color => new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.56, toneMapped: false }));
  const capMaterial = new THREE.MeshBasicMaterial({ color: 0xfff8e7, toneMapped: false });

  // State
  let selectedSongIdx = 3; // g-rhythm default
  let diffKey = 'beginner';
  let practiceMode = false;
  let latencyMs = 0;
  let phase = 'setup'; // 'setup' | 'playing' | 'results'
  let songId = SONGS[selectedSongIdx].id;
  let quarter = 60 / SONGS[selectedSongIdx].bpm;
  let stageLength = quarter * 32;
  let travelTime = 4 * quarter;
  let firstNote = 4 * quarter;
  let songDurationSec = 60;

  let notes = [], score = 0, lives = 10, combo = 0, maxCombo = 0, shotsFired = 0, beat = 0;
  let measure = 0, measureQueue = [];
  let paused = false, over = false, elapsed = 0, feedback = '', feedbackUntil = 0, audioOrigin = null;
  let judged = 0, accuracyPoints = 0, groove = 0, wallClock = 0;
  const counts = { perfect: 0, great: 0, good: 0, early: 0, late: 0, miss: 0, offbeat: 0 };
  const strikes = [-Infinity, -Infinity, -Infinity, -Infinity];
  const lastHitAt = [-Infinity, -Infinity, -Infinity, -Infinity];
  const laneBusyUntil = [-Infinity, -Infinity, -Infinity, -Infinity];
  const laneHeld = [false, false, false, false];
  const activeHolds = [null, null, null, null];
  let lastStrayAt = -Infinity;
  let celebrateUntil = 0;
  const stageAt = time => 1 + Math.floor(Math.max(0, time) / stageLength);

  // Judgment overlay
  const judge = document.createElement('div');
  judge.className = 'rhythm-judge';
  judge.innerHTML = '<div class="rj-word"></div><div class="rj-timing"></div><div class="rj-combo"></div><div class="rj-stats"></div><div class="rj-groove"><i></i></div>';
  document.body.append(judge);
  const [jWord, jTiming, jCombo, jStats, jGroove] = judge.children;

  // Floating per-lane timing feedback container
  const floatLayer = document.createElement('div');
  floatLayer.className = 'rhythm-floats';
  document.body.append(floatLayer);
  const tmpProj = new THREE.Vector3();
  function spawnLaneFloat(lane, text, cls) {
    tmpProj.set(LANES[lane], 0.35, HIT_Z).project(camera);
    const sx = (tmpProj.x * 0.5 + 0.5) * innerWidth;
    const sy = (-tmpProj.y * 0.5 + 0.5) * innerHeight;
    const el = document.createElement('div');
    el.className = `rhythm-float rhythm-float--${cls}`;
    el.textContent = text;
    el.style.left = `${sx.toFixed(1)}px`;
    el.style.top = `${sy.toFixed(1)}px`;
    floatLayer.append(el);
    setTimeout(() => el.remove(), 600);
  }

  // Interactive Setup / Tutorial Overlay
  const setupEl = document.createElement('div');
  setupEl.style.cssText = 'position:fixed;inset:0;z-index:35;display:flex;align-items:center;justify-content:center;padding:14px;background:rgba(10,14,26,.78);backdrop-filter:blur(6px);font-family:system-ui,sans-serif;color:#f8f5ee';
  document.body.append(setupEl);

  // Results Overlay
  const resultsEl = document.createElement('div');
  resultsEl.style.cssText = 'position:fixed;inset:0;z-index:36;display:none;align-items:center;justify-content:center;padding:14px;background:rgba(10,14,26,.85);backdrop-filter:blur(6px);font-family:system-ui,sans-serif;color:#f8f5ee';
  document.body.append(resultsEl);

  // Lane Tap Pads
  const pads = document.createElement('div');
  pads.className = 'rhythm-pads';
  pads.setAttribute('aria-label', 'Rhythm lanes');
  const padButtons = [];
  for (const [lane, key] of KEY_LABELS.entries()) {
    const pad = document.createElement('button');
    pad.textContent = key;
    pad.style.setProperty('--lane', css(COLS[lane]));
    pad.setAttribute('aria-label', `Play lane ${lane + 1}`);
    const releasePad = () => {
      laneHeld[lane] = false;
      pad.classList.remove('is-held');
    };
    pad.addEventListener('pointerdown', e => {
      if (e.button !== 0) return;
      e.preventDefault();
      laneHeld[lane] = true;
      pad.classList.add('is-held');
      if (phase === 'playing') triggerLane(lane);
      else demoTap(lane);
    });
    pad.addEventListener('pointerup', releasePad);
    pad.addEventListener('pointercancel', releasePad);
    pad.addEventListener('pointerleave', releasePad);
    pad.addEventListener('keydown', e => {
      if (e.code !== 'Space' && e.code !== 'Enter') return;
      e.preventDefault();
      e.stopPropagation();
      if (!e.repeat && phase === 'playing') {
        laneHeld[lane] = true;
        triggerLane(lane);
      }
    });
    pad.addEventListener('keyup', e => {
      if (e.code === 'Space' || e.code === 'Enter') laneHeld[lane] = false;
    });
    pads.append(pad);
    padButtons.push(pad);
  }
  document.body.append(pads);
  if (!isTouch()) pads.classList.add('rhythm-pads--desktop');

  function songTime() {
    const t = Audio.musicTime(songId);
    if (t === null) return null;
    if (audioOrigin === null) {
      audioOrigin = t < 0.35 && elapsed < 0.35 ? 0 : Math.max(0, t - elapsed);
    }
    return Math.max(elapsed, t - audioOrigin);
  }

  const keyLanes = { KeyA: 0, ArrowLeft: 0, KeyS: 1, ArrowDown: 1, KeyD: 2, ArrowUp: 2, KeyF: 3, ArrowRight: 3, KeyJ: 1, KeyK: 2, KeyL: 3 };
  const onKey = e => {
    if (paused || e.repeat || !(e.code in keyLanes)) return;
    if (e.target?.closest?.('button, input, textarea, select') && !pads.contains(e.target)) return;
    e.preventDefault();
    const lane = keyLanes[e.code];
    laneHeld[lane] = true;
    if (phase === 'playing') triggerLane(lane);
    else if (phase === 'setup') demoTap(lane);
  };
  const onKeyUp = e => {
    if (!(e.code in keyLanes)) return;
    laneHeld[keyLanes[e.code]] = false;
  };
  window.addEventListener('keydown', onKey);
  window.addEventListener('keyup', onKeyUp);

  function demoTap(lane) {
    receptors[lane].scale = 1.35;
    receptors[lane].flash = 1;
    receptors[lane].surge = 1;
    strikes[lane] = elapsed;
    Audio.sfx('coin', { vol: 0.2 });
    const d = setupEl.querySelector(`[data-rb-demo="${lane}"]`);
    if (d) {
      d.style.transform = 'scale(1.12)';
      d.textContent = '✓ ' + KEY_LABELS[lane];
      setTimeout(() => { if (d) { d.style.transform = ''; d.textContent = KEY_LABELS[lane]; } }, 260);
    }
  }

  function showJudgment(word, cls, timing = '') {
    jWord.textContent = word;
    jWord.className = `rj-word rj-${cls}`;
    void jWord.offsetWidth;
    jWord.classList.add('rj-pop');
    jTiming.textContent = timing;
  }

  function refreshStats() {
    jCombo.textContent = combo >= 2 ? `${combo} COMBO` : '';
    jCombo.classList.toggle('rj-hot', combo >= 25);
    const accuracy = judged ? Math.round(accuracyPoints / judged * 1000) / 10 : 100;
    jStats.textContent = `${DIFFICULTIES[diffKey].label}${practiceMode ? ' · PRACTICE' : ''}  ·  ACC ${accuracy.toFixed(1)}%  ·  MAX ${maxCombo}`;
    jGroove.firstChild.style.width = `${Math.round(groove * 100)}%`;
  }

  function renderSetup() {
    const song = SONGS[selectedSongIdx];
    const diffBtns = Object.entries(DIFFICULTIES).map(([k, d]) =>
      `<button data-rb="diff:${k}" style="padding:7px 10px;border-radius:8px;border:1px solid ${diffKey === k ? '#d7b77a' : '#334155'};background:${diffKey === k ? '#d7b77a' : '#161e32'};color:${diffKey === k ? '#0d1324' : '#f1f5f9'};font-weight:800;font-size:11px;cursor:pointer">${d.label}</button>`
    ).join('');
    const songOpts = SONGS.map((s, idx) =>
      `<button data-rb="song:${idx}" style="padding:6px 9px;border-radius:8px;border:1px solid ${idx === selectedSongIdx ? '#5ab891' : '#334155'};background:${idx === selectedSongIdx ? 'rgba(90,184,145,.2)' : '#111827'};color:#f8f5ee;font-size:11px;text-align:left;cursor:pointer">
        <b>${s.title}</b><div style="font-size:10px;color:#94a3b8">${s.bpm} BPM · ${s.mood}</div>
      </button>`
    ).join('');
    const demoBtns = KEY_LABELS.map((lbl, i) =>
      `<button data-rb-demo="${i}" data-rb="demo:${i}" style="width:48px;height:48px;border-radius:50%;border:3px solid ${css(COLS[i])};background:rgba(13,19,36,.92);color:#fff;font-weight:900;font-size:16px;cursor:pointer;transition:transform .12s">${lbl}</button>`
    ).join('');

    setupEl.innerHTML = `
      <div style="max-width:520px;width:100%;background:rgba(13,19,36,.96);border:2px solid #d7b77a;border-radius:16px;padding:18px;box-shadow:0 20px 60px rgba(0,0,0,.6)">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">
          <div style="font-size:19px;font-weight:900;letter-spacing:.06em;color:#d7b77a">RHYTHM BEATDOWN</div>
          <span style="font-size:11px;color:#94a3b8">${song.bpm} BPM</span>
        </div>
        <p style="margin:0 0 12px;font-size:13px;line-height:1.45;color:#e2e8f0">
          Hit each colored gem right as it crosses the <b>gold line</b>, and hold through glowing ribbon sustains. Press <b>A · S · D · F</b> (or Arrow keys / tap the pads below).
        </p>
        <div style="display:flex;gap:10px;justify-content:center;align-items:center;margin-bottom:12px;padding:8px;background:rgba(8,12,24,.6);border-radius:10px">
          <span style="font-size:11px;color:#94a3b8;margin-right:4px">Try them:</span>${demoBtns}
        </div>
        <div style="font-size:11px;color:#d7b77a;font-weight:700;margin-bottom:5px;letter-spacing:.08em">SELECT TRACK</div>
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(145px,1fr));gap:6px;margin-bottom:12px">${songOpts}</div>
        <div style="font-size:11px;color:#d7b77a;font-weight:700;margin-bottom:5px;letter-spacing:.08em">DIFFICULTY</div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:12px">
          ${diffBtns}
          <button data-rb="practice" style="padding:7px 10px;border-radius:8px;border:1px solid ${practiceMode ? '#4a78c2' : '#334155'};background:${practiceMode ? 'rgba(74,120,194,.25)' : '#161e32'};color:#f8f5ee;font-weight:700;font-size:11px;cursor:pointer">${practiceMode ? '✓ ' : ''}PRACTICE (NO FAIL)</button>
        </div>
        <div style="display:flex;align-items:center;gap:8px;margin-bottom:14px;font-size:11px;color:#cbd5e1">
          <span>Sync Calibration:</span>
          <input data-rb-lat type="range" min="-150" max="150" step="10" value="${latencyMs}" style="flex:1">
          <span style="min-width:48px;text-align:right;font-family:ui-monospace,monospace">${latencyMs > 0 ? '+' : ''}${latencyMs}ms</span>
        </div>
        <button data-rb="start" style="width:100%;padding:12px;border-radius:10px;border:none;background:linear-gradient(90deg,#c9a467,#e5ca84);color:#0d1324;font-size:15px;font-weight:900;letter-spacing:.08em;cursor:pointer">START PERFORMANCE</button>
      </div>
    `;
  }

  setupEl.addEventListener('click', e => {
    const btn = e.target.closest('[data-rb]');
    if (!btn) return;
    e.stopPropagation();
    const act = btn.dataset.rb;
    if (act.startsWith('diff:')) { diffKey = act.split(':')[1]; renderSetup(); Audio.sfx('select'); }
    else if (act.startsWith('song:')) { selectedSongIdx = Number(act.split(':')[1]); renderSetup(); Audio.sfx('select'); }
    else if (act === 'practice') { practiceMode = !practiceMode; renderSetup(); Audio.sfx('select'); }
    else if (act.startsWith('demo:')) { demoTap(Number(act.split(':')[1])); }
    else if (act === 'start') { startPerformance(); Audio.sfx('start'); }
  });
  setupEl.addEventListener('input', e => {
    if (e.target.matches('[data-rb-lat]')) {
      latencyMs = Number(e.target.value) || 0;
      const lbl = e.target.nextElementSibling;
      if (lbl) lbl.textContent = `${latencyMs > 0 ? '+' : ''}${latencyMs}ms`;
    }
  });

  function showResults() {
    phase = 'results';
    over = true;
    pads.hidden = true;
    judge.hidden = true;
    const accuracy = judged ? (accuracyPoints / judged) * 100 : 100;
    const grade = accuracy >= 95 ? 'S' : accuracy >= 88 ? 'A' : accuracy >= 75 ? 'B' : accuracy >= 60 ? 'C' : 'D';
    resultsEl.style.display = 'flex';
    resultsEl.innerHTML = `
      <div style="max-width:420px;width:100%;background:rgba(13,19,36,.96);border:2px solid #d7b77a;border-radius:16px;padding:22px;text-align:center">
        <div style="font-size:12px;letter-spacing:.14em;color:#d7b77a;font-weight:800">PERFORMANCE COMPLETE</div>
        <div style="font-size:64px;font-weight:900;color:#5ab891;line-height:1.1;margin:6px 0">${grade}</div>
        <div style="font-size:26px;font-weight:900;color:#f8f5ee;margin-bottom:4px">${score.toLocaleString()} PTS</div>
        <div style="font-size:13px;color:#cbd5e1;margin-bottom:14px">${SONGS[selectedSongIdx].title} · ${DIFFICULTIES[diffKey].label} · ${accuracy.toFixed(1)}% ACC</div>
        <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:6px;margin-bottom:16px;font-size:12px">
          <div style="background:#111a30;padding:8px;border-radius:8px"><b style="color:#5ab891">${counts.perfect}</b><div>Perfect</div></div>
          <div style="background:#111a30;padding:8px;border-radius:8px"><b style="color:#8fb3d9">${counts.great}</b><div>Great</div></div>
          <div style="background:#111a30;padding:8px;border-radius:8px"><b style="color:#d7b77a">${counts.good}</b><div>Good</div></div>
          <div style="background:#111a30;padding:8px;border-radius:8px"><b style="color:#94a3b8">${counts.early}</b><div>Early</div></div>
          <div style="background:#111a30;padding:8px;border-radius:8px"><b style="color:#94a3b8">${counts.late}</b><div>Late</div></div>
          <div style="background:#111a30;padding:8px;border-radius:8px"><b style="color:#d96b8e">${counts.miss}</b><div>Miss</div></div>
        </div>
        <div style="display:flex;gap:8px;justify-content:center">
          <button data-rb-res="again" style="flex:1;padding:10px;border-radius:8px;border:none;background:#d7b77a;color:#0d1324;font-weight:900;cursor:pointer">PLAY AGAIN</button>
          <button data-rb-res="menu" style="flex:1;padding:10px;border-radius:8px;border:1px solid #475569;background:#1e293b;color:#f8f5ee;font-weight:800;cursor:pointer">CHANGE SONG</button>
          <button data-rb-res="finish" style="flex:1;padding:10px;border-radius:8px;border:1px solid #5ab891;background:#0d1324;color:#5ab891;font-weight:800;cursor:pointer">FINISH</button>
        </div>
      </div>
    `;
  }

  resultsEl.addEventListener('click', e => {
    const act = e.target.closest('[data-rb-res]')?.dataset.rbRes;
    if (!act) return;
    if (act === 'again') { resultsEl.style.display = 'none'; startPerformance(); }
    else if (act === 'menu') { resultsEl.style.display = 'none'; openSetup(); }
    else if (act === 'finish') { resultsEl.style.display = 'none'; ctx.gameOver(score); }
  });

  function clearChart() {
    for (const n of notes) scene.remove(n.mesh);
    for (let i = 0; i < 4; i++) {
      if (activeHolds[i]) scene.remove(activeHolds[i].mesh);
      activeHolds[i] = null;
      laneHeld[i] = false;
      laneBusyUntil[i] = -Infinity;
      lastHitAt[i] = -Infinity;
    }
    notes = [];
    measureQueue = [];
    measure = 0;
  }

  function openSetup() {
    clearChart();
    phase = 'setup';
    over = false;
    paused = false;
    setupEl.style.display = 'flex';
    resultsEl.style.display = 'none';
    pads.hidden = true;
    judge.hidden = true;
    renderSetup();
  }

  function startPerformance() {
    clearChart();
    const song = SONGS[selectedSongIdx];
    const diff = DIFFICULTIES[diffKey];
    const chart = SONG_CHARTS[song.id] || SONG_CHARTS['g-rhythm'];
    songId = song.id;
    quarter = 60 / song.bpm;
    stageLength = quarter * 16;
    travelTime = Math.max(1.15, (4 * quarter) / diff.speedMul);
    firstNote = 4 * quarter;
    // Align song duration cleanly with the selected chart's bar count
    songDurationSec = chart.bars * 4 * quarter;
    score = 0;
    lives = diff.lives;
    combo = 0;
    maxCombo = 0;
    shotsFired = 0;
    beat = 0;
    judged = 0;
    accuracyPoints = 0;
    groove = 0;
    celebrateUntil = 0;
    lastStrayAt = -Infinity;
    for (const k in counts) counts[k] = 0;
    audioOrigin = null;
    elapsed = 0;
    feedback = '';
    feedbackUntil = 0;
    over = false;
    paused = false;
    phase = 'playing';
    strikes.fill(-Infinity);
    setupEl.style.display = 'none';
    resultsEl.style.display = 'none';
    pads.hidden = false;
    judge.hidden = false;
    // Force clean restart from beat 0 even if main.js pre-started the track during setup
    Audio.stopMusic(0.02);
    Audio.playMusic(songId, 0.06);
    jWord.textContent = 'READY';
    jWord.className = 'rj-word rj-ready';
    jTiming.textContent = `${song.title} · ${diff.label}`;
    refreshStats();
    ctx.hud({ score, lives: practiceMode ? '∞' : lives, level: `${diff.label} · x0` });
  }

  function spawnNoteMesh(lane, holdDur) {
    const group = new THREE.Group();
    const head = new THREE.Mesh(noteGeometry, noteMaterials[lane]);
    const cap = new THREE.Mesh(capGeometry, capMaterial);
    cap.position.y = 0.1;
    head.add(cap);
    group.add(head);
    let tail = null;
    let tailLen = 0;
    if (holdDur > 0) {
      tailLen = Math.max(0.45, (holdDur / travelTime) * TRAVEL_DIST);
      tail = new THREE.Group();
      const ribbon = new THREE.Mesh(tailGeo, tailMaterials[lane]);
      const spine = new THREE.Mesh(tailSpineGeo, capMaterial);
      tail.add(ribbon, spine);
      tail.scale.z = tailLen;
      tail.position.set(0, -0.02, -tailLen / 2);
      group.add(tail);
    }
    group.position.set(LANES[lane], 0.1, SPAWN_Z);
    scene.add(group);
    return { group, head, tail, tailLen };
  }

  function triggerLane(lane) {
    if (paused || over || phase !== 'playing') return;
    shotsFired++;
    const receptor = receptors[lane];
    receptor.scale = 1.34;
    const diff = DIFFICULTIES[diffKey];
    const now = (songTime() ?? elapsed) - latencyMs / 1000;
    strikes[lane] = now;
    feedbackUntil = now + 0.55;

    let hit = null;
    let timingError = diff.good;
    let nearestDist = Infinity;
    for (const note of notes) {
      if (note.lane !== lane) continue;
      const error = Math.abs(note.time - now);
      if (error < nearestDist) nearestDist = error;
      if (error <= timingError) { hit = note; timingError = error; }
    }

    if (hit) {
      const signed = now - hit.time;
      notes.splice(notes.indexOf(hit), 1);
      lastHitAt[lane] = now;
      combo++;
      maxCombo = Math.max(maxCombo, combo);
      const grade = timingError <= diff.perfect ? 'perfect' : timingError <= diff.great ? 'great' : 'good';
      counts[grade]++;
      if (grade !== 'perfect') { if (signed < 0) counts.early++; else counts.late++; }
      judged++;
      accuracyPoints += grade === 'perfect' ? 1 : grade === 'great' ? 0.8 : 0.55;
      feedback = grade.toUpperCase();
      score += (grade === 'perfect' ? 300 : grade === 'great' ? 200 : 100) + Math.min(250, combo * 15);
      groove = Math.min(1, groove + (grade === 'perfect' ? 0.045 : 0.025));

      if (groove >= 1 && lives < diff.lives) {
        lives++;
        groove = 0;
        celebrateUntil = elapsed + 1.4;
        showJudgment('LIFE UP', 'life');
      } else {
        showJudgment(feedback, grade, grade === 'perfect' ? 'ON BEAT' : `${signed < 0 ? 'EARLY' : 'LATE'} ${Math.round(Math.abs(signed) * 1000)} ms`);
      }

      if (combo > 0 && combo % 15 === 0) celebrateUntil = elapsed + 1.2;
      if (combo >= 15) ctx.achieve(`${id}:combo`);

      receptor.flash = 1;
      receptor.surge = 1;
      const ringCol = grade === 'perfect' ? 0xd7b77a : COLS[lane];
      fx.ring(receptor.group.position, ringCol, grade === 'perfect' ? 1.05 : 0.78, 0.34);
      fx.burst(receptor.group.position, ringCol, grade === 'perfect' ? 20 : 12, { speed: 3.2 });
      spawnLaneFloat(lane, feedback, grade);
      Audio.sfx(grade === 'perfect' ? 'coin' : 'tick');

      if (hit.holdDur > 0 && laneHeld[lane]) {
        hit.holding = true;
        hit.lastTick = elapsed;
        activeHolds[lane] = hit;
      } else {
        scene.remove(hit.mesh);
      }
    } else {
      // Ignore rapid switch bounce immediately following a clean hit in the same lane
      if (now - lastHitAt[lane] < 0.16) {
        receptor.flash = Math.max(receptor.flash, 0.35);
        return;
      }
      counts.offbeat++;
      // Allow an isolated slightly-early tap inside a 0.36s grace window without breaking combo
      const anyNear = notes.some(n => Math.abs(n.time - now) <= 0.36);
      if (nearestDist <= 0.36) {
        groove = Math.max(0, groove - 0.02);
        feedback = 'EARLY';
        showJudgment('TOO EARLY', 'off', 'Wait for the gold line');
        spawnLaneFloat(lane, 'EARLY', 'hold');
      } else {
        const isSpam = (now - lastStrayAt < 1.35) || !anyNear;
        lastStrayAt = now;
        if (isSpam) combo = 0;
        groove = Math.max(0, groove - 0.04);
        feedback = 'OFF BEAT';
        showJudgment('OFF BEAT', 'off', 'Wait for the ring');
        spawnLaneFloat(lane, 'OFF BEAT', 'miss');
        Audio.sfx('blip', { vol: 0.16 });
      }
    }
    refreshStats();
  }

  function scheduleMeasure() {
    const diff = DIFFICULTIES[diffKey];
    const chart = SONG_CHARTS[songId] || SONG_CHARTS['g-rhythm'];
    if (!practiceMode && measure >= chart.bars - 1) return;
    const mIdx = practiceMode ? (measure % (chart.bars - 1)) : measure;
    const start = firstNote + measure * 4 * quarter;
    const section = mIdx < chart.chorusBar
      ? (mIdx < 4 ? chart.motifs.intro : chart.motifs.verse)
      : (mIdx >= chart.climaxBar ? chart.motifs.chorus : (mIdx % 8 < 4 ? chart.motifs.chorus : chart.motifs.verse));
    const motif = section[mIdx % section.length];
    const allowChords = diffKey !== 'beginner' && mIdx >= chart.chorusBar;
    const allowHolds = true;

    for (let i = 0; i < motif.length; i++) {
      const [beatOff, baseLane, holdBeats = 0, chordLane] = motif[i];
      // Beginner keeps strong beats & half-beats without dense 16th-note pickups
      if (diffKey === 'beginner' && (beatOff * 4) % 2 !== 0) continue;
      const t = start + beatOff * quarter;
      const mirrored = mIdx >= chart.climaxBar && mIdx % 2 === 1 ? 3 - baseLane : baseLane;
      const chosenLane = mIdx === 0 ? baseLane : (mirrored + (Math.floor(mIdx / 4) % 2 ? 1 : 0)) % 4;
      const rawHold = allowHolds && holdBeats > 0 ? holdBeats * quarter : 0;
      const holdDur = rawHold > 0 && t >= laneBusyUntil[chosenLane] ? rawHold : 0;
      if (t >= laneBusyUntil[chosenLane] - 0.05) {
        measureQueue.push({ time: t, lane: chosenLane, holdDur });
        laneBusyUntil[chosenLane] = t + holdDur + quarter * 0.45;
      }

      // Add double-note chords on chorus/climax sections (and extra accents in expert)
      if (allowChords && (chordLane !== undefined || (diffKey === 'expert' && beatOff === 0 && mIdx % 2 === 0))) {
        const cLane = chordLane !== undefined ? ((chordLane + (Math.floor(mIdx / 4) % 2 ? 1 : 0)) % 4) : (chosenLane + 2) % 4;
        if (cLane !== chosenLane && t >= laneBusyUntil[cLane] - 0.05) {
          measureQueue.push({ time: t, lane: cLane, holdDur: 0 });
          laneBusyUntil[cLane] = t + quarter * 0.45;
        }
      }
    }
    measure++;
  }

  function drawWall(time, stage, downbeat, streakEnergy) {
    const w = wallCanvas.width, h = wallCanvas.height;
    const grad = wall.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, '#0d1324');
    grad.addColorStop(1, streakEnergy > 0.5 ? '#261a36' : '#152a4e');
    wall.fillStyle = grad;
    wall.fillRect(0, 0, w, h);
    const bars = 28;
    for (let i = 0; i < bars; i++) {
      const v = (0.24 + 0.76 * Math.abs(Math.sin(time * (2.6 + streakEnergy * 1.4) + i * 0.65))) * (0.4 + downbeat * 0.45 + streakEnergy * 0.35);
      const bh = Math.min(h * 0.72, v * h * 0.55);
      wall.fillStyle = css(COLS[i % 4]);
      wall.globalAlpha = 0.48 + streakEnergy * 0.25;
      wall.fillRect(i * w / bars + 3, h - bh, w / bars - 6, bh);
    }
    wall.globalAlpha = 1;
    wall.strokeStyle = `rgba(215,183,122,${0.28 + downbeat * 0.5 + streakEnergy * 0.2})`;
    wall.lineWidth = 4 + streakEnergy * 2;
    wall.beginPath(); wall.arc(w / 2, h * 0.46, 40 + downbeat * (24 + streakEnergy * 14), 0, Math.PI * 2); wall.stroke();
    wall.font = 'bold 46px Georgia, serif';
    wall.textAlign = 'center';
    wall.fillStyle = '#f8f5ee';
    wall.fillText('RHYTHM BEATDOWN', w / 2, h * 0.22 + 12);
    wall.font = '600 20px system-ui, sans-serif';
    wall.fillStyle = '#d7b77a';
    wall.fillText(`${SONGS[selectedSongIdx].title.toUpperCase()}  ·  STAGE ${stage}  ·  ${combo} COMBO`, w / 2, h * 0.22 + 44);
    wallTexture.needsUpdate = true;
  }

  function animateDancer(dt, beatPos, downbeat, streakEnergy) {
    if (!dancer) return;
    dancer.animator.update(dt);
    const sway = Math.sin(beatPos * Math.PI / 2);
    const bounce = Math.abs(Math.sin(beatPos * Math.PI));
    const celebrating = elapsed < celebrateUntil || combo >= 25;
    const lastStrike = Math.max(...strikes);
    const gesture = Math.max(0, 1 - (elapsed - lastStrike) * 5.5);
    const move = celebrating ? 2 : Math.floor(beatPos / 8) % 3;

    // Rhythmic knee bounce + subtle stage sway on plinth
    const kneeDip = bounce * (0.045 + streakEnergy * 0.025);
    dancer.root.position.x = sway * 0.16;
    dancer.root.position.y = 0.42 - kneeDip * 0.35 + downbeat * 0.04;
    dancer.root.rotation.y = celebrating ? Math.sin(beatPos * Math.PI / 2) * 0.42 : (move === 2 ? Math.sin(beatPos * Math.PI / 4) * 0.28 : 0);

    dancer.legs?.forEach((leg, i) => {
      if (!leg) return;
      leg.bone.quaternion.copy(leg.rest);
      leg.bone.rotateX(-bounce * 0.18);
    });
    dancer.knees?.forEach((knee, i) => {
      if (!knee) return;
      knee.bone.quaternion.copy(knee.rest);
      knee.bone.rotateX(bounce * 0.34);
    });
    if (dancer.hips) {
      dancer.hips.bone.quaternion.copy(dancer.hips.rest);
      dancer.hips.bone.rotateZ(sway * 0.06);
    }

    dancer.arms.forEach((arm, i) => {
      if (!arm) return;
      arm.bone.quaternion.copy(arm.rest);
      const side = i ? 1 : -1;
      if (celebrating) {
        arm.bone.rotateZ(side * (-1.15 - 0.35 * Math.sin(beatPos * Math.PI + i * Math.PI)));
        arm.bone.rotateX(-0.35);
      } else if (move === 0) {
        arm.bone.rotateX(side * 0.32 * sway - gesture * 0.45);
      } else if (move === 1) {
        arm.bone.rotateZ(side * (-0.75 - 0.35 * Math.max(0, Math.sin(beatPos * Math.PI + i * Math.PI))));
      } else {
        arm.bone.rotateX(-0.5 - 0.42 * Math.max(0, Math.sin(beatPos * Math.PI + i * Math.PI)));
      }
    });
    dancer.fore.forEach((fore, i) => {
      if (!fore) return;
      fore.bone.quaternion.copy(fore.rest);
      fore.bone.rotateX(-0.42 - 0.34 * Math.abs(Math.sin(beatPos * Math.PI + i)) - gesture * 0.25);
    });
    if (dancer.spine) {
      dancer.spine.bone.quaternion.copy(dancer.spine.rest);
      dancer.spine.bone.rotateZ(sway * (0.08 + streakEnergy * 0.05));
      dancer.spine.bone.rotateX(downbeat * 0.07);
    }
    if (dancer.head) {
      dancer.head.bone.quaternion.copy(dancer.head.rest);
      dancer.head.bone.rotateX(bounce * 0.14 - 0.04);
    }
    if (dancer.armRigs) {
      const punch = gesture > 0.35 || downbeat > 0.5;
      if (dancer.lastBeatGrip !== punch) {
        dancer.lastBeatGrip = punch;
        dancer.armRigs.forEach(rig => { if (rig) poseAvatarFingers(rig, EQUIPMENT_GRIPS.mallet); });
      }
    }
  }

  function update(dt) {
    if (paused || over) return;
    dt = Math.min(dt, 0.04);
    if (phase === 'playing' && elapsed < 0.15 && Audio.musicId && Audio.musicId !== songId) {
      Audio.stopMusic(0.02);
      Audio.playMusic(songId, 0.06);
      audioOrigin = null;
    }
    elapsed = phase === 'playing' ? (songTime() ?? elapsed + dt) : elapsed + dt;

    const stage = stageAt(elapsed);
    const streakEnergy = Math.min(1, combo / 30);
    const aspect = innerWidth / innerHeight;
    if (fittedAspect !== aspect) {
      fittedAspect = aspect;
      camera.aspect = aspect;
      const narrowFit = Math.max(1, 0.9 / aspect);
      const wide = aspect >= 0.75;
      camera.fov = wide ? 55 : 46;
      camera.position.set(0, (wide ? 6.8 : 6.1) + (narrowFit - 1) * 1.5, (wide ? 9.2 : 7.6) + (narrowFit - 1) * 3.0);
      camera.lookAt(0, wide ? 0.45 : 0.25, wide ? -3.0 : -1.2);
      camera.updateProjectionMatrix();
    }

    const beatPos = elapsed / quarter;
    const downbeat = Math.pow(1 - (beatPos % 1), 6);
    const snareBeat = Math.pow(1 - ((beatPos + 0.5) % 1), 6);

    for (const [lane, r] of receptors.entries()) {
      r.scale = THREE.MathUtils.damp(r.scale, laneHeld[lane] ? 1.12 : 1, 14, dt);
      r.ring.scale.setScalar(r.scale);
      r.flash = Math.max(0, r.flash - dt * 4.5);
      r.surge = Math.max(0, r.surge - dt * 3.2);
      r.beamMat.opacity = Math.min(0.65, r.surge * 0.56 + (activeHolds[lane] ? 0.34 : 0));
      r.disc.material.opacity = 0.18 + r.flash * 0.55 + (elapsed - strikes[lane] < 0.14 ? 0.25 : 0) + (laneHeld[lane] ? 0.14 : 0);
      laneFloors[lane].opacity = 0.07 + r.flash * 0.18 + downbeat * 0.03 + streakEnergy * 0.04;
    }

    // Pulse the 6 acoustic speaker cones with the beat & streak energy
    const conePulse = downbeat * 0.85 + snareBeat * 0.45 + streakEnergy * 0.25;
    for (const s of speakerCones) {
      const p = s.role === 'sub' ? conePulse : (downbeat * 0.5 + snareBeat * 0.7);
      s.cone.position.z = s.baseZ + p * 0.075;
      s.cone.scale.setScalar(1 + p * 0.13);
    }

    keySpot.intensity = 155 + 45 * downbeat + streakEnergy * 55;
    washSpot.intensity = 85 + 35 * downbeat + streakEnergy * 45;
    washSpot.color.setHex(COLS[Math.floor(beatPos / 4) % 4]);
    plinthGlowMat.opacity = 0.52 + downbeat * 0.35 + streakEnergy * 0.22;
    plinthGlowMat.color.setHex(streakEnergy > 0.6 ? 0xd7b77a : 0x4a78c2);
    lip.material.color.setHex(downbeat > 0.35 ? 0xfff0c8 : 0xd7b77a);

    for (const b of beams) {
      b.beam.rotation.z = Math.sin(elapsed * (0.6 + streakEnergy * 0.4) + b.phase) * (0.38 + streakEnergy * 0.14);
      b.beam.rotation.x = 0.24 + Math.cos(elapsed * 0.45 + b.phase) * 0.2;
      b.mat.opacity = 0.045 + downbeat * 0.065 + streakEnergy * 0.055;
    }
    for (let r = 0; r < tileRows; r++) {
      for (let c = 0; c < tileCols; c++) {
        const wave = Math.sin(c * 0.8 - beatPos * Math.PI + r * 0.6);
        const on = wave > 0.52 - downbeat * 0.4 - streakEnergy * 0.18;
        tiles.setColorAt(
          r * tileCols + c,
          tileColor.setHex(on ? COLS[(c + Math.floor(beatPos)) % 4] : 0x141d33).multiplyScalar(on ? 0.55 + downbeat * 0.4 + streakEnergy * 0.25 : 1),
        );
      }
    }
    tiles.instanceColor.needsUpdate = true;

    wallClock += dt;
    if (wallClock > 1 / 24) { wallClock = 0; drawWall(elapsed, stage, downbeat, streakEnergy); }
    animateDancer(dt, beatPos, downbeat, streakEnergy);

    if (phase !== 'playing') { fx.update(dt, camera); return; }

    for (const [lane, pad] of padButtons.entries()) {
      pad.classList.toggle('is-struck', elapsed - strikes[lane] < 0.16);
      pad.classList.toggle('is-held', laneHeld[lane] || Boolean(activeHolds[lane]));
    }
    if (Input.pressed('fire')) {
      const a = Input.axis();
      const lane = a.x < -0.3 ? 0 : a.x > 0.3 ? 3 : (a.y > 0.3 ? 2 : 1);
      triggerLane(lane);
    }

    const chart = SONG_CHARTS[songId] || SONG_CHARTS['g-rhythm'];
    while ((practiceMode || measure < chart.bars - 1) && (!measureQueue.length || measureQueue[measureQueue.length - 1].time - travelTime <= elapsed + quarter * 4)) {
      if (measureQueue.length > 64) break;
      const prevLen = measureQueue.length;
      const prevMeasure = measure;
      scheduleMeasure();
      if (measure === prevMeasure && measureQueue.length === prevLen) break;
    }
    while (measureQueue.length && measureQueue[0].time - travelTime <= elapsed) {
      const { time, lane, holdDur } = measureQueue.shift();
      const { group, head, tail, tailLen } = spawnNoteMesh(lane, holdDur);
      notes.push({ mesh: group, head, tail, tailLen, lane, time, holdDur });
      beat++;
    }

    for (const n of notes) {
      n.mesh.position.z = HIT_Z + (elapsed - n.time) / travelTime * TRAVEL_DIST;
      n.head.rotation.y = elapsed * 1.6;
    }

    // Update active hold notes
    for (let lane = 0; lane < 4; lane++) {
      const hold = activeHolds[lane];
      if (!hold) continue;
      const rem = hold.time + hold.holdDur - elapsed;
      if (rem <= 0.08) {
        scene.remove(hold.mesh);
        activeHolds[lane] = null;
        score += 150;
        combo++;
        maxCombo = Math.max(maxCombo, combo);
        groove = Math.min(1, groove + 0.03);
        receptors[lane].flash = 1;
        receptors[lane].surge = 0.9;
        fx.ring(receptors[lane].group.position, 0xd7b77a, 0.95, 0.32);
        fx.burst(receptors[lane].group.position, COLS[lane], 16, { speed: 2.8 });
        spawnLaneFloat(lane, 'HOLD +150', 'hold');
        Audio.sfx('coin', { vol: 0.25 });
        refreshStats();
      } else if (!laneHeld[lane]) {
        scene.remove(hold.mesh);
        activeHolds[lane] = null;
        const heldRatio = (elapsed - hold.time) / hold.holdDur;
        if (heldRatio >= 0.6) {
          score += 60;
          spawnLaneFloat(lane, 'GOOD HOLD', 'good');
        } else {
          spawnLaneFloat(lane, 'RELEASED', 'miss');
        }
        refreshStats();
      } else {
        hold.mesh.position.z = HIT_Z;
        hold.head.rotation.y = elapsed * 3.4;
        if (hold.tail) {
          const frac = Math.max(0.02, rem / hold.holdDur);
          hold.tail.scale.z = hold.tailLen * frac;
          hold.tail.position.z = -(hold.tailLen * frac) / 2;
        }
        receptors[lane].flash = Math.max(receptors[lane].flash, 0.7);
        score += Math.round(dt * 120);
        if (elapsed - hold.lastTick >= 0.14) {
          hold.lastTick = elapsed;
          fx.burst(receptors[lane].group.position, 0xd7b77a, 4, { speed: 1.8, life: 0.35 });
        }
      }
    }

    const firstLine = Math.floor(elapsed / quarter);
    beatLines.forEach((line, i) => {
      const lineBeat = firstLine + i;
      const z = HIT_Z + (elapsed - lineBeat * quarter) / travelTime * TRAVEL_DIST;
      line.visible = z > SPAWN_Z - 0.1 && z < HIT_Z + 0.4;
      line.position.set(0, 0.01, z);
      line.material.opacity = lineBeat % 4 === 0 ? 0.72 : 0.24;
      line.scale.y = lineBeat % 4 === 0 ? 2 : 1;
    });

    const diff = DIFFICULTIES[diffKey];
    while (notes.length && notes[0].time < elapsed - diff.good) {
      const missed = notes.shift();
      scene.remove(missed.mesh);
      combo = 0;
      counts.miss++;
      judged++;
      groove = Math.max(0, groove - 0.12);
      feedback = 'MISS';
      feedbackUntil = elapsed + 0.55;
      showJudgment('MISS', 'miss');
      spawnLaneFloat(missed.lane, 'MISS', 'miss');
      if (!practiceMode && !(diff.failProtected && elapsed < 15)) {
        lives--;
        Audio.sfx('die', { vol: 0.4 });
        if (lives <= 0) { showResults(); return; }
      }
      refreshStats();
    }

    if (elapsed >= songDurationSec && !practiceMode) {
      showResults();
      return;
    }

    fx.update(dt, camera);
    ctx.hud({ score, lives: practiceMode ? '∞' : lives, level: `${diff.label} · x${combo}${elapsed < feedbackUntil ? ' · ' + feedback : ''}` });
  }

  return {
    id, title: 'RHYTHM BEATDOWN', scene, camera,
    start() { Save.countPlay(id); ctx.achieve(`${id}:play`); openSetup(); },
    update, render() {},
    pause() { paused = true; pads.hidden = true; judge.hidden = true; },
    resume() { paused = false; if (phase === 'playing') { pads.hidden = false; judge.hidden = false; } },
    restart() { startPerformance(); },
    dispose() {
      disposed = true;
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('keyup', onKeyUp);
      pads.remove(); judge.remove(); floatLayer.remove(); setupEl.remove(); resultsEl.remove();
      clearChart();
      noteGeometry.dispose(); capGeometry.dispose(); capMaterial.dispose();
      tailGeo.dispose(); tailSpineGeo.dispose();
      noteMaterials.forEach(m => m.dispose());
      tailMaterials.forEach(m => m.dispose());
      fx.dispose();
      disposeTree(scene);
    },
    qa() {
      return {
        id, score, lives, phase, diffKey, practiceMode, songId, latencyMs,
        level: stageAt(elapsed), shotsFired, combo, maxCombo, feedback, counts: { ...counts },
        accuracy: judged ? accuracyPoints / judged : 1, groove,
        nextNote: notes[0]?.time, nextLane: notes[0]?.lane, bullets: 0, player: [0, 0, HIT_Z], elapsed,
      };
    },
    qaStart() { startPerformance(); },
  };
}

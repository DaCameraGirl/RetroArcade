import * as THREE from 'three';
import { model, loadModel, Animator, disposeTree } from '../core/assets.js';

// Resort avatars: MakeHuman CC0 bodies built by tools/build_human_avatars.py.
// Each gender is one rigged body GLB (clips, blink/smile morphs, eye bones);
// hair styles and outfits are separate GLBs on the same skeleton, loaded only
// when chosen and rebound to the body's bones here.

const DIGITS = ['Thumb', 'Index', 'Middle', 'Ring', 'Little'];
// A resting hand curls progressively from index to little finger.
const RELAXED_GRIP = [.2, .3, .38, .45, .52];
const EQUIPMENT_GRIP = [.40, .57, .69, .76, .80];
const GAIN = .6; // linear mean of the tint-ready detail textures
const digitRest = new WeakMap();
const stanceCache = new WeakMap();

export const AVATAR_OPTIONS = {
  genders: ['female', 'male'],
  outfits: ['casual', 'longsleeve', 'smart', 'sport', 'jacket', 'summer'],
  hairStyles: ['default', 'short', 'bob', 'long', 'ponytail', 'braid', 'afro', 'cap', 'beanie', 'headphones', 'halo', 'crown'],
  skinColors: ['#f1d0b8', '#e6b998', '#d39f7c', '#bd8461', '#9c6446', '#7a4a33', '#573423', '#3d251a'],
  hairColors: ['#17110e', '#33241b', '#5c3f2b', '#8a6142', '#c9a36b', '#e6d5b5', '#7c2f26', '#9ea3aa'],
  eyeColors: ['#4a3022', '#7a5a33', '#2f5d86', '#3f6f4c', '#6b7682', '#1c1c22'],
  clothingColors: ['#f3efe7', '#1f2a44', '#1d5c4d', '#6e1f36', '#34383f', '#7fa6cf', '#c98f9e', '#b8953f'],
  pantsColors: ['#1a2033', '#2e333c', '#3b5674', '#111317', '#d9d3c5', '#4a3555'],
  shoesColors: ['#121214', '#f2f2f0', '#5e1c27', '#2b3038', '#b8953f'],
  glasses: ['none', 'shades', 'round', 'shutter', 'vr'],
  jewelry: ['none', 'chain', 'earrings', 'watch', 'star'],
};

// Saved values from the previous avatar generation map onto today's options.
const OUTFIT_ALIASES = { skirt: 'smart', cyber: 'jacket', hoodie: 'jacket' };
const LEGACY_SKIN = { '#fde2c4': '#f1d0b8', '#f5cba7': '#e6b998', '#e5a65d': '#d39f7c', '#c68642': '#9c6446', '#8d5524': '#7a4a33', '#5c3818': '#573423' };
const LEGACY_HAIR = { '#211510': '#17110e', '#5a3825': '#5c3f2b', '#c88a38': '#c9a36b', '#d94838': '#7c2f26', '#e8e0d0': '#e6d5b5', '#8fb3d9': '#9ea3aa', '#c48b9f': '#c98f9e', '#3b2417': '#33241b' };
const HAIR_FILES = {
  female: { default: 'long01', short: 'short03', bob: 'bob02', long: 'long01', ponytail: 'ponytail01', braid: 'braid01', afro: 'afro01', cap: 'short04', beanie: 'short04', headphones: 'long01', halo: 'long01', crown: 'long01' },
  male: { default: 'short02', short: 'short04', bob: 'bob02', long: 'long01', ponytail: 'ponytail01', braid: 'braid01', afro: 'afro01', cap: 'short04', beanie: 'short04', headphones: 'short02', halo: 'short02', crown: 'short02' },
};
const PART_COLORS = {
  Skin: c => c.skinColor, Hair: c => c.hairColor, Brows: c => c.hairColor, Top: c => c.clothingColor,
  Bottom: c => c.pantsColor, Shoes: c => c.shoesColor, Lashes: () => '#141110',
  // Socks only show with shorts; under trousers they take the trouser colour.
  Socks: c => (c.outfit === 'summer' ? '#ecebe6' : c.pantsColor),
};

export function normalizeAvatar(raw = {}) {
  const outfit = OUTFIT_ALIASES[raw.outfit] || raw.outfit;
  return {
    gender: raw.gender === 'male' ? 'male' : 'female',
    outfit: AVATAR_OPTIONS.outfits.includes(outfit) ? outfit : 'casual',
    hairStyle: AVATAR_OPTIONS.hairStyles.includes(raw.hairStyle) ? raw.hairStyle : 'default',
    skinColor: LEGACY_SKIN[raw.skinColor] || raw.skinColor || '#d39f7c',
    hairColor: LEGACY_HAIR[raw.hairColor] || raw.hairColor || '#33241b',
    eyeColor: raw.eyeColor || '#4a3022',
    clothingColor: raw.clothingColor || '#1f2a44',
    pantsColor: raw.pantsColor || '#1a2033',
    shoesColor: raw.shoesColor || '#121214',
    glasses: AVATAR_OPTIONS.glasses.includes(raw.glasses) ? raw.glasses : 'none',
    jewelry: AVATAR_OPTIONS.jewelry.includes(raw.jewelry) ? raw.jewelry : 'none',
  };
}

export function avatarBone(root, ...names) {
  for (const name of names) {
    const bone = root.getObjectByName(THREE.PropertyBinding.sanitizeNodeName(name));
    if (bone) return bone;
  }
  return null;
}

export function avatarArm(root, side) {
  const suffix = side === 'Left' ? '.L' : '.R';
  const shoulder = avatarBone(root, side + 'Arm', 'UpperArm' + suffix);
  const elbow = avatarBone(root, side + 'ForeArm', 'LowerArm' + suffix);
  const wrist = avatarBone(root, side + 'Hand', 'Palm' + suffix);
  if (!shoulder || !elbow || !wrist) return null;
  const digits = DIGITS.map(digit => [1, 2, 3].map(joint => {
    const bone = avatarBone(wrist, `${side}Hand${digit === 'Little' ? 'Pinky' : digit}${joint}`, 'Grand' + side + digit + joint);
    if (bone && !digitRest.has(bone)) digitRest.set(bone, bone.quaternion.clone());
    return { bone, rest: digitRest.get(bone) };
  }));
  return { shoulder, elbow, wrist, digits, rest: [shoulder, elbow, wrist].map(bone => bone.quaternion.clone()) };
}

export function poseAvatarFingers(arm, grip) {
  const jointFlex = [.67, 1, .68];
  arm.digits?.forEach((digit, i) => {
    digit.forEach(({ bone, rest }, j) => {
      if (!bone) return;
      bone.quaternion.copy(rest);
      bone.rotateX(grip[i] * jointFlex[j]);
    });
  });
}

function aimBoneAt(bone, child, target) {
  const direction = bone.parent.worldToLocal(target.clone()).sub(bone.position).normalize();
  const current = child.position.clone().normalize().applyQuaternion(bone.quaternion);
  bone.quaternion.premultiply(new THREE.Quaternion().setFromUnitVectors(current, direction));
  bone.updateWorldMatrix(false, true);
}

export function poseAvatarArm(arm, target, pole, fingers, grip = fingers ? EQUIPMENT_GRIP : RELAXED_GRIP) {
  if (!arm) return;
  const { shoulder, elbow, wrist, rest } = arm;
  [shoulder, elbow, wrist].forEach((bone, i) => bone.quaternion.copy(rest[i]));
  shoulder.updateWorldMatrix(true, true);
  const start = shoulder.getWorldPosition(new THREE.Vector3());
  const elbowStart = elbow.getWorldPosition(new THREE.Vector3());
  const upper = start.distanceTo(elbowStart);
  const lower = elbowStart.distanceTo(wrist.getWorldPosition(new THREE.Vector3()));
  const axis = target.clone().sub(start);
  const reach = THREE.MathUtils.clamp(axis.length(), Math.abs(upper - lower) + .001, upper + lower - .001);
  axis.normalize();
  pole.addScaledVector(axis, -pole.dot(axis)).normalize();
  const along = (upper * upper - lower * lower + reach * reach) / (2 * reach);
  const bent = Math.sqrt(Math.max(0, upper * upper - along * along));
  aimBoneAt(shoulder, elbow, start.clone().addScaledVector(axis, along).addScaledVector(pole, bent));
  aimBoneAt(elbow, wrist, start.clone().addScaledVector(axis, reach));
  if (fingers) {
    const fingerDirection = wrist.parent.worldToLocal(fingers.clone()).sub(wrist.position).normalize();
    const palmDirection = new THREE.Vector3(0, 1, 0).applyQuaternion(wrist.quaternion);
    wrist.quaternion.premultiply(new THREE.Quaternion().setFromUnitVectors(palmDirection, fingerDirection));
  }
  poseAvatarFingers(arm, grip);
}

function getStanceBones(root) {
  if (stanceCache.has(root)) return stanceCache.get(root);
  const capture = (...names) => {
    const bone = avatarBone(root, ...names);
    return bone ? { bone, rest: bone.quaternion.clone() } : null;
  };
  const torso = avatarBone(root, 'Spine', 'Abdomen');
  const cache = {
    leftThigh: capture('LeftUpLeg', 'UpperLeg.L'),
    rightThigh: capture('RightUpLeg', 'UpperLeg.R'),
    leftShin: capture('LeftLeg', 'LowerLeg.L'),
    rightShin: capture('RightLeg', 'LowerLeg.R'),
    leftFoot: capture('LeftFoot', 'Foot.L'),
    rightFoot: capture('RightFoot', 'Foot.R'),
    torso: torso ? { bone: torso, rest: torso.quaternion.clone() } : null,
    baseY: null,
    lastY: null,
  };
  stanceCache.set(root, cache);
  return cache;
}

/**
 * Pose an avatar's legs, feet, and torso into a grounded athletic stance.
 * Rest quaternions are cached per root in a WeakMap so repeated calls never accumulate,
 * and root.position.y only drops by the actual kinematic knee flexion when leg bones exist.
 */
export function poseAthleticStance(rig, { crouch = 0.22, stride = 0, leanX = 0, leanY = 0, floorY = null, includeTorso = true } = {}) {
  const root = rig?.root || rig;
  if (!root) return;
  const cache = getStanceBones(root);
  const c = THREE.MathUtils.clamp(crouch, 0, 0.72);
  const s = THREE.MathUtils.clamp(stride, -0.75, 0.75);
  const lx = THREE.MathUtils.clamp(leanX, -0.55, 0.55);
  const ly = THREE.MathUtils.clamp(leanY, -0.75, 0.75);

  const lThighX = -(c + s * 0.40) - Math.max(0, -lx) * 0.08;
  const rThighX = -(c - s * 0.40) - Math.max(0, lx) * 0.08;
  const lShinX = Math.max(0.04, c * 1.75 + Math.max(0, s) * 0.30 + Math.max(0, -s) * 0.10 + Math.max(0, -lx) * 0.14);
  const rShinX = Math.max(0.04, c * 1.75 + Math.max(0, -s) * 0.30 + Math.max(0, s) * 0.10 + Math.max(0, lx) * 0.14);
  const lFootX = THREE.MathUtils.clamp(-(lThighX + lShinX) * 0.85, -0.55, 0.45);
  const rFootX = THREE.MathUtils.clamp(-(rThighX + rShinX) * 0.85, -0.55, 0.45);

  const applyX = (entry, angle) => {
    if (!entry) return;
    entry.bone.quaternion.copy(entry.rest);
    entry.bone.rotateX(angle);
  };
  applyX(cache.leftThigh, lThighX);
  applyX(cache.rightThigh, rThighX);
  applyX(cache.leftShin, lShinX);
  applyX(cache.rightShin, rShinX);
  applyX(cache.leftFoot, lFootX);
  applyX(cache.rightFoot, rFootX);

  // Only lower root.position.y by the real knee-bend pelvis drop when leg bones are present.
  const hasLegs = Boolean(cache.leftThigh && cache.rightThigh && cache.leftShin && cache.rightShin);
  let drop = 0;
  if (hasLegs) {
    const lDrop = 0.43 * (1 - Math.cos(lThighX)) + 0.41 * (1 - Math.cos(lThighX + lShinX));
    const rDrop = 0.43 * (1 - Math.cos(rThighX)) + 0.41 * (1 - Math.cos(rThighX + rShinX));
    drop = Math.max(0, Math.min(lDrop, rDrop));
  }
  const scaleY = root.scale?.y || 1;
  if (floorY !== null && Number.isFinite(floorY)) {
    root.position.y = floorY - drop * scaleY;
  } else {
    if (cache.baseY === null || Math.abs(root.position.y - cache.lastY) > 1e-4) {
      cache.baseY = root.position.y;
    }
    root.position.y = cache.baseY - drop * scaleY;
  }
  cache.lastY = root.position.y;

  if (includeTorso) {
    const torsoObj = rig?.torso && rig?.torsoRest ? { bone: rig.torso, rest: rig.torsoRest } : cache.torso;
    if (torsoObj) {
      torsoObj.bone.quaternion.copy(torsoObj.rest);
      const forwardLean = rig?._forwardLean ?? 0;
      if (forwardLean) torsoObj.bone.rotateX(forwardLean);
      if (ly) torsoObj.bone.rotateY(ly);
      if (lx) torsoObj.bone.rotateZ(-lx);
    }
  }
  root.updateMatrixWorld(true);
}

export function createEquipmentAvatar(scene, config, name, scale = 1) {
  let disposed = false;
  let rig;
  loadCustomAvatar(config).then(({ root }) => {
    if (disposed) { disposeTree(root); return; }
    root.name = name;
    root.scale.setScalar(scale);
    root.visible = false;
    const torso = avatarBone(root, 'Spine', 'Abdomen');
    rig = { root, torso, torsoRest: torso?.quaternion.clone(), left: avatarArm(root, 'Left'), right: avatarArm(root, 'Right'), _forwardLean: 0 };
    scene.add(root);
  }).catch(error => console.warn(`${name} unavailable`, error));
  return {
    get rig() { return rig || null; },
    pose(x, y, z, yaw, lean = 0, visible = true, opts = null) {
      if (!rig) return null;
      const { root, torso, torsoRest } = rig;
      root.visible = visible;
      if (!visible) return null;
      root.position.set(x, y, z);
      root.rotation.y = yaw;
      rig._forwardLean = lean;
      if (torso && torsoRest) {
        torso.quaternion.copy(torsoRest);
        torso.rotateX(lean);
        if (opts?.leanY) torso.rotateY(opts.leanY);
        if (opts?.leanX) torso.rotateZ(-opts.leanX);
      }
      if (opts && (opts.crouch !== undefined || opts.stride !== undefined)) {
        poseAthleticStance(rig, {
          crouch: opts.crouch ?? 0.22,
          stride: opts.stride ?? 0,
          leanX: opts.leanX ?? 0,
          leanY: opts.leanY ?? 0,
          floorY: opts.floorY ?? y,
        });
      } else {
        root.updateMatrixWorld(true);
      }
      return rig;
    },
    hide() { if (rig) rig.root.visible = false; },
    dispose() { disposed = true; },
  };
}

export const EQUIPMENT_GRIPS = {
  relaxed:    [.12, .10, .16, .22, .27],
  basketball: [.28, .26, .24, .28, .32],
  bowling:    [.52, .68, .72, .42, .35],
  racket:     [.45, .64, .74, .80, .82],
  cue:        [.40, .58, .70, .76, .80],
  paddle:     [.42, .52, .66, .74, .78],
  mallet:     [.38, .55, .65, .72, .75],
  club:       [.44, .62, .74, .79, .82],
  blaster:    [.48, .34, .72, .78, .82],
};

// Reusable phase-driven equipment pose helper: drives two-handed or single-hand
// IK targets with equipment-specific finger grips and torso lean for prepare /
// action / release / followThrough / recover states.
export function applyEquipmentPhase(rig, gripName, phase, blend = 1, anchors = {}) {
  if (!rig) return;
  const k = THREE.MathUtils.clamp(blend, 0, 1);
  const grip = EQUIPMENT_GRIPS[gripName] || EQUIPMENT_GRIPS.cue;
  const phaseLean = {
    idle: 0.04, prepare: -0.08, action: 0.18,
    release: 0.24, followThrough: 0.30, recover: 0.08,
  }[phase] ?? 0;
  if (rig.torso && rig.torsoRest) {
    rig.torso.quaternion.copy(rig.torsoRest);
    rig.torso.rotateX(phaseLean * k);
  }
  const releaseOpen = phase === 'release' || phase === 'followThrough';
  const activeGrip = releaseOpen ? EQUIPMENT_GRIPS.relaxed : grip;
  if (anchors.right && rig.right) {
    poseAvatarArm(rig.right, anchors.right, anchors.rightPole || new THREE.Vector3(1, -.25, .4), anchors.rightFingers || null, activeGrip);
  }
  if (anchors.left && rig.left) {
    const leftGrip = anchors.leftGrip || (releaseOpen ? EQUIPMENT_GRIPS.relaxed : EQUIPMENT_GRIPS.basketball);
    poseAvatarArm(rig.left, anchors.left, anchors.leftPole || new THREE.Vector3(-1, -.25, .4), anchors.leftFingers || null, leftGrip);
  }
}

export function poseTableAvatar(participant, grip, floorY, endZ, side = 1, maxReach = 1.45) {
  const z = side * Math.max(endZ, Math.abs(grip.z) + .53);
  const reach = Math.abs(z - grip.z);
  const lean = THREE.MathUtils.clamp(reach * .64, .24, .96);
  // Participants never disappear when the equipment moves out of reach: the
  // arm extends as far as it can and the torso leans (maxReach caps the lean).
  const rig = participant.pose(grip.x - side * .29, floorY, z, side === 1 ? Math.PI : 0, Math.min(lean, .5 + maxReach * .3), true);
  if (rig) poseAvatarArm(rig.right, grip, new THREE.Vector3(side, -.35, side * .55),
    grip.clone().add(new THREE.Vector3(0, -.12, -side * .12)));
}

// ---------------------------------------------------------------- looks ---

function tint(hex, scale = 1) {
  return new THREE.Color(hex).multiplyScalar(scale / GAIN);
}

const irisShader = shader => {
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <map_pars_fragment>', '#include <map_pars_fragment>\nuniform vec3 irisTint;')
    .replace('#include <map_fragment>', `#ifdef USE_MAP
      vec4 eyeSample = texture2D( map, vMapUv );
      diffuseColor.rgb *= eyeSample.rgb * mix( vec3( 1.0 ), irisTint * 2.6, eyeSample.a );
    #endif`);
};

function dressMaterial(source, cfg) {
  const m = source.clone();
  m.metalness = 0;
  const part = m.name;
  if (PART_COLORS[part]) m.color.copy(tint(PART_COLORS[part](cfg), part === 'Brows' ? .82 : 1));
  if (part === 'Skin') { m.roughness = .52; m.color.multiplyScalar(1); }
  if (part === 'Top' || part === 'Bottom') m.roughness = .86;
  if (part === 'Shoes') m.roughness = cfg.outfit === 'smart' || cfg.outfit === 'jacket' ? .32 : .6;
  if (['Hair', 'Brows', 'Lashes'].includes(part)) {
    m.transparent = false;
    m.alphaTest = part === 'Hair' ? .42 : .3;
    m.side = THREE.DoubleSide;
    m.depthWrite = true;
    m.roughness = part === 'Hair' ? .72 : .7;
    m.envMapIntensity = part === 'Hair' ? .35 : .5;
  }
  if (part === 'Cornea') {
    m.color.set(0xffffff);
    m.transparent = true;
    m.opacity = .1;
    m.roughness = .02;
    m.depthWrite = false;
  }
  if (part === 'Eyes') {
    m.color.setScalar(.86);
    m.transparent = false;
    m.alphaTest = 0;
    m.roughness = .12;
    const irisTint = { value: new THREE.Color(cfg.eyeColor) };
    m.onBeforeCompile = shader => { shader.uniforms.irisTint = irisTint; irisShader(shader); };
    m.customProgramCacheKey = () => 'avatar-iris';
    m.userData.irisTint = irisTint;
  }
  return m;
}

function dress(mesh, cfg) {
  mesh.material = Array.isArray(mesh.material) ? mesh.material.map(m => dressMaterial(m, cfg)) : dressMaterial(mesh.material, cfg);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
}

// Body faces under the chosen outfit are dropped from the index buffer so skin
// never pokes through cloth; geometry attributes stay shared between avatars.
const coveredBodies = new Map();
function coverBody(mesh, bit) {
  const source = mesh.geometry;
  const key = source.uuid + ':' + bit;
  if (!coveredBodies.has(key)) {
    const hide = source.getAttribute('_hide');
    const index = source.index;
    const geometry = new THREE.BufferGeometry();
    for (const [name, attribute] of Object.entries(source.attributes)) geometry.setAttribute(name, attribute);
    geometry.morphAttributes = source.morphAttributes;
    geometry.morphTargetsRelative = source.morphTargetsRelative;
    if (hide && index && bit >= 0) {
      const flag = 2 ** bit;
      const covered = i => Math.floor(Math.round(hide.getX(i)) / flag) % 2 === 1;
      const keep = [];
      for (let i = 0; i < index.count; i += 3) {
        const a = index.getX(i), b = index.getX(i + 1), c = index.getX(i + 2);
        if (!covered(a) && !covered(b) && !covered(c)) keep.push(a, b, c);
      }
      geometry.setIndex(keep);
    } else geometry.setIndex(index);
    geometry.boundingSphere = source.boundingSphere;
    geometry.boundingBox = source.boundingBox;
    coveredBodies.set(key, geometry);
  }
  mesh.geometry = coveredBodies.get(key);
}

async function attachPart(root, name, cfg, tag) {
  const gltf = await loadModel(name);
  const body = root.getObjectByName('Body');
  const parts = [];
  // Parts built on the body's rig reuse the body's skeleton, so the bones are
  // computed and uploaded once per avatar instead of once per garment.
  const shared = new Map();
  const skeletonFor = src => {
    if (shared.has(src)) return shared.get(src);
    const bones = src.bones.map(bone => root.getObjectByName(bone.name));
    let sk = null;
    if (!bones.some(bone => !bone)) {
      const bs = body?.skeleton;
      const same = bs && bs.bones.length === bones.length && bs.bones.every((b, i) => b === bones[i])
        && bs.boneInverses.every((m, i) => m.elements.every((v, j) => Math.abs(v - src.boneInverses[i].elements[j]) < 1e-4));
      sk = same ? bs : new THREE.Skeleton(bones, src.boneInverses);
    }
    shared.set(src, sk);
    return sk;
  };
  gltf.scene.traverse(node => {
    if (!node.isSkinnedMesh) return;
    const mesh = node.clone();
    const skeleton = skeletonFor(node.skeleton);
    if (!skeleton) return;
    mesh.bind(skeleton, node.bindMatrix);
    mesh.userData.avatarPart = tag;
    dress(mesh, cfg);
    parts.push(mesh);
  });
  for (const mesh of parts) body.parent.add(mesh);
  return parts;
}

// --------------------------------------------------------------- gear -----

function headFrame(root, head) {
  root.updateMatrixWorld(true);
  const toHead = new THREE.Matrix4().copy(head.matrixWorld).invert();
  const eyes = ['LeftEye', 'RightEye'].map(n => root.getObjectByName(n)?.getWorldPosition(new THREE.Vector3()).applyMatrix4(toHead));
  if (!eyes[0] || !eyes[1]) return { mid: new THREE.Vector3(0, .09, .09), spacing: .031, scale: 1 };
  const scale = 1 / (head.getWorldScale(new THREE.Vector3()).y || 1);
  return { mid: eyes[0].clone().add(eyes[1]).multiplyScalar(.5), spacing: eyes[0].distanceTo(eyes[1]) / 2, scale };
}

function attachHeadGear(root, head, cfg) {
  const { mid, spacing } = headFrame(root, head);
  const hr = .1; // skull radius (m); the head bone is unscaled on these rigs
  const acc = new THREE.Group();
  acc.name = 'avatar-head-acc';
  // Skull centre sits above and behind the eye line.
  acc.position.set(0, mid.y + .02, mid.z - .085);
  const eyeY = -.02, eyeZ = .085 + .02;
  const gold = new THREE.MeshStandardMaterial({ color: 0xc9a24a, metalness: 1, roughness: .28 });
  const graphite = new THREE.MeshStandardMaterial({ color: 0x23262d, metalness: .55, roughness: .35 });
  const fabric = new THREE.MeshStandardMaterial({ color: cfg.clothingColor, roughness: .78 });

  if (cfg.hairStyle === 'cap') {
    const dome = new THREE.Mesh(new THREE.SphereGeometry(hr * 1.06, 28, 14, 0, Math.PI * 2, 0, Math.PI * .5), fabric);
    dome.scale.set(1, .82, 1.1);
    dome.position.set(0, .015, -.005);
    acc.add(dome);
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(hr * .9, hr * .95, .008, 28, 1, false, -Math.PI * .32, Math.PI * .64), fabric);
    brim.scale.set(1, 1, 1.25);
    brim.position.set(0, .02, .05);
    brim.rotation.x = .08;
    acc.add(brim);
  } else if (cfg.hairStyle === 'beanie') {
    const knit = new THREE.MeshStandardMaterial({ color: cfg.clothingColor, roughness: .95 });
    const dome = new THREE.Mesh(new THREE.SphereGeometry(hr * 1.1, 28, 16, 0, Math.PI * 2, 0, Math.PI * .6), knit);
    dome.scale.set(1, 1.12, 1.14);
    dome.position.set(0, -.03, -.012);
    acc.add(dome);
    const cuff = new THREE.Mesh(new THREE.TorusGeometry(hr * 1.06, .018, 10, 36), knit);
    cuff.rotation.x = Math.PI / 2 - .12;
    cuff.scale.set(1, 1.12, 1);
    cuff.position.set(0, -.034, -.006);
    acc.add(cuff);
  } else if (cfg.hairStyle === 'headphones') {
    const band = new THREE.Mesh(new THREE.TorusGeometry(hr * 1.12, .008, 10, 36, Math.PI), graphite);
    band.position.set(0, -.005, -.01);
    acc.add(band);
    for (const sx of [-1, 1]) {
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(.036, .036, .024, 28), graphite);
      cup.rotation.z = Math.PI / 2;
      cup.position.set(sx * hr * 1.02, -.05, -.01);
      acc.add(cup);
      const trim = new THREE.Mesh(new THREE.TorusGeometry(.033, .003, 8, 28), gold);
      trim.rotation.y = Math.PI / 2;
      trim.position.set(sx * (hr * 1.02 + .012), -.05, -.01);
      acc.add(trim);
    }
  } else if (cfg.hairStyle === 'halo') {
    const halo = new THREE.Mesh(new THREE.TorusGeometry(hr * .7, .006, 10, 48), new THREE.MeshStandardMaterial({ color: 0xf3dfa2, emissive: 0x8a6a2a, emissiveIntensity: .6, metalness: .8, roughness: .25 }));
    halo.rotation.x = Math.PI / 2;
    halo.position.set(0, hr * 1.35, 0);
    acc.add(halo);
  } else if (cfg.hairStyle === 'crown') {
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(hr * .78, hr * .7, .05, 10, 1, true), gold);
    crown.position.set(0, hr * .98, -.01);
    acc.add(crown);
    for (let i = 0; i < 10; i++) {
      const a = i / 10 * Math.PI * 2;
      const point = new THREE.Mesh(new THREE.ConeGeometry(.009, .03, 6), gold);
      point.position.set(Math.sin(a) * hr * .76, hr * .98 + .038, Math.cos(a) * hr * .76 - .01);
      acc.add(point);
    }
  }

  if (cfg.glasses !== 'none') {
    const z = eyeZ, y = eyeY, lens = spacing;
    if (cfg.glasses === 'vr' || cfg.glasses === 'shutter') {
      const visor = new THREE.Mesh(new THREE.CapsuleGeometry(.025, lens * 2.2, 6, 16), new THREE.MeshPhysicalMaterial({
        color: cfg.glasses === 'vr' ? 0x1d2430 : 0x2a1e28, metalness: .4, roughness: .08, clearcoat: 1 }));
      visor.rotation.z = Math.PI / 2;
      visor.scale.set(1, 1, .7);
      visor.position.set(0, y, z + .004);
      acc.add(visor);
    } else {
      const lensMat = cfg.glasses === 'shades'
        ? new THREE.MeshPhysicalMaterial({ color: 0x10141b, metalness: .5, roughness: .05, clearcoat: 1 })
        : new THREE.MeshPhysicalMaterial({ color: 0xdfe9ef, transparent: true, opacity: .22, roughness: .05 });
      const frameMat = cfg.glasses === 'round' ? gold : graphite;
      for (const sx of [-1, 1]) {
        const glass = new THREE.Mesh(new THREE.CircleGeometry(cfg.glasses === 'round' ? .02 : .022, 28), lensMat);
        if (cfg.glasses === 'shades') glass.scale.set(1.2, .82, 1);
        glass.position.set(sx * lens, y, z);
        acc.add(glass);
        const rim = new THREE.Mesh(new THREE.TorusGeometry(cfg.glasses === 'round' ? .02 : .022, .0016, 6, 28), frameMat);
        rim.scale.copy(glass.scale);
        rim.position.copy(glass.position);
        acc.add(rim);
        const temple = new THREE.Mesh(new THREE.CylinderGeometry(.0014, .0014, .1, 6), frameMat);
        temple.rotation.x = Math.PI / 2;
        temple.position.set(sx * (lens + .024), y + .004, z - .05);
        acc.add(temple);
      }
      const bridge = new THREE.Mesh(new THREE.TorusGeometry(lens - .02, .0016, 6, 12, Math.PI), frameMat);
      bridge.position.set(0, y + .002, z);
      acc.add(bridge);
    }
  }

  if (cfg.jewelry === 'earrings') {
    for (const sx of [-1, 1]) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(.008, .0016, 8, 20), gold);
      ring.rotation.y = Math.PI / 2;
      ring.position.set(sx * .074, -.068, -.012);
      acc.add(ring);
    }
  }
  head.add(acc);
}

function attachBodyJewelry(root, cfg) {
  const neck = root.getObjectByName('Neck');
  const gold = new THREE.MeshStandardMaterial({ color: 0xc9a24a, metalness: 1, roughness: .26 });
  if (neck && (cfg.jewelry === 'chain' || cfg.jewelry === 'star')) {
    const chain = new THREE.Mesh(new THREE.TorusGeometry(.068, .0022, 6, 40), gold);
    chain.rotation.x = Math.PI / 2 + .45;
    chain.scale.set(1, 1.15, 1);
    chain.position.set(0, .0, .018);
    neck.add(chain);
    if (cfg.jewelry === 'star') {
      const pendant = new THREE.Mesh(new THREE.OctahedronGeometry(.011, 0), new THREE.MeshPhysicalMaterial({ color: 0xe9f1ff, metalness: .1, roughness: .02, clearcoat: 1 }));
      pendant.position.set(0, -.06, .075);
      neck.add(pendant);
    }
  }
  const wrist = root.getObjectByName('LeftHand');
  if (wrist && cfg.jewelry === 'watch') {
    const band = new THREE.Mesh(new THREE.TorusGeometry(.03, .006, 8, 24), new THREE.MeshStandardMaterial({ color: 0x23262d, roughness: .4, metalness: .6 }));
    band.rotation.x = Math.PI / 2;
    band.scale.set(1, .75, 1);
    band.position.set(0, -.015, 0);
    wrist.add(band);
    const face = new THREE.Mesh(new THREE.CylinderGeometry(.013, .013, .005, 24), gold);
    face.position.set(0, -.015, .021);
    face.rotation.x = Math.PI / 2;
    wrist.add(face);
  }
}

// ---------------------------------------------------------------- face ----

function playAvatarFace(animator, root) {
  const tracks = [];
  const blinkTimes = [0, .9, .97, 1.02, 1.12, 3.4, 3.47, 3.52, 3.62, 3.7, 3.77, 3.82, 3.92, 6.8, 6.87, 6.92, 7.02, 8.6];
  const blinkValues = [0, 0, 1, 1, 0, 0, 1, 1, 0, 0, 1, 1, 0, 0, 1, 1, 0, 0];
  // Tracks target names, which are unique inside one avatar. UUIDs are not:
  // some games seed Math.random, which makes three.js generate identical UUIDs.
  root.traverse(node => {
    if (node.morphTargetDictionary?.Blink !== undefined) {
      tracks.push(new THREE.NumberKeyframeTrack(`${node.name}.morphTargetInfluences[Blink]`, blinkTimes, blinkValues));
      if (node.morphTargetDictionary.Smile !== undefined) node.morphTargetInfluences[node.morphTargetDictionary.Smile] = .22;
    }
  });
  // Small gaze shifts, the same for both eyes.
  const gaze = [[0, 0], [.08, .02], [.08, .02], [-.06, -.01], [-.06, -.01], [0, .03], [0, .03], [0, 0]];
  const times = [0, 1.3, 2.6, 2.75, 4.4, 4.55, 7.9, 8.6];
  for (const side of ['Left', 'Right']) {
    const eye = root.getObjectByName(side + 'Eye');
    if (!eye) continue;
    const rest = eye.quaternion.clone();
    const values = gaze.flatMap(([yaw, pitch]) => rest.clone()
      .multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, 0, yaw))).toArray());
    tracks.push(new THREE.QuaternionKeyframeTrack(`${eye.name}.quaternion`, times, values));
  }
  if (!tracks.length) return;
  const action = animator.mixer.clipAction(new THREE.AnimationClip('Face', 8.6, tracks));
  action.time = Math.random() * 2;
  action.play();
}

// ---------------------------------------------------------------- load ----

export async function loadCustomAvatar(raw = {}) {
  const cfg = normalizeAvatar(raw);
  const base = 'human_' + cfg.gender;
  const root = await model(base);
  const armature = root.getObjectByName('Armature');
  const bits = JSON.parse(armature?.userData.outfitBits || '{}');
  root.traverse(node => {
    if (!node.isSkinnedMesh) return;
    dress(node, cfg);
    if (node.name === 'Body') coverBody(node, bits[cfg.outfit] ?? -1);
  });
  await Promise.all([
    attachPart(root, `${base}_outfit_${cfg.outfit}`, cfg, 'Outfit'),
    attachPart(root, `${base}_hair_${HAIR_FILES[cfg.gender][cfg.hairStyle]}`, cfg, 'Hair'),
  ]);
  const head = root.getObjectByName('Head');
  if (head) attachHeadGear(root, head, cfg);
  attachBodyJewelry(root, cfg);

  const HAND_TRACK = /^(?:Left|Right)Hand(?:Thumb|Index|Middle|Ring|Pinky)?\d?\.quaternion$/;
  root.userData.animations = (root.userData.animations || []).map(clip => {
    const tracks = clip.tracks.filter(t => !HAND_TRACK.test(t.name));
    return tracks.length === clip.tracks.length ? clip : new THREE.AnimationClip(clip.name, clip.duration, tracks);
  });
  for (const side of ['Left', 'Right']) {
    const hand = avatarBone(root, side + 'Hand', 'Palm' + (side === 'Left' ? '.L' : '.R'));
    if (hand) hand.scale.setScalar(0.82);
    const arm = avatarArm(root, side);
    if (arm) poseAvatarFingers(arm, RELAXED_GRIP);
  }
  const animator = new Animator(root);
  animator.play('Idle', { fade: 0 });
  playAvatarFace(animator, root);
  animator.update(0.02);
  return { root, animator, cfg };
}

// Reusable reactive arcade player avatar helper for cabinet/shooter games.
// Places the player's selected avatar without obstructing gameplay and drives
// torso lean + arm gestures directly from real Input axis / fire / alt actions.
export function attachArcadePlayerAvatar(scene, config, opts = {}) {
  const {
    name = 'Arcade player avatar',
    position = [0, 0, 0],
    rotationY = Math.PI,
    scale = 1,
    leanAmount = 0.16,
    grip = null,
  } = opts;
  let disposed = false, av = null;
  let rightArm = null, rightRest = null, leftArm = null, leftRest = null;
  let rightForeArm = null, rightForeRest = null, leftForeArm = null, leftForeRest = null;
  let spine = null, spineRest = null, legEntries = [];
  let gesture = 0, altGesture = 0, followThrough = 0, lx = 0, ly = 0, stanceWeight = 1, breath = Math.random() * Math.PI * 2;
  let wasAction = false;

  loadCustomAvatar(config).then(loaded => {
    if (disposed) { disposeTree(loaded.root); return; }
    av = loaded;
    av.root.name = name;
    av.root.position.set(position[0], position[1], position[2]);
    av.root.rotation.y = rotationY;
    av.root.scale.setScalar(scale);
    rightArm = avatarBone(av.root, 'RightArm', 'UpperArm.R');
    rightRest = rightArm?.quaternion.clone() || null;
    leftArm = avatarBone(av.root, 'LeftArm', 'UpperArm.L');
    leftRest = leftArm?.quaternion.clone() || null;
    rightForeArm = avatarBone(av.root, 'RightForeArm', 'LowerArm.R');
    rightForeRest = rightForeArm?.quaternion.clone() || null;
    leftForeArm = avatarBone(av.root, 'LeftForeArm', 'LowerArm.L');
    leftForeRest = leftForeArm?.quaternion.clone() || null;
    spine = avatarBone(av.root, 'Spine1', 'Spine', 'Abdomen');
    spineRest = spine?.quaternion.clone() || null;
    const sc = getStanceBones(av.root);
    legEntries = [sc.leftThigh, sc.rightThigh, sc.leftShin, sc.rightShin, sc.leftFoot, sc.rightFoot].filter(Boolean);
    if (grip && EQUIPMENT_GRIPS[grip]) {
      const rArm = avatarArm(av.root, 'Right');
      if (rArm) poseAvatarFingers(rArm, EQUIPMENT_GRIPS[grip]);
    }
    scene.add(av.root);
  }).catch(() => {});

  return {
    update(dt, inputAxis = { x: 0, y: 0 }, actionActive = false, altActive = false) {
      if (!av || disposed) return;
      const step = Math.min(0.05, Math.max(0, dt || 0));
      breath += step * 1.9;
      const ax = inputAxis?.x || 0, ay = inputAxis?.y || 0;
      const mag = Math.hypot(ax, ay);
      const moving = mag > 0.22;
      const running = mag > 0.72;
      av.animator.play(moving ? 'Walking' : 'Idle', { fade: 0.16, speed: running ? 1.32 : moving ? 0.96 : 1 });
      av.animator.update(step);
      lx = THREE.MathUtils.damp(lx, ax, 10, step);
      ly = THREE.MathUtils.damp(ly, ay, 10, step);
      stanceWeight = THREE.MathUtils.damp(stanceWeight, moving ? 0 : 1, 10, step);
      if (actionActive && !wasAction) followThrough = 1;
      wasAction = Boolean(actionActive);
      gesture = THREE.MathUtils.damp(gesture, actionActive ? 1 : 0, 14, step);
      altGesture = THREE.MathUtils.damp(altGesture, altActive ? 1 : 0, 13, step);
      followThrough = THREE.MathUtils.damp(followThrough, 0, 6.5, step);
      const idleBreath = moving ? 0 : Math.sin(breath) * 0.018;
      av.root.rotation.y = rotationY - lx * 0.26;
      const weightShift = lx * 0.055 * scale;
      av.root.position.x = position[0] - Math.cos(rotationY) * weightShift;
      av.root.position.z = position[2] + Math.sin(rotationY) * weightShift;
      if (stanceWeight > 0.02) {
        const animQuats = stanceWeight < 0.99 ? legEntries.map(e => e.bone.quaternion.clone()) : null;
        const kneeBend = 0.08 + Math.min(0.14, Math.abs(lx) * 0.13 + gesture * 0.05);
        const stride = THREE.MathUtils.clamp(lx * 0.16, -0.22, 0.22);
        poseAthleticStance(av, { crouch: kneeBend, stride, floorY: position[1], includeTorso: false });
        if (animQuats) {
          legEntries.forEach((e, i) => {
            animQuats[i].slerp(e.bone.quaternion, stanceWeight);
            e.bone.quaternion.copy(animQuats[i]);
          });
          av.root.position.y = THREE.MathUtils.lerp(position[1], av.root.position.y, stanceWeight);
        }
      } else {
        av.root.position.y = position[1];
      }
      if (spine && spineRest) {
        spine.quaternion.copy(spineRest);
        spine.rotateZ(-lx * leanAmount * 1.15);
        spine.rotateX(ly * leanAmount * 0.8 + gesture * 0.14 + followThrough * 0.07 + idleBreath);
      }
      if (rightArm && rightRest) {
        rightArm.quaternion.copy(rightRest);
        rightArm.rotateX(-0.28 - gesture * 0.54 - followThrough * 0.14 - altGesture * 0.26 + idleBreath * 0.7);
        rightArm.rotateZ(-lx * 0.14);
      }
      if (rightForeArm && rightForeRest) {
        rightForeArm.quaternion.copy(rightForeRest);
        rightForeArm.rotateX(-0.22 - gesture * 0.42 - altGesture * 0.18 + followThrough * 0.24);
      }
      if (leftArm && leftRest) {
        leftArm.quaternion.copy(leftRest);
        leftArm.rotateX(-0.22 - altGesture * 0.50 + ly * 0.22 + idleBreath * 0.6);
        leftArm.rotateZ(lx * 0.18);
      }
      if (leftForeArm && leftForeRest) {
        leftForeArm.quaternion.copy(leftForeRest);
        leftForeArm.rotateX(-0.18 - altGesture * 0.38 - Math.max(0, ly) * 0.12);
      }
    },
    get visible() { return Boolean(av?.root?.visible); },
    get ready() { return Boolean(av); },
    dispose() {
      disposed = true;
      if (av?.root) {
        av.root.parent?.remove(av.root);
        disposeTree(av.root);
        av = null;
      }
    },
  };
}

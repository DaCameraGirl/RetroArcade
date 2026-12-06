import * as THREE from 'three';
import { model, Animator, canvasTexture, disposeTree } from '../core/assets.js';
import { fitGrandAvatar, fitGrandNeck, trimGrandAvatar } from './grand-avatar.js';

const DIGITS = ['Thumb', 'Index', 'Middle', 'Ring', 'Little'];
const RELAXED_GRIP = [.12, .10, .16, .22, .27];
const EQUIPMENT_GRIP = [.40, .57, .69, .76, .80];
const digitRest = new WeakMap();

export const AVATAR_OPTIONS = {
  genders: ['female', 'male'],
  outfits: ['casual', 'longsleeve', 'skirt', 'cyber', 'hoodie', 'jacket'],
  hairStyles: ['default', 'short', 'long', 'ponytail', 'afro', 'cap', 'beanie', 'headphones', 'halo', 'crown'],
  skinColors: ['#fde2c4', '#f5cba7', '#e5a65d', '#c68642', '#8d5524', '#5c3818'],
  hairColors: ['#211510', '#5a3825', '#c88a38', '#d94838', '#e8e0d0', '#3ff6ff', '#ff4fd8'],
  eyeColors: ['#2c5f8a', '#3d7a47', '#5a3825', '#1d1e26', '#7b48b8'],
  clothingColors: ['#e03c6e', '#2a4bd7', '#22b573', '#ff9f43', '#8b48e8', '#1f2937', '#f4f4f6'],
  pantsColors: ['#1b2238', '#2c3e50', '#3b2820', '#111827', '#4a5568', '#6b21a8'],
  shoesColors: ['#e03c6e', '#3ff6ff', '#ffe448', '#1f2937', '#f4f4f6'],
  glasses: ['none', 'shades', 'round', 'shutter', 'vr'],
  jewelry: ['none', 'chain', 'earrings', 'watch', 'star'],
};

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
    const bone = avatarBone(wrist, 'Grand' + side + digit + joint);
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

export function createEquipmentAvatar(scene, config, name, scale = 1) {
  let disposed = false;
  let rig;
  loadCustomAvatar(config).then(({ root }) => {
    if (disposed) { disposeTree(root); return; }
    root.name = name;
    root.scale.setScalar(scale);
    root.visible = false;
    const torso = avatarBone(root, 'Spine', 'Abdomen');
    rig = { root, torso, torsoRest: torso?.quaternion.clone(), left: avatarArm(root, 'Left'), right: avatarArm(root, 'Right') };
    scene.add(root);
  }).catch(error => console.warn(`${name} unavailable`, error));
  return {
    pose(x, y, z, yaw, lean, visible = true) {
      if (!rig) return null;
      const { root, torso, torsoRest } = rig;
      root.visible = visible;
      if (!visible) return null;
      root.position.set(x, y, z);
      root.rotation.y = yaw;
      if (torso) { torso.quaternion.copy(torsoRest); torso.rotateX(lean); }
      root.updateMatrixWorld(true);
      return rig;
    },
    hide() { if (rig) rig.root.visible = false; },
    dispose() { disposed = true; },
  };
}

export function poseTableAvatar(participant, grip, floorY, endZ, side = 1, maxReach = 1.45) {
  const z = side * Math.max(endZ, Math.abs(grip.z) + .53);
  const reach = Math.abs(z - grip.z);
  const lean = THREE.MathUtils.clamp(reach * .64, .24, .96);
  const rig = participant.pose(grip.x - side * .29, floorY, z, side === 1 ? Math.PI : 0, lean, reach < maxReach);
  if (rig) poseAvatarArm(rig.right, grip, new THREE.Vector3(side, -.35, side * .55),
    grip.clone().add(new THREE.Vector3(0, -.12, -side * .12)));
}

function attachHairAndHeadGear(head, cfg, k) {
  const hr = 0.11 * k;
  const hairMat = new THREE.MeshStandardMaterial({ color: cfg.hairColor, roughness: 0.58, metalness: 0.05 });
  const acc = new THREE.Group();
  acc.name = 'avatar-head-acc';

  // Sculpted crown cap shared by hair styles so hair blends naturally with the skull
  const addCrown = (scale = 1.03) => {
    const crown = new THREE.Mesh(
      new THREE.SphereGeometry(hr * scale, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.58),
      hairMat
    );
    crown.position.set(0, hr * 0.34, -hr * 0.04);
    crown.rotation.x = -0.18;
    acc.add(crown);
  };

  if (cfg.hairStyle === 'short') {
    addCrown(1.04);
    const quiff = new THREE.Mesh(new THREE.SphereGeometry(hr * 0.55, 10, 8), hairMat);
    quiff.scale.set(1.25, 0.58, 0.95);
    quiff.position.set(0, hr * 0.95, hr * 0.28);
    acc.add(quiff);
  } else if (cfg.hairStyle === 'long') {
    addCrown(1.04);
    // Flowing layered back hair (clear of cheeks/eyes)
    const backTop = new THREE.Mesh(new THREE.SphereGeometry(hr * 0.96, 12, 10), hairMat);
    backTop.scale.set(1.02, 1.2, 0.68);
    backTop.position.set(0, hr * 0.05, -hr * 0.58);
    acc.add(backTop);

    const backFlow = new THREE.Mesh(new THREE.ConeGeometry(hr * 0.88, hr * 1.9, 12), hairMat);
    backFlow.scale.set(1.05, 1, 0.52);
    backFlow.rotation.x = Math.PI;
    backFlow.position.set(0, -hr * 0.85, -hr * 0.62);
    acc.add(backFlow);
  } else if (cfg.hairStyle === 'ponytail') {
    addCrown(1.04);
    const band = new THREE.Mesh(
      new THREE.TorusGeometry(hr * 0.28, hr * 0.07, 8, 12),
      new THREE.MeshStandardMaterial({ color: cfg.clothingColor, roughness: 0.4 })
    );
    band.rotation.x = Math.PI * 0.35;
    band.position.set(0, hr * 0.35, -hr * 0.96);
    acc.add(band);

    const tailUpper = new THREE.Mesh(new THREE.CapsuleGeometry(hr * 0.28, hr * 0.75, 6, 10), hairMat);
    tailUpper.rotation.x = Math.PI * 0.24;
    tailUpper.position.set(0, hr * 0.05, -hr * 1.25);
    acc.add(tailUpper);

    const tailTip = new THREE.Mesh(new THREE.ConeGeometry(hr * 0.28, hr * 0.9, 10), hairMat);
    tailTip.rotation.x = Math.PI * 0.92;
    tailTip.position.set(0, -hr * 0.65, -hr * 1.42);
    acc.add(tailTip);
  } else if (cfg.hairStyle === 'afro') {
    const mainPuff = new THREE.Mesh(new THREE.SphereGeometry(hr * 1.32, 16, 12), hairMat);
    mainPuff.position.set(0, hr * 0.48, -hr * 0.1);
    acc.add(mainPuff);
    for (const [ox, oy, oz, r] of [
      [-0.78, 0.78, 0.1, 0.58], [0.78, 0.78, 0.1, 0.58],
      [-0.95, 0.22, -0.25, 0.52], [0.95, 0.22, -0.25, 0.52],
      [0, 1.12, -0.1, 0.62],
    ]) {
      const lobe = new THREE.Mesh(new THREE.SphereGeometry(hr * r, 10, 8), hairMat);
      lobe.position.set(hr * ox, hr * oy, hr * oz);
      acc.add(lobe);
    }
  } else if (cfg.hairStyle === 'cap') {
    const capMat = new THREE.MeshStandardMaterial({ color: cfg.clothingColor, roughness: 0.45 });
    const dome = new THREE.Mesh(new THREE.SphereGeometry(hr * 1.07, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.52), capMat);
    dome.position.set(0, hr * 0.42, 0);
    acc.add(dome);
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(hr * 1.06, hr * 1.12, hr * 0.1, 14, 1, false, -Math.PI * 0.35, Math.PI * 0.7), capMat);
    brim.position.set(0, hr * 0.42, hr * 0.35);
    brim.rotation.x = 0.12;
    acc.add(brim);
  } else if (cfg.hairStyle === 'beanie') {
    const beanieMat = new THREE.MeshStandardMaterial({ color: cfg.clothingColor, roughness: 0.75 });
    const dome = new THREE.Mesh(new THREE.SphereGeometry(hr * 1.08, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), beanieMat);
    dome.position.set(0, hr * 0.42, -hr * 0.03);
    acc.add(dome);
    const cuff = new THREE.Mesh(new THREE.TorusGeometry(hr * 1.02, hr * 0.13, 8, 18), new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.8 }));
    cuff.rotation.x = Math.PI / 2;
    cuff.position.set(0, hr * 0.42, -hr * 0.03);
    acc.add(cuff);
    const pom = new THREE.Mesh(new THREE.SphereGeometry(hr * 0.25, 10, 8), beanieMat);
    pom.position.set(0, hr * 1.52, -hr * 0.08);
    acc.add(pom);
  } else if (cfg.hairStyle === 'headphones') {
    const band = new THREE.Mesh(new THREE.TorusGeometry(hr * 1.1, hr * 0.08, 8, 18, Math.PI), new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.65, roughness: 0.25 }));
    band.position.set(0, hr * 0.36, 0);
    acc.add(band);
    for (const sx of [-1, 1]) {
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(hr * 0.32, hr * 0.32, hr * 0.16, 14), new THREE.MeshStandardMaterial({ color: 0x3ff6ff, emissive: 0x186088, roughness: 0.28 }));
      cup.rotation.z = Math.PI / 2;
      cup.position.set(sx * hr * 1.08, hr * 0.12, 0);
      acc.add(cup);
    }
  } else if (cfg.hairStyle === 'halo') {
    const halo = new THREE.Mesh(new THREE.TorusGeometry(hr * 0.88, hr * 0.075, 8, 22), new THREE.MeshBasicMaterial({ color: 0x3ff6ff, toneMapped: false }));
    halo.rotation.x = Math.PI / 2;
    halo.position.set(0, hr * 1.42, 0);
    acc.add(halo);
  } else if (cfg.hairStyle === 'crown') {
    const crown = new THREE.Mesh(
      new THREE.CylinderGeometry(hr * 0.86, hr * 0.72, hr * 0.46, 6),
      new THREE.MeshStandardMaterial({ color: 0xffd24c, emissive: 0x604000, metalness: 0.9, roughness: 0.2 })
    );
    crown.position.set(0, hr * 1.12, 0);
    acc.add(crown);
  }

  // Fitted glasses right over the eyes
  const eyeY = hr * 0.14;
  const eyeZ = hr * 0.94;
  if (cfg.glasses === 'vr' || cfg.glasses === 'shutter') {
    const visorColor = cfg.glasses === 'vr' ? 0x3ff6ff : 0xff4fd8;
    const visor = new THREE.Mesh(
      new THREE.BoxGeometry(hr * 1.38, hr * 0.36, hr * 0.22),
      new THREE.MeshBasicMaterial({ color: visorColor, toneMapped: false })
    );
    visor.position.set(0, eyeY, eyeZ);
    acc.add(visor);
  } else if (cfg.glasses === 'shades' || cfg.glasses === 'round') {
    const frameMat = new THREE.MeshStandardMaterial({ color: 0x141620, metalness: 0.65, roughness: 0.22 });
    const lensMat = cfg.glasses === 'shades'
      ? new THREE.MeshPhysicalMaterial({ color: 0x0e1422, metalness: 0.85, roughness: 0.1, clearcoat: 1 })
      : new THREE.MeshPhysicalMaterial({ color: 0x99e6ff, transparent: true, opacity: 0.45, roughness: 0.1 });
    for (const sx of [-1, 1]) {
      const lens = new THREE.Mesh(
        cfg.glasses === 'shades' ? new THREE.BoxGeometry(hr * 0.46, hr * 0.28, hr * 0.06) : new THREE.CylinderGeometry(hr * 0.22, hr * 0.22, hr * 0.06, 14),
        lensMat
      );
      if (cfg.glasses === 'round') lens.rotation.x = Math.PI / 2;
      lens.position.set(sx * hr * 0.36, eyeY, eyeZ);
      acc.add(lens);

      const temple = new THREE.Mesh(new THREE.BoxGeometry(hr * 0.05, hr * 0.05, hr * 0.72), frameMat);
      temple.position.set(sx * hr * 0.64, eyeY + hr * 0.03, eyeZ - hr * 0.36);
      acc.add(temple);
    }
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(hr * 0.24, hr * 0.06, hr * 0.06), frameMat);
    bridge.position.set(0, eyeY + hr * 0.03, eyeZ);
    acc.add(bridge);
  }

  if (cfg.jewelry === 'earrings') {
    const gold = new THREE.MeshStandardMaterial({ color: 0xffd24c, metalness: 0.9, roughness: 0.2 });
    for (const sx of [-1, 1]) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(hr * 0.15, hr * 0.035, 6, 12), gold);
      ring.rotation.y = Math.PI / 2;
      ring.position.set(sx * hr * 0.96, -hr * 0.08, 0);
      acc.add(ring);
    }
  }

  head.add(acc);
}

function attachBodyAccessories(root, cfg, tailored) {
  const neck = root.getObjectByName('Neck') || root.getObjectByName('Spine2') || root.getObjectByName('Torso');
  const hips = root.getObjectByName('Hips');
  const torso = root.getObjectByName('Spine2') || root.getObjectByName('Spine1') || neck;

  if (neck && (cfg.jewelry === 'chain' || cfg.jewelry === 'star')) {
    const scaleNorm = neck.getWorldScale(new THREE.Vector3()).y || 1;
    const k = 1 / scaleNorm;
    const gold = new THREE.MeshStandardMaterial({ color: cfg.jewelry === 'star' ? 0x3ff6ff : 0xffd24c, emissive: cfg.jewelry === 'star' ? 0x186088 : 0, metalness: 0.9, roughness: 0.2 });
    const chain = new THREE.Mesh(new THREE.TorusGeometry(0.11 * k, 0.014 * k, 6, 16), gold);
    chain.rotation.x = Math.PI / 2 + 0.28;
    chain.position.set(0, 0.03 * k, 0.03 * k);
    neck.add(chain);
    if (cfg.jewelry === 'star') {
      const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.036 * k, 0), new THREE.MeshBasicMaterial({ color: 0xffe448, toneMapped: false }));
      star.position.set(0, -0.02 * k, 0.13 * k);
      neck.add(star);
    }
  }

  if (torso && (cfg.outfit === 'hoodie' || (cfg.outfit === 'jacket' && !tailored) || cfg.outfit === 'cyber')) {
    const scaleNorm = torso.getWorldScale(new THREE.Vector3()).y || 1;
    const k = 1 / scaleNorm;
    if (cfg.outfit === 'hoodie') {
      const hood = new THREE.Mesh(
        new THREE.TorusGeometry(0.14 * k, 0.045 * k, 8, 16),
        new THREE.MeshStandardMaterial({ color: cfg.clothingColor, roughness: 0.72 })
      );
      hood.rotation.x = Math.PI / 2 + 0.32;
      hood.position.set(0, 0.12 * k, -0.05 * k);
      torso.add(hood);
    } else if (cfg.outfit === 'jacket') {
      const lapelMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.45 });
      for (const sx of [-1, 1]) {
        const lapel = new THREE.Mesh(new THREE.BoxGeometry(0.045 * k, 0.14 * k, 0.028 * k), lapelMat);
        lapel.position.set(sx * 0.068 * k, -0.05 * k, 0.095 * k);
        lapel.rotation.z = sx * 0.18;
        torso.add(lapel);
      }
    } else if (cfg.outfit === 'cyber') {
      const core = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.045 * k, 0),
        new THREE.MeshBasicMaterial({ color: 0x3ff6ff, toneMapped: false })
      );
      core.scale.set(1, 1, 0.45);
      core.position.set(0, 0.03 * k, 0.13 * k);
      torso.add(core);
    }
  }

  const lHand = avatarBone(root, 'LeftHand', 'MiddleHand.L', 'LeftForeArm', 'LowerArm.L');
  if (lHand && cfg.jewelry === 'watch') {
    const scaleNorm = lHand.getWorldScale(new THREE.Vector3()).y || 1;
    const k = 1 / scaleNorm;
    const band = new THREE.Mesh(
      new THREE.TorusGeometry(0.042 * k, 0.011 * k, 6, 12),
      new THREE.MeshStandardMaterial({ color: 0x3ff6ff, emissive: 0x165e70, metalness: 0.8, roughness: 0.2 })
    );
    band.rotation.x = Math.PI / 2;
    lHand.add(band);
  }

  if (hips && cfg.outfit === 'skirt') {
    const scaleNorm = hips.getWorldScale(new THREE.Vector3()).y || 1;
    const k = 1 / scaleNorm;
    const skirt = new THREE.Mesh(
      new THREE.CylinderGeometry(0.145 * k, 0.245 * k, 0.34 * k, 16),
      new THREE.MeshStandardMaterial({ color: cfg.clothingColor, roughness: 0.58, side: THREE.DoubleSide })
    );
    skirt.position.set(0, -0.05 * k, 0);
    hips.add(skirt);
  }
}

const fittedGeometry = new WeakMap();

function smoothAvatarGeometry(original) {
  if (fittedGeometry.has(original)) return fittedGeometry.get(original);
  const geometry = original.clone();
  const position = geometry.getAttribute('position');
  const normal = geometry.getAttribute('normal');
  if (!position || !normal) return original;
  const joints = new Map();
  for (let i = 0; i < position.count; i++) {
    const key = `${position.getX(i).toFixed(7)}:${position.getY(i).toFixed(7)}:${position.getZ(i).toFixed(7)}`;
    if (!joints.has(key)) joints.set(key, []);
    joints.get(key).push(i);
  }
  const reference = new THREE.Vector3();
  const other = new THREE.Vector3();
  const sum = new THREE.Vector3();
  const inputNormals = original.getAttribute('normal');
  for (const vertices of joints.values()) {
    if (vertices.length < 2) continue;
    for (const i of vertices) {
      reference.fromBufferAttribute(inputNormals, i);
      sum.set(0, 0, 0);
      for (const j of vertices) {
        other.fromBufferAttribute(inputNormals, j);
        if (reference.dot(other) > .05) sum.add(other);
      }
      sum.normalize();
      normal.setXYZ(i, sum.x, sum.y, sum.z);
    }
  }
  fittedGeometry.set(original, geometry);
  return geometry;
}

const eyeUvGeometry = new WeakMap();
const femaleEyeGeometry = new WeakMap();
const skinGeometry = new WeakMap();
let femaleRoughnessMap;

// The source meshes use different up/front axes. These landmarks are in
// their bind poses so both original skeletons and outfit variants still fit.
const faceLandmarks = {
  female: { chin: 44.8, mouth: 45.54, nose: 47.03, cheek: 47.65, eye: 48.61, front: 1.9, jaw: 1.9 },
  male: { chin: 41.4, mouth: 42.79, nose: 43.55, cheek: 43.85, eye: 44.67, front: 1.7, jaw: 1.5 },
};

function shapeSkin(geometry, female) {
  const location = geometry.getAttribute('position');
  const uv = geometry.getAttribute('uv');
  const color = new Float32Array(location.count * 3).fill(1);
  const face = faceLandmarks[female ? 'female' : 'male'];
  const falloff = (distance, width) => Math.exp(-Math.pow(distance / width, 2));
  for (let i = 0; i < location.count; i++) {
    const x = location.getX(i) * 1000;
    const y = location.getY(i) * 1000;
    const height = location.getZ(i) * 1000;
    const lateral = female ? y : x;
    const side = Math.abs(lateral);
    const front = female ? x : -y;
    if (female && (uv.getY(i) < .025 || uv.getY(i) > .065)) continue;
    const forward = THREE.MathUtils.smoothstep(front, face.front - .35, face.front + .35);
    if (height < face.chin - .5 || forward === 0) continue;

    const nose = falloff(side, .55) * falloff(height - face.nose, .8);
    const cheek = falloff(side - 1.25, .62) * falloff(height - face.cheek, .65);
    const socket = falloff(side - 1.1, .67) * falloff(height - face.eye, .34);
    const lip = forward * falloff(side, .70) * falloff(height - face.mouth, .26);
    const underlip = falloff(side, .56) * falloff(height - face.mouth + .28, .19);
    const chin = falloff(side, .82) * falloff(height - face.chin, .52);
    const jaw = falloff(side - face.jaw, .72) * falloff(height - face.chin - .65, 1.05);
    const depth = front + forward * (-.17 * nose + .10 * cheek - .08 * socket + .065 * chin);
    const width = lateral * (1 + (female ? .035 : -.038) * jaw);
    location.setXYZ(i, (female ? depth : width) / 1000, (female ? width : -depth) / 1000, height / 1000);

    color[i * 3] = 1 - .14 * lip - .09 * underlip - .10 * socket;
    color[i * 3 + 1] = 1 - .38 * lip - .12 * underlip - .15 * socket - .10 * cheek;
    color[i * 3 + 2] = 1 - .29 * lip - .09 * underlip - .09 * socket - .065 * cheek;
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(color, 3));
}

function paintIris(g, x, y, radius, color) {
  const iris = g.createRadialGradient(x, y, radius * .22, x, y, radius);
  iris.addColorStop(0, color);
  iris.addColorStop(.70, color);
  iris.addColorStop(1, '#292725');
  g.fillStyle = iris;
  g.beginPath(); g.arc(x, y, radius, 0, Math.PI * 2); g.fill();
  g.lineWidth = radius * .035;
  for (let i = 0; i < 112; i++) {
    const angle = i * Math.PI / 56;
    const inner = radius * (.45 + .10 * Math.sin(i * 2.31));
    const outer = radius * (.79 + .08 * Math.cos(i * 3.17));
    g.strokeStyle = i % 3 ? 'rgba(16,13,10,.18)' : 'rgba(239,220,193,.23)';
    g.beginPath();
    g.moveTo(x + Math.cos(angle) * inner, y + Math.sin(angle) * inner);
    g.lineTo(x + Math.cos(angle + .028) * outer, y + Math.sin(angle + .028) * outer);
    g.stroke();
  }
  g.fillStyle = '#101014';
  g.beginPath(); g.arc(x, y, radius * .42, 0, Math.PI * 2); g.fill();
}

function finishFemaleFace(mesh, material, cfg) {
  const original = mesh.geometry;
  let geometry = femaleEyeGeometry.get(original);
  if (!geometry) {
    geometry = original.clone();
    shapeSkin(geometry, true);
    const position = geometry.getAttribute('position');
    const uv = geometry.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) {
      const v = uv.getY(i);
      const height = position.getZ(i);
      // This rig's dark swatch is shared by the brows and the two separate
      // eyeball meshes. Only the eye components use the new iris atlas.
      if (v > .25 && v < .30 && height > .04818 && height < .04906) {
        const side = position.getY(i);
        uv.setXY(i, .75 + (side - Math.sign(side) * .0013325) * 570, .5 - (height - .04861) * 930);
      } else {
        uv.setX(i, uv.getX(i) * .5);
      }
    }
    femaleEyeGeometry.set(original, geometry);
  }
  mesh.geometry = geometry;
  const palette = material.map.image;
  const map = canvasTexture(512, 256, (g, width, height) => {
    const paletteWidth = width / 2;
    g.imageSmoothingEnabled = false;
    g.drawImage(palette, 0, 0, paletteWidth, height);
    for (const [row, color] of [[1, cfg.skinColor], [13, cfg.hairColor], [18, cfg.clothingColor], [25, cfg.pantsColor], [30, cfg.shoesColor]]) {
      g.fillStyle = color;
      g.fillRect(0, row * 8, paletteWidth, 8);
    }
    g.fillStyle = '#ded2c3';
    g.fillRect(paletteWidth, 0, paletteWidth, height);
    paintIris(g, width * .75, height * .5, 49, cfg.eyeColor);
  });
  map.flipY = false;
  material.map = map;
  material.color.set(0xffffff);
  material.vertexColors = true;
  femaleRoughnessMap ||= canvasTexture(512, 256, (g, width, height) => {
    g.fillStyle = '#a8a8a8';
    g.fillRect(0, 0, width, height);
    for (const [row, gray] of [[1, 157], [13, 124], [18, 226], [25, 219], [30, 174]]) {
      g.fillStyle = `rgb(${gray},${gray},${gray})`;
      g.fillRect(0, row * 8, width / 2, 8);
    }
    g.fillStyle = '#666666';
    g.fillRect(width / 2, 0, width, height);
  });
  femaleRoughnessMap.colorSpace = THREE.NoColorSpace;
  femaleRoughnessMap.flipY = false;
  femaleRoughnessMap.userData.shared = true;
  material.roughnessMap = femaleRoughnessMap;
  material.roughness = 1;
}

function finishMaleEyes(mesh, material, eyeColor, shoesColor) {
  // Both male rigs share the same eye geometry. Its material also covers
  // the shoes, so give those vertices a separate sample of the texture.
  let geometry = eyeUvGeometry.get(mesh.geometry);
  if (!geometry) {
    const original = mesh.geometry;
    geometry = original.clone();
    const position = geometry.getAttribute('position');
    const uv = new Float32Array(position.count * 2);
    for (let i = 0; i < position.count; i++) {
      const z = position.getZ(i);
      if (z < .04) {
        uv[i * 2] = uv[i * 2 + 1] = .02;
      } else {
        const x = position.getX(i);
        const center = Math.sign(x) * .001078;
        uv[i * 2] = .5 + (x - center) * 900;
        uv[i * 2 + 1] = .5 + (z - .044672) * 900;
      }
    }
    geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    eyeUvGeometry.set(original, geometry);
  }
  mesh.geometry = geometry;
  material.map = canvasTexture(128, 128, (g, w, h) => {
    g.fillStyle = '#e6d9c9';
    g.fillRect(0, 0, w, h);
    g.fillStyle = shoesColor;
    g.fillRect(0, h - 12, 12, 12);
    paintIris(g, 64, 64, 21, eyeColor);
  });
  material.color.set(0xffffff);
  material.metalness = 0;
  material.roughness = .42;
}

function fitFaceDetails(detail, skin, head, config) {
  const boneIndex = skin?.skeleton?.bones.indexOf(head) ?? -1;
  if (!detail || boneIndex < 0) return;
  const transform = skin.skeleton.boneInverses[boneIndex].clone().multiply(skin.bindMatrix);
  detail.applyMatrix4(transform);
  detail.name = 'Grand face details';
  const skinTone = new THREE.Color(config.skinColor);
  if (detail.getObjectByName('GrandFacialSkin')) {
    const irisTone = new THREE.Color(config.eyeColor);
    detail.traverse(node => {
      if (!node.isMesh) return;
      const tint = source => {
        const material = source.clone();
        if (source.name.startsWith('GrandDermis')) material.color.copy(skinTone);
        if (source.name.startsWith('GrandIris')) material.color.copy(irisTone);
        if (source.name.startsWith('GrandLimbus')) material.color.copy(irisTone).multiplyScalar(.39);
        if (source.name.startsWith('Brow hair')) material.color.set(config.hairColor).multiplyScalar(.74);
        return material;
      };
      node.material = Array.isArray(node.material) ? node.material.map(tint) : tint(node.material);
    });
    head.add(detail);
    mountEyes(detail);
    return detail;
  }
  const lipTone = skinTone.clone().multiplyScalar(.57).lerp(new THREE.Color(0x88505a), .32);
  const eyelidMaterial = new THREE.MeshStandardMaterial({ color: skinTone, roughness: .65, side: THREE.DoubleSide });
  const upperLip = new THREE.MeshStandardMaterial({ color: lipTone, roughness: .67, side: THREE.DoubleSide });
  const lowerLip = upperLip.clone();
  lowerLip.color.lerp(skinTone, .10);
  const iris = canvasTexture(128, 128, (g, w, h) => {
    const sclera = g.createRadialGradient(w / 2, h / 2, 10, w / 2, h / 2, 50);
    sclera.addColorStop(0, '#eeebe5');
    sclera.addColorStop(1, '#b7a19a');
    g.fillStyle = sclera;
    g.fillRect(0, 0, w, h);
    paintIris(g, w / 2, h / 2, 13, config.eyeColor);
  });
  iris.flipY = false;
  const eyeMaterial = new THREE.MeshStandardMaterial({ map: iris, roughness: .31, side: THREE.DoubleSide });
  detail.traverse(node => {
    if (!node.isMesh) return;
    node.material = node.name.includes('UpperLip') ? upperLip
      : node.name.includes('LowerLip') ? lowerLip
      : node.name.startsWith('GrandEye') ? eyeMaterial : eyelidMaterial;
  });
  head.add(detail);
  return detail;
}

function mountEyes(detail) {
  detail.updateWorldMatrix(true, true);
  for (const side of ['Left', 'Right']) {
    const eye = detail.getObjectByName(`GrandEye${side}`);
    const iris = detail.getObjectByName(`GrandIris${side}`);
    if (!eye?.isMesh || !iris) continue;
    eye.geometry.computeBoundingBox();
    const center = eye.geometry.boundingBox.getCenter(new THREE.Vector3());
    const pivot = new THREE.Group();
    pivot.name = `GrandGaze${side}`;
    pivot.position.copy(detail.worldToLocal(eye.localToWorld(center)));
    detail.add(pivot);
    pivot.attach(eye);
    pivot.attach(iris);
  }
}

function playAvatarFace(animator, detail, female) {
  if (!detail) return;
  const tracks = [];
  detail.traverse(node => {
    if (node.morphTargetDictionary?.Blink !== undefined) {
      tracks.push(new THREE.NumberKeyframeTrack(
        node.name + '.morphTargetInfluences[Blink]',
        [0, 2.18, 2.25, 2.29, 2.41, 5.93, 6, 6.04, 6.18, 8.6],
        [0, 0, 1, .96, 0, 0, .89, .83, 0, 0],
      ));
    }
    if (!node.name.startsWith('GrandGaze')) return;
    const sideAxis = new THREE.Vector3(female ? 0 : 1, female ? 1 : 0, 0);
    const upAxis = new THREE.Vector3(0, 0, 1);
    const values = [[0, 0], [0, 0], [.048, -.021], [.048, -.021], [-.030, .014], [-.030, .014], [0, 0], [0, 0]]
      .flatMap(([yaw, pitch]) => new THREE.Quaternion().setFromAxisAngle(upAxis, yaw)
        .multiply(new THREE.Quaternion().setFromAxisAngle(sideAxis, pitch)).toArray());
    tracks.push(new THREE.QuaternionKeyframeTrack(
      node.name + '.quaternion', [0, .96, 1.07, 2.21, 2.35, 4.58, 4.70, 8.6], values,
    ));
  });
  if (!tracks.length) return;
  const action = animator.mixer.clipAction(new THREE.AnimationClip('Face', 8.6, tracks));
  action.time = Math.random() * 2;
  action.play();
}

export async function loadCustomAvatar(raw = {}) {
  const cfg = {
    gender: raw.gender === 'male' ? 'male' : 'female',
    outfit: AVATAR_OPTIONS.outfits.includes(raw.outfit) ? raw.outfit : 'casual',
    hairStyle: AVATAR_OPTIONS.hairStyles.includes(raw.hairStyle) ? raw.hairStyle : 'default',
    skinColor: raw.skinColor || '#e5a65d',
    hairColor: raw.hairColor || '#3b2417',
    eyeColor: raw.eyeColor || '#2c5f8a',
    clothingColor: raw.clothingColor || '#e03c6e',
    pantsColor: raw.pantsColor || '#1b2238',
    shoesColor: raw.shoesColor || '#e03c6e',
    glasses: AVATAR_OPTIONS.glasses.includes(raw.glasses) ? raw.glasses : 'none',
    jewelry: AVATAR_OPTIONS.jewelry.includes(raw.jewelry) ? raw.jewelry : 'none',
  };

  const assetName = cfg.gender === 'male'
    ? (cfg.outfit === 'longsleeve' || cfg.outfit === 'hoodie' || cfg.outfit === 'jacket' ? 'avatar_male_long' : 'avatar_male')
    : 'avatar';
  const body = assetName === 'avatar' ? 'female' : assetName.slice('avatar_'.length);

  const [root, faceDetails, grandParts, hands] = await Promise.all([
    model('grand_body_' + body, { height: 1.7 }).catch(() => model(assetName, { height: 1.7 })),
    model(`grand_anatomical_head_${cfg.gender}`).catch(() => model(`grand_face_${cfg.gender}`).catch(() => null)),
    model(`grand_avatar_${cfg.gender}`).catch(() => null),
    model(`grand_anatomical_hands_${cfg.gender}`).catch(() => null),
  ]);
  const meshes = {};
  const originalMeshes = new Map();
  const female = cfg.gender === 'female';

  root.traverse(o => {
    if (!o.isMesh || !o.material) return;
    if (o.isSkinnedMesh) originalMeshes.set(o, o.geometry);
    o.geometry = smoothAvatarGeometry(o.geometry);
    o.material = Array.isArray(o.material) ? o.material.map(m => m.clone()) : o.material.clone();
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    for (const m of mats) {
      m.metalness = 0;
      m.roughness = Math.max(0.42, m.roughness ?? 0.6);
      const n = (m.name || '').toLowerCase();
      if (n === 'skin') {
        meshes.skin = o;
        if (!skinGeometry.has(o.geometry)) {
          const shaped = o.geometry.clone();
          shapeSkin(shaped, false);
          skinGeometry.set(o.geometry, shaped);
        }
        o.geometry = skinGeometry.get(o.geometry);
        m.vertexColors = true;
        m.color.set(cfg.skinColor);
        m.metalness = 0;
        m.roughness = .65;
      }
      else if (n === 'hair') { m.color.set(cfg.hairColor); m.roughness = .66; }
      else if (n === 'eyes') {
        meshes.shoes = o;
        finishMaleEyes(o, m, cfg.eyeColor, cfg.shoesColor);
      }
      else if (n === 'shirt') {
        meshes.shirt = o;
        m.color.set(cfg.clothingColor);
        m.roughness = .89;
        if (cfg.outfit === 'cyber') { m.emissive?.set(cfg.clothingColor); m.emissiveIntensity = 0.28; }
      }
      else if (n === 'pants') { m.color.set(cfg.pantsColor); m.roughness = .86; }
      else if (n === 'shoes') m.color.set(cfg.shoesColor);
      else if (female && m.map) {
        meshes.skin = o;
        finishFemaleFace(o, m, cfg);
      }
    }
  });

  const head = root.getObjectByName('Head');
  let face;
  let fitted = false;
  if (head) {
    face = fitFaceDetails(faceDetails, meshes.skin, head, cfg);
    fitted = fitGrandAvatar(grandParts, meshes, head, cfg, hands);
    if (fitted) {
      const hasEyes = !!face?.getObjectByName('GrandEyeLeft');
      const anatomy = !!face?.getObjectByName('GrandFacialSkin');
      if (anatomy) fitGrandNeck(face, meshes.skin, head, female);
      for (const [mesh, source] of originalMeshes) trimGrandAvatar(mesh, female, source, hasEyes, anatomy);
    } else {
      if (face?.getObjectByName('GrandFacialSkin')) face.visible = false;
      else face?.traverse(node => { if (node.name.startsWith('GrandEye')) node.visible = false; });
    }
    const scaleNorm = head.getWorldScale(new THREE.Vector3()).y || 1;
    const k = 1 / scaleNorm;
    const hairStyle = fitted && ['short', 'long', 'ponytail', 'afro'].includes(cfg.hairStyle)
      ? 'default' : cfg.hairStyle;
    attachHairAndHeadGear(head, { ...cfg, hairStyle }, k);
  }
  attachBodyAccessories(root, cfg, fitted);

  for (const side of ['Left', 'Right']) {
    const arm = avatarArm(root, side);
    if (arm) poseAvatarFingers(arm, RELAXED_GRIP);
  }
  const animator = new Animator(root);
  animator.play('Idle', { fade: 0 });
  playAvatarFace(animator, root, female);
  animator.update(0.02);
  return { root, animator, cfg };
}

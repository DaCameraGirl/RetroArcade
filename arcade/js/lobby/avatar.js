import * as THREE from 'three';

export const AVATAR_OPTIONS = {
  genders: ['male', 'female'],
  bodyTypes: ['normal', 'athletic', 'tall', 'chibi'],
  hairStyles: ['short', 'long', 'ponytail', 'afro', 'cap', 'none'],
  skinColors: ['#fde2c4', '#f5cba7', '#e5a65d', '#c68642', '#8d5524', '#5c3818'],
  hairColors: ['#211510', '#5a3825', '#c88a38', '#d94838', '#e8e0d0', '#3ff6ff', '#ff4fd8'],
  clothingColors: ['#2a4bd7', '#e03c6e', '#22b573', '#ff9f43', '#8b48e8', '#1f2937', '#f4f4f6'],
  pantsColors: ['#1b2238', '#2c3e50', '#3b2820', '#111827', '#4a5568', '#6b21a8'],
};

const mat = (color, roughness = 0.55, metalness = 0.05) =>
  new THREE.MeshStandardMaterial({ color, roughness, metalness });

// Articulated procedural 3D human avatar inspired by GLB_FACTORY's avatarBuilder.ts
export function buildCustomAvatar(raw = {}) {
  const cfg = {
    gender: raw.gender === 'female' ? 'female' : 'male',
    bodyType: AVATAR_OPTIONS.bodyTypes.includes(raw.bodyType) ? raw.bodyType : 'normal',
    hairStyle: AVATAR_OPTIONS.hairStyles.includes(raw.hairStyle) ? raw.hairStyle : 'short',
    skinColor: raw.skinColor || '#e5a65d',
    hairColor: raw.hairColor || '#211510',
    clothingColor: raw.clothingColor || '#2a4bd7',
    pantsColor: raw.pantsColor || '#1b2238',
  };

  const root = new THREE.Group();
  root.name = 'custom-avatar';

  const skin = mat(cfg.skinColor, 0.58);
  const hair = mat(cfg.hairColor, 0.72);
  const shirt = mat(cfg.clothingColor, 0.52);
  const pants = mat(cfg.pantsColor, 0.65);
  const shoe = mat('#f2f4f8', 0.4, 0.1);
  const eyeWhite = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const pupil = new THREE.MeshBasicMaterial({ color: 0x161822 });

  const isFemale = cfg.gender === 'female';
  const bodyScale = cfg.bodyType === 'tall' ? [0.95, 1.12, 0.95]
    : cfg.bodyType === 'athletic' ? [1.12, 1.02, 1.08]
    : cfg.bodyType === 'chibi' ? [1.08, 0.84, 1.08]
    : [1, 1, 1];

  const rigRoot = new THREE.Group();
  rigRoot.scale.set(...bodyScale);
  root.add(rigRoot);

  // Pelvis / Hips
  const pelvis = new THREE.Mesh(
    new THREE.BoxGeometry(isFemale ? 0.34 : 0.32, 0.14, 0.22),
    pants
  );
  pelvis.position.y = 0.78;
  pelvis.castShadow = true;
  rigRoot.add(pelvis);

  // Torso pivot
  const torsoPivot = new THREE.Group();
  torsoPivot.position.y = 0.84;
  rigRoot.add(torsoPivot);

  const shoulderW = isFemale ? 0.36 : (cfg.bodyType === 'athletic' ? 0.46 : 0.42);
  const chest = new THREE.Mesh(
    new THREE.CylinderGeometry(shoulderW * 0.5, isFemale ? 0.15 : 0.18, 0.48, 12),
    shirt
  );
  chest.scale.set(1, 1, 0.62);
  chest.position.y = 0.25;
  chest.castShadow = true;
  torsoPivot.add(chest);

  // Neck & Head
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.1, 10), skin);
  neck.position.y = 0.52;
  torsoPivot.add(neck);

  const headPivot = new THREE.Group();
  headPivot.position.y = 0.68;
  torsoPivot.add(headPivot);

  const headSize = cfg.bodyType === 'chibi' ? 0.22 : 0.175;
  const head = new THREE.Mesh(new THREE.SphereGeometry(headSize, 18, 14), skin);
  head.scale.set(0.95, 1.08, 0.98);
  head.castShadow = true;
  headPivot.add(head);

  // Face details (facing +Z in local avatar space)
  for (const sx of [-1, 1]) {
    const ew = new THREE.Mesh(new THREE.SphereGeometry(0.032, 10, 8), eyeWhite);
    ew.scale.z = 0.55;
    ew.position.set(sx * 0.062, 0.02, headSize * 0.88);
    headPivot.add(ew);

    const ep = new THREE.Mesh(new THREE.SphereGeometry(0.017, 8, 6), pupil);
    ep.position.set(sx * 0.062, 0.02, headSize * 0.95);
    headPivot.add(ep);

    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.012, 0.015), hair);
    brow.position.set(sx * 0.062, 0.065, headSize * 0.9);
    if (isFemale) brow.rotation.z = sx * -0.1;
    headPivot.add(brow);
  }
  const smile = new THREE.Mesh(new THREE.TorusGeometry(0.032, 0.008, 6, 12, Math.PI), mat('#7a3228'));
  smile.rotation.z = Math.PI;
  smile.position.set(0, -0.045, headSize * 0.92);
  headPivot.add(smile);

  // Hairstyles
  const hairGroup = new THREE.Group();
  headPivot.add(hairGroup);
  if (cfg.hairStyle === 'short') {
    const cap = new THREE.Mesh(new THREE.SphereGeometry(headSize * 1.05, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.58), hair);
    cap.position.y = 0.02;
    hairGroup.add(cap);
    const front = new THREE.Mesh(new THREE.BoxGeometry(headSize * 1.4, 0.05, 0.08), hair);
    front.position.set(0, headSize * 0.65, headSize * 0.55);
    hairGroup.add(front);
  } else if (cfg.hairStyle === 'long') {
    const cap = new THREE.Mesh(new THREE.SphereGeometry(headSize * 1.07, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.62), hair);
    cap.position.y = 0.02;
    hairGroup.add(cap);
    const back = new THREE.Mesh(new THREE.CylinderGeometry(headSize * 0.95, headSize * 1.12, 0.38, 12, 1, false, Math.PI * 0.55, Math.PI * 0.9), hair);
    back.position.set(0, -0.12, -0.02);
    hairGroup.add(back);
    for (const sx of [-1, 1]) {
      const side = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.035, 0.34, 8), hair);
      side.position.set(sx * headSize * 0.92, -0.1, 0.04);
      hairGroup.add(side);
    }
  } else if (cfg.hairStyle === 'ponytail') {
    const cap = new THREE.Mesh(new THREE.SphereGeometry(headSize * 1.05, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.58), hair);
    cap.position.y = 0.02;
    hairGroup.add(cap);
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.32, 10), hair);
    tail.rotation.x = Math.PI * 0.78;
    tail.position.set(0, 0.02, -headSize * 1.15);
    hairGroup.add(tail);
  } else if (cfg.hairStyle === 'afro') {
    const puff = new THREE.Mesh(new THREE.SphereGeometry(headSize * 1.42, 18, 14), hair);
    puff.position.set(0, 0.06, -0.02);
    hairGroup.add(puff);
  } else if (cfg.hairStyle === 'cap') {
    const dome = new THREE.Mesh(new THREE.SphereGeometry(headSize * 1.08, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.52), mat('#e63946', 0.45));
    dome.position.y = 0.03;
    hairGroup.add(dome);
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(headSize * 1.1, headSize * 1.1, 0.025, 14, 1, false, -Math.PI * 0.35, Math.PI * 0.7), mat('#c1121f', 0.45));
    brim.position.set(0, 0.05, 0.07);
    hairGroup.add(brim);
  }

  // Arms
  const makeArm = (sx) => {
    const pivot = new THREE.Group();
    pivot.position.set(sx * (shoulderW * 0.5 + 0.06), 0.44, 0);
    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.052, 0.18, 10), shirt);
    sleeve.position.y = -0.07;
    pivot.add(sleeve);
    const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.04, 0.28, 10), skin);
    forearm.position.y = -0.28;
    pivot.add(forearm);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.048, 10, 8), skin);
    hand.position.y = -0.44;
    pivot.add(hand);
    torsoPivot.add(pivot);
    return pivot;
  };
  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);

  // Legs
  const makeLeg = (sx) => {
    const pivot = new THREE.Group();
    pivot.position.set(sx * 0.1, 0.74, 0);
    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.062, 0.36, 10), pants);
    thigh.position.y = -0.18;
    pivot.add(thigh);
    const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.05, 0.34, 10), pants);
    shin.position.y = -0.5;
    pivot.add(shin);
    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.08, 0.2), shoe);
    boot.position.set(0, -0.7, 0.04);
    pivot.add(boot);
    rigRoot.add(pivot);
    return pivot;
  };
  const leftLeg = makeLeg(-1);
  const rightLeg = makeLeg(1);

  // Scale to ~1.7m height
  const box = new THREE.Box3().setFromObject(root);
  const h = box.getSize(new THREE.Vector3()).y || 1.7;
  root.scale.setScalar(1.7 / h);
  const b2 = new THREE.Box3().setFromObject(root);
  root.position.y = -b2.min.y;

  let animName = 'Idle', clock = 0;
  root.userData.updateAnim = (dt, mode, speed = 1) => {
    animName = mode;
    clock += dt * speed;
    if (mode === 'Idle') {
      const breathe = Math.sin(clock * 2.2) * 0.025;
      torsoPivot.position.y = 0.84 + breathe * 0.35;
      leftArm.rotation.x = Math.sin(clock * 2) * 0.04;
      rightArm.rotation.x = -Math.sin(clock * 2) * 0.04;
      leftArm.rotation.z = 0.08;
      rightArm.rotation.z = -0.08;
      leftLeg.rotation.x = 0;
      rightLeg.rotation.x = 0;
      headPivot.rotation.y = Math.sin(clock * 0.8) * 0.08;
    } else {
      const freq = mode === 'Running' ? 12 : 7.5;
      const amp = mode === 'Running' ? 0.78 : 0.48;
      const s = Math.sin(clock * freq);
      leftLeg.rotation.x = s * amp;
      rightLeg.rotation.x = -s * amp;
      leftArm.rotation.x = -s * amp * 0.85;
      rightArm.rotation.x = s * amp * 0.85;
      leftArm.rotation.z = 0.1;
      rightArm.rotation.z = -0.1;
      torsoPivot.position.y = 0.84 + Math.abs(Math.cos(clock * freq)) * (mode === 'Running' ? 0.06 : 0.025);
      torsoPivot.rotation.x = mode === 'Running' ? 0.14 : 0.05;
      headPivot.rotation.y = 0;
    }
  };
  root.userData.getAnim = () => animName;
  return root;
}

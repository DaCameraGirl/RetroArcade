import * as THREE from 'three';
import { model, Animator } from '../core/assets.js';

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

function attachFace(head, cfg, k) {
  const hr = 0.11 * k;
  const face = new THREE.Group();
  face.name = 'avatar-face';

  const skinMat = new THREE.MeshStandardMaterial({ color: cfg.skinColor, roughness: 0.62 });
  const eyeWhiteMat = new THREE.MeshStandardMaterial({ color: 0xfafcff, roughness: 0.25 });
  const irisMat = new THREE.MeshStandardMaterial({ color: cfg.eyeColor, roughness: 0.2 });
  const pupilMat = new THREE.MeshBasicMaterial({ color: 0x0b0d14 });
  const shineMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const browMat = new THREE.MeshStandardMaterial({ color: cfg.hairColor, roughness: 0.65 });
  const lipColor = cfg.gender === 'female' ? 0xd96b7e : 0xb8665e;
  const mouthMat = new THREE.MeshStandardMaterial({ color: lipColor, roughness: 0.45 });
  const blushMat = new THREE.MeshBasicMaterial({ color: 0xff7b9c, transparent: true, opacity: cfg.gender === 'female' ? 0.34 : 0.16 });

  const eyeY = hr * 0.14;
  const eyeZ = hr * 0.86;
  const eyeSpacing = hr * 0.36;
  const lids = [];
  const brows = [];

  for (const sx of [-1, 1]) {
    const eyeGroup = new THREE.Group();
    eyeGroup.position.set(sx * eyeSpacing, eyeY, eyeZ);

    const sclera = new THREE.Mesh(new THREE.SphereGeometry(hr * 0.16, 12, 10), eyeWhiteMat);
    sclera.scale.set(1.05, 0.92, 0.55);
    eyeGroup.add(sclera);

    const iris = new THREE.Mesh(new THREE.SphereGeometry(hr * 0.105, 10, 8), irisMat);
    iris.scale.set(1, 1, 0.45);
    iris.position.set(0, 0, hr * 0.055);
    eyeGroup.add(iris);

    const pupil = new THREE.Mesh(new THREE.SphereGeometry(hr * 0.058, 8, 8), pupilMat);
    pupil.scale.set(1, 1, 0.45);
    pupil.position.set(0, 0, hr * 0.078);
    eyeGroup.add(pupil);

    const shine = new THREE.Mesh(new THREE.SphereGeometry(hr * 0.028, 6, 6), shineMat);
    shine.position.set(hr * 0.035, hr * 0.035, hr * 0.095);
    eyeGroup.add(shine);

    // Upper eyelid for natural blinking
    const lid = new THREE.Mesh(
      new THREE.SphereGeometry(hr * 0.175, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.52),
      skinMat
    );
    lid.scale.set(1.08, 0.95, 0.62);
    lid.rotation.x = -Math.PI * 0.42;
    eyeGroup.add(lid);
    lids.push(lid);

    // Eyelash accent for female avatar
    if (cfg.gender === 'female') {
      const lash = new THREE.Mesh(
        new THREE.BoxGeometry(hr * 0.28, hr * 0.032, hr * 0.08),
        new THREE.MeshBasicMaterial({ color: 0x16141c })
      );
      lash.position.set(sx * hr * 0.02, hr * 0.11, hr * 0.05);
      lash.rotation.z = sx * -0.14;
      eyeGroup.add(lash);
    }

    // Expressive eyebrow
    const brow = new THREE.Mesh(new THREE.BoxGeometry(hr * 0.28, hr * 0.048, hr * 0.06), browMat);
    brow.position.set(sx * eyeSpacing, eyeY + hr * 0.23, eyeZ + hr * 0.04);
    brow.rotation.z = sx * (cfg.gender === 'female' ? -0.1 : -0.06);
    face.add(brow);
    brows.push({ mesh: brow, side: sx, baseY: brow.position.y, baseRot: brow.rotation.z });

    // Cheek blush
    const blush = new THREE.Mesh(new THREE.CircleGeometry(hr * 0.13, 10), blushMat);
    blush.position.set(sx * hr * 0.48, eyeY - hr * 0.22, eyeZ - hr * 0.03);
    blush.rotation.y = sx * 0.28;
    face.add(blush);

    face.add(eyeGroup);
  }

  // Subtle nose
  const nose = new THREE.Mesh(new THREE.ConeGeometry(hr * 0.08, hr * 0.18, 6), skinMat);
  nose.rotation.x = Math.PI * 0.42;
  nose.position.set(0, eyeY - hr * 0.16, eyeZ + hr * 0.07);
  face.add(nose);

  // Expressive smiling mouth
  const mouth = new THREE.Mesh(new THREE.TorusGeometry(hr * 0.15, hr * 0.034, 6, 12, Math.PI * 0.85), mouthMat);
  mouth.rotation.z = Math.PI + Math.PI * 0.075;
  mouth.position.set(0, eyeY - hr * 0.34, eyeZ - hr * 0.01);
  face.add(mouth);

  head.add(face);

  let blinkTimer = 1.6 + Math.random() * 2.2;
  let blinkPhase = 0;
  let exprClock = 0;

  return {
    update(dt, animName = 'Idle') {
      exprClock += dt;
      blinkTimer -= dt;
      if (blinkTimer <= 0) {
        blinkPhase += dt * 11;
        if (blinkPhase >= Math.PI) {
          blinkPhase = 0;
          blinkTimer = 2.6 + Math.random() * 2.4;
        }
      }
      const blink = Math.sin(blinkPhase);
      for (const lid of lids) {
        lid.rotation.x = -Math.PI * 0.42 + blink * 0.95;
      }

      const n = (animName || '').toLowerCase();
      const running = n.includes('run');
      const walking = n.includes('walk');
      // Subtle happy/focused expression modulation
      for (const b of brows) {
        b.mesh.position.y = b.baseY + (running ? -hr * 0.025 : Math.sin(exprClock * 1.8) * hr * 0.012);
        b.mesh.rotation.z = b.baseRot + (running ? b.side * 0.14 : 0);
      }
      mouth.scale.set(
        running ? 1.15 : 1.0 + Math.sin(exprClock * 2.0) * 0.04,
        running ? 1.35 : (walking ? 1.1 : 1.0),
        1
      );
    },
  };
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
    addCrown(1.05);
    // Parted front bangs + side locks framing the face
    for (const sx of [-1, 1]) {
      const bang = new THREE.Mesh(new THREE.SphereGeometry(hr * 0.42, 10, 8), hairMat);
      bang.scale.set(0.95, 0.55, 0.72);
      bang.position.set(sx * hr * 0.44, hr * 0.72, hr * 0.58);
      acc.add(bang);

      const sideLock = new THREE.Mesh(new THREE.CapsuleGeometry(hr * 0.24, hr * 1.15, 4, 8), hairMat);
      sideLock.position.set(sx * hr * 0.86, -hr * 0.18, hr * 0.08);
      sideLock.rotation.z = sx * 0.08;
      acc.add(sideLock);
    }
    // Flowing layered back hair
    const backTop = new THREE.Mesh(new THREE.SphereGeometry(hr * 0.98, 12, 10), hairMat);
    backTop.scale.set(1.02, 1.25, 0.72);
    backTop.position.set(0, hr * 0.05, -hr * 0.52);
    acc.add(backTop);

    const backFlow = new THREE.Mesh(new THREE.ConeGeometry(hr * 0.92, hr * 2.0, 12), hairMat);
    backFlow.scale.set(1.08, 1, 0.56);
    backFlow.rotation.x = Math.PI;
    backFlow.position.set(0, -hr * 0.88, -hr * 0.58);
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

function attachBodyAccessories(root, cfg) {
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

  if (torso && (cfg.outfit === 'hoodie' || cfg.outfit === 'jacket' || cfg.outfit === 'cyber')) {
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
        const lapel = new THREE.Mesh(new THREE.BoxGeometry(0.055 * k, 0.22 * k, 0.04 * k), lapelMat);
        lapel.position.set(sx * 0.075 * k, 0.02 * k, 0.11 * k);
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

  const lHand = root.getObjectByName('LeftHand')
    || root.getObjectByName('MiddleHand.L')
    || root.getObjectByName('LeftForeArm')
    || root.getObjectByName('LowerArm.L');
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

  for (const footName of ['LeftFoot', 'RightFoot', 'Foot.L', 'Foot.R']) {
    const foot = root.getObjectByName(footName);
    if (!foot) continue;
    const scaleNorm = foot.getWorldScale(new THREE.Vector3()).y || 1;
    const k = 1 / scaleNorm;
    const shoeMat = new THREE.MeshStandardMaterial({
      color: cfg.shoesColor,
      emissive: cfg.shoesColor === '#3ff6ff' ? 0x165e70 : 0x000000,
      roughness: 0.38,
    });
    const sole = new THREE.Mesh(new THREE.BoxGeometry(0.095 * k, 0.042 * k, 0.19 * k), shoeMat);
    sole.position.set(0, -0.025 * k, 0.025 * k);
    foot.add(sole);
  }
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

  const root = await model(assetName, { height: 1.7 });

  root.traverse(o => {
    if (!o.isMesh || !o.material) return;
    o.material = Array.isArray(o.material) ? o.material.map(m => m.clone()) : o.material.clone();
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    for (const m of mats) {
      m.roughness = Math.max(0.42, m.roughness ?? 0.6);
      const n = (m.name || '').toLowerCase();
      if (n === 'skin') m.color.set(cfg.skinColor);
      else if (n === 'hair') m.color.set(cfg.hairColor);
      else if (n === 'eyes') m.color.set(cfg.eyeColor);
      else if (n === 'shirt') {
        m.color.set(cfg.clothingColor);
        if (cfg.outfit === 'cyber') { m.emissive?.set(cfg.clothingColor); m.emissiveIntensity = 0.28; }
      }
      else if (n === 'pants') m.color.set(cfg.pantsColor);
      else if (n === 'shoes') m.color.set(cfg.shoesColor);
      else if (cfg.gender === 'female') {
        m.color.set('#ffffff').lerp(new THREE.Color(cfg.clothingColor), 0.24);
      }
    }
  });

  const head = root.getObjectByName('Head');
  if (head) {
    const scaleNorm = head.getWorldScale(new THREE.Vector3()).y || 1;
    const k = 1 / scaleNorm;
    root.userData.faceRig = attachFace(head, cfg, k);
    attachHairAndHeadGear(head, cfg, k);
  }
  attachBodyAccessories(root, cfg);

  const animator = new Animator(root);
  animator.play('Idle', { fade: 0 });
  animator.update(0.02);
  return { root, animator, cfg };
}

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

function attachAccessories(root, cfg) {
  const head = root.getObjectByName('Head');
  const neck = root.getObjectByName('Neck') || root.getObjectByName('Spine2') || root.getObjectByName('Torso');
  const hips = root.getObjectByName('Hips');
  const isMale = cfg.gender === 'male';
  const s = isMale ? 0.01 : 0.01; // scale factor check via bounding box of head

  // Measure head bone world position relative to root to size accessories accurately
  if (head) {
    const hairMat = new THREE.MeshStandardMaterial({ color: cfg.hairColor, roughness: .7 });
    const acc = new THREE.Group();
    acc.name = 'avatar-head-acc';
    // Female avatar.glb is ~1.7m in root space while internal armature may be scaled 100x (cm) or 1x (m)
    const scaleNorm = head.getWorldScale(new THREE.Vector3()).y || 1;
    const k = 1 / scaleNorm;
    const hr = 0.11 * k;

    if (cfg.hairStyle === 'long') {
      const back = new THREE.Mesh(new THREE.CylinderGeometry(hr * 0.9, hr * 1.1, hr * 2.5, 10), hairMat);
      back.position.set(0, -hr * 0.5, -hr * 0.55);
      acc.add(back);
    } else if (cfg.hairStyle === 'ponytail') {
      const tail = new THREE.Mesh(new THREE.ConeGeometry(hr * 0.45, hr * 2.0, 8), hairMat);
      tail.rotation.x = Math.PI * 0.78;
      tail.position.set(0, hr * 0.15, -hr * 1.15);
      acc.add(tail);
    } else if (cfg.hairStyle === 'afro') {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(hr * 1.35, 14, 10), hairMat);
      puff.position.set(0, hr * 0.55, -hr * 0.05);
      acc.add(puff);
    } else if (cfg.hairStyle === 'cap') {
      const capMat = new THREE.MeshStandardMaterial({ color: cfg.clothingColor, roughness: .45 });
      const dome = new THREE.Mesh(new THREE.SphereGeometry(hr * 1.08, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.52), capMat);
      dome.position.set(0, hr * 0.45, 0);
      acc.add(dome);
      const brim = new THREE.Mesh(new THREE.BoxGeometry(hr * 1.5, hr * 0.16, hr * 0.9), capMat);
      brim.position.set(0, hr * 0.48, hr * 0.85);
      acc.add(brim);
    } else if (cfg.hairStyle === 'beanie') {
      const beanieMat = new THREE.MeshStandardMaterial({ color: cfg.clothingColor, roughness: .75 });
      const dome = new THREE.Mesh(new THREE.SphereGeometry(hr * 1.1, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.56), beanieMat);
      dome.position.set(0, hr * 0.42, 0);
      acc.add(dome);
      const cuff = new THREE.Mesh(new THREE.TorusGeometry(hr * 1.04, hr * 0.14, 8, 16), new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: .8 }));
      cuff.rotation.x = Math.PI / 2;
      cuff.position.set(0, hr * 0.42, 0);
      acc.add(cuff);
    } else if (cfg.hairStyle === 'headphones') {
      const band = new THREE.Mesh(new THREE.TorusGeometry(hr * 1.12, hr * 0.09, 8, 16, Math.PI), new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: .6, roughness: .25 }));
      band.position.set(0, hr * 0.45, 0);
      acc.add(band);
      for (const sx of [-1, 1]) {
        const cup = new THREE.Mesh(new THREE.CylinderGeometry(hr * 0.34, hr * 0.34, hr * 0.18, 12), new THREE.MeshStandardMaterial({ color: 0x3ff6ff, emissive: 0x186088, roughness: .3 }));
        cup.rotation.z = Math.PI / 2;
        cup.position.set(sx * hr * 1.12, hr * 0.15, 0);
        acc.add(cup);
      }
    } else if (cfg.hairStyle === 'halo') {
      const halo = new THREE.Mesh(new THREE.TorusGeometry(hr * 0.95, hr * 0.08, 8, 20), new THREE.MeshBasicMaterial({ color: 0x3ff6ff, toneMapped: false }));
      halo.rotation.x = Math.PI / 2;
      halo.position.set(0, hr * 1.35, 0);
      acc.add(halo);
    } else if (cfg.hairStyle === 'crown') {
      const crown = new THREE.Mesh(
        new THREE.CylinderGeometry(hr * 0.95, hr * 0.8, hr * 0.55, 6),
        new THREE.MeshStandardMaterial({ color: 0xffd24c, emissive: 0x604000, metalness: .9, roughness: .2 })
      );
      crown.position.set(0, hr * 0.95, 0);
      acc.add(crown);
    }

    if (cfg.glasses === 'vr' || cfg.glasses === 'shutter') {
      const visorColor = cfg.glasses === 'vr' ? 0x3ff6ff : 0xff4fd8;
      const visor = new THREE.Mesh(
        new THREE.BoxGeometry(hr * 1.65, hr * 0.45, hr * 0.35),
        new THREE.MeshBasicMaterial({ color: visorColor, toneMapped: false })
      );
      visor.position.set(0, hr * 0.25, hr * 0.98);
      acc.add(visor);
    } else if (cfg.glasses === 'shades' || cfg.glasses === 'round') {
      const frameMat = new THREE.MeshStandardMaterial({ color: 0x181822, metalness: .6, roughness: .2 });
      const lensMat = cfg.glasses === 'shades'
        ? new THREE.MeshPhysicalMaterial({ color: 0x101824, metalness: .8, roughness: .1 })
        : new THREE.MeshPhysicalMaterial({ color: 0x99e6ff, transparent: true, opacity: .45, roughness: .1 });
      for (const sx of [-1, 1]) {
        const lens = new THREE.Mesh(
          cfg.glasses === 'shades' ? new THREE.BoxGeometry(hr * 0.58, hr * 0.34, hr * 0.1) : new THREE.CylinderGeometry(hr * 0.28, hr * 0.28, hr * 0.08, 12),
          lensMat
        );
        if (cfg.glasses === 'round') lens.rotation.x = Math.PI / 2;
        lens.position.set(sx * hr * 0.42, hr * 0.25, hr * 0.96);
        acc.add(lens);
      }
      const bridge = new THREE.Mesh(new THREE.BoxGeometry(hr * 0.3, hr * 0.08, hr * 0.08), frameMat);
      bridge.position.set(0, hr * 0.28, hr * 0.96);
      acc.add(bridge);
    }

    if (cfg.jewelry === 'earrings') {
      const gold = new THREE.MeshStandardMaterial({ color: 0xffd24c, metalness: .9, roughness: .2 });
      for (const sx of [-1, 1]) {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(hr * 0.18, hr * 0.04, 6, 12), gold);
        ring.rotation.y = Math.PI / 2;
        ring.position.set(sx * hr * 0.98, 0, 0);
        acc.add(ring);
      }
    }
    head.add(acc);
  }

  if (neck && (cfg.jewelry === 'chain' || cfg.jewelry === 'star')) {
    const scaleNorm = neck.getWorldScale(new THREE.Vector3()).y || 1;
    const k = 1 / scaleNorm;
    const gold = new THREE.MeshStandardMaterial({ color: cfg.jewelry === 'star' ? 0x3ff6ff : 0xffd24c, emissive: cfg.jewelry === 'star' ? 0x186088 : 0, metalness: .9, roughness: .2 });
    const chain = new THREE.Mesh(new THREE.TorusGeometry(0.11 * k, 0.015 * k, 6, 16), gold);
    chain.rotation.x = Math.PI / 2 + 0.3;
    chain.position.set(0, 0.04 * k, 0.04 * k);
    neck.add(chain);
    if (cfg.jewelry === 'star') {
      const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.038 * k, 0), new THREE.MeshBasicMaterial({ color: 0xffe448, toneMapped: false }));
      star.position.set(0, -0.02 * k, 0.14 * k);
      neck.add(star);
    }
  }

  const lHand = root.getObjectByName('LeftHand') || root.getObjectByName('LeftForeArm');
  if (lHand && cfg.jewelry === 'watch') {
    const scaleNorm = lHand.getWorldScale(new THREE.Vector3()).y || 1;
    const k = 1 / scaleNorm;
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.045 * k, 0.012 * k, 6, 12), new THREE.MeshStandardMaterial({ color: 0x3ff6ff, emissive: 0x165e70, metalness: .8, roughness: .2 }));
    band.rotation.x = Math.PI / 2;
    lHand.add(band);
  }
  if (hips && cfg.outfit === 'skirt') {
    const scaleNorm = hips.getWorldScale(new THREE.Vector3()).y || 1;
    const k = 1 / scaleNorm;
    const skirt = new THREE.Mesh(
      new THREE.CylinderGeometry(0.15 * k, 0.24 * k, 0.34 * k, 14),
      new THREE.MeshStandardMaterial({ color: cfg.clothingColor, roughness: .6, side: THREE.DoubleSide })
    );
    skirt.position.set(0, -0.06 * k, 0);
    hips.add(skirt);
  }

  for (const footName of ['LeftFoot', 'RightFoot']) {
    const foot = root.getObjectByName(footName);
    if (!foot) continue;
    const scaleNorm = foot.getWorldScale(new THREE.Vector3()).y || 1;
    const k = 1 / scaleNorm;
    const shoeMat = new THREE.MeshStandardMaterial({
      color: cfg.shoesColor,
      emissive: cfg.shoesColor === '#3ff6ff' ? 0x165e70 : 0x000000,
      roughness: .4,
    });
    const sole = new THREE.Mesh(new THREE.BoxGeometry(0.11 * k, 0.06 * k, 0.24 * k), shoeMat);
    sole.position.set(0, -0.02 * k, 0.05 * k);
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
    ? (cfg.outfit === 'longsleeve' ? 'avatar_male_long' : 'avatar_male')
    : 'avatar';

  const root = await model(assetName, { height: 1.7 });

  // Clone materials per-instance and apply custom colors
  root.traverse(o => {
    if (!o.isMesh || !o.material) return;
    o.material = Array.isArray(o.material) ? o.material.map(m => m.clone()) : o.material.clone();
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    for (const m of mats) {
      const n = (m.name || '').toLowerCase();
      if (n === 'skin') m.color.set(cfg.skinColor);
      else if (n === 'hair') m.color.set(cfg.hairColor);
      else if (n === 'eyes') m.color.set(cfg.eyeColor);
      else if (n === 'shirt') { m.color.set(cfg.clothingColor); if (cfg.outfit === 'cyber') { m.emissive?.set(cfg.clothingColor); m.emissiveIntensity = 0.28; } }
      else if (n === 'pants') m.color.set(cfg.pantsColor);
      else if (n === 'shoes') m.color.set(cfg.shoesColor);
      else if (cfg.gender === 'female') {
        // Female avatar.glb uses a single baked texture; subtly tint toward clothing color
        m.color.set('#ffffff').lerp(new THREE.Color(cfg.clothingColor), 0.18);
      }
    }
  });

  attachAccessories(root, cfg);
  const animator = new Animator(root);
  animator.play('Idle', { fade: 0 });
  animator.update(0.02);
  return { root, animator, cfg };
}

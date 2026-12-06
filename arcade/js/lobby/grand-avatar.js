import * as THREE from 'three';

const cutMeshes = new WeakMap();
const cutFallbackMeshes = new WeakMap();
const cutAnatomicalMeshes = new WeakMap();
const weightedMeshes = new WeakMap();

function bindCoordinate(position, i, female) {
  return {
    side: (female ? position.getY(i) : position.getX(i)) * 1000,
    height: position.getZ(i) * 1000,
  };
}

function isReplaced(position, uv, i, female, material, hasEyes, anatomy) {
  const { side, height } = bindCoordinate(position, i, female);
  if (female) {
    const swatch = Math.floor(uv.getY(i) * 32);
    return swatch === 13 || swatch === 30
      || (anatomy && swatch === 1 && height > 44.09 && Math.abs(side) < 6)
      || (hasEyes && (swatch === 9 || (swatch === 8 && height < 49.17)))
      || (swatch === 1 && Math.abs(side) > 17.38 && height > 37);
  }
  const brow = height > 44.88 && height < 45.24 && position.getY(i) < -.00185 && Math.abs(side) < 1.87;
  return (material === 'Hair' && (anatomy || !brow)) || (material === 'Eyes' && (hasEyes || height < 2.1))
    || (anatomy && material === 'Skin' && height > 41.02 && Math.abs(side) < 6)
    || (material === 'Skin' && Math.abs(side) > 19.92 && height > 35);
}

// Remove the original triangles covered by the fitted components.
export function trimGrandAvatar(mesh, female, source, hasEyes, anatomy) {
  const original = mesh.geometry;
  const cache = anatomy ? cutAnatomicalMeshes : hasEyes ? cutMeshes : cutFallbackMeshes;
  if (cache.has(original)) {
    mesh.geometry = cache.get(original);
    return;
  }
  const position = original.getAttribute('position');
  const uv = source.getAttribute('uv');
  const ids = original.index;
  const index = [];
  const count = ids ? ids.count : position.count;
  for (let i = 0; i < count; i += 3) {
    const a = ids ? ids.getX(i) : i;
    const b = ids ? ids.getX(i + 1) : i + 1;
    const c = ids ? ids.getX(i + 2) : i + 2;
    const hidden = [a, b, c].filter(j => isReplaced(position, uv, j, female, mesh.material.name, hasEyes, anatomy));
    if (hidden.length < 2) index.push(a, b, c);
  }
  if (index.length === count) {
    cache.set(original, original);
    return;
  }
  const geometry = original.clone();
  geometry.setIndex(index);
  cache.set(original, geometry);
  mesh.geometry = geometry;
}

function patchSources(geometry, female, part) {
  const position = geometry.getAttribute('position');
  const uv = geometry.getAttribute('uv');
  const points = [];
  const left = part.endsWith('Left');
  for (let i = 0; i < position.count; i++) {
    const { side, height } = bindCoordinate(position, i, female);
    if (part.startsWith('Hand') && ((side > 0) !== left || Math.abs(side) < (female ? 15.5 : 18))) continue;
    if (part.startsWith('Sleeve') && ((side > 0) !== left || Math.abs(side) < 6 || Math.abs(side) > 19)) continue;
    if (part.startsWith('Shoe') && ((side > 0) !== left || height > 3)) continue;
    if (part === 'Neck' && (Math.abs(side) > 2.5 || Math.abs(height - neckSeam(female)) > .60
        || (female && Math.floor(uv.getY(i) * 32) !== 1))) continue;
    if (part.startsWith('Tailoring') && (Math.abs(side) > 5.5 || (female && Math.floor(uv.getY(i) * 32) !== 18))) continue;
    points.push({
      i,
      x: position.getX(i) * 1000,
      y: position.getY(i) * 1000,
      z: position.getZ(i) * 1000,
    });
  }
  return points;
}

function neckSeam(female) {
  return female ? 43.86 : 40.27;
}

function skinPatch(geometry, original, female, part, headIndex = -1) {
  let targets = weightedMeshes.get(original);
  if (!targets) {
    targets = new WeakMap();
    weightedMeshes.set(original, targets);
  }
  if (targets.has(geometry)) return targets.get(geometry);
  const fitted = geometry.clone();
  const points = patchSources(original, female, part);
  const position = fitted.getAttribute('position');
  const oldJoints = original.getAttribute('skinIndex');
  const oldWeights = original.getAttribute('skinWeight');
  const sourceJoints = oldJoints.array;
  const sourceWeights = oldWeights.array;
  const joints = new Uint16Array(position.count * 4);
  const weights = new Float32Array(position.count * 4);
  const garment = part.startsWith('Tailoring');
  const sampleCount = garment ? 8 : 4;
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i) * 1000;
    const y = position.getY(i) * 1000;
    const z = position.getZ(i) * 1000;
    const headWeight = headIndex < 0 ? 0 : THREE.MathUtils.smoothstep(z, neckSeam(female), neckSeam(female) + 1.65);
    if (headWeight === 1 || !points.length) {
      joints[i * 4] = headIndex;
      weights[i * 4] = 1;
      continue;
    }
    const nearby = [];
    for (const point of points) {
      const distance = (x - point.x) ** 2 + (y - point.y) ** 2 + (z - point.z) ** 2;
      if (nearby.length === sampleCount && nearby[sampleCount - 1].distance <= distance) continue;
      const rank = nearby.findIndex(other => distance < other.distance);
      nearby.splice(rank === -1 ? nearby.length : rank, 0, { point, distance });
      if (nearby.length > sampleCount) nearby.pop();
    }
    const influences = new Map();
    for (const { point, distance } of nearby) {
      const factor = 1 / ((garment ? .24 : .05) + distance);
      for (let k = 0; k < 4; k++) {
        const source = point.i * 4 + k;
        const joint = sourceJoints[source];
        influences.set(joint, (influences.get(joint) || 0) + factor * sourceWeights[source]);
      }
    }
    if (headWeight > 0) {
      const total = [...influences.values()].reduce((sum, value) => sum + value, 0);
      influences.set(headIndex, (influences.get(headIndex) || 0) + total * headWeight / (1 - headWeight));
    }
    const strongest = [...influences].sort((a, b) => b[1] - a[1]).slice(0, 4);
    const total = strongest.reduce((sum, [, value]) => sum + value, 0);
    for (let k = 0; k < strongest.length; k++) {
      joints[i * 4 + k] = strongest[k][0];
      weights[i * 4 + k] = strongest[k][1] / total;
    }
  }
  fitted.setAttribute('skinIndex', new THREE.BufferAttribute(joints, 4));
  fitted.setAttribute('skinWeight', new THREE.BufferAttribute(weights, 4));
  targets.set(geometry, fitted);
  return fitted;
}

function bindComponent(geometry, material, source, name) {
  const mesh = new THREE.SkinnedMesh(geometry, material);
  mesh.name = name;
  mesh.frustumCulled = false;
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.position.copy(source.position);
  mesh.quaternion.copy(source.quaternion);
  mesh.scale.copy(source.scale);
  mesh.bind(source.skeleton, source.bindMatrix);
  mesh.bindMode = source.bindMode;
  source.parent.add(mesh);
  return mesh;
}

export function fitGrandNeck(detail, skin, head, female) {
  const surface = detail?.getObjectByName('GrandFacialSkin');
  if (!surface) return;
  const headIndex = skin.skeleton.bones.indexOf(head);
  const geometry = skinPatch(surface.geometry, skin.geometry, female, 'Neck', headIndex);
  const fitted = bindComponent(geometry, surface.material, skin, surface.name);
  fitted.morphTargetDictionary = { ...surface.morphTargetDictionary };
  fitted.morphTargetInfluences = surface.morphTargetInfluences.slice();
  surface.removeFromParent();
}

function garmentMaterial(material, cfg) {
  const color = value => new THREE.Color(value);
  const shades = {
    Hair: () => color(cfg.hairColor).multiplyScalar(.87),
    HairLight: () => color(cfg.hairColor).lerp(color('#ba9273'), .038),
    HairMid: () => color(cfg.hairColor).lerp(color('#937967'), .019),
    HairDeep: () => color(cfg.hairColor).multiplyScalar(.78),
    HairTie: () => color(cfg.clothingColor).multiplyScalar(.62),
    Skin: () => color(cfg.skinColor),
    Nails: () => color(cfg.skinColor).lerp(color('#dfafa0'), .36),
    ShoeUpper: () => color(cfg.shoesColor),
    ShoeLaces: () => color('#dfded8').lerp(color(cfg.shoesColor), .20),
    ShoeRubber: () => color('#252830'),
    ShoeTrim: () => color(cfg.shoesColor).lerp(color('#414853'), .32),
    ClothTrim: () => color(cfg.clothingColor).multiplyScalar(.42),
    ClothThread: () => color(cfg.clothingColor).lerp(color('#e3e5df'), .21),
    ClothHardware: () => color('#9a9fa4'),
    ClothBody: () => color(cfg.clothingColor),
    ClothUndershirt: () => color('#ded9cf'),
  };
  const fitted = material.clone();
  const shade = shades[material.name.replace(/\.\d{3}$/, '')];
  if (shade) fitted.color.copy(shade());
  return fitted;
}

export function fitGrandAvatar(parts, meshes, head, cfg, anatomyHands) {
  if (!parts || !meshes.skin || !head) return false;
  const { skin, shoes = skin, shirt = skin } = meshes;
  const female = cfg.gender === 'female';
  const index = skin.skeleton.bones.indexOf(head);
  if (index < 0) return false;
  const style = ['default', 'short', 'long', 'ponytail', 'afro'].includes(cfg.hairStyle) ? cfg.hairStyle : 'short';
  const hair = parts.getObjectByName('Hair_' + style[0].toUpperCase() + style.slice(1));
  if (!hair) return false;
  hair.applyMatrix4(skin.skeleton.boneInverses[index].clone().multiply(skin.bindMatrix));
  hair.traverse(node => {
    if (node.isMesh) node.material = garmentMaterial(node.material, cfg);
  });
  head.add(hair);

  const attachments = [
    ['Hand_Left', skin], ['Hand_Right', skin],
    ['Shoe_Left', shoes], ['Shoe_Right', shoes],
  ];
  if (cfg.outfit === 'jacket' || cfg.outfit === 'hoodie') {
    const garment = cfg.outfit === 'jacket' ? 'Tailoring_Jacket' : 'Tailoring_Hoodie';
    attachments.push([parts.getObjectByName(garment) ? garment : 'Tailoring', shirt]);
  }
  if (female && ['jacket', 'hoodie', 'longsleeve'].includes(cfg.outfit)) {
    attachments.push(['Sleeve_Left', skin], ['Sleeve_Right', skin]);
  }
  for (const [name, source] of attachments) {
    const anatomical = anatomyHands?.getObjectByName(name);
    const side = name.slice(5);
    const wrist = name.startsWith('Hand') && anatomical && skin.skeleton.bones.find(
      bone => [side + 'Hand', side === 'Left' ? 'PalmL' : 'PalmR'].includes(bone.name),
    );
    const rig = wrist && anatomical.getObjectByName('Grand' + side + 'Palm');
    if (rig) {
      const wristIndex = skin.skeleton.bones.indexOf(wrist);
      anatomical.applyMatrix4(skin.skeleton.boneInverses[wristIndex].clone().multiply(skin.bindMatrix));
      anatomical.traverse(node => {
        if (!node.isMesh) return;
        node.material = garmentMaterial(node.material, cfg);
        node.userData.avatarPart = name;
        node.userData.anatomy = true;
        node.frustumCulled = false;
        node.castShadow = node.receiveShadow = true;
      });
      wrist.add(anatomical);
      continue;
    }
    const component = anatomical || parts.getObjectByName(name);
    component?.traverse(node => {
      if (!node.isMesh) return;
      const geo = skinPatch(node.geometry, source.geometry, female, name);
      const fitted = bindComponent(geo, garmentMaterial(node.material, cfg), source, node.name);
      fitted.userData.avatarPart = name;
      fitted.userData.anatomy = !!anatomical;
    });
  }
  return true;
}

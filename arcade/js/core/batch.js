import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Static batching: meshes that never move and share a material are merged into
// one mesh per material and floor cell, so a room built from hundreds of small
// pieces costs a few dozen draw calls. Cells keep frustum culling useful, and
// the material objects are kept, so colour or texture changes still apply.
//
// candidates: meshes to consider. Anything animated, skinned, multi-material or
// mirrored is left alone. Returns the number of meshes removed.
// Materials that render identically share one key, so pieces built with
// separate but equal materials still merge.
const TEX_KEYS = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap', 'alphaMap', 'bumpMap'];
const SCALARS = ['roughness', 'metalness', 'emissiveIntensity', 'opacity', 'transparent', 'side', 'toneMapped', 'envMapIntensity', 'depthWrite', 'depthTest', 'vertexColors', 'flatShading', 'alphaTest', 'blending', 'clearcoat', 'clearcoatRoughness', 'transmission', 'ior', 'sheen', 'polygonOffset', 'polygonOffsetFactor', 'wireframe', 'fog'];
function materialKey(m) {
  if (m.userData?.unique || m.isShaderMaterial || m.onBeforeCompile !== THREE.Material.prototype.onBeforeCompile) return m.uuid;
  const parts = [m.type, m.color?.getHexString(), m.emissive?.getHexString(), m.normalScale ? `${m.normalScale.x},${m.normalScale.y}` : ''];
  for (const k of SCALARS) parts.push(m[k]);
  for (const k of TEX_KEYS) parts.push(m[k] ? m[k].uuid : '');
  return parts.join('|');
}

export function batchStatic(scene, candidates, { cell = 8 } = {}) {
  scene.updateMatrixWorld(true);
  const groups = new Map();
  const centre = new THREE.Vector3();
  for (const o of candidates) {
    if (!o.isMesh || o.isSkinnedMesh || o.isInstancedMesh || !o.visible || Array.isArray(o.material)) continue;
    const g = o.geometry;
    if (!g?.attributes?.position || Object.keys(g.morphAttributes || {}).length) continue;
    if (o.matrixWorld.determinant() <= 0 || o.onBeforeRender !== THREE.Object3D.prototype.onBeforeRender) continue;
    if (!g.boundingSphere) g.computeBoundingSphere();
    centre.copy(g.boundingSphere.center).applyMatrix4(o.matrixWorld);
    const attrs = Object.keys(g.attributes).sort().map(k => `${k}${g.attributes[k].itemSize}`).join(',');
    const key = `${materialKey(o.material)}|${attrs}|${g.index ? 1 : 0}|${o.castShadow ? 1 : 0}${o.receiveShadow ? 1 : 0}|${o.renderOrder}|${Math.floor(centre.x / cell)},${Math.floor(centre.z / cell)}`;
    let list = groups.get(key);
    if (!list) groups.set(key, list = []);
    list.push(o);
  }
  let removed = 0;
  for (const list of groups.values()) {
    if (list.length < 2) continue;
    const geos = list.map(o => {
      const g = o.geometry.clone();
      for (const k of Object.keys(g.attributes)) if (g.attributes[k].isInterleavedBufferAttribute) g.setAttribute(k, g.attributes[k].clone());
      g.clearGroups();
      return g.applyMatrix4(o.matrixWorld);
    });
    const merged = mergeGeometries(geos, false);
    geos.forEach(g => g.dispose());
    if (!merged) continue;
    const first = list[0];
    const mesh = new THREE.Mesh(merged, first.material);
    mesh.name = 'static-batch';
    mesh.castShadow = first.castShadow; mesh.receiveShadow = first.receiveShadow; mesh.renderOrder = first.renderOrder;
    mesh.matrixAutoUpdate = false; mesh.updateMatrix();
    scene.add(mesh);
    for (const o of list) { o.parent?.remove(o); removed++; }
  }
  return removed;
}

// A fixed pool of point lights that follows the viewer. The room keeps every
// authored light as an anchor; the pool takes the nearest ones and crossfades
// when the set changes. The light count never changes at runtime, so moving
// around never recompiles shaders.
export function createLightPool(scene, anchors) {
  let pool = [];
  const slots = [];
  const api = {
    budget: anchors.length,
    setBudget(n) {
      n = Math.max(0, Math.min(anchors.length, n | 0));
      for (const l of pool) scene.remove(l);
      pool = []; slots.length = 0;
      for (let i = 0; i < n; i++) {
        const l = new THREE.PointLight(0xffffff, 0, 1, 2);
        scene.add(l); pool.push(l);
        slots.push({ anchor: null, level: 0 });
      }
      api.budget = n;
      api.update(null, 1, true);
    },
    update(viewer, dt, snap = false) {
      if (!pool.length) return;
      let wanted;
      if (pool.length >= anchors.length) wanted = new Set(anchors);
      else {
        const p = viewer || new THREE.Vector3();
        wanted = new Set([...anchors].sort((a, b) => a.position.distanceToSquared(p) - b.position.distanceToSquared(p)).slice(0, pool.length));
      }
      const held = new Set(slots.map(s => s.anchor).filter(Boolean));
      for (const s of slots) if (!s.anchor) {
        const next = [...wanted].find(a => !held.has(a));
        if (next) { s.anchor = next; s.level = snap ? 1 : 0; held.add(next); }
      }
      const step = snap ? 1 : Math.min(1, dt * 3);
      slots.forEach((s, i) => {
        const l = pool[i];
        if (!s.anchor) { l.intensity = 0; return; }
        const keep = wanted.has(s.anchor);
        s.level = keep ? Math.min(1, s.level + step) : Math.max(0, s.level - step);
        const a = s.anchor;
        l.position.copy(a.position); l.color.copy(a.color); l.distance = a.distance; l.decay = a.decay;
        l.intensity = a.intensity * s.level;
        if (!keep && s.level <= 0) s.anchor = null;
      });
    },
  };
  return api;
}

// Detach the authored point lights from a scene and describe them as anchors.
export function collectPointLights(scene) {
  const lights = [];
  scene.traverse(o => { if (o.isPointLight) lights.push(o); });
  scene.updateMatrixWorld(true);
  return lights.map(l => {
    const anchor = { position: l.getWorldPosition(new THREE.Vector3()), color: l.color.clone(), intensity: l.intensity, distance: l.distance, decay: l.decay };
    l.parent.remove(l);
    return anchor;
  });
}

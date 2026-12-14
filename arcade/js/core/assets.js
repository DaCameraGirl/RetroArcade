import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';

const BASE = new URL('../../assets/', import.meta.url).href;
const gltf = new GLTFLoader();
// Avatar bodies, hair and outfits are Draco-compressed for mobile downloads.
gltf.setDRACOLoader(new DRACOLoader().setDecoderPath(new URL('../../vendor/three/examples/jsm/libs/draco/gltf/', import.meta.url).href));
const texLoader = new THREE.TextureLoader();
const models = new Map();
const textures = new Map();
let maxAniso = 4;

export function setAnisotropy(n) { maxAniso = n; }

// Load a GLB once and hand out independent clones (skinned meshes use
// SkeletonUtils so each clone animates on its own).
export function loadModel(name) {
  if (!models.has(name)) {
    models.set(name, new Promise((resolve, reject) => {
      gltf.load(BASE + 'models/' + name + '.glb', g => {
        g.scene.traverse(o => {
          if (o.isMesh) {
            o.castShadow = true; o.receiveShadow = true;
            if (o.isSkinnedMesh) o.frustumCulled = false;
            if (o.material) o.material.envMapIntensity = 0.8;
          }
        });
        resolve(g);
      }, undefined, reject);
    }));
  }
  return models.get(name);
}

const _v = new THREE.Vector3();
function posedBox(root, animations) {
  let mixer = null;
  if (animations?.length) {
    mixer = new THREE.AnimationMixer(root);
    const idle = animations.find(c => c.name.toLowerCase().includes('idle')) || animations[0];
    if (idle) mixer.clipAction(idle).play();
    mixer.update(0.05);
  }
  root.updateMatrixWorld(true);
  const box = new THREE.Box3();
  root.traverse(o => {
    if (!o.isMesh || !o.geometry?.attributes?.position) return;
    if (o.isSkinnedMesh) {
      o.frustumCulled = false;
      const pos = o.geometry.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        _v.fromBufferAttribute(pos, i);
        o.applyBoneTransform(i, _v);
        _v.applyMatrix4(o.matrixWorld);
        box.expandByPoint(_v);
      }
    } else {
      box.expandByObject(o);
    }
  });
  if (mixer) mixer.stopAllAction();
  return box;
}

export async function model(name, { height = null, center = true } = {}) {
  const g = await loadModel(name);
  const root = SkeletonUtils.clone(g.scene);
  const wrap = new THREE.Group();
  wrap.add(root);
  if (height) {
    const box = g.animations?.length ? posedBox(root, g.animations) : new THREE.Box3().setFromObject(root);
    const size = box.getSize(new THREE.Vector3());
    const s = height / (size.y || 1);
    root.scale.setScalar(s);
    if (center) {
      const b2 = g.animations?.length ? posedBox(root, g.animations) : new THREE.Box3().setFromObject(root);
      const c = b2.getCenter(new THREE.Vector3());
      root.position.x -= c.x; root.position.z -= c.z; root.position.y -= b2.min.y;
    }
  }
  wrap.userData.animations = g.animations;
  return wrap;
}

// Animation helper with crossfades between named clips (matched loosely, so
// "Walk" finds "CharacterArmature|Walk" or "Armature|Walking"), plus automatic
// procedural rig animation for GLB_FACTORY models without embedded clips.
export class Animator {
  constructor(obj) {
    this.obj = obj;
    this.mixer = new THREE.AnimationMixer(obj);
    this.clips = obj.userData.animations || [];
    this.current = null; this.name = null; this.clock = 0;
    this.rig = null;
    if (!this.clips.length) {
      const find = n => obj.getObjectByName(n);
      this.rig = {
        head: find('head'),
        torso: find('torso'),
        leftArm: find('left-arm'),
        rightArm: find('right-arm'),
        leftLeg: find('left-leg'),
        rightLeg: find('right-leg'),
        jaw: find('gator-jaw-pivot'),
        tail: find('gator-tail') || find('scorpion-tail-0'),
        spikes: [],
      };
      obj.traverse(o => { if (o.name?.startsWith('lionfish-spike-') || o.name?.startsWith('fish-gill-')) this.rig.spikes.push(o); });
    }
  }
  find(name) {
    const n = name.toLowerCase();
    const tail = c => c.name.toLowerCase().split('|').pop();
    const aliases = {
      walk: ['walking', 'robot_walking', 'man_walk'],
      walking: ['walk', 'man_walk', 'robot_walking'],
      run: ['running', 'robot_running', 'man_run'],
      running: ['run', 'man_run', 'robot_running'],
      idle: ['robot_idle', 'man_idle', 'idle_neutral', 'sitidle'],
      sit: ['sitting', 'man_sitting', 'sitidle'],
      jump: ['robot_jump', 'man_jump', 'jump_start'],
      wave: ['robot_wave', 'hello'],
      dance: ['robot_dance'],
    };
    const list = [n, ...(aliases[n] || [])];
    for (const q of list) {
      const exact = this.clips.find(c => tail(c) === q);
      if (exact) return exact;
    }
    for (const q of list) {
      const partial = this.clips.find(c => tail(c).includes(q) || c.name.toLowerCase().includes(q));
      if (partial) return partial;
    }
    return null;
  }
  play(name, { fade = 0.2, once = false, speed = 1 } = {}) {
    if (this.rig) { this.name = name; this.speed = speed; return null; }
    if (this.name === name && this.current) { this.current.timeScale = speed; return this.current; }
    const clip = this.find(name); if (!clip) return null;
    const action = this.mixer.clipAction(clip);
    action.stopFading?.();
    action.stopWarping?.();
    action.reset(); action.timeScale = speed;
    action.enabled = true;
    action.setEffectiveWeight(1);
    action.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, Infinity);
    action.clampWhenFinished = once;
    action.play();
    if (this.current && this.current !== action) {
      this.current.stopFading?.();
      if (fade > 0) this.current.crossFadeTo(action, fade, false);
      else this.current.stop();
    }
    this.current = action; this.name = name;
    return action;
  }
  update(dt) {
    if (this.rig) {
      this.clock += dt * (this.speed || 1);
      const t = this.clock, r = this.rig, n = (this.name || '').toLowerCase();
      const moving = n === 'walk' || n === 'walking' || n === 'run' || n === 'running';
      const freq = moving ? 9 : 3;
      const amp = moving ? 0.55 : 0.12;
      if (r.leftArm) r.leftArm.rotation.x = Math.sin(t * freq) * amp;
      if (r.rightArm) r.rightArm.rotation.x = -Math.sin(t * freq) * amp;
      if (r.leftLeg) r.leftLeg.rotation.x = -Math.sin(t * freq) * amp;
      if (r.rightLeg) r.rightLeg.rotation.x = Math.sin(t * freq) * amp;
      if (r.head) r.head.rotation.y = Math.sin(t * 2.2) * 0.14;
      if (r.jaw) r.jaw.rotation.x = Math.abs(Math.sin(t * 4)) * 0.22;
      if (r.tail) r.tail.rotation.y = Math.sin(t * 5) * 0.25;
      if (r.torso) r.torso.position.y += Math.sin(t * 4) * 0.0004;
      r.spikes.forEach((s, i) => { s.rotation.z = Math.sin(t * 5 + i * 0.5) * 0.16; });
      this.obj.userData.faceRig?.update?.(dt, this.name);
      return;
    }
    this.mixer.update(dt);
    this.obj.userData.faceRig?.update?.(dt, this.name);
  }
}

export function texture(file, { repeat = 1, srgb = false } = {}) {
  const key = file + '|' + repeat + '|' + srgb;
  if (textures.has(key)) return textures.get(key);
  const t = texLoader.load(BASE + 'textures/' + file);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat, repeat);
  t.anisotropy = maxAniso;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  textures.set(key, t);
  return t;
}

// PBR material from an ambientCG set name, with optional tint and overrides.
export function pbr(set, { repeat = 1, color = 0xffffff, map = true, rough = true, normal = true, metal = false, ao = false, normalScale = 1, ...rest } = {}) {
  const m = new THREE.MeshStandardMaterial({ color, ...rest });
  if (map) m.map = texture(`${set}_color.jpg`, { repeat, srgb: true });
  if (normal) { m.normalMap = texture(`${set}_normal.jpg`, { repeat }); m.normalScale.set(normalScale, normalScale); }
  if (rough) m.roughnessMap = texture(`${set}_rough.jpg`, { repeat });
  if (metal) m.metalnessMap = texture(`${set}_metal.jpg`, { repeat });
  if (ao) m.aoMap = texture(`${set}_ao.jpg`, { repeat });
  return m;
}

let hdrPromise = null;
export function arcadeHDR(renderer) {
  if (!hdrPromise) {
    hdrPromise = new Promise(resolve => {
      new RGBELoader().load(BASE + 'hdri/neon_photostudio_1k.hdr', tex => {
        tex.mapping = THREE.EquirectangularReflectionMapping;
        const pm = new THREE.PMREMGenerator(renderer);
        const env = pm.fromEquirectangular(tex).texture;
        resolve({ background: tex, env });
      }, undefined, () => resolve(null));
    });
  }
  return hdrPromise;
}

export function canvasTexture(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d');
  draw(g, w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = maxAniso;
  return t;
}

export function disposeTree(obj) {
  obj.traverse(o => {
    if (o.userData.sharedAsset) return;
    if (o.geometry) o.geometry.dispose();
    if (o.material) {
      (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => {
        if (!m || m.userData?.shared) return;
        for (const k in m) { const v = m[k]; if (v && v.isTexture && !v.userData.shared && !isCached(v)) v.dispose(); }
        m.dispose();
      });
    }
  });
}
function isCached(t) { for (const v of textures.values()) if (v === t) return true; return false; }

export const ASSET_BASE = BASE;

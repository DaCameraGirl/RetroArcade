import * as THREE from 'three';
import { Input } from '../core/input.js';
import { Save } from '../core/save.js';
import { model } from '../core/assets.js';

// Looking around does not force the visitor to turn in place.
export function createPlayer(scene, cabinets = []) {
  const camera = new THREE.PerspectiveCamera(70, innerWidth / innerHeight, .05, 100);
  const position = new THREE.Vector3(0, 0, 7);
  const avatar = new THREE.Group();
  scene.add(avatar);
  let yaw = 0, pitch = -.13, facing = Math.PI, figure = null, stride = 0;
  let initialized = false;
  const pivot = new THREE.Vector3();
  const desired = new THREE.Vector3();
  const direction = new THREE.Vector3();
  const ray = new THREE.Ray();
  const hitPoint = new THREE.Vector3();
  const cameraObstacles = cabinets.map(c => {
    c.group.updateMatrixWorld(true);
    return new THREE.Box3().setFromObject(c.group).expandByScalar(.08);
  });
  model('avatar_static', { height: 1.7 }).then(loaded => {
    figure = loaded;
    avatar.add(figure);
  }).catch(err => console.warn('Visitor model unavailable', err));

  function walkCollision(next) {
    next.x = THREE.MathUtils.clamp(next.x, -8.55, 8.55);
    next.z = THREE.MathUtils.clamp(next.z, -10.55, 10.55);
    for (const c of cabinets) {
      const p = c.group.position;
      const dx = next.x - p.x, dz = next.z - p.z;
      if (Math.abs(dx) < .85 && Math.abs(dz) < .76) {
        if (Math.abs(dx) / .85 > Math.abs(dz) / .76) next.x = p.x + Math.sign(dx || 1) * .85;
        else next.z = p.z + Math.sign(dz || 1) * .76;
      }
    }
    for (const [cx, cz, hx, hz] of [[3.5, 9.2, 1.75, .7], [-3.6, 9.2, .8, .7]]) {
      const dx = next.x - cx, dz = next.z - cz;
      if (Math.abs(dx) < hx && Math.abs(dz) < hz) {
        if (Math.abs(dx) / hx > Math.abs(dz) / hz) next.x = cx + Math.sign(dx || 1) * hx;
        else next.z = cz + Math.sign(dz || 1) * hz;
      }
    }
  }

  function update(dt) {
    yaw -= Input.look.dx * .0024 * Save.settings.sens;
    pitch = THREE.MathUtils.clamp(pitch - Input.look.dy * .0024 * Save.settings.sens, -1.25, 1.25);
    const axes = Input.axis();
    const speed = Input.down('run') ? 7 : 4.3;
    const forward = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
    const right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
    const motion = forward.multiplyScalar(axes.y).addScaledVector(right, axes.x);
    if (motion.lengthSq() > 1) motion.normalize();
    const next = position.clone().addScaledVector(motion, speed * dt);
    walkCollision(next);
    const moved = next.distanceToSquared(position) > .000001;
    position.copy(next);
    if (moved) facing = Math.atan2(-motion.x, -motion.z);
    avatar.position.copy(position);
    avatar.rotation.y = facing;
    if (figure) {
      stride += dt * (moved ? (Input.down('run') ? 13 : 9) : 2);
      figure.position.y = moved ? Math.abs(Math.sin(stride)) * .045 : Math.sin(stride) * .008;
      figure.rotation.z = moved ? Math.sin(stride) * .025 : 0;
    }

    const third = Save.settings.cam === 'third';
    avatar.visible = third;
    pivot.copy(position).add(new THREE.Vector3(0, third ? 1.48 : 1.65, 0));
    if (third) {
      desired.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
      desired.multiplyScalar(3.4).add(pivot);
      direction.copy(desired).sub(pivot);
      const distance = direction.length();
      ray.set(pivot, direction.normalize());
      let clear = distance;
      for (const box of cameraObstacles) {
        if (box.containsPoint(pivot)) continue;
        if (ray.intersectBox(box, hitPoint)) clear = Math.min(clear, pivot.distanceTo(hitPoint) - .22);
      }
      if (clear < distance) desired.copy(pivot).addScaledVector(direction, Math.max(.35, clear));
      desired.x = THREE.MathUtils.clamp(desired.x, -8.7, 8.7);
      desired.z = THREE.MathUtils.clamp(desired.z, -10.7, 10.7);
    } else desired.copy(pivot);
    if (!initialized) { camera.position.copy(desired); initialized = true; }
    else camera.position.lerp(desired, 1 - Math.exp(-dt * 13));
    if (third) camera.lookAt(pivot);
    else { camera.rotation.order = 'YXZ'; camera.rotation.set(pitch, yaw, 0); }
  }
  update(0);
  return { camera, position, avatar, update,
    get look() { return { yaw, pitch }; },
    toggleView() { Save.setSetting('cam', Save.settings.cam === 'third' ? 'first' : 'third'); initialized = false; },
    nearest(cabinetsToCheck) {
      let best = null, distance = Infinity;
      for (const c of cabinetsToCheck) {
        const d = position.distanceTo(c.group.position);
        if (d < distance) { best = c; distance = d; }
      }
      return distance < 2.9 ? best : null;
    },
  };
}

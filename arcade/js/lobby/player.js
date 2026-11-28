import * as THREE from 'three';
import { Input } from '../core/input.js';
import { Save } from '../core/save.js';
import { model, Animator } from '../core/assets.js';

export function createPlayer(scene) {
  const camera = new THREE.PerspectiveCamera(70, innerWidth / innerHeight, .05, 100);
  const position = new THREE.Vector3(0, 0, 7);
  let yaw = 0, pitch = 0;
  const avatar = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(.24, 1, 4, 8), new THREE.MeshStandardMaterial({ color: 0x40dbea, emissive: 0x103c55 }));
  body.position.y = 1; avatar.add(body); scene.add(avatar);
  let animator = null;
  model('avatar', { height: 1.65 }).then(figure => {
    body.visible = false; avatar.add(figure); animator = new Animator(figure); animator.play('Idle');
  }).catch(() => {});
  const update = dt => {
    yaw -= Input.look.dx * .0024 * Save.settings.sens;
    pitch = THREE.MathUtils.clamp(pitch - Input.look.dy * .0024 * Save.settings.sens, -.8, .8);
    const a = Input.axis();
    const speed = Input.down('run') ? 7 : 4.3;
    const forward = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
    const right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
    position.addScaledVector(forward, a.y * speed * dt).addScaledVector(right, a.x * speed * dt);
    position.x = THREE.MathUtils.clamp(position.x, -7.5, 7.5);
    position.z = THREE.MathUtils.clamp(position.z, -9.5, 9.5);
    for (const x of [-6.5, 6.5]) for (let z = -6.8; z <= 6.5; z += 2.65) {
      const dx = position.x - x, dz = position.z - z;
      if (Math.abs(dx) < .75 && Math.abs(dz) < .7) {
        if (Math.abs(dx) / .75 > Math.abs(dz) / .7) position.x = x + Math.sign(dx || 1) * .75;
        else position.z = z + Math.sign(dz || 1) * .7;
      }
    }
    avatar.position.copy(position); avatar.rotation.y = yaw;
    if (animator) { animator.play(Math.hypot(a.x, a.y) > .1 ? 'Walking' : 'Idle'); animator.update(dt); }
    const third = Save.settings.cam === 'third'; avatar.visible = third;
    camera.position.copy(position).add(new THREE.Vector3(0, third ? 2.65 : 1.65, 0));
    if (third) camera.position.addScaledVector(forward, -3.1);
    camera.rotation.order = 'YXZ'; camera.rotation.set(pitch, yaw, 0);
    camera.updateProjectionMatrix();
  };
  update(0);
  return { camera, position, avatar, update,
    toggleView() { Save.setSetting('cam', Save.settings.cam === 'third' ? 'first' : 'third'); },
    nearest(cabinets) {
      let best = null, distance = Infinity;
      for (const c of cabinets) {
        const d = position.distanceTo(c.group.position);
        if (d < distance) { best = c; distance = d; }
      }
      return distance < 2.9 ? best : null;
    },
  };
}

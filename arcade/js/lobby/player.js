import * as THREE from 'three';
import { Input } from '../core/input.js';
import { Save } from '../core/save.js';
import { loadCustomAvatar } from './avatar.js';

function shortestAngle(a, b) {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

// Looking around does not force the visitor to turn in place.
export function createPlayer(scene, obstacles = [], options = {}) {
  const bounds = options.bounds || { x: 8.55, z: 10.55 };
  const recRoom = options.recRoom || { minX: 8.55, maxX: 20.4, minZ: -6.5, maxZ: 10.0, archMinZ: 6.1, archMaxZ: 9.1 };
  const extraBoxes = options.extraBoxes || [
    [3.5, 9.2, 1.75, .7], [-3.6, 9.2, .8, .7],
    [14.5, -2.2, 1.55, 2.4], [15.2, 4.2, 1.4, 2.1],
    [11.2, -2.2, .65, 1.35], [19.4, 4.2, .65, 1.35], [19.4, -5.2, .65, .65],
  ];
  const camera = new THREE.PerspectiveCamera(70, innerWidth / innerHeight, .05, 100);
  const position = new THREE.Vector3(0, 0, options.startZ ?? 7);
  const avatar = new THREE.Group();
  const playerRing = new THREE.Mesh(
    new THREE.RingGeometry(0.42, 0.54, 32),
    new THREE.MeshBasicMaterial({ color: 0x3ff6ff, side: THREE.DoubleSide, transparent: true, opacity: 0.85, toneMapped: false })
  );
  playerRing.rotation.x = -Math.PI / 2;
  playerRing.position.y = 0.02;
  playerRing.name = 'player-locator-ring';
  avatar.add(playerRing);
  scene.add(avatar);
  let yaw = 0, pitch = -.13, facing = Math.PI, figure = null, animator = null, ready = false, avatarToken = 0;
  let initialized = false;
  const pivot = new THREE.Vector3();
  const desired = new THREE.Vector3();
  const direction = new THREE.Vector3();
  const ray = new THREE.Ray();
  const hitPoint = new THREE.Vector3();

  const colliderData = obstacles.map(c => {
    c.group.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(c.group);
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    return {
      box: box.clone().expandByScalar(.08),
      cx: center.x,
      cz: center.z,
      hx: Math.max(.75, size.x * .5 + .32),
      hz: Math.max(.72, size.z * .5 + .32),
    };
  });
  const cameraObstacles = colliderData.map(d => d.box);

  function rebuildAvatar(cfg = Save.settings.avatar) {
    const token = ++avatarToken;
    loadCustomAvatar(cfg).then(res => {
      if (token !== avatarToken) return;
      if (figure) avatar.remove(figure);
      figure = res.root;
      animator = res.animator;
      avatar.add(figure);
      ready = true;
    }).catch(err => {
      console.warn('Visitor model unavailable, falling back', err);
      loadCustomAvatar({ ...cfg, gender: 'female' }).then(res => {
        if (token !== avatarToken) return;
        if (figure) avatar.remove(figure);
        figure = res.root;
        animator = res.animator;
        avatar.add(figure);
        ready = true;
      }).catch(e2 => console.warn('Fallback visitor model unavailable', e2));
    });
  }
  rebuildAvatar();

  function walkCollision(next) {
    next.x = Math.max(-bounds.x, next.x);
    if (options.bounds) {
      next.x = Math.min(bounds.x, next.x);
      next.z = THREE.MathUtils.clamp(next.z, -bounds.z, bounds.z);
    } else if (next.x > bounds.x) {
      if (position.x <= bounds.x && (next.z < recRoom.archMinZ || next.z > recRoom.archMaxZ)) {
        next.x = bounds.x;
      } else {
        next.x = THREE.MathUtils.clamp(next.x, bounds.x, recRoom.maxX);
        next.z = THREE.MathUtils.clamp(next.z, recRoom.minZ, recRoom.maxZ);
        if (next.x < 9.3 && (next.z < recRoom.archMinZ || next.z > recRoom.archMaxZ)) next.x = 9.3;
      }
    } else {
      next.z = THREE.MathUtils.clamp(next.z, -bounds.z, bounds.z);
    }
    for (const c of colliderData) {
      const dx = next.x - c.cx, dz = next.z - c.cz;
      if (Math.abs(dx) < c.hx && Math.abs(dz) < c.hz) {
        if (Math.abs(dx) / c.hx > Math.abs(dz) / c.hz) next.x = c.cx + Math.sign(dx || 1) * c.hx;
        else next.z = c.cz + Math.sign(dz || 1) * c.hz;
      }
    }
    for (const [cx, cz, hx, hz] of extraBoxes) {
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
    const running = Input.down('run');
    const speed = running ? 7 : 4.3;
    const forward = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
    const right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
    const motion = forward.multiplyScalar(axes.y).addScaledVector(right, axes.x);
    if (motion.lengthSq() > 1) motion.normalize();
    const next = position.clone().addScaledVector(motion, speed * dt);
    walkCollision(next);
    const moved = next.distanceToSquared(position) > .000001;
    position.copy(next);
    if (moved) {
      const targetFacing = Math.atan2(motion.x, motion.z);
      facing += shortestAngle(facing, targetFacing) * Math.min(1, dt * 14);
    }
    avatar.position.copy(position);
    avatar.rotation.y = facing;
    if (animator) {
      animator.play(moved ? (running ? 'Running' : 'Walking') : 'Idle', { fade: .15, speed: moved && running ? 1.15 : 1 });
      animator.update(dt);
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
      desired.x = THREE.MathUtils.clamp(desired.x, -(bounds.x + .15), options.bounds ? bounds.x + .15 : recRoom.maxX + .15);
      desired.z = THREE.MathUtils.clamp(desired.z, -(bounds.z + .15), bounds.z + .15);
      desired.y = Math.max(.25, desired.y);
    } else desired.copy(pivot);
    if (!initialized) { camera.position.copy(desired); initialized = true; }
    else camera.position.lerp(desired, 1 - Math.exp(-dt * 13));
    if (third) camera.lookAt(pivot);
    else { camera.rotation.order = 'YXZ'; camera.rotation.set(pitch, yaw, 0); }
  }
  update(0);
  return { camera, position, avatar, update, rebuildAvatar,
    get look() { return { yaw, pitch }; },
    get animState() { return animator?.name || (ready ? 'Idle' : 'Loading'); },
    get modelReady() { return ready; },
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

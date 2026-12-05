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

function createYouBadge() {
  const canvas = document.createElement('canvas');
  canvas.width = 160;
  canvas.height = 64;
  const g = canvas.getContext('2d');
  g.clearRect(0, 0, 160, 64);
  g.fillStyle = 'rgba(8, 16, 36, 0.86)';
  g.strokeStyle = '#3ff6ff';
  g.lineWidth = 5;
  g.beginPath();
  g.roundRect(12, 8, 136, 44, 22);
  g.fill();
  g.stroke();
  g.fillStyle = '#ffe448';
  g.font = 'bold 26px system-ui, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('★ YOU', 80, 31);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(0.66, 0.26, 1);
  sprite.position.set(0, 2.08, 0);
  sprite.name = 'player-you-badge';
  return sprite;
}

// Looking around does not force the visitor to turn in place.
export function createPlayer(scene, obstacles = [], options = {}) {
  const bounds = options.bounds || { x: 8.55, z: 10.55 };
  const recRoom = options.recRoom || { minX: 8.55, maxX: 20.4, minZ: -6.5, maxZ: 10.0, archMinZ: 6.1, archMaxZ: 9.1 };
  const sportsRoom = options.sportsRoom || { minX: -24.4, maxX: -8.55, minZ: -7.9, maxZ: 7.9, archMinZ: 2.9, archMaxZ: 5.9 };
  const extraBoxes = options.extraBoxes || [
    [3.5, 9.2, 1.75, .7], [-3.6, 9.2, .8, .7],
    [14.5, -2.2, 1.55, 2.4], [15.2, 4.2, 1.4, 2.1],
    [11.2, -2.2, .65, 1.35], [19.4, 4.2, .65, 1.35], [19.4, -5.2, .65, .65],
    [-14.5, -4.4, 1.5, 1.6], [-21.2, 0, 1.8, 1.8], [-14.5, 4.4, 1.5, 1.6],
    [-10.8, -6.8, .9, .6], [-10.8, 6.8, .9, .6],
    [-17.0, -7.8, 3.2, .65], [-17.0, 7.8, 3.2, .65],
  ];
  const camera = new THREE.PerspectiveCamera(68, innerWidth / innerHeight, .1, 100);
  const position = new THREE.Vector3(options.startX ?? 0, 0, options.startZ ?? 7);
  const avatar = new THREE.Group();

  const playerRing = new THREE.Mesh(
    new THREE.RingGeometry(0.44, 0.56, 36),
    new THREE.MeshBasicMaterial({ color: 0x3ff6ff, side: THREE.DoubleSide, transparent: true, opacity: 0.9, toneMapped: false })
  );
  playerRing.rotation.x = -Math.PI / 2;
  playerRing.position.y = 0.02;
  playerRing.name = 'player-locator-ring';
  avatar.add(playerRing);

  const innerRing = new THREE.Mesh(
    new THREE.RingGeometry(0.28, 0.34, 32),
    new THREE.MeshBasicMaterial({ color: 0xffe448, side: THREE.DoubleSide, transparent: true, opacity: 0.78, toneMapped: false })
  );
  innerRing.rotation.x = -Math.PI / 2;
  innerRing.position.y = 0.024;
  avatar.add(innerRing);

  const youBadge = createYouBadge();
  avatar.add(youBadge);

  scene.add(avatar);

  const DEFAULT_PITCH = -0.18;
  const DEFAULT_DIST = 3.8;
  let yaw = 0, pitch = DEFAULT_PITCH, targetYaw = 0, targetPitch = DEFAULT_PITCH;
  let camDist = DEFAULT_DIST, targetDist = DEFAULT_DIST;
  let facing = Math.PI, figure = null, animator = null, ready = false, avatarToken = 0;
  let initialized = false, clock = 0;
  const pivot = new THREE.Vector3();
  const desired = new THREE.Vector3();
  const direction = new THREE.Vector3();
  const ray = new THREE.Ray();
  const hitPoint = new THREE.Vector3();

  const colliderData = obstacles.map(c => {
    c.group.updateMatrixWorld(true);
    // The neon sprites and spill are not solid cabinet parts.
    const box = options.bounds ? new THREE.Box3().setFromObject(c.group) :
      new THREE.Box3(new THREE.Vector3(-.40, 0, -.44), new THREE.Vector3(.40, 1.90, .46)).applyMatrix4(c.group.matrixWorld);
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    return {
      box: box.clone().expandByScalar(.08),
      cx: center.x,
      cz: center.z,
      hx: options.bounds ? Math.max(.75, size.x * .5 + .32) : size.x * .5 + .27,
      hz: options.bounds ? Math.max(.72, size.z * .5 + .32) : size.z * .5 + .27,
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
    if (options.bounds && !(options.sportsRoom && next.x < -bounds.x)) {
      next.x = THREE.MathUtils.clamp(next.x, -bounds.x, bounds.x);
      next.z = THREE.MathUtils.clamp(next.z, -bounds.z, bounds.z);
    } else if (next.x > bounds.x) {
      if (position.x <= bounds.x && (next.z < recRoom.archMinZ || next.z > recRoom.archMaxZ)) {
        next.x = bounds.x;
      } else {
        next.x = THREE.MathUtils.clamp(next.x, bounds.x, recRoom.maxX);
        next.z = THREE.MathUtils.clamp(next.z, recRoom.minZ, recRoom.maxZ);
        if (next.x < 9.3 && (next.z < recRoom.archMinZ || next.z > recRoom.archMaxZ)) next.x = 9.3;
      }
    } else if (next.x < -bounds.x) {
      if (position.x >= -bounds.x && (next.z < sportsRoom.archMinZ || next.z > sportsRoom.archMaxZ)) {
        next.x = -bounds.x;
      } else {
        next.x = THREE.MathUtils.clamp(next.x, sportsRoom.minX, -bounds.x);
        next.z = THREE.MathUtils.clamp(next.z, sportsRoom.minZ, sportsRoom.maxZ);
        if (next.x > -9.3 && (next.z < sportsRoom.archMinZ || next.z > sportsRoom.archMaxZ)) next.x = -9.3;
      }
    } else if (next.z < -bounds.z && !options.bounds) {
      // North Wings: Bowling Alley (x: -12.1..-1.9, arch -8.0..-5.0) & Motorsport Pavilion (x: 1.9..14.1, arch 5.0..8.0)
      const inBowlArch = next.x >= -8.0 && next.x <= -5.0;
      const inMotorArch = next.x >= 5.0 && next.x <= 8.0;
      if (position.z >= -bounds.z && !inBowlArch && !inMotorArch) {
        next.z = -bounds.z;
      } else if (next.x < 0) {
        next.x = THREE.MathUtils.clamp(next.x, -12.0, -2.0);
        next.z = THREE.MathUtils.clamp(next.z, -24.2, -bounds.z);
        if (next.z > -11.3 && !inBowlArch) next.z = -11.3;
      } else {
        next.x = THREE.MathUtils.clamp(next.x, 2.0, 14.0);
        next.z = THREE.MathUtils.clamp(next.z, -24.2, -bounds.z);
        if (next.z > -11.3 && !inMotorArch) next.z = -11.3;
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

  // A union of the hall, doorways and wings. Test the candidate, rather
  // than pushing a player sideways into the next obstacle or through a wall.
  const regions = [
    [-8.55, 8.55, -10.55, 10.55],
    [-9.3, -8.55, 2.9, 5.9], [-24.4, -9.3, -7.9, 7.9],
    [8.55, 9.3, 6.1, 9.1], [9.3, 20.4, -6.5, 10],
    [-8, -5, -11.3, -10.55], [-12, -2, -24.2, -11.3],
    [5, 8, -11.3, -10.55], [2, 14, -24.2, -11.3],
  ];
  function walkable(x, z) {
    return regions.some(([minX,maxX,minZ,maxZ]) => x >= minX && x <= maxX && z >= minZ && z <= maxZ)
      && !colliderData.some(c => Math.abs(x-c.cx) < c.hx && Math.abs(z-c.cz) < c.hz)
      && !extraBoxes.some(([cx,cz,hx,hz]) => Math.abs(x-cx) < hx && Math.abs(z-cz) < hz);
  }

  function moveOnFloor(next, motion, distance) {
    // Substep even at low frame rates. A blocked axis does not block the
    // other: the visitor slides naturally along cabinets and walls.
    const steps = Math.max(1, Math.ceil(distance / .1));
    const dx = motion.x * distance / steps, dz = motion.z * distance / steps;
    for (let i = 0; i < steps; i++) {
      if (walkable(next.x + dx, next.z)) next.x += dx;
      if (walkable(next.x, next.z + dz)) next.z += dz;
    }
  }

  function resetCamera() {
    targetYaw = facing + Math.PI;
    targetPitch = DEFAULT_PITCH;
    targetDist = DEFAULT_DIST;
  }

  function rayBoundsLimit(origin, dir, maxDist) {
    const minX = (options.bounds && !options.sportsRoom ? -bounds.x : sportsRoom.minX) - 0.12;
    const maxX = (options.bounds ? bounds.x : recRoom.maxX) + 0.12;
    const minZ = -(options.bounds ? bounds.z + 0.12 : 24.5);
    const maxZ = bounds.z + 0.12;
    let t = maxDist;
    if (Math.abs(dir.x) > 1e-4) {
      const tx = ((dir.x > 0 ? maxX : minX) - origin.x) / dir.x;
      if (tx > 0) t = Math.min(t, tx);
    }
    if (Math.abs(dir.z) > 1e-4) {
      const tz = ((dir.z > 0 ? maxZ : minZ) - origin.z) / dir.z;
      if (tz > 0) t = Math.min(t, tz);
    }
    return t;
  }

  function update(dt) {
    clock += dt;
    if (Input.pressed('camReset')) resetCamera();
    if (Input.look.wheel) targetDist = THREE.MathUtils.clamp(targetDist + Input.look.wheel * 0.38, 2.1, 6.0);
    if (Input.down('zoomIn')) targetDist = THREE.MathUtils.clamp(targetDist - dt * 2.4, 2.1, 6.0);
    if (Input.down('zoomOut')) targetDist = THREE.MathUtils.clamp(targetDist + dt * 2.4, 2.1, 6.0);

    targetYaw -= Input.look.dx * .0024 * Save.settings.sens;
    if (Input.stick.active && Math.abs(Input.stick.x) > 0.28 && Math.abs(Input.look.dx) < 0.1) {
      targetYaw -= Input.stick.x * dt * 1.15;
    }
    targetPitch = THREE.MathUtils.clamp(targetPitch - Input.look.dy * .0024 * Save.settings.sens, -1.15, 0.85);
    const lookSmooth = dt > 0 ? 1 - Math.exp(-dt * 20) : 1;
    yaw += (targetYaw - yaw) * lookSmooth;
    pitch += (targetPitch - pitch) * lookSmooth;
    camDist += (targetDist - camDist) * (dt > 0 ? 1 - Math.exp(-dt * 12) : 1);

    const axes = Input.axis();
    const running = Input.down('run') || (Input.stick.active && Math.hypot(Input.stick.x, Input.stick.y) > 0.86);
    const speed = running ? 7 : 4.3;
    const forward = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
    const right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
    const motion = forward.multiplyScalar(axes.y).addScaledVector(right, axes.x);
    if (motion.lengthSq() > 1) motion.normalize();
    const next = position.clone();
    if (options.bounds) {
      next.addScaledVector(motion, speed * dt);
      walkCollision(next);
    } else {
      moveOnFloor(next, motion, speed * dt);
    }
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
    playerRing.material.opacity = 0.72 + Math.sin(clock * 3.5) * 0.18;
    innerRing.scale.setScalar(0.95 + Math.sin(clock * 4.2) * 0.06);
    youBadge.position.y = 2.08 + Math.sin(clock * 2.4) * 0.035;

    pivot.copy(position).add(new THREE.Vector3(0, third ? 1.18 : 1.65, 0));
    if (third) {
      // Negative pitch looks slightly down from above/behind the player
      desired.set(Math.sin(yaw) * Math.cos(pitch), -Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
      desired.multiplyScalar(camDist).add(pivot);
      direction.copy(desired).sub(pivot);
      const distance = direction.length();
      direction.normalize();
      ray.set(pivot, direction);

      let clear = rayBoundsLimit(pivot, direction, distance);
      for (const box of cameraObstacles) {
        if (box.containsPoint(pivot)) continue;
        if (ray.intersectBox(box, hitPoint)) clear = Math.min(clear, pivot.distanceTo(hitPoint) - .24);
      }

      const minDist = 1.45;
      if (clear < distance) {
        const clamped = Math.max(minDist, clear);
        desired.copy(pivot).addScaledVector(direction, clamped);
        // If obstacle forced camera close, elevate slightly over the character so it never clips the head
        if (clear < minDist) {
          const lift = Math.min(1.4, (minDist - clear) * 1.15);
          desired.y += lift;
        }
      }
      desired.y = THREE.MathUtils.clamp(desired.y, 0.35, 3.85);
    } else {
      desired.copy(pivot);
    }

    if (!initialized) { camera.position.copy(desired); initialized = true; }
    else camera.position.lerp(desired, 1 - Math.exp(-dt * 14));

    if (third) {
      // Final anti-clipping safety shell around character's head/body
      const toCam = camera.position.clone().sub(pivot);
      const dist = toCam.length();
      if (dist < 1.2) {
        if (dist < 0.01) toCam.set(0, 0.6, 1);
        toCam.normalize().multiplyScalar(1.2);
        camera.position.copy(pivot).add(toCam);
      }
      camera.lookAt(pivot);
    } else {
      camera.rotation.order = 'YXZ';
      camera.rotation.set(pitch, yaw, 0);
    }
  }
  update(0);
  return {
    camera, position, avatar, update, rebuildAvatar, resetCamera,
    get look() { return { yaw, pitch, dist: camDist }; },
    teleport(x, z) {
      if (!options.bounds && !walkable(x, z)) return false;
      position.set(x, 0, z); avatar.position.copy(position);
      initialized = false;
      return true;
    },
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

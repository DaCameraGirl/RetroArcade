import * as THREE from 'three';
import { Input } from '../core/input.js';
import { Save } from '../core/save.js';
import { avatarArm, loadCustomAvatar, poseAvatarArm } from './avatar.js';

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
  g.fillStyle = 'rgba(19, 30, 48, 0.94)';
  g.strokeStyle = '#9db9d6';
  g.lineWidth = 3;
  g.beginPath();
  g.roundRect(12, 8, 136, 44, 22);
  g.fill();
  g.stroke();
  g.fillStyle = '#f7e8cc';
  g.font = 'bold 26px system-ui, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('YOU', 80, 31);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(0.48, 0.19, 1);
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
    [3.5, 9.2, 1.85, .76], [-3.6, 9.2, .9, .68],
    [-7.7, 7.15, .66, .65], [7.7, 10.1, .95, .73], [-7.7, 10.22, .72, .38],
    [14.5, -2.2, 1.55, 2.4], [15.2, 4.2, 1.4, 2.1],
    [11.2, -2.2, .65, 1.35], [19.4, 4.2, .65, 1.35], [19.4, -5.2, .65, .65],
    [-14.5, -4.4, 1.5, 1.6], [-21.2, 0, 1.8, 1.8], [-14.5, 4.4, 1.5, 1.6],
    [-10.8, -6.8, .9, .6], [-10.8, 6.8, .9, .6],
    [-17.0, -7.8, 3.2, .65], [-17.0, 7.8, 3.2, .65],
    [6.8, -17.0, 1.38, 1.9], [-6.5, -19.0, 3.45, 4.32], [-6.5, -14.5, .84, .58],
  ];
  const camera = new THREE.PerspectiveCamera(68, innerWidth / innerHeight, .1, 100);
  const position = new THREE.Vector3(options.startX ?? 0, 0, options.startZ ?? 7);
  const avatar = new THREE.Group();

  const playerRing = new THREE.Mesh(
    new THREE.RingGeometry(.44, .465, 36),
    new THREE.MeshBasicMaterial({ color: 0xe4c896, side: THREE.DoubleSide, transparent: true, opacity: .56, toneMapped: false })
  );
  playerRing.rotation.x = -Math.PI / 2;
  playerRing.position.y = 0.02;
  playerRing.name = 'player-locator-ring';
  avatar.add(playerRing);

  const youBadge = createYouBadge();
  avatar.add(youBadge);

  scene.add(avatar);

  const DEFAULT_PITCH = -0.18;
  const DEFAULT_DIST = 3.8;
  const THIRD_PITCH = [-.48, .055];
  const FIRST_PITCH = [-1.15, .85];
  let yaw = 0, pitch = DEFAULT_PITCH, targetYaw = 0, targetPitch = DEFAULT_PITCH;
  let camDist = DEFAULT_DIST, targetDist = DEFAULT_DIST;
  let facing = Math.PI, figure = null, animator = null, ready = false, avatarToken = 0, seatArm = null;
  let initialized = false, clock = 0, clearDistance = DEFAULT_DIST, previousView;
  const pivot = new THREE.Vector3();
  const desired = new THREE.Vector3();
  const direction = new THREE.Vector3();
  const ray = new THREE.Ray();
  const hitPoint = new THREE.Vector3();
  const lookPoint = new THREE.Vector3();

  const colliderData = obstacles.map(c => {
    c.group.updateMatrixWorld(true);
    // The neon sprites and spill are not solid cabinet parts.
    const box = options.bounds ? new THREE.Box3().setFromObject(c.group) :
      new THREE.Box3(new THREE.Vector3(-.40, 0, -.44), new THREE.Vector3(.40, 1.90, .46)).applyMatrix4(c.group.matrixWorld);
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    return {
      box: box.clone().expandByScalar(.17),
      cx: center.x,
      cz: center.z,
      hx: options.bounds ? Math.max(.75, size.x * .5 + .32) : size.x * .5 + .27,
      hz: options.bounds ? Math.max(.72, size.z * .5 + .32) : size.z * .5 + .27,
    };
  });
  const cameraObstacles = colliderData.map(d => d.box);
  for (const [x, z, halfX, halfZ] of extraBoxes) {
    const height = !options.bounds && x === -3.6 ? 2.2
      : !options.bounds && (x === 3.5 || x === 6.8) ? 1.9 : 1.05;
    cameraObstacles.push(new THREE.Box3(
      new THREE.Vector3(x - halfX + .08, 0, z - halfZ + .08),
      new THREE.Vector3(x + halfX - .08, height + .17, z + halfZ - .08),
    ));
  }

  function rebuildAvatar(cfg = Save.settings.avatar) {
    const token = ++avatarToken;
    loadCustomAvatar(cfg).then(res => {
      if (token !== avatarToken) return;
      if (figure) avatar.remove(figure);
      figure = res.root;
      animator = res.animator;
      seatArm = null;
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
    const exoticRoom = options.exoticRoom;
    if (options.bounds && !(options.sportsRoom && next.x < -bounds.x) && !(options.recRoom && next.x > bounds.x) && !(exoticRoom && next.z < -bounds.z)) {
      next.x = THREE.MathUtils.clamp(next.x, -bounds.x, bounds.x);
      next.z = THREE.MathUtils.clamp(next.z, -bounds.z, bounds.z);
    } else if (exoticRoom && next.z < -bounds.z) {
      const inExoticArch = next.x >= exoticRoom.archMinX && next.x <= exoticRoom.archMaxX;
      if (position.z >= -bounds.z && !inExoticArch) {
        next.z = -bounds.z;
      } else {
        next.x = THREE.MathUtils.clamp(next.x, exoticRoom.minX, exoticRoom.maxX);
        next.z = THREE.MathUtils.clamp(next.z, exoticRoom.minZ, -bounds.z);
        if (next.z > exoticRoom.jamb && !inExoticArch) next.z = exoticRoom.jamb;
      }
    } else if (next.x > bounds.x) {
      if (position.x <= bounds.x && (next.z < recRoom.archMinZ || next.z > recRoom.archMaxZ)) {
        next.x = bounds.x;
      } else {
        next.x = THREE.MathUtils.clamp(next.x, bounds.x, recRoom.maxX);
        next.z = THREE.MathUtils.clamp(next.z, recRoom.minZ, recRoom.maxZ);
        const jamb = recRoom.jamb ?? 9.3;
        if (next.x < jamb && (next.z < recRoom.archMinZ || next.z > recRoom.archMaxZ)) next.x = jamb;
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
  function insideFloor(x, z, padding = 0) {
    return regions.some(([minX, maxX, minZ, maxZ]) => x >= minX - padding && x <= maxX + padding
      && z >= minZ - padding && z <= maxZ + padding);
  }
  function walkable(x, z) {
    return insideFloor(x, z)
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
    targetYaw = yaw + shortestAngle(yaw, facing + Math.PI);
    targetPitch = DEFAULT_PITCH;
    targetDist = DEFAULT_DIST;
  }

  function rayBoundsLimit(origin, dir, maxDist) {
    const minX = (options.bounds && !options.sportsRoom ? -bounds.x : sportsRoom.minX) - 0.12;
    const maxX = (options.bounds && !options.recRoom ? bounds.x : recRoom.maxX) + 0.12;
    const minZ = -(options.bounds ? (options.exoticRoom ? -options.exoticRoom.minZ : bounds.z) + 0.12 : 24.5);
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
    const third = Save.settings.cam === 'third';
    if (third !== previousView) {
      initialized = false;
      previousView = third;
    }
    if (Input.pressed('camReset')) resetCamera();
    if (Input.look.wheel) targetDist = THREE.MathUtils.clamp(targetDist + Input.look.wheel * 0.38, 2.1, 6.0);
    if (Input.down('zoomIn')) targetDist = THREE.MathUtils.clamp(targetDist - dt * 2.4, 2.1, 6.0);
    if (Input.down('zoomOut')) targetDist = THREE.MathUtils.clamp(targetDist + dt * 2.4, 2.1, 6.0);

    targetYaw -= Input.look.dx * .0024 * Save.settings.sens;
    const [minPitch, maxPitch] = third ? THIRD_PITCH : FIRST_PITCH;
    targetPitch = THREE.MathUtils.clamp(targetPitch - Input.look.dy * .0024 * Save.settings.sens, minPitch, maxPitch);
    const lookSmooth = dt > 0 ? 1 - Math.exp(-dt * 20) : 1;
    yaw += (targetYaw - yaw) * lookSmooth;
    pitch = THREE.MathUtils.clamp(pitch + (targetPitch - pitch) * lookSmooth, minPitch, maxPitch);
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
    let turn = 0;
    if (moved) {
      const targetFacing = Math.atan2(next.x - position.x, next.z - position.z);
      turn = shortestAngle(facing, targetFacing);
      facing += turn * Math.min(1, dt * 14);
    }
    position.copy(next);
    avatar.position.copy(position);
    avatar.rotation.y = facing;
    if (animator) {
      // A sharp change of heading plays a stepping turn before the walk resumes.
      const clip = !moved ? 'Idle' : Math.abs(turn) > .9 && !running && animator.find('TurnLeft')
        ? (turn > 0 ? 'TurnLeft' : 'TurnRight') : running ? 'Running' : 'Walking';
      animator.play(clip, { fade: .15, speed: moved && running ? 1.15 : 1 });
      animator.update(dt);
    }

    avatar.visible = third;
    playerRing.visible = true;
    youBadge.visible = true;
    playerRing.material.opacity = .50 + Math.sin(clock * 3.5) * .08;
    youBadge.position.y = 2.08 + Math.sin(clock * 2.4) * 0.035;

    pivot.copy(position);
    pivot.y += third ? 1.26 : 1.65;
    if (third) {
      direction.set(Math.sin(yaw) * Math.cos(pitch), -Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
      ray.set(pivot, direction);

      let clear = rayBoundsLimit(pivot, direction, camDist);
      if (direction.y > .001) clear = Math.min(clear, (3.65 - pivot.y) / direction.y);
      if (!options.bounds) {
        const samples = Math.max(1, Math.ceil(clear / .1));
        for (let i = 1; i <= samples; i++) {
          const t = clear * i / samples;
          const x = pivot.x + direction.x * t, z = pivot.z + direction.z * t;
          if (!insideFloor(x - .12, z) || !insideFloor(x + .12, z) ||
              !insideFloor(x, z - .12) || !insideFloor(x, z + .12)) {
            clear = Math.max(0, t - .1);
            break;
          }
        }
      }
      for (const box of cameraObstacles) {
        if (!box.containsPoint(pivot) && ray.intersectBox(box, hitPoint)) {
          clear = Math.min(clear, pivot.distanceTo(hitPoint) - .08);
        }
      }

      clear = Math.max(0, clear);
      // Recover along the current clear ray. Interpolating world positions can
      // cut through a wall behind the player while turning past its corner.
      clearDistance = initialized ? Math.min(clear, THREE.MathUtils.lerp(clearDistance, clear, 1 - Math.exp(-dt * 7))) : clear;
      camera.position.copy(pivot).addScaledVector(direction, clearDistance);
      avatar.visible = clearDistance > .74;
      lookPoint.copy(pivot).addScaledVector(direction, -1);
      camera.lookAt(lookPoint);
    } else {
      desired.copy(pivot);
      if (!initialized) camera.position.copy(desired);
      else camera.position.lerp(desired, 1 - Math.exp(-dt * 14));
      camera.rotation.order = 'YXZ';
      camera.rotation.set(pitch, yaw, 0);
    }
    initialized = true;
  }
  update(0);
  return {
    camera, position, avatar, update, rebuildAvatar, resetCamera,
    get look() { return { yaw, pitch, dist: camDist, clearDistance }; },
    teleport(x, z) {
      if (!options.bounds && !walkable(x, z)) return false;
      position.set(x, 0, z); avatar.position.copy(position);
      initialized = false;
      return true;
    },
    sitAt(x, z, rotation, dt) {
      avatar.position.set(x, 0, z);
      avatar.rotation.y = rotation;
      avatar.visible = true;
      playerRing.visible = false;
      youBadge.visible = false;
      if (!animator) return;
      animator.play(animator.find('SitIdle') ? 'SitIdle' : 'Sitting', { fade: .22 });
      animator.update(dt);
    },
    reachAt(target) {
      if (!figure) return;
      seatArm ||= avatarArm(figure, 'Right');
      poseAvatarArm(seatArm, target, new THREE.Vector3(.35, -.72, .18));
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

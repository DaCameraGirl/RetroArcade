import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { canvasTexture } from '../core/assets.js';

const pips = [
  [], [[0, 0]], [[-1, -1], [1, 1]], [[-1, -1], [0, 0], [1, 1]],
  [[-1, -1], [1, -1], [-1, 1], [1, 1]],
  [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]],
  [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]],
];
const faceOrder = [3, 4, 1, 6, 2, 5];
const faceDirections = [
  [1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1],
].map(axis => new THREE.Vector3(...axis));
const halfTurn = Math.PI / 2;
const orientations = [null, [0, 0], [-halfTurn, 0], [0, halfTurn],
  [0, -halfTurn], [halfTurn, 0], [Math.PI, 0]];
export const validDice = faces => Array.isArray(faces) && faces.length === 3 &&
  faces.every(value => Number.isInteger(value) && value >= 1 && value <= 6);

let facesMaterial;
function diceMaterials() {
  facesMaterial ||= faceOrder.map(face => {
    const texture = canvasTexture(128, 128, (g, w, h) => {
      g.fillStyle = '#f8f2e6';
      g.fillRect(0, 0, w, h);
      const rim = g.createLinearGradient(0, 0, w, h);
      rim.addColorStop(0, '#ffffff80');
      rim.addColorStop(.55, '#ffffff00');
      rim.addColorStop(1, '#857d7a40');
      g.fillStyle = rim;
      g.fillRect(0, 0, w, h);
      for (const [x, y] of pips[face]) {
        const cx = w / 2 + x * 30, cy = h / 2 + y * 30;
        const indent = g.createRadialGradient(cx - 2, cy - 3, 1, cx, cy, 10);
        indent.addColorStop(0, '#252c38');
        indent.addColorStop(.78, '#111723');
        indent.addColorStop(.90, '#695f5e');
        indent.addColorStop(1, '#d7ccc0');
        g.fillStyle = indent;
        g.beginPath();
        g.arc(cx, cy, 10, 0, Math.PI * 2);
        g.fill();
      }
    });
    return new THREE.MeshPhysicalMaterial({ map: texture, roughness: .31, clearcoat: .48 });
  });
  return facesMaterial;
}

export function buildDiceTray(count = 3) {
  const group = new THREE.Group();
  const dark = new THREE.MeshStandardMaterial({ color: '#172535', metalness: .28, roughness: .34 });
  const felt = new THREE.MeshStandardMaterial({ color: '#205147', roughness: .94 });
  const metal = new THREE.MeshStandardMaterial({ color: '#b2c4d1', metalness: .69, roughness: .29 });
  const base = new THREE.Mesh(new RoundedBoxGeometry(1.18, .08, .61, 3, .039), dark);
  group.add(base);
  const bed = new THREE.Mesh(new RoundedBoxGeometry(1.09, .03, .53, 3, .014), felt);
  bed.position.y = .041;
  group.add(bed);
  for (const sign of [-1, 1]) {
    const end = new THREE.Mesh(new RoundedBoxGeometry(.054, .093, .56, 3, .02), metal);
    const rail = new THREE.Mesh(new RoundedBoxGeometry(1.12, .077, .039, 3, .018), metal);
    end.position.set(sign * .554, .068, 0);
    rail.position.set(0, .061, sign * .278);
    group.add(end, rail);
  }
  const dice = [];
  const contact = canvasTexture(64, 64, (g, w, h) => {
    const shade = g.createRadialGradient(w / 2, h / 2, 3, w / 2, h / 2, 31);
    shade.addColorStop(0, '#000b');
    shade.addColorStop(1, '#0000');
    g.fillStyle = shade;
    g.fillRect(0, 0, w, h);
  });
  const geometry = new RoundedBoxGeometry(.185, .185, .185, 4, .015);
  for (let i = 0; i < count; i++) {
    const cube = new THREE.Mesh(geometry, diceMaterials());
    const shadow = new THREE.Mesh(new THREE.PlaneGeometry(.28, .28),
      new THREE.MeshBasicMaterial({ map: contact, transparent: true, depthWrite: false }));
    shadow.rotation.x = -halfTurn;
    group.add(cube, shadow);
    dice.push({ cube, shadow });
  }
  const vertical = new THREE.Vector3(0, 1, 0);
  const twist = new THREE.Quaternion();
  const flat = new THREE.Quaternion();
  const spin = new THREE.Quaternion();
  const euler = new THREE.Euler();
  const faceNormal = new THREE.Vector3();
  let state = { faces: [1, 2, 3], rolling: false, started: 0 };
  const elapsed = (now, index) => THREE.MathUtils.clamp((now - state.started - index * 65) / (1400 - index * 42), 0, 1);
  return {
    group,
    set(faces, rolling, now = performance.now()) {
      state = { faces: [...faces], rolling, started: now };
      this.update(now);
    },
    update(now = performance.now()) {
      for (const [i, { cube, shadow }] of dice.entries()) {
        const t = state.rolling ? elapsed(now, i) : 1;
        const impulse = t < .6 ? Math.sin(Math.PI * t / .6) * .205 : Math.abs(Math.sin((t - .6) * Math.PI * 7.5)) * (1 - t) * .17;
        const x = (i - (count - 1) / 2) * (.295 + .033 * Math.sin(Math.PI * t)) + (1 - t) * .092 * Math.sin(t * 14 + i * 2.6);
        const z = .06 * Math.sin(i * 1.93) + (1 - t) * (.15 - .10 * Math.sin(t * 8 + i));
        const [rotX, rotZ] = orientations[state.faces[i]];
        flat.setFromEuler(euler.set(rotX, 0, rotZ));
        twist.setFromAxisAngle(vertical, (i - (count - 1) / 2) * .29 + .19);
        flat.premultiply(twist);
        const travel = 1 - (1 - t) ** 1.8;
        spin.setFromEuler(euler.set((4.5 + i * .8) * travel * Math.PI, i + travel * 8, (4 - i * .44) * travel * Math.PI));
        cube.quaternion.copy(spin).slerp(flat, THREE.MathUtils.smoothstep(t, .67, 1));
        cube.position.set(x, .15 + impulse, z);
        shadow.position.set(x, .057, z);
        shadow.material.opacity = 1 - impulse * 2.6;
      }
    },
    topFaces() {
      return dice.map(({ cube }) => {
        let face = 0, height = -Infinity;
        for (const [i, normal] of faceDirections.entries()) {
          const up = faceNormal.copy(normal).applyQuaternion(cube.quaternion).y;
          if (up > height) { face = faceOrder[i]; height = up; }
        }
        return face;
      });
    },
  };
}

export function viewDiceTray() {
  const canvas = document.createElement('canvas');
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
  } catch {
    return null;
  }
  renderer.setSize(640, 252, false);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  canvas.setAttribute('role', 'img');
  const scene = new THREE.Scene();
  const tray = buildDiceTray();
  const sky = new THREE.HemisphereLight('#f2f8ff', '#546f70', 2.3);
  const key = new THREE.DirectionalLight('#fff5e3', 2.9);
  key.position.set(-1.4, 2, 1.1);
  scene.add(tray.group, sky, key);
  const camera = new THREE.PerspectiveCamera(27, 640 / 252, .1, 10);
  camera.position.set(0, .91, .88);
  camera.lookAt(0, .07, 0);
  let frame;
  return {
    show(container, { faces, rolling }) {
      cancelAnimationFrame(frame);
      container.classList.add('grand-dice-bowl');
      container.append(canvas);
      canvas.setAttribute('aria-label', rolling ? 'Three dice rolling' : 'Dice faces ' + faces.join(', '));
      tray.set(faces, rolling);
      canvas.dataset.topFaces = rolling ? '' : tray.topFaces().join(',');
      const draw = () => {
        tray.update();
        renderer.render(scene, camera);
        if (rolling) frame = requestAnimationFrame(draw);
      };
      draw();
    },
  };
}

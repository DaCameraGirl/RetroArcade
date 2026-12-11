import * as THREE from 'three';
import { canvasTexture } from '../core/assets.js';

export const POCKETS = [0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26];
const RED = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);
export const DOZENS = [['d1', '1st 12'], ['d2', '2nd 12'], ['d3', '3rd 12']];
export const COLUMNS = [['c1', 'Column 1'], ['c2', 'Column 2'], ['c3', 'Column 3']];
export const EVEN_MONEY = [['low', '1–18'], ['even', 'Even'], ['red', 'Red'], ['black', 'Black'], ['odd', 'Odd'], ['high', '19–36']];
const BET_IDS = new Set([...POCKETS.map(String), ...[...DOZENS, ...COLUMNS, ...EVEN_MONEY].map(([id]) => id)]);
export const validRouletteBet = choice => BET_IDS.has(choice);
export const pocketColor = number => number === 0 ? 'green' : RED.has(number) ? 'red' : 'black';
const TAU = Math.PI * 2;
const STEP = TAU / POCKETS.length;
const POCKET_RADIUS = .345;
export const SPIN_MS = 4900;

export function rouletteReturn(choice, number) {
  if (!validRouletteBet(choice)) return 0;
  if (String(number) === choice) return 36;
  if (!number) return 0;
  if (choice === 'd' + Math.ceil(number / 12) || choice === 'c' + ((number - 1) % 3 + 1)) return 3;
  return [pocketColor(number), number % 2 ? 'odd' : 'even', number <= 18 ? 'low' : 'high'].includes(choice) ? 2 : 0;
}

export function rouletteMotion(spin, now) {
  const t = THREE.MathUtils.clamp((now - spin.started) / SPIN_MS, 0, 1);
  const endRotor = spin.rotor + TAU * 1.32;
  const target = endRotor + POCKETS.indexOf(spin.number) * STEP;
  const distance = THREE.MathUtils.euclideanModulo(spin.ball - target, TAU) + TAU * 4;
  const fall = THREE.MathUtils.smoothstep(t, .46, .88);
  const bounce = Math.sin(fall * Math.PI) * Math.abs(Math.sin(fall * Math.PI * 8));
  return {
    rotor: THREE.MathUtils.lerp(endRotor, spin.rotor, (1 - t) ** 2.15),
    angle: target + distance * (1 - t) ** 2.65,
    radius: THREE.MathUtils.lerp(.536, POCKET_RADIUS, fall) + .019 * bounce,
    height: THREE.MathUtils.lerp(.161, .065, fall) + .048 * bounce,
  };
}

const paint = { green: '#237455', red: '#aa293d', black: '#202733' };
const point = (r, a, y) => [Math.sin(a) * r, y, -Math.cos(a) * r];

export function createRouletteWheel() {
  const group = new THREE.Group();
  const rotor = new THREE.Group();
  const silver = new THREE.MeshStandardMaterial({ color: '#b4c6d6', metalness: .69, roughness: .26 });
  const graphite = new THREE.MeshStandardMaterial({ color: '#263145', metalness: .38, roughness: .31 });
  const bronze = new THREE.MeshStandardMaterial({ color: '#c2a875', metalness: .72, roughness: .25 });
  const lathe = (parent, profile, material) => {
    const geom = new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), 96);
    const mesh = new THREE.Mesh(geom, material);
    mesh.receiveShadow = true;
    parent.add(mesh);
  };
  lathe(group, [[.48, -.026], [.57, -.026], [.60, .005], [.613, .09], [.604, .15], [.581, .192], [.566, .192]], graphite);
  lathe(group, [[.597, .198], [.584, .198], [.570, .177], [.547, .167], [.526, .137], [.489, .085], [.455, .057]], silver);
  lathe(rotor, [[.458, .057], [.405, .048], [.28, .047], [.12, .045], [0, .045]], graphite);
  lathe(rotor, [[.27, .055], [.153, .057], [.098, .088], [.056, .134], [.043, .172], [0, .182]], bronze);
  lathe(rotor, [[.225, .061], [.221, .067], [.214, .067], [.210, .061]], silver);
  lathe(rotor, [[.044, .176], [.046, .195], [.037, .211], [.024, .216], [0, .216]], silver);
  group.add(rotor);
  const positions = [], colors = [];
  const dividers = new THREE.InstancedMesh(new THREE.BoxGeometry(.006, .021, .133), silver, POCKETS.length);
  const instance = new THREE.Object3D();
  for (const [i, number] of POCKETS.entries()) {
    const start = (i - .5) * STEP;
    const end = (i + .5) * STEP;
    const a = point(.265, start, .051), b = point(.399, start, .051);
    const c = point(.399, end, .051), d = point(.265, end, .051);
    positions.push(...a, ...b, ...c, ...a, ...c, ...d);
    const tone = new THREE.Color(paint[pocketColor(number)]);
    for (let j = 0; j < 6; j++) colors.push(tone.r, tone.g, tone.b);
    instance.position.set(...point(.33, start, .061));
    instance.rotation.y = -start;
    instance.updateMatrix();
    dividers.setMatrixAt(i, instance.matrix);
  }
  const bedGeometry = new THREE.BufferGeometry();
  bedGeometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  bedGeometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  bedGeometry.computeVertexNormals();
  rotor.add(new THREE.Mesh(bedGeometry, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .48, side: THREE.DoubleSide })), dividers);

  const labels = canvasTexture(1024, 1024, (ctx, w, h) => {
    const mid = w / 2;
    const inside = w * .426, outside = w * .498;
    ctx.font = '700 37px Georgia';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const [i, number] of POCKETS.entries()) {
      const a = i * STEP - Math.PI / 2;
      ctx.beginPath();
      ctx.arc(mid, mid, outside, a - STEP / 2, a + STEP / 2);
      ctx.arc(mid, mid, inside, a + STEP / 2, a - STEP / 2, true);
      ctx.closePath();
      ctx.fillStyle = paint[pocketColor(number)];
      ctx.fill();
      ctx.strokeStyle = '#c7b998';
      ctx.lineWidth = 2.3;
      ctx.stroke();
      ctx.save();
      ctx.translate(mid + Math.cos(a) * w * .462, mid + Math.sin(a) * h * .462);
      ctx.rotate(a + Math.PI / 2);
      ctx.fillStyle = '#fff8e7';
      ctx.fillText(number, 0, 0);
      ctx.restore();
    }
  });
  const plate = new THREE.Mesh(new THREE.PlaneGeometry(.934, .934), new THREE.MeshBasicMaterial({ map: labels, transparent: true, alphaTest: .5 }));
  plate.rotation.x = -Math.PI / 2;
  plate.position.y = .064;
  rotor.add(plate);
  const ball = new THREE.Mesh(new THREE.SphereGeometry(.018, 16, 12),
    new THREE.MeshPhysicalMaterial({ color: '#fff5e2', roughness: .21, clearcoat: .8 }));
  ball.name = 'Roulette ball';
  group.add(ball);
  const rest = { rotor: 0, angle: 0, radius: POCKET_RADIUS, height: .065 };
  return {
    group,
    apply(state = rest) {
      rotor.rotation.y = -state.rotor;
      ball.position.set(...point(state.radius, state.angle, state.height + .012));
      ball.visible = state !== rest;
    },
  };
}

export function focusRoulette(wheel, canvas) {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  } catch {
    return null;
  }
  renderer.setSize(560, 430, false);
  renderer.setClearColor(0x0d1725, 0);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  const scene = new THREE.Scene();
  const ambient = new THREE.HemisphereLight('#e2efff', '#6a737e', 3.2);
  const key = new THREE.DirectionalLight('#fff2d9', 3);
  key.position.set(-.7, 2.5, 1);
  const rim = new THREE.DirectionalLight('#8aafff', 2);
  rim.position.set(1.5, 3, -1.3);
  scene.add(ambient, key, rim);
  const camera = new THREE.PerspectiveCamera(35, 560 / 430, .1, 12);
  camera.position.set(0, 1.92, 1.25);
  camera.lookAt(0, .07, 0);
  return {
    draw() {
      const parent = wheel.group.parent;
      const saved = wheel.group.position.clone();
      scene.add(wheel.group);
      wheel.group.position.set(0, 0, 0);
      renderer.render(scene, camera);
      wheel.group.position.copy(saved);
      parent.add(wheel.group);
    },
    dispose() {
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}

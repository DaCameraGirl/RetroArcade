// Render avatar line-ups with the real runtime (three.js + arcade/js/lobby/avatar.js)
// for art review and QA evidence.
//
//   node tools/render-avatar-lab.mjs <out-dir> [preset ...]
//
// Presets: lineup, faces, motion, hands, outfits-female, outfits-male, hair, mobile.
import { createServer } from 'node:http';
import { mkdir, readFile } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { chromium } from 'playwright';

const root = resolve('arcade');
const out = resolve(process.argv[2] || 'qa/avatar-lab');
const wanted = process.argv.slice(3);
await mkdir(out, { recursive: true });
const mime = { '.html': 'text/html', '.js': 'application/javascript', '.json': 'application/json', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm', '.png': 'image/png' };
const server = createServer(async (req, res) => {
  const { pathname } = new URL(req.url, 'http://localhost');
  if (pathname === '/__avatar_lab.html') {
    res.writeHead(200, { 'Content-Type': 'text/html' });
    return res.end(LAB);
  }
  const file = resolve(root, '.' + pathname);
  try {
    if (!file.startsWith(root + sep)) throw new Error('outside');
    const bytes = await readFile(file);
    res.writeHead(200, { 'Content-Type': mime[extname(file)] || 'application/octet-stream' });
    res.end(bytes);
  } catch { res.writeHead(404).end(); }
});
await new Promise(ok => server.listen(0, '127.0.0.1', ok));

const LAB = `<!doctype html><html><body style="margin:0;background:#20232a">
<canvas id="c"></canvas>
<script type="importmap">{"imports":{"three":"./vendor/three/build/three.module.js","three/addons/":"./vendor/three/examples/jsm/"}}</script>
<script type="module">
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { loadCustomAvatar, avatarArm, poseAvatarFingers } from './js/lobby/avatar.js';
const canvas = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.enabled = true;
const pmrem = new THREE.PMREMGenerator(renderer);
window.renderLab = async ({ width, height, looks, spacing = .85, clip = 'Idle', time = .5, view = 'body', yaw = 0, grip }) => {
  renderer.setSize(width, height, false);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x2a2e36);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), .04).texture;
  scene.environmentIntensity = .55;
  const key = new THREE.DirectionalLight(0xfff1e6, 2.4); key.position.set(2.5, 4, 4); key.castShadow = true; scene.add(key);
  const rim = new THREE.DirectionalLight(0xcfe0ff, 1.2); rim.position.set(-3, 3, -3); scene.add(rim);
  scene.add(new THREE.HemisphereLight(0xf4f6ff, 0x5a5560, .7));
  const floor = new THREE.Mesh(new THREE.CircleGeometry(20, 48), new THREE.MeshStandardMaterial({ color: 0x3b404a, roughness: .8 }));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
  const avatars = await Promise.all(looks.map(look => loadCustomAvatar(look)));
  const n = avatars.length;
  avatars.forEach(({ root, animator }, i) => {
    root.position.x = (i - (n - 1) / 2) * spacing;
    root.rotation.y = yaw;
    scene.add(root);
    animator.play(clip, { fade: 0 });
    animator.mixer.setTime(time);
    if (grip) for (const side of ['Left', 'Right']) poseAvatarFingers(avatarArm(root, side), grip);
  });
  scene.updateMatrixWorld(true);
  const cam = new THREE.PerspectiveCamera(view === 'face' ? 22 : view === 'hands' ? 30 : 30, width / height, .05, 50);
  const head = avatars[0].root.getObjectByName('LeftEye').getWorldPosition(new THREE.Vector3());
  const span = (n - 1) * spacing;
  if (view === 'face') { cam.position.set(0, head.y + .01, .55 + span * 1.25); cam.lookAt(0, head.y - .02, 0); }
  else if (view === 'hands') { cam.position.set(0, 1.0, 1.4 + span); cam.lookAt(0, .9, 0); }
  else { cam.position.set(0, 1.0, 2.9 + span * 1.25); cam.lookAt(0, .88, 0); }
  renderer.render(scene, cam);
  return canvas.toDataURL('image/png');
};
window.labReady = true;
</script></body></html>`;

const F = (o = {}) => ({ gender: 'female', ...o });
const M = (o = {}) => ({ gender: 'male', ...o });
const PRESETS = {
  lineup: { width: 1600, height: 900, spacing: .78, looks: [
    F({ skinColor: '#f6dccb', hairStyle: 'long', hairColor: '#c9a36b', outfit: 'casual', clothingColor: '#f3efe7' }),
    M({ skinColor: '#ecc4a8', hairStyle: 'default', hairColor: '#33241b', outfit: 'jacket', clothingColor: '#1f2a44' }),
    F({ skinColor: '#c48c6a', hairStyle: 'ponytail', hairColor: '#17110e', outfit: 'smart', clothingColor: '#6e1f36' }),
    M({ skinColor: '#7e4e36', hairStyle: 'afro', hairColor: '#17110e', outfit: 'longsleeve', clothingColor: '#7fa6cf' }),
    F({ skinColor: '#5b3625', hairStyle: 'braid', hairColor: '#17110e', outfit: 'sport', clothingColor: '#1d5c4d' }),
    M({ skinColor: '#d9a688', hairStyle: 'short', hairColor: '#5c3f2b', outfit: 'summer', clothingColor: '#c98f9e', glasses: 'round' }),
  ] },
  faces: { width: 1600, height: 700, spacing: .3, view: 'face', time: .2, looks: [
    F({ skinColor: '#f6dccb', hairStyle: 'long', hairColor: '#c9a36b', eyeColor: '#2f5d86' }),
    M({ skinColor: '#ecc4a8', hairColor: '#33241b', eyeColor: '#3f6f4c' }),
    F({ skinColor: '#c48c6a', hairStyle: 'ponytail', hairColor: '#17110e' }),
    M({ skinColor: '#5b3625', hairStyle: 'afro', hairColor: '#17110e' }),
    F({ skinColor: '#3f261b', hairStyle: 'bob', hairColor: '#17110e', jewelry: 'earrings' }),
  ] },
  motion: ['Idle', 'Walking', 'Running', 'TurnLeft', 'SitIdle'].map(clip => ({ name: 'motion-' + clip, width: 900, height: 700, spacing: .9, yaw: -1.0, clip, time: .35,
    looks: [F({ hairStyle: 'long', outfit: 'casual' }), M({ outfit: 'jacket' })] })),
  hands: { width: 1200, height: 700, view: 'hands', spacing: .8, grip: [.4, .57, .69, .76, .8], looks: [F(), M()] },
  'outfits-female': { width: 1800, height: 900, spacing: .72, looks: ['casual', 'longsleeve', 'smart', 'sport', 'jacket', 'summer'].map(outfit => F({ outfit, hairStyle: 'ponytail' })) },
  'outfits-male': { width: 1800, height: 900, spacing: .72, looks: ['casual', 'longsleeve', 'smart', 'sport', 'jacket', 'summer'].map(outfit => M({ outfit })) },
  hair: { width: 1800, height: 700, spacing: .32, view: 'face', yaw: .6, looks: ['default', 'short', 'bob', 'long', 'ponytail', 'braid', 'afro', 'cap', 'beanie', 'headphones', 'crown'].map((hairStyle, i) => (i % 2 ? M : F)({ hairStyle })) },
};

const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage();
const errors = [];
page.on('pageerror', e => errors.push(e.message));
page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
await page.goto(`http://127.0.0.1:${server.address().port}/__avatar_lab.html`);
await page.waitForFunction(() => window.labReady);
const jobs = Object.entries(PRESETS).filter(([k]) => !wanted.length || wanted.includes(k))
  .flatMap(([k, v]) => (Array.isArray(v) ? v : [{ ...v, name: k }]));
for (const job of jobs) {
  const started = Date.now();
  const data = await page.evaluate(spec => window.renderLab(spec), job);
  const file = resolve(out, `${job.name}.png`);
  await import('node:fs/promises').then(fs => fs.writeFile(file, Buffer.from(data.split(',')[1], 'base64')));
  console.log('rendered', file, Date.now() - started, 'ms');
}
if (errors.length) console.log('page errors:', errors.slice(0, 8));
await browser.close();
server.close();

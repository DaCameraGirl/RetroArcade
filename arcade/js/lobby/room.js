import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { GAMES, CABINET_GAMES, PRIZES } from '../data.js';
import { pbr, model, canvasTexture, Animator } from '../core/assets.js';
import { buildCabinet } from './cabinet.js';
import { glowSprite } from '../core/fx.js';
import { sideArtTexture, drawAttract } from './art.js';
import { Save } from '../core/save.js';
import { loadCustomAvatar } from './avatar.js';
import { batchStatic, createLightPool, collectPointLights } from '../core/batch.js';

const box = (scene, size, pos, mat) => {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), mat);
  mesh.position.set(...pos); mesh.receiveShadow = true; scene.add(mesh); return mesh;
};
const neon = color => new THREE.MeshBasicMaterial({ color, toneMapped: false });

function showroomMarble() {
  const tex = canvasTexture(512, 512, (g, w, h) => {
    g.fillStyle = '#141b25';
    g.fillRect(0, 0, w, h);
    for (let row = 0; row < 3; row++) for (let col = 0; col < 3; col++) {
      const size = w / 3, x = col * size, y = row * size;
      g.save();
      g.beginPath();
      g.rect(x + .8, y + .8, size - 1.6, size - 1.6);
      g.clip();
      const tint = (col * 13 + row * 5) % 9;
      const tone = g.createLinearGradient(x, y, x + size, y + size);
      tone.addColorStop(0, `hsl(224 21% ${14 + tint}%)`);
      tone.addColorStop(1, `hsl(213 27% ${8 + tint}%)`);
      g.fillStyle = tone;
      g.fillRect(x, y, size, size);
      for (let vein = 0; vein < 12; vein++) {
        const a = (vein * 41 + col * 19 + row * 37) % 196 - 12;
        const displacement = Math.sin(vein * 4.37 + col * 9 + row) * 45;
        g.beginPath();
        g.moveTo(x - 8, y + a);
        g.bezierCurveTo(x + 38, y + a - 25 + displacement, x + 91, y + a - 54, x + size + 5, y + a - 85 - displacement);
        g.strokeStyle = vein % 4 ? 'rgba(134,159,186,.07)' : 'rgba(211,221,233,.28)';
        g.lineWidth = vein % 4 ? 3 + vein % 4 : .82;
        g.stroke();
      }
      g.restore();
    }
  });
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 5);
  return new THREE.MeshPhysicalMaterial({ map: tex, roughness: .30, metalness: .06, clearcoat: .72, clearcoatRoughness: .24 });
}

function stoneTileMaterial() {
  const tex = canvasTexture(256, 256, (g, w, h) => {
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
      g.fillStyle = ['#354052', '#414c62', '#252e3d', '#353a4a'][(x * 3 + y * 5) % 4];
      g.fillRect(x * 64 + 1, y * 64 + 1, 63, 63);
    }
  });
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 1.5);
  return new THREE.MeshStandardMaterial({ map: tex, roughness: .54 });
}

function entranceArch(scene, x, z, rotation, width, stone, metal, accent) {
  const portal = new THREE.Group();
  portal.position.set(x, 0, z);
  portal.rotation.y = rotation;
  scene.add(portal);
  const half = width / 2;
  const spring = 2.59;
  const rise = .94;
  const infill = new THREE.Shape();
  infill.moveTo(-half, 3.72);
  infill.lineTo(half, 3.72);
  infill.lineTo(half, spring);
  infill.absellipse(0, spring, half, rise, 0, Math.PI, false);
  infill.closePath();
  const spandrel = new THREE.Mesh(new THREE.ExtrudeGeometry(infill, {
    depth: .28, bevelEnabled: false, curveSegments: 24,
  }), stone);
  spandrel.position.z = -.14;
  spandrel.receiveShadow = true;
  portal.add(spandrel);

  const edge = [];
  for (let i = 0; i <= 48; i++) {
    const angle = i * Math.PI / 48;
    edge.push(new THREE.Vector3(half * Math.cos(angle), spring + rise * Math.sin(angle), .172));
  }
  const moulding = new THREE.CatmullRomCurve3([
    new THREE.Vector3(half, .12, .172),
    new THREE.Vector3(half, spring - .07, .172),
    ...edge,
    new THREE.Vector3(-half, spring - .07, .172),
    new THREE.Vector3(-half, .12, .172),
  ], false, 'centripetal');
  portal.add(new THREE.Mesh(new THREE.TubeGeometry(moulding, 76, .039, 8), metal));
  for (const side of [-1, 1]) {
    box(portal, [.12, .92, .065], [side * (half + .13), 1.88, .17], accent);
    box(portal, [.20, .065, .09], [side * (half + .13), 1.38, .17], metal);
  }
}

function fitShowroomMillwork(scene, wallMetal, champagne, ceiling, opal) {
  const rib = new THREE.InstancedMesh(new THREE.BoxGeometry(.052, 3.42, .065), wallMetal, 72);
  const frame = new THREE.Matrix4();
  for (let i = 0; i < rib.count; i++) {
    const bay = Math.floor(i / 18);
    const center = [-7.15, -3.55, 3.55, 7.15][bay];
    frame.makeTranslation(center + (i % 18 - 8.5) * .13, 1.83, 10.795);
    rib.setMatrixAt(i, frame);
  }
  rib.receiveShadow = true;
  scene.add(rib);
  for (const x of [-7.15, -3.55, 3.55, 7.15]) {
    box(scene, [2.42, .085, .14], [x, 3.56, 10.80], champagne);
    box(scene, [2.42, .16, .17], [x, .12, 10.79], wallMetal);
  }
  for (const x of [-3.98, 3.98]) {
    for (const z of [-8, -4, 0, 4, 8]) {
      box(scene, [3.46, .065, 3.45], [x, 4.94, z], ceiling);
      for (const side of [-1, 1]) {
        box(scene, [.045, .064, 3.42], [x + 1.65 * side, 4.91, z], champagne);
        box(scene, [3.33, .064, .045], [x, 4.91, z + 1.65 * side], champagne);
      }
      box(scene, [1.58, .038, .14], [x, 4.88, z], opal);
    }
  }
  for (const x of [-3.28, -3.17, 3.17, 3.28]) {
    box(scene, [.026, .002, 17.6], [x, .0015, .20], champagne);
  }
}

function sportsBanquettes(scene, metal, trim) {
  const leather = new THREE.MeshStandardMaterial({ color: 0x253e50, roughness: .56 });
  const cushions = new THREE.InstancedMesh(new RoundedBoxGeometry(.477, .12, .60, 2, .048), leather, 24);
  const backs = new THREE.InstancedMesh(new RoundedBoxGeometry(.477, .46, .17, 2, .058), leather, 24);
  const matrix = new THREE.Matrix4();
  for (const [row, side] of [-1, 1].entries()) {
    const z = side * 7.8;
    box(scene, [5.98, .32, .57], [-17, .16, z], metal);
    box(scene, [6.02, .05, .63], [-17, .32, z], trim);
    for (let i = 0; i < 12; i++) {
      const x = -17 + (i - 5.5) * .49;
      matrix.makeTranslation(x, .405, z);
      cushions.setMatrixAt(row * 12 + i, matrix);
      matrix.makeTranslation(x, .64, z + side * .23);
      backs.setMatrixAt(row * 12 + i, matrix);
    }
  }
  cushions.receiveShadow = backs.receiveShadow = true;
  scene.add(cushions, backs);
}

export function createRoom({ touchLighting = false } = {}) {
  const scene = new THREE.Scene(); scene.background = new THREE.Color('#151b29');
  scene.fog = new THREE.FogExp2('#151b29', 0.013);
  const hemi = new THREE.HemisphereLight(0xe9f2ff, 0x384359, 1.28);
  scene.add(hemi);
  const fill = new THREE.DirectionalLight(0xf2f3ff, .76); fill.position.set(5, 10, 3); scene.add(fill);
  const brass = new THREE.MeshStandardMaterial({ color: 0xaebcc8, metalness: .74, roughness: .30 });
  const walnut = pbr('brushed', { repeat: 3, color: 0x454a58, roughness: .51, metal: true });
  const opal = new THREE.MeshStandardMaterial({ color: 0xebf3ff, emissive: 0x8cabed, emissiveIntensity: .64, roughness: .40 });
  const ceiling = new THREE.MeshStandardMaterial({ color: 0x303747, roughness: .74 });
  for (const [x, z, color] of [[-5,-5,0x789fea],[5,-5,0xb59ced],[-5,4,0x72b9a8],[5,4,0x9bbdff],[0,-9,0xded7c2],[0,8,0xd8e3ff]]) {
    const light = new THREE.PointLight(color, 16, 11, 2);
    light.position.set(x, 4.15, z);
    scene.add(light);
  }
  box(scene, [18, .16, 22], [0, -.08, 0], showroomMarble());
  box(scene, [7.2, .02, 2.5], [0, .012, -9.65], stoneTileMaterial());
  const wall = pbr('plaster', { color: 0x525b6c, repeat: 3, roughness: .82 });
  // North wall with 2 grand archways: Bowling Alley (x = -8.2..-4.8) & Motorsport Pavilion (x = 4.8..8.2)
  box(scene, [.8, 5, .25], [-8.6, 2.5, -11], wall);
  box(scene, [9.6, 5, .25], [0, 2.5, -11], wall);
  box(scene, [.8, 5, .25], [8.6, 2.5, -11], wall);
  box(scene, [3.4, 1.4, .25], [-6.5, 4.3, -11], wall);
  box(scene, [3.4, 1.4, .25], [6.5, 4.3, -11], wall);
  for (const ax of [-6.5, 6.5]) {
    box(scene, [.18, 3.6, .3], [ax - 1.7, 1.8, -11], walnut);
    box(scene, [.18, 3.6, .3], [ax + 1.7, 1.8, -11], walnut);
    box(scene, [3.55, .18, .3], [ax, 3.6, -11], brass);
  }
  box(scene, [18, 5, .25], [0, 2.5, 11], wall);
  // West wall with 3.4m archway (z = 2.7..6.1) leading to the Premium Sports Pavilion
  box(scene, [.25, 5, 13.7], [-9, 2.5, -4.15], wall);
  box(scene, [.25, 5, 4.9], [-9, 2.5, 8.55], wall);
  box(scene, [.25, 1.4, 3.4], [-9, 4.3, 4.4], wall);
  box(scene, [.3, 3.6, .18], [-9, 1.8, 2.7], walnut);
  box(scene, [.3, 3.6, .18], [-9, 1.8, 6.1], walnut);
  box(scene, [.3, .18, 3.55], [-9, 3.6, 4.4], brass);
  // East wall with 3.6m archway (z = 5.8..9.4) leading to the Recreation Room
  box(scene, [.25, 5, 16.8], [9, 2.5, -2.6], wall);
  box(scene, [.25, 5, 1.6], [9, 2.5, 10.2], wall);
  box(scene, [.25, 1.4, 3.6], [9, 4.3, 7.6], wall);
  box(scene, [.3, 3.6, .18], [9, 1.8, 5.8], walnut);
  box(scene, [.3, 3.6, .18], [9, 1.8, 9.4], walnut);
  box(scene, [.3, .18, 3.75], [9, 3.6, 7.6], brass);
  box(scene, [18, .15, 22], [0, 5.08, 0], ceiling);
  const chandelier = new THREE.Group();
  chandelier.position.set(0, 4.56, -.8);
  scene.add(chandelier);
  const crystal = new THREE.MeshPhysicalMaterial({ color: 0xe2e9f8, roughness: .17, metalness: .18, clearcoat: .86, emissive: 0xc6ddff, emissiveIntensity: .16 });
  const champagne = new THREE.MeshStandardMaterial({ color: 0xd8c7ac, metalness: .82, roughness: .26 });
  const portals = [
    [-6.5, -11, 0, 3.4, 0x276c5d], [6.5, -11, 0, 3.4, 0x305389],
    [-9, 4.4, Math.PI / 2, 3.4, 0x3a678c], [9, 7.6, -Math.PI / 2, 3.6, 0x634880],
  ];
  for (const [x, z, rotation, width, color] of portals) {
    const inset = new THREE.MeshStandardMaterial({ color, roughness: .49, metalness: .24 });
    entranceArch(scene, x, z, rotation, width, walnut, brass, inset);
  }
  fitShowroomMillwork(scene, walnut, champagne, ceiling, opal);
  const frame = new THREE.Object3D();
  for (const [radius, height, count] of [[1.08, .03, 34], [.72, -.20, 26], [.39, -.43, 18]]) {
    const band = new THREE.Mesh(new THREE.TorusGeometry(radius, .035, 8, 56), champagne);
    band.rotation.x = Math.PI / 2;
    band.position.y = height;
    chandelier.add(band);
    const glasses = new THREE.InstancedMesh(new THREE.CylinderGeometry(.033, .040, .36, 6), crystal, count);
    for (let i = 0; i < count; i++) {
      const angle = i * Math.PI * 2 / count;
      frame.position.set(Math.cos(angle) * radius, height - .165, Math.sin(angle) * radius);
      frame.updateMatrix();
      glasses.setMatrixAt(i, frame.matrix);
    }
    chandelier.add(glasses);
  }
  const chandelierLight = new THREE.PointLight(0xe8ecff, 17, 8, 2);
  chandelierLight.position.y = -.54;
  chandelier.add(chandelierLight);
  for (const x of [-8.8, 8.8]) {
    if (x < 0) {
      box(scene, [.08, .12, 13.7], [x, 1.45, -4.15], walnut);
      box(scene, [.1, .1, 13.7], [x, .25, -4.15], brass);
      box(scene, [.08, .12, 4.9], [x, 1.45, 8.55], walnut);
      box(scene, [.1, .1, 4.9], [x, .25, 8.55], brass);
    } else {
      box(scene, [.08, .12, 16.8], [x, 1.45, -2.6], walnut);
      box(scene, [.1, .1, 16.8], [x, .25, -2.6], brass);
    }
    for (let z = -9; z <= 9; z += 3) {
      if (x < 0 ? z > 2.6 && z < 6.2 : z > 5.7 && z < 9.5) continue;
      box(scene, [.32, 4.5, .32], [x, 2.25, z], walnut);
      box(scene, [.13, .50, .22], [x * .968, 2.9, z], opal);
      for (const y of [2.64, 3.16]) box(scene, [.16, .04, .25], [x * .968, y, z], brass);
    }
  }
  for (const x of [-5.9, -2.1, 2.1, 5.9]) box(scene, [.26, .28, 22], [x, 4.91, 0], walnut);
  for (let z = -10; z <= 10; z += 4) {
    box(scene, [18, .28, .24], [0, 4.91, z], walnut);
    for (const x of [-4, 4]) {
      box(scene, [1.35, .10, .32], [x, 4.93, z + .65], brass);
      box(scene, [1.20, .055, .24], [x, 4.86, z + .65], opal);
    }
  }

  // Front retro video monitor wall (4x2 screen grid).
  const videoCanvas = document.createElement('canvas'); videoCanvas.width = 512; videoCanvas.height = 256;
  const videoTex = new THREE.CanvasTexture(videoCanvas); videoTex.colorSpace = THREE.SRGBColorSpace;
  box(scene, [5.9, 2.65, .24], [0, 1.65, -10.76], pbr('brushed', { color: 0x1a152b, metal: true }));
  const videoWall = new THREE.Mesh(new THREE.PlaneGeometry(5.5, 2.3), new THREE.MeshBasicMaterial({ map: videoTex, toneMapped: false }));
  videoWall.position.set(0, 1.65, -10.62); scene.add(videoWall);

  // Cabinets face the center aisle in two outer banks (9 left, 9 right) + center island (7).
  const cabinets = CABINET_GAMES.map((game, i) => {
    const cabinet = buildCabinet(game);
    let cx, cz, ry, px, pSide;
    if (i < 18) {
      const side = i < 9 ? -1 : 1;
      const lane = i < 9 ? i : i - 9;
      cx = side * 6.5;
      cz = -8.2 + lane * 1.95;
      ry = side < 0 ? Math.PI / 2 : -Math.PI / 2;
      px = side * 8.74;
      pSide = side;
    } else {
      const j = i - 18;
      const side = j % 2 === 0 ? -1 : 1;
      const lane = Math.floor(j / 2);
      cx = side * 0.85;
      cz = -5.8 + lane * 2.4;
      ry = side < 0 ? -Math.PI / 2 : Math.PI / 2;
      px = null;
      pSide = side;
    }
    cabinet.group.position.set(cx, 0, cz);
    cabinet.group.rotation.y = ry;
    scene.add(cabinet.group);
    if (px !== null && !(pSide === -1 && cz > 2.2 && cz < 6.4)) {
      const posterTex = sideArtTexture(game);
      const poster = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 1.65), new THREE.MeshStandardMaterial({ map: posterTex, emissiveMap: posterTex, emissive: 0xffffff, emissiveIntensity: .3, roughness: .38, side: THREE.DoubleSide }));
      poster.position.set(px, 3.55, cz); poster.rotation.y = ry; scene.add(poster);
      box(scene, [.06, 1.79, 1.34], [pSide * 8.81, 3.55, cz], brass);
    }
    return cabinet;
  });
  const upholsteryMat = new THREE.MeshStandardMaterial({ color: 0x233d56, roughness: .74 });
  const stoolTop = new THREE.LatheGeometry([
    [0, .525], [.25, .525], [.28, .56], [.283, .615], [.258, .655], [.21, .668], [0, .677],
  ].map(([r, y]) => new THREE.Vector2(r, y)), 32);
  const stoolColumn = new THREE.LatheGeometry([
    [0, .02], [.23, .02], [.247, .034], [.238, .046], [.15, .061], [.043, .081], [.043, .539], [0, .539],
  ].map(([r, y]) => new THREE.Vector2(r, y)), 28);
  const footrest = new THREE.TorusGeometry(.177, .012, 8, 28);
  footrest.rotateX(Math.PI / 2);
  footrest.translate(0, .225, 0);
  for (const [geometry, material] of [[stoolTop, upholsteryMat], [stoolColumn, brass], [footrest, brass]]) {
    const count = Math.min(18, CABINET_GAMES.length);
    const seats = new THREE.InstancedMesh(geometry, material, count);
    const transform = new THREE.Matrix4();
    for (let i = 0; i < count; i++) {
      transform.makeTranslation(i < 9 ? -4.8 : 4.8, 0, -8.2 + i % 9 * 1.95);
      seats.setMatrixAt(i, transform);
    }
    scene.add(seats);
  }
  for (const [x, z] of [[-7.8, -9.4], [7.8, -9.4], [-7.8, 9.3], [7.8, 9.3], [-8.1, 0], [8.1, 0]]) {
    model('plant', { height: 1.45 }).then(figure => { figure.position.set(x, 0, z); scene.add(figure); }).catch(() => {});
    const lamp = glowSprite('#ffdaaa', .65, .12); lamp.position.set(x, 1.5, z); scene.add(lamp);
  }

  // Animated CC0 arcade patrons + walking NPCs + Prize & Concession Attendants.
  const npcs = [];
  const walkers = [];
  const spawnNpc = (asset, h, x, y, z, ry, clip) => {
    model(asset, { height: h }).then(figure => {
      figure.position.set(x, y, z); figure.rotation.y = ry; scene.add(figure);
      const anim = new Animator(figure); anim.play(clip, { fade: 0 }); npcs.push(anim);
    }).catch(() => {});
  };
  const spawnWalker = (asset, h, x, zMin, zMax, speed, phase = 0, tint = null) => {
    const load = typeof asset === 'string' ? model(asset, { height: h }) : loadCustomAvatar(asset).then(res => res.root);
    load.then(figure => {
      if (tint) {
        figure.traverse(o => {
          if (!o.isMesh || !o.material) return;
          const mats = Array.isArray(o.material) ? o.material : [o.material];
          for (const m of mats) {
            if ((m.name || '').toLowerCase() === 'shirt') m.color?.setHex?.(tint);
          }
        });
      }
      figure.position.set(x, 0, zMin); scene.add(figure);
      const anim = new Animator(figure); anim.play('Walking', { fade: 0 }); npcs.push(anim);
      walkers.push({ figure, anim, zMin, zMax, speed, dir: 1, pauseTimer: phase });
    }).catch(() => {});
  };
  // Patrolling visitors who walk between cabinets and pause to watch/play
  // A resort guest built from the same realistic avatar rig as the player.
  spawnWalker({ gender: 'male', outfit: 'jacket', hairStyle: 'default', skinColor: '#bd8461', hairColor: '#17110e', clothingColor: '#1f2a44', pantsColor: '#2e333c' }, 0, -3.1, -7.2, 6.2, 1.45, 0);
  spawnWalker('cat', 1.12, 3.1, -6.5, 5.5, 1.25, 2.2);
  spawnWalker({ gender: 'female', outfit: 'smart', hairStyle: 'bob', skinColor: '#7a4a33', hairColor: '#17110e', clothingColor: '#f3efe7', pantsColor: '#1a2033', jewelry: 'earrings' }, 0, 3.1, -3.5, 7.2, 1.15, 4.1);
  // Playing/socializing patrons & attendants
  spawnNpc('astronaut', 1.62, 0, -5.2, 1.15, -Math.PI / 2, 'Idle');
  spawnNpc('robot', 1.5, 0, -3.5, 7.8, Math.PI * .75, 'Dance');
  spawnNpc('rabbit', 1.35, 0, 3.5, 10.1, Math.PI, 'Wave'); // Prize Counter Attendant
  spawnNpc('raccoon', 1.3, 0, 7.7, 10.4, Math.PI, 'Wave'); // Concession Stand Attendant
  // Seated/lounging spectators on Rec Room couches
  spawnNpc('duck', 0.85, 0.36, 11.2, -2.2, Math.PI / 2, 'Idle');
  spawnNpc('birb', 0.85, 0.36, 19.4, 4.2, -Math.PI / 2, 'Idle');

  // Interactive Concession Vending Machine & Snack Stand
  box(scene, [1.2, 2.1, .85], [-7.7, 1.05, 7.5], pbr('brushed', { color: 0x203258, metal: true }));
  box(scene, [.95, 1.2, .06], [-7.7, 1.25, 7.05], neon('#8fb3d9'));
  for (let row = 0; row < 3; row++) for (let col = 0; col < 3; col++) {
    const can = new THREE.Mesh(new THREE.CylinderGeometry(.07, .07, .18, 8), neon(['#c48b9f', '#8fb3d9', '#d8bd72'][(row + col) % 3]));
    can.position.set(-7.95 + col * .25, .85 + row * .35, 7.0); scene.add(can);
  }
  box(scene, [1.4, 1.0, .95], [7.7, .5, 10.1], pbr('laminate', { color: 0x2c3446 }));
  box(scene, [1.4, .08, 1.0], [7.7, 1.04, 10.1], neon('#d8bd72'));
  const popcornCup = new THREE.Mesh(new THREE.CylinderGeometry(.14, .1, .28, 10), new THREE.MeshStandardMaterial({ color: 0xff3b52, roughness: .4 }));
  popcornCup.position.set(7.45, 1.22, 9.9); scene.add(popcornCup);

  // Interactive Dressing Room / Full-Body Mirror Booth
  box(scene, [1.3, 2.35, .2], [-7.7, 1.18, 10.3], pbr('brushed', { color: 0x1e1b4b, metal: true }));
  const mirrorPane = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 1.95), new THREE.MeshPhysicalMaterial({ color: 0x99f6ff, metalness: .92, roughness: .06, clearcoat: 1 }));
  mirrorPane.position.set(-7.7, 1.18, 10.18); mirrorPane.rotation.y = Math.PI; scene.add(mirrorPane);
  box(scene, [1.18, .08, .12], [-7.7, 2.28, 10.22], neon('#c48b9f'));

  // Hidden Golden Master Token Secret
  const secretToken = new THREE.Mesh(
    new THREE.CylinderGeometry(.22, .22, .06, 16),
    new THREE.MeshStandardMaterial({ color: 0xffd23f, emissive: 0x805500, metalness: .95, roughness: .15 })
  );
  secretToken.rotation.x = Math.PI / 2;
  secretToken.position.set(-8.2, .55, -9.8);
  scene.add(secretToken);

  const sign = (text, pos, color, w = 5.5, h = 1.03) => {
    const c = document.createElement('canvas'); c.width = 1024; c.height = 192;
    const g = c.getContext('2d'); g.fillStyle = '#141a26'; g.fillRect(0, 0, 1024, 192);
    g.strokeStyle = '#c9ab6e'; g.lineWidth = 5; g.strokeRect(8, 8, 1008, 176);
    g.fillStyle = new THREE.Color(color).lerp(new THREE.Color('#f8e9cd'), .85).getStyle(); g.font = '600 76px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 512, 96, 940);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: Object.assign(new THREE.CanvasTexture(c), { colorSpace: THREE.SRGBColorSpace }), toneMapped: false }));
    m.position.set(...pos); scene.add(m); return m;
  };
  sign('RETROARCADE GRAND', [0, 3.65, -10.82], '#e3eaff', 6.1, .95);
  sign('SNACKS', [7.7, 2.0, 10.7], '#d8bd72', 1.5, .42).rotation.y = Math.PI;
  sign('SODA', [-7.7, 2.35, 7.5], '#8fb3d9', 1.2, .35).rotation.y = Math.PI;
  sign('DRESSING ROOM', [-7.7, 2.65, 10.2], '#c48b9f', 1.9, .38).rotation.y = Math.PI;
  sign('REC ROOM · BILLIARDS', [8.84, 4.15, 7.6], '#8fb3d9', 3.4, .65).rotation.y = -Math.PI / 2;
  sign('SPORTS PAVILION', [-8.84, 4.15, 4.4], '#6fae8c', 3.3, .65).rotation.y = Math.PI / 2;
  sign('BOWLING ALLEY', [-6.5, 4.25, -10.82], '#d8bd72', 3.2, .62);
  sign('MOTORSPORT PAVILION', [6.5, 4.25, -10.82], '#8fb3d9', 3.5, .62);

  // Championship Bowling Alley Wing (x = -12.5..-1.5, z = -25..-11)
  box(scene, [11, .16, 14], [-7, -.08, -18], pbr('wood', { color: 0x2b3240, repeat: 4 }));
  box(scene, [11, .15, 14], [-7, 5.08, -18], pbr('ceiling', { repeat: 4, color: 0x160d28 }));
  box(scene, [11, 5, .25], [-7, 2.5, -25], wall);
  box(scene, [.25, 5, 14], [-12.5, 2.5, -18], wall);
  box(scene, [.25, 5, 14], [-1.5, 2.5, -18], wall);
  const bowlLight = new THREE.PointLight(0xffe49a, 12, 14, 1.8); bowlLight.position.set(-7, 4.1, -18); scene.add(bowlLight);
  sign('CHAMPIONSHIP BOWLING', [-7, 4.1, -24.82], '#d8bd72', 4.6, .75);
  const bowlStationGroup = new THREE.Group(); bowlStationGroup.position.set(-6.5, 0, -16.5);
  for (const lx of [-2.4, 0, 2.4]) {
    const ln = new THREE.Mesh(new THREE.BoxGeometry(1.5, .06, 8.2), pbr('wood', { color: 0xd8c9ad, repeat: 3 }));
    ln.position.set(lx, .03, -2.5); bowlStationGroup.add(ln);
    const gt = new THREE.Mesh(new THREE.BoxGeometry(1.75, .02, 8.2), walnut);
    gt.position.set(lx, .01, -2.5); bowlStationGroup.add(gt);
    for (let r = 0; r < 3; r++) for (let c = 0; c <= r; c++) {
      const pm = new THREE.Mesh(new THREE.CylinderGeometry(.05, .08, .38, 8), new THREE.MeshStandardMaterial({ color: 0xf8fafc }));
      pm.position.set(lx + (c - r * .5) * .25, .24, -5.8 - r * .24); bowlStationGroup.add(pm);
    }
  }
  const bowlKiosk = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.05, .7), pbr('brushed', { color: 0x1e293b, metal: true }));
  bowlKiosk.position.set(0, .52, 2.0); bowlStationGroup.add(bowlKiosk);
  const bowlScreen = new THREE.Mesh(new THREE.BoxGeometry(.9, .5, .08), neon('#d8bd72'));
  bowlScreen.position.set(0, 1.18, 2.0); bowlStationGroup.add(bowlScreen);
  scene.add(bowlStationGroup);

  // Motorsport Pavilion Wing (x = 1.5..14.5, z = -25..-11)
  box(scene, [13, .16, 14], [8, -.08, -18], stoneTileMaterial());
  box(scene, [13, .15, 14], [8, 5.08, -18], pbr('ceiling', { repeat: 4, color: 0x0d1526 }));
  box(scene, [13, 5, .25], [8, 2.5, -25], wall);
  box(scene, [.25, 5, 14], [1.5, 2.5, -18], wall);
  box(scene, [.25, 5, 14], [14.5, 2.5, -18], wall);
  const motorLight = new THREE.PointLight(0xffead6, 15, 14, 1.8); motorLight.position.set(8, 4.1, -18); scene.add(motorLight);
  sign('APEX MOTORSPORT PAVILION', [8, 4.1, -24.82], '#8fb3d9', 5.2, .75);
  const sapphire = new THREE.MeshStandardMaterial({ color: 0x263f68, roughness: .47, metalness: .28 });
  for (const x of [3.5, 6.5, 9.5, 12.5]) {
    box(scene, [2.86, 3.05, .10], [x, 1.82, -24.79], walnut);
    box(scene, [2.64, 2.65, .045], [x, 1.82, -24.72], sapphire);
    box(scene, [2.82, .047, .06], [x, 3.29, -24.69], brass);
    box(scene, [2.52, .028, .052], [x, 3.20, -24.67], opal);
  }
  const apexStationGroup = new THREE.Group(); apexStationGroup.position.set(6.8, 0, -17.0);
  {
    const frameMat = new THREE.MeshStandardMaterial({ color: 0x161d2b, metalness: 0.78, roughness: 0.28 });
    const aluMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.88, roughness: 0.22 });
    const carbonMat = new THREE.MeshStandardMaterial({ color: 0x111827, metalness: 0.25, roughness: 0.36 });
    const seatShellMat = new THREE.MeshPhysicalMaterial({ color: 0xdc2626, metalness: 0.55, roughness: 0.22, clearcoat: 0.9 });
    const cushionMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.78 });
    const addSim = (geo, mat, pos, rot = [0, 0, 0]) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(...pos);
      m.rotation.set(...rot);
      apexStationGroup.add(m);
      return m;
    };

    // Platform base with brass perimeter trim and four motion actuators
    addSim(new THREE.BoxGeometry(2.35, 0.10, 3.35), frameMat, [0, 0.05, 0]);
    addSim(new THREE.BoxGeometry(2.39, 0.03, 3.39), brass, [0, 0.03, 0]);
    for (const [ax, az] of [[-0.68, -1.15], [0.68, -1.15], [-0.68, 1.05], [0.68, 1.05]]) {
      addSim(new THREE.CylinderGeometry(0.065, 0.075, 0.24, 12), aluMat, [ax, 0.20, az]);
    }

    // Twin aluminum extrusion chassis rails & cockpit floorpan
    for (const sx of [-0.48, 0.48]) {
      addSim(new THREE.BoxGeometry(0.09, 0.12, 2.35), frameMat, [sx, 0.34, -0.05]);
    }
    addSim(new THREE.BoxGeometry(0.92, 0.05, 2.25), carbonMat, [0, 0.31, -0.05]);

    // Molded racing bucket seat (reclined shell, thigh/shoulder bolsters, headrest, harness)
    addSim(new THREE.BoxGeometry(0.56, 0.10, 0.56), seatShellMat, [0, 0.42, 0.46]);
    addSim(new THREE.BoxGeometry(0.46, 0.08, 0.50), cushionMat, [0, 0.48, 0.44]);
    addSim(new THREE.BoxGeometry(0.54, 0.78, 0.10), seatShellMat, [0, 0.80, 0.80], [-0.24, 0, 0]);
    addSim(new THREE.BoxGeometry(0.44, 0.68, 0.08), cushionMat, [0, 0.80, 0.74], [-0.24, 0, 0]);
    addSim(new THREE.BoxGeometry(0.32, 0.24, 0.11), seatShellMat, [0, 1.24, 0.90], [-0.14, 0, 0]);
    for (const sx of [-1, 1]) {
      addSim(new THREE.BoxGeometry(0.09, 0.20, 0.50), seatShellMat, [sx * 0.27, 0.52, 0.44], [0, 0, sx * -0.22]);
      addSim(new THREE.BoxGeometry(0.10, 0.56, 0.20), seatShellMat, [sx * 0.26, 0.84, 0.72], [-0.24, sx * -0.28, 0]);
      addSim(new THREE.BoxGeometry(0.055, 0.44, 0.03), seatShellMat, [sx * 0.11, 0.86, 0.69], [-0.24, 0, 0]);
    }

    // Angled pedal box with 3 brushed-alloy pedals (clutch, brake, throttle)
    addSim(new THREE.BoxGeometry(0.68, 0.06, 0.42), frameMat, [0, 0.40, -0.92], [0.42, 0, 0]);
    for (const [px, pw, ph] of [[-0.18, 0.08, 0.18], [0.0, 0.10, 0.18], [0.18, 0.075, 0.22]]) {
      addSim(new THREE.BoxGeometry(pw, ph, 0.025), aluMat, [px, 0.48, -0.96], [-0.35, 0, 0]);
    }

    // Direct-drive wheel deck, steering column & GT3 racing wheel
    for (const sx of [-0.46, 0.46]) {
      addSim(new THREE.BoxGeometry(0.07, 0.62, 0.09), aluMat, [sx, 0.64, -0.44], [0.18, 0, 0]);
    }
    addSim(new THREE.BoxGeometry(0.98, 0.06, 0.24), carbonMat, [0, 0.92, -0.49]);
    addSim(new THREE.BoxGeometry(0.18, 0.16, 0.24), frameMat, [0, 1.01, -0.48]);
    addSim(new THREE.CylinderGeometry(0.032, 0.036, 0.24, 12), aluMat, [0, 1.01, -0.30], [Math.PI / 2 - 0.22, 0, 0]);
    addSim(new THREE.TorusGeometry(0.17, 0.024, 10, 24), carbonMat, [0, 1.04, -0.17], [-0.22, 0, 0]);
    addSim(new THREE.BoxGeometry(0.30, 0.055, 0.025), aluMat, [0, 1.04, -0.17], [-0.22, 0, 0]);
    addSim(new THREE.BoxGeometry(0.14, 0.022, 0.03), neon('#8fb3d9'), [0, 1.09, -0.18], [-0.22, 0, 0]);

    // Triple-display / curved motorsport monitor stand & housing
    for (const sx of [-0.55, 0.55]) {
      addSim(new THREE.BoxGeometry(0.08, 1.25, 0.10), frameMat, [sx, 0.72, -1.32]);
    }
    addSim(new THREE.BoxGeometry(1.94, 1.12, 0.10), carbonMat, [0, 1.24, -1.38]);
    addSim(new THREE.BoxGeometry(1.98, 1.16, 0.04), frameMat, [0, 1.24, -1.42]);
  }
  const simArc = new THREE.Mesh(new THREE.BoxGeometry(1.82, 1.02, 0.06), new THREE.MeshBasicMaterial({ color: 0x0b1022 }));
  simArc.position.set(0, 1.24, -1.34); apexStationGroup.add(simArc);
  scene.add(apexStationGroup);

  // Premium Sports Pavilion (x = -25..-9, z = -8.4..8.4)
  box(scene, [16, .16, 16.8], [-17, -.08, 0], pbr('wood', { color: 0x59606c, repeat: 5 }));
  box(scene, [13.2, .02, 13.2], [-17, .012, 0], new THREE.MeshStandardMaterial({ color: 0x17472f, roughness: .82 }));
  box(scene, [16, .15, 16.8], [-17, 5.08, 0], pbr('ceiling', { repeat: 4, color: 0x141826 }));
  box(scene, [16, 5, .25], [-17, 2.5, -8.4], wall);
  box(scene, [16, 5, .25], [-17, 2.5, 8.4], wall);
  box(scene, [.25, 5, 16.8], [-25, 2.5, 0], wall);
  // Stadium ceiling trusses & overhead floodlight banks
  for (const sx of [-13.5, -17.5, -21.5]) {
    box(scene, [.24, .28, 16.4], [sx, 4.82, 0], walnut);
    box(scene, [.36, .08, 3.2], [sx, 4.64, 0], neon('#e6f4ff'));
  }
  const spLight1 = new THREE.PointLight(0xfff4d6, 14, 14, 1.7); spLight1.position.set(-14.5, 4.1, -3.5); scene.add(spLight1);
  const spLight2 = new THREE.PointLight(0xd8f8ff, 14, 14, 1.7); spLight2.position.set(-14.5, 4.1, 3.5); scene.add(spLight2);
  const spLight3 = new THREE.PointLight(0xd2ffdf, 14, 14, 1.7); spLight3.position.set(-21.2, 4.1, 0); scene.add(spLight3);
  // Directional signage & Championship Banners
  sign('HOOPS CLASSIC', [-14.5, 4.2, -8.22], '#c9ab6e', 3.6, .66);
  sign('GRAND SLAM OPEN', [-14.5, 4.2, 8.22], '#d8bd72', 3.6, .66).rotation.y = Math.PI;
  sign('ROYAL GREENS LINKS', [-24.82, 4.2, 0], '#6fae8c', 4.6, .75).rotation.y = Math.PI / 2;
  // Memorabilia & Trophy Display Cases
  for (const [tx, tz, cColor] of [[-10.8, -6.8, 0xc9ab6e], [-10.8, 6.8, 0x6fae8c]]) {
    box(scene, [1.5, 1.0, .9], [tx, .5, tz], pbr('brushed', { color: 0x1e293b, metal: true }));
    const tGlass = new THREE.Mesh(new THREE.BoxGeometry(1.4, .85, .8), new THREE.MeshPhysicalMaterial({ color: 0xcffafe, transparent: true, opacity: .18, roughness: .06 }));
    tGlass.position.set(tx, 1.42, tz); scene.add(tGlass);
    box(scene, [1.44, .05, .84], [tx, 1.86, tz], neon(cColor));
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(.22, .11, .42, 12), new THREE.MeshStandardMaterial({ color: 0xffd23f, metalness: .92, roughness: .16 }));
    cup.position.set(tx, 1.24, tz); scene.add(cup);
  }
  sportsBanquettes(scene, walnut, brass);
  // 1) Grand Hoops Basketball Booth (-14.5, 0, -4.4)
  const spHoopsGroup = new THREE.Group(); spHoopsGroup.position.set(-14.5, 0, -4.4);
  const hoopsFloor = new THREE.Mesh(new THREE.BoxGeometry(2.6, .08, 2.8), new THREE.MeshStandardMaterial({ color: 0xc8b48f, roughness: .38 }));
  hoopsFloor.position.y = .04; spHoopsGroup.add(hoopsFloor);
  const hoopsLine = new THREE.Mesh(new THREE.BoxGeometry(2.2, .02, 2.4), new THREE.MeshBasicMaterial({ color: 0xf3efe7, wireframe: true }));
  hoopsLine.position.y = .085; spHoopsGroup.add(hoopsLine);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(.07, .09, 2.65, 10), new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: .7 }));
  pole.position.set(0, 1.32, -1.15); spHoopsGroup.add(pole);
  const bBoard = new THREE.Mesh(new THREE.BoxGeometry(1.4, .95, .07), new THREE.MeshPhysicalMaterial({ color: 0xe0f7ff, transparent: true, opacity: .65, roughness: .1 }));
  bBoard.position.set(0, 2.35, -.98); spHoopsGroup.add(bBoard);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(.26, .03, 8, 20), new THREE.MeshStandardMaterial({ color: 0xff5a1f, emissive: 0xff3b00, emissiveIntensity: .35 }));
  rim.rotation.x = Math.PI / 2; rim.position.set(0, 2.08, -.68); spHoopsGroup.add(rim);
  const bball = new THREE.Mesh(new THREE.SphereGeometry(.14, 12, 10), new THREE.MeshStandardMaterial({ color: 0xe8651a, roughness: .55 }));
  bball.position.set(-.65, .22, .85); spHoopsGroup.add(bball);
  const hoopsSign = sign('GRAND HOOPS', [0, 3.15, -.95], '#c9ab6e', 2.1, .44); spHoopsGroup.add(hoopsSign);
  scene.add(spHoopsGroup);

  // 2) Royal Greens Golf Tee & Green (-21.2, 0, 0)
  const spGolfGroup = new THREE.Group(); spGolfGroup.position.set(-21.2, 0, 0);
  const golfTurf = new THREE.Mesh(new THREE.CylinderGeometry(1.65, 1.72, .12, 24), new THREE.MeshStandardMaterial({ color: 0x22a34a, roughness: .85 }));
  golfTurf.position.y = .06; spGolfGroup.add(golfTurf);
  const golfHole = new THREE.Mesh(new THREE.CylinderGeometry(.09, .09, .02, 16), new THREE.MeshBasicMaterial({ color: 0x0a0a0a }));
  golfHole.position.set(-.5, .125, -.4); spGolfGroup.add(golfHole);
  const flagPole = new THREE.Mesh(new THREE.CylinderGeometry(.02, .02, 1.8, 8), new THREE.MeshStandardMaterial({ color: 0xf8fafc }));
  flagPole.position.set(-.5, 1.0, -.4); spGolfGroup.add(flagPole);
  const flagPennant = new THREE.Mesh(new THREE.BoxGeometry(.45, .26, .02), new THREE.MeshStandardMaterial({ color: 0xff3b52, emissive: 0x550011 }));
  flagPennant.position.set(-.26, 1.75, -.4); spGolfGroup.add(flagPennant);
  const golfSign = sign('ROYAL GREENS GOLF', [-.2, 2.55, 0], '#6fae8c', 2.4, .46); golfSign.rotation.y = Math.PI / 2; spGolfGroup.add(golfSign);
  scene.add(spGolfGroup);

  // 3) Grand Slam Tennis Booth (-14.5, 0, 4.4)
  const spTennisGroup = new THREE.Group(); spTennisGroup.position.set(-14.5, 0, 4.4);
  const tennisCourt = new THREE.Mesh(new THREE.BoxGeometry(2.6, .08, 2.8), new THREE.MeshStandardMaterial({ color: 0x1d5bbf, roughness: .65 }));
  tennisCourt.position.y = .04; spTennisGroup.add(tennisCourt);
  const tNet = new THREE.Mesh(new THREE.BoxGeometry(2.5, .42, .05), new THREE.MeshStandardMaterial({ color: 0xf8fafc, transparent: true, opacity: .78 }));
  tNet.position.set(0, .29, 0); spTennisGroup.add(tNet);
  const tBall = new THREE.Mesh(new THREE.SphereGeometry(.08, 10, 8), new THREE.MeshStandardMaterial({ color: 0xd4ff2a, emissive: 0x3a4d00 }));
  tBall.position.set(.5, .16, .6); spTennisGroup.add(tBall);
  const tennisSign = sign('GRAND SLAM TENNIS', [0, 2.55, 1.1], '#d8bd72', 2.3, .44); tennisSign.rotation.y = Math.PI; spTennisGroup.add(tennisSign);
  scene.add(spTennisGroup);

  const sportsStations = [
    { group: spHoopsGroup, game: GAMES.find(g => g.id === 'neon-hoops'), screen: hoopsFloor, screenNormal: new THREE.Vector3(0, 1, 0) },
    { group: spGolfGroup, game: GAMES.find(g => g.id === 'royal-greens-golf'), screen: golfTurf, screenNormal: new THREE.Vector3(0, 1, 0) },
    { group: spTennisGroup, game: GAMES.find(g => g.id === 'grand-slam-tennis'), screen: tennisCourt, screenNormal: new THREE.Vector3(0, 1, 0) },
  ];

  // Dedicated Billiards & Table Tennis Recreation Room (x = 9..21, z = -7..10.5)
  const recFloor = box(scene, [12, .16, 17.5], [15, -.08, 1.75], pbr('wood', { color: 0x2b3240, repeat: 4 }));
  box(scene, [12, .15, 17.5], [15, 5.08, 1.75], pbr('ceiling', { repeat: 4, color: 0x1a152a }));
  box(scene, [12, 5, .25], [15, 2.5, -7.0], wall);
  box(scene, [12, 5, .25], [15, 2.5, 10.5], wall);
  box(scene, [.25, 5, 17.5], [21, 2.5, 1.75], wall);

  // Overhead realistic lighting in Recreation Room
  const poolLamp = new THREE.PointLight(0xfff0cc, 12, 11, 1.8); poolLamp.position.set(14.5, 3.6, -2.2); scene.add(poolLamp);
  const pongLamp = new THREE.PointLight(0xc8f4ff, 12, 11, 1.8); pongLamp.position.set(15.2, 3.6, 4.2); scene.add(pongLamp);
  box(scene, [2.2, .14, .7], [14.5, 3.85, -2.2], new THREE.MeshStandardMaterial({ color: 0x166534, emissive: 0x22c55e, emissiveIntensity: .35 }));
  box(scene, [2.2, .12, .6], [15.2, 3.85, 4.2], new THREE.MeshStandardMaterial({ color: 0x1e3a8a, emissive: 0x38bdf8, emissiveIntensity: .4 }));

  // Interactive 3D Pool Table in Recreation Room
  const recPoolGroup = new THREE.Group(); recPoolGroup.position.set(14.5, 0, -2.2);
  const rpFelt = new THREE.Mesh(new THREE.BoxGeometry(2.4, .16, 4.2), new THREE.MeshStandardMaterial({ color: 0x16804b, roughness: .85 }));
  rpFelt.position.y = .78; recPoolGroup.add(rpFelt);
  const rpWood = pbr('wood', { color: 0x1d222c, roughness: .4 });
  for (const [lx, lz] of [[-1.05, -1.85], [1.05, -1.85], [-1.05, 1.85], [1.05, 1.85]]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(.18, .74, .18), rpWood); leg.position.set(lx, .37, lz); recPoolGroup.add(leg);
  }
  for (const [rx, rz, rw, rd] of [[0, -2.18, 2.68, .18], [0, 2.18, 2.68, .18], [-1.27, 0, .18, 4.2], [1.27, 0, .18, 4.2]]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(rw, .22, rd), rpWood); rail.position.set(rx, .84, rz); recPoolGroup.add(rail);
  }
  for (let i = 0; i < 6; i++) {
    const b = new THREE.Mesh(new THREE.SphereGeometry(.06, 10, 8), new THREE.MeshStandardMaterial({ color: [0xfafafa, 0xffe048, 0x2463eb, 0xe03131, 0x141418, 0x16a34a][i] }));
    b.position.set((i - 2.5) * .2, .91, -.6 + (i % 2) * .35); recPoolGroup.add(b);
  }
  scene.add(recPoolGroup);

  // Interactive 3D Ping Pong Table in Recreation Room
  const recPongGroup = new THREE.Group(); recPongGroup.position.set(15.2, 0, 4.2);
  const rttTop = new THREE.Mesh(new THREE.BoxGeometry(2.2, .1, 3.8), new THREE.MeshStandardMaterial({ color: 0x1d68c4, roughness: .35 }));
  rttTop.position.y = .78; recPongGroup.add(rttTop);
  const rttLine = new THREE.Mesh(new THREE.BoxGeometry(.04, .015, 3.8), new THREE.MeshBasicMaterial({ color: 0xffffff }));
  rttLine.position.y = .835; recPongGroup.add(rttLine);
  const rttNet = new THREE.Mesh(new THREE.BoxGeometry(2.3, .24, .04), new THREE.MeshStandardMaterial({ color: 0xeaf4ff, transparent: true, opacity: .75 }));
  rttNet.position.y = .95; recPongGroup.add(rttNet);
  for (const [lx, lz] of [[-.9, -1.5], [.9, -1.5], [-.9, 1.5], [.9, 1.5]]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(.05, .05, .74, 8), new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: .7 }));
    leg.position.set(lx, .37, lz); recPongGroup.add(leg);
  }
  scene.add(recPongGroup);

  const leather = new THREE.MeshStandardMaterial({ color: 0x20364d, roughness: .62 });
  const upholstery = new THREE.MeshStandardMaterial({ color: 0x31516d, roughness: .76 });
  for (const [cx, cz, ry] of [[11.2, -2.2, Math.PI / 2], [19.4, 4.2, -Math.PI / 2]]) {
    const sofa = new THREE.Group();
    sofa.position.set(cx, 0, cz);
    sofa.rotation.y = ry;
    scene.add(sofa);
    const cushion = (size, pos, material, radius) => {
      const mesh = new THREE.Mesh(new RoundedBoxGeometry(...size, 2, radius), material);
      mesh.position.set(...pos);
      sofa.add(mesh);
    };
    cushion([2.42, .27, .9], [0, .24, 0], leather, .07);
    for (const x of [-.76, 0, .76]) {
      cushion([.73, .17, .66], [x, .43, .08], upholstery, .06);
      cushion([.73, .50, .23], [x, .68, -.34], leather, .09);
    }
    for (const x of [-1.17, 1.17]) {
      cushion([.21, .42, .87], [x, .46, 0], leather, .08);
      for (const z of [-.32, .32]) cushion([.10, .13, .10], [x, .075, z], brass, .014);
    }
  }
  for (const [tx, tz] of [[11.2, 1.0], [19.2, .8]]) {
    const base = new THREE.Mesh(new THREE.CylinderGeometry(.08, .22, .65, 16), brass); base.position.set(tx, .325, tz); scene.add(base);
    const top = new THREE.Mesh(new THREE.CylinderGeometry(.48, .48, .06, 16), new THREE.MeshStandardMaterial({ color: 0x1e293b, emissive: 0x8fb3d9, emissiveIntensity: .2 }));
    top.position.set(tx, .68, tz); scene.add(top);
  }
  // Tournament Trophy Pedestal & Banners
  box(scene, [.85, 1.0, .85], [19.4, .5, -5.2], pbr('brushed', { color: 0x1e293b, metal: true }));
  const cup = new THREE.Mesh(new THREE.CylinderGeometry(.26, .12, .48, 12), new THREE.MeshStandardMaterial({ color: 0xffd23f, metalness: .9, roughness: .18 }));
  cup.position.set(19.4, 1.24, -5.2); scene.add(cup);
  sign('EXECUTIVE BILLIARDS CLUB', [14.5, 3.2, -6.82], '#8fb3d9', 5.0, .75);
  sign('TABLE TENNIS OPEN', [20.82, 3.2, 4.2], '#c48b9f', 4.4, .75).rotation.y = -Math.PI / 2;
  // Executive Billiards pendant lamp over 3D Pool Table
  const shadeProfile = [[.40, 0], [.42, .035], [.37, .10], [.29, .20], [.17, .29], [.075, .32]]
    .map(([r, y]) => new THREE.Vector2(r, y));
  const shadeGeometry = new THREE.LatheGeometry(shadeProfile, 32);
  for (const x of [13.8, 14.5, 15.2]) {
    const shade = new THREE.Mesh(shadeGeometry, brass);
    shade.position.set(x, 3.05, -2.2); scene.add(shade);
    const glass = new THREE.Mesh(new THREE.CylinderGeometry(.38, .38, .022, 32), opal);
    glass.position.set(x, 3.064, -2.2); scene.add(glass);
    box(scene, [.036, 1.64, .036], [x, 4.15, -2.2], brass);
  }
  const poolGlow = new THREE.PointLight(0xffe8a3, 9, 8, 1.8); poolGlow.position.set(14.5, 3.0, -2.2); scene.add(poolGlow);

  const recTables = [
    { group: recPoolGroup, game: GAMES.find(g => g.id === 'neon-pool'), screen: rpFelt, screenNormal: new THREE.Vector3(0, 1, 0) },
    { group: recPongGroup, game: GAMES.find(g => g.id === 'neon-pong'), screen: rttTop, screenNormal: new THREE.Vector3(0, 1, 0) },
  ];
  const wingStations = [
    { group: bowlStationGroup, game: GAMES.find(g => g.id === 'neon-bowling'), screen: bowlScreen, screenNormal: new THREE.Vector3(0, 0, 1) },
    { group: apexStationGroup, game: GAMES.find(g => g.id === 'apex-gp'), screen: simArc, screenNormal: new THREE.Vector3(0, 0, 1) },
  ];

  // Glowing Casino Lounge doorway portal at the rear wall.
  box(scene, [3.1, 2.75, .18], [0, 1.375, 10.82], walnut);
  for (const x of [-1.62, 1.62]) box(scene, [.16, 2.85, .26], [x, 1.42, 10.78], brass);
  box(scene, [3.4, .16, .26], [0, 2.85, 10.78], brass);
  box(scene, [2.8, .048, .10], [0, 2.72, 10.65], opal);
  sign('CASINO LOUNGE', [0, 3.45, 10.82], '#d8bd72', 4.6, .88).rotation.y = Math.PI;

  // Prize counter with illuminated glass display top.
  box(scene, [3.2, 1.1, 1], [3.5, .55, 9.2], walnut);
  const glassCase = new THREE.Mesh(new THREE.BoxGeometry(3.05, .72, .85), new THREE.MeshPhysicalMaterial({ color: 0xa6f4ff, transparent: true, opacity: .16, roughness: .08, metalness: .1 }));
  glassCase.position.set(3.5, 1.48, 9.2); scene.add(glassCase);
  box(scene, [3.1, .04, .9], [3.5, 1.85, 9.2], brass);
  sign('PRIZES', [3.5, 2.5, 10.82], '#d8bd72', 4.2, .85).rotation.y = Math.PI;

  // Classic curved-top jukebox.
  box(scene, [1.3, 1.8, .8], [-3.6, .9, 9.2], pbr('brushed', { color: 0x604a8b, metal: true }));
  const jukeArch = new THREE.Mesh(new THREE.TorusGeometry(.61, .08, 10, 24, Math.PI), neon('#8fb3d9'));
  jukeArch.position.set(-3.6, 1.8, 8.81); scene.add(jukeArch);
  const j = sign('JUKEBOX', [-3.6, 2.55, 10.8], '#8fb3d9', 3.8, .82); j.rotation.y = Math.PI;

  const prizes = new THREE.Group(); prizes.position.set(3.5, 1.14, 9.15); scene.add(prizes);
  const addPrize = async prize => {
    if (!prize.model) return;
    if (prize.model === 'pool' || prize.model === 'pong') {
      const g = new THREE.Group();
      const gold = new THREE.MeshStandardMaterial({ color: 0xffd23f, metalness: .88, roughness: .18 });
      const base = new THREE.Mesh(new THREE.CylinderGeometry(.12, .15, .12, 12), new THREE.MeshStandardMaterial({ color: 0x1e293b }));
      base.position.y = .06; g.add(base);
      const top = prize.model === 'pool'
        ? new THREE.Mesh(new THREE.SphereGeometry(.13, 14, 10), gold)
        : new THREE.Mesh(new THREE.CylinderGeometry(.14, .08, .22, 12), gold);
      top.position.y = .24; g.add(top);
      g.position.set((PRIZES.indexOf(prize) % 4 - 1.5) * .58, 0, 0);
      prizes.add(g);
      return;
    }
    try {
      const figure = await model(prize.model, { height: prize.h || .3 });
      figure.position.set((PRIZES.indexOf(prize) % 4 - 1.5) * .58, 0, 0);
      prizes.add(figure);
    } catch (err) { console.warn('Prize model unavailable', prize.id, err); }
  };

  // Performance: merge the static architecture and cabinet bodies by material,
  // and serve the authored point lights through a pool sized by the preset.
  const staticCandidates = [];
  for (const o of scene.children) if (o.isMesh && !o.children.length && o !== secretToken) staticCandidates.push(o);
  for (const c of cabinets) c.group.traverse(o => { if (o.isMesh && !c.dynamic.has(o)) staticCandidates.push(o); });
  // Game stations are static too. Each keeps its playfield (the camera's entry
  // target) and gets an invisible hit box so taps still find it.
  for (const st of [...sportsStations, ...recTables, ...wingStations]) {
    const keep = new Set(); st.screen?.traverse(o => keep.add(o));
    st.group.updateMatrixWorld(true);
    const inv = st.group.matrixWorld.clone().invert(), bounds = new THREE.Box3();
    st.group.traverse(o => { if (o.isMesh) { o.geometry.computeBoundingBox(); bounds.union(o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld).applyMatrix4(inv)); } });
    st.group.traverse(o => { if (o.isMesh && !keep.has(o)) staticCandidates.push(o); });
    const hit = new THREE.Mesh(new THREE.BoxGeometry(...bounds.getSize(new THREE.Vector3()).toArray()), new THREE.MeshBasicMaterial({ visible: false }));
    bounds.getCenter(hit.position); hit.name = 'station-hit'; st.group.add(hit);
  }
  const batched = batchStatic(scene, staticCandidates);
  const lightPool = createLightPool(scene, collectPointLights(scene));
  const viewer = new THREE.Vector3();
  let lastT = 0, nextCab = 0, lastVideo = -1, frameNo = 0;
  let exposure = 1;
  const setEnv = mode => {
    const [color, ambient, direct] = mode === 'day' ? ['#434c60', 1.65, 1.0]
      : mode === 'night' ? ['#101520', .83, .38]
        : ['#151b29', 1.28, .76];
    // Lift the ambient fill on touch screens without increasing the light budget.
    const brighter = touchLighting && mode !== 'night';
    scene.background.set(color);
    scene.fog.color.set(color);
    hemi.groundColor.setHex(brighter ? 0x58677e : 0x384359);
    hemi.intensity = ambient + (brighter ? .85 : 0);
    fill.intensity = direct;
    exposure = brighter ? 1.8 : 1;
  };
  return { scene, cabinets, recTables, sportsStations, wingStations, addPrize, setEnv, batched,
    get exposure() { return exposure; },
    setLightBudget(n) { lightPool.setBudget(n); },
    update(time, viewerPos = null) {
      const dt = Math.min(.05, Math.max(0, time - lastT)); lastT = time; frameNo++;
      if (viewerPos) viewer.copy(viewerPos);
      lightPool.update(viewer, dt);
      // Guests far from the viewer animate at a third of the rate.
      for (const n of npcs) {
        n.acc = (n.acc || 0) + dt;
        const d2 = n.obj.position.distanceToSquared(viewer), far = d2 > 100;
        // Eyes, brows and lashes are a few pixels beyond 6 m.
        if (frameNo % 15 === 0) {
          n.face ??= []; if (!n.face.length) n.obj.traverse(o => { if (o.isMesh && /^(Eyes|Brows|Lashes)/.test(o.name)) n.face.push(o); });
          for (const f of n.face) f.visible = d2 < 36;
        }
        if (!far || (frameNo + (n.slot ??= npcs.indexOf(n))) % 3 === 0) { n.update(n.acc); n.acc = 0; }
      }
      for (const w of walkers) {
        if (w.pauseTimer > 0) {
          w.pauseTimer -= dt;
          w.anim.play('Idle', { fade: .15 });
          if (w.pauseTimer <= 0) w.anim.play('Walking', { fade: .15 });
          continue;
        }
        w.figure.position.z += w.dir * w.speed * dt;
        w.figure.rotation.y = w.dir > 0 ? 0 : Math.PI;
        if (w.figure.position.z >= w.zMax) { w.dir = -1; w.pauseTimer = 1.6; }
        else if (w.figure.position.z <= w.zMin) { w.dir = 1; w.pauseTimer = 1.6; }
      }
      secretToken.rotation.y = time * 1.8;
      secretToken.position.y = .55 + Math.sin(time * 2.5) * .08;
      secretToken.visible = !Save.hasUnlock('secret-golden-token');
      // Stagger attract-screen updates (3 cabinets per frame), only for
      // cabinets near enough to read.
      for (let k = 0, tries = 0; k < 3 && tries < cabinets.length; tries++) {
        const c = cabinets[nextCab % cabinets.length];
        nextCab = (nextCab + 1) % cabinets.length;
        if (viewerPos && c.group.position.distanceToSquared(viewer) > 144) continue;
        k++;
        const g = c.attractCanvas.getContext('2d');
        drawAttract(g, c.game, time, 256, 192, Save.hi(c.game.id));
        c.attractTex.needsUpdate = true;
      }
      // Subtle animated joystick & video monitor wall. Controls and glass are
      // only drawn within 7 m, where they are more than a few pixels.
      cabinets.forEach((c, i) => {
        const near = !viewerPos || c.group.position.distanceToSquared(viewer) < 49;
        for (const d of c.detail) d.visible = near;
        if (!near) return;
        c.stick.rotation.z = Math.sin(time * 2.4 + i) * .12;
        c.screenMat.uniforms.time.value = time;
        c.buttons.forEach((button, j) => {
          button.material.emissiveIntensity = .35 + .12 * (.5 + .5 * Math.sin(time * 2.2 + i * .7 + j * 2.1));
        });
      });
      const vTick = Math.floor(time * 8);
      if (vTick !== lastVideo) {
        lastVideo = vTick;
        const vg = videoCanvas.getContext('2d');
        vg.fillStyle = '#0a0e17'; vg.fillRect(0, 0, 512, 256);
        for (let row = 0; row < 2; row++) for (let col = 0; col < 4; col++) {
          const px = col * 128 + 4, py = row * 128 + 4;
          vg.fillStyle = '#121a29'; vg.fillRect(px, py, 120, 120);
          vg.strokeStyle = (row + col) % 2 ? '#8b7a52' : '#5d6f8c'; vg.lineWidth = 2; vg.strokeRect(px + 2, py + 2, 116, 116);
          for (let b = 0; b < 8; b++) {
            const h = 18 + Math.abs(Math.sin(time * 4 + b * .7 + col + row * 2)) * 78;
            vg.fillStyle = b % 2 ? '#d9c28a' : '#a9bbd6';
            vg.fillRect(px + 12 + b * 12, py + 108 - h, 8, h);
          }
        }
        videoTex.needsUpdate = true;
      }
    },
  };
}

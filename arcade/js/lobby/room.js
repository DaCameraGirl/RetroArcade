import * as THREE from 'three';
import { GAMES, PRIZES } from '../data.js';
import { pbr, model, canvasTexture, Animator } from '../core/assets.js';
import { buildCabinet } from './cabinet.js';
import { glowSprite } from '../core/fx.js';
import { sideArtTexture, drawAttract } from './art.js';
import { Save } from '../core/save.js';

const box = (scene, size, pos, mat) => {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), mat);
  mesh.position.set(...pos); mesh.receiveShadow = true; scene.add(mesh); return mesh;
};
const neon = color => new THREE.MeshBasicMaterial({ color, toneMapped: false });

function arcadeCarpet() {
  const tex = canvasTexture(512, 512, (g, w, h) => {
    g.fillStyle = '#24133b'; g.fillRect(0, 0, w, h);
    for (let row = -1; row < 7; row++) for (let col = -1; col < 7; col++) {
      const x = col * 84 + (row % 2) * 42, y = row * 84;
      for (const [radius, color, width] of [[37, '#aa28d8', 6], [30, '#2cdff2', 4], [21, '#604ca9', 3]]) {
        g.beginPath(); g.arc(x, y, radius, Math.PI * .04, Math.PI * .96);
        g.strokeStyle = color; g.lineWidth = width; g.stroke();
      }
      g.fillStyle = '#e669e9'; g.fillRect(x - 2, y + 25, 4, 4);
    }
  });
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3.2, 4);
  return new THREE.MeshStandardMaterial({ map: tex, roughness: .94, color: 0xaaa4c6 });
}

function checkerTileMaterial() {
  const tex = canvasTexture(256, 256, (g, w, h) => {
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
      g.fillStyle = (x + y) % 2 ? '#161124' : '#e6e8f4';
      g.fillRect(x * 64, y * 64, 64, 64);
    }
  });
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 1.5);
  return new THREE.MeshStandardMaterial({ map: tex, roughness: .35, metalness: .15 });
}

function buildWavyTube(xOffset, phase, color) {
  const pts = [];
  for (let i = 0; i <= 32; i++) {
    const z = -9.6 + (i / 32) * 19.2;
    const x = xOffset + Math.sin(i * .78 + phase) * .72;
    pts.push(new THREE.Vector3(x, 4.92, z));
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  return new THREE.Mesh(new THREE.TubeGeometry(curve, 96, .042, 8, false), neon(color));
}

export function createRoom() {
  const scene = new THREE.Scene(); scene.background = new THREE.Color('#080416');
  scene.fog = new THREE.FogExp2('#100720', 0.022);
  scene.add(new THREE.HemisphereLight(0x9e95e8, 0x251326, 1.45));
  const fill = new THREE.DirectionalLight(0xffbdd9, .75); fill.position.set(5, 10, 3); scene.add(fill);
  for (const [x, z, color] of [[-5,-5,0xff52c7],[5,-5,0x4defff],[-5,4,0x4defff],[5,4,0xff52c7],[0,-9,0xffc34d],[0,8,0xffc34d]]) {
    const light = new THREE.PointLight(color, 10, 9, 2); light.position.set(x, 3.1, z); scene.add(light);
  }
  const carpet = arcadeCarpet();
  box(scene, [18, .16, 22], [0, -.08, 0], carpet);
  // Retro checkered stage apron under the front video wall.
  box(scene, [7.2, .02, 2.5], [0, .012, -9.65], checkerTileMaterial());
  const wall = pbr('bricks', { repeat: 5, color: 0x352558 });
  // North wall with 2 grand archways: Bowling Alley (x = -8.2..-4.8) & Motorsport Pavilion (x = 4.8..8.2)
  box(scene, [.8, 5, .25], [-8.6, 2.5, -11], wall);
  box(scene, [9.6, 5, .25], [0, 2.5, -11], wall);
  box(scene, [.8, 5, .25], [8.6, 2.5, -11], wall);
  box(scene, [3.4, 1.4, .25], [-6.5, 4.3, -11], wall);
  box(scene, [3.4, 1.4, .25], [6.5, 4.3, -11], wall);
  for (const [ax, c1, c2] of [[-6.5, '#ffe448', '#ff4fd8'], [6.5, '#3ff6ff', '#ef4444']]) {
    box(scene, [.18, 3.6, .3], [ax - 1.7, 1.8, -11], neon(c1));
    box(scene, [.18, 3.6, .3], [ax + 1.7, 1.8, -11], neon(c2));
    box(scene, [3.55, .18, .3], [ax, 3.6, -11], neon('#ffe448'));
  }
  box(scene, [18, 5, .25], [0, 2.5, 11], wall);
  // West wall with 3.4m archway (z = 2.7..6.1) leading to the Premium Sports Pavilion
  box(scene, [.25, 5, 13.7], [-9, 2.5, -4.15], wall);
  box(scene, [.25, 5, 4.9], [-9, 2.5, 8.55], wall);
  box(scene, [.25, 1.4, 3.4], [-9, 4.3, 4.4], wall);
  box(scene, [.3, 3.6, .18], [-9, 1.8, 2.7], neon('#ff7a2f'));
  box(scene, [.3, 3.6, .18], [-9, 1.8, 6.1], neon('#39ff9a'));
  box(scene, [.3, .18, 3.55], [-9, 3.6, 4.4], neon('#ffe448'));
  // East wall with 3.6m archway (z = 5.8..9.4) leading to the Recreation Room
  box(scene, [.25, 5, 16.8], [9, 2.5, -2.6], wall);
  box(scene, [.25, 5, 1.6], [9, 2.5, 10.2], wall);
  box(scene, [.25, 1.4, 3.6], [9, 4.3, 7.6], wall);
  box(scene, [.3, 3.6, .18], [9, 1.8, 5.8], neon('#3ff6ff'));
  box(scene, [.3, 3.6, .18], [9, 1.8, 9.4], neon('#ff4fd8'));
  box(scene, [.3, .18, 3.75], [9, 3.6, 7.6], neon('#ffe448'));
  box(scene, [18, .15, 22], [0, 5.08, 0], pbr('ceiling', { repeat: 5, color: 0x1e1830 }));
  const brass = new THREE.MeshStandardMaterial({ color: 0x9f6f39, metalness: .85, roughness: .3 });
  const pillar = pbr('brushed', { color: 0x4b4465, metal: true });
  for (const x of [-8.8, 8.8]) {
    if (x < 0) {
      box(scene, [.08, .08, 13.7], [x, 1.45, -4.15], neon('#ff4bb6'));
      box(scene, [.1, .1, 13.7], [x, .25, -4.15], brass);
      box(scene, [.08, .08, 4.9], [x, 1.45, 8.55], neon('#ff4bb6'));
      box(scene, [.1, .1, 4.9], [x, .25, 8.55], brass);
    } else {
      box(scene, [.08, .08, 16.8], [x, 1.45, -2.6], neon('#ff4bb6'));
      box(scene, [.1, .1, 16.8], [x, .25, -2.6], brass);
    }
    for (let z = -9; z <= 9; z += 3) {
      box(scene, [.32, 4.5, .32], [x, 2.25, z], pillar);
      const sconce = glowSprite(z % 2 ? '#ff4bb6' : '#42eaff', .75, .65); sconce.position.set(x * .98, 2.9, z); scene.add(sconce);
    }
  }
  for (let z = -7.5; z <= 8.5; z += 1.7) {
    box(scene, [2.35, .014, .035], [0, .018, z], neon(z % 3 ? '#2dbfdb' : '#f95ac9'));
  }
  for (let x of [-3.6, 3.6]) {
    box(scene, [.06, 4.7, .06], [x, 2.36, -10.77], neon('#fb57bc'));
    box(scene, [.06, 4.7, .06], [x, 2.36, 10.77], neon('#48ebff'));
  }
  // Wavy 1980s neon ceiling tubes (cyan and magenta twin ribbons).
  for (const [x, phase, c] of [[-5.0, 0, '#3cf2ff'], [-3.9, 1.3, '#ff48d8'], [3.9, 0, '#ff48d8'], [5.0, 1.3, '#3cf2ff']]) {
    scene.add(buildWavyTube(x, phase, c));
  }
  for (let z = -8; z <= 8; z += 4) {
    const gL = glowSprite('#3cf2ff', 2.8, .2); gL.position.set(-4.5, 4.75, z); scene.add(gL);
    const gR = glowSprite('#ff48d8', 2.8, .2); gR.position.set(4.5, 4.75, z); scene.add(gR);
    box(scene, [2.6, .045, .06], [0, 4.96, z], neon(z % 8 ? '#43eaff' : '#ff4fd8'));
  }

  // Front retro video monitor wall (4x2 screen grid).
  const videoCanvas = document.createElement('canvas'); videoCanvas.width = 512; videoCanvas.height = 256;
  const videoTex = new THREE.CanvasTexture(videoCanvas); videoTex.colorSpace = THREE.SRGBColorSpace;
  box(scene, [5.9, 2.65, .24], [0, 1.65, -10.76], pbr('brushed', { color: 0x1a152b, metal: true }));
  const videoWall = new THREE.Mesh(new THREE.PlaneGeometry(5.5, 2.3), new THREE.MeshBasicMaterial({ map: videoTex, toneMapped: false }));
  videoWall.position.set(0, 1.65, -10.62); scene.add(videoWall);

  // Cabinets face the center aisle in two outer banks (9 left, 9 right) + center island (7).
  const cabinets = GAMES.map((game, i) => {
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
    const platform = box(scene, [1.6, .055, 1.55], [cx, .02, cz], neon(game.a));
    platform.material = new THREE.MeshBasicMaterial({ color: game.a, transparent: true, opacity: .15 });
    if (px !== null && !(pSide === -1 && cz > 2.2 && cz < 6.4)) {
      const posterTex = sideArtTexture(game);
      const poster = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 1.65), new THREE.MeshStandardMaterial({ map: posterTex, emissiveMap: posterTex, emissive: 0xffffff, emissiveIntensity: .3, roughness: .38, side: THREE.DoubleSide }));
      poster.position.set(px, 3.55, cz); poster.rotation.y = ry; scene.add(poster);
      box(scene, [.06, 1.79, 1.34], [pSide * 8.81, 3.55, cz], brass);
    }
    return cabinet;
  });
  for (let i = 0; i < Math.min(18, GAMES.length); i++) {
    const side = i < 9 ? -1 : 1, lane = i < 9 ? i : i - 9, z = -8.2 + lane * 1.95;
    model('stool', { height: .65 }).then(figure => { figure.position.set(side * 4.8, 0, z); figure.rotation.y = side < 0 ? Math.PI / 2 : -Math.PI / 2; scene.add(figure); }).catch(() => {});
  }
  for (const [x, z] of [[-7.8, -9.4], [7.8, -9.4], [-7.8, 9.3], [7.8, 9.3], [-8.1, 0], [8.1, 0]]) {
    model('plant', { height: 1.45 }).then(figure => { figure.position.set(x, 0, z); scene.add(figure); }).catch(() => {});
    const lamp = glowSprite('#87ffe3', 1.25, .18); lamp.position.set(x, 1.5, z); scene.add(lamp);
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
    model(asset, { height: h }).then(figure => {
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
  spawnWalker('avatar_male', 1.68, -3.1, -7.2, 6.2, 1.45, 0, 0x475569);
  spawnWalker('cat', 1.12, 3.1, -6.5, 5.5, 1.25, 2.2);
  spawnWalker('raccoon', 1.25, -3.1, -3.5, 7.2, 1.15, 4.1);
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
  box(scene, [.95, 1.2, .06], [-7.7, 1.25, 7.05], neon('#3ff6ff'));
  for (let row = 0; row < 3; row++) for (let col = 0; col < 3; col++) {
    const can = new THREE.Mesh(new THREE.CylinderGeometry(.07, .07, .18, 8), neon(['#ff4fd8', '#3ff6ff', '#ffe448'][(row + col) % 3]));
    can.position.set(-7.95 + col * .25, .85 + row * .35, 7.0); scene.add(can);
  }
  box(scene, [1.4, 1.0, .95], [7.7, .5, 10.1], pbr('laminate', { color: 0x7c2d50 }));
  box(scene, [1.4, .08, 1.0], [7.7, 1.04, 10.1], neon('#ffe448'));
  const popcornCup = new THREE.Mesh(new THREE.CylinderGeometry(.14, .1, .28, 10), new THREE.MeshStandardMaterial({ color: 0xff3b52, roughness: .4 }));
  popcornCup.position.set(7.45, 1.22, 9.9); scene.add(popcornCup);

  // Interactive Dressing Room / Full-Body Mirror Booth
  box(scene, [1.3, 2.35, .2], [-7.7, 1.18, 10.3], pbr('brushed', { color: 0x1e1b4b, metal: true }));
  const mirrorPane = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 1.95), new THREE.MeshPhysicalMaterial({ color: 0x99f6ff, metalness: .92, roughness: .06, clearcoat: 1 }));
  mirrorPane.position.set(-7.7, 1.18, 10.18); mirrorPane.rotation.y = Math.PI; scene.add(mirrorPane);
  box(scene, [1.18, .08, .12], [-7.7, 2.28, 10.22], neon('#ff4fd8'));

  // Hidden Golden Master Token Secret
  const secretToken = new THREE.Mesh(
    new THREE.CylinderGeometry(.22, .22, .06, 16),
    new THREE.MeshStandardMaterial({ color: 0xffd23f, emissive: 0x805500, metalness: .95, roughness: .15 })
  );
  secretToken.rotation.x = Math.PI / 2;
  secretToken.position.set(-8.2, .55, -9.8);
  scene.add(secretToken);

  // Festive seasonal & neon party garlands along ceiling beams
  for (let i = 0; i < 10; i++) {
    const gz = -9 + i * 2;
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(.09, 8, 6), neon(i % 2 ? '#ffe448' : '#39ff9a'));
    bulb.position.set((i % 2 ? 1 : -1) * 2.2, 4.7, gz); scene.add(bulb);
  }

  const sign = (text, pos, color, w = 5.5, h = 1.03) => {
    const c = document.createElement('canvas'); c.width = 1024; c.height = 192;
    const g = c.getContext('2d'); g.fillStyle = '#09041c'; g.fillRect(0, 0, 1024, 192);
    g.strokeStyle = color; g.lineWidth = 9; g.strokeRect(8, 8, 1008, 176);
    g.fillStyle = color; g.font = 'bold 84px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 512, 96);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), toneMapped: false }));
    m.position.set(...pos); scene.add(m); return m;
  };
  sign('NEON NIGHTS', [0, 3.65, -10.82], '#ff53ce');
  sign('SNACKS', [7.7, 2.0, 10.7], '#ffe448', 1.5, .42).rotation.y = Math.PI;
  sign('SODA', [-7.7, 2.35, 7.5], '#3ff6ff', 1.2, .35).rotation.y = Math.PI;
  sign('DRESSING ROOM', [-7.7, 2.65, 10.2], '#ff4fd8', 1.9, .38).rotation.y = Math.PI;
  sign('REC ROOM · BILLIARDS', [8.84, 4.15, 7.6], '#3ff6ff', 3.4, .65).rotation.y = -Math.PI / 2;
  sign('SPORTS PAVILION', [-8.84, 4.15, 4.4], '#39ff9a', 3.3, .65).rotation.y = Math.PI / 2;
  sign('BOWLING ALLEY', [-6.5, 4.25, -10.82], '#ffe448', 3.2, .62);
  sign('MOTORSPORT PAVILION', [6.5, 4.25, -10.82], '#3ff6ff', 3.5, .62);

  // Championship Bowling Alley Wing (x = -12.5..-1.5, z = -25..-11)
  box(scene, [11, .16, 14], [-7, -.08, -18], pbr('wood', { color: 0x3a2018, repeat: 4 }));
  box(scene, [11, .15, 14], [-7, 5.08, -18], pbr('ceiling', { repeat: 4, color: 0x160d28 }));
  box(scene, [11, 5, .25], [-7, 2.5, -25], wall);
  box(scene, [.25, 5, 14], [-12.5, 2.5, -18], wall);
  box(scene, [.25, 5, 14], [-1.5, 2.5, -18], wall);
  const bowlLight = new THREE.PointLight(0xffe49a, 12, 14, 1.8); bowlLight.position.set(-7, 4.1, -18); scene.add(bowlLight);
  sign('CHAMPIONSHIP BOWLING', [-7, 4.1, -24.82], '#ffe448', 4.6, .75);
  const bowlStationGroup = new THREE.Group(); bowlStationGroup.position.set(-6.5, 0, -16.5);
  for (const lx of [-2.4, 0, 2.4]) {
    const ln = new THREE.Mesh(new THREE.BoxGeometry(1.5, .06, 8.2), pbr('wood', { color: 0xc88b4b, repeat: 3 }));
    ln.position.set(lx, .03, -2.5); bowlStationGroup.add(ln);
    const gt = new THREE.Mesh(new THREE.BoxGeometry(1.75, .02, 8.2), neon(lx === 0 ? '#ffe448' : '#3ff6ff'));
    gt.position.set(lx, .01, -2.5); bowlStationGroup.add(gt);
    for (let r = 0; r < 3; r++) for (let c = 0; c <= r; c++) {
      const pm = new THREE.Mesh(new THREE.CylinderGeometry(.05, .08, .38, 8), new THREE.MeshStandardMaterial({ color: 0xf8fafc }));
      pm.position.set(lx + (c - r * .5) * .25, .24, -5.8 - r * .24); bowlStationGroup.add(pm);
    }
  }
  const bowlKiosk = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.05, .7), pbr('brushed', { color: 0x1e293b, metal: true }));
  bowlKiosk.position.set(0, .52, 2.0); bowlStationGroup.add(bowlKiosk);
  const bowlScreen = new THREE.Mesh(new THREE.BoxGeometry(.9, .5, .08), neon('#ffe448'));
  bowlScreen.position.set(0, 1.18, 2.0); bowlStationGroup.add(bowlScreen);
  scene.add(bowlStationGroup);

  // Motorsport Pavilion Wing (x = 1.5..14.5, z = -25..-11)
  box(scene, [13, .16, 14], [8, -.08, -18], checkerTileMaterial());
  box(scene, [13, .15, 14], [8, 5.08, -18], pbr('ceiling', { repeat: 4, color: 0x0d1526 }));
  box(scene, [13, 5, .25], [8, 2.5, -25], wall);
  box(scene, [.25, 5, 14], [1.5, 2.5, -18], wall);
  box(scene, [.25, 5, 14], [14.5, 2.5, -18], wall);
  const motorLight = new THREE.PointLight(0x60efff, 13, 14, 1.8); motorLight.position.set(8, 4.1, -18); scene.add(motorLight);
  sign('APEX MOTORSPORT PAVILION', [8, 4.1, -24.82], '#3ff6ff', 5.2, .75);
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

    // Heavy platform base with neon cyan perimeter trim & 4 motion actuators
    addSim(new THREE.BoxGeometry(2.35, 0.10, 3.35), frameMat, [0, 0.05, 0]);
    addSim(new THREE.BoxGeometry(2.39, 0.03, 3.39), neon('#3ff6ff'), [0, 0.03, 0]);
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
      addSim(new THREE.BoxGeometry(0.055, 0.44, 0.03), neon('#ef4444'), [sx * 0.11, 0.86, 0.69], [-0.24, 0, 0]);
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
    addSim(new THREE.BoxGeometry(0.14, 0.022, 0.03), neon('#3ff6ff'), [0, 1.09, -0.18], [-0.22, 0, 0]);

    // Triple-display / curved motorsport monitor stand & housing
    for (const sx of [-0.55, 0.55]) {
      addSim(new THREE.BoxGeometry(0.08, 1.25, 0.10), frameMat, [sx, 0.72, -1.32]);
    }
    addSim(new THREE.BoxGeometry(1.94, 1.12, 0.10), carbonMat, [0, 1.24, -1.38]);
    addSim(new THREE.BoxGeometry(1.98, 1.16, 0.04), neon('#3ff6ff'), [0, 1.24, -1.42]);
  }
  const simArc = new THREE.Mesh(new THREE.BoxGeometry(1.82, 1.02, 0.06), new THREE.MeshBasicMaterial({ color: 0x0b1022 }));
  simArc.position.set(0, 1.24, -1.34); apexStationGroup.add(simArc);
  scene.add(apexStationGroup);

  // Premium Sports Pavilion (x = -25..-9, z = -8.4..8.4)
  box(scene, [16, .16, 16.8], [-17, -.08, 0], pbr('wood', { color: 0x7a4e2a, repeat: 5 }));
  box(scene, [13.2, .02, 13.2], [-17, .012, 0], new THREE.MeshStandardMaterial({ color: 0x17472f, roughness: .82 }));
  box(scene, [16, .15, 16.8], [-17, 5.08, 0], pbr('ceiling', { repeat: 4, color: 0x141826 }));
  box(scene, [16, 5, .25], [-17, 2.5, -8.4], wall);
  box(scene, [16, 5, .25], [-17, 2.5, 8.4], wall);
  box(scene, [.25, 5, 16.8], [-25, 2.5, 0], wall);
  // Stadium ceiling trusses & overhead floodlight banks
  for (const sx of [-13.5, -17.5, -21.5]) {
    box(scene, [.24, .28, 16.4], [sx, 4.82, 0], pillar);
    box(scene, [.36, .08, 3.2], [sx, 4.64, 0], neon('#e6f4ff'));
  }
  const spLight1 = new THREE.PointLight(0xfff4d6, 14, 14, 1.7); spLight1.position.set(-14.5, 4.1, -3.5); scene.add(spLight1);
  const spLight2 = new THREE.PointLight(0xd8f8ff, 14, 14, 1.7); spLight2.position.set(-14.5, 4.1, 3.5); scene.add(spLight2);
  const spLight3 = new THREE.PointLight(0xd2ffdf, 14, 14, 1.7); spLight3.position.set(-21.2, 4.1, 0); scene.add(spLight3);
  // Directional signage & Championship Banners
  sign('HOOPS CLASSIC', [-14.5, 4.2, -8.22], '#ff7a2f', 3.6, .66);
  sign('GRAND SLAM OPEN', [-14.5, 4.2, 8.22], '#ffe448', 3.6, .66).rotation.y = Math.PI;
  sign('ROYAL GREENS LINKS', [-24.82, 4.2, 0], '#39ff9a', 4.6, .75).rotation.y = Math.PI / 2;
  // Memorabilia & Trophy Display Cases
  for (const [tx, tz, cColor] of [[-10.8, -6.8, 0xff7a2f], [-10.8, 6.8, 0x39ff9a]]) {
    box(scene, [1.5, 1.0, .9], [tx, .5, tz], pbr('brushed', { color: 0x1e293b, metal: true }));
    const tGlass = new THREE.Mesh(new THREE.BoxGeometry(1.4, .85, .8), new THREE.MeshPhysicalMaterial({ color: 0xcffafe, transparent: true, opacity: .18, roughness: .06 }));
    tGlass.position.set(tx, 1.42, tz); scene.add(tGlass);
    box(scene, [1.44, .05, .84], [tx, 1.86, tz], neon(cColor));
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(.22, .11, .42, 12), new THREE.MeshStandardMaterial({ color: 0xffd23f, metalness: .92, roughness: .16 }));
    cup.position.set(tx, 1.24, tz); scene.add(cup);
  }
  // Spectator Bleacher Seating
  for (const [bx, bz, ry] of [[-17.0, -7.8, 0], [-17.0, 7.8, Math.PI]]) {
    const b1 = box(scene, [6.0, .38, .65], [bx, .19, bz], new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: .65 }));
    b1.rotation.y = ry;
    box(scene, [6.0, .06, .68], [bx, .4, bz], new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: .5 }));
  }
  // 1) Neon Hoops Basketball Booth (-14.5, 0, -4.4)
  const spHoopsGroup = new THREE.Group(); spHoopsGroup.position.set(-14.5, 0, -4.4);
  const hoopsFloor = new THREE.Mesh(new THREE.BoxGeometry(2.6, .08, 2.8), new THREE.MeshStandardMaterial({ color: 0xc27838, roughness: .38 }));
  hoopsFloor.position.y = .04; spHoopsGroup.add(hoopsFloor);
  const hoopsLine = new THREE.Mesh(new THREE.BoxGeometry(2.2, .02, 2.4), new THREE.MeshBasicMaterial({ color: 0xff7a2f, wireframe: true }));
  hoopsLine.position.y = .085; spHoopsGroup.add(hoopsLine);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(.07, .09, 2.65, 10), new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: .7 }));
  pole.position.set(0, 1.32, -1.15); spHoopsGroup.add(pole);
  const bBoard = new THREE.Mesh(new THREE.BoxGeometry(1.4, .95, .07), new THREE.MeshPhysicalMaterial({ color: 0xe0f7ff, transparent: true, opacity: .65, roughness: .1 }));
  bBoard.position.set(0, 2.35, -.98); spHoopsGroup.add(bBoard);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(.26, .03, 8, 20), new THREE.MeshStandardMaterial({ color: 0xff5a1f, emissive: 0xff3b00, emissiveIntensity: .35 }));
  rim.rotation.x = Math.PI / 2; rim.position.set(0, 2.08, -.68); spHoopsGroup.add(rim);
  const bball = new THREE.Mesh(new THREE.SphereGeometry(.14, 12, 10), new THREE.MeshStandardMaterial({ color: 0xe8651a, roughness: .55 }));
  bball.position.set(-.65, .22, .85); spHoopsGroup.add(bball);
  const hoopsSign = sign('NEON HOOPS', '#ff7a2f', 2.1, .44); hoopsSign.position.set(0, 3.15, -.95); spHoopsGroup.add(hoopsSign);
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
  const golfSign = sign('ROYAL GREENS GOLF', '#39ff9a', 2.4, .46); golfSign.position.set(-.2, 2.55, 0); golfSign.rotation.y = Math.PI / 2; spGolfGroup.add(golfSign);
  scene.add(spGolfGroup);

  // 3) Grand Slam Tennis Booth (-14.5, 0, 4.4)
  const spTennisGroup = new THREE.Group(); spTennisGroup.position.set(-14.5, 0, 4.4);
  const tennisCourt = new THREE.Mesh(new THREE.BoxGeometry(2.6, .08, 2.8), new THREE.MeshStandardMaterial({ color: 0x1d5bbf, roughness: .65 }));
  tennisCourt.position.y = .04; spTennisGroup.add(tennisCourt);
  const tNet = new THREE.Mesh(new THREE.BoxGeometry(2.5, .42, .05), new THREE.MeshStandardMaterial({ color: 0xf8fafc, transparent: true, opacity: .78 }));
  tNet.position.set(0, .29, 0); spTennisGroup.add(tNet);
  const tBall = new THREE.Mesh(new THREE.SphereGeometry(.08, 10, 8), new THREE.MeshStandardMaterial({ color: 0xd4ff2a, emissive: 0x3a4d00 }));
  tBall.position.set(.5, .16, .6); spTennisGroup.add(tBall);
  const tennisSign = sign('GRAND SLAM TENNIS', '#ffe448', 2.3, .44); tennisSign.position.set(0, 2.55, 1.1); tennisSign.rotation.y = Math.PI; spTennisGroup.add(tennisSign);
  scene.add(spTennisGroup);

  const sportsStations = [
    { group: spHoopsGroup, game: GAMES.find(g => g.id === 'neon-hoops'), screen: hoopsFloor, screenNormal: new THREE.Vector3(0, 1, 0) },
    { group: spGolfGroup, game: GAMES.find(g => g.id === 'royal-greens-golf'), screen: golfTurf, screenNormal: new THREE.Vector3(0, 1, 0) },
    { group: spTennisGroup, game: GAMES.find(g => g.id === 'grand-slam-tennis'), screen: tennisCourt, screenNormal: new THREE.Vector3(0, 1, 0) },
  ];

  // Dedicated Billiards & Table Tennis Recreation Room (x = 9..21, z = -7..10.5)
  const recFloor = box(scene, [12, .16, 17.5], [15, -.08, 1.75], pbr('wood', { color: 0x4b2e1e, repeat: 4 }));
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
  const rpWood = pbr('wood', { color: 0x5c341a });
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

  // Seating (spectator couches & cocktail tables) + Tournament Decorations
  for (const [cx, cz, ry] of [[11.2, -2.2, Math.PI / 2], [19.4, 4.2, -Math.PI / 2]]) {
    const seat = box(scene, [2.4, .42, .85], [cx, .21, cz], new THREE.MeshStandardMaterial({ color: 0x3b1d5e, roughness: .75 }));
    seat.rotation.y = ry;
    const back = box(scene, [2.4, .55, .2], [cx + (ry > 0 ? -.35 : .35), .65, cz], new THREE.MeshStandardMaterial({ color: 0x581c87, roughness: .7 }));
    back.rotation.y = ry;
  }
  for (const [tx, tz] of [[11.2, 1.0], [19.2, .8]]) {
    const base = new THREE.Mesh(new THREE.CylinderGeometry(.08, .22, .65, 10), pillar); base.position.set(tx, .325, tz); scene.add(base);
    const top = new THREE.Mesh(new THREE.CylinderGeometry(.48, .48, .06, 16), new THREE.MeshStandardMaterial({ color: 0x1e293b, emissive: 0x3ff6ff, emissiveIntensity: .2 }));
    top.position.set(tx, .68, tz); scene.add(top);
  }
  // Tournament Trophy Pedestal & Banners
  box(scene, [.85, 1.0, .85], [19.4, .5, -5.2], pbr('brushed', { color: 0x1e293b, metal: true }));
  const cup = new THREE.Mesh(new THREE.CylinderGeometry(.26, .12, .48, 12), new THREE.MeshStandardMaterial({ color: 0xffd23f, metalness: .9, roughness: .18 }));
  cup.position.set(19.4, 1.24, -5.2); scene.add(cup);
  sign('EXECUTIVE BILLIARDS CLUB', [14.5, 3.2, -6.82], '#3ff6ff', 5.0, .75);
  sign('TABLE TENNIS OPEN', [20.82, 3.2, 4.2], '#ff4fd8', 4.4, .75).rotation.y = -Math.PI / 2;
  // Executive Billiards pendant lamp over 3D Pool Table
  const poolPendant = new THREE.Mesh(new THREE.BoxGeometry(2.2, .12, .45), brass);
  poolPendant.position.set(14.5, 3.35, -2.2); scene.add(poolPendant);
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
  box(scene, [3.1, 2.75, .18], [0, 1.375, 10.82], new THREE.MeshStandardMaterial({ color: 0x160a22, emissive: 0x3b124d, emissiveIntensity: .6, roughness: .25 }));
  box(scene, [.16, 2.85, .26], [-1.62, 1.42, 10.78], neon('#ffe35a'));
  box(scene, [.16, 2.85, .26], [1.62, 1.42, 10.78], neon('#ffe35a'));
  box(scene, [3.4, .16, .26], [0, 2.85, 10.78], neon('#ff4fd8'));
  const portalGlow = glowSprite('#ffe35a', 3.4, .28); portalGlow.position.set(0, 1.4, 10.5); scene.add(portalGlow);
  sign('CASINO LOUNGE', [0, 3.45, 10.82], '#ffe35a', 4.6, .88).rotation.y = Math.PI;

  // Prize counter with illuminated glass display top.
  box(scene, [3.2, 1.1, 1], [3.5, .55, 9.2], pbr('laminate', { color: 0x84567c }));
  const glassCase = new THREE.Mesh(new THREE.BoxGeometry(3.05, .72, .85), new THREE.MeshPhysicalMaterial({ color: 0xa6f4ff, transparent: true, opacity: .16, roughness: .08, metalness: .1 }));
  glassCase.position.set(3.5, 1.48, 9.2); scene.add(glassCase);
  box(scene, [3.1, .04, .9], [3.5, 1.85, 9.2], neon('#ffe35a'));
  sign('PRIZES', [3.5, 2.5, 10.82], '#ffe35a', 4.2, .85).rotation.y = Math.PI;

  // Classic curved-top jukebox.
  box(scene, [1.3, 1.8, .8], [-3.6, .9, 9.2], pbr('brushed', { color: 0x604a8b, metal: true }));
  const jukeArch = new THREE.Mesh(new THREE.TorusGeometry(.61, .08, 10, 24, Math.PI), neon('#50f5ff'));
  jukeArch.position.set(-3.6, 1.8, 8.81); scene.add(jukeArch);
  const j = sign('JUKEBOX', [-3.6, 2.55, 10.8], '#50f5ff', 3.8, .82); j.rotation.y = Math.PI;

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

  let lastT = 0, nextCab = 0, lastVideo = -1, envMode = 'neon';
  const hemi = scene.children.find(c => c.isHemisphereLight);
  const dir = scene.children.find(c => c.isDirectionalLight);
  const setEnv = mode => {
    envMode = mode || 'neon';
    if (envMode === 'day') {
      scene.background.set('#2a4870'); scene.fog.color.set('#2a4870');
      if (hemi) hemi.intensity = 2.4; if (dir) dir.intensity = 1.6;
    } else if (envMode === 'night') {
      scene.background.set('#030108'); scene.fog.color.set('#030108');
      if (hemi) hemi.intensity = 0.65; if (dir) dir.intensity = 0.35;
    } else {
      scene.background.set('#090314'); scene.fog.color.set('#090314');
      if (hemi) hemi.intensity = 1.35; if (dir) dir.intensity = 0.75;
    }
  };
  return { scene, cabinets, recTables, sportsStations, wingStations, addPrize, setEnv,
    update(time) {
      const dt = Math.min(.05, Math.max(0, time - lastT)); lastT = time;
      for (const n of npcs) n.update(dt);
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
      if (envMode === 'party' && hemi) {
        hemi.color.setHSL((time * 0.25) % 1, 0.85, 0.65);
      }
      // Stagger attract-screen updates (3 cabinets per frame) for smooth 60 FPS.
      for (let k = 0; k < 3; k++) {
        const c = cabinets[nextCab % cabinets.length];
        nextCab = (nextCab + 1) % cabinets.length;
        const g = c.attractCanvas.getContext('2d');
        drawAttract(g, c.game, time, 256, 192, Save.hi(c.game.id));
        c.attractTex.needsUpdate = true;
      }
      // Subtle animated joystick & video monitor wall.
      cabinets.forEach((c, i) => {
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
        vg.fillStyle = '#070312'; vg.fillRect(0, 0, 512, 256);
        for (let row = 0; row < 2; row++) for (let col = 0; col < 4; col++) {
          const px = col * 128 + 4, py = row * 128 + 4;
          vg.fillStyle = '#120826'; vg.fillRect(px, py, 120, 120);
          vg.strokeStyle = (row + col) % 2 ? '#3cf2ff' : '#ff48d8'; vg.lineWidth = 3; vg.strokeRect(px + 2, py + 2, 116, 116);
          for (let b = 0; b < 8; b++) {
            const h = 18 + Math.abs(Math.sin(time * 4 + b * .7 + col + row * 2)) * 78;
            vg.fillStyle = b % 2 ? '#3cf2ff' : '#ff48d8';
            vg.fillRect(px + 12 + b * 12, py + 108 - h, 8, h);
          }
        }
        videoTex.needsUpdate = true;
      }
    },
  };
}

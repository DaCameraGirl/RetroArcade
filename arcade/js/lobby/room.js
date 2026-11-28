import * as THREE from 'three';
import { GAMES, PRIZES } from '../data.js';
import { pbr, model, canvasTexture } from '../core/assets.js';
import { buildCabinet } from './cabinet.js';
import { glowSprite } from '../core/fx.js';
import { sideArtTexture } from './art.js';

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

export function createRoom() {
  const scene = new THREE.Scene(); scene.background = new THREE.Color('#080416');
  scene.fog = new THREE.FogExp2('#100720', 0.024);
  scene.add(new THREE.HemisphereLight(0x9e95e8, 0x251326, 1.55));
  const fill = new THREE.DirectionalLight(0xffbdd9, .8); fill.position.set(5, 10, 3); scene.add(fill);
  for (const [x, z, color] of [[-5,-5,0xff52c7],[5,-5,0x4defff],[-5,4,0x4defff],[5,4,0xff52c7],[0,-9,0xffc34d],[0,8,0xffc34d]]) {
    const light = new THREE.PointLight(color, 10, 9, 2); light.position.set(x, 3.1, z); scene.add(light);
  }
  const carpet = arcadeCarpet();
  box(scene, [18, .16, 22], [0, -.08, 0], carpet);
  const wall = pbr('bricks', { repeat: 5, color: 0x3b2b60 });
  box(scene, [18, 5, .25], [0, 2.5, -11], wall);
  box(scene, [18, 5, .25], [0, 2.5, 11], wall);
  box(scene, [.25, 5, 22], [-9, 2.5, 0], wall);
  box(scene, [.25, 5, 22], [9, 2.5, 0], wall);
  box(scene, [18, .15, 22], [0, 5.08, 0], pbr('ceiling', { repeat: 5, color: 0x64627d }));
  const brass = new THREE.MeshStandardMaterial({ color: 0x9f6f39, metalness: .85, roughness: .3 });
  const pillar = pbr('brushed', { color: 0x4b4465, metal: true });
  for (const x of [-8.8, 8.8]) {
    box(scene, [.08, .08, 22], [x, 1.45, 0], neon('#ff4bb6'));
    box(scene, [.1, .1, 22], [x, .25, 0], brass);
    for (let z = -9; z <= 9; z += 3) {
      box(scene, [.32, 4.5, .32], [x, 2.25, z], pillar);
      const sconce = glowSprite(z % 2 ? '#ff4bb6' : '#42eaff', .75, .65); sconce.position.set(x * .98, 2.9, z); scene.add(sconce);
    }
  }
  for (let z = -8.5; z <= 8.5; z += 1.7) {
    box(scene, [2.35, .014, .035], [0, .018, z], neon(z % 3 ? '#2dbfdb' : '#f95ac9'));
  }
  for (let x of [-2.9, 2.9]) {
    box(scene, [.06, 4.7, .06], [x, 2.36, -10.77], neon('#fb57bc'));
    box(scene, [.06, 4.7, .06], [x, 2.36, 10.77], neon('#48ebff'));
  }
  for (let z = -8; z <= 8; z += 4) {
    for (let x of [-5.4, 0, 5.4]) {
      const c = (Math.round(z + x) % 2) ? '#ff4fd8' : '#43eaff';
      box(scene, [3.8, .055, .08], [x, 4.98, z], neon(c));
      const g = glowSprite(c, 3.5, .28); g.position.set(x, 4.8, z); scene.add(g);
    }
  }
  // Cabinets face the center aisle in two long banks.
  const cabinets = GAMES.map((game, i) => {
    const cabinet = buildCabinet(game);
    const side = i < 6 ? -1 : 1;
    const lane = i < 6 ? i : i - 6;
    cabinet.group.position.set(side * 6.5, 0, -6.8 + lane * 2.65);
    cabinet.group.rotation.y = side < 0 ? Math.PI / 2 : -Math.PI / 2;
    scene.add(cabinet.group);
    const platform = box(scene, [1.6, .055, 1.55], [side * 6.5, .02, -6.8 + lane * 2.65], neon(game.a));
    platform.material = new THREE.MeshBasicMaterial({ color: game.a, transparent: true, opacity: .15 });
    const posterTex=sideArtTexture(game);
    const poster=new THREE.Mesh(new THREE.PlaneGeometry(1.2,1.65),new THREE.MeshStandardMaterial({map:posterTex,emissiveMap:posterTex,emissive:0xffffff,emissiveIntensity:.3,roughness:.38,side:THREE.DoubleSide}));
    poster.position.set(side*8.74,3.55,-6.8+lane*2.65);poster.rotation.y=side<0?Math.PI/2:-Math.PI/2;scene.add(poster);
    box(scene,[.06,1.79,1.34],[side*8.81,3.55,-6.8+lane*2.65],brass);
    return cabinet;
  });
  for(let i=0;i<GAMES.length;i++){
    const side=i<6?-1:1,lane=i<6?i:i-6,z=-6.8+lane*2.65;
    model('stool',{height:.65}).then(figure=>{figure.position.set(side*4.8,0,z);figure.rotation.y=side<0?Math.PI/2:-Math.PI/2;scene.add(figure);}).catch(()=>{});
  }
  for(const [x,z] of [[-7.8,-9.4],[7.8,-9.4],[-7.8,9.3],[7.8,9.3],[-8.1,0],[8.1,0]]){
    model('plant',{height:1.45}).then(figure=>{figure.position.set(x,0,z);scene.add(figure);}).catch(()=>{});
    const lamp=glowSprite('#87ffe3',1.25,.18);lamp.position.set(x,1.5,z);scene.add(lamp);
  }
  const sign = (text, pos, color) => {
    const c = document.createElement('canvas'); c.width = 1024; c.height = 192;
    const g = c.getContext('2d'); g.fillStyle = '#09041c'; g.fillRect(0, 0, 1024, 192);
    g.strokeStyle = color; g.lineWidth = 9; g.strokeRect(8, 8, 1008, 176);
    g.fillStyle = color; g.font = 'bold 86px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 512, 96);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(5.5, 1.03), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), toneMapped: false }));
    m.position.set(...pos); scene.add(m); return m;
  };
  sign('NEON NIGHTS', [0, 3.35, -10.84], '#ff53ce');
  sign('CASINO FLOOR', [0, 2.6, 10.84], '#ffe35a').rotation.y = Math.PI;
  box(scene, [3.2, 1.1, 1], [3.5, .55, 9.2], pbr('laminate', { color: 0x84567c }));
  sign('PRIZES', [3.5, 2.4, 10.82], '#ffe35a').rotation.y = Math.PI;
  box(scene, [1.3, 1.8, .8], [-3.6, .9, 9.2], pbr('brushed', { color: 0x604a8b, metal: true }));
  const j = sign('JUKEBOX', [-3.6, 2.25, 8.72], '#50f5ff'); j.rotation.y = Math.PI;
  const prizes = new THREE.Group(); prizes.position.set(3.5, 1.18, 8.9); scene.add(prizes);
  const addPrize = async prize => {
    if (!prize.model) return;
    try {
      const figure = await model(prize.model, { height: prize.h || .3 });
      figure.position.set((PRIZES.indexOf(prize) % 4 - 1.5) * .58, 0, 0);
      prizes.add(figure);
    } catch (err) { console.warn('Prize model unavailable', prize.id, err); }
  };
  return { scene, cabinets, addPrize,
    update(time) {
      cabinets.forEach((c, i) => {
        if (Math.floor(time * 3 + i) % 3) return;
        const g = c.attractCanvas.getContext('2d');
        g.fillStyle = '#080516'; g.fillRect(0, 0, 256, 192);
        g.fillStyle = c.game.a; g.font = 'bold 19px sans-serif'; g.textAlign = 'center';
        g.fillText(c.game.title, 128, 55); g.fillStyle = c.game.b;
        for (let n = 0; n < 12; n++) g.fillRect(20 + n * 19, 115 + Math.sin(time * 3 + n) * 21, 9, 9);
        g.fillStyle = '#fff'; g.font = '12px sans-serif'; g.fillText('PRESS E TO PLAY', 128, 163);
        c.attractTex.needsUpdate = true;
      });
    },
  };
}

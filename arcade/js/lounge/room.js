import * as THREE from 'three';
import { STATIONS } from './data.js';
import { pbr, canvasTexture, model, Animator } from '../core/assets.js';
import { glowSprite } from '../core/fx.js';

const mat = (color, metalness = .1, roughness = .4) => new THREE.MeshStandardMaterial({ color, metalness, roughness });
const neon = color => new THREE.MeshBasicMaterial({ color, toneMapped: false });

function box(parent, size, at, material) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), material);
  mesh.position.set(...at); mesh.castShadow = true; mesh.receiveShadow = true; parent.add(mesh); return mesh;
}
function sign(text, color, w = 1.55, h = .4) {
  const tex = canvasTexture(768, 192, (g, W, H) => {
    g.fillStyle = '#100714'; g.fillRect(0, 0, W, H);
    g.strokeStyle = color; g.lineWidth = 9; g.strokeRect(8, 8, W - 16, H - 16);
    g.font = 'bold 70px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.shadowColor = color; g.shadowBlur = 20; g.fillStyle = '#fff'; g.fillText(text, W / 2, H / 2, 740);
  });
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false, side: THREE.DoubleSide }));
}
function carpetMaterial() {
  const tex = canvasTexture(512, 512, (g, w, h) => {
    g.fillStyle = '#251025'; g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 64) for (let x = 0; x < w; x += 64) {
      g.strokeStyle = '#8d2d5e'; g.lineWidth = 5; g.strokeRect(x + 8, y + 8, 48, 48);
      g.strokeStyle = '#d0a451'; g.lineWidth = 3; g.beginPath(); g.moveTo(x + 32, y + 8); g.lineTo(x + 56, y + 32); g.lineTo(x + 32, y + 56); g.lineTo(x + 8, y + 32); g.closePath(); g.stroke();
      g.fillStyle = '#4b164d'; g.beginPath(); g.arc(x + 32, y + 32, 6, 0, Math.PI * 2); g.fill();
    }
  });
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(4, 5);
  return new THREE.MeshStandardMaterial({ map: tex, roughness: .95 });
}
function feltMaterial(station) {
  const tex = canvasTexture(512, 512, (g, w, h) => {
    g.fillStyle = station.id === 'roulette' ? '#17382c' : '#124c3d'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#d4a64a'; g.lineWidth = 8;
    g.beginPath(); g.arc(w / 2, h / 2, 210, 0, Math.PI * 2); g.stroke();
    g.font = 'bold 28px sans-serif'; g.fillStyle = '#f2d588'; g.textAlign = 'center';
    g.fillText(station.id === 'blackjack' ? 'BLACKJACK PAYS 3 TO 2' : station.id === 'poker' ? 'JACKS OR BETTER' : 'VIP ROULETTE', w / 2, h * .76);
  });
  return new THREE.MeshStandardMaterial({ map: tex, roughness: .78 });
}
function display(station) {
  const canvas = document.createElement('canvas'); canvas.width = 512; canvas.height = 320;
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(1.15, .72), new THREE.MeshBasicMaterial({ map: texture, toneMapped: false }));
  screen.position.set(0, 1.42, .49);
  return { canvas, texture, screen };
}
function slotCabinet(station) {
  const group = new THREE.Group(); group.name = 'slot:' + station.id;
  const accent = mat(station.a, .55, .24), edge = mat(station.b, .7, .26);
  const dark = mat('#160f24', .38, .29), glass = mat('#11172d', .25, .11);
  const wood = station.id === 'fruit' ? pbr('laminate', { color: 0x9b4b39 }) : dark;
  box(group, [1.45, 2.45, .9], [0, 1.225, 0], wood);
  box(group, [1.27, .89, .06], [0, 1.42, .49], glass);
  box(group, [1.32, .07, .12], [0, .93, .52], accent);
  box(group, [1.35, .45, .98], [0, .43, .03], wood);
  box(group, [1.48, .08, 1], [0, .09, 0], edge);
  for (const sx of [-1, 1]) {
    box(group, [.075, 2.35, .95], [sx * .72, 1.2, 0], accent);
    const glow = glowSprite(station.a, .44, .35); glow.position.set(sx * .75, 1.42, .47); group.add(glow);
  }
  const marquee = sign(station.title, station.a, 1.35, .33); marquee.position.set(0, 2.25, .48); group.add(marquee);
  const { canvas, texture, screen } = display(station); group.add(screen);
  const controls = new THREE.Group(); controls.position.set(0, .83, .57); group.add(controls);
  for (let i = 0; i < 3; i++) {
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(.09, .09, .025, 20), edge);
    ring.rotation.x = Math.PI / 2; ring.position.x = (i - 1) * .29; controls.add(ring);
    const btn = new THREE.Mesh(new THREE.CylinderGeometry(.065, .065, .045, 20), new THREE.MeshStandardMaterial({ color: station.a, emissive: station.a, emissiveIntensity: .5 }));
    btn.rotation.x = Math.PI / 2; btn.position.set((i - 1) * .29, 0, .025); controls.add(btn);
  }
  if (station.id === 'egypt') {
    const crown = new THREE.Mesh(new THREE.ConeGeometry(.82, .68, 4), edge); crown.rotation.y = Math.PI / 4; crown.position.set(0, 2.72, 0); group.add(crown);
    for (const sx of [-1, 1]) box(group, [.18, 2.2, .22], [sx * .83, 1.26, .29], edge);
  } else if (station.id === 'ocean') {
    for (const sx of [-1, 1]) {
      const fin = new THREE.Mesh(new THREE.ConeGeometry(.26, .9, 3), new THREE.MeshPhysicalMaterial({ color: station.b, transparent: true, opacity: .66, metalness: .2, roughness: .12 }));
      fin.rotation.z = sx * .45; fin.position.set(sx * .86, 1.74, .08); group.add(fin);
    }
    for (let i = 0; i < 8; i++) { const b = new THREE.Mesh(new THREE.SphereGeometry(.035 + i % 3 * .015, 8, 6), new THREE.MeshPhysicalMaterial({ color: 0xc8ffff, transparent: true, opacity: .6 })); b.position.set((i % 2 ? 1 : -1) * (.57 + i % 3 * .11), .5 + i * .19, .46); group.add(b); }
  } else if (station.id === 'neon') {
    for (const sx of [-1, 1]) {
      const wing = box(group, [.14, 1.65, .16], [sx * .87, 1.42, .13], edge); wing.rotation.z = sx * .24;
      const tube = glowSprite(station.a, .5, .28); tube.position.set(sx * .87, 2.28, .3); group.add(tube);
    }
    const crown = sign('777', station.b, .76, .46); crown.position.set(0, 2.72, .48); group.add(crown);
  } else if (station.id === 'haunt') {
    const arch = new THREE.Mesh(new THREE.TorusGeometry(.69, .11, 10, 28, Math.PI), accent);
    arch.position.set(0, 2.4, .48); group.add(arch);
    for (const sx of [-1, 1]) { box(group, [.11, .32, .11], [sx * .6, 2.58, .48], mat('#e5dfc9')); const flame = glowSprite('#ffb35d', .34, .45); flame.position.set(sx * .6, 2.78, .49); group.add(flame); }
  } else {
    const crown = new THREE.Mesh(new THREE.TorusGeometry(.57, .09, 10, 24, Math.PI), edge);
    crown.position.set(0, 2.38, .46); group.add(crown);
  }
  const seat = new THREE.Group(); seat.position.set(0, 0, 1.25); group.add(seat);
  box(seat, [.56, .08, .52], [0, .55, 0], dark); box(seat, [.12, .51, .12], [0, .27, 0], edge); box(seat, [.65, .06, .62], [0, .02, 0], edge);
  return { group, station, canvas, texture, displayState: null, kind: 'slot' };
}
function tableStation(station) {
  const group = new THREE.Group(); group.name = 'table:' + station.id;
  const dark = mat('#191018', .25, .28), rail = mat('#926331', .6, .31), felt = feltMaterial(station);
  const table = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.3, .2, 40), rail); table.scale.z = .64; table.position.y = .89; group.add(table);
  const top = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.2, .025, 40), felt); top.scale.z = .64; top.position.y = 1.02; group.add(top);
  box(group, [.55, .8, .55], [0, .43, 0], dark);
  const title = sign(station.title, station.a, 1.55, .35); title.position.set(0, 1.82, -.4); group.add(title);
  for (const [x, z] of [[-.72, .75], [0, .91], [.72, .75]]) {
    box(group, [.41, .08, .35], [x, .53, z], rail); box(group, [.1, .5, .1], [x, .27, z], dark);
  }
  let wheel = null, ball = null;
  if (station.id === 'roulette') {
    wheel = new THREE.Group(); wheel.position.set(0, 1.09, -.09); group.add(wheel);
    const outer = new THREE.Mesh(new THREE.TorusGeometry(.52, .08, 12, 40), rail); outer.rotation.x = Math.PI / 2; wheel.add(outer);
    const turret = new THREE.Mesh(new THREE.ConeGeometry(.12, .22, 12), mat('#e3ba59', .85, .2)); turret.position.y = .11; wheel.add(turret);
    for (let i = 0; i < 24; i++) {
      const a = i * Math.PI * 2 / 24;
      const tile = new THREE.Mesh(new THREE.BoxGeometry(.16, .025, .15), mat(i === 0 ? '#1b9e4b' : i % 2 ? '#c43139' : '#1a1b1d'));
      tile.position.set(Math.sin(a) * .36, 0, Math.cos(a) * .36); tile.rotation.y = a; wheel.add(tile);
    }
    ball = new THREE.Mesh(new THREE.SphereGeometry(.055, 12, 8), mat('#f6f0d6', .2, .1)); ball.position.set(.5, .08, 0); wheel.add(ball);
  } else {
    for (let i = 0; i < 5; i++) { const card = box(group, [.16, .012, .23], [-.45 + i * .22, 1.04, -.05], mat('#f4ece0')); card.rotation.y = (i - 2) * .09; }
    for (let i = 0; i < 5; i++) { const chip = new THREE.Mesh(new THREE.CylinderGeometry(.075, .075, .025, 20), mat(i % 2 ? station.a : station.b)); chip.position.set(.52, 1.05 + i * .028, .22); group.add(chip); }
  }
  return { group, station, kind: station.kind, wheel, ball };
}

const SHORT_GLYPH = {
  CHERRY: '🍒', LEMON: '🍋', PLUM: '🫐', BELL: '🔔', SEVEN: '777',
  SCARAB: '🪲', ANKH: '☥', SUN: '☀', CROWN: '👑', GEM: '💎', WILD: '★',
  PEARL: '◉', CORAL: '🪸', TURTLE: '🐢', WHALE: '🐋', SHELL: '🐚',
  BAR: 'BAR', STAR: '★', BOLT: '⚡', DIAMOND: '◆',
  GHOST: '👻', BAT: '🦇', MOON: '🌙', PUMPKIN: '🎃', CANDLE: '🕯',
};

function paintReels(machine, time) {
  const { canvas, texture, station } = machine, g = canvas.getContext('2d');
  const state = machine.displayState || { reels: Array(station.reels).fill(station.symbols[0]), spinning: false };
  g.fillStyle = '#090b1c'; g.fillRect(0, 0, 512, 320);
  const grad = g.createLinearGradient(0, 0, 512, 320); grad.addColorStop(0, station.a); grad.addColorStop(1, station.b);
  g.fillStyle = grad; g.font = 'bold 30px sans-serif'; g.textAlign = 'center'; g.fillText(station.title, 256, 44);
  const n = station.reels, w = 450 / n;
  for (let i = 0; i < n; i++) {
    const x = 31 + i * w;
    g.fillStyle = '#f8eeda'; g.fillRect(x, 82, w - 6, 134);
    let symbol = state.reels[i] || station.symbols[0];
    if (state.spinning) symbol = station.symbols[Math.floor(time * 16 + i * 3) % station.symbols.length];
    g.fillStyle = station.a; g.font = `bold ${n === 3 ? 34 : 24}px sans-serif`;
    g.fillText(SHORT_GLYPH[symbol] || symbol.slice(0, 3), x + (w - 6) / 2, 144, w - 12);
    g.fillStyle = '#241328'; g.font = `bold ${n === 3 ? 16 : 12}px sans-serif`;
    g.fillText(symbol, x + (w - 6) / 2, 192, w - 12);
    g.fillStyle = station.a; g.fillRect(x, 79, w - 6, 5); g.fillRect(x, 215, w - 6, 5);
  }
  g.font = 'bold 21px sans-serif'; g.fillStyle = '#fff';
  g.fillText(state.spinning ? 'SPINNING...' : state.win ? 'WIN +' + state.win : 'PRESS E TO PLAY', 256, 275);
  texture.needsUpdate = true;
}

export function createLoungeRoom() {
  const scene = new THREE.Scene(); scene.background = new THREE.Color('#130816'); scene.fog = new THREE.FogExp2('#160c18', .022);
  scene.add(new THREE.HemisphereLight(0xf3d9cf, 0x190916, 1.3));
  const key = new THREE.DirectionalLight(0xffd79a, .75); key.position.set(-4, 8, 6); scene.add(key);
  for (const [x, z, c] of [[-5, -5, 0xff4f87], [5, -5, 0x6ffff1], [-5, 4, 0xffc75b], [5, 4, 0x956cff], [0, -9, 0xffbd6b]]) {
    const lamp = new THREE.PointLight(c, 7.5, 9.5, 2); lamp.position.set(x, 3.2, z); scene.add(lamp);
  }
  box(scene, [18, .18, 22], [0, -.09, 0], carpetMaterial());
  const wall = pbr('bricks', { repeat: 4, color: 0x5d3542 });
  box(scene, [18, 5, .24], [0, 2.5, -11], wall); box(scene, [18, 5, .24], [0, 2.5, 11], wall);
  box(scene, [.24, 5, 22], [-9, 2.5, 0], wall); box(scene, [.24, 5, 22], [9, 2.5, 0], wall);
  box(scene, [18, .15, 22], [0, 5.08, 0], mat('#231826'));

  for (let z = -8; z <= 8; z += 4) {
    for (const x of [-5, 0, 5]) {
      box(scene, [3.1, .05, .07], [x, 4.97, z], neon(z % 8 ? '#c93b9f' : '#f0b85a'));
      const glow = glowSprite(z % 8 ? '#ff5ab5' : '#ffd275', 2.4, .25); glow.position.set(x, 4.8, z); scene.add(glow);
    }
  }
  // Art-Deco ceiling chandelier centerpiece.
  const chandelier = new THREE.Group(); chandelier.position.set(0, 4.55, -.5); scene.add(chandelier);
  for (const [r, y, c] of [[1.35, .1, '#ffd478'], [.85, -.15, '#ff5ab5'], [.42, -.35, '#6ffff1']]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(r, .035, 8, 32), neon(c));
    ring.rotation.x = Math.PI / 2; ring.position.y = y; chandelier.add(ring);
  }
  chandelier.add(glowSprite('#ffd478', 3.4, .22));

  for (const x of [-8.75, 8.75]) {
    for (let z = -9; z <= 9; z += 3) {
      box(scene, [.24, 4.6, .24], [x, 2.3, z], mat('#8e6644', .7, .32));
      const lamp = glowSprite('#ffbf7c', .8, .62); lamp.position.set(x * .98, 3, z); scene.add(lamp);
    }
  }

  // VIP Bar Counter at the far wall (z = -9.4).
  const barMat = pbr('laminate', { color: 0x6b3228 });
  const brass = mat('#d6a852', .85, .25);
  box(scene, [5.2, 1.1, 1.15], [0, .55, -9.4], barMat);
  box(scene, [5.4, .09, 1.3], [0, 1.12, -9.4], brass);
  box(scene, [5.3, .05, .05], [0, .25, -8.72], brass);
  const vipSign = sign('VIP LOUNGE · PRACTICE CREDITS', '#ffd87a', 4.4, .75);
  vipSign.position.set(0, 3.2, -10.82); scene.add(vipSign);
  for (const sx of [-1.8, 0, 1.8]) {
    model('stool', { height: .72 }).then(m => { m.position.set(sx, 0, -8.15); scene.add(m); }).catch(() => {});
  }

  // Zone neon headers above Slots (left) and Tables (right).
  const slotsSign = sign('SLOTS', '#ff5ab5', 2.8, .55); slotsSign.position.set(-8.8, 3.9, 0); slotsSign.rotation.y = Math.PI / 2; scene.add(slotsSign);
  const tablesSign = sign('TABLES', '#48d697', 2.8, .55); tablesSign.position.set(8.8, 3.9, 0); tablesSign.rotation.y = -Math.PI / 2; scene.add(tablesSign);

  const stations = STATIONS.map((station, i) => {
    const item = station.kind === 'slot' ? slotCabinet(station) : tableStation(station);
    if (station.kind === 'slot') { item.group.position.set(-6.4, 0, -6 + i * 3); item.group.rotation.y = Math.PI / 2; }
    else { item.group.position.set(5.7, 0, -5 + (i - 5) * 4); item.group.rotation.y = -Math.PI / 2; }
    scene.add(item.group); return item;
  });

  // Gold EXIT doorway portal back to the 3D Arcade.
  box(scene, [3.1, 2.75, .18], [0, 1.375, 10.82], mat('#1b0b26', .3, .25));
  box(scene, [.16, 2.85, .26], [-1.62, 1.42, 10.78], neon('#ffd87a'));
  box(scene, [.16, 2.85, .26], [1.62, 1.42, 10.78], neon('#ffd87a'));
  box(scene, [3.4, .16, .26], [0, 2.85, 10.78], neon('#ffd87a'));
  const exit = sign('EXIT TO ARCADE', '#ffd87a', 3.6, .72); exit.position.set(0, 3.45, 10.82); exit.rotation.y = Math.PI; scene.add(exit);
  const portalGlow = glowSprite('#ffd87a', 3.2, .24); portalGlow.position.set(0, 1.4, 10.5); scene.add(portalGlow);

  for (const [x, z] of [[-7.6, -9.5], [7.6, -9.5], [-7.6, 9.5], [7.6, 9.5]]) {
    model('plant', { height: 1.6 }).then(m => { m.position.set(x, 0, z); scene.add(m); }).catch(() => {});
  }

  // Animated NPC bartender & lounge guests.
  const npcs = [];
  const spawnNpc = (asset, h, x, z, ry, clip) => {
    model(asset, { height: h }).then(fig => {
      fig.position.set(x, 0, z); fig.rotation.y = ry; scene.add(fig);
      const a = new Animator(fig); a.play(clip, { fade: 0 }); npcs.push(a);
    }).catch(() => {});
  };
  spawnNpc('robot', 1.55, 0, -10.25, 0, 'Wave');
  spawnNpc('astronaut', 1.6, 3.8, 3.5, Math.PI / 2, 'Idle');
  spawnNpc('rabbit', 1.35, -4.4, -3.0, -Math.PI / 2, 'Idle');

  let lastPaint = -1, lastT = 0;
  return { scene, stations,
    update(time) {
      const dt = Math.min(.05, Math.max(0, time - lastT)); lastT = time;
      for (const n of npcs) n.update(dt);
      chandelier.rotation.y = time * .2;
      const tick = Math.floor(time * 12);
      for (const item of stations) {
        if (item.kind === 'slot' && tick !== lastPaint) paintReels(item, time);
        if (item.wheel) { item.wheel.rotation.y = time * .52; item.ball.position.set(Math.cos(time * 2.5) * .5, .08, Math.sin(time * 2.5) * .5); }
      }
      lastPaint = tick;
    },
  };
}

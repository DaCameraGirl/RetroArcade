import * as THREE from 'three';
import { STATIONS } from './data.js';
import { paintSlotSymbol } from './symbols.js';
import { pbr, canvasTexture, model, Animator } from '../core/assets.js';
import { glowSprite } from '../core/fx.js';
import { createRouletteWheel, pocketColor } from './roulette.js';
import { buildDiceTray } from './dice.js';
import { paintGrandCard } from './card-art.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { reelFrame } from './slot-reels.js';
import { slotCabinet } from './cabinets.js';
import { salonCabinet } from './salon-cabinets.js';
import { buildObservatory, LAYOUT as OBSERVATORY_LAYOUT } from './specialty-room.js';
import { Finishes, plaque, crystalChandelier, flutedColumn, wallSconce, cofferedCeiling, velvetRope, mouldedPanel } from './interiors.js';

const mat = (color, metalness = .1, roughness = .4) => new THREE.MeshStandardMaterial({ color, metalness, roughness });

function box(parent, size, at, material) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), material);
  mesh.position.set(...at); mesh.castShadow = true; mesh.receiveShadow = true; parent.add(mesh); return mesh;
}
function sign(text, color, w = 1.55, h = .4) {
  const tex = canvasTexture(768, Math.round(768 * h / w), (g, W, H) => {
    const bg = g.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#191b22'); bg.addColorStop(1, '#0b0c10');
    g.fillStyle = bg; g.fillRect(0, 0, W, H);
    g.strokeStyle = '#c9a467'; g.lineWidth = 6; g.strokeRect(6, 6, W - 12, H - 12);
    g.strokeStyle = color; g.globalAlpha = .55; g.lineWidth = 2; g.strokeRect(18, 18, W - 36, H - 36); g.globalAlpha = 1;
    const gold = g.createLinearGradient(0, H * .2, 0, H * .8);
    gold.addColorStop(0, '#fff3d6'); gold.addColorStop(.5, '#d7b77a'); gold.addColorStop(.56, '#a68246'); gold.addColorStop(1, '#f0d9a6');
    const size = Math.min(H * .52, W * .9 / Math.max(5, text.length * .6));
    g.font = `500 ${size}px Didot, 'Bodoni MT', Georgia, serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
    if ('letterSpacing' in g) g.letterSpacing = `${Math.round(size * .1)}px`;
    g.shadowColor = 'rgba(0,0,0,.85)'; g.shadowOffsetY = 3; g.shadowBlur = 5;
    g.fillStyle = gold; g.fillText(text, W / 2, H / 2 + 2, W * .9);
  });
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide }));
}
// Clipped boxwood topiary: two noise-displaced foliage spheres on a stem.
let foliageGeometry = null;
function topiary(x, z) {
  if (!foliageGeometry) {
    foliageGeometry = new THREE.IcosahedronGeometry(.3, 2);
    const p = foliageGeometry.attributes.position, v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      const n = Math.sin(v.x * 37) * Math.sin(v.y * 41) * Math.sin(v.z * 43);
      v.multiplyScalar(1 + n * .06);
      p.setXYZ(i, v.x, v.y, v.z);
    }
    foliageGeometry.computeVertexNormals();
  }
  const group = new THREE.Group(); group.position.set(x, 0, z);
  const leaves = new THREE.MeshStandardMaterial({ color: '#1f4a2e', roughness: .92 });
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(.025, .03, .9, 8), new THREE.MeshStandardMaterial({ color: '#3a3226', roughness: .9 }));
  stem.position.y = 1.05; group.add(stem);
  for (const [y, s] of [[.95, 1], [1.62, .72]]) {
    const ball = new THREE.Mesh(foliageGeometry, leaves); ball.position.y = y; ball.scale.setScalar(s); ball.castShadow = true; group.add(ball);
  }
  return group;
}

function feltMaterial(station) {
  const tex = canvasTexture(512, 512, (g, w, h) => {
    g.fillStyle = station.id === 'roulette' ? '#133d2b' : '#0f4a36';
    g.fillRect(0, 0, w, h);
    g.strokeStyle = '#d4a64a';
    g.lineWidth = 8;
    g.beginPath(); g.arc(w / 2, h / 2, 214, 0, Math.PI * 2); g.stroke();
    g.strokeStyle = 'rgba(255,216,122,0.55)';
    g.lineWidth = 3;
    g.beginPath(); g.arc(w / 2, h / 2, 165, 0.25, Math.PI - 0.25); g.stroke();
    // Player betting boxes
    for (let i = -1; i <= 1; i++) {
      g.strokeStyle = '#ffd87a';
      g.lineWidth = 4;
      g.strokeRect(w / 2 + i * 115 - 26, h * 0.62, 52, 52);
    }
    g.font = 'bold 26px Georgia, serif';
    g.fillStyle = '#ffe599';
    g.textAlign = 'center';
    const labels = { blackjack: 'BLACKJACK PAYS 3 TO 2', poker: 'ROYAL FLUSH BONUS 50x', draw: 'FIVE-CARD DRAW', sicbo: 'THREE DICE', roulette: 'ROULETTE' };
    g.fillText(labels[station.id], w / 2, h * 0.84);
  });
  return new THREE.MeshStandardMaterial({ map: tex, roughness: .76 });
}

function makePlayingCardMesh(rank, suit) {
  const tex = canvasTexture(280, 392, g => paintGrandCard(g, rank, suit));
  const faceMat = new THREE.MeshPhysicalMaterial({ map: tex, roughness: 0.22, clearcoat: 0.75 });
  const edgeMat = new THREE.MeshStandardMaterial({ color: 0xe6dcc8, roughness: 0.4 });
  return new THREE.Mesh(
    new THREE.BoxGeometry(0.18, 0.012, 0.26),
    [edgeMat, edgeMat, faceMat, edgeMat, edgeMat, edgeMat]
  );
}

function videoPokerMachine(station) {
  const group = new THREE.Group();
  group.name = 'table:poker';
  const shell = Finishes.lacquer('#14171d', .25);
  const steel = Finishes.polishedBrass();
  const glass = Finishes.lacquer('#07080b', .1);
  const round = (size, at, material, radius) => {
    const mesh = new THREE.Mesh(new RoundedBoxGeometry(...size, 3, radius), material);
    mesh.position.set(...at); mesh.castShadow = true; mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  };
  round([1.42, 1.18, .91], [0, .59, 0], shell, .09);
  round([1.53, .97, .56], [0, 1.71, -.12], shell, .11);
  round([1.44, .88, .055], [0, 1.72, .17], steel, .023);
  round([1.34, .76, .06], [0, 1.71, .195], glass, .028);
  const texture = canvasTexture(720, 406, () => {});
  const g = texture.image.getContext('2d');
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(1.27, .716), new THREE.MeshBasicMaterial({ map: texture }));
  screen.position.set(0, 1.71, .229);
  group.add(screen);

  round([1.48, .18, .52], [0, 1.143, .33], steel, .052).rotation.x = .14;
  for (let i = 0; i < 5; i++) {
    round([.12, .036, .092], [(i - 2) * .166, 1.24, .324],
      Finishes.lacquer('#f3e6c8', .2), .016);
  }
  round([.23, .042, .10], [.56, 1.22, .47], Finishes.lacquer('#b3122e', .15), .017);
  round([.64, .16, .05], [0, .74, .466], glass, .024);
  round([.48, .11, .41], [0, .54, 1.14], Finishes.velvet('#16325e'), .049);
  round([.13, .5, .13], [0, .257, 1.14], steel, .023);
  round([.50, .054, .45], [0, .027, 1.14], shell, .024);
  for (const x of [-.61, .61]) {
    round([.047, .71, .047], [x, .58, .471], steel, .022);
  }
  const marquee = sign('JACKS OR BETTER', '#d7b77a', 1.42, .32);
  marquee.position.set(0, 2.30, .138);
  group.add(marquee);

  const displayHand = (cards = []) => {
    const bg = g.createLinearGradient(0, 0, 0, 406);
    bg.addColorStop(0, '#1b2030'); bg.addColorStop(1, '#07080c');
    g.fillStyle = bg; g.fillRect(0, 0, 720, 406);
    g.strokeStyle = '#c9a467'; g.lineWidth = 3; g.strokeRect(11, 11, 698, 384);
    g.fillStyle = '#f3e6c8'; g.font = "500 39px Didot, 'Bodoni MT', Georgia, serif"; g.textAlign = 'center';
    g.fillText('Video Poker', 360, 70);
    g.font = "600 20px 'Segoe UI', system-ui, sans-serif"; g.fillStyle = '#c9a467'; g.fillText('9/6 JACKS OR BETTER', 360, 105);
    for (let i = 0; i < 5; i++) {
      const card = cards[i];
      const x = 49 + i * 126;
      g.save();
      g.translate(x, 152);
      g.scale(.42, .42);
      paintGrandCard(g, card?.rank, card?.suit);
      g.restore();
      if (card?.held) {
        g.fillStyle = '#d7b77a'; g.fillRect(x, 327, 117, 34);
        g.fillStyle = '#1b1509'; g.fillText('HELD', x + 58, 351);
      }
    }
    texture.needsUpdate = true;
  };
  displayHand();
  return { group, station, kind: 'poker', displayHand };
}

function tableStation(station) {
  const group = new THREE.Group(); group.name = 'table:' + station.id;
  const dark = Finishes.lacquer('#111419', .3), rail = Finishes.polishedBrass(), felt = feltMaterial(station);
  const table = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.22, .2, 64), dark); table.scale.z = .64; table.position.y = .89; group.add(table);
  const band = new THREE.Mesh(new THREE.CylinderGeometry(1.305, 1.305, .035, 64, 1, true), rail); band.scale.z = .64; band.position.y = .86; group.add(band);
  const armrest = new THREE.Mesh(new THREE.TorusGeometry(1.25, .075, 14, 72), Finishes.leather('#121318'));
  armrest.rotation.x = Math.PI / 2; armrest.scale.y = .64; armrest.position.y = 1.02; group.add(armrest);
  const top = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.2, .025, 64), felt); top.scale.z = .64; top.position.y = 1.02; group.add(top);
  const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(.22, .38, .78, 32), dark); pedestal.position.y = .42; group.add(pedestal);
  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(.5, .55, .06, 32), rail); plinth.position.y = .03; group.add(plinth);
  const title = sign(station.title, station.a, 1.55, .35); title.position.set(0, 1.82, -.4); group.add(title);
  const seatMaterial = Finishes.velvet(station.id === 'draw' ? '#3a2552' : station.id === 'roulette' ? '#5d1830' : '#123f36');
  for (const [x, z] of [[-.94, 1.10], [0, 1.55], [.94, 1.10]]) {
    const cushion = new THREE.Mesh(new RoundedBoxGeometry(.52, .12, .48, 4, .055), seatMaterial);
    cushion.position.set(x, .54, z);
    const seatBack = new THREE.Mesh(new RoundedBoxGeometry(.5, .46, .1, 4, .048), seatMaterial);
    seatBack.position.set(x, .84, z + .24);
    const backFrame = new THREE.Mesh(new THREE.TorusGeometry(.26, .014, 8, 32, Math.PI), rail);
    backFrame.position.set(x, .86, z + .3); backFrame.scale.y = 1.05;
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(.04, .05, .49, 20), rail);
    stem.position.set(x, .26, z);
    const foot = new THREE.Mesh(new THREE.CylinderGeometry(.22, .26, .04, 30), rail);
    foot.position.set(x, .02, z);
    group.add(cushion, seatBack, backFrame, stem, foot);
  }
  let roulette = null;
  let dice = null;
  if (station.id === 'roulette') {
    roulette = createRouletteWheel();
    roulette.group.position.set(-.53, 1.04, -.02);
    roulette.apply();
    group.add(roulette.group);
    const layout = canvasTexture(768, 384, (ctx, width, height) => {
      ctx.fillStyle = '#184e42';
      ctx.fillRect(0, 0, width, height);
      ctx.font = '650 27px Georgia';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const tile = (x, y, w, h, color, label) => {
        ctx.fillStyle = color;
        ctx.fillRect(x, y, w, h);
        ctx.strokeStyle = '#d3bd93';
        ctx.lineWidth = 2;
        ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
        ctx.fillStyle = '#fff5df';
        ctx.fillText(label, x + w / 2, y + h / 2);
      };
      tile(0, 0, 50, 228, '#1f6351', '0');
      for (let i = 0; i < 36; i++) {
        tile(50 + Math.floor(i / 3) * 54, (2 - i % 3) * 76, 54, 76,
          pocketColor(i + 1) === 'red' ? '#87314a' : '#1b2835', i + 1);
      }
      for (let i = 0; i < 3; i++) {
        tile(698, i * 76, 70, 76, '#235447', '2:1');
        tile(50 + i * 216, 228, 216, 78, '#235447', `${i * 12 + 1}–${i * 12 + 12}`);
      }
      for (const [i, label] of ['1–18', 'EVEN', 'RED', 'BLACK', 'ODD', '19–36'].entries()) {
        tile(50 + i * 108, 306, 108, 78, '#235447', label);
      }
    });
    const baize = new THREE.Mesh(new THREE.PlaneGeometry(1, .53),
      new THREE.MeshStandardMaterial({ map: layout, roughness: .93 }));
    baize.rotation.x = -Math.PI / 2;
    baize.position.set(.49, 1.037, -.01);
    baize.receiveShadow = true;
    group.add(baize);
  } else if (station.id === 'sicbo') {
    dice = buildDiceTray();
    dice.group.position.set(0, 1.064, -.12);
    dice.set([1, 2, 3], false);
    group.add(dice.group);
  } else {
    const hand = [['A', '♠'], ['K', '♥'], ['Q', '♦'], ['J', '♣'], ['10', '♠']];
    for (let i = 0; i < hand.length; i++) {
      const [rk, st] = hand[i];
      const card = makePlayingCardMesh(rk, st);
      card.position.set(-0.46 + i * 0.23, 1.045 + i * 0.002, -0.05 + Math.abs(i - 2) * 0.015);
      card.rotation.y = (i - 2) * 0.11;
      group.add(card);
    }
    for (let s = 0; s < 2; s++) {
      for (let i = 0; i < 6; i++) {
        const chip = new THREE.Mesh(
          new THREE.CylinderGeometry(0.072, 0.072, 0.022, 22),
          new THREE.MeshStandardMaterial({ color: i % 2 ? station.a : station.b, metalness: 0.25, roughness: 0.3 })
        );
        chip.position.set(0.46 + s * 0.16, 1.045 + i * 0.024, 0.22 - s * 0.06);
        group.add(chip);
      }
    }
    const dealerBtn = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.018, 20), mat('#f8fafc', 0.2, 0.2));
    dealerBtn.position.set(-0.66, 1.042, 0.2);
    group.add(dealerBtn);
    // Card shoe + champagne glass on rail
    const shoe = box(group, [0.16, 0.12, 0.28], [-0.88, 1.09, -0.18], mat('#0f172a', 0.4, 0.2));
    shoe.rotation.y = 0.28;
    const flute = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.022, 0.16, 10), new THREE.MeshPhysicalMaterial({ color: 0xffe49a, roughness: 0.08, transparent: true, opacity: 0.78 }));
    flute.position.set(0.92, 1.10, 0.12);
    group.add(flute);
  }
  return { group, station, kind: station.kind, roulette, dice };
}

const SHORT_GLYPH = {
  CHERRY: '🍒', LEMON: '🍋', PLUM: '🫐', BELL: '🔔', SEVEN: '777',
  SCARAB: '🪲', ANKH: '☥', SUN: '☀', CROWN: '👑', GEM: '💎', WILD: '★',
  PEARL: '◉', CORAL: '🪸', TURTLE: '🐢', WHALE: '🐋', SHELL: '🐚',
  BAR: 'BAR', STAR: '★', BOLT: '⚡', DIAMOND: '◆',
  GHOST: '👻', BAT: '🦇', MOON: '🌙', PUMPKIN: '🎃', CANDLE: '🕯',
};

function paintReels(machine) {
  const { canvas, texture, station } = machine, g = canvas.getContext('2d');
  const state = machine.displayState || { reels: station.symbols.slice(0, station.reels), spinning: false };
  const backdrop = g.createRadialGradient(256, 150, 20, 256, 160, 330);
  backdrop.addColorStop(0, '#1c2233'); backdrop.addColorStop(1, '#07080c');
  g.fillStyle = backdrop; g.fillRect(0, 0, 512, 320);
  const glow = g.createRadialGradient(256, 40, 0, 256, 40, 260);
  glow.addColorStop(0, station.a + '40'); glow.addColorStop(1, 'transparent');
  g.fillStyle = glow; g.fillRect(0, 0, 512, 320);
  const gilt = g.createLinearGradient(0, 18, 0, 56);
  gilt.addColorStop(0, '#fff3d6'); gilt.addColorStop(.5, '#d7b77a'); gilt.addColorStop(.56, '#a68246'); gilt.addColorStop(1, '#f0d9a6');
  g.fillStyle = gilt; g.font = "600 29px Didot, 'Bodoni MT', Georgia, serif"; g.textAlign = 'center';
  if ('letterSpacing' in g) g.letterSpacing = '3px';
  g.fillText(station.title, 256, 48, 470);
  if ('letterSpacing' in g) g.letterSpacing = '0px';
  const n = station.reels, w = 450 / n;
  const now = performance.now();
  g.strokeStyle = '#c9a467'; g.lineWidth = 3; g.strokeRect(24, 74, 464, 150);
  for (let i = 0; i < n; i++) {
    const x = 31 + i * w;
    const frame = reelFrame(station, state, i, now);
    const reelShade = g.createLinearGradient(0, 82, 0, 216);
    reelShade.addColorStop(0, '#6f6a62'); reelShade.addColorStop(.3, '#f6f0e4'); reelShade.addColorStop(.7, '#efe7d7'); reelShade.addColorStop(1, '#5f5a53');
    g.fillStyle = reelShade; g.fillRect(x, 82, w - 6, 134);
    g.save(); g.beginPath(); g.rect(x, 82, w - 6, 134); g.clip();
    for (const [index, symbol] of [frame.before, frame.current, frame.after].entries()) {
      const center = x + (w - 6) / 2;
      const y = 136 + (index - 1 - frame.movement) * 134;
      g.fillStyle = '#1b1d26'; g.font = `600 ${n === 3 ? 34 : 24}px Georgia, serif`;
      if (!paintSlotSymbol(g, symbol, center, y, Math.min(w - 18, 80))) {
        g.fillText(SHORT_GLYPH[symbol] || symbol.slice(0, 3), center, y + 7, w - 12);
      }
      g.fillStyle = '#3a3329'; g.font = `600 ${n === 3 ? 15 : 11}px 'Segoe UI', system-ui, sans-serif`;
      g.fillText(symbol, center, y + 52, w - 12);
    }
    g.restore();
    g.fillStyle = state.win ? '#ffe7a8' : '#b8955a';
    g.fillRect(x, 79, w - 6, 3); g.fillRect(x, 216, w - 6, 3);
  }
  const banner = state.spinning ? 'Good luck' : state.win ? 'Win  +' + Number(state.win).toLocaleString('en-US') : 'Press E to play';
  if (state.win && !state.spinning) {
    g.fillStyle = 'rgba(215,183,122,.18)'; g.fillRect(96, 246, 320, 44);
    g.strokeStyle = '#d7b77a'; g.lineWidth = 1.5; g.strokeRect(96, 246, 320, 44);
  }
  g.font = state.win && !state.spinning ? "600 24px Didot, 'Bodoni MT', Georgia, serif" : "500 18px 'Segoe UI', system-ui, sans-serif";
  g.fillStyle = state.win && !state.spinning ? '#ffe7a8' : '#d9d2c4';
  g.fillText(banner, 256, 275);
  texture.needsUpdate = true;
}

export function createLoungeRoom() {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#0d0f14');
  scene.fog = new THREE.Fog('#0d0f14', 18, 44);
  // Warm architectural lighting: low ambient, a soft key, chandelier points,
  // and focused pools over every table and slot bank.
  const ambient = new THREE.HemisphereLight('#fff1dc', '#1d1a18', .32); scene.add(ambient);
  const pools = [];
  const key = new THREE.DirectionalLight('#ffe6c4', .35); key.position.set(-4, 10, 6); scene.add(key);
  const pool = (x, z, tx, tz, intensity = 38, angle = .52) => {
    const spot = new THREE.SpotLight('#ffdcae', intensity, 11, angle, .7, 1.4);
    spot.position.set(x, 5.2, z); spot.target.position.set(tx, 0, tz);
    scene.add(spot, spot.target); pools.push(spot);
    return spot;
  };
  for (const z of [-8.4, -4.2, 0, 4.2, 8.4]) pool(6.3, z, 6.3, z, 34, .42);
  pool(-7.2, 0, -7.7, 0, 30, .7);
  pool(-17.6, -3, -18.9, -3, 34, .62);
  pool(-17.6, 3.2, -18.9, 3.2, 34, .62);
  pool(0, -9, 0, -10.4, 26, .6);

  const marble = Finishes.ivoryMarble(5, 6);
  const royalCarpet = Finishes.carpet();
  const goldTrim = Finishes.brass();
  const polished = Finishes.polishedBrass();
  const nero = Finishes.blackMarble(3, 1);

  // Main atrium (x = -11..11, z = -12..12): ivory marble with an emerald runner.
  box(scene, [22, .18, 24], [0, -.09, 0], marble);
  box(scene, [3.2, .02, 19], [0, .012, .5], royalCarpet);
  const sideCarpet = royalCarpet.clone(); sideCarpet.map = royalCarpet.map.clone(); sideCarpet.map.repeat.set(6, 2); sideCarpet.map.needsUpdate = true;
  box(scene, [10.5, .02, 3.2], [-5.2, .012, 0], sideCarpet);
  for (const [w, d, x, z] of [[3.36, .06, 0, -9], [3.36, .06, 0, 10], [.06, 19, -1.68, .5], [.06, 19, 1.68, .5]]) box(scene, [w, .03, d], [x, .02, z], polished);
  const wall = Finishes.silk('#1f2638');
  const wallMap = wall.map; wallMap.repeat.set(10, 2);
  // North wall with 3.8 m grand promenade archway (x = -7.6..-3.8) into the Exotic Slot Salon.
  box(scene, [3.4, 5.4, .26], [-9.3, 2.7, -12], wall);
  box(scene, [14.8, 5.4, .26], [3.6, 2.7, -12], wall);
  box(scene, [3.8, 1.5, .26], [-5.7, 4.65, -12], wall);
  box(scene, [.26, 3.9, .42], [-7.6, 1.95, -12], polished);
  box(scene, [.26, 3.9, .42], [-3.8, 1.95, -12], polished);
  box(scene, [4.06, .26, .42], [-5.7, 3.9, -12], polished);
  const exoticArchSign = plaque('Exotic Slot Salon', { width: 3.9, height: .54, sub: 'Nine Signature 3D Worlds' });
  exoticArchSign.position.set(-5.7, 4.55, -11.82); scene.add(exoticArchSign);
  box(scene, [22, 5.4, .26], [0, 2.7, 12], wall);
  // East wall with a 5.6 m archway into the Observatory specialty wing.
  box(scene, [.26, 5.4, 9], [11, 2.7, -7.5], wall);
  box(scene, [.26, 5.4, 9], [11, 2.7, 7.5], wall);
  box(scene, [.26, 1.5, 6], [11, 4.65, 0], wall);
  box(scene, [.26, 5.4, 9], [-11, 2.7, -7.5], wall);
  box(scene, [.26, 5.4, 9], [-11, 2.7, 7.5], wall);
  box(scene, [.26, 1.5, 6], [-11, 4.65, 0], wall);
  // Brass-cased archway into the Grand Slot Lounge.
  box(scene, [.42, 3.9, .26], [-11, 1.95, -3.0], polished);
  box(scene, [.42, 3.9, .26], [-11, 1.95, 3.0], polished);
  box(scene, [.42, .26, 6.26], [-11, 3.9, 0], polished);
  scene.add(Object.assign(cofferedCeiling(22, 24, 2.75, 5.4), { name: 'Atrium ceiling' }));

  // Boiserie: Nero Marquina wainscot, lacquered silk panels and brass reveals.
  const frameMetal = goldTrim;
  for (const side of [-1, 1]) {
    for (const x of [-9.2, -6.15, -3.05, 3.05, 6.15, 9.2]) {
      const front = side * 11.77;
      box(scene, [2.78, .82, .075], [x, .44, front], nero);
      const panel = mouldedPanel(2.62, 2.3, (x < 0) === (side < 0) ? '#123f36' : '#152a4e');
      panel.position.set(x, 2.31, front); if (side > 0) panel.rotation.y = Math.PI; scene.add(panel);
      for (const sgn of [-1, 1]) box(scene, [.034, 2.40, .073], [x + sgn * 1.34, 2.31, front], frameMetal);
      box(scene, [2.76, .044, .105], [x, .88, front], frameMetal);
      box(scene, [2.76, .044, .105], [x, 3.5, front], frameMetal);
    }
  }
  for (const z of [-8.4, -4.2, 4.2, 8.4]) {
    box(scene, [.075, .82, 3.7], [10.8, .44, z], nero);
    const panel = mouldedPanel(3.5, 2.5, z % 8.4 ? '#123f36' : '#152a4e');
    panel.position.set(10.79, 2.44, z); panel.rotation.y = -Math.PI / 2; scene.add(panel);
    box(scene, [.080, .055, 3.70], [10.74, 1.15, z], frameMetal);
    box(scene, [.080, .055, 3.70], [10.74, 3.74, z], frameMetal);
  }
  // Warm crown cove along the perimeter.
  const coveLight = new THREE.MeshBasicMaterial({ color: '#ffdcae' });
  for (const [w, d, x, z] of [[21.4, .05, 0, -11.7], [21.4, .05, 0, 11.7], [.05, 23.4, 10.7, 0]]) box(scene, [w, .04, d], [x, 4.9, z], coveLight);

  // Crystal chandeliers over the runner and the table salon.
  const chandeliers = [
    crystalChandelier(1.2), crystalChandelier(.85), crystalChandelier(.85),
  ];
  chandeliers[0].position.set(0, 4.75, 0);
  chandeliers[1].position.set(5.8, 4.85, -4.5);
  chandeliers[2].position.set(5.8, 4.85, 4.5);
  scene.add(...chandeliers);

  // Fluted ivory columns with brass capitals and sconces.
  for (const x of [-10.7, 10.7]) {
    for (let z = -10; z <= 10; z += 4) {
      if (x < 0 && Math.abs(z) < 3.5) continue;
      const column = flutedColumn(5.2, .19); column.position.set(x, 0, z); scene.add(column);
      const light = wallSconce(); light.position.set(x * .975, 2.85, z + .55); light.rotation.y = x < 0 ? Math.PI / 2 : -Math.PI / 2; scene.add(light);
    }
  }

  // Grand bar: Nero Marquina counter, brass foot rail, lit onyx back bar and shelves.
  box(scene, [6.4, 1.12, 1.25], [0, .56, -10.2], Finishes.lacquer('#14171d', .3));
  box(scene, [6.6, .08, 1.4], [0, 1.14, -10.2], Finishes.blackMarble(3, 1));
  const footRail = new THREE.Mesh(new THREE.CylinderGeometry(.035, .035, 6.3, 14), polished);
  footRail.rotation.z = Math.PI / 2; footRail.position.set(0, .24, -9.5); scene.add(footRail);
  for (let i = 0; i < 9; i++) box(scene, [.02, 1, .02], [-3 + i * .75, .62, -9.57], polished);
  const onyxMap = Finishes.ivoryMarble(1, 1).map;
  const onyx = new THREE.MeshStandardMaterial({ map: onyxMap, color: '#fffaf2', emissive: '#ffe3bd', emissiveMap: onyxMap, emissiveIntensity: .6, roughness: .3 });
  box(scene, [5.8, 2.2, .1], [0, 2.4, -11.75], onyx);
  for (const y of [1.75, 2.45, 3.15]) {
    box(scene, [5.6, .035, .32], [0, y, -11.55], Finishes.glass());
    box(scene, [5.6, .02, .02], [0, y - .02, -11.4], polished);
  }
  const bottleGeo = new THREE.CylinderGeometry(.035, .04, .26, 12);
  bottleGeo.translate(0, .13, 0);
  const bottles = new THREE.InstancedMesh(bottleGeo, new THREE.MeshPhysicalMaterial({ roughness: .05, transmission: 0, transparent: true, opacity: .82, clearcoat: 1, envMapIntensity: 1.6 }), 3 * 26);
  const tint = ['#2f5d3a', '#7a2d22', '#c79a46', '#dfe8ef', '#3b2a5a', '#a8692b'];
  let bn = 0;
  for (const y of [1.77, 2.47, 3.17]) for (let i = 0; i < 26; i++) {
    bottles.setMatrixAt(bn, new THREE.Matrix4().compose(new THREE.Vector3(-2.6 + i * .208, y, -11.55 + (i % 2) * .08), new THREE.Quaternion(), new THREE.Vector3(1, .85 + (i * 7 % 5) * .08, 1)));
    bottles.setColorAt(bn++, new THREE.Color(tint[(i * 5 + y * 10) % tint.length | 0]));
  }
  scene.add(bottles);
  const barPlaque = plaque('The Grand Bar', { width: 3.6, height: .52, sub: 'RetroArcade Grand Casino' });
  barPlaque.position.set(0, 4.1, -11.8); scene.add(barPlaque);
  for (const sx of [-2.2, -0.75, 0.75, 2.2]) {
    const stool = new THREE.Group();
    const seat = new THREE.Mesh(new THREE.CylinderGeometry(.22, .2, .1, 28), Finishes.velvet('#123f36'));
    seat.position.y = .78; stool.add(seat);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(.03, .03, .74, 10), polished); stem.position.y = .38; stool.add(stem);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(.17, .015, 8, 28), polished); ring.rotation.x = Math.PI / 2; ring.position.y = .3; stool.add(ring);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(.2, .23, .03, 28), polished); base.position.y = .015; stool.add(base);
    stool.position.set(sx, 0, -8.85); scene.add(stool);
  }

  // Grand Slot Lounge (West Wing: x = -21..-11, z = -9..9).
  box(scene, [10, .18, 18], [-16, -.09, 0], Finishes.ivoryMarble(3, 5));
  const slotCarpet = royalCarpet.clone(); slotCarpet.map = royalCarpet.map.clone(); slotCarpet.map.repeat.set(3, 5); slotCarpet.map.needsUpdate = true;
  box(scene, [8, .02, 15], [-16, .012, 0], slotCarpet);
  const ceilingWing = cofferedCeiling(10, 18, 2.5, 5.4); ceilingWing.position.x = -16; scene.add(ceilingWing);
  box(scene, [10, 5.4, .26], [-16, 2.7, -9], wall);
  box(scene, [10, 5.4, .26], [-16, 2.7, 9], wall);
  box(scene, [.26, 5.4, 18], [-21, 2.7, 0], wall);
  for (const z of [-6, 0, 6]) {
    box(scene, [.07, .82, 5.6], [-20.84, .44, z], nero);
    const panel = mouldedPanel(5.2, 2.4, '#2a1d45');
    panel.position.set(-20.84, 2.35, z); panel.rotation.y = Math.PI / 2; scene.add(panel);
    box(scene, [.08, .05, 5.6], [-20.8, 3.6, z], frameMetal);
  }
  for (const side of [-1, 1]) {
    for (const x of [-18.6, -13.4]) {
      const z = side * 8.85;
      box(scene, [4.6, .82, .07], [x, .44, z], nero);
      const panel = mouldedPanel(4.2, 2.4, '#2a1d45');
      panel.position.set(x, 2.35, z); if (side > 0) panel.rotation.y = Math.PI; scene.add(panel);
      box(scene, [4.6, .05, .08], [x, 3.6, z], frameMetal);
    }
    const sconce = wallSconce(); sconce.position.set(-16, 2.85, side * 8.84); if (side > 0) sconce.rotation.y = Math.PI; scene.add(sconce);
  }
  const chSlots = crystalChandelier(1); chSlots.position.set(-16, 4.75, 0); scene.add(chSlots);
  chandeliers.push(chSlots);
  const slotsSign = plaque('Grand Slot Lounge', { width: 4.6, height: .62 }); slotsSign.position.set(-10.82, 4.45, 0); slotsSign.rotation.y = Math.PI / 2; scene.add(slotsSign);
  const tablesSign = plaque('Card & Table Salon', { width: 4.2, height: .56 }); tablesSign.position.set(10.82, 4.25, 6.3); tablesSign.rotation.y = -Math.PI / 2; scene.add(tablesSign);
  const pokerSign = plaque('Poker Salon', { width: 3.4, height: .56 }); pokerSign.position.set(10.82, 4.25, -6.3); pokerSign.rotation.y = -Math.PI / 2; scene.add(pokerSign);
  for (const [x, z, angle] of [[-10.82, -3.6, Math.PI / 2], [-10.82, 3.6, Math.PI / 2], [-4.8, -11.81, 0], [4.8, -11.81, 0], [-2.6, 11.81, Math.PI], [2.6, 11.81, Math.PI]]) {
    const fixture = wallSconce(); fixture.position.set(x, 2.75, z); fixture.rotation.y = angle; scene.add(fixture);
  }

  // Emerald velvet ropes framing the table salon.
  for (const [a, b] of [[[3.2, -7.5], [3.2, -2.5]], [[3.2, -2.5], [3.2, 2.5]], [[3.2, 2.5], [3.2, 7.5]]]) scene.add(velvetRope(a, b));

  const slots = {
    fruit: [-7.7, -5.6, Math.PI / 2], neon: [-7.7, 5.6, Math.PI / 2], haunt: [-9.1, -8.8, Math.PI / 2], sovereign: [-6.4, 9.0, Math.PI],
    egypt: [-18.9, -5.7, Math.PI / 2], ocean: [-18.9, -2.8, Math.PI / 2],
    wild: [-18.9, .1, Math.PI / 2], cosmic: [-18.9, 3.0, Math.PI / 2],
    dragon: [-18.9, 5.9, Math.PI / 2], diamond: [-14.4, -6.8, 0],
    garden: [-16.9, -7.1, 0], paradise: [-12.1, -7.1, 0],
    // Dedicated Exotic 3D Slot Salon (North Wing: x = -11..11, z = -28..-12).
    pharaoh: [-9.1, -15.6, Math.PI / 2], atlantis: [-9.1, -19.2, Math.PI / 2], nebula: [-9.1, -22.8, Math.PI / 2],
    caldera: [-4.8, -25.9, 0], imperial: [0, -25.9, 0], glacier: [4.8, -25.9, 0],
    rainforest: [9.1, -22.8, -Math.PI / 2], crown: [9.1, -19.2, -Math.PI / 2], deco: [9.1, -15.6, -Math.PI / 2],
  };

  // Build Dedicated Exotic 3D Slot Salon architecture (x = -11..11, z = -28..-12).
  box(scene, [22, .18, 16], [0, -.09, -20], Finishes.ivoryMarble(5, 4));
  const exoticCarpet = royalCarpet.clone(); exoticCarpet.map = royalCarpet.map.clone(); exoticCarpet.map.repeat.set(5, 3); exoticCarpet.map.needsUpdate = true;
  box(scene, [15.5, .02, 11.2], [0, .012, -19.6], exoticCarpet);
  for (const [w, d, x, z] of [[15.7, .06, 0, -14.0], [15.7, .06, 0, -25.2], [.06, 11.2, -7.8, -19.6], [.06, 11.2, 7.8, -19.6]]) box(scene, [w, .03, d], [x, .02, z], polished);
  // Entry promenade runner from Atrium through the archway into the Exotic Salon.
  box(scene, [3.0, .02, 4.2], [-5.7, .012, -12.1], royalCarpet);
  const exoticCeiling = cofferedCeiling(22, 16, 2.75, 5.4);
  exoticCeiling.name = 'Exotic salon ceiling';
  exoticCeiling.position.set(0, 0, -20);
  scene.add(exoticCeiling);
  box(scene, [22, 5.4, .26], [0, 2.7, -28], wall);
  box(scene, [.26, 5.4, 16], [-11, 2.7, -20], wall);
  box(scene, [.26, 5.4, 16], [11, 2.7, -20], wall);
  // Boiserie wainscot & silk wall panels in the Exotic Salon.
  for (const x of [-7.5, -2.5, 2.5, 7.5]) {
    box(scene, [4.6, .82, .07], [x, .44, -27.84], nero);
    const panel = mouldedPanel(4.2, 2.4, Math.abs(x) > 5 ? '#152a4e' : '#123f36');
    panel.position.set(x, 2.35, -27.84); scene.add(panel);
    box(scene, [4.6, .05, .08], [x, 3.6, -27.8], frameMetal);
  }
  for (const side of [-1, 1]) {
    for (const z of [-15.6, -19.2, -22.8]) {
      const wx = side * 10.84;
      box(scene, [.07, .82, 3.3], [wx, .44, z], nero);
      const panel = mouldedPanel(3.0, 2.4, z === -19.2 ? '#123f36' : '#2a1d45');
      panel.position.set(wx, 2.35, z); panel.rotation.y = side < 0 ? Math.PI / 2 : -Math.PI / 2; scene.add(panel);
      box(scene, [.08, .05, 3.3], [wx, 3.6, z], frameMetal);
    }
    const sconce = wallSconce(); sconce.position.set(side * 10.78, 2.85, -17.4); sconce.rotation.y = side < 0 ? Math.PI / 2 : -Math.PI / 2; scene.add(sconce);
  }
  // Centerpiece octagonal velvet banquette + sculptural urn & chandelier.
  const ottBase = new THREE.Mesh(new THREE.CylinderGeometry(1.78, 1.88, .12, 8), polished);
  ottBase.position.set(0, .06, -19.2); scene.add(ottBase);
  const ottSeat = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 1.72, .42, 8), Finishes.velvet('#123f36'));
  ottSeat.position.set(0, .33, -19.2); scene.add(ottSeat);
  const ottCap = new THREE.Mesh(new THREE.CylinderGeometry(.56, .64, .88, 8), Finishes.blackMarble(1, 1));
  ottCap.position.set(0, .82, -19.2); scene.add(ottCap);
  const centerUrn = new THREE.Mesh(new THREE.CylinderGeometry(.38, .26, .64, 24), polished);
  centerUrn.position.set(0, 1.56, -19.2); scene.add(centerUrn);
  scene.add(topiary(0, -19.2));
  const chExotic = crystalChandelier(1.15); chExotic.position.set(0, 4.75, -19.2); scene.add(chExotic);
  chandeliers.push(chExotic);
  const northShowcaseSign = plaque('Imperial Showcase', { width: 4.2, height: .54, sub: 'Caldera · Dynasty · Aurora' });
  northShowcaseSign.position.set(0, 4.25, -27.8); scene.add(northShowcaseSign);
  // Focused warm light pool over the Imperial Showcase (other banks lit by chandelier; skipped on mobile lite()).
  pool(0, -24.2, 0, -25.9, 42, .85);
  // Decorative corner topiaries framing the Exotic Salon.
  for (const [x, z] of [[-9.6, -26.4], [9.6, -26.4], [9.6, -13.2]]) {
    const urn = new THREE.Mesh(new THREE.CylinderGeometry(.34, .24, .62, 24), Finishes.lacquer('#0f141c', .25));
    urn.position.set(x, .31, z); scene.add(urn);
    const lip = new THREE.Mesh(new THREE.TorusGeometry(.34, .025, 8, 24), polished); lip.rotation.x = Math.PI / 2; lip.position.set(x, .62, z); scene.add(lip);
    scene.add(topiary(x, z));
  }
  // Grand Salon collection: three 5×3 video slots along the slot lounge's north wall.
  const salon = { aurora: [-16.6, 7.55, Math.PI], lantern: [-14.4, 7.55, Math.PI], carousel: [-12.3, 7.55, Math.PI] };
  const salonSign = plaque('The Grand Salon', { width: 3.6, height: .5, sub: 'Aurora · Lantern · Carousel' });
  salonSign.position.set(-14.4, 4.3, 8.8); salonSign.rotation.y = Math.PI; scene.add(salonSign);
  const observatory = buildObservatory(scene, { wall, nero, brass: goldTrim, polished });
  let tableIndex = 0;
  const stations = STATIONS.map(station => {
    if (observatory.stations[station.kind]) {
      const item = observatory.stations[station.kind](station);
      const [x, z, rotation] = OBSERVATORY_LAYOUT[station.id];
      item.group.position.set(x, 0, z); item.group.rotation.y = rotation;
      scene.add(item.group); return item;
    }
    if (station.kind === 'grand-slot') {
      const item = salonCabinet(station);
      const [x, z, rotation] = salon[station.id];
      item.group.position.set(x, 0, z); item.group.rotation.y = rotation;
      scene.add(item.group); return item;
    }
    const item = station.kind === 'slot' ? slotCabinet(station)
      : station.kind === 'poker' ? videoPokerMachine(station) : tableStation(station);
    if (station.kind === 'slot') {
      const [x, z, rotation] = slots[station.id];
      item.group.position.set(x, 0, z);
      item.group.rotation.y = rotation;
    } else {
      item.group.position.set(6.8, 0, -8.4 + tableIndex++ * 4.2);
      item.group.rotation.y = -Math.PI / 2;
    }
    scene.add(item.group); return item;
  });

  // Brass-cased doorway back to the 3D Arcade.
  box(scene, [3.2, 2.85, .18], [0, 1.425, 11.82], Finishes.lacquer('#10131a', .3));
  box(scene, [.16, 2.95, .26], [-1.68, 1.47, 11.78], polished);
  box(scene, [.16, 2.95, .26], [1.68, 1.47, 11.78], polished);
  box(scene, [3.5, .16, .26], [0, 2.95, 11.78], polished);
  const exit = plaque('Arcade & Sports Pavilion', { width: 3.8, height: .56, sub: 'Exit to the arcade' });
  exit.position.set(0, 3.65, 11.82); exit.rotation.y = Math.PI; scene.add(exit);
  const portalGlow = glowSprite('#ffd9a6', 3.2, .18); portalGlow.position.set(0, 1.45, 11.4); scene.add(portalGlow);

  // Planters: lacquered urns with sculpted topiary.
  for (const [x, z] of [[-9.4, -10.4], [9.4, -10.4], [-9.4, 10.4], [9.4, 10.4], [-19.8, -7.8], [-19.8, 7.8]]) {
    const urn = new THREE.Mesh(new THREE.CylinderGeometry(.34, .24, .62, 32), Finishes.lacquer('#0f141c', .25));
    urn.position.set(x, .31, z); scene.add(urn);
    const lip = new THREE.Mesh(new THREE.TorusGeometry(.34, .025, 8, 32), polished); lip.rotation.x = Math.PI / 2; lip.position.set(x, .62, z); scene.add(lip);
    scene.add(topiary(x, z));
  }

  let lastPaint = -1, lastT = 0, lastDistantAnim = -1, liteMode = false;
  return { scene, stations,
    // Low preset: drop the spot pools (fewer lights per shader) and lift fill.
    lite() {
      liteMode = true;
      pools.forEach(spot => { spot.visible = false; }); ambient.intensity = .62;
      observatory.lights.forEach(spot => { spot.visible = false; });
      // Large additive halos dominate software fill cost; keep small sparkles and flames.
      // Coffer coves overlap the slab (overdraw), and every point light is paid per pixel:
      // keep the atrium and slot lounge chandelier lights and the crystal frames only.
      scene.traverse(o => {
        if ((o.isSprite && o.scale.x > .5) || o.name === 'Ceiling coves') o.visible = false;
      });
      chandeliers.forEach((c, i) => {
        c.userData.drops.visible = false;
        if (i !== 0) c.traverse(o => { if (o.isPointLight) o.visible = false; });
      });
      ambient.intensity = .75;
    },
    update(time, viewerPos = null) {
      const dt = Math.min(.05, Math.max(0, time - lastT)); lastT = time;
      const tick = Math.floor(time * 24);
      const nearDistSq = liteMode ? 22 * 22 : 36 * 36;
      const distantInterval = liteMode ? .06 : .03;
      const distantDue = time - lastDistantAnim >= distantInterval;
      if (distantDue) lastDistantAnim = time;
      for (const item of stations) {
        item.dice?.update();
        if (item.kind === 'grand-slot') { item.update(time, liteMode); continue; }
        if (item.kind === 'slot' && tick !== lastPaint && (!item.painted || item.displayState?.spinning || item.paintedState !== item.displayState)) {
          paintReels(item);
          item.painted = true;
          item.paintedState = item.displayState;
        }
        if (item.kind === 'slot') {
          const pulling = item.displayState?.manual && item.displayState.spinning
            ? Math.max(0, Math.sin(Math.PI * Math.min(1, (performance.now() - item.displayState.started) / 510))) : 0;
          item.leverArm.rotation.x = .22 + pulling * .88;
          item.leverBall.position.set(.84, 1.38 + Math.cos(item.leverArm.rotation.x) * .36, .18 + Math.sin(item.leverArm.rotation.x) * .36);
          const near = !viewerPos || item.displayState?.spinning || item.group.position.distanceToSquared(viewerPos) <= nearDistSq;
          if (near || distantDue) item.animate?.(time, item.displayState);
        }
      }
      lastPaint = tick;
      for (const c of chandeliers) c.userData.drops.rotation.y = time * .035;
      observatory.update(time);
    },
  };
}

import * as THREE from 'three';
import { STATIONS } from './data.js';
import { paintSlotSymbol } from './symbols.js';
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
function marbleMaterial() {
  const tex = canvasTexture(512, 512, (g, w, h) => {
    g.fillStyle = '#1c2536'; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(156, 179, 212, 0.30)'; g.lineWidth = 2;
    for (let i = 0; i < 14; i++) {
      g.beginPath();
      g.moveTo((i * 73) % w, 0);
      g.bezierCurveTo((i * 131) % w, h * 0.33, (i * 197) % w, h * 0.66, (i * 59 + 120) % w, h);
      g.stroke();
    }
    g.strokeStyle = '#313d51'; g.lineWidth = 4;
    g.strokeRect(4, 4, w - 8, h - 8);
    g.strokeStyle = 'rgba(150, 167, 195, 0.22)'; g.lineWidth = 2;
    g.strokeRect(20, 20, w - 40, h - 40);
  });
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(5, 6);
  return new THREE.MeshPhysicalMaterial({ map: tex, roughness: .16, metalness: .08, clearcoat: .75, clearcoatRoughness: .15 });
}
function carpetMaterial() {
  const tex = canvasTexture(512, 512, (g, w, h) => {
    g.fillStyle = '#16243f'; g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 64) for (let x = 0; x < w; x += 64) {
      g.strokeStyle = '#293e65'; g.lineWidth = 4; g.strokeRect(x + 8, y + 8, 48, 48);
      g.strokeStyle = '#8794b7'; g.lineWidth = 2; g.beginPath(); g.moveTo(x + 32, y + 8); g.lineTo(x + 56, y + 32); g.lineTo(x + 32, y + 56); g.lineTo(x + 8, y + 32); g.closePath(); g.stroke();
      g.fillStyle = '#493967'; g.beginPath(); g.arc(x + 32, y + 32, 6, 0, Math.PI * 2); g.fill();
    }
  });
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(4, 5);
  return new THREE.MeshStandardMaterial({ map: tex, roughness: .92 });
}
function buildChandelier(x, y, z, scale = 1) {
  const ch = new THREE.Group(); ch.position.set(x, y, z); ch.scale.setScalar(scale);
  const gold = mat('#e5b95c', .9, .2);
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(.04, .04, .7, 8), gold);
  rod.position.y = .35; ch.add(rod);
  for (const [r, cy, c] of [[1.35, .05, '#ffe194'], [.9, -.22, '#ffd070'], [.48, -.46, '#fff3cc']]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(r, .035, 8, 32), gold);
    ring.rotation.x = Math.PI / 2; ring.position.y = cy; ch.add(ring);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(.075, 0), new THREE.MeshPhysicalMaterial({ color: c, emissive: c, emissiveIntensity: .45, roughness: .05, clearcoat: 1 }));
      crystal.position.set(Math.cos(a) * r, cy - .1, Math.sin(a) * r);
      ch.add(crystal);
    }
  }
  ch.add(glowSprite('#ffd880', 3.4 * scale, .26));
  return ch;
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
    g.fillText(station.id === 'blackjack' ? 'BLACKJACK PAYS 3 TO 2' : station.id === 'poker' ? 'ROYAL FLUSH BONUS 50x' : 'VIP ROULETTE', w / 2, h * 0.84);
  });
  return new THREE.MeshStandardMaterial({ map: tex, roughness: .76 });
}

function buildChristmasTree(x, z, scale = 1.0) {
  const tree = new THREE.Group();
  tree.position.set(x, 0, z);
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18 * scale, 0.25 * scale, 0.7 * scale, 10), mat('#4a2810', 0.05, 0.9));
  trunk.position.y = 0.35 * scale;
  tree.add(trunk);
  const foliageMat = new THREE.MeshStandardMaterial({ color: 0x0f5132, roughness: 0.82 });
  const tiers = [
    [1.35, 1.35, 1.15],
    [1.08, 1.15, 1.95],
    [0.82, 0.95, 2.65],
    [0.54, 0.78, 3.25],
  ];
  for (const [r, h, py] of tiers) {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(r * scale, h * scale, 12), foliageMat);
    cone.position.y = py * scale;
    tree.add(cone);
  }
  const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.24 * scale, 0), new THREE.MeshBasicMaterial({ color: 0xffe448, toneMapped: false }));
  star.position.y = 3.82 * scale;
  tree.add(star);
  const starGlow = glowSprite('#ffe448', 1.4 * scale, 0.35);
  starGlow.position.y = 3.82 * scale;
  tree.add(starGlow);

  const orbCols = [0xef4444, 0xffe448, 0x3ff6ff, 0xff4fd8];
  const bulbs = [];
  for (let i = 0; i < 20; i++) {
    const t = (i / 20);
    const a = i * 2.15;
    const h = (0.75 + t * 2.6) * scale;
    const rad = (1.28 * (1 - t * 0.75)) * scale;
    const c = orbCols[i % orbCols.length];
    const orb = new THREE.Mesh(
      new THREE.SphereGeometry(0.068 * scale, 8, 8),
      new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.9, roughness: 0.2 })
    );
    orb.position.set(Math.cos(a) * rad, h, Math.sin(a) * rad);
    tree.add(orb);
    bulbs.push(orb);
  }
  // Wrapped gift boxes under the tree
  const giftCols = ['#dc2626', '#2563eb', '#eab308', '#16a34a', '#d946ef'];
  for (let g = 0; g < 5; g++) {
    const ga = (g / 5) * Math.PI * 2 + 0.4;
    const gr = (0.8 + (g % 2) * 0.25) * scale;
    const gw = (0.36 + (g % 3) * 0.08) * scale;
    const gh = (0.28 + (g % 2) * 0.12) * scale;
    const boxM = box(tree, [gw, gh, gw], [Math.cos(ga) * gr, gh * 0.5, Math.sin(ga) * gr], mat(giftCols[g], 0.2, 0.35));
    boxM.rotation.y = ga;
    const rib = box(tree, [gw * 1.03, gh * 1.03, gw * 0.16], [Math.cos(ga) * gr, gh * 0.5, Math.sin(ga) * gr], mat('#ffe448', 0.7, 0.2));
    rib.rotation.y = ga;
  }
  tree.userData.bulbs = bulbs;
  tree.userData.star = star;
  return tree;
}

function buildWreath(x, y, z, ry = 0, scale = 1.0) {
  const w = new THREE.Group();
  w.position.set(x, y, z);
  w.rotation.y = ry;
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.42 * scale, 0.11 * scale, 10, 20),
    new THREE.MeshStandardMaterial({ color: 0x14532d, roughness: 0.85 })
  );
  w.add(ring);
  const bow = box(w, [0.24 * scale, 0.16 * scale, 0.12 * scale], [0, -0.4 * scale, 0.08 * scale], mat('#dc2626', 0.15, 0.4));
  bow.rotation.z = 0.08;
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const b = new THREE.Mesh(
      new THREE.SphereGeometry(0.045 * scale, 8, 6),
      new THREE.MeshBasicMaterial({ color: i % 2 ? 0xffe448 : 0xef4444, toneMapped: false })
    );
    b.position.set(Math.cos(a) * 0.42 * scale, Math.sin(a) * 0.42 * scale, 0.09 * scale);
    w.add(b);
  }
  return w;
}
function display(station) {
  const canvas = document.createElement('canvas'); canvas.width = 512; canvas.height = 320;
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(1.15, .72), new THREE.MeshBasicMaterial({ map: texture, toneMapped: false }));
  screen.position.set(0, 1.42, .536);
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
  } else if (station.id === 'wild') {
    for (const side of [-1, 1]) {
      const branch = new THREE.Mesh(new THREE.CylinderGeometry(.07, .16, 1.63, 9), mat('#324638', .1, .72));
      branch.position.set(side * .82, 1.55, .16);
      branch.rotation.z = side * -.22;
      group.add(branch);
      for (let i = 0; i < 4; i++) {
        const leaf = new THREE.Mesh(new THREE.IcosahedronGeometry(.19, 1), accent);
        leaf.scale.set(.55, 1.58, .22);
        leaf.position.set(side * (.82 + .05 * i), 2.06 + .16 * i, .45);
        leaf.rotation.z = side * (.64 - i * .2);
        group.add(leaf);
      }
    }
    const idol = new THREE.Mesh(new THREE.OctahedronGeometry(.28, 0), edge);
    idol.position.set(0, 2.75, .1);
    group.add(idol);
  } else if (station.id === 'cosmic') {
    const planet = new THREE.Mesh(new THREE.SphereGeometry(.34, 24, 14), accent);
    planet.position.set(0, 2.64, .11);
    group.add(planet);
    for (const angle of [.56, -.47]) {
      const orbit = new THREE.Mesh(new THREE.TorusGeometry(.49, .026, 8, 42), edge);
      orbit.position.copy(planet.position);
      orbit.rotation.set(1.05, 0, angle);
      group.add(orbit);
    }
    group.userData.planet = planet;
  } else if (station.id === 'dragon') {
    const crestShape = new THREE.Shape();
    crestShape.moveTo(-.49, -.22);
    crestShape.quadraticCurveTo(-.6, .16, -.29, .26);
    crestShape.lineTo(-.34, .53); crestShape.lineTo(-.08, .31); crestShape.lineTo(.02, .54);
    crestShape.lineTo(.14, .34); crestShape.quadraticCurveTo(.32, .34, .52, .06);
    crestShape.lineTo(.34, -.05); crestShape.lineTo(.14, .08);
    crestShape.quadraticCurveTo(-.08, -.02, .19, -.27);
    crestShape.quadraticCurveTo(-.24, -.41, -.3, -.02);
    crestShape.closePath();
    const crest = new THREE.Mesh(new THREE.ExtrudeGeometry(crestShape, { depth: .08, bevelSize: .035, bevelThickness: .025, bevelSegments: 2 }), accent);
    crest.position.set(0, 2.66, .41);
    group.add(crest);
    for (const side of [-1, 1]) {
      const stone = new THREE.Mesh(new THREE.OctahedronGeometry(.17), edge);
      stone.position.set(side * .78, 2.0, .45);
      group.add(stone);
    }
  } else if (station.id === 'diamond') {
    for (const [x, y, radius] of [[0, 2.72, .39], [-.79, 2.25, .18], [.79, 2.25, .18], [-.79, 1.70, .12], [.79, 1.70, .12]]) {
      const gem = new THREE.Mesh(new THREE.OctahedronGeometry(radius), new THREE.MeshPhysicalMaterial({
        color: station.a, metalness: .38, roughness: .11, clearcoat: .95, emissive: station.b, emissiveIntensity: .22,
      }));
      gem.position.set(x, y, .45);
      gem.rotation.y = Math.PI / 4;
      group.add(gem);
    }
  } else {
    const crown = new THREE.Mesh(new THREE.TorusGeometry(.57, .09, 10, 24, Math.PI), edge);
    crown.position.set(0, 2.38, .46); group.add(crown);
  }
  const seat = new THREE.Group(); seat.position.set(0, 0, 1.25); group.add(seat);
  box(seat, [.56, .08, .52], [0, .55, 0], dark); box(seat, [.12, .51, .12], [0, .27, 0], edge); box(seat, [.65, .06, .62], [0, .02, 0], edge);
  // Chrome & crimson slot pull-arm lever
  const leverArm = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.032, 0.72, 10), mat('#e2e8f0', 0.9, 0.15));
  leverArm.position.set(0.84, 1.38, 0.18);
  leverArm.rotation.x = 0.22;
  group.add(leverArm);
  const leverBall = new THREE.Mesh(new THREE.SphereGeometry(0.085, 12, 10), new THREE.MeshPhysicalMaterial({ color: 0xef4444, roughness: 0.15, clearcoat: 1 }));
  leverBall.position.set(0.84, 1.74, 0.26);
  group.add(leverBall);
  return { group, station, canvas, texture, displayState: null, kind: 'slot', leverArm, leverBall };
}
function makePlayingCardMesh(rank, suit, isRed) {
  const tex = canvasTexture(128, 192, (g, w, h) => {
    g.fillStyle = '#fcfaf4';
    g.fillRect(0, 0, w, h);
    g.strokeStyle = '#d4af37';
    g.lineWidth = 5;
    g.strokeRect(5, 5, w - 10, h - 10);
    g.fillStyle = isRed ? '#dc2626' : '#0f172a';
    g.font = 'bold 26px Georgia, serif';
    g.textAlign = 'left';
    g.fillText(rank, 14, 34);
    g.font = '22px serif';
    g.fillText(suit, 14, 58);
    g.save();
    g.translate(w, h);
    g.rotate(Math.PI);
    g.font = 'bold 26px Georgia, serif';
    g.fillText(rank, 14, 34);
    g.font = '22px serif';
    g.fillText(suit, 14, 58);
    g.restore();
    g.font = 'bold 62px serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(suit, w / 2, h / 2 + 2);
  });
  const faceMat = new THREE.MeshPhysicalMaterial({ map: tex, roughness: 0.22, clearcoat: 0.75 });
  const edgeMat = new THREE.MeshStandardMaterial({ color: 0xe6dcc8, roughness: 0.4 });
  return new THREE.Mesh(
    new THREE.BoxGeometry(0.18, 0.012, 0.26),
    [edgeMat, edgeMat, faceMat, edgeMat, edgeMat, edgeMat]
  );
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
    const hand = [['A', '♠', false], ['K', '♥', true], ['Q', '♦', true], ['J', '♣', false], ['10', '♠', false]];
    for (let i = 0; i < hand.length; i++) {
      const [rk, st, red] = hand[i];
      const card = makePlayingCardMesh(rk, st, red);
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
  const state = machine.displayState || { reels: station.symbols.slice(0, station.reels), spinning: false };
  g.fillStyle = '#090b1c'; g.fillRect(0, 0, 512, 320);
  const grad = g.createLinearGradient(0, 0, 512, 320); grad.addColorStop(0, station.a); grad.addColorStop(1, station.b);
  g.fillStyle = grad; g.font = 'bold 30px sans-serif'; g.textAlign = 'center'; g.fillText(station.title, 256, 44);
  const n = station.reels, w = 450 / n;
  for (let i = 0; i < n; i++) {
    const x = 31 + i * w;
    g.fillStyle = '#223049'; g.fillRect(x, 82, w - 6, 134);
    let symbol = state.reels[i] || station.symbols[0];
    if (state.spinning && (!state.stopAt || performance.now() - state.started < state.stopAt[i])) {
      symbol = station.symbols[Math.floor(time * 16 + i * 3) % station.symbols.length];
    }
    g.fillStyle = station.a; g.font = `bold ${n === 3 ? 34 : 24}px sans-serif`;
    if (!paintSlotSymbol(g, symbol, x + (w - 6) / 2, 135, Math.min(w - 18, 80))) {
      g.fillText(SHORT_GLYPH[symbol] || symbol.slice(0, 3), x + (w - 6) / 2, 144, w - 12);
    }
    g.fillStyle = '#edf4ff'; g.font = `bold ${n === 3 ? 16 : 12}px sans-serif`;
    g.fillText(symbol, x + (w - 6) / 2, 192, w - 12);
    g.fillStyle = station.a; g.fillRect(x, 79, w - 6, 5); g.fillRect(x, 215, w - 6, 5);
  }
  g.font = 'bold 21px sans-serif'; g.fillStyle = '#fff';
  g.fillText(state.spinning ? 'SPINNING...' : state.win ? 'WIN +' + state.win : 'PRESS E TO PLAY', 256, 275);
  texture.needsUpdate = true;
}

export function createLoungeRoom() {
  const scene = new THREE.Scene(); scene.background = new THREE.Color('#10162a'); scene.fog = new THREE.FogExp2('#10162a', .015);
  scene.add(new THREE.HemisphereLight(0xe3edff, 0x29274b, 1.55));
  const key = new THREE.DirectionalLight(0xeef2ff, .95); key.position.set(-4, 10, 6); scene.add(key);
  for (const [x, z, c] of [[-5, -5, 0x9080f4], [5, -5, 0x83d0aa], [-5, 4, 0xa0aaf8], [5, 4, 0x70cfff], [0, -9, 0xf2dcc5], [-16, 0, 0x9c8af7]]) {
    const lamp = new THREE.PointLight(c, 9, 12, 1.8); lamp.position.set(x, 3.6, z); scene.add(lamp);
  }
  const marble = marbleMaterial();
  const royalCarpet = carpetMaterial();
  const goldTrim = mat('#cabda8', .88, .22);
  const mahogany = pbr('brushed', { color: 0x394052, repeat: 3, metal: true });

  // Main Luxury Casino Atrium (x = -11..11, z = -12..12)
  box(scene, [22, .18, 24], [0, -.09, 0], marble);
  // Plush Burgundy & Gold Carpet Runners
  box(scene, [3.2, .02, 19], [0, .012, .5], royalCarpet);
  box(scene, [10.5, .02, 3.2], [-5.2, .012, 0], royalCarpet);
  const wall = pbr('plaster', { repeat: 4, color: 0x45506d });
  box(scene, [22, 5.4, .26], [0, 2.7, -12], wall);
  box(scene, [22, 5.4, .26], [0, 2.7, 12], wall);
  box(scene, [.26, 5.4, 24], [11, 2.7, 0], wall);
  // West Wall split with grand gilded archway (z = -3.0..3.0) into the Grand Slots Room
  box(scene, [.26, 5.4, 9], [-11, 2.7, -7.5], wall);
  box(scene, [.26, 5.4, 9], [-11, 2.7, 7.5], wall);
  box(scene, [.26, 1.5, 6], [-11, 4.65, 0], wall);
  box(scene, [.34, 3.9, .22], [-11, 1.95, -3.0], goldTrim);
  box(scene, [.34, 3.9, .22], [-11, 1.95, 3.0], goldTrim);
  box(scene, [.34, .22, 6.2], [-11, 3.9, 0], goldTrim);
  box(scene, [22, .15, 24], [0, 5.48, 0], mat('#1f1220'));

  // Coffered Ceiling Gold Cove Strips
  for (let z = -9; z <= 9; z += 4.5) {
    for (const x of [-5.5, 0, 5.5]) {
      box(scene, [3.6, .06, .08], [x, 5.36, z], neon(z % 9 ? '#d4a84f' : '#ffcf70'));
    }
  }
  // 3 Tiered Crystal & Gold Chandeliers
  const chandelier = buildChandelier(0, 4.85, 0, 1.15); scene.add(chandelier);
  const ch2 = buildChandelier(5.8, 4.85, -4.5, 0.82); scene.add(ch2);
  const ch3 = buildChandelier(5.8, 4.85, 4.5, 0.82); scene.add(ch3);

  // Fluted Marble & Brass Perimeter Columns
  for (const x of [-10.7, 10.7]) {
    for (let z = -10; z <= 10; z += 4) {
      if (x < 0 && Math.abs(z) < 3.5) continue;
      box(scene, [.34, 5.0, .34], [x, 2.5, z], mat('#e8dfd1', .15, .25));
      box(scene, [.44, .18, .44], [x, .09, z], goldTrim);
      box(scene, [.44, .18, .44], [x, 4.92, z], goldTrim);
      const lamp = glowSprite('#ffd27d', .9, .55); lamp.position.set(x * .97, 3.2, z); scene.add(lamp);
    }
  }

  // Grand VIP Marble & Mahogany Bar Counter (z = -10.2)
  box(scene, [6.4, 1.12, 1.25], [0, .56, -10.2], mahogany);
  box(scene, [6.6, .1, 1.4], [0, 1.14, -10.2], marble);
  box(scene, [6.5, .06, .06], [0, .24, -9.45], goldTrim);
  box(scene, [5.8, 1.8, .25], [0, 2.3, -11.6], goldTrim);
  const vipSign = sign('RETROARCADE GRAND CASINO', '#e8f0ff', 5.4, .82);
  vipSign.position.set(0, 3.85, -11.78); scene.add(vipSign);
  for (const sx of [-2.2, -0.75, 0.75, 2.2]) {
    model('stool', { height: .74 }).then(m => { m.position.set(sx, 0, -8.85); scene.add(m); }).catch(() => {});
  }

  // Grand Slots Room (West Wing: x = -21..-11, z = -9..9)
  box(scene, [10, .18, 18], [-16, -.09, 0], royalCarpet);
  box(scene, [10, .15, 18], [-16, 5.48, 0], mat('#1a0d1f'));
  box(scene, [10, 5.4, .26], [-16, 2.7, -9], wall);
  box(scene, [10, 5.4, .26], [-16, 2.7, 9], wall);
  box(scene, [.26, 5.4, 18], [-21, 2.7, 0], wall);
  const chSlots = buildChandelier(-16, 4.85, 0, 0.95); scene.add(chSlots);
  const slotsSign = sign('GRAND SLOT LOUNGE', '#c7baff', 4.6, .75); slotsSign.position.set(-10.8, 4.35, 0); slotsSign.rotation.y = Math.PI / 2; scene.add(slotsSign);
  const tablesSign = sign('CARD & TABLE SALON', '#c7ece7', 4.4, .68); tablesSign.position.set(10.8, 4.15, 0); tablesSign.rotation.y = -Math.PI / 2; scene.add(tablesSign);

  // Festive Christmas Trees, Wreaths & Velvet Rope Garlands
  const holidayTrees = [
    buildChristmasTree(-8.4, -8.8, 1.15),
    buildChristmasTree(8.6, -9.4, 1.05),
    buildChristmasTree(-19.2, -7.2, 0.95),
  ];
  for (const t of holidayTrees) scene.add(t);

  for (const [wx, wy, wz, ry] of [
    [-10.82, 3.2, -3.1, Math.PI / 2],
    [-10.82, 3.2, 3.1, Math.PI / 2],
    [0, 3.4, -11.75, 0],
    [-2.4, 2.5, 11.75, Math.PI],
    [2.4, 2.5, 11.75, Math.PI],
  ]) {
    scene.add(buildWreath(wx, wy, wz, ry, 1.1));
  }

  // Velvet Rope Stanchions framing the High-Limit Table Gallery
  for (const rz of [-7.5, -2.5, 2.5, 7.5]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(.04, .08, .92, 10), goldTrim);
    post.position.set(3.2, .46, rz); scene.add(post);
  }
  for (const rz of [-5.0, 0, 5.0]) {
    const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 5.0, 8), mat('#b91c1c', 0.1, 0.7));
    rope.rotation.x = Math.PI / 2;
    rope.position.set(3.2, 0.76, rz);
    scene.add(rope);
  }

  // Gentle indoor holiday snow/gold sparkles
  const snowPts = [];
  for (let i = 0; i < 140; i++) {
    snowPts.push((Math.random() - 0.5) * 28 - 4, 0.4 + Math.random() * 4.8, (Math.random() - 0.5) * 20);
  }
  const snowGeo = new THREE.BufferGeometry();
  snowGeo.setAttribute('position', new THREE.Float32BufferAttribute(snowPts, 3));
  const snowMat = new THREE.PointsMaterial({ color: 0xfff8dc, size: 0.08, transparent: true, opacity: 0.75 });
  const snow = new THREE.Points(snowGeo, snowMat);
  scene.add(snow);

  const slots = {
    fruit: [-7.7, -5.6, Math.PI / 2], neon: [-7.7, 5.6, Math.PI / 2], haunt: [-6.4, -9.0, 0],
    egypt: [-18.9, -5.7, Math.PI / 2], ocean: [-18.9, -2.8, Math.PI / 2],
    wild: [-18.9, .1, Math.PI / 2], cosmic: [-18.9, 3.0, Math.PI / 2],
    dragon: [-18.9, 5.9, Math.PI / 2], diamond: [-14.4, -6.8, 0],
  };
  let tableIndex = 0;
  const stations = STATIONS.map(station => {
    const item = station.kind === 'slot' ? slotCabinet(station) : tableStation(station);
    if (station.kind === 'slot') {
      const [x, z, rotation] = slots[station.id];
      item.group.position.set(x, 0, z);
      item.group.rotation.y = rotation;
    } else {
      item.group.position.set(6.8, 0, -5.2 + tableIndex++ * 5.2);
      item.group.rotation.y = -Math.PI / 2;
    }
    scene.add(item.group); return item;
  });

  // Gold EXIT doorway portal back to the 3D Arcade.
  box(scene, [3.2, 2.85, .18], [0, 1.425, 11.82], mat('#1b0b26', .3, .25));
  box(scene, [.16, 2.95, .26], [-1.68, 1.47, 11.78], neon('#ffd87a'));
  box(scene, [.16, 2.95, .26], [1.68, 1.47, 11.78], neon('#ffd87a'));
  box(scene, [3.5, .16, .26], [0, 2.95, 11.78], neon('#ffd87a'));
  const exit = sign('EXIT TO ARCADE', '#ffd87a', 3.8, .75); exit.position.set(0, 3.65, 11.82); exit.rotation.y = Math.PI; scene.add(exit);
  const portalGlow = glowSprite('#ffd87a', 3.4, .24); portalGlow.position.set(0, 1.45, 11.4); scene.add(portalGlow);

  for (const [x, z] of [[-9.4, -10.4], [9.4, -10.4], [-9.4, 10.4], [9.4, 10.4], [-19.8, -7.8], [-19.8, 7.8]]) {
    model('plant', { height: 1.7 }).then(m => { m.position.set(x, 0, z); scene.add(m); }).catch(() => {});
  }

  // Animated NPC bartender & resort guests.
  const npcs = [];
  const spawnNpc = (asset, h, x, z, ry, clip) => {
    model(asset, { height: h }).then(fig => {
      fig.position.set(x, 0, z); fig.rotation.y = ry; scene.add(fig);
      const a = new Animator(fig); a.play(clip, { fade: 0 }); npcs.push(a);
    }).catch(() => {});
  };
  spawnNpc('robot', 1.55, 0, -11.0, 0, 'Wave');
  spawnNpc('astronaut', 1.6, 4.4, 3.8, Math.PI / 2, 'Idle');
  spawnNpc('rabbit', 1.35, -13.5, -1.5, -Math.PI / 2, 'Idle');

  let lastPaint = -1, lastT = 0;
  return { scene, stations,
    update(time) {
      const dt = Math.min(.05, Math.max(0, time - lastT)); lastT = time;
      for (const n of npcs) n.update(dt);
      chandelier.rotation.y = time * .18;
      ch2.rotation.y = -time * .15;
      ch3.rotation.y = time * .15;
      chSlots.rotation.y = time * .2;
      for (const t of holidayTrees) {
        t.userData.star.rotation.y = time * 1.4;
        t.userData.bulbs.forEach((b, idx) => {
          b.material.emissiveIntensity = 0.55 + 0.55 * Math.sin(time * 3.5 + idx);
        });
      }
      const posArr = snowGeo.attributes.position.array;
      for (let i = 1; i < posArr.length; i += 3) {
        posArr[i] -= dt * 0.45;
        if (posArr[i] < 0.2) posArr[i] = 5.1;
      }
      snowGeo.attributes.position.needsUpdate = true;
      const tick = Math.floor(time * 12);
      for (const item of stations) {
        if (item.kind === 'slot' && tick !== lastPaint && (!item.painted || item.displayState?.spinning || item.paintedState !== item.displayState)) {
          paintReels(item, time);
          item.painted = true;
          item.paintedState = item.displayState;
        }
        if (item.kind === 'slot') {
          const pulling = item.displayState?.spinning ? Math.max(0, 1 - (performance.now() - (item.displayState.started || 0)) / 480) : 0;
          item.leverArm.rotation.x = .22 + pulling * .88;
          item.leverBall.position.set(.84, 1.38 + Math.cos(item.leverArm.rotation.x) * .36, .18 + Math.sin(item.leverArm.rotation.x) * .36);
          if (item.group.userData.planet) item.group.userData.planet.rotation.y = time * .38;
        }
        if (item.wheel) { item.wheel.rotation.y = time * .52; item.ball.position.set(Math.cos(time * 2.5) * .5, .08, Math.sin(time * 2.5) * .5); }
      }
      lastPaint = tick;
    },
  };
}

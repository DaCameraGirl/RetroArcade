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
    const labels = { blackjack: 'BLACKJACK PAYS 3 TO 2', poker: 'ROYAL FLUSH BONUS 50x', draw: 'FIVE-CARD DRAW', sicbo: 'THREE DICE', roulette: 'ROULETTE' };
    g.fillText(labels[station.id], w / 2, h * 0.84);
  });
  return new THREE.MeshStandardMaterial({ map: tex, roughness: .76 });
}

function display(station) {
  const canvas = document.createElement('canvas'); canvas.width = 512; canvas.height = 320;
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(1.15, .72), new THREE.MeshBasicMaterial({ map: texture, toneMapped: false }));
  screen.position.set(0, 1.42, .536);
  return { canvas, texture, screen };
}

const cabinetProfiles = {
  fruit: ['#672f3e', 'CHERRY', [[.04, .64], [.37, .73], [.85, .78], [1.22, .77], [1.87, .77], [2.25, .69], [2.50, .49], [2.57, .26]]],
  egypt: ['#473b43', 'SCARAB', [[.04, .86], [.21, .86], [.77, .65], [1.15, .73], [1.84, .74], [2.23, .61], [2.46, .55]]],
  ocean: ['#255477', 'SHELL', [[.04, .59], [.43, .61], [.86, .79], [1.27, .88], [1.86, .84], [2.24, .67], [2.45, .41], [2.52, .23]]],
  wild: ['#2a523b', 'FERN', [[.04, .87], [.36, .83], [.78, .68], [1.25, .76], [1.81, .82], [2.16, .89], [2.40, .73], [2.54, .48]]],
  cosmic: ['#413b67', 'PLANET', [[.05, .64], [.31, .57], [.80, .67], [1.25, .84], [1.76, .91], [2.14, .83], [2.41, .58], [2.49, .35]]],
  dragon: ['#622f3b', 'DRAGON', [[.05, .73], [.24, .84], [.76, .72], [1.22, .74], [1.91, .76], [2.21, .83], [2.45, .95]]],
  diamond: ['#344d60', 'DIAMOND', [[.04, .76], [.48, .70], [.88, .62], [1.13, .78], [1.79, .91], [2.22, .74], [2.45, .48], [2.58, .23]]],
  neon: ['#483467', 'SEVEN', [[.05, .83], [.23, .83], [.78, .57], [1.17, .72], [1.93, .76], [2.26, .88], [2.40, .88]]],
  haunt: ['#422d51', 'MOON', [[.04, .74], [.31, .68], [.83, .75], [1.18, .75], [1.85, .75], [2.17, .77], [2.48, .62], [2.69, .30], [2.75, .07]]],
};

function fasciaEngraving(g, id, width, height) {
  for (let i = 0; i < 6; i++) {
    const t = i * 11;
    g.beginPath();
    if (id === 'ocean' || id === 'dragon') {
      g.moveTo(27, height * .25 + t * 2);
      g.bezierCurveTo(140, -t * .4, 356, height + t, width - 27, height * .42 + t);
    } else if (id === 'cosmic') {
      g.ellipse(width / 2, height / 2, 98 + t * 2.1, 36 + t * .9, -.31 + i * .09, 0, Math.PI * 2);
    } else if (id === 'haunt') {
      g.moveTo(53 + t, height - 24);
      g.quadraticCurveTo(46 + t, 52 + t, width / 2, 23 + t);
      g.quadraticCurveTo(width - 46 - t, 52 + t, width - 53 - t, height - 24);
    } else if (id === 'wild' || id === 'fruit') {
      g.moveTo(29 + t, height - 24);
      g.quadraticCurveTo(width / 2, -47 + t * 2, width - 29 - t, height - 24);
    } else {
      g.moveTo(27 + t, height - 26);
      g.lineTo(id === 'neon' ? width - 145 + t : width / 2, 31 + t);
      g.lineTo(width - 27 - t, height - 26);
    }
    g.stroke();
  }
}

function slotCabinet(station) {
  const group = new THREE.Group(); group.name = 'slot:' + station.id;
  const [finish, motif, shoulders] = cabinetProfiles[station.id];
  const accent = mat(station.a, .55, .24), edge = mat(station.b, .7, .26);
  const dark = mat(finish, .31, .36), glass = mat('#11172d', .25, .11);
  const shell = (dimensions, at, material, radius) => {
    const mesh = new THREE.Mesh(new RoundedBoxGeometry(...dimensions, 3, radius), material);
    mesh.position.set(...at);
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  };
  const outline = new THREE.Shape();
  const [bottom, baseWidth] = shoulders[0];
  outline.moveTo(-baseWidth, bottom);
  outline.lineTo(baseWidth, bottom);
  for (const [side, points] of [[1, shoulders.slice(1)], [-1, [...shoulders].reverse()]]) {
    for (const [height, halfWidth] of points) outline.lineTo(halfWidth * side, height);
  }
  outline.closePath();
  const housing = new THREE.Mesh(new THREE.ExtrudeGeometry(outline, {
    depth: .79, bevelEnabled: true, bevelThickness: .045, bevelSize: .042, bevelSegments: 3,
  }), dark);
  housing.name = 'Cabinet housing';
  housing.position.z = -.42;
  housing.castShadow = housing.receiveShadow = true;
  group.add(housing);
  shell([1.33, .94, .095], [0, 1.42, .447], edge, .026);
  shell([1.27, .89, .06], [0, 1.42, .49], glass, .028);
  shell([1.37, .105, .22], [0, .926, .484], accent, .048);
  shell([baseWidth * 2 + .1, .084, .94], [0, .065, 0], edge, .037);
  const fascia = canvasTexture(512, 276, (g, w, h) => {
    const finishShade = g.createLinearGradient(0, 0, w, h);
    finishShade.addColorStop(0, finish);
    finishShade.addColorStop(1, '#121a28');
    g.fillStyle = finishShade;
    g.fillRect(0, 0, w, h);
    g.strokeStyle = station.b;
    g.lineWidth = 2.6;
    g.strokeRect(12, 12, w - 24, h - 24);
    g.globalAlpha = .36;
    fasciaEngraving(g, station.id, w, h);
    g.globalAlpha = 1;
    paintSlotSymbol(g, motif, w / 2, h / 2, 112);
  });
  const emblem = new THREE.Mesh(new THREE.PlaneGeometry(1.04, .52),
    new THREE.MeshStandardMaterial({ map: fascia, roughness: .37, metalness: .2 }));
  shell([1.10, .58, .076], [0, .492, .434], dark, .026);
  emblem.position.set(0, .492, .476);
  group.add(emblem);
  for (const sx of [-1, 1]) {
    const edgePath = new THREE.CurvePath();
    for (let i = 1; i < shoulders.length; i++) {
      const [[y0, x0], [y1, x1]] = shoulders.slice(i - 1, i + 1);
      edgePath.add(new THREE.LineCurve3(new THREE.Vector3(sx * x0, y0, .424), new THREE.Vector3(sx * x1, y1, .424)));
    }
    group.add(new THREE.Mesh(new THREE.TubeGeometry(edgePath, 36, .022, 5, false), accent));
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
  const leather = mat(finish, .06, .66);
  shell([.55, .13, .47], [0, .532, 1.20], leather, .06);
  shell([.46, .38, .11], [0, .79, 1.426], leather, .053);
  shell([.12, .51, .12], [0, .27, 1.21], edge, .046);
  shell([.52, .057, .49], [0, .031, 1.19], edge, .025);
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
  const shell = mat('#1d2a3a', .47, .33);
  const steel = mat('#839ab0', .74, .24);
  const glass = mat('#111d2f', .31, .22);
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
      mat('#b2cbdc', .18, .32), .016);
  }
  round([.23, .042, .10], [.56, 1.22, .47], mat('#50a996', .16, .31), .017);
  round([.64, .16, .05], [0, .74, .466], glass, .024);
  round([.48, .11, .41], [0, .54, 1.14], mat('#314963', .14, .8), .049);
  round([.13, .5, .13], [0, .257, 1.14], steel, .023);
  round([.50, .054, .45], [0, .027, 1.14], shell, .024);
  for (const x of [-.61, .61]) {
    round([.047, .71, .047], [x, .58, .471], steel, .022);
  }
  const marquee = sign('JACKS OR BETTER', '#cbdff8', 1.42, .32);
  marquee.position.set(0, 2.30, .138);
  group.add(marquee);

  const displayHand = (cards = []) => {
    const bg = g.createLinearGradient(0, 0, 0, 406);
    bg.addColorStop(0, '#243d6b'); bg.addColorStop(1, '#0c1935');
    g.fillStyle = bg; g.fillRect(0, 0, 720, 406);
    g.strokeStyle = '#7491b6'; g.lineWidth = 3; g.strokeRect(11, 11, 698, 384);
    g.fillStyle = '#eef4fd'; g.font = 'bold 39px Georgia'; g.textAlign = 'center';
    g.fillText('Video Poker', 360, 70);
    g.font = 'bold 22px system-ui'; g.fillStyle = '#abc5e7'; g.fillText('9/6 JACKS OR BETTER', 360, 105);
    for (let i = 0; i < 5; i++) {
      const card = cards[i];
      const x = 49 + i * 126;
      g.save();
      g.translate(x, 152);
      g.scale(.42, .42);
      paintGrandCard(g, card?.rank, card?.suit);
      g.restore();
      if (card?.held) {
        g.fillStyle = '#a3dbc8'; g.fillRect(x, 327, 117, 34);
        g.fillStyle = '#143b41'; g.fillText('HELD', x + 58, 351);
      }
    }
    texture.needsUpdate = true;
  };
  displayHand();
  return { group, station, kind: 'poker', displayHand };
}

function tableStation(station) {
  const group = new THREE.Group(); group.name = 'table:' + station.id;
  const dark = mat('#191b24', .25, .28), rail = mat('#667486', .72, .29), felt = feltMaterial(station);
  const table = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.3, .2, 40), rail); table.scale.z = .64; table.position.y = .89; group.add(table);
  const top = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.2, .025, 40), felt); top.scale.z = .64; top.position.y = 1.02; group.add(top);
  box(group, [.55, .8, .55], [0, .43, 0], dark);
  const title = sign(station.title, station.a, 1.55, .35); title.position.set(0, 1.82, -.4); group.add(title);
  const seatMaterial = mat(station.id === 'draw' ? '#493951' : '#263c56', .12, .77);
  for (const [x, z] of [[-.94, 1.10], [0, 1.55], [.94, 1.10]]) {
    const cushion = new THREE.Mesh(new RoundedBoxGeometry(.52, .105, .48, 3, .048), seatMaterial);
    cushion.position.set(x, .54, z);
    const seatBack = new THREE.Mesh(new RoundedBoxGeometry(.48, .39, .091, 3, .043), seatMaterial);
    seatBack.position.set(x, .807, z + .24);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(.077, .089, .49, 20), rail);
    stem.position.set(x, .26, z);
    const foot = new THREE.Mesh(new THREE.CylinderGeometry(.235, .273, .055, 30), dark);
    foot.position.set(x, .031, z);
    group.add(cushion, seatBack, stem, foot);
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
  const backdrop = g.createLinearGradient(0, 0, 0, 320);
  backdrop.addColorStop(0, '#21334d'); backdrop.addColorStop(.47, '#0c1424'); backdrop.addColorStop(1, '#1b293e');
  g.fillStyle = backdrop; g.fillRect(0, 0, 512, 320);
  const grad = g.createLinearGradient(0, 0, 512, 320); grad.addColorStop(0, station.a); grad.addColorStop(1, station.b);
  g.fillStyle = grad; g.font = 'bold 30px sans-serif'; g.textAlign = 'center'; g.fillText(station.title, 256, 44);
  const n = station.reels, w = 450 / n;
  const now = performance.now();
  for (let i = 0; i < n; i++) {
    const x = 31 + i * w;
    const frame = reelFrame(station, state, i, now);
    const reelShade = g.createLinearGradient(0, 82, 0, 216);
    reelShade.addColorStop(0, '#8e98aa'); reelShade.addColorStop(.35, '#f1ebdf'); reelShade.addColorStop(.68, '#e6dfd1'); reelShade.addColorStop(1, '#6c7787');
    g.fillStyle = reelShade; g.fillRect(x, 82, w - 6, 134);
    g.save(); g.beginPath(); g.rect(x, 82, w - 6, 134); g.clip();
    for (const [index, symbol] of [frame.before, frame.current, frame.after].entries()) {
      const center = x + (w - 6) / 2;
      const y = 136 + (index - 1 - frame.movement) * 134;
      g.fillStyle = '#17243b'; g.font = `bold ${n === 3 ? 34 : 24}px sans-serif`;
      if (!paintSlotSymbol(g, symbol, center, y, Math.min(w - 18, 80))) {
        g.fillText(SHORT_GLYPH[symbol] || symbol.slice(0, 3), center, y + 7, w - 12);
      }
      g.fillStyle = '#17243b'; g.font = `bold ${n === 3 ? 16 : 12}px sans-serif`;
      g.fillText(symbol, center, y + 52, w - 12);
    }
    g.restore();
    g.fillStyle = state.win ? '#e8dd9d' : station.a;
    g.fillRect(x, 79, w - 6, 3); g.fillRect(x, 216, w - 6, 3);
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
  const brushedMetal = pbr('brushed', { color: 0x394052, repeat: 3, metal: true });

  // Main Luxury Casino Atrium (x = -11..11, z = -12..12)
  box(scene, [22, .18, 24], [0, -.09, 0], marble);
  // Sapphire carpet runners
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
  const ceiling = mat('#171b25', .35, .53);
  const soffit = mat('#232a39', .44, .47);
  box(scene, [22, .15, 24], [0, 5.48, 0], ceiling);
  const sapphire = mat('#213d61', .24, .48);
  const violet = mat('#382d51', .26, .50);
  const frameMetal = mat('#87a1bb', .74, .28);
  for (const side of [-1, 1]) {
    for (const x of [-9.2, -6.15, -3.05, 3.05, 6.15, 9.2]) {
      const front = side * 11.77;
      box(scene, [2.78, .82, .075], [x, .44, front], marble);
      box(scene, [2.75, 2.38, .056], [x, 2.31, front], (x < 0) === (side < 0) ? sapphire : violet);
      for (const sign of [-1, 1]) {
        box(scene, [.034, 2.40, .073], [x + sign * 1.34, 2.31, front], frameMetal);
      }
      box(scene, [2.76, .044, .105], [x, .88, front], frameMetal);
    }
  }
  for (const z of [-8.4, -4.2, 0, 4.2, 8.4]) {
    box(scene, [.058, 2.62, 3.66], [10.79, 2.44, z], z % 8.4 ? violet : sapphire);
    box(scene, [.080, .055, 3.70], [10.74, 1.15, z], frameMetal);
    box(scene, [.080, .055, 3.70], [10.74, 3.74, z], frameMetal);
  }

  const cove = neon('#ead5b3');
  for (const boundary of [-11, -6.75, -2.25, 2.25, 6.75, 11]) {
    box(scene, [21.5, .24, .38], [0, 5.33, boundary], soffit);
    for (const x of [-6.8, 0, 6.8]) {
      box(scene, [4.15, .045, .055], [x, 5.19, boundary], cove);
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

  // Black marble bar
  box(scene, [6.4, 1.12, 1.25], [0, .56, -10.2], brushedMetal);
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
  const tablesSign = sign('CARD & TABLE SALON', '#c7ece7', 4.4, .68); tablesSign.position.set(10.8, 4.15, 3.8); tablesSign.rotation.y = -Math.PI / 2; scene.add(tablesSign);
  const pokerSign = sign('POKER SALON', '#d1c6f5', 3.9, .68); pokerSign.position.set(10.8, 4.15, -6.3); pokerSign.rotation.y = -Math.PI / 2; scene.add(pokerSign);

  const sconce = mat('#978aac', .78, .28);
  const inset = mat('#21283c', .26, .55);
  for (const [x, z, angle, accent] of [
    [-10.82, -3.35, Math.PI / 2, '#ae9af4'],
    [-10.82, 3.35, Math.PI / 2, '#ae9af4'],
    [-4.8, -11.81, 0, '#57b9a3'],
    [4.8, -11.81, 0, '#67bddc'],
    [-2.4, 11.81, Math.PI, '#acacf3'],
    [2.4, 11.81, Math.PI, '#acacf3'],
  ]) {
    const fixture = new THREE.Group();
    fixture.position.set(x, 2.75, z);
    fixture.rotation.y = angle;
    box(fixture, [.56, 2.5, .11], [0, 0, 0], inset);
    box(fixture, [.33, 1.95, .09], [0, 0, .095], sconce);
    for (const n of [-1, 0, 1]) {
      box(fixture, [.028, 1.57 - Math.abs(n) * .48, .032], [n * .083, 0, .16], neon(accent));
    }
    const halo = glowSprite(accent, 1.1, .24);
    halo.position.z = .21;
    fixture.add(halo);
    scene.add(fixture);
  }

  // Velvet Rope Stanchions framing the High-Limit Table Gallery
  for (const rz of [-7.5, -2.5, 2.5, 7.5]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(.04, .08, .92, 10), goldTrim);
    post.position.set(3.2, .46, rz); scene.add(post);
  }
  for (const rz of [-5.0, 0, 5.0]) {
    const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 5.0, 8), mat('#47537a', 0.1, 0.7));
    rope.rotation.x = Math.PI / 2;
    rope.position.set(3.2, 0.76, rz);
    scene.add(rope);
  }

  const slots = {
    fruit: [-7.7, -5.6, Math.PI / 2], neon: [-7.7, 5.6, Math.PI / 2], haunt: [-6.4, -9.0, 0],
    egypt: [-18.9, -5.7, Math.PI / 2], ocean: [-18.9, -2.8, Math.PI / 2],
    wild: [-18.9, .1, Math.PI / 2], cosmic: [-18.9, 3.0, Math.PI / 2],
    dragon: [-18.9, 5.9, Math.PI / 2], diamond: [-14.4, -6.8, 0],
  };
  let tableIndex = 0;
  const stations = STATIONS.map(station => {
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
      const tick = Math.floor(time * 24);
      for (const item of stations) {
        item.dice?.update();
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
          if (item.group.userData.planet) item.group.userData.planet.rotation.y = time * .38;
        }
      }
      lastPaint = tick;
    },
  };
}

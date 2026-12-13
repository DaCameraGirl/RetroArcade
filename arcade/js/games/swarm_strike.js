import * as THREE from 'three';
import { Input } from '../core/input.js';
import { Audio } from '../core/audio.js';
import { Save } from '../core/save.js';
import { Fx, glowSprite } from '../core/fx.js';
import { model, disposeTree, canvasTexture, Animator } from '../core/assets.js';
import { attachArcadePlayerAvatar } from '../lobby/avatar.js';

const clamp = THREE.MathUtils.clamp;

// Six sectors of three stages each: two swarm stages (the second is a
// no-fire challenge stage in even sectors) and a Hive Queen boss stage.
const SECTORS = [
  { name: 'Ringworld Approach', species: 'drone', bg: '#151922', planet: [0x3d4d70, 0x162238], ring: 0xd4b36a, nebula: ['#4c6a9c', '#c48b9f'], debris: 'rock', palette: [[0x8fb3d9, 0xd4b36a], [0xc48b9f, 0x8fb3d9], [0xd4b36a, 0xc97070]] },
  { name: 'Frost Nebula', species: 'mantis', bg: '#0c1824', planet: [0x7fb8d8, 0x123c55], ring: 0xbfe8ff, nebula: ['#3fb0ff', '#9ff5ff'], debris: 'ice', palette: [[0xbfe8ff, 0x5fd0ff], [0x7fd6ff, 0xe8fbff], [0x4fa0ff, 0xbfe8ff]] },
  { name: 'Ember Belt', species: 'hornet', bg: '#1c1010', planet: [0xd8582a, 0x5a1408], ring: 0xffb070, nebula: ['#ff7a3a', '#ffcf5a'], debris: 'lava', palette: [[0xffb000, 0x1a1a1a], [0xff7a2a, 0x2a1a10], [0xffd24a, 0x3a2410]] },
  { name: 'Derelict Fleet', species: 'scarab', bg: '#10151a', planet: [0x5f7a6a, 0x142a20], ring: 0x9fd8b0, nebula: ['#3fae7a', '#c8e86a'], debris: 'wreck', palette: [[0x3fd39a, 0xc8e86a], [0x5fa88a, 0xe8d06a], [0x8ad06a, 0x3f7a5a]] },
  { name: 'Void Core', species: 'wraith', bg: '#0c0816', planet: [0x2a1450, 0x7a2aff], ring: 0xd08aff, nebula: ['#9a3aff', '#ff3a8a'], debris: 'shard', palette: [[0xd08aff, 0xff6ad5], [0xa070ff, 0xffffff], [0xff6ad5, 0xd08aff]] },
  { name: 'Solar Citadel', species: 'titan', bg: '#1b1410', planet: [0xd9a84e, 0x523414], ring: 0xf4e4bc, nebula: ['#d9a84e', '#e86a40'], debris: 'wreck', palette: [[0xd9b86c, 0xfff3c4], [0xc97b4b, 0xf8d38d], [0x7c9ed9, 0xd9b86c]] },
];
const sectorOf = level => SECTORS[Math.floor((level - 1) / 3) % SECTORS.length];
const stageKind = level => {
  const k = (level - 1) % 3, sector = Math.floor((level - 1) / 3);
  return k === 2 ? 'boss' : k === 1 && sector % 2 === 1 ? 'challenge' : 'swarm';
};

const _alienMatCache = new Map();
function alienMats(species, tier, color, accent) {
  const key = `${species}:${tier}`;
  if (!_alienMatCache.has(key)) {
    const body = new THREE.MeshPhysicalMaterial({ color, emissive: color, emissiveIntensity: .12, metalness: .45, roughness: .32, clearcoat: .4 });
    const wing = new THREE.MeshPhysicalMaterial({ color: accent, emissive: accent, emissiveIntensity: .35, metalness: .2, roughness: .25, transparent: species === 'mantis' || species === 'wraith', opacity: .8, side: THREE.DoubleSide });
    body.userData.shared = true;
    wing.userData.shared = true;
    _alienMatCache.set(key, { body, wing });
  }
  return _alienMatCache.get(key);
}

function buildAlien(tier, species, palette) {
  const g = new THREE.Group();
  const [color, accent] = palette[tier];
  const { body: bodyMat, wing: wingMat } = alienMats(species, tier, color, accent);
  g.userData.bodyMat = bodyMat; g.userData.baseColor = color;
  const size = tier === 0 ? 1.2 : 1;
  const wings = [];
  if (species === 'drone') {
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(.22 * size, 1), bodyMat); core.scale.set(1.1, .6, 1.3); g.add(core);
    for (const sx of [-1, 1]) {
      const w = new THREE.Mesh(new THREE.BoxGeometry(.28 * size, .05, .2 * size), wingMat);
      w.position.set(sx * .24, 0, .02); w.rotation.y = sx * -.35; g.add(w); wings.push(w);
    }
  } else if (species === 'mantis') {
    const thorax = new THREE.Mesh(new THREE.CapsuleGeometry(.09 * size, .34 * size, 4, 10), bodyMat); thorax.rotation.x = Math.PI / 2; g.add(thorax);
    const head = new THREE.Mesh(new THREE.ConeGeometry(.1 * size, .16, 3), bodyMat); head.rotation.x = Math.PI / 2; head.position.z = .28 * size; g.add(head);
    for (const sx of [-1, 1]) {
      const scythe = new THREE.Mesh(new THREE.ConeGeometry(.03, .34 * size, 5), wingMat); scythe.rotation.set(Math.PI / 2, 0, sx * .6); scythe.position.set(sx * .12, 0, .26); g.add(scythe);
      const w = new THREE.Mesh(new THREE.PlaneGeometry(.42 * size, .16 * size), wingMat); w.rotation.x = -Math.PI / 2; w.position.set(sx * .26, .03, -.04); g.add(w); wings.push(w);
    }
  } else if (species === 'hornet') {
    for (let i = 0; i < 3; i++) {
      const seg = new THREE.Mesh(new THREE.SphereGeometry((.13 - i * .02) * size, 12, 8), i % 2 ? new THREE.MeshStandardMaterial({ color: accent, roughness: .5 }) : bodyMat);
      seg.position.z = (.14 - i * .16) * size; seg.scale.set(1, .85, 1.1); g.add(seg);
    }
    const sting = new THREE.Mesh(new THREE.ConeGeometry(.04, .16, 6), wingMat); sting.rotation.x = -Math.PI / 2; sting.position.z = -.38 * size; g.add(sting);
    for (const sx of [-1, 1]) {
      const w = new THREE.Mesh(new THREE.CircleGeometry(.17 * size, 12), new THREE.MeshBasicMaterial({ color: 0xfff3d0, transparent: true, opacity: .45, side: THREE.DoubleSide }));
      w.rotation.x = -Math.PI / 2; w.scale.set(1.5, 1, 1); w.position.set(sx * .24, .1, .02); g.add(w); wings.push(w);
    }
  } else if (species === 'scarab') {
    const shell = new THREE.Mesh(new THREE.SphereGeometry(.24 * size, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), bodyMat); shell.scale.set(1, .6, 1.25); g.add(shell);
    const seam = new THREE.Mesh(new THREE.BoxGeometry(.015, .1, .58 * size), wingMat); seam.position.y = .1; g.add(seam);
    for (const sx of [-1, 1]) for (const z of [-.12, 0, .12]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(.012, .012, .18, 4), wingMat); leg.rotation.z = sx * 1.1; leg.position.set(sx * .24, -.02, z); g.add(leg);
    }
    for (const sx of [-1, 1]) { const w = new THREE.Object3D(); g.add(w); wings.push(w); }
  } else if (species === 'titan') {
    const hull = new THREE.Mesh(new THREE.OctahedronGeometry(.26 * size, 0), bodyMat); hull.scale.set(1.25, .52, 1.35); g.add(hull);
    const halo = new THREE.Mesh(new THREE.TorusGeometry(.28 * size, .035, 6, 18), wingMat); halo.rotation.x = Math.PI / 2; g.add(halo);
    for (const sx of [-1, 1]) {
      const pod = new THREE.Mesh(new THREE.BoxGeometry(.16 * size, .08, .36 * size), wingMat);
      pod.position.set(sx * .28 * size, .02, -.02); g.add(pod); wings.push(pod);
    }
  } else {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(.2 * size, .045, 8, 24), bodyMat); ring.rotation.x = Math.PI / 2; g.add(ring);
    const core = new THREE.Mesh(new THREE.SphereGeometry(.1 * size, 12, 10), new THREE.MeshBasicMaterial({ color: accent, toneMapped: false })); g.add(core);
    for (const sx of [-1, 1]) {
      const w = new THREE.Mesh(new THREE.ConeGeometry(.07, .3 * size, 4), wingMat); w.rotation.z = sx * Math.PI / 2; w.position.x = sx * .3; g.add(w); wings.push(w);
    }
  }
  if (tier === 0) {
    for (const sx of [-1, 1]) {
      const horn = new THREE.Mesh(new THREE.ConeGeometry(.06, .22, 6), wingMat);
      horn.rotation.x = Math.PI / 2; horn.position.set(sx * .14, .07, .26); g.add(horn);
    }
  }
  g.userData.wings = wings;
  return g;
}

function buildQueen(sector) {
  const [color, accent] = sector.palette[0];
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshPhysicalMaterial({ color, emissive: color, emissiveIntensity: .18, metalness: .5, roughness: .3, clearcoat: .6 });
  const accentMat = new THREE.MeshPhysicalMaterial({ color: accent, emissive: accent, emissiveIntensity: .5, metalness: .3, roughness: .25, side: THREE.DoubleSide });
  g.userData.bodyMat = bodyMat; g.userData.baseColor = color;
  const abdomen = new THREE.Mesh(new THREE.SphereGeometry(.7, 24, 16), bodyMat); abdomen.scale.set(1, .6, 1.35); abdomen.position.z = -.5; g.add(abdomen);
  const thorax = new THREE.Mesh(new THREE.SphereGeometry(.48, 20, 14), bodyMat); thorax.position.z = .35; thorax.scale.set(1, .7, 1); g.add(thorax);
  const eye = new THREE.Mesh(new THREE.SphereGeometry(.16, 14, 10), new THREE.MeshBasicMaterial({ color: 0xfff1c0, toneMapped: false })); eye.position.set(0, .12, .78); g.add(eye);
  for (let i = 0; i < 5; i++) {
    const spike = new THREE.Mesh(new THREE.ConeGeometry(.07, .42, 6), accentMat);
    spike.position.set((i - 2) * .17, .42, .35 - Math.abs(i - 2) * .05); spike.rotation.x = -.3; g.add(spike);
  }
  const wings = [];
  for (const sx of [-1, 1]) {
    const shape = new THREE.Shape(); shape.moveTo(0, 0); shape.quadraticCurveTo(sx * 1.4, .9, sx * 2.1, .1); shape.quadraticCurveTo(sx * 1.3, -.5, 0, -.2);
    const w = new THREE.Mesh(new THREE.ShapeGeometry(shape), accentMat); w.rotation.x = -Math.PI / 2; w.position.set(sx * .3, .1, 0); g.add(w); wings.push(w);
  }
  const bar = new THREE.Mesh(new THREE.BoxGeometry(2.2, .06, .06), new THREE.MeshBasicMaterial({ color: 0xff5a7a, toneMapped: false }));
  bar.position.set(0, 1.0, 0); g.add(bar);
  g.userData.wings = wings; g.userData.bar = bar;
  return g;
}

export function createSwarmStrike(ctx) {
  const id = 'swarm-strike';
  const scene = new THREE.Scene(); scene.background = new THREE.Color('#151922');
  scene.fog = new THREE.Fog('#151922', 22, 52);
  scene.add(new THREE.HemisphereLight(0xd9e0e8, 0x4c4548, 1.64));
  const sun = new THREE.DirectionalLight(0xffe1c2, 1.85); sun.position.set(-6, 10, 5); scene.add(sun);
  const camera = new THREE.PerspectiveCamera(53, innerWidth / innerHeight, .1, 80);
  camera.position.set(0, 9.8, 15.8); camera.lookAt(0, .2, 0);
  const playerAv = attachArcadePlayerAvatar(scene, Save.settings.avatar, { name: 'Swarm Strike player', position: [-7.8, -0.5, 8.0], rotationY: Math.PI - 0.5, scale: 1.45, grip: 'blaster' });

  // Sector backdrop: planet with ring, nebula clouds, starfield and a debris field.
  const planetMat = new THREE.MeshStandardMaterial({ roughness: .9, fog: false });
  const planet = new THREE.Mesh(new THREE.SphereGeometry(5.2, 32, 20), planetMat);
  planet.position.set(0, -4.5, -22); scene.add(planet);
  const ringMat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, transparent: true, opacity: .4, fog: false });
  const ring = new THREE.Mesh(new THREE.RingGeometry(6.1, 7.6, 64), ringMat);
  ring.position.copy(planet.position); ring.rotation.x = -.62; scene.add(ring);
  const nebulaTex = canvasTexture(256, 256, (g, w) => {
    const grad = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
    grad.addColorStop(0, 'rgba(255,255,255,.55)'); grad.addColorStop(.5, 'rgba(255,255,255,.18)'); grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad; g.fillRect(0, 0, w, w);
  });
  const nebulae = [[-12, 4, -26, 16], [11, 6, -28, 20], [-3, 9, -30, 14], [16, -1, -24, 11]].map(([x, y, z, s], i) => {
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: nebulaTex, transparent: true, opacity: .55, depthWrite: false, fog: false }));
    sprite.position.set(x, y, z); sprite.scale.set(s, s * .7, 1); sprite.userData.index = i; scene.add(sprite);
    return sprite;
  });
  const starCount = 450, starPos = new Float32Array(starCount * 3);
  for (let i = 0; i < starCount; i++) { starPos[i * 3] = Math.random() * 28 - 14; starPos[i * 3 + 1] = Math.random() * 8 - 3; starPos[i * 3 + 2] = Math.random() * 26 - 15; }
  const starGeo = new THREE.BufferGeometry(); starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  scene.add(new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xc2e6ff, size: .075 })));
  const DEBRIS = 26;
  const debrisGeos = { rock: new THREE.DodecahedronGeometry(.4, 0), ice: new THREE.OctahedronGeometry(.42, 0), lava: new THREE.DodecahedronGeometry(.38, 0), wreck: new THREE.BoxGeometry(.9, .2, .5), shard: new THREE.TetrahedronGeometry(.45, 0) };
  const debrisMats = {
    rock: new THREE.MeshStandardMaterial({ color: 0x5a5a66, roughness: .95 }),
    ice: new THREE.MeshPhysicalMaterial({ color: 0xcfeeff, roughness: .1, transmission: .2, metalness: .1 }),
    lava: new THREE.MeshStandardMaterial({ color: 0x3a1a12, emissive: 0xff5a1a, emissiveIntensity: .45, roughness: .8 }),
    wreck: new THREE.MeshStandardMaterial({ color: 0x6a7480, metalness: .8, roughness: .45 }),
    shard: new THREE.MeshStandardMaterial({ color: 0x3a2060, emissive: 0x9a3aff, emissiveIntensity: .5, roughness: .3 }),
  };
  let debris = new THREE.InstancedMesh(debrisGeos.rock, debrisMats.rock, DEBRIS);
  const debrisState = Array.from({ length: DEBRIS }, () => ({ x: (Math.random() < .5 ? -1 : 1) * (8 + Math.random() * 6), y: -1.5 - Math.random() * 3, z: Math.random() * 30 - 22, s: .5 + Math.random() * 1.2, r: Math.random() * 6, spin: Math.random() - .5 }));
  scene.add(debris);
  const dummy = new THREE.Object3D();
  let sectorIndex = -1;
  function applySector(level) {
    const index = Math.floor((level - 1) / 3) % SECTORS.length;
    if (index === sectorIndex) return;
    sectorIndex = index;
    const s = SECTORS[index];
    scene.background.set(s.bg); scene.fog.color.set(s.bg);
    planetMat.color.setHex(s.planet[0]); planetMat.emissive.setHex(s.planet[1]); planetMat.emissiveIntensity = .55;
    ringMat.color.setHex(s.ring);
    nebulae.forEach((n, i) => n.material.color.set(s.nebula[i % 2]));
    scene.remove(debris);
    debris = new THREE.InstancedMesh(debrisGeos[s.debris], debrisMats[s.debris], DEBRIS);
    scene.add(debris);
  }

  const fx = new Fx(scene, ctx.renderer.preset.particles, 700);
  const fighter = new THREE.Group(); fighter.position.set(0, .4, 5.8); scene.add(fighter);
  const hull = new THREE.Mesh(new THREE.ConeGeometry(.38, .9, 6), new THREE.MeshStandardMaterial({ color: 0xe6f2ff, metalness: .6, roughness: .22 }));
  hull.rotation.x = -Math.PI / 2; fighter.add(hull);
  const wingman = new THREE.Group(); wingman.position.set(.68, 0, 0); wingman.visible = false; fighter.add(wingman);
  const fighterGlow = glowSprite('#ffe23f', 1.4, .4); fighterGlow.position.z = .35; fighter.add(fighterGlow);
  const fighterShield = new THREE.Mesh(new THREE.SphereGeometry(.72, 16, 12), new THREE.MeshBasicMaterial({ color: 0x8fb3d9, transparent: true, opacity: .28, wireframe: true }));
  fighterShield.visible = false; fighter.add(fighterShield);
  let disposed = false;
  model('ship_b', { height: .65 }).then(fig => {
    if (disposed) return; fig.traverse(o => { o.userData.sharedAsset = true; });
    fig.position.y = -.32; fighter.add(fig); hull.visible = false;
  }).catch(() => {});
  model('ship_b', { height: .52 }).then(fig => {
    if (disposed) return; fig.traverse(o => { o.userData.sharedAsset = true; });
    fig.position.y = -.26; wingman.add(fig);
  }).catch(() => {});

  const boltGeo = new THREE.BoxGeometry(.09, .09, .42), boltMat = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
  const enemyBoltMat = new THREE.MeshBasicMaterial({ color: 0xff627a, toneMapped: false });
  const beamGeo = new THREE.ConeGeometry(.85, 3.2, 24), beamMat = new THREE.MeshBasicMaterial({ color: 0xb3d6e4, transparent: true, opacity: .18, depthWrite: false, side: THREE.DoubleSide });

  const banner = document.createElement('div');
  banner.style.cssText = 'position:fixed;left:50%;top:30%;transform:translateX(-50%);pointer-events:none;z-index:24;text-align:center;font:800 clamp(20px,4.4vw,40px) system-ui;color:#fff;text-shadow:0 2px 14px #000;opacity:0;transition:opacity .4s';
  document.body.appendChild(banner);
  let bannerTimer = 0;

  let drones = [], shots = [], enemyShots = [], waveToken = 0, lionAnims = [];
  let score = 0, lives = 3, level = 1, state = 'ready', elapsed = 0, fireCooldown = 0, enemyCooldown = 1.2, formationX = 0, invulnerable = 0, shotsFired = 0, diveTimer = 2.6, twin = false, captured = false;
  let challengeHits = 0, challengeTotal = 0;

  function clearArray(a) { for (const x of a) scene.remove(x.mesh); a.length = 0; }
  function hudLine() {
    const kind = stageKind(level), sector = sectorOf(level);
    const boss = drones.find(d => d.boss && d.alive);
    ctx.hud({ score, hi: Save.hi(id), lives: '♥'.repeat(Math.max(lives, 0)), title: 'SWARM STRIKE',
      level: `STAGE ${level} · ${sector.name}${kind === 'challenge' ? ' · CHALLENGE' : kind === 'boss' ? ` · HIVE QUEEN${boss ? ` ${Math.ceil(boss.hp / boss.maxHp * 100)}%` : ''}` : ''}` });
  }
  function newWave() {
    const token = ++waveToken;
    lionAnims.length = 0;
    clearArray(drones); clearArray(shots); clearArray(enemyShots);
    formationX = 0; enemyCooldown = 1.1; diveTimer = 2.4; captured = false;
    applySector(level);
    const sector = sectorOf(level), kind = stageKind(level), loop = Math.floor((level - 1) / 15);
    const rows = kind === 'boss' ? 2 : 4, cols = 8, form = (level - 1) % 4;
    for (let row = 0; row < rows; row++) for (let col = 0; col < cols; col++) {
      if (kind === 'boss' && (col === 0 || col === 7)) continue;
      if (kind !== 'boss') {
        if (form === 1 && (col === 3 || col === 4) && row > 0) continue;
        if (form === 2 && Math.abs(col - 3.5) + row > 5) continue;
        if (form === 3 && (row + col) % 2 === 1 && row > 0) continue;
      }
      const tier = row === 0 ? 0 : row === 1 ? 1 : 2;
      const mesh = buildAlien(tier, sector.species, sector.palette);
      const baseX = (col - (cols - 1) / 2) * 1.18, baseZ = (kind === 'boss' ? -2.8 : -5.4) + row * .84;
      const entrySide = col < cols / 2 ? -1 : 1;
      const delay = (row * cols + (entrySide < 0 ? col : cols - 1 - col)) * .05;
      mesh.position.set(entrySide * 9, .8, -8);
      scene.add(mesh);
      const captor = row === 0 && col === 3 && kind !== 'boss';
      const hp = (tier === 0 ? 2 : 1) + (sector.species === 'scarab' && tier === 1 ? 1 : 0) + (loop > 0 && tier === 0 ? 1 : 0);
      const drone = { mesh, tier, hp, maxHp: hp, x: baseX, z: baseZ, row, alive: true, entryT: -delay, entrySide, diving: 0, divePhase: 0, diveX: baseX, captor, beam: null, captive: null, flash: 0 };
      if (captor) {
        const beam = new THREE.Mesh(beamGeo, beamMat);
        beam.rotation.x = Math.PI / 2; beam.position.z = 1.6; beam.visible = false;
        mesh.add(beam); drone.beam = beam;
      }
      if (row === 0 && kind !== 'boss') {
        // Lionfish emblem rides the boss row with animated head, tail, and fins.
        model('lionfish', { height: .92 }).then(fig => {
          if (disposed || token !== waveToken) return;
          fig.traverse(o => { o.userData.sharedAsset = true; });
          fig.position.set(0, .22, 0); mesh.add(fig);
          const a = new Animator(fig); a.play('Walk'); lionAnims.push(a);
        }).catch(() => {});
      }
      drones.push(drone);
    }
    if (kind === 'boss') {
      const mesh = buildQueen(sector);
      mesh.position.set(0, .9, -9);
      mesh.scale.setScalar(1.45);
      scene.add(mesh);
      const hp = 26 + Math.floor((level - 1) / 3) * 6;
      drones.push({ mesh, tier: 0, hp, maxHp: hp, x: 0, z: -5.4, row: -1, alive: true, entryT: 0, entrySide: 0, diving: 0, divePhase: 0, diveX: 0, boss: true, flash: 0, volley: 2 });
    }
    challengeHits = 0; challengeTotal = kind === 'challenge' ? drones.length : 0;
    showBanner(kind === 'boss' ? `HIVE QUEEN<br><small style="font-size:.5em">${sector.name}</small>` : kind === 'challenge' ? `CHALLENGE STAGE<br><small style="font-size:.5em">No return fire · hit them all</small>` : `STAGE ${level}<br><small style="font-size:.5em">${sector.name}</small>`);
    Audio.sfx('levelup');
    hudLine();
  }
  function showBanner(html) { banner.innerHTML = html; banner.style.opacity = '1'; bannerTimer = 2.2; }
  function fire() {
    if (fireCooldown > 0 || shots.length >= (twin ? 6 : 3)) return;
    fireCooldown = .18; shotsFired++; Audio.sfx('laser');
    for (const off of twin ? [-.22, .68] : [0]) {
      const mesh = new THREE.Mesh(boltGeo, boltMat);
      mesh.position.set(fighter.position.x + off, .45, fighter.position.z - .5);
      scene.add(mesh); shots.push({ mesh });
    }
  }
  function enemyBolt(from, vx, speedBonus = 0) {
    const mesh = new THREE.Mesh(boltGeo, enemyBoltMat); mesh.position.copy(from); mesh.position.y = .45; scene.add(mesh);
    enemyShots.push({ mesh, vx, speed: speedBonus });
  }
  function hurt() {
    if (invulnerable > 0) return;
    if (twin) { twin = false; wingman.visible = false; invulnerable = 1.6; fx.explosion(fighter.position, 0xffe23f, .6); Audio.sfx('hit'); return; }
    lives--; invulnerable = 2; fx.explosion(fighter.position, 0xc48b9f, .8); Audio.sfx('die');
    hudLine();
    if (lives <= 0) { state = 'over'; ctx.gameOver(score); }
  }
  function capture(drone) {
    if (captured || !drone?.alive || state !== 'playing') return false;
    if (lives <= 1) { hurt(); return false; }
    lives--; captured = true; twin = false; wingman.visible = false; invulnerable = 2;
    Audio.sfx('capture'); fx.ring(fighter.position, 0x8fb3d9, 1.3);
    hudLine(); ctx.achieve('swarm-strike:captured');
    const captive = new THREE.Group(); captive.position.set(0, .05, .62); drone.mesh.add(captive); drone.captive = captive;
    const token = waveToken;
    model('ship_b', { height: .36 }).then(fig => {
      if (disposed || token !== waveToken || !drone.alive || !captured) return;
      fig.traverse(o => { o.userData.sharedAsset = true; }); captive.add(fig);
    }).catch(() => {});
    return true;
  }
  function update(dt) {
    if (state !== 'playing') return;
    dt = Math.min(dt, .05); elapsed += dt; fireCooldown -= dt; enemyCooldown -= dt; invulnerable -= dt; diveTimer -= dt;
    for (const a of lionAnims) a.update(dt);
    if (bannerTimer > 0) { bannerTimer -= dt; if (bannerTimer <= 0) banner.style.opacity = '0'; }
    for (let i = 0; i < starCount; i++) {
      starPos[i * 3 + 2] += dt * 4.5;
      if (starPos[i * 3 + 2] > 11) starPos[i * 3 + 2] = -15;
    }
    starGeo.attributes.position.needsUpdate = true;
    debrisState.forEach((d, i) => {
      d.z += dt * 2.2; d.r += dt * d.spin;
      if (d.z > 12) d.z = -22;
      dummy.position.set(d.x, d.y, d.z); dummy.rotation.set(d.r, d.r * .7, 0); dummy.scale.setScalar(d.s); dummy.updateMatrix();
      debris.setMatrixAt(i, dummy.matrix);
    });
    debris.instanceMatrix.needsUpdate = true;
    planet.rotation.y += dt * .03;
    nebulae.forEach((n, i) => { n.material.opacity = .45 + Math.sin(elapsed * .4 + i) * .1; });

    const ax = Input.axis().x;
    fighter.position.x = clamp(fighter.position.x + ax * dt * 6.8, -6.3, twin ? 5.6 : 6.3);
    fighter.rotation.z = -ax * .28;
    wingman.visible = twin;
    fighterShield.visible = invulnerable > 0;
    fighter.visible = invulnerable <= 0 || Math.floor(elapsed * 12) % 2 === 0;
    if (Input.down('fire') || Input.pointer.clicked) fire();

    const sector = sectorOf(level), kind = stageKind(level);
    formationX = Math.sin(elapsed * 1.1) * 1.25;
    const alive = drones.filter(d => d.alive);
    const inFormation = alive.filter(d => d.entryT >= 1 && d.diving <= 0 && !d.boss);
    if (diveTimer <= 0 && inFormation.length) {
      const diver = (!captured && inFormation.find(d => d.captor)) || inFormation[Math.floor(Math.random() * inFormation.length)];
      diver.diving = 3.2; diver.diveX = diver.mesh.position.x; diver.divePhase = 0;
      diveTimer = kind === 'challenge' ? .6 : Math.max(.85, 2.2 - level * .08);
      Audio.sfx('dive');
    }
    const zigzag = sector.species === 'wraith' ? 3.4 : sector.species === 'mantis' ? 2.8 : 2.2;
    for (const d of alive) {
      if (d.flash > 0) {
        d.flash -= dt;
        d.mesh.userData.bodyMat.emissiveIntensity = d.flash > 0 ? 1.2 : .12;
      }
      if (d.boss) {
        // The queen descends, then sweeps and fires volleys while escorts hold formation.
        d.mesh.position.z = Math.min(d.z, d.mesh.position.z + dt * 2.2);
        d.mesh.position.x = Math.sin(elapsed * .7) * 4.2;
        d.mesh.position.y = .9 + Math.sin(elapsed * 2) * .12;
        d.mesh.rotation.z = -Math.cos(elapsed * .7) * .18;
        d.mesh.userData.wings.forEach((w, wi) => { w.rotation.y = (wi ? 1 : -1) * Math.sin(elapsed * 9) * .25; });
        d.mesh.userData.bar.scale.x = Math.max(.001, d.hp / d.maxHp);
        d.volley -= dt;
        if (d.volley <= 0 && d.mesh.position.z >= d.z - .01) {
          const spread = d.hp / d.maxHp < .5 ? [-2.4, -1.2, 0, 1.2, 2.4] : [-1.6, 0, 1.6];
          for (const vx of spread) enemyBolt(d.mesh.position, vx + (fighter.position.x - d.mesh.position.x) * .1, 1);
          d.volley = Math.max(.9, 1.8 - level * .03); Audio.sfx('pew', { vol: .5 });
        }
        continue;
      }
      if (d.entryT < 1) {
        d.entryT += dt * 1.15;
        if (d.entryT >= 0) {
          const t = clamp(d.entryT, 0, 1), e = t * t * (3 - 2 * t);
          const loopX = Math.sin(t * Math.PI * 2) * 2.4 * d.entrySide;
          const sx = d.entrySide * 8.5, sz = -7.5;
          d.mesh.position.x = THREE.MathUtils.lerp(sx, d.x + formationX, e) + loopX * (1 - e);
          d.mesh.position.z = THREE.MathUtils.lerp(sz, d.z, e) + Math.sin(t * Math.PI) * 3.5 * (1 - e);
          d.mesh.rotation.z = -loopX * .2;
        }
      } else if (d.diving > 0) {
        d.diving -= dt; d.divePhase += dt * 2.5;
        const swoop = Math.sin(d.divePhase * 2.3) * zigzag;
        d.mesh.position.x = d.diveX + swoop + Math.sin(d.divePhase * .9) * (fighter.position.x - d.diveX) * .42;
        d.mesh.position.z = d.z + d.divePhase * 4.4;
        d.mesh.rotation.z = -Math.cos(d.divePhase * 2.3) * .45;
        if (d.mesh.position.z > 5.2) {
          if (Math.abs(d.mesh.position.x - fighter.position.x) < .68) {
            if (d.captor && !captured) capture(d); else hurt();
          }
          d.diving = 0; d.mesh.position.z = d.z; d.mesh.rotation.z = 0;
        }
      } else {
        d.mesh.position.x = d.x + formationX;
        d.mesh.position.z = d.z;
        d.mesh.rotation.z = 0;
      }
      if (d.beam) d.beam.visible = d.diving > 0 && d.mesh.position.z > 1.2 && !captured;
      d.mesh.position.y = .56 + Math.sin(elapsed * 4 + d.x) * .06;
      if (sector.species === 'wraith') d.mesh.rotation.y = elapsed * 2 + d.x;
      d.mesh.userData.wings?.forEach((w, wi) => { w.rotation.z = (wi ? 1 : -1) * Math.sin(elapsed * (sector.species === 'hornet' ? 30 : 14) + d.x) * .22; });
    }
    if (enemyCooldown <= 0 && alive.length && kind !== 'challenge') {
      const shooters = alive.filter(d => !d.boss);
      const shooter = shooters[Math.floor(Math.random() * shooters.length)];
      if (shooter && shooter.entryT >= 1) {
        const aim = (fighter.position.x - shooter.mesh.position.x) * .12;
        const speed = sector.species === 'mantis' ? 1.6 : 0;
        if (sector.species === 'hornet') for (const vx of [-1.1, 0, 1.1]) enemyBolt(shooter.mesh.position, aim + vx, speed);
        else enemyBolt(shooter.mesh.position, aim, speed);
        Audio.sfx('pew', { vol: .35 });
      }
      enemyCooldown = Math.max(.35, 1.45 - level * .06) * (kind === 'boss' ? 1.6 : 1);
    }
    for (let i = shots.length - 1; i >= 0; i--) {
      const shot = shots[i]; shot.mesh.position.z -= dt * 13.5;
      if (shot.mesh.position.z < -9) { scene.remove(shot.mesh); shots.splice(i, 1); continue; }
      const hit = alive.find(d => d.alive && shot.mesh.position.distanceTo(d.mesh.position) < (d.boss ? 1.6 : .46));
      if (hit) {
        hit.hp--;
        if (hit.hp > 0) {
          hit.flash = .12;
          if (!hit.boss && hit.tier === 0) { hit.mesh.userData.bodyMat.color.setHex(0xff4a6a); hit.mesh.userData.bodyMat.emissive.setHex(0xff2040); }
          fx.burst(shot.mesh.position, 0xff4a6a, hit.boss ? 6 : 10, { speed: 2 }); Audio.sfx('hit');
          if (hit.boss) hudLine();
        } else {
          hit.alive = false; hit.mesh.visible = false;
          if (hit.boss) {
            score += 5000 + level * 200;
            fx.explosion(hit.mesh.position, hit.mesh.userData.baseColor, 2.2); Audio.sfx('explode'); Audio.sfx('cheer');
            showBanner(`QUEEN DOWN<br><small style="font-size:.5em">+${5000 + level * 200}</small>`);
            ctx.achieve('swarm-strike:queen');
            for (const d of drones) if (d.alive) { d.alive = false; d.mesh.visible = false; fx.burst(d.mesh.position, d.mesh.userData.baseColor, 10, { speed: 3 }); }
          } else {
            score += (hit.diving > 0 ? 2 : 1) * (100 + (3 - hit.row) * 40);
            if (kind === 'challenge') challengeHits++;
          }
          if (hit.captor) {
            if (captured) { captured = false; ctx.achieve('swarm-strike:rescue'); }
            twin = true; wingman.visible = true; ctx.achieve('swarm-strike:twin'); Audio.sfx('cheer');
          }
          fx.burst(hit.mesh.position, hit.mesh.userData.baseColor, 18, { speed: 3 }); Audio.sfx('hit'); hudLine();
          if (score >= 25000) ctx.achieve('swarm-strike:score');
        }
        scene.remove(shot.mesh); shots.splice(i, 1);
      }
    }
    for (let i = enemyShots.length - 1; i >= 0; i--) {
      const shot = enemyShots[i]; shot.mesh.position.z += dt * (4.4 + Math.min(level, 15) * .3 + (shot.speed || 0)); shot.mesh.position.x += shot.vx * dt;
      if (shot.mesh.position.z > 7) { scene.remove(shot.mesh); enemyShots.splice(i, 1); continue; }
      if (shot.mesh.position.distanceTo(fighter.position) < .48) { hurt(); scene.remove(shot.mesh); enemyShots.splice(i, 1); }
    }
    if (drones.every(d => !d.alive)) {
      if (kind === 'challenge') {
        const perfect = challengeHits >= challengeTotal;
        const bonus = challengeHits * 100 + (perfect ? 10000 : 0);
        score += bonus;
        showBanner(`${perfect ? 'PERFECT!' : `${challengeHits}/${challengeTotal} HIT`}<br><small style="font-size:.5em">BONUS +${bonus}</small>`);
      }
      level++; newWave();
    }
    playerAv.update(dt, Input.axis(), Input.down('fire'), Input.down('alt'));
    fx.update(dt, camera);
  }
  return { id, title: 'SWARM STRIKE', scene, camera,
    start() { state = 'playing'; Save.countPlay(id); ctx.achieve(`${id}:play`); newWave(); },
    update, render() {}, pause() { state = 'paused'; banner.hidden = true; }, resume() { if (state === 'paused') state = 'playing'; banner.hidden = false; },
    restart() { score = 0; lives = 3; level = 1; shotsFired = 0; twin = false; captured = false; state = 'playing'; newWave(); },
    dispose() {
      disposed = true; waveToken++; banner.remove(); playerAv.dispose(); fx.dispose(); disposeTree(scene); clearArray(drones); clearArray(shots); clearArray(enemyShots);
      boltGeo.dispose(); boltMat.dispose(); enemyBoltMat.dispose(); beamGeo.dispose(); beamMat.dispose();
      Object.values(debrisGeos).forEach(g => g.dispose()); Object.values(debrisMats).forEach(m => m.dispose());
    },
    qaCapture() { return capture(drones.find(d => d.captor && d.alive)); },
    qaStage(n) { level = n; newWave(); },
    qa() {
      const boss = drones.find(d => d.boss);
      return { id, score, lives, level, state, enemies: drones.filter(d => d.alive).length, bullets: shots.length, enemyBullets: enemyShots.length, shotsFired, twin, captured,
        captiveVisible: drones.some(d => d.captive?.children.length > 0), diving: drones.filter(d => d.alive && d.diving > 0).length,
        leadModels: drones.filter(d => d.row === 0 && d.mesh.children.some(c => c.userData.sharedAsset)).length, player: fighter.position.toArray(), elapsed,
        sector: sectorOf(level).name, species: sectorOf(level).species, stageKind: stageKind(level), bossHp: boss?.alive ? boss.hp : 0 };
    },
  };
}

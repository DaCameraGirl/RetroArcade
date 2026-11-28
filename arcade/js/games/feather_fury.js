import * as THREE from 'three';
import { Input } from '../core/input.js';
import { Audio } from '../core/audio.js';
import { Save } from '../core/save.js';
import { Fx, glowSprite } from '../core/fx.js';
import { model, pbr, disposeTree } from '../core/assets.js';

const clamp = THREE.MathUtils.clamp;

// Joust-inspired flapping knight bird aerial combat.
function buildBirdKnight(color, accent) {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshPhysicalMaterial({ color, emissive: color, emissiveIntensity: .25, roughness: .28, clearcoat: .7 });
  const wingMat = new THREE.MeshStandardMaterial({ color: accent, emissive: accent, emissiveIntensity: .3, roughness: .32 });
  const body = new THREE.Mesh(new THREE.SphereGeometry(.28, 14, 10), bodyMat);
  body.scale.set(1.1, .9, 1.3); body.position.y = .15; g.add(body);
  const head = new THREE.Mesh(new THREE.SphereGeometry(.17, 12, 8), bodyMat);
  head.position.set(0, .38, -.15); g.add(head);
  const beak = new THREE.Mesh(new THREE.ConeGeometry(.06, .18, 6), new THREE.MeshStandardMaterial({ color: 0xffb84a, roughness: .4 }));
  beak.rotation.x = Math.PI / 2; beak.position.set(0, .36, -.32); g.add(beak);
  for (const sx of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(.04, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffffff }));
    eye.position.set(sx * .09, .41, -.25); g.add(eye);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(.022, 6, 4), new THREE.MeshBasicMaterial({ color: 0x111122 }));
    pupil.position.set(sx * .09, .41, -.28); g.add(pupil);
  }
  // Helmet crest
  const crest = new THREE.Mesh(new THREE.ConeGeometry(.06, .22, 6), new THREE.MeshStandardMaterial({ color: 0xff4a6a, metalness: .6, roughness: .25 }));
  crest.position.set(0, .52, -.12); g.add(crest);
  const wings = [];
  for (const sx of [-1, 1]) {
    const w = new THREE.Mesh(new THREE.BoxGeometry(.55, .06, .32), wingMat);
    w.position.set(sx * .44, .15, .05); g.add(w); wings.push(w);
  }
  // Tail feathers
  for (let i = 0; i < 3; i++) {
    const feather = new THREE.Mesh(new THREE.BoxGeometry(.06, .03, .22), wingMat);
    feather.position.set((i - 1) * .08, .08, .32); feather.rotation.x = -.3; g.add(feather);
  }
  // Lance
  const lance = new THREE.Mesh(new THREE.CylinderGeometry(.025, .045, .85, 8), new THREE.MeshStandardMaterial({ color: 0xd4d8ef, metalness: .8, roughness: .2 }));
  lance.rotation.z = Math.PI / 2; lance.position.set(.55, .12, -.08); g.add(lance);
  g.userData.wings = wings;
  return g;
}

function buildPlatform(w, color) {
  const g = new THREE.Group();
  const top = new THREE.Mesh(new THREE.BoxGeometry(w, .14, 1.4), new THREE.MeshStandardMaterial({ color, metalness: .4, roughness: .28 }));
  g.add(top);
  const trim = new THREE.Mesh(new THREE.BoxGeometry(w + .1, .04, 1.5), new THREE.MeshBasicMaterial({ color: 0xffe478, toneMapped: false }));
  trim.position.y = .08; g.add(trim);
  return g;
}

export function createFeatherFury(ctx) {
  const id = 'feather-fury';
  const scene = new THREE.Scene(); scene.background = new THREE.Color('#0a0620'); scene.fog = new THREE.Fog('#0a0620', 18, 42);
  scene.add(new THREE.HemisphereLight(0xb8c8ff, 0x1e0c38, 2.3));
  const sun = new THREE.DirectionalLight(0xffd4b8, 2); sun.position.set(-5, 10, 6); scene.add(sun);
  const camera = new THREE.PerspectiveCamera(52, innerWidth / innerHeight, .1, 70);
  camera.position.set(0, 7.8, 15.5); camera.lookAt(0, 1.5, 0);

  // Volcanic sky backdrop with lava pool floor.
  const lavaFloor = new THREE.Mesh(new THREE.BoxGeometry(16, .15, 14), new THREE.MeshPhysicalMaterial({ color: 0xdd4820, emissive: 0x881808, emissiveIntensity: .65, roughness: .32 }));
  lavaFloor.position.y = -2.1; scene.add(lavaFloor);
  for (const [lx, lz] of [[-4, -3], [3, -5], [0, 2], [-5, 4], [5, 1]]) {
    const bubble = glowSprite('#ff6830', 2.8, .2); bubble.position.set(lx, -1.8, lz); scene.add(bubble);
  }
  const stars = new Float32Array(600 * 3);
  for (let i = 0; i < stars.length; i += 3) { stars[i] = Math.random() * 32 - 16; stars[i + 1] = Math.random() * 12 + 2; stars[i + 2] = Math.random() * 28 - 14; }
  const starGeo = new THREE.BufferGeometry(); starGeo.setAttribute('position', new THREE.BufferAttribute(stars, 3));
  scene.add(new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xc2d8ff, size: .06 })));

  const fx = new Fx(scene, ctx.renderer.preset.particles, 650);

  // Player bird-knight
  const hero = buildBirdKnight(0x62c8ff, 0x3fa8ff);
  hero.position.set(-4, 2, 0); scene.add(hero);
  const heroGlow = glowSprite('#62c8ff', 1, .3); heroGlow.position.y = .15; hero.add(heroGlow);

  // Floating stone platforms for jousting.
  const platMeshes = [];
  const platData = [
    { x: -4, y: .4, w: 3.2 }, { x: 3.5, y: .4, w: 3 },
    { x: 0, y: 2.6, w: 2.8 }, { x: -3, y: 4.4, w: 2.4 },
    { x: 4, y: 4.2, w: 2.6 }, { x: 0, y: -1.2, w: 4 },
  ];
  for (const p of platData) {
    const mesh = buildPlatform(p.w, 0x5a4878);
    mesh.position.set(p.x, p.y, 0); scene.add(mesh); platMeshes.push({ mesh, ...p });
  }

  // Enemies (rival bird-knights)
  const enemyColors = [
    [0xff5478, 0xff3858], [0xc658ff, 0xaa38e8], [0xff9848, 0xdd7828],
    [0x58ff78, 0x38d858], [0xffe458, 0xddc238],
  ];
  let enemies = [], eggs = [];
  let score = 0, lives = 3, level = 1, state = 'ready', elapsed = 0, invuln = 0, shotsFired = 0, eggsCollected = 0;
  let vy = 0, hx = -4, hy = 2, flapCooldown = 0, disposed = false;

  function hud() { ctx.hud({ score, hi: Save.hi(id), level: `WAVE ${level}`, lives: '♥'.repeat(Math.max(0, lives)), title: 'FEATHER FURY' }); }
  function spawnEnemy() {
    const [c, a] = enemyColors[enemies.length % enemyColors.length];
    const mesh = buildBirdKnight(c, a);
    const side = Math.random() < .5 ? -1 : 1;
    const y = 1 + Math.random() * 3.5;
    mesh.position.set(side * 7.2, y, 0);
    mesh.scale.x = -side;
    scene.add(mesh);
    enemies.push({ mesh, vx: -side * (1.6 + level * .18 + Math.random() * .5), vy: 0, flapTimer: .4 + Math.random() * .8, alive: true });
  }
  function spawnEgg(x, y) {
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(.15, 10, 8), new THREE.MeshPhysicalMaterial({ color: 0xf8f0d2, roughness: .3, clearcoat: 1 }));
    mesh.position.set(x, y, 0); scene.add(mesh);
    eggs.push({ mesh, vy: -1.5, timer: 6 });
  }
  function build() {
    for (const e of enemies) scene.remove(e.mesh); enemies = [];
    for (const e of eggs) scene.remove(e.mesh); eggs = [];
    const count = Math.min(8, 3 + level);
    for (let i = 0; i < count; i++) setTimeout(() => { if (state === 'playing') spawnEnemy(); }, i * 800);
    hud(); Audio.sfx('levelup');
  }
  function onPlatform(px, py) {
    for (const p of platData) {
      if (Math.abs(px - p.x) < p.w / 2 + .15 && py >= p.y - .1 && py <= p.y + .28) return p;
    }
    return null;
  }
  function hurt() {
    if (invuln > 0) return;
    lives--; invuln = 2; Audio.sfx('die'); fx.explosion(hero.position, 0x62c8ff, .7);
    hx = -4; hy = 2; vy = 0; hud();
    if (lives <= 0) { state = 'over'; ctx.gameOver(score); }
  }
  function update(dt) {
    if (state !== 'playing') return;
    dt = Math.min(dt, .05); elapsed += dt; flapCooldown -= dt; invuln -= dt;

    // Player movement
    const ax = Input.axis().x;
    hx = clamp(hx + ax * dt * 5.5, -6.8, 6.8);
    if (Input.pressed('fire') || Input.pressed('up')) {
      vy = 4.8; flapCooldown = .12; shotsFired++; Audio.sfx('jump');
    }
    vy -= dt * 11; // gravity
    hy += vy * dt;
    // Platform collision (land on top)
    if (vy <= 0) {
      const plat = onPlatform(hx, hy);
      if (plat && hy >= plat.y - .08) { hy = plat.y + .22; vy = 0; }
    }
    if (hy < -1.8) hurt();
    if (hy > 6.5) { hy = 6.5; vy = Math.min(0, vy); }

    hero.position.set(hx, hy, 0);
    hero.rotation.z = clamp(vy * .08, -.45, .45);
    hero.scale.x = ax < -.1 ? -1 : ax > .1 ? 1 : hero.scale.x;
    hero.visible = invuln <= 0 || Math.floor(elapsed * 12) % 2 === 0;
    // Wing flap animation
    hero.userData.wings.forEach((w, i) => {
      w.rotation.z = (i ? 1 : -1) * Math.sin(elapsed * 12) * (vy > 1 ? .55 : .18);
    });

    // Enemy AI
    for (const e of enemies) {
      if (!e.alive) continue;
      e.flapTimer -= dt;
      if (e.flapTimer <= 0) { e.vy = 3.2 + Math.random() * 1.5; e.flapTimer = .6 + Math.random() * .8; }
      e.vy -= dt * 8;
      e.mesh.position.x += e.vx * dt;
      e.mesh.position.y += e.vy * dt;
      // Wrap horizontally
      if (e.mesh.position.x > 7.5) e.mesh.position.x = -7.5;
      if (e.mesh.position.x < -7.5) e.mesh.position.x = 7.5;
      // Platform collision for enemies
      if (e.vy <= 0) {
        const plat = onPlatform(e.mesh.position.x, e.mesh.position.y);
        if (plat && e.mesh.position.y >= plat.y - .08) { e.mesh.position.y = plat.y + .22; e.vy = 0; }
      }
      if (e.mesh.position.y < -1.6) { e.mesh.position.y = -1.6; e.vy = 3.5; }
      if (e.mesh.position.y > 6.2) { e.mesh.position.y = 6.2; e.vy = Math.min(0, e.vy); }
      e.mesh.rotation.z = clamp(e.vy * .06, -.35, .35);
      e.mesh.scale.x = e.vx > 0 ? -1 : 1;
      e.mesh.userData.wings?.forEach((w, i) => {
        w.rotation.z = (i ? 1 : -1) * Math.sin(elapsed * 10 + e.mesh.position.x) * (e.vy > 1 ? .5 : .15);
      });

      // Joust collision: player above = kill, player below = hurt
      const dx = Math.abs(hx - e.mesh.position.x), dy = hy - e.mesh.position.y;
      if (dx < .55 && Math.abs(dy) < .55) {
        if (dy > .15) {
          // Player wins joust
          e.alive = false; e.mesh.visible = false;
          score += 150 + level * 25;
          Audio.sfx('hit'); fx.burst(e.mesh.position, e.mesh.children[0]?.material?.color || 0xff5478, 18);
          spawnEgg(e.mesh.position.x, e.mesh.position.y);
          vy = 3.5; // bounce up after kill
          ctx.hud({ score });
          if (score >= 15000) ctx.achieve(`${id}:score`);
        } else if (dy < -.15) {
          hurt();
        } else {
          // Same height: both bounce
          e.vx *= -1; vy = 2; e.vy = 2;
          fx.burst(hero.position, 0xffe478, 8);
        }
      }
    }

    // Eggs (collect for bonus)
    for (let i = eggs.length - 1; i >= 0; i--) {
      const egg = eggs[i]; egg.vy -= dt * 5; egg.mesh.position.y += egg.vy * dt; egg.timer -= dt;
      egg.mesh.rotation.z += dt * 3;
      const plat = onPlatform(egg.mesh.position.x, egg.mesh.position.y);
      if (plat && egg.vy <= 0 && egg.mesh.position.y >= plat.y - .08) { egg.mesh.position.y = plat.y + .18; egg.vy = 0; }
      if (egg.mesh.position.y < -1.8 || egg.timer <= 0) { scene.remove(egg.mesh); eggs.splice(i, 1); continue; }
      if (Math.abs(hx - egg.mesh.position.x) < .4 && Math.abs(hy - egg.mesh.position.y) < .4) {
        score += 250; eggsCollected++; Audio.sfx('pickup'); fx.burst(egg.mesh.position, 0xffe478, 12);
        if (eggsCollected >= 10) ctx.achieve(`${id}:egg`);
        scene.remove(egg.mesh); eggs.splice(i, 1); ctx.hud({ score });
      }
    }

    // Lava floor bubbles animation
    lavaFloor.material.emissiveIntensity = .65 + Math.sin(elapsed * 3) * .12;

    if (enemies.every(e => !e.alive) && eggs.length === 0) { level++; build(); }
    fx.update(dt, camera);
  }
  return { id, title: 'FEATHER FURY', scene, camera,
    start() { state = 'playing'; Save.countPlay(id); ctx.achieve(`${id}:play`); build(); },
    update, render() {}, pause() { state = 'paused'; }, resume() { if (state === 'paused') state = 'playing'; },
    restart() { score = 0; lives = 3; level = 1; elapsed = 0; shotsFired = 0; eggsCollected = 0; hx = -4; hy = 2; vy = 0; state = 'playing'; build(); },
    dispose() { disposed = true; fx.dispose(); disposeTree(scene); },
    qa() { return { id, score, lives, level, state, enemies: enemies.filter(e => e.alive).length, eggs: eggs.length, shotsFired, bullets: 0, player: hero.position.toArray(), elapsed }; },
  };
}

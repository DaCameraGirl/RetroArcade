import * as THREE from 'three';
import { Input } from '../core/input.js';
import { Audio } from '../core/audio.js';
import { Save } from '../core/save.js';
import { Fx, glowSprite } from '../core/fx.js';
import { canvasTexture, model, disposeTree } from '../core/assets.js';
import { attachArcadePlayerAvatar } from '../lobby/avatar.js';

export function createRockDrift(ctx) {
  const id = 'rock-drift';
  const scene = new THREE.Scene(); scene.background = new THREE.Color('#091022');
  scene.fog = new THREE.Fog('#091022', 24, 52);
  scene.add(new THREE.HemisphereLight(0x9cb8f0, 0x152a4e, 2.3));
  const sun = new THREE.DirectionalLight(0xeef4ff, 2.1); sun.position.set(-5, 9, 7); scene.add(sun);
  const camera = new THREE.PerspectiveCamera(52, innerWidth / innerHeight, .1, 80);
  camera.position.set(0, 11.4, 13.8); camera.lookAt(0, 0, 0);
  const playerAv = attachArcadePlayerAvatar(scene, Save.settings.avatar, { name: 'Rock Drift player', position: [-8.2, -0.5, 6.8], rotationY: Math.PI - 0.55, scale: 1.5, grip: 'blaster' });

  // Deep-space nebula backdrop & glowing wrap arena frame (no solid table floor).
  const stars = new Float32Array(1400 * 3);
  for (let i = 0; i < stars.length; i += 3) { stars[i] = Math.random() * 44 - 22; stars[i + 1] = Math.random() * 14 - 7; stars[i + 2] = Math.random() * 44 - 22; }
  const starGeo = new THREE.BufferGeometry(); starGeo.setAttribute('position', new THREE.BufferAttribute(stars, 3));
  scene.add(new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xbde0ff, size: .065 })));
  const gasBands = canvasTexture(512, 256, (g, width, height) => {
    const tones = ['#233966', '#33528c', '#4a78c2', '#192a4d', '#8fb3d9'];
    for (let row = 0; row < height; row++) {
      g.fillStyle = tones[Math.floor(row / 12 + Math.sin(row / 14)) % tones.length];
      g.fillRect(0, row, width, 1);
    }
    for (let n = 0; n < 200; n++) {
      const y = n * 53 % height;
      g.fillStyle = n % 2 ? '#e2e8f01a' : '#0d132424';
      g.fillRect(n * 137 % width, y, 105, 2);
    }
  });
  const gasGiant = new THREE.Mesh(new THREE.SphereGeometry(4.3, 48, 36),
    new THREE.MeshStandardMaterial({ map: gasBands, roughness: .85 }));
  gasGiant.position.set(-8.3, -.7, -15.4); scene.add(gasGiant);
  const rings = new THREE.Mesh(new THREE.RingGeometry(4.65, 6.1, 65),
    new THREE.MeshStandardMaterial({ color: 0xd7b77a, side: THREE.DoubleSide, transparent: true, opacity: .44, roughness: .82 }));
  rings.rotation.x = Math.PI / 2.7; rings.rotation.z = .24; gasGiant.add(rings);
  const boundMat = new THREE.MeshStandardMaterial({ color: 0x4a78c2, transparent: true, opacity: .48, roughness: .54 });
  const framePts = [[-6.9, -6.9], [6.9, -6.9], [6.9, 6.9], [-6.9, 6.9], [-6.9, -6.9]];
  for (let i = 0; i < 4; i++) {
    const [x1, z1] = framePts[i], [x2, z2] = framePts[i + 1];
    const bar = new THREE.Mesh(new THREE.BoxGeometry(Math.abs(x2 - x1) || .06, .05, Math.abs(z2 - z1) || .06), boundMat);
    bar.position.set((x1 + x2) / 2, 0, (z1 + z2) / 2); scene.add(bar);
  }

  const fx = new Fx(scene, ctx.renderer.preset.particles, 650);
  const ship = new THREE.Group(); ship.position.set(0, .35, 0); scene.add(ship);
  const hull = new THREE.Mesh(new THREE.ConeGeometry(.34, .85, 5), new THREE.MeshStandardMaterial({ color: 0xd7b77a, metalness: .65, roughness: .22 }));
  hull.rotation.x = -Math.PI / 2; ship.add(hull);
  const flame = new THREE.Mesh(new THREE.ConeGeometry(.16, .56, 8), new THREE.MeshBasicMaterial({ color: 0x8fb3d9, toneMapped: false }));
  flame.rotation.x = Math.PI / 2; flame.position.z = .55; flame.visible = false; ship.add(flame);
  const shipShield = new THREE.Mesh(new THREE.SphereGeometry(.65, 14, 10), new THREE.MeshBasicMaterial({ color: 0x4a78c2, transparent: true, opacity: .38, wireframe: true }));
  shipShield.visible = false; ship.add(shipShield);
  let disposed = false;
  model('ship_a', { height: .62 }).then(fig => {
    if (disposed) return; fig.traverse(o => { o.userData.sharedAsset = true; });
    fig.position.y = -.3; ship.add(fig); hull.visible = false;
  }).catch(() => {});

  const boltGeo = new THREE.SphereGeometry(.11, 8, 6), boltMat = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
  const enemyBoltMat = new THREE.MeshBasicMaterial({ color: 0xff627a, toneMapped: false });
  let rocks = [], bullets = [], enemyBolts = [];
  let score = 0, lives = 3, level = 1, state = 'ready', elapsed = 0, shotTimer = 0, invincible = 0, saucerTimer = 2, shotsFired = 0, saucerShotsFired = 0;
  let vx = 0, vz = 0, facing = 0;

  function addRock(x, z, tier = 3) {
    const size = tier === 3 ? .75 : tier === 2 ? .48 : .28;
    const mesh = new THREE.Group(); mesh.position.set(x, .35, z); scene.add(mesh);
    const fallback = new THREE.Mesh(new THREE.DodecahedronGeometry(size, 1), new THREE.MeshStandardMaterial({ color: 0x8e867c, roughness: .8 }));
    mesh.add(fallback);
    const speed = (1.1 + (4 - tier) * .55 + level * .15);
    const ang = Math.random() * Math.PI * 2;
    const item = { mesh, tier, size, vx: Math.cos(ang) * speed, vz: Math.sin(ang) * speed, rx: (Math.random() - .5) * 2, ry: (Math.random() - .5) * 2, saucer: false };
    rocks.push(item);
    model('asteroid', { height: size * 2.1 }).then(fig => {
      if (disposed || !rocks.includes(item)) return;
      fig.traverse(o => { o.userData.sharedAsset = true; });
      fig.position.y = -size; mesh.add(fig); fallback.visible = false;
    }).catch(() => {});
    return item;
  }
  function spawnSaucer() {
    const mesh = new THREE.Group(); mesh.position.set(-6.4, .45, -3.5); scene.add(mesh);
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(.32, .45, .14, 14), new THREE.MeshStandardMaterial({ color: 0x4a78c2, emissive: 0x152a4e, metalness: .72, roughness: .24 }));
    mesh.add(disc);
    mesh.add(glowSprite('#d7b77a', 1.2, .45));
    const item = { mesh, tier: 2, size: .45, vx: 2.3 + level * .2, vz: 0, rx: 0, ry: 2.5, saucer: true };
    rocks.push(item);
    model('ship_b', { height: .48 }).then(fig => {
      if (disposed || !rocks.includes(item)) return;
      fig.traverse(o => { o.userData.sharedAsset = true; });
      fig.position.y = -.2; mesh.add(fig); disc.visible = false;
    }).catch(() => {});
  }
  function buildLevel() {
    for (const r of rocks) scene.remove(r.mesh); rocks = [];
    for (const b of bullets) scene.remove(b.mesh); bullets = [];
    for (const b of enemyBolts) scene.remove(b.mesh); enemyBolts = [];
    ship.position.set(0, .35, 0); vx = vz = 0; facing = 0; saucerTimer = 1.8;
    const count = 4 + Math.min(5, level);
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2;
      addRock(Math.cos(a) * 4.8, Math.sin(a) * 4.8, 3);
    }
    spawnSaucer();
    ctx.hud({ score, hi: Save.hi(id), level: `SECTOR ${level}`, lives: '♥'.repeat(lives), title: 'ROCK DRIFT' });
  }
  function hurt() {
    if (invincible > 0) return;
    lives--; invincible = 2; Audio.sfx('die'); fx.explosion(ship.position, 0xffb43f, .75);
    ship.position.set(0, .35, 0); vx = vz = 0;
    ctx.hud({ lives: '♥'.repeat(Math.max(0, lives)) });
    if (lives <= 0) { state = 'over'; ctx.gameOver(score); }
  }
  function wrap(obj) {
    if (obj.position.x > 6.9) obj.position.x = -6.9; if (obj.position.x < -6.9) obj.position.x = 6.9;
    if (obj.position.z > 6.9) obj.position.z = -6.9; if (obj.position.z < -6.9) obj.position.z = 6.9;
  }
  function update(dt) {
    if (state !== 'playing') return;
    dt = Math.min(dt, .05); elapsed += dt; shotTimer -= dt; invincible -= dt; saucerTimer -= dt;
    const a = Input.axis();
    facing -= a.x * dt * 3.8;
    const thrusting = a.y > .15;
    if (thrusting) {
      vx += Math.sin(facing) * 9.5 * dt; vz -= Math.cos(facing) * 9.5 * dt;
      if (Math.random() < .4) fx.trail(ship.position, 0xffa838, .22, .25);
    }
    flame.visible = thrusting;
    if (thrusting) flame.scale.set(1, .8 + Math.sin(elapsed * 45) * .35, 1);
    vx *= .99; vz *= .99;
    ship.rotation.y = facing;
    ship.position.x += vx * dt; ship.position.z += vz * dt; wrap(ship);
    shipShield.visible = invincible > 0;
    if (shipShield.visible) shipShield.rotation.y += dt * 3;
    ship.visible = invincible <= 0 || Math.floor(elapsed * 14) % 2 === 0;
    if (Input.pressed('alt')) {
      fx.ring(ship.position, 0x4a78c2, 1.4);
      ship.position.set(Math.random() * 10 - 5, .35, Math.random() * 10 - 5);
      vx = vz = 0;
      invincible = Math.max(invincible, 1.0);
      Audio.sfx('whoosh'); fx.ring(ship.position, 0xd7b77a, 1.4);
    }
    if (Input.down('fire') && shotTimer <= 0) {
      shotTimer = .17; shotsFired++;
      const m = new THREE.Mesh(boltGeo, boltMat); m.position.copy(ship.position); scene.add(m);
      bullets.push({ mesh: m, dx: Math.sin(facing), dz: -Math.cos(facing), life: 1.4 });
      Audio.sfx('pew');
    }
    for (let i = bullets.length - 1; i >= 0; i--) {
      const b = bullets[i]; b.mesh.position.x += b.dx * 11 * dt; b.mesh.position.z += b.dz * 11 * dt; b.life -= dt;
      wrap(b.mesh);
      if (b.life <= 0) { scene.remove(b.mesh); bullets.splice(i, 1); continue; }
      for (let j = rocks.length - 1; j >= 0; j--) {
        const r = rocks[j];
        if (b.mesh.position.distanceTo(r.mesh.position) < r.size + .18) {
          const p = r.mesh.position.clone(), tier = r.tier, saucer = r.saucer;
          scene.remove(r.mesh); rocks.splice(j, 1);
          scene.remove(b.mesh); bullets.splice(i, 1);
          score += saucer ? 500 : tier === 3 ? 50 : tier === 2 ? 100 : 150;
          if (saucer) ctx.achieve('rock-drift:saucer');
          if (score >= 20000) ctx.achieve('rock-drift:score');
          fx.explosion(p, saucer ? 0xd7b77a : 0x8fb3d9, tier * .22); Audio.sfx('explode'); ctx.hud({ score });
          if (!saucer && tier > 1) { addRock(p.x + .25, p.z, tier - 1); addRock(p.x - .25, p.z, tier - 1); }
          break;
        }
      }
    }
    const saucer = rocks.find(r => r.saucer);
    if (saucer && saucerTimer <= 0) {
      const dx = ship.position.x - saucer.mesh.position.x, dz = ship.position.z - saucer.mesh.position.z, len = Math.hypot(dx, dz) || 1;
      const m = new THREE.Mesh(boltGeo, enemyBoltMat); m.position.copy(saucer.mesh.position); scene.add(m);
      enemyBolts.push({ mesh: m, dx: dx / len, dz: dz / len, life: 2.8 });
      saucerShotsFired++; saucerTimer = Math.max(.85, 2.4 - level * .12); Audio.sfx('pew', { vol: .4 });
    }
    for (let i = enemyBolts.length - 1; i >= 0; i--) {
      const b = enemyBolts[i]; b.mesh.position.x += b.dx * dt * 4.8; b.mesh.position.z += b.dz * dt * 4.8; b.life -= dt;
      if (b.mesh.position.distanceTo(ship.position) < .44) { hurt(); b.life = 0; }
      if (b.life <= 0 || Math.abs(b.mesh.position.x) > 7 || Math.abs(b.mesh.position.z) > 7) { scene.remove(b.mesh); enemyBolts.splice(i, 1); }
    }
    for (const r of rocks) {
      r.mesh.position.x += r.vx * dt; r.mesh.position.z += r.vz * dt;
      if (r.saucer) r.mesh.position.z = -3.5 + Math.sin(elapsed * 1.8) * .6;
      r.mesh.rotation.x += r.rx * dt; r.mesh.rotation.y += r.ry * dt;
      wrap(r.mesh);
      if (r.mesh.position.distanceTo(ship.position) < r.size + .3) hurt();
    }
    if (!rocks.some(r => !r.saucer)) { level++; Audio.sfx('levelup'); buildLevel(); }
    playerAv.update(dt, Input.axis(), Input.down('fire'), Input.down('alt'));
    fx.update(dt, camera);
  }
  return { id, title: 'ROCK DRIFT', scene, camera,
    start() { state = 'playing'; Save.countPlay(id); ctx.achieve(`${id}:play`); buildLevel(); },
    update, render() {}, pause() { state = 'paused'; }, resume() { if (state === 'paused') state = 'playing'; },
    restart() { score = 0; lives = 3; level = 1; elapsed = 0; shotsFired = saucerShotsFired = 0; state = 'playing'; buildLevel(); },
    dispose() { disposed = true; playerAv.dispose(); fx.dispose(); disposeTree(scene); boltGeo.dispose(); boltMat.dispose(); enemyBoltMat.dispose(); },
    qa() { return { id, score, lives, level, state, enemies: rocks.length, bullets: bullets.length, enemyBolts: enemyBolts.length, shotsFired, saucers: rocks.filter(r => r.saucer).length, saucerShotsFired, player: ship.position.toArray(), elapsed }; },
  };
}

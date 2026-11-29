import * as THREE from 'three';
import { Input } from '../core/input.js';
import { Audio } from '../core/audio.js';
import { Save } from '../core/save.js';
import { Fx, glowSprite } from '../core/fx.js';
import { model, pbr, disposeTree, Animator } from '../core/assets.js';

const clamp = THREE.MathUtils.clamp;
const BASE_Y = [.25, 1.72, 3.19, 4.66, 6.13];
const SLOPES = [.032, -.042, .042, -.042, 0];

function floorY(f, x) {
  return BASE_Y[f] + x * SLOPES[f];
}

export function createGirderGauntlet(ctx) {
  const id = 'girder-gauntlet';
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#09071a');
  scene.fog = new THREE.Fog('#09071a', 18, 42);
  scene.add(new THREE.HemisphereLight(0xc2c8ef, 0x2a1426, 2.2));
  const key = new THREE.DirectionalLight(0xffcb8c, 2.2); key.position.set(-5, 12, 8); scene.add(key);

  const camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, .1, 70);
  camera.position.set(0, 7.6, 15.2); camera.lookAt(0, 3.1, 0);

  const back = new THREE.Mesh(new THREE.BoxGeometry(15.5, 9.8, .2), pbr('bricks', { repeat: 3, color: 0x4b2f58 }));
  back.position.set(0, 4.3, -3.2); scene.add(back);
  // Glowing foundry furnace vents in the background wall
  for (const fxPos of [[-4.5, 2.2], [0, 5.2], [4.5, 2.2]]) {
    const vent = new THREE.Mesh(new THREE.BoxGeometry(1.5, .9, .1), new THREE.MeshBasicMaterial({ color: 0xff6b28, transparent: true, opacity: .45 }));
    vent.position.set(fxPos[0], fxPos[1], -3.05); scene.add(vent);
    const vg = glowSprite('#ff6b28', 2.4, .22); vg.position.set(fxPos[0], fxPos[1], -2.8); scene.add(vg);
  }
  const ground = new THREE.Mesh(new THREE.BoxGeometry(16, .3, 8), pbr('asphalt', { repeat: 4, color: 0x38364a }));
  ground.position.set(0, -.17, 0); scene.add(ground);
  const hazardTrim = new THREE.Mesh(new THREE.BoxGeometry(15.2, .04, .25), new THREE.MeshBasicMaterial({ color: 0xffc838 }));
  hazardTrim.position.set(0, .01, 3.6); scene.add(hazardTrim);
  const fx = new Fx(scene, ctx.renderer.preset.particles, 650);

  // Sloped magenta/pink steel truss girders (reference: 02-Donkey-Kong-3D).
  const girderMat = new THREE.MeshStandardMaterial({ color: 0xde2e80, emissive: 0x52082a, emissiveIntensity: .35, metalness: .62, roughness: .28 });
  const edgeMat = new THREE.MeshStandardMaterial({ color: 0xff6bb5, emissive: 0x61133a, emissiveIntensity: .35, metalness: .5, roughness: .3 });
  const ladderMat = new THREE.MeshStandardMaterial({ color: 0x45e8ff, emissive: 0x0b5878, emissiveIntensity: .5, metalness: .65, roughness: .24 });
  for (let i = 0; i < BASE_Y.length; i++) {
    const grp = new THREE.Group();
    grp.position.set(0, BASE_Y[i], 0);
    grp.rotation.z = Math.atan(SLOPES[i]);
    const w = i === 4 ? 12.6 : 13.4;
    const topDeck = new THREE.Mesh(new THREE.BoxGeometry(w, .14, 1.5), girderMat); topDeck.position.y = -.07; grp.add(topDeck);
    const botDeck = new THREE.Mesh(new THREE.BoxGeometry(w, .1, 1.5), girderMat); botDeck.position.y = -.46; grp.add(botDeck);
    for (const z of [-.75, .75]) {
      const trim = new THREE.Mesh(new THREE.BoxGeometry(w + .1, .08, .08), edgeMat); trim.position.set(0, -.04, z); grp.add(trim);
    }
    for (let x = -w / 2 + .6; x < w / 2 - .3; x += 1.05) {
      const brace = new THREE.Mesh(new THREE.BoxGeometry(.09, .48, .12), edgeMat);
      brace.position.set(x, -.27, .71); brace.rotation.z = (Math.round(x * 10) % 2 ? 1 : -1) * .55; grp.add(brace);
    }
    scene.add(grp);
  }

  // Cyan steel ladders connecting sloped floors.
  const ladders = [];
  const ladderXs = [-4.6, 4.6, -4.6, 4.2];
  for (let i = 0; i < BASE_Y.length - 1; i++) {
    const x = ladderXs[i], bottom = floorY(i, x), top = floorY(i + 1, x), h = top - bottom;
    const group = new THREE.Group(); group.position.set(x, 0, .74); scene.add(group);
    for (const side of [-.34, .34]) {
      const rail = new THREE.Mesh(new THREE.CylinderGeometry(.055, .055, h, 8), ladderMat);
      rail.position.set(side, (top + bottom) / 2, 0); group.add(rail);
    }
    for (let y = bottom + .22; y < top - .05; y += .29) {
      const rung = new THREE.Mesh(new THREE.CylinderGeometry(.04, .04, .7, 8), ladderMat);
      rung.rotation.z = Math.PI / 2; rung.position.y = y; group.add(rung);
    }
    ladders.push({ x, bottom, top, floor: i });
  }

  // Flaming OIL drum at bottom left.
  const oilDrum = new THREE.Mesh(new THREE.CylinderGeometry(.38, .38, .85, 16), new THREE.MeshStandardMaterial({ color: 0x2266dd, metalness: .6, roughness: .3 }));
  oilDrum.position.set(-5.9, floorY(0, -5.9) + .42, .25); scene.add(oilDrum);
  const oilFlame = glowSprite('#ff7828', 1.2, .75); oilFlame.position.set(-5.9, floorY(0, -5.9) + 1.02, .25); scene.add(oilFlame);

  for (const x of [-6.4, 6.4]) for (let y = .6; y < 7; y += 1.6) {
    const light = glowSprite('#ff68b8', 1.3, .28); light.position.set(x, y, -1.8); scene.add(light);
  }

  // Top boss Mech throwing barrels + barrel stack.
  const boss = new THREE.Group(); boss.position.set(5.1, BASE_Y[4], .1); boss.rotation.y = -Math.PI * .35; scene.add(boss);
  let bossAnim = null, disposed = false;
  model('mech', { height: 1.55 }).then(figure => {
    if (disposed) return; figure.traverse(o => { o.userData.sharedAsset = true; });
    boss.add(figure); bossAnim = new Animator(figure); bossAnim.play('Idle');
  }).catch(() => {});
  const barrelStack = new THREE.Mesh(new THREE.CylinderGeometry(.28, .28, .48, 12), pbr('wood', { color: 0xb87648 }));
  barrelStack.position.set(5.9, BASE_Y[4] + .24, .2); scene.add(barrelStack);

  // Player Robot.
  const player = new THREE.Group(); player.position.set(-5.1, floorY(0, -5.1), .55); scene.add(player);
  const fallback = new THREE.Mesh(new THREE.BoxGeometry(.4, .8, .35), new THREE.MeshStandardMaterial({ color: 0xffda72 })); fallback.position.y = .4; player.add(fallback);
  let playerAnim = null;
  model('robot', { height: .92 }).then(figure => {
    if (disposed) return; figure.traverse(o => { o.userData.sharedAsset = true; });
    player.add(figure); fallback.visible = false; playerAnim = new Animator(figure); playerAnim.play('Idle');
  }).catch(() => {
    model('robot_static', { height: .92 }).then(figure => { if (disposed) return; figure.traverse(o => { o.userData.sharedAsset = true; }); player.add(figure); fallback.visible = false; }).catch(() => {});
  });

  // Rescued Kitten at top left balcony.
  const rescue = new THREE.Group(); rescue.position.set(-5.4, BASE_Y[4] + .02, 0); scene.add(rescue);
  const rescueGlow = glowSprite('#84f7ff', 1.5, .4); rescueGlow.position.y = .45; rescue.add(rescueGlow);
  let catAnim = null;
  model('cat', { height: .95 }).then(figure => {
    if (disposed) return; figure.traverse(o => { o.userData.sharedAsset = true; });
    rescue.add(figure); catAnim = new Animator(figure); catAnim.play('Idle');
  }).catch(() => {
    model('cat_static', { height: .95 }).then(figure => { if (disposed) return; figure.traverse(o => { o.userData.sharedAsset = true; }); rescue.add(figure); }).catch(() => {});
  });

  const hammerPickup = new THREE.Group(); hammerPickup.position.set(-1.8, floorY(1, -1.8) + .08, .45); scene.add(hammerPickup);
  const pickupGlow = glowSprite('#ffd36b', 1.2, .55); pickupGlow.position.y = .35; hammerPickup.add(pickupGlow);
  const hammerHeld = new THREE.Group(); hammerHeld.position.set(.28, .56, .08); player.add(hammerHeld); hammerHeld.visible = false;
  function fitHammer(figure, size) {
    const bounds = new THREE.Box3().setFromObject(figure), extent = bounds.getSize(new THREE.Vector3());
    figure.scale.setScalar(size / Math.max(extent.x, extent.y, extent.z));
    const fitted = new THREE.Box3().setFromObject(figure); figure.position.sub(fitted.getCenter(new THREE.Vector3())); figure.position.y += size * .5;
    figure.traverse(o => { o.userData.sharedAsset = true; });
  }
  model('hammer').then(figure => { if (disposed) return; fitHammer(figure, 1.15); hammerPickup.add(figure); }).catch(() => {});
  model('hammer').then(figure => { if (disposed) return; fitHammer(figure, .58); hammerHeld.add(figure); }).catch(() => {});

  const barrelGeo = new THREE.CylinderGeometry(.32, .32, .52, 14);
  const barrelMat = pbr('wood', { color: 0xc27b48, metalness: .2 });
  const rimBandGeo = new THREE.TorusGeometry(.325, .03, 6, 14);
  const rimBandMat = new THREE.MeshStandardMaterial({ color: 0xffe26a, metalness: .8, roughness: .25 });

  let barrels = [], score = 0, lives = 3, level = 1, state = 'ready', elapsed = 0, vy = 0, onGround = true, climbing = false, curFloor = 0, jumpCount = 0, climbDistance = 0, spawnTimer = 1.4, invuln = 0, shotsFired = 0, hammerTime = 0, hammerHits = 0;

  function hud() { ctx.hud({ score, hi: Save.hi(id), level: `FLOOR ${level}`, lives: '♥'.repeat(Math.max(lives, 0)), title: 'GIRDER GAUNTLET' }); }
  function resetPlayer() {
    curFloor = 0; player.position.set(-5.1, floorY(0, -5.1), .55); vy = 0; onGround = true; climbing = false; invuln = 1.2; hammerTime = 0; hammerHeld.visible = false;
  }
  function hurt() { if (invuln > 0) return; lives--; Audio.sfx('die'); fx.explosion(player.position, 0xff924f, .65); hud(); if (lives <= 0) { state = 'over'; ctx.gameOver(score); } else resetPlayer(); }
  function spawnBarrel() {
    const grp = new THREE.Group();
    const cyl = new THREE.Mesh(barrelGeo, barrelMat); cyl.rotation.x = Math.PI / 2; grp.add(cyl);
    for (const sz of [-.18, .18]) { const ring = new THREE.Mesh(rimBandGeo, rimBandMat); ring.position.z = sz; grp.add(ring); }
    grp.position.set(4.5, floorY(4, 4.5) + .34, .25);
    scene.add(grp);
    barrels.push({ mesh: grp, floor: 4, dir: -1, jumped: false });
    if (bossAnim) bossAnim.play('Shoot_Big', { once: true, fade: .1 });
    Audio.sfx('bounce', { vol: .3 });
  }
  function collectHammer() {
    if (!hammerPickup.visible) return false;
    hammerPickup.visible = false; hammerTime = 8; hammerHeld.visible = true;
    Audio.sfx('power'); fx.ring(player.position, 0xffd36b, 1); ctx.achieve(`${id}:hammer`);
    return true;
  }
  function update(dt) {
    if (state !== 'playing') return;
    dt = Math.min(dt, .05); elapsed += dt; spawnTimer -= dt; invuln -= dt; hammerTime = Math.max(0, hammerTime - dt); hammerHeld.visible = hammerTime > 0;
    oilFlame.scale.setScalar(1.1 + Math.sin(elapsed * 16) * .18);
    if (bossAnim) { bossAnim.update(dt); if (bossAnim.current && !bossAnim.current.isRunning()) bossAnim.play('Idle'); }
    if (catAnim) catAnim.update(dt);

    const a = Input.axis();
    const ladder = ladders.find(l => Math.abs(player.position.x - l.x) < .58 && player.position.y >= l.bottom - .15 && player.position.y <= l.top + .18);
    if (ladder && Math.abs(a.y) > .25) {
      climbing = true; onGround = false; vy = 0;
      player.position.x = THREE.MathUtils.lerp(player.position.x, ladder.x, Math.min(1, dt * 10));
      const beforeY = player.position.y;
      player.position.y = clamp(player.position.y + a.y * dt * 2.5, ladder.bottom, ladder.top);
      climbDistance += Math.abs(player.position.y - beforeY);
      if (player.position.y >= ladder.top - .01) { curFloor = ladder.floor + 1; onGround = true; climbing = false; }
      else if (player.position.y <= ladder.bottom + .01) { curFloor = ladder.floor; onGround = true; climbing = false; }
      Audio.sfx('march0', { vol: .05 });
    } else if (climbing && ladder) {
      vy = 0;
    } else {
      climbing = false;
      player.position.x = clamp(player.position.x + a.x * dt * 5.4, -6.15, 6.15);
      if ((Input.pressed('fire') || Input.pressed('up')) && onGround) { vy = 6.9; onGround = false; jumpCount++; shotsFired++; Audio.sfx('jump'); }
      if (onGround) {
        player.position.y = floorY(curFloor, player.position.x);
      } else {
        const oldY = player.position.y;
        vy -= dt * 15.5; player.position.y += vy * dt;
        if (vy <= 0) {
          for (let i = BASE_Y.length - 1; i >= 0; i--) {
            const fy = floorY(i, player.position.x);
            if (oldY >= fy - .14 && player.position.y <= fy && Math.abs(player.position.x) < 6.6) {
              player.position.y = fy; curFloor = i; vy = 0; onGround = true; break;
            }
          }
        }
        if (player.position.y < -.4) hurt();
      }
    }
    player.rotation.y = climbing ? Math.PI : a.x < -.1 ? -Math.PI / 2 : a.x > .1 ? Math.PI / 2 : 0;
    if (playerAnim) {
      playerAnim.play(!onGround && !climbing ? 'Jump' : Math.abs(a.x) + (climbing ? Math.abs(a.y) : 0) > .12 ? 'Walk' : 'Idle');
      playerAnim.update(dt);
    }
    hammerHeld.rotation.z = hammerTime > 0 ? Math.sin(elapsed * 14) * .6 : 0;
    player.visible = invuln <= 0 || Math.floor(elapsed * 12) % 2 === 0;
    if (hammerPickup.visible && player.position.distanceTo(hammerPickup.position) < .72) collectHammer();

    if (spawnTimer <= 0) { spawnBarrel(); spawnTimer = Math.max(1.25, 3.2 - level * .2); }
    for (let i = barrels.length - 1; i >= 0; i--) {
      const b = barrels[i];
      if (b.dir !== 0) {
        b.mesh.position.x += b.dir * dt * (2.3 + level * .2);
        b.mesh.position.y = floorY(b.floor, b.mesh.position.x) + .34;
        b.mesh.rotation.z -= b.dir * dt * 5.2;
      }
      if (Math.abs(b.mesh.position.x) > 6.3) {
        if (b.floor === 0) { scene.remove(b.mesh); barrels.splice(i, 1); continue; }
        b.floor--; b.dir *= -1; b.mesh.position.x = clamp(b.mesh.position.x, -6.25, 6.25);
        b.mesh.position.y = floorY(b.floor, b.mesh.position.x) + .34;
      }
      const dx = Math.abs(b.mesh.position.x - player.position.x), dy = player.position.y - b.mesh.position.y;
      if (!b.jumped && !onGround && dx < .35 && dy > .35 && dy < 1.3) {
        b.jumped = true; score += 100; Audio.sfx('pickup'); fx.burst(player.position, 0xffe23f, 8); hud();
      }
      if (dx < .52 && Math.abs(b.mesh.position.y - player.position.y) < .62) {
        if (hammerTime > 0) { fx.explosion(b.mesh.position, 0xffbb62, .5); Audio.sfx('explode'); scene.remove(b.mesh); barrels.splice(i, 1); hammerHits++; score += 250; hud(); continue; }
        hurt();
      }
    }
    rescue.position.y = BASE_Y[4] + .02 + Math.sin(elapsed * 3) * .04;
    if (player.position.y >= BASE_Y[4] - .15 && Math.abs(player.position.x - rescue.position.x) < .9) {
      score += 1500; ctx.achieve(`${id}:rescue`); Audio.sfx('cheer'); fx.explosion(rescue.position, 0x87edff, .75);
      level++; for (const b of barrels) scene.remove(b.mesh); barrels = []; resetPlayer(); hammerPickup.visible = true; hud();
    }
    fx.update(dt, camera);
  }
  return { id, title: 'GIRDER GAUNTLET', scene, camera,
    start() { state = 'playing'; Save.countPlay(id); ctx.achieve(`${id}:play`); hud(); },
    update, render() {}, pause() { state = 'paused'; }, resume() { if (state === 'paused') state = 'playing'; },
    restart() { score = 0; lives = 3; level = 1; elapsed = 0; shotsFired = jumpCount = climbDistance = hammerHits = 0; for (const b of barrels) scene.remove(b.mesh); barrels = []; state = 'playing'; resetPlayer(); hammerPickup.visible = true; hud(); },
    dispose() { disposed = true; fx.dispose(); disposeTree(scene); barrelGeo.dispose(); barrelMat.dispose(); rimBandGeo.dispose(); rimBandMat.dispose(); },
    qaHammer() { return collectHammer(); },
    qaBarrel() { const grp = new THREE.Group(); grp.add(new THREE.Mesh(barrelGeo, barrelMat)); grp.position.set(player.position.x, player.position.y + .34, player.position.z); scene.add(grp); barrels.push({ mesh: grp, floor: 0, dir: 0 }); },
    qa() { return { id, score, lives, level, state, player: player.position.toArray(), shotsFired, jumpCount, climbDistance, onGround, climbing, barrels: barrels.length, hammerTime, hammerHits, catVisible: rescue.children.length > 1, elapsed }; },
  };
}

import * as THREE from 'three';
import { Input } from '../core/input.js';
import { Audio } from '../core/audio.js';
import { Save } from '../core/save.js';
import { Fx, glowSprite } from '../core/fx.js';
import { pbr, disposeTree } from '../core/assets.js';
import { attachArcadePlayerAvatar } from '../lobby/avatar.js';

const clamp = THREE.MathUtils.clamp;
const palette = ['#9e3f5b', '#c96f84', '#c9935b', '#d7b77a', '#4a78c2', '#8fb3d9'];

export function createBrickBlitz(ctx) {
  const id = 'brick-blitz';
  const scene = new THREE.Scene(); scene.background = new THREE.Color('#0d1324'); scene.fog = new THREE.Fog('#0d1324', 18, 42);
  scene.add(new THREE.HemisphereLight(0xcbd5e1, 0x152a4e, 1.85));
  const spot = new THREE.DirectionalLight(0xeef4ff, 1.86); spot.position.set(0, 8, 5); scene.add(spot);
  const camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, .1, 80);
  camera.position.set(0, 9.5, 16.8); camera.lookAt(0, 0, 0);
  const playerAv = attachArcadePlayerAvatar(scene, Save.settings.avatar, { name: 'Brick Blitz player', position: [-6.8, -0.5, 9.2], rotationY: Math.PI - 0.5, scale: 1.45, grip: 'paddle' });

  // Visible midnight-sapphire & champagne-gold paddle-dial console for the avatar
  const dialConsole = new THREE.Group();
  dialConsole.position.set(-6.35, -0.5, 8.38);
  dialConsole.rotation.y = Math.PI - 0.5;
  const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(.24, .3, 1.05, 16), new THREE.MeshStandardMaterial({ color: 0x152a4e, metalness: .68, roughness: .28 }));
  pedestal.position.y = .525; dialConsole.add(pedestal);
  const deck = new THREE.Mesh(new THREE.BoxGeometry(.66, .12, .48), new THREE.MeshStandardMaterial({ color: 0x0d1324, metalness: .72, roughness: .24 }));
  deck.position.y = 1.08; deck.rotation.x = .18; dialConsole.add(deck);
  const deckRim = new THREE.Mesh(new THREE.BoxGeometry(.7, .05, .52), new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: .82, roughness: .2 }));
  deckRim.position.y = 1.04; deckRim.rotation.x = .18; dialConsole.add(deckRim);
  const dialGroup = new THREE.Group();
  dialGroup.position.set(-.08, 1.15, -.02); dialGroup.rotation.x = .18;
  const dialKnob = new THREE.Mesh(new THREE.CylinderGeometry(.11, .12, .08, 16), new THREE.MeshStandardMaterial({ color: 0xd7b77a, metalness: .85, roughness: .22 }));
  dialGroup.add(dialKnob);
  const dialNeedle = new THREE.Mesh(new THREE.BoxGeometry(.025, .04, .11), new THREE.MeshBasicMaterial({ color: 0x0d1324 }));
  dialNeedle.position.set(0, .035, -.04); dialGroup.add(dialNeedle);
  dialConsole.add(dialGroup);
  const launchBtn = new THREE.Mesh(new THREE.CylinderGeometry(.065, .07, .05, 14), new THREE.MeshStandardMaterial({ color: 0x4a78c2, emissive: 0x1f427a, emissiveIntensity: .6, metalness: .5, roughness: .25 }));
  launchBtn.position.set(.18, 1.14, .03); launchBtn.rotation.x = .18; dialConsole.add(launchBtn);
  scene.add(dialConsole);

  const floor = new THREE.Mesh(new THREE.BoxGeometry(14.8, .24, 14.8), pbr('plaster', { repeat: 4, color: 0x152a4e, roughness: .72 }));
  floor.position.y = -.15; scene.add(floor);
  const grid = new THREE.GridHelper(13.8, 14, 0xd7b77a, 0x2a4a7f); grid.position.y = -.02; scene.add(grid);
  const fx = new Fx(scene, ctx.renderer.preset.particles, 550);
  const line = color => new THREE.MeshBasicMaterial({ color, toneMapped: false });

  // Brushed steel side rails with champagne gold trim & top bumper wall.
  for (const x of [-6.85, 6.85]) {
    const rail = new THREE.Mesh(new THREE.CylinderGeometry(.14, .14, 13.8, 12), new THREE.MeshStandardMaterial({ color: 0x6b7290, metalness: .85, roughness: .22 }));
    rail.rotation.x = Math.PI / 2; rail.position.set(x, .16, 0); scene.add(rail);
    const strip = new THREE.Mesh(new THREE.BoxGeometry(.07, .12, 13.8), line('#d4b36a')); strip.position.set(x, .32, 0); scene.add(strip);
    const glow = glowSprite('#d4b36a', 1.6, .18); glow.position.set(x, .35, -1); scene.add(glow);
  }
  const goal = new THREE.Mesh(new THREE.BoxGeometry(13.8, .28, .22), line('#8fb3d9')); goal.position.set(0, .14, -6.75); scene.add(goal);
  // Warm golden horizon disc & midnight sapphire geometric peaks
  const synthSun = new THREE.Mesh(new THREE.CircleGeometry(3.8, 32), new THREE.MeshBasicMaterial({ color: 0xd4b36a }));
  synthSun.position.set(0, 3.2, -16); scene.add(synthSun);
  const sunGlow = glowSprite('#e8d39f', 10, .2); sunGlow.position.set(0, 3.2, -16.2); scene.add(sunGlow);
  for (const [mx, mh, mw] of [[-7.5, 3.5, 4.5], [-3.2, 2.6, 3.8], [3.6, 2.8, 4.0], [7.8, 3.8, 4.6]]) {
    const mtn = new THREE.Mesh(new THREE.ConeGeometry(mw * .5, mh, 4), new THREE.MeshStandardMaterial({ color: 0x1a2640, roughness: .65, metalness: .3 }));
    mtn.position.set(mx, mh * .45, -13.5); scene.add(mtn);
  }

  // Sleek metallic paddle with champagne gold endcaps and retractable laser cannons.
  const paddle = new THREE.Group(); paddle.position.set(0, .29, 5.7); scene.add(paddle);
  const paddleBody = new THREE.Mesh(new THREE.CylinderGeometry(.25, .25, 1.5, 14), new THREE.MeshPhysicalMaterial({ color: 0x1b2b48, metalness: .72, roughness: .18, clearcoat: 1 }));
  paddleBody.rotation.z = Math.PI / 2; paddle.add(paddleBody);
  const paddleTrim = new THREE.Mesh(new THREE.BoxGeometry(1.4, .08, .48), line('#8fb3d9')); paddleTrim.position.y = .18; paddle.add(paddleTrim);
  const cannons = [];
  for (const sx of [-1, 1]) {
    const cap = new THREE.Mesh(new THREE.SphereGeometry(.26, 12, 8), new THREE.MeshStandardMaterial({ color: 0xd4b36a, emissive: 0x453512, metalness: .78, roughness: .25 }));
    cap.position.x = sx * .78; paddle.add(cap);
    const gun = new THREE.Mesh(new THREE.CylinderGeometry(.045, .06, .36, 8), line('#6fae8c'));
    gun.rotation.x = Math.PI / 2; gun.position.set(sx * .55, .15, -.28); gun.visible = false; paddle.add(gun); cannons.push(gun);
  }

  const ballGeo = new THREE.SphereGeometry(.18, 16, 12);
  const ballMat = new THREE.MeshPhysicalMaterial({ color: 0xe2e8f0, emissive: 0x8fb3d9, emissiveIntensity: .35, metalness: .25, roughness: .22 });
  const laserBoltGeo = new THREE.BoxGeometry(.07, .07, .55), laserBoltMat = line('#6fae8c');

  let bricksMesh, bricks = [], balls = [], powerups = [], lasers = [];
  let score = 0, lives = 3, level = 1, state = 'ready', shotsFired = 0, time = 0, wide = 0, slow = 0, laser = 0, laserCooldown = 0, bricksBroken = 0, combo = 0;
  const dummy = new THREE.Object3D();

  function newBall(stuck = true, x = paddle.position.x, z = 5.18, vx = .32, vz = -1) {
    const mesh = new THREE.Mesh(ballGeo, ballMat); mesh.position.set(x, .42, z); scene.add(mesh);
    mesh.add(glowSprite('#cbd5e1', .65, .55));
    const b = { mesh, vx, vz, stuck }; balls.push(b); return b;
  }
  function build() {
    if (bricksMesh) { scene.remove(bricksMesh); bricksMesh.geometry.dispose(); bricksMesh.dispose(); }
    bricks = []; bricksBroken = 0; combo = 0;
    const rows = Math.min(9, 5 + level), cols = 11, pattern = (level - 1) % 5;
    const geo = new THREE.BoxGeometry(1.06, .42, .56);
    bricksMesh = new THREE.InstancedMesh(geo, new THREE.MeshPhysicalMaterial({ color: 0xffffff, metalness: .4, roughness: .2, clearcoat: .8 }), rows * cols);
    for (let row = 0; row < rows; row++) for (let col = 0; col < cols; col++) {
      const i = row * cols + col, x = (col - 5) * 1.16, z = -5.75 + row * .8;
      const active = pattern === 0 ? true
        : pattern === 1 ? (row + col) % 2 === 0
        : pattern === 2 ? col !== 3 && col !== 7
        : pattern === 3 ? Math.abs(col - 5) + Math.abs(row - Math.floor(rows / 2)) <= 5
        : (row === 0 || row === rows - 1 || col === 0 || col === cols - 1 || (row === 2 && col >= 3 && col <= 7));
      const hp = 1 + (row < 2 ? 1 : 0) + (level > 3 && row === 0 ? 1 : 0);
      bricks.push({ x, z, hp, maxHp: hp, alive: active });
      dummy.position.set(x, active ? .32 : -5, z); dummy.scale.setScalar(active ? 1 : .001); dummy.updateMatrix(); bricksMesh.setMatrixAt(i, dummy.matrix);
      bricksMesh.setColorAt(i, new THREE.Color(hp > 1 ? '#cfd6ea' : palette[row % palette.length]));
    }
    bricksMesh.instanceMatrix.needsUpdate = true; bricksMesh.instanceColor.needsUpdate = true; scene.add(bricksMesh);
    for (const b of balls) scene.remove(b.mesh); balls = []; newBall();
    for (const p of powerups) scene.remove(p.mesh); powerups = [];
    for (const l of lasers) scene.remove(l.mesh); lasers = [];
    wide = slow = laser = 0; paddle.scale.x = 1; cannons.forEach(c => { c.visible = false; });
    ctx.hud({ score, hi: Save.hi(id), level: `LEVEL ${level}`, lives: '♥'.repeat(lives), title: 'BRICK BLITZ' });
  }
  function spawnPower(x, z) {
    const types = ['wide', 'multi', 'slow', 'laser'];
    const type = types[Math.floor(Math.random() * types.length)];
    const colors = { wide: '#8fb3d9', multi: '#c48b9f', slow: '#d4b36a', laser: '#6fae8c' };
    const mesh = new THREE.Group();
    const pill = new THREE.Mesh(new THREE.CapsuleGeometry(.16, .28, 4, 10), new THREE.MeshStandardMaterial({ color: colors[type], emissive: colors[type], emissiveIntensity: .95 }));
    pill.rotation.z = Math.PI / 2; mesh.add(pill);
    mesh.add(glowSprite(colors[type], .7, .45));
    mesh.position.set(x, .43, z); scene.add(mesh); powerups.push({ mesh, type });
  }
  function hitBrick(i, ball, hitAxis = 'z') {
    const brick = bricks[i]; if (!brick.alive) return;
    brick.hp--;
    if (ball) {
      if (hitAxis === 'x') ball.vx *= -1;
      else ball.vz *= -1;
    }
    combo++;
    score += (brick.hp > 0 ? 30 : 100) + Math.min(100, combo * 10);
    Audio.sfx('brick');
    fx.burst(new THREE.Vector3(brick.x, .35, brick.z), palette[Math.floor(i / 11) % palette.length], 14, { speed: 2.9 });
    if (brick.hp <= 0) {
      brick.alive = false; bricksBroken++;
      dummy.position.set(brick.x, -3, brick.z); dummy.scale.setScalar(.001); dummy.updateMatrix();
      bricksMesh.setMatrixAt(i, dummy.matrix); bricksMesh.instanceMatrix.needsUpdate = true;
      if (bricksBroken % 8 === 0) spawnPower(brick.x, brick.z);
    } else {
      bricksMesh.setColorAt(i, new THREE.Color(palette[Math.floor(i / 11) % palette.length]));
      bricksMesh.instanceColor.needsUpdate = true;
    }
    if (score >= 15000) ctx.achieve('brick-blitz:score');
    ctx.hud({ score });
  }
  function collectPower(p) {
    Audio.sfx('power'); fx.ring(p.mesh.position, 0xffffff, .9);
    if (p.type === 'wide') { wide = 12; paddle.scale.x = 1.65; }
    if (p.type === 'slow') slow = 12;
    if (p.type === 'laser') { laser = 12; cannons.forEach(c => { c.visible = true; }); }
    if (p.type === 'multi' && balls.length) {
      const b = balls[0]; newBall(false, b.mesh.position.x, b.mesh.position.z, -.62, -.78);
      newBall(false, b.mesh.position.x, b.mesh.position.z, .62, -.78);
    }
  }
  function endLife() {
    lives--; Audio.sfx('die'); ctx.hud({ lives: '♥'.repeat(Math.max(lives, 0)) });
    if (lives <= 0) { state = 'over'; ctx.gameOver(score); return; }
    newBall();
  }
  function update(dt) {
    if (state !== 'playing') return;
    dt = Math.min(dt, .05); time += dt; wide -= dt; slow -= dt; laser -= dt; laserCooldown -= dt;
    if (wide <= 0) paddle.scale.x = 1;
    if (laser <= 0) cannons.forEach(c => { c.visible = false; });
    paddle.position.x = clamp(paddle.position.x + Input.axis().x * dt * 8.5, -5.7, 5.7);
    if (Input.pointer.down || (Input.pointer.moved && Math.abs(Input.axis().x) < 0.05)) {
      paddle.position.x = clamp(Input.pointer.ndcX * 6, -5.7, 5.7);
    }
    dialGroup.rotation.y = -paddle.position.x * 0.45;
    launchBtn.position.y = Input.down('fire') || Input.pointer.down ? 1.125 : 1.14;
    if (Input.pressed('fire') || Input.down('fire') || Input.pointer.clicked) for (const b of balls) if (b.stuck) { b.stuck = false; shotsFired++; Audio.sfx('start'); }
    if (laser > 0 && Input.down('fire') && laserCooldown <= 0) {
      laserCooldown = .22; shotsFired++; Audio.sfx('laser');
      for (const sx of [-.55, .55]) {
        const mesh = new THREE.Mesh(laserBoltGeo, laserBoltMat);
        mesh.position.set(paddle.position.x + sx, .42, paddle.position.z - .45);
        scene.add(mesh); lasers.push({ mesh });
      }
    }
    for (let i = lasers.length - 1; i >= 0; i--) {
      const l = lasers[i]; l.mesh.position.z -= dt * 16;
      if (l.mesh.position.z < -6.6) { scene.remove(l.mesh); lasers.splice(i, 1); continue; }
      const hitIdx = bricks.findIndex(b => b.alive && Math.abs(b.x - l.mesh.position.x) < .58 && Math.abs(b.z - l.mesh.position.z) < .4);
      if (hitIdx >= 0) { hitBrick(hitIdx, null); scene.remove(l.mesh); lasers.splice(i, 1); }
    }
    const speed = (7.2 + level * .55) * (slow > 0 ? .65 : 1);
    for (let i = balls.length - 1; i >= 0; i--) {
      const b = balls[i]; if (b.stuck) { b.mesh.position.x = paddle.position.x; b.mesh.position.z = 5.2; continue; }
      b.mesh.position.x += b.vx * speed * dt; b.mesh.position.z += b.vz * speed * dt;
      fx.trail(b.mesh.position, 0x8fb3d9, .22, .22);
      if (Math.abs(b.mesh.position.x) > 6.45) { b.vx *= -1; b.mesh.position.x = clamp(b.mesh.position.x, -6.45, 6.45); Audio.sfx('bounce'); }
      if (b.mesh.position.z < -6.45) { b.vz = Math.abs(b.vz); Audio.sfx('bounce'); }
      if (b.vz > 0 && b.mesh.position.z > 5.2 && b.mesh.position.z < 5.85 && Math.abs(b.mesh.position.x - paddle.position.x) < 1.05 * paddle.scale.x) {
        combo = 0; b.vz = -Math.abs(b.vz); b.vx = clamp(b.vx + (b.mesh.position.x - paddle.position.x) * .35, -.92, .92); Audio.sfx('bounce2');
      }
      if (b.mesh.position.z > 7) { scene.remove(b.mesh); balls.splice(i, 1); continue; }
      for (let j = 0; j < bricks.length; j++) {
        const brick = bricks[j];
        const dx = b.mesh.position.x - brick.x, dz = b.mesh.position.z - brick.z;
        if (brick.alive && Math.abs(dx) < .64 && Math.abs(dz) < .42) {
          const overlapX = .64 - Math.abs(dx), overlapZ = .42 - Math.abs(dz);
          const axis = overlapX < overlapZ ? 'x' : 'z';
          if (axis === 'x') b.mesh.position.x = brick.x + Math.sign(dx || b.vx || 1) * .65;
          else b.mesh.position.z = brick.z + Math.sign(dz || b.vz || 1) * .43;
          hitBrick(j, b, axis);
          break;
        }
      }
    }
    if (!balls.length) endLife();
    for (let i = powerups.length - 1; i >= 0; i--) {
      const p = powerups[i]; p.mesh.position.z += dt * 2.6; p.mesh.rotation.y += dt * 4;
      if (p.mesh.position.z > 5.2 && Math.abs(p.mesh.position.x - paddle.position.x) < 1.15 * paddle.scale.x) { collectPower(p); scene.remove(p.mesh); powerups.splice(i, 1); }
      else if (p.mesh.position.z > 7) { scene.remove(p.mesh); powerups.splice(i, 1); }
    }
    if (bricks.every(b => !b.alive)) { ctx.achieve('brick-blitz:clear'); level++; Audio.sfx('levelup'); build(); }
    playerAv.update(dt, Input.axis(), Input.down('fire'), Input.down('alt'));
    fx.update(dt, camera);
  }
  return { id, title: 'BRICK BLITZ', scene, camera,
    start() { state = 'playing'; Save.countPlay(id); ctx.achieve(`${id}:play`); build(); },
    update, render() {}, pause() { state = 'paused'; }, resume() { if (state === 'paused') state = 'playing'; },
    restart() { score = 0; lives = 3; level = 1; shotsFired = 0; state = 'playing'; build(); },
    dispose() { playerAv.dispose(); fx.dispose(); disposeTree(scene); ballGeo.dispose(); ballMat.dispose(); laserBoltGeo.dispose(); laserBoltMat.dispose(); },
    qa() { return { id, score, lives, level, state, bricks: bricks.filter(b => b.alive).length, balls: balls.length, shotsFired, bullets: balls.length, player: paddle.position.toArray(), elapsed: time }; },
  };
}

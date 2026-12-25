import * as THREE from 'three';
import { Input } from '../core/input.js';
import { Audio } from '../core/audio.js';
import { Save } from '../core/save.js';
import { Fx, glowSprite } from '../core/fx.js';
import { model, pbr, disposeTree, Animator } from '../core/assets.js';
import { attachArcadePlayerAvatar } from '../lobby/avatar.js';

const clamp = THREE.MathUtils.clamp;
const STRATA = ['#e09648', '#bf6a2c', '#924220', '#5e221a'];

export function createBurrowBlaster(ctx) {
  const id = 'burrow-blaster';
  const scene = new THREE.Scene(); scene.background = new THREE.Color('#595c54'); scene.fog = new THREE.Fog('#595c54', 20, 46);
  scene.add(new THREE.HemisphereLight(0xffe9c6, 0x64503e, 1.9));
  const sun = new THREE.DirectionalLight(0xffe6c8, 2.1); sun.position.set(-4, 10, 9); scene.add(sun);
  const camera = new THREE.PerspectiveCamera(51, innerWidth / innerHeight, .1, 80);
  camera.position.set(0, 9.5, 14.8);
  const playerAv = attachArcadePlayerAvatar(scene, Save.settings.avatar, { name: 'Burrow Blaster player', position: [-7.6, -0.5, 7.6], rotationY: Math.PI - 0.5, scale: 1.45, grip: 'blaster' }); camera.lookAt(0, 0, .2);

  // Underground cavern backdrop, textured bedrock, mineral crystals, and grassy surface strip
  const floor = new THREE.Mesh(new THREE.BoxGeometry(14.6, .22, 12.6), pbr('soil', { repeat: 5, color: 0x855f45, roughness: .97 }));
  floor.position.set(0, -.12, -.3); scene.add(floor);
  const rockWallMat = pbr('rock', { repeat: 3, color: 0x524858 });
  for (const sx of [-7.1, 7.1]) {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.4, 12.6), rockWallMat);
    wall.position.set(sx, .45, -.3); scene.add(wall);
  }
  const bottomWall = new THREE.Mesh(new THREE.BoxGeometry(15.4, 1.2, 1.0), rockWallMat);
  bottomWall.position.set(0, .38, 5.9); scene.add(bottomWall);
  // Glowing mineral crystal deposits embedded in cavern walls
  const gemMat = new THREE.MeshPhysicalMaterial({ color: 0x50e8ff, emissive: 0x1680b8, emissiveIntensity: .85, roughness: .15, clearcoat: 1 });
  for (const [gx, gz] of [[-6.5, -2], [-6.5, 2.5], [6.5, -3], [6.5, 1.8], [-3, 5.4], [3.5, 5.4]]) {
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(.28, 0), gemMat);
    gem.position.set(gx, .65, gz); gem.rotation.set(.4, .7, .2); scene.add(gem);
  }
  const skyStrip = new THREE.Mesh(new THREE.BoxGeometry(15.4, .34, 1.5), pbr('grass', { repeat: 4, color: 0x52c44a }));
  skyStrip.position.set(0, -.02, -6.1); scene.add(skyStrip);
  for (const tx of [-5.2, 0, 5.2]) {
    const fl = new THREE.Mesh(new THREE.SphereGeometry(.38, 10, 8), new THREE.MeshStandardMaterial({ color: 0x369a3e, roughness: .8 }));
    fl.position.set(tx, .35, -6.4); scene.add(fl);
  }

  const fx = new Fx(scene, ctx.renderer.preset.particles, 550);
  const player = new THREE.Group(); player.position.set(0, .3, 3.8); scene.add(player);
  const fallback = new THREE.Mesh(new THREE.BoxGeometry(.4, .75, .4), new THREE.MeshStandardMaterial({ color: 0x4ca8ff })); fallback.position.y = .38; player.add(fallback);
  let pAnim = null, disposed = false;
  model('robot', { height: .85 }).then(fig => {
    if (disposed) return; fig.traverse(o => { o.userData.sharedAsset = true; });
    player.add(fig); fallback.visible = false; pAnim = new Animator(fig); pAnim.play('Idle');
  }).catch(() => {
    model('robot_static', { height: .85 }).then(fig => { if (disposed) return; fig.traverse(o => { o.userData.sharedAsset = true; }); player.add(fig); fallback.visible = false; }).catch(() => {});
  });

  // Visible extendable air-pump harpoon hose.
  const hoseGeo = new THREE.CylinderGeometry(.045, .045, 1, 8);
  hoseGeo.rotateX(Math.PI / 2); hoseGeo.translate(0, 0, -.5);
  const hose = new THREE.Mesh(hoseGeo, new THREE.MeshBasicMaterial({ color: 0x8fb3d9, toneMapped: false }));
  hose.position.y = .4; hose.visible = false; player.add(hose);

  const soilGeo = new THREE.BoxGeometry(.94, .44, .98);
  const soilMat = pbr('soil', { repeat: 1, color: 0xffffff, roughness: .78 });
  const rockGeo = new THREE.DodecahedronGeometry(.48, 1), rockMat = pbr('rock', { color: 0x938778 });
  const dummy = new THREE.Object3D();

  let digSoil = null, digCells = new Map(), fallingRocks = [], enemies = [];
  let score = 0, lives = 3, level = 1, state = 'ready', elapsed = 0, facing = 0, invuln = 0, tunnelsDug = 0, shotsFired = 0, pumpTarget = null, hoseLen = 0, pumpCooldown = 0;

  function build() {
    if (digSoil) { scene.remove(digSoil); digSoil.dispose(); digSoil = null; }
    for (const r of fallingRocks) scene.remove(r.mesh); fallingRocks = [];
    for (const e of enemies) scene.remove(e.mesh); enemies = [];
    digCells.clear(); pumpTarget = null; hose.visible = false;
    player.position.set(0, .3, 3.8); facing = 0;

    digSoil = new THREE.InstancedMesh(soilGeo, soilMat, 120);
    let instance = 0;
    const layout = (level - 1) % 4;
    for (let row = 0; row < 10; row++) for (let col = 0; col < 12; col++) {
      const x = -5.5 + col, z = -5 + row * 1.1;
      const open = layout === 0 ? ((col === 5 || col === 6) || (row === 8 && col >= 3 && col <= 8) || (row === 3 && col >= 2 && col <= 9) || (row === 5 && col <= 2))
        : layout === 1 ? ((col === 2 || col === 9) || (row === 4 && col >= 2 && col <= 9) || (row === 8 && col >= 4 && col <= 7))
        : layout === 2 ? ((row === 5) || (col === 5 && row >= 2 && row <= 8) || (row === 2 && col <= 4))
        : ((col === 3 || col === 8) && row >= 1 && row <= 8) || (row === 6 && col >= 3 && col <= 8);
      dummy.position.set(x, .22, z); dummy.scale.setScalar(open ? .001 : 1); dummy.updateMatrix();
      digSoil.setMatrixAt(instance, dummy.matrix);
      digSoil.setColorAt(instance, new THREE.Color(STRATA[Math.min(3, Math.floor(row / 2.6))]));
      if (!open) digCells.set(`${col},${row}`, instance);
      instance++;
    }
    digSoil.instanceMatrix.needsUpdate = true;
    digSoil.instanceColor.needsUpdate = true;
    scene.add(digSoil);

    for (let i = 0; i < 4; i++) {
      const col = 1 + i * 3, row = i % 2 ? 2 : 4, x = -5.5 + col, z = -5 + row * 1.1;
      const mesh = new THREE.Mesh(rockGeo, rockMat); mesh.position.set(x, .52, z); scene.add(mesh);
      fallingRocks.push({ mesh, col, row, wobble: 0, falling: false, crushed: 0 });
    }
    const spawns = [[-4.2, .5], [3.8, -1.7], [-2.5, -1.7], [4.5, 3.8], [0, -5], [-4.5, -3.9]];
    for (let i = 0; i < Math.min(spawns.length, 4 + level); i++) {
      const [ex, ez] = spawns[i % spawns.length], dragon = i % 2 === 1;
      const mesh = new THREE.Group(); mesh.position.set(ex, .38, ez); scene.add(mesh);
      const body = new THREE.Mesh(new THREE.SphereGeometry(.34, 14, 10), new THREE.MeshPhysicalMaterial({ color: dragon ? 0x35d86a : 0xff5248, emissive: dragon ? 0x0b4a20 : 0x621010, emissiveIntensity: .1, roughness: .51 }));
      mesh.add(body);
      const item = { mesh, body, dragon, inflate: 0, vx: (i % 2 ? 1 : -1) * 1.6, vz: 0, ghostTimer: 6 + i * 2, ghosting: false, anim: null };
      enemies.push(item);
      model(dragon ? 'scorpion' : 'monster', { height: .92 }).then(fig => {
        if (disposed || !enemies.includes(item)) return;
        fig.traverse(o => { o.userData.sharedAsset = true; });
        fig.position.y = -.35; mesh.add(fig); body.visible = false;
        item.anim = new Animator(fig); item.anim.play('Walk');
      }).catch(() => {});
    }
    ctx.hud({ score, hi: Save.hi(id), level: `DEPTH ${level}`, lives: '♥'.repeat(lives), title: 'BURROW BLASTER' });
  }
  function digAt(x, z) {
    if (!digSoil) return;
    const col = Math.round(x + 5.5), row = Math.round((z + 5) / 1.1), key = `${col},${row}`, index = digCells.get(key);
    if (index === undefined) return;
    dummy.position.set(-5.5 + col, .22, -5 + row * 1.1); dummy.scale.setScalar(.001); dummy.updateMatrix();
    digSoil.setMatrixAt(index, dummy.matrix); digSoil.instanceMatrix.needsUpdate = true;
    digCells.delete(key); tunnelsDug++; score += 5; ctx.hud({ score });
    fx.burst(new THREE.Vector3(x, .3, z), 0xc28147, 5, { speed: 1.2 });
  }
  function hurt() {
    if (invuln > 0) return;
    lives--; invuln = 1.5; Audio.sfx('die'); fx.explosion(player.position, 0xffa13f, .65);
    player.position.set(0, .3, 3.8); pumpTarget = null; hose.visible = false;
    ctx.hud({ lives: '♥'.repeat(Math.max(0, lives)) });
    if (lives <= 0) { state = 'over'; ctx.gameOver(score); }
  }
  function update(dt) {
    if (state !== 'playing') return;
    dt = Math.min(dt, .05); elapsed += dt; invuln -= dt; pumpCooldown -= dt;
    const a = Input.axis();
    const moving = Math.abs(a.x) + Math.abs(a.y) > .15;
    if (moving && !Input.down('fire')) {
      if (Math.abs(a.x) > Math.abs(a.y)) { player.position.x += a.x * dt * 5; facing = a.x > 0 ? -Math.PI / 2 : Math.PI / 2; }
      else { player.position.z -= a.y * dt * 5; facing = a.y > 0 ? 0 : Math.PI; }
      player.position.x = clamp(player.position.x, -5.8, 5.8);
      player.position.z = clamp(player.position.z, -5.2, 5.0);
      digAt(player.position.x, player.position.z);
    }
    player.rotation.y = facing;
    player.visible = invuln <= 0 || Math.floor(elapsed * 14) % 2 === 0;
    pAnim?.play(moving ? 'Walk' : 'Idle'); pAnim?.update(dt);

    // Extendable air pump hose & 3-stage inflation.
    const pumping = Input.down('fire') || Input.pressed('fire');
    if (pumping) {
      if (!hose.visible) { shotsFired++; Audio.sfx('pump'); }
      hose.visible = true;
      hoseLen = Math.min(2.6, hoseLen + dt * 10);
      hose.scale.z = hoseLen;
      const fxDir = -Math.sin(facing), fzDir = -Math.cos(facing);
      if (!pumpTarget) {
        const tipX = player.position.x + fxDir * hoseLen, tipZ = player.position.z + fzDir * hoseLen;
        pumpTarget = enemies.find(e => Math.hypot(e.mesh.position.x - tipX, e.mesh.position.z - tipZ) < .65) || null;
      }
      if (pumpTarget && pumpCooldown <= 0) {
        pumpCooldown = .22;
        pumpTarget.inflate++;
        Audio.sfx('pump');
        fx.burst(pumpTarget.mesh.position, 0x8fb3d9, 7);
        if (pumpTarget.inflate >= 3) {
          const p = pumpTarget.mesh.position.clone();
          scene.remove(pumpTarget.mesh); enemies.splice(enemies.indexOf(pumpTarget), 1);
          pumpTarget = null; hose.visible = false; hoseLen = 0;
          score += 300; fx.explosion(p, 0xff9a48, .6); Audio.sfx('pop'); ctx.hud({ score });
          if (score >= 10000) ctx.achieve(`${id}:score`);
        }
      }
    } else {
      hose.visible = false; hoseLen = 0; pumpTarget = null;
    }

    for (const e of enemies) {
      e.anim?.update(dt);
      if (e !== pumpTarget && e.inflate > 0 && Math.random() < dt * .7) e.inflate = Math.max(0, e.inflate - 1);
      e.mesh.scale.setScalar(1 + e.inflate * .38);
      if (e.inflate > 0) continue;
      e.ghostTimer -= dt;
      if (e.ghostTimer <= 0) { e.ghosting = !e.ghosting; e.ghostTimer = e.ghosting ? 3 : 6 + Math.random() * 4; }
      if (e.ghosting) {
        const dx = player.position.x - e.mesh.position.x, dz = player.position.z - e.mesh.position.z, len = Math.hypot(dx, dz) || 1;
        e.mesh.position.x += (dx / len) * dt * 1.4; e.mesh.position.z += (dz / len) * dt * 1.4;
      } else {
        const nx = e.mesh.position.x + e.vx * dt, nz = e.mesh.position.z + e.vz * dt;
        const col = Math.round(nx + 5.5), row = Math.round((nz + 5) / 1.1);
        if (Math.abs(nx) > 5.7 || Math.abs(nz) > 5.1 || digCells.has(`${col},${row}`)) {
          const dirs = [[1.7, 0], [-1.7, 0], [0, 1.7], [0, -1.7]];
          const pick = dirs[Math.floor(Math.random() * 4)];
          e.vx = pick[0]; e.vz = pick[1];
        } else { e.mesh.position.x = nx; e.mesh.position.z = nz; }
      }
      e.mesh.rotation.y += dt * 2;
      if (e.mesh.position.distanceTo(player.position) < .58) hurt();
    }

    for (let i = fallingRocks.length - 1; i >= 0; i--) {
      const r = fallingRocks[i];
      if (!r.falling && !digCells.has(`${r.col},${r.row + 1}`)) {
        r.wobble += dt;
        r.mesh.position.x = (-5.5 + r.col) + Math.sin(elapsed * 40) * .06;
        if (r.wobble > .5) r.falling = true;
      }
      if (!r.falling) continue;
      r.mesh.position.z += dt * (3.2 + level * .2); r.mesh.rotation.x += dt * 2.5;
      for (let j = enemies.length - 1; j >= 0; j--) {
        if (r.mesh.position.distanceTo(enemies[j].mesh.position) < .68) {
          r.crushed++; score += 400 * r.crushed; ctx.achieve(`${id}:rock`);
          fx.explosion(enemies[j].mesh.position, 0xffd078, .55); Audio.sfx('explode');
          scene.remove(enemies[j].mesh); enemies.splice(j, 1); ctx.hud({ score });
        }
      }
      if (r.mesh.position.distanceTo(player.position) < .65) hurt();
      const curRow = Math.round((r.mesh.position.z + 5) / 1.1);
      if (r.mesh.position.z > 5.1 || (curRow > r.row + 1 && digCells.has(`${r.col},${curRow}`))) {
        fx.burst(r.mesh.position, 0x938778, 12); scene.remove(r.mesh); fallingRocks.splice(i, 1);
      }
    }
    if (!enemies.length) { level++; Audio.sfx('levelup'); build(); }
    playerAv.update(dt, Input.axis(), Input.down('fire'), Input.down('alt'));
    fx.update(dt, camera);
  }
  return { id, title: 'BURROW BLASTER', scene, camera,
    start() { state = 'playing'; Save.countPlay(id); ctx.achieve(`${id}:play`); build(); },
    update, render() {}, pause() { state = 'paused'; }, resume() { if (state === 'paused') state = 'playing'; },
    restart() { score = 0; lives = 3; level = 1; elapsed = 0; tunnelsDug = shotsFired = 0; state = 'playing'; build(); },
    dispose() { disposed = true; playerAv.dispose(); fx.dispose(); disposeTree(scene); hoseGeo.dispose(); soilGeo.dispose(); soilMat.dispose(); rockGeo.dispose(); },
    qa() { return { id, score, lives, level, state, enemies: enemies.length, bullets: hose.visible ? 1 : 0, shotsFired, tunnelsDug, soilCells: digCells.size, fallingRocks: fallingRocks.filter(r => r.falling).length, inflatedEnemies: enemies.filter(e => e.inflate > 0).length, player: player.position.toArray(), elapsed }; },
  };
}

import * as THREE from 'three';
import { GAMES } from '../data.js';
import { Input } from '../core/input.js';
import { Save } from '../core/save.js';
import { Audio } from '../core/audio.js';
import { Fx } from '../core/fx.js';
import { model, Animator, pbr } from '../core/assets.js';
import { createSporeRunner } from './spore_runner.js';
import { createBrickBlitz } from './brick_blitz.js';
import { createOrbitSiege } from './orbit_siege.js';
import { createSkyShield } from './sky_shield.js';
import { createCritterCrossing } from './critter_crossing.js';
import { createGardenWyrm } from './garden_wyrm.js';
import { createGirderGauntlet } from './girder_gauntlet.js';

const clamp = THREE.MathUtils.clamp;
const themes = {
  'spore-runner': { kind: 'maze', rows: 9, cols: 11 },
  'brick-blitz': { kind: 'paddle' }, 'rock-drift': { kind: 'rocks' },
  'orbit-siege': { kind: 'shooter' }, 'swarm-strike': { kind: 'shooter' },
  'sky-shield': { kind: 'missiles' }, 'critter-crossing': { kind: 'crossing' },
  'garden-wyrm': { kind: 'worm' }, 'pyramid-pogo': { kind: 'pogo' },
  'burrow-blaster': { kind: 'dig' }, 'girder-gauntlet': { kind: 'climb' },
};
const sphere = (r, color, detail = 12) => new THREE.Mesh(new THREE.SphereGeometry(r, detail, 8), new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: .25, roughness: .38 }));

export function createGame(id, ctx) {
  if (id === 'spore-runner') return createSporeRunner(ctx);
  if (id === 'brick-blitz') return createBrickBlitz(ctx);
  if (id === 'orbit-siege') return createOrbitSiege(ctx);
  if (id === 'swarm-strike') return createOrbitSiege(ctx, id);
  if (id === 'sky-shield') return createSkyShield(ctx);
  if (id === 'critter-crossing') return createCritterCrossing(ctx);
  if (id === 'garden-wyrm') return createGardenWyrm(ctx);
  if (id === 'girder-gauntlet') return createGirderGauntlet(ctx);
  const game = GAMES.find(g => g.id === id), config = themes[id];
  if (!game) throw new Error(`Unknown cabinet ${id}`);
  const scene = new THREE.Scene(); scene.background = new THREE.Color(id === 'critter-crossing' ? '#080d19' : '#07091c');
  if (ctx.renderer.preset.reflect && ctx.renderer.hdrEnv) scene.environment = ctx.renderer.hdrEnv;
  scene.fog = new THREE.Fog('#07091c', 22, 40);
  scene.add(new THREE.HemisphereLight(0x8aa8ff, 0x201337, 2.6));
  const light = new THREE.DirectionalLight(0xffffff, 1.8); light.position.set(-3, 9, 10); scene.add(light);
  const camera = new THREE.PerspectiveCamera(52, innerWidth / innerHeight, .1, 80);
  camera.position.set(0, 8.8, 17); camera.lookAt(0, 0, 0);
  const floor = new THREE.Mesh(new THREE.BoxGeometry(15, .3, 15), new THREE.MeshStandardMaterial({ color: 0x181a35, roughness: .7 }));
  floor.position.y = -.22; scene.add(floor);
  const kind = config.kind;
  if (['maze', 'worm'].includes(kind)) floor.material = pbr('moss', { repeat: 4, color: 0x657a8c });
  else if (kind === 'dig') floor.material = pbr('soil', { repeat: 4, color: 0xa17d71 });
  else if (kind === 'crossing') floor.material = pbr('asphalt', { repeat: 4, color: 0x8ba0b6 });
  else if (kind === 'rocks') floor.material = pbr('rock', { repeat: 4, color: 0x4e537e });
  const grid = new THREE.GridHelper(15, 15, game.a, 0x383854); grid.position.y = -.055; scene.add(grid);
  const fx = new Fx(scene, ctx.renderer.preset.particles, 600);
  const player = sphere(.36, game.b); player.position.set(0, .4, 5.8); scene.add(player);
  let disposed = false, animator = null;
  const playerModels = { 'rock-drift': 'ship_a', 'orbit-siege': 'speeder', 'swarm-strike': 'ship_b',
    'critter-crossing': 'raccoon_static', 'garden-wyrm': 'gnome', 'pyramid-pogo': 'rabbit_static',
    'burrow-blaster': 'robot_static', 'girder-gauntlet': 'robot_static' };
  const pModel = playerModels[id];
  if (pModel) model(pModel, { height: ['rock-drift','orbit-siege','swarm-strike'].includes(id) ? .55 : .85 }).then(figure => {
    if (disposed) return;
    figure.traverse(o => { o.userData.sharedAsset = true; });
    figure.position.y = -.4; player.add(figure); player.material.visible = false;
    animator = new Animator(figure); animator.play('Idle');
  }).catch(err => console.warn('Game model unavailable', pModel, err));
  if (['rocks', 'shooter', 'missiles'].includes(kind)) {
    const stars = new Float32Array(900);
    for (let i = 0; i < stars.length; i += 3) { stars[i] = Math.random() * 34 - 17; stars[i + 1] = Math.random() * 12 + 1; stars[i + 2] = Math.random() * 36 - 18; }
    const geometry = new THREE.BufferGeometry(); geometry.setAttribute('position', new THREE.BufferAttribute(stars, 3));
    scene.add(new THREE.Points(geometry, new THREE.PointsMaterial({ color: 0xaacbff, size: .055, sizeAttenuation: true })));
  }
  const enemies = [], bullets = [], enemyBolts = [], decorations = [], escapeDiscs = [], fallingRocks = [];
  let digSoil = null, digCells = new Map(), tunnelsDug = 0;
  let score = 0, lives = 3, level = 1, state = 'ready', elapsed = 0, shotTimer = 0, spawnTimer = 0, invincible = 0;
  let vx = 0, vz = 0, facing = 0, targetCount = 0, powerTime = 0, homes = 0, roundTimer = 45, shotsFired = 0, escapeUses = 0, saucerFireTimer = 2, saucerShotsFired = 0;
  let pogoRow = 0, pogoCol = 0, pogoHops = 0;
  function placePogo(row, col) {
    pogoRow = row; pogoCol = col;
    player.position.set((col - row / 2) * 1.6, .76 + (7 - row) * .09, -5 + row * 1.55);
  }
  const addEnemy = (x, z, size = .4, health = 1, color = game.a) => {
    const m = sphere(size, color); m.position.set(x, size, z); scene.add(m);
    const e = { mesh: m, x, z, health, size, phase: Math.random() * 6.28, speed: .6 + level * .16,
      vx: (Math.random() - .5) * 2.4, vz: (Math.random() - .5) * 2.4 };
    enemies.push(e); targetCount++; return e;
  };
  const enemyModels = { 'spore-runner': 'spiky_static', 'rock-drift': 'asteroid', 'orbit-siege': 'mech',
    'swarm-strike': 'spider_static', 'garden-wyrm': 'spider_static', 'burrow-blaster': 'blob_static', 'girder-gauntlet': 'mech' };
  function dressEnemy(e, index) {
    const asset = e.saucer ? 'ship_b' : id === 'critter-crossing' ? (e.z < 0 ? null : ['car','sports','taxi','truck'][index % 4]) : enemyModels[id];
    if (!asset || index > (id === 'rock-drift' ? 100 : id === 'critter-crossing' ? 7 : 2) || e.size < .25) return;
    model(asset, { height: e.size * 2.1 }).then(figure => {
      if (disposed || !enemies.includes(e)) return;
      figure.traverse(o => { o.userData.sharedAsset = true; });
      figure.position.y = -e.size; if (id === 'critter-crossing') figure.rotation.y = Math.PI / 2;
      if (id === 'rock-drift' && !e.saucer) figure.rotation.set(e.phase, e.phase * .7, e.phase * .3);
      e.mesh.add(figure); e.mesh.material.visible = false;
      if (figure.userData.animations?.length) { e.animator = new Animator(figure); e.animator.play('Idle'); }
    }).catch(() => {});
  }
  const addBlock = (x, z, w, d, color = game.a, h = .36) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: .16 }));
    m.position.set(x, h / 2, z); scene.add(m); decorations.push(m); return m;
  };
  const remove = (array, i) => { scene.remove(array[i].mesh); array.splice(i, 1); };
  const point = (n, p, color = game.a) => { score += n; fx.burst(p, color, 9, { speed: 2 }); Audio.sfx('pickup'); ctx.achieve(`${id}:score`, score); };
  const hurt = () => {
    if (invincible > 0) return;
    lives--; invincible = 1.5; Audio.sfx('die'); fx.explosion(player.position, game.b, .7);
    if (kind === 'pogo') placePogo(0, 0); else player.position.set(0, .4, 5.8);
    vx = vz = 0;
    if (lives <= 0) { state = 'over'; ctx.gameOver(score); }
  };
  const shoot = (dx = 0, dz = -1, speed = 9) => {
    if (shotTimer > 0) return;
    shotsFired++;
    const m = sphere(.12, 0xffffff, 8); m.position.copy(player.position); scene.add(m);
    bullets.push({ mesh: m, dx, dz, speed, life: config.kind === 'paddle' ? 60 : 2.5 }); shotTimer = config.kind === 'dig' ? .32 : .18;
    Audio.sfx(config.kind === 'dig' ? 'pump' : 'pew');
  };
  function buildLevel() {
    for (const e of enemies) scene.remove(e.mesh); enemies.length = 0;
    for (const b of bullets) scene.remove(b.mesh); bullets.length = 0;
    for (const b of enemyBolts) scene.remove(b.mesh); enemyBolts.length = 0;
    for (const d of decorations) scene.remove(d); decorations.length = 0;
    for (const d of escapeDiscs) scene.remove(d); escapeDiscs.length = 0;
    if (digSoil) { scene.remove(digSoil); digSoil.geometry.dispose(); digSoil.material.dispose(); digSoil = null; }
    for (const rock of fallingRocks) { scene.remove(rock.mesh); rock.mesh.geometry.dispose(); rock.mesh.material.dispose(); } fallingRocks.length = 0; digCells.clear();
    targetCount = 0; player.position.set(0, .4, 5.8); vx = vz = 0; powerTime = 0; saucerFireTimer = 2;
    const kind = config.kind;
    if (kind === 'maze') {
      for (let z = -5; z <= 5; z += 1.2) for (let x = -6; x <= 6; x += 1.2) {
        if (Math.abs(x) < 1 && z > 3) continue;
        if ((Math.round(x * 10) + Math.round(z * 8)) % 7 === 0) addBlock(x, z, .85, .85, 0x203b53, .85);
        else addEnemy(x, z, Math.abs(x) > 4.5 && Math.abs(z) > 4 ? .22 : .13, 1, '#9cffa4');
      }
      for (let i = 0; i < 4; i++) dressEnemy(addEnemy(-4 + i * 2.6, -4, .42, 2, '#a540dd'), i);
    } else if (kind === 'paddle') {
      for (let z = -5.7; z < -1; z += .75) for (let x = -5.5; x <= 5.5; x += 1.1) addEnemy(x, z, .42, z < -4 ? 2 : 1);
      player.scale.set(3, .42, .65);
    } else if (kind === 'crossing') {
      for (let z = -4.8; z <= 3.6; z += 1.2) {
        addBlock(0, z, 13, .07, z < 0 ? 0x194b72 : 0x3d3849, .05);
        for (let i = 0; i < 3; i++) dressEnemy(addEnemy(-5 + i * 4, z, .42, 1, z < 0 ? '#a78147' : '#ff5747'), i + Math.round(z * 3));
      }
    } else if (kind === 'pogo') {
      placePogo(0, 0); spawnTimer = .3;
      floor.visible = false; grid.visible = false;
      for (let row = 0; row < 7; row++) for (let col = 0; col <= row; col++) {
        const x = (col - row / 2) * 1.6, z = -5 + row * 1.55;
        const block = addBlock(x, z, 1.28, 1.25, row % 2 ? '#4277b5' : '#633da8', .4 + (7 - row) * .09);
        block.userData.flipped = false;
      }
      for (let i = 0; i < 3 + level; i++) addEnemy(-2 + i, -3, .33, 1, '#ff5588');
      for (const x of [-5.55, 5.55]) {
        const disc = new THREE.Mesh(new THREE.TorusGeometry(.48, .11, 10, 24), new THREE.MeshStandardMaterial({ color: 0xffda77, emissive: 0x9e4c17, emissiveIntensity: .9, metalness: .5 }));
        disc.rotation.x = Math.PI / 2; disc.position.set(x, .3, 4.3); scene.add(disc); escapeDiscs.push(disc);
      }
    } else if (kind === 'climb') {
      for (let row = 0; row < 5; row++) {
        addBlock(0, 5 - row * 2.5, 12, .45, '#db6840', .28 + row * .07);
        for (let i = 0; i < 3; i++) addEnemy(-5 + i * 4, 4.8 - row * 2.5, .36, 1, '#624844');
      }
    } else if (kind === 'dig') {
      floor.material.color.set('#594130'); grid.material.color.set('#a77c40');
      const geo = new THREE.BoxGeometry(.91,.42,.91),mat=pbr('soil',{repeat:2,color:0xb2876a});
      digSoil = new THREE.InstancedMesh(geo,mat,120);const dummy=new THREE.Object3D();let instance=0;
      for(let row=0;row<10;row++)for(let col=0;col<12;col++){
        const x=-5.5+col,z=-5+row*1.1,open=(col===5||col===6)||(row===8&&col>=3&&col<=8)||(row===3&&col>=2&&col<=9);
        dummy.position.set(x,.22,z);dummy.scale.setScalar(open ? .001 : 1);dummy.updateMatrix();digSoil.setMatrixAt(instance,dummy.matrix);
        if(!open)digCells.set(`${col},${row}`,instance);instance++;
      }
      digSoil.instanceMatrix.needsUpdate=true;scene.add(digSoil);
      for(let i=0;i<5;i++){
        const col=1+i*2,row=i%2?2:4,x=-5.5+col,z=-5+row*1.1;
        const mesh=new THREE.Mesh(new THREE.DodecahedronGeometry(.49,1),pbr('rock',{color:0x938778}));mesh.position.set(x,.55,z);scene.add(mesh);fallingRocks.push({mesh,col,row,falling:false,delay:.45});
      }
      for (let i = 0; i < 10 + level * 2; i++) dressEnemy(addEnemy(Math.random() * 11 - 5.5, Math.random() * 9 - 5, .36, 3, '#ed6b53'), i);
    } else {
      for (let i = 0; i < 14 + level * 3; i++) {
        const x = -5.3 + (i % 8) * 1.5, z = -5.5 + Math.floor(i / 8) * 1.2;
        dressEnemy(addEnemy(x, z, kind === 'rocks' ? .36 + Math.random() * .45 : .36, kind === 'rocks' ? 2 : 1), i);
      }
      if (kind === 'rocks') {
        const saucer = addEnemy(-6.3, -3.6, .43, 2, '#ffb986');
        saucer.saucer = true; saucer.vx = 2.3 + level * .2; saucer.vz = 0;
        dressEnemy(saucer, 0);
      }
      if (kind === 'missiles') for (let i = 0; i < 5; i++) addBlock(-5 + i * 2.5, 6, 1.2, .8, '#55baff', .4);
      if (kind === 'worm') for (let i = 0; i < 35; i++) addBlock(Math.random() * 12 - 6, Math.random() * 9 - 4, .45, .45, '#9a6fbd', .38);
    }
    if (kind !== 'paddle') player.scale.setScalar(1);
    ctx.hud({ score, hi: Save.hi(id), level: `LEVEL ${level}`, lives: '♥'.repeat(lives), title: game.title });
  }
  function digAt(x,z) {
    if (!digSoil) return;
    const col=Math.round(x+5.5),row=Math.round((z+5)/1.1),key=`${col},${row}`,index=digCells.get(key);
    if(index===undefined)return;
    const dummy=new THREE.Object3D();dummy.position.set(-5.5+col,.22,-5+row*1.1);dummy.scale.setScalar(.001);dummy.updateMatrix();digSoil.setMatrixAt(index,dummy.matrix);digSoil.instanceMatrix.needsUpdate=true;
    digCells.delete(key);tunnelsDug++;score+=5;ctx.hud({score});fx.burst(new THREE.Vector3(x,.3,z),0xb28157,5,{speed:1.2});
  }
  function update(dt) {
    if (state !== 'playing') return;
    dt = Math.min(dt, .05); elapsed += dt; shotTimer -= dt; spawnTimer -= dt; invincible -= dt; powerTime -= dt;
    const kind = config.kind, a = Input.axis();
    if (kind === 'rocks') {
      facing -= a.x * dt * 3.3;
      if (a.y > .15) { vx += Math.sin(facing) * 8 * dt; vz -= Math.cos(facing) * 8 * dt; }
      vx *= .992; vz *= .992;
      player.rotation.y = facing;
      player.position.x += vx * dt; player.position.z += vz * dt;
      if (Input.pressed('alt')) { player.position.x = Math.random() * 10 - 5; player.position.z = Math.random() * 10 - 5; Audio.sfx('whoosh'); }
      if (Input.down('fire')) shoot(Math.sin(facing), -Math.cos(facing));
    } else if (kind === 'pogo') {
      if (spawnTimer <= 0 && Input.dir4()) {
        const d = Input.dir4();
        const row = pogoRow + (d === 'left' || d === 'right' ? 1 : -1);
        const col = pogoCol + (d === 'right' ? 1 : d === 'down' ? -1 : 0);
        if (row < 0 || row > 6 || col < 0 || col > row) hurt();
        else { placePogo(row, col); pogoHops++; Audio.sfx('hop'); }
        spawnTimer = .2;
      }
      if (Input.pressed('alt')) {
        const disc = escapeDiscs.find(d => d.visible && Math.abs(d.position.x - player.position.x) < 1.4 && Math.abs(d.position.z - player.position.z) < 1.8);
        if (disc) { disc.visible = false; placePogo(0, 0); escapeUses++; Audio.sfx('power'); fx.ring(player.position, 0xffdf83, 1.5); ctx.achieve(`${id}:escape`); }
      }
    } else {
      player.position.x += a.x * dt * (kind === 'crossing' ? 5.5 : 6);
      if (!['shooter', 'paddle', 'missiles'].includes(kind)) player.position.z -= a.y * dt * 5.2;
      if (kind === 'climb' && Input.pressed('fire')) { player.position.z -= 1; Audio.sfx('jump'); }
      if (kind === 'paddle') {
        if (Input.down('fire') && bullets.length === 0) shoot(.25, -1, 7);
      } else if (kind === 'missiles') {
        if (Input.pressed('fire') || Input.pointer.clicked) {
          const tx = clamp(Input.pointer.ndcX * 7, -6.5, 6.5);
          const tz = clamp(-Input.pointer.ndcY * 7, -6.5, 4);
          const dx = tx - player.position.x, dz = tz - player.position.z, len = Math.hypot(dx, dz) || 1;
          shoot(dx / len, dz / len, 13);
        }
      } else if (!['crossing', 'pogo'].includes(kind) && Input.down('fire')) shoot(0, -1);
    }
    if (kind === 'rocks') {
      if (player.position.x > 6.8) player.position.x = -6.8;
      if (player.position.x < -6.8) player.position.x = 6.8;
      if (player.position.z > 6.8) player.position.z = -6.8;
      if (player.position.z < -6.8) player.position.z = 6.8;
    } else {
      player.position.x = clamp(player.position.x, -6.6, 6.6);
      player.position.z = clamp(player.position.z, -6.6, 6.6);
    }
    if(kind==='dig')digAt(player.position.x,player.position.z);
    player.visible = invincible <= 0 || Math.floor(elapsed * 14) % 2 === 0;
    if (animator) { animator.play(Math.abs(a.x) + Math.abs(a.y) > .1 ? 'Walk' : 'Idle'); animator.update(dt); }
    for (let i = bullets.length - 1; i >= 0; i--) {
      const b = bullets[i]; b.mesh.position.x += b.dx * b.speed * dt; b.mesh.position.z += b.dz * b.speed * dt; b.life -= dt;
      if (kind === 'rocks') {
        if (b.mesh.position.x > 7) b.mesh.position.x = -7;
        if (b.mesh.position.x < -7) b.mesh.position.x = 7;
        if (b.mesh.position.z > 7) b.mesh.position.z = -7;
        if (b.mesh.position.z < -7) b.mesh.position.z = 7;
      }
      if (kind === 'paddle') {
        if (Math.abs(b.mesh.position.x) > 6.6) { b.dx *= -1; b.mesh.position.x = clamp(b.mesh.position.x, -6.6, 6.6); Audio.sfx('bounce'); }
        if (b.mesh.position.z < -6.4) { b.dz = Math.abs(b.dz); Audio.sfx('bounce'); }
        if (b.mesh.position.z > 5.4 && b.dz > 0 && Math.abs(b.mesh.position.x - player.position.x) < 1.2) {
          b.dz = -Math.abs(b.dz); b.dx += (b.mesh.position.x - player.position.x) * .3; Audio.sfx('bounce2');
        }
      }
      if (Math.abs(b.mesh.position.x) > 7 || Math.abs(b.mesh.position.z) > 7 || b.life <= 0) {
        const missed = kind === 'paddle' && b.mesh.position.z > 6;
        remove(bullets, i); if (missed) hurt(); continue;
      }
      for (let j = enemies.length - 1; j >= 0; j--) {
        const e = enemies[j]; if (b.mesh.position.distanceTo(e.mesh.position) < e.size + .2) {
          e.health--; if (kind === 'paddle') b.dz *= -1; else remove(bullets, i); Audio.sfx('hit');
          if(kind==='dig'&&e.health>0)e.mesh.scale.multiplyScalar(1.2);
          if (e.health <= 0) {
            const p = e.mesh.position.clone(), size = e.size;
            point(kind === 'maze' ? 10 : 100, p); remove(enemies, j);
            if (kind === 'rocks' && size > .48) for (let n = 0; n < 2; n++) {
              const child = addEnemy(p.x + (n ? .25 : -.25), p.z, size * .58, 1, '#a1a2a7');
              child.vx = (n ? 1 : -1) * (1.7 + level * .1); child.vz = -child.vz;
              dressEnemy(child, 0);
            }
          }
          break;
        }
      }
    }
    for (const e of enemies) {
      if (kind === 'maze' || kind === 'crossing') {
        e.mesh.position.x += Math.sin(elapsed * e.speed + e.phase) * dt * (kind === 'maze' ? .7 : 2.8);
        if (kind === 'crossing' && e.mesh.position.x > 7) e.mesh.position.x = -7;
      } else if (kind === 'rocks') {
        e.mesh.position.x += e.vx * dt; e.mesh.position.z += e.vz * dt;
        if (e.saucer) e.mesh.position.z = -3.6 + Math.sin(elapsed * 1.7) * .55;
        if (e.mesh.position.x > 7) e.mesh.position.x = -7;
        if (e.mesh.position.x < -7) e.mesh.position.x = 7;
        if (e.mesh.position.z > 7) e.mesh.position.z = -7;
        if (e.mesh.position.z < -7) e.mesh.position.z = 7;
      } else if (kind === 'pogo') {
        e.mesh.position.z += dt * (1.1 + level * .18);
        e.mesh.position.x += Math.sin(elapsed * 2 + e.phase) * dt * .65;
        if (e.mesh.position.z > 7) { e.mesh.position.z = -5.3; e.mesh.position.x = Math.random() * 8 - 4; }
      } else if (kind !== 'paddle') {
        e.mesh.position.z += dt * (.12 + level * .04);
        e.mesh.position.x += Math.sin(elapsed * 2 + e.phase) * dt * .35;
      }
      e.mesh.rotation.y += dt;
      e.animator?.update(dt);
      if (e.mesh.position.distanceTo(player.position) < e.size + .3) {
        if (kind === 'maze' && e.size < .25) {
          if (e.size > .2) { powerTime = 7; Audio.sfx('power'); }
          point(e.size > .2 ? 50 : 10, e.mesh.position); remove(enemies, enemies.indexOf(e)); continue;
        }
        if (kind === 'maze' && powerTime > 0) { point(200, e.mesh.position); remove(enemies, enemies.indexOf(e)); continue; }
        if (kind === 'crossing' && e.z < 0) continue;
        hurt();
      }
    }
    if (kind === 'rocks') {
      saucerFireTimer -= dt;
      const saucer = enemies.find(e => e.saucer);
      if (saucer && saucerFireTimer <= 0) {
        const origin = saucer.mesh.position, dx = player.position.x - origin.x, dz = player.position.z - origin.z, len = Math.hypot(dx, dz) || 1;
        const mesh = sphere(.14, 0xff8a55, 8); mesh.position.copy(origin); scene.add(mesh);
        enemyBolts.push({ mesh, dx: dx / len, dz: dz / len, life: 3 });
        saucerShotsFired++; saucerFireTimer = Math.max(.8, 2.5 - level * .12); Audio.sfx('pew', { vol: .4 });
      }
      for (let i = enemyBolts.length - 1; i >= 0; i--) {
        const b = enemyBolts[i]; b.mesh.position.x += b.dx * dt * 4.5; b.mesh.position.z += b.dz * dt * 4.5; b.life -= dt;
        if (b.mesh.position.distanceTo(player.position) < .42) { hurt(); b.life = 0; }
        if (b.life <= 0 || Math.abs(b.mesh.position.x) > 7 || Math.abs(b.mesh.position.z) > 7) { scene.remove(b.mesh); enemyBolts.splice(i, 1); }
      }
    }
    if(kind==='dig')for(let i=fallingRocks.length-1;i>=0;i--){
      const rock=fallingRocks[i];if(!rock.falling&&!digCells.has(`${rock.col},${rock.row+1}`)){rock.delay-=dt;if(rock.delay<=0)rock.falling=true;}
      if(!rock.falling)continue;rock.mesh.position.z+=dt*(2.8+level*.2);rock.mesh.rotation.x+=dt*2.2;
      for(let j=enemies.length-1;j>=0;j--)if(rock.mesh.position.distanceTo(enemies[j].mesh.position)<.65){point(200,enemies[j].mesh.position,0xffd078);remove(enemies,j);}
      if(rock.mesh.position.distanceTo(player.position)<.65)hurt();
      if(rock.mesh.position.z>7){scene.remove(rock.mesh);rock.mesh.geometry.dispose();rock.mesh.material.dispose();fallingRocks.splice(i,1);}
    }
    if (kind === 'pogo') for (const d of decorations) if (!d.userData.flipped && d.position.distanceTo(player.position) < 1.05) { d.userData.flipped = true; d.material.color.set('#ffe88c'); point(50, d.position); }
    if (kind === 'crossing' && player.position.z < -5.8) {
      homes++; point(500, player.position); player.position.set(0, .4, 5.8);
      if (homes >= 5) { homes = 0; targetCount = 0; ctx.achieve(`${id}:dens`); }
    }
    if (kind === 'crossing') { roundTimer -= dt; if (roundTimer <= 0) { roundTimer = 45; hurt(); } }
    if (kind === 'climb' && player.position.z < -5.7) { point(1500, player.position); ctx.achieve(`${id}:rescue`); targetCount = 0; }
    if (enemies.length === 0 || targetCount <= 0 || (kind === 'pogo' && decorations.every(d => d.userData.flipped))) {
      level++; Audio.sfx('levelup'); ctx.hud({ level: `LEVEL ${level}` }); buildLevel();
    }
    fx.update(dt, camera); ctx.hud({ score, lives: '♥'.repeat(Math.max(0, lives)) });
  }
  return { id, title: game.title, scene, camera,
    start() { state = 'playing'; Save.countPlay(id); ctx.achieve(`${id}:play`); buildLevel(); },
    update, render() {}, pause() { state = 'paused'; }, resume() { if (state === 'paused') state = 'playing'; },
    restart() { score = 0; lives = 3; level = 1; elapsed = 0; shotsFired = 0; saucerShotsFired = 0; pogoHops = 0; tunnelsDug = 0; state = 'playing'; buildLevel(); },
    dispose() { disposed = true; fx.dispose(); scene.traverse(o => { if (o.userData.sharedAsset) return; o.geometry?.dispose(); if (o.material && !Array.isArray(o.material) && o.material !== floor.material) o.material.dispose(); }); },
    qa() { return { id, score, lives, level, state, enemies: enemies.length, bullets: bullets.length, enemyBolts: enemyBolts.length, shotsFired, saucers: enemies.filter(e => e.saucer).length, saucerShotsFired, homes, escapeUses, availableDiscs: escapeDiscs.filter(d => d.visible).length, pogoRow, pogoCol, pogoHops, tunnelsDug, soilCells: digCells.size, fallingRocks: fallingRocks.filter(r=>r.falling).length, player: player.position.toArray(), elapsed }; },
  };
}

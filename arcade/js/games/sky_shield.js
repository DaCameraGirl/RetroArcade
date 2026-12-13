import * as THREE from 'three';
import { Input } from '../core/input.js';
import { Audio } from '../core/audio.js';
import { Save } from '../core/save.js';
import { Fx, glowSprite } from '../core/fx.js';
import { model, pbr, disposeTree } from '../core/assets.js';
import { attachArcadePlayerAvatar } from '../lobby/avatar.js';

const clamp = THREE.MathUtils.clamp;
export function createSkyShield(ctx) {
  const id = 'sky-shield';
  const scene = new THREE.Scene(); scene.background = new THREE.Color('#273642'); scene.fog = new THREE.Fog('#273642', 20, 45);
  scene.add(new THREE.HemisphereLight(0xcbd8de, 0x51595b, 1.68));
  const light = new THREE.DirectionalLight(0xffcba8, 1.7); light.position.set(-7, 9, 4); scene.add(light);
  const camera = new THREE.PerspectiveCamera(51, innerWidth / innerHeight, .1, 80);
  camera.position.set(0, 11.8, 16.5);
  const playerAv = attachArcadePlayerAvatar(scene, Save.settings.avatar, { name: 'Sky Shield player', position: [-8.2, -0.5, 8.4], rotationY: Math.PI - 0.5, scale: 1.5, grip: 'blaster' }); camera.lookAt(0, 0, -.8);

  const sea = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), pbr('rock', { repeat: 8, color: 0x1a3254 }));
  sea.rotation.x = -Math.PI / 2; sea.position.y = -.21; scene.add(sea);
  const coastLine = new THREE.Mesh(new THREE.BoxGeometry(15, .08, 2.2), pbr('asphalt', { repeat: 4, color: 0x2a3346 }));
  coastLine.position.set(0, -.12, 5.6); scene.add(coastLine);
  const fx = new Fx(scene, ctx.renderer.preset.particles, 700);

  const stars = new Float32Array(1200);
  for (let i = 0; i < stars.length; i += 3) { stars[i] = Math.random() * 38 - 19; stars[i + 1] = 2 + Math.random() * 14; stars[i + 2] = Math.random() * 35 - 21; }
  const starGeo = new THREE.BufferGeometry(); starGeo.setAttribute('position', new THREE.BufferAttribute(stars, 3));
  scene.add(new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xb8e1ff, size: .05 })));

  // Glowing aim reticle on the sky playfield.
  const reticle = new THREE.Group(); reticle.position.set(0, .45, -1); scene.add(reticle);
  const retRing = new THREE.Mesh(new THREE.RingGeometry(.24, .32, 20), new THREE.MeshBasicMaterial({ color: 0x8fb3d9, side: THREE.DoubleSide, toneMapped: false }));
  retRing.rotation.x = -Math.PI / 2; reticle.add(retRing);
  reticle.add(glowSprite('#8fb3d9', .75, .3));

  const buildingGeo = new THREE.BoxGeometry(1, 1, 1);
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x646e74, metalness: .46, roughness: .42, emissive: 0x171b1d, emissiveIntensity: .13 });
  const domeMat = new THREE.MeshPhysicalMaterial({ color: 0x52c8ff, transparent: true, opacity: .22, roughness: .1, metalness: .1 });
  const windowMat = new THREE.MeshBasicMaterial({ color: 0xffd082, toneMapped: false });
  const roofMat = pbr('brushed', { color: 0xa6aaa4, metal: true, roughness: .52 });
  const cities = [], windowPositions = [];
  for (let c = 0; c < 6; c++) {
    const group = new THREE.Group(), x = -5.8 + c * 2.32;
    for (let b = 0; b < 3; b++) {
      const h = .65 + (b === 1 ? .6 : .15) + ((c * 7 + b * 11) % 5) * .15;
      const tower = new THREE.Mesh(buildingGeo, glassMat); tower.scale.set(.36, h, .39); tower.position.set((b - 1) * .45, h / 2, 0); group.add(tower);
      const roof = new THREE.Mesh(buildingGeo, roofMat);
      roof.scale.set(.42, .048, .45); roof.position.set((b - 1) * .45, h, 0);
      group.add(roof);
      for (let row = 0; row < Math.floor(h * 5); row++) for (const column of [-.09, .09]) {
        windowPositions.push([c, x + (b - 1) * .45 + column, .145 + row * .18, 5.498]);
      }
    }
    const dome = new THREE.Mesh(new THREE.SphereGeometry(.85, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), domeMat);
    dome.scale.y = .72; group.add(dome);
    group.position.set(x, 0, 5.3); scene.add(group); cities.push({ mesh: group, x, hp: 3 });
  }
  const windows = new THREE.InstancedMesh(new THREE.PlaneGeometry(.08, .07), windowMat, windowPositions.length), windowDummy = new THREE.Object3D();
  windowPositions.forEach((p, i) => { windowDummy.position.set(p[1], p[2], p[3]); windowDummy.updateMatrix(); windows.setMatrixAt(i, windowDummy.matrix); });
  windows.instanceMatrix.needsUpdate = true; scene.add(windows);
  function showCityWindows(cityIndex, visible) {
    windowPositions.forEach((p, i) => { if (p[0] !== cityIndex) return; windowDummy.position.set(p[1], visible ? p[2] : -3, p[3]); windowDummy.updateMatrix(); windows.setMatrixAt(i, windowDummy.matrix); });
    windows.instanceMatrix.needsUpdate = true;
  }

  const batteries = [];
  for (const x of [-5, 0, 5]) {
    const group = new THREE.Group();
    const base = new THREE.Mesh(new THREE.CylinderGeometry(.55, .72, .28, 12), new THREE.MeshStandardMaterial({ color: 0x567b9b, metalness: .65, roughness: .3 })); group.add(base);
    const turret = new THREE.Group(); turret.position.y = .22; group.add(turret);
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(.11, .16, .85, 10), new THREE.MeshStandardMaterial({ color: 0xc2e6f8, metalness: .72, roughness: .2 }));
    tube.rotation.x = Math.PI / 2; tube.position.set(0, .1, -.32); turret.add(tube);
    group.position.set(x, .12, 6.25); scene.add(group);
    batteries.push({ mesh: group, turret, x, ammo: 12 });
  }

  const missileGeo = new THREE.ConeGeometry(.14, .52, 8), missileMat = new THREE.MeshStandardMaterial({ color: 0xff885d, emissive: 0xff3019, emissiveIntensity: 1.4, metalness: .4 });
  const interceptorGeo = new THREE.SphereGeometry(.11, 10, 8), interceptorMat = new THREE.MeshBasicMaterial({ color: 0xb6faff, toneMapped: false });
  const blastGeo = new THREE.SphereGeometry(1, 24, 16), blastMat = new THREE.MeshBasicMaterial({ color: 0x54cbff, transparent: true, opacity: .3, depthWrite: false, blending: THREE.AdditiveBlending });
  let missiles = [], interceptors = [], blasts = [], bomber = null;
  let score = 0, lives = 6, level = 1, state = 'ready', elapsed = 0, spawn = 1, fireCooldown = 0, selected = 1, shotsFired = 0, splitCount = 0, intercepted = 0, disposed = false;

  function hud() { ctx.hud({ score, hi: Save.hi(id), level: `WAVE ${level} · BAT ${selected + 1} · ${batteries[selected].ammo}`, lives: '♥'.repeat(Math.max(0, lives)), title: 'SKY SHIELD' }); }
  function remove(array, i) { scene.remove(array[i].mesh); array.splice(i, 1); }
  function spawnMissile(x, z, split = false) {
    const mesh = new THREE.Mesh(missileGeo, missileMat); mesh.position.set(x, .42, z); mesh.rotation.x = Math.PI / 2; scene.add(mesh);
    const target = cities.filter(c => c.hp > 0);
    missiles.push({ mesh, tx: target.length ? target[Math.floor(Math.random() * target.length)].x : 0, speed: 1.2 + level * .22, split, splitDone: false });
  }
  function newWave() {
    for (const a of [missiles, interceptors, blasts]) while (a.length) remove(a, a.length - 1);
    if (bomber) { scene.remove(bomber.mesh); bomber = null; }
    spawn = 1; selected = 1; batteries.forEach(b => b.ammo = 12 + level * 2); hud(); Audio.sfx('levelup');
  }
  function aimPoint() {
    const tx = Input.pointer.moved || Input.pointer.down ? clamp(Input.pointer.ndcX * 7, -6.5, 6.5) : clamp(Input.axis().x * 5.5, -6.5, 6.5);
    const tz = Input.pointer.moved || Input.pointer.down ? clamp(-Input.pointer.ndcY * 6, -6, 4) : clamp(-2 - Input.axis().y * 3.5, -6, 4);
    return { tx, tz };
  }
  function launch() {
    const b = batteries[selected]; if (fireCooldown > 0 || b.ammo <= 0) return;
    const { tx, tz } = aimPoint();
    const mesh = new THREE.Mesh(interceptorGeo, interceptorMat); mesh.position.set(b.x, .42, 6.25);
    mesh.add(glowSprite('#7cecff', .55, .45)); scene.add(mesh);
    interceptors.push({ mesh, target: new THREE.Vector3(tx, .42, tz) });
    b.ammo--; shotsFired++; fireCooldown = .18; Audio.sfx('laser'); hud();
  }
  function explode(p) {
    const mesh = new THREE.Mesh(blastGeo, blastMat.clone()); mesh.position.copy(p); mesh.scale.setScalar(.02); scene.add(mesh);
    blasts.push({ mesh, age: 0 });
    fx.burst(p, 0x80e9ff, 18, { speed: 3 }); Audio.sfx('explode');
  }
  function hitCity(m) {
    const city = cities.reduce((best, c) => Math.abs(c.x - m.mesh.position.x) < Math.abs(best.x - m.mesh.position.x) ? c : best, cities[0]);
    if (city.hp > 0) {
      city.hp--; city.mesh.visible = city.hp > 0;
      if (city.hp === 0) showCityWindows(cities.indexOf(city), false);
      lives--; fx.explosion(city.mesh.position, 0xff975c, .6); Audio.sfx('die'); hud();
    }
    if (lives <= 0) { state = 'over'; ctx.gameOver(score); }
  }
  function update(dt) {
    if (state !== 'playing') return;
    dt = Math.min(dt, .05); elapsed += dt; spawn -= dt; fireCooldown -= dt;
    if (Input.pressed('left')) selected = (selected + 2) % 3;
    if (Input.pressed('right')) selected = (selected + 1) % 3;
    if (Input.pressed('alt')) selected = (selected + 1) % 3;
    const { tx, tz } = aimPoint();
    reticle.position.set(tx, .45, tz); retRing.rotation.z += dt * 2.5;
    for (let i = 0; i < 3; i++) {
      batteries[i].mesh.children[0].material.color.set(i === selected ? '#8ee9ff' : '#567b9b');
      batteries[i].turret.rotation.y = -Math.atan2(tx - batteries[i].x, 6.25 - tz);
    }
    if (Input.down('fire') || Input.pressed('fire') || Input.pointer.clicked) launch();
    if (spawn <= 0) { spawnMissile(Math.random() * 12 - 6, -6.5, level > 1 && Math.random() < .26); spawn = Math.max(.33, 1.45 - level * .1) * (Math.random() * .6 + .7); }
    if (level > 1 && !bomber && Math.floor(elapsed) % 23 === 10) {
      const mesh = new THREE.Group(); mesh.position.set(-8, .65, -4.8); scene.add(mesh); bomber = { mesh, drop: 1 };
      model('ship_a', { height: .5 }).then(figure => { if (!disposed && bomber?.mesh === mesh) { figure.traverse(o => { o.userData.sharedAsset = true; }); mesh.add(figure); } }).catch(() => {});
    }
    if (bomber) {
      bomber.mesh.position.x += dt * 2.8; bomber.drop -= dt;
      if (bomber.drop < 0) { spawnMissile(bomber.mesh.position.x, bomber.mesh.position.z); bomber.drop = 1.4; }
      if (bomber.mesh.position.x > 8) { scene.remove(bomber.mesh); bomber = null; }
    }
    for (let i = interceptors.length - 1; i >= 0; i--) {
      const b = interceptors[i], delta = b.target.clone().sub(b.mesh.position), dist = delta.length();
      if (dist < dt * 12.5) { explode(b.target); remove(interceptors, i); }
      else { b.mesh.position.addScaledVector(delta, dt * 12.5 / dist); fx.trail(b.mesh.position, 0x96edff, .2, .2); }
    }
    for (let i = blasts.length - 1; i >= 0; i--) {
      const b = blasts[i]; b.age += dt;
      const radius = Math.sin(Math.min(1, b.age / 1.1) * Math.PI) * 1.65;
      b.mesh.scale.setScalar(Math.max(.01, radius));
      b.mesh.material.opacity = .38 * (1 - b.age / 1.1);
      b.mesh.material.color.setHSL(.52 - (b.age / 1.1) * .42, 1, .62);
      if (b.age >= 1.1) { b.mesh.material.dispose(); remove(blasts, i); }
    }
    for (let i = missiles.length - 1; i >= 0; i--) {
      const m = missiles[i], p = m.mesh.position;
      p.x += (m.tx - p.x) * dt * .14; p.z += m.speed * dt; m.mesh.rotation.z += dt * 2; fx.trail(p, 0xff814d, .2, .3);
      if (m.split && !m.splitDone && p.z > -2.5) { m.splitDone = true; splitCount++; spawnMissile(p.x - .35, p.z); spawnMissile(p.x + .35, p.z); fx.burst(p, 0xffaa6f, 10); }
      if (blasts.some(b => p.distanceTo(b.mesh.position) < b.mesh.scale.x * .82)) {
        intercepted++; score += m.split ? 120 : 80; ctx.hud({ score }); ctx.achieve('sky-shield:score', score);
        fx.burst(p, 0xffc075, 12); remove(missiles, i); continue;
      }
      if (p.z > 5.1) { hitCity(m); remove(missiles, i); }
    }
    if (elapsed > level * 35) {
      const intact = cities.filter(c => c.hp > 0).length;
      if (intact === 6) ctx.achieve('sky-shield:perfect');
      score += intact * 100 + batteries.reduce((s, b) => s + b.ammo, 0) * 5;
      level++; newWave();
    }
    playerAv.update(dt, Input.axis(), Input.down('fire'), Input.down('alt'));
    fx.update(dt, camera);
  }
  return { id, title: 'SKY SHIELD', scene, camera,
    start() { state = 'playing'; Save.countPlay(id); ctx.achieve(`${id}:play`); newWave(); },
    update, render() {}, pause() { state = 'paused'; }, resume() { if (state === 'paused') state = 'playing'; },
    restart() { score = 0; lives = 6; level = 1; elapsed = 0; shotsFired = splitCount = intercepted = 0; cities.forEach((c, i) => { c.hp = 3; c.mesh.visible = true; showCityWindows(i, true); }); state = 'playing'; newWave(); },
    dispose() { disposed = true; playerAv.dispose(); fx.dispose(); disposeTree(scene); for (const a of [missiles, interceptors, blasts]) while (a.length) remove(a, a.length - 1); if (bomber) scene.remove(bomber.mesh); missileGeo.dispose(); interceptorGeo.dispose(); blastGeo.dispose(); missileMat.dispose(); interceptorMat.dispose(); blastMat.dispose(); },
    qa() { return { id, score, lives, level, state, player: batteries[selected].mesh.position.toArray(), shotsFired, missiles: missiles.length, blasts: blasts.length, splitCount, intercepted, selected, ammo: batteries.map(b => b.ammo), elapsed }; },
  };
}

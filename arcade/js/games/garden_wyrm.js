import * as THREE from 'three';
import { Input } from '../core/input.js';
import { Audio } from '../core/audio.js';
import { Save } from '../core/save.js';
import { Fx, glowSprite } from '../core/fx.js';
import { model, pbr, disposeTree, Animator } from '../core/assets.js';
import { attachArcadePlayerAvatar } from '../lobby/avatar.js';

const clamp = THREE.MathUtils.clamp;

function buildGardenFlower(color) {
  const g = new THREE.Group();
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(.04, .06, .7, 6), new THREE.MeshStandardMaterial({ color: 0x35c948 }));
  stem.position.y = .35; g.add(stem);
  const center = new THREE.Mesh(new THREE.SphereGeometry(.12, 8, 6), new THREE.MeshStandardMaterial({ color: 0xffe44a, emissive: 0x705500 }));
  center.position.y = .72; g.add(center);
  const petalMat = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: .2 });
  for (let i = 0; i < 5; i++) {
    const a = i * Math.PI * 2 / 5;
    const p = new THREE.Mesh(new THREE.SphereGeometry(.11, 8, 6), petalMat);
    p.scale.set(1.2, .45, .8); p.position.set(Math.cos(a) * .18, .72, Math.sin(a) * .18); p.rotation.y = -a; g.add(p);
  }
  return g;
}

export function createGardenWyrm(ctx) {
  const id = 'garden-wyrm';
  const scene = new THREE.Scene(); scene.background = new THREE.Color('#34443e'); scene.fog = new THREE.Fog('#34443e', 18, 38);
  scene.add(new THREE.HemisphereLight(0xe0e3c5, 0x4b593e, 1.72));
  const moon = new THREE.DirectionalLight(0xe4eeff, 1.9); moon.position.set(-6, 10, -5); scene.add(moon);
  const camera = new THREE.PerspectiveCamera(51, innerWidth / innerHeight, .1, 70);
  camera.position.set(0, 9.4, 14);
  const playerAv = attachArcadePlayerAvatar(scene, Save.settings.avatar, { name: 'Garden Wyrm player', position: [-7.4, -0.5, 7.2], rotationY: Math.PI - 0.5, scale: 1.45, grip: 'relaxed' }); camera.lookAt(0, 0, 0);

  const ground = new THREE.Mesh(new THREE.BoxGeometry(15.2, .22, 15.2), pbr('grass', { repeat: 6, color: 0x738653, roughness: .97 }));
  ground.position.y = -.16; scene.add(ground);
  // Winding cobblestone garden path (reference: 03-Centipede-3D).
  const pathPts = [new THREE.Vector3(-4, -.03, -6.5), new THREE.Vector3(2.2, -.03, -3), new THREE.Vector3(-2.5, -.03, .5), new THREE.Vector3(1.5, -.03, 4), new THREE.Vector3(0, -.03, 6.4)];
  const pathGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pathPts), 40, .85, 4, false);
  pathGeo.scale(1, .04, 1);
  scene.add(new THREE.Mesh(pathGeo, pbr('soil', { repeat: 4, color: 0x6b5649 })));

  // Garden flower borders and pond edge at top.
  const pond = new THREE.Mesh(new THREE.BoxGeometry(14.5, .04, 1.3), new THREE.MeshPhysicalMaterial({ color: 0x1678c2, roughness: .15, clearcoat: 1 }));
  pond.position.set(0, -.03, -6.8); scene.add(pond);
  for (const [fxp, fzp, col] of [[-7.1, -3.5, 0xff62a8], [-7.2, .5, 0xffca4a], [-7.1, 4.2, 0xc974ff], [7.1, -4, 0xff7070], [7.2, 0, 0x62e8ff], [7.1, 4.4, 0xff9f48]]) {
    const fl = buildGardenFlower(col); fl.position.set(fxp, 0, fzp); scene.add(fl);
  }
  const fx = new Fx(scene, ctx.renderer.preset.particles, 600);
  const moonDisc = new THREE.Mesh(new THREE.SphereGeometry(2.2, 24, 16), new THREE.MeshBasicMaterial({ color: 0xb0d4f8 }));
  moonDisc.position.set(9, 9, -23); scene.add(moonDisc);

  const player = new THREE.Group(); player.position.set(0, .2, 5.7); scene.add(player);
  const fallback = new THREE.Mesh(new THREE.ConeGeometry(.3, .8, 12), new THREE.MeshStandardMaterial({ color: 0xb382da })); player.add(fallback);
  let disposed = false;
  model('gnome', { height: .95 }).then(figure => {
    if (disposed) return; figure.traverse(o => { o.userData.sharedAsset = true; });
    figure.position.y = -.2; player.add(figure); fallback.visible = false;
  }).catch(() => {});
  const launcher = new THREE.Mesh(new THREE.CylinderGeometry(.09, .16, .5, 10), new THREE.MeshStandardMaterial({ color: 0x92cfff, metalness: .65, roughness: .25 }));
  launcher.rotation.x = Math.PI / 2; launcher.position.set(0, .34, -.35); player.add(launcher);

  const boltGeo = new THREE.SphereGeometry(.11, 10, 8), boltMat = new THREE.MeshBasicMaterial({ color: 0xecff9c, toneMapped: false });
  const segGeo = new THREE.SphereGeometry(.26, 14, 10);
  const bodyMat = new THREE.MeshPhysicalMaterial({ color: 0xd9325c, emissive: 0x660b24, emissiveIntensity: .15, roughness: .55, clearcoat: .18 });
  const headMat = new THREE.MeshPhysicalMaterial({ color: 0x3ef0a8, emissive: 0x0b6b42, emissiveIntensity: .55, roughness: .2, clearcoat: 1 });
  const legMat = new THREE.MeshStandardMaterial({ color: 0xffd24c, roughness: .4 });
  const mushroomStem = new THREE.CylinderGeometry(.09, .14, .28, 8);
  const mushroomCap = new THREE.SphereGeometry(.28, 12, 8);
  const mushroomStemMat = new THREE.MeshStandardMaterial({ color: 0xf0e4c8, roughness: .6 });
  const mushroomCapMat = new THREE.MeshStandardMaterial({ color: 0xffaa38, emissive: 0x7a3408, emissiveIntensity: .35, roughness: .32 });
  const poisonCapMat = new THREE.MeshStandardMaterial({ color: 0xaa38ff, emissive: 0x48088a, emissiveIntensity: .55, roughness: .3 });

  let mushrooms = [], worms = [], shots = [], spider = null, spiderAnim = null;
  let score = 0, lives = 3, level = 1, state = 'ready', elapsed = 0, stepTimer = 0, shotTimer = 0, spiderTimer = 7, invuln = 0, shotsFired = 0, splits = 0;

  function hud() { ctx.hud({ score, hi: Save.hi(id), level: `PATCH ${level}`, lives: '♥'.repeat(Math.max(0, lives)), title: 'GARDEN WYRM' }); }
  function makeMushroom(x, z, poison = false) {
    const group = new THREE.Group(); group.position.set(x, 0, z);
    const stem = new THREE.Mesh(mushroomStem, mushroomStemMat); stem.position.y = .15; group.add(stem);
    const cap = new THREE.Mesh(mushroomCap, poison ? poisonCapMat : mushroomCapMat); cap.scale.y = .52; cap.position.y = .34; group.add(cap);
    for (let i = 0; i < 3; i++) {
      const dot = new THREE.Mesh(new THREE.SphereGeometry(.05, 6, 4), mushroomStemMat);
      dot.position.set(Math.cos(i * 2.1) * .16, .42, Math.sin(i * 2.1) * .16); group.add(dot);
    }
    scene.add(group);
    mushrooms.push({ mesh: group, x, z, hp: 4, poison });
  }
  function makePiece(x, z, isHead = false) {
    const grp = new THREE.Group(); grp.position.set(x, .32, z);
    const body = new THREE.Mesh(segGeo, isHead ? headMat : bodyMat); grp.add(body);
    const legs = [];
    for (const sx of [-1, 1]) {
      const l = new THREE.Mesh(new THREE.BoxGeometry(.18, .05, .05), legMat);
      l.position.set(sx * .24, -.12, 0); grp.add(l); legs.push(l);
    }
    if (isHead) {
      for (const sx of [-1, 1]) {
        const eye = new THREE.Mesh(new THREE.SphereGeometry(.065, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffffff }));
        eye.position.set(sx * .11, .1, .21); grp.add(eye);
      }
    }
    grp.userData.body = body; grp.userData.legs = legs;
    scene.add(grp);
    return grp;
  }
  function makeWorm(length, x, z, dir = 1) {
    const pieces = [];
    for (let i = 0; i < length; i++) pieces.push(makePiece(x - i * .52 * dir, z, i === 0));
    worms.push({ pieces, dir, diving: false });
  }
  function clearLevel() {
    for (const w of worms) for (const mesh of w.pieces) scene.remove(mesh); worms = [];
    for (const m of mushrooms) scene.remove(m.mesh); mushrooms = [];
    for (const s of shots) scene.remove(s.mesh); shots = [];
    if (spider) { scene.remove(spider.mesh); spider = null; spiderAnim = null; }
  }
  function build() {
    clearLevel(); player.position.set(0, .2, 5.7);
    for (let i = 0; i < 24 + level * 2; i++) {
      const x = Math.round((Math.random() * 12 - 6) * 2) / 2, z = Math.round((Math.random() * 9 - 5) * 2) / 2;
      if (z > 3.6 && Math.abs(x) < 1.2) continue;
      makeMushroom(x, z, i % 11 === 0 && level > 1);
    }
    for (let i = 0; i < 2 + Math.min(2, Math.floor(level / 3)); i++) makeWorm(6 + Math.min(3, level), i % 2 ? -5.3 : 5.3, -5.8 + i * .65, i % 2 ? 1 : -1);
    spiderTimer = 7; stepTimer = .25; hud(); Audio.sfx('levelup');
  }
  function fire() {
    if (shotTimer > 0) return;
    shotTimer = .15; shotsFired++;
    const mesh = new THREE.Mesh(boltGeo, boltMat); mesh.position.set(player.position.x, .48, player.position.z - .45);
    scene.add(mesh); shots.push({ mesh }); Audio.sfx('pew');
  }
  function hurt() { if (invuln > 0) return; lives--; invuln = 2; fx.explosion(player.position, 0xc688ea, .6); Audio.sfx('die'); player.position.x = 0; hud(); if (lives <= 0) { state = 'over'; ctx.gameOver(score); } }
  function splitWorm(worm, index) {
    const hit = worm.pieces[index], p = hit.position.clone();
    scene.remove(hit); worm.pieces.splice(index, 1); splits++; score += index === 0 ? 100 : 50;
    ctx.hud({ score }); fx.burst(p, 0xffa9d9, 18); Audio.sfx('hit'); makeMushroom(p.x, p.z);
    if (index > 0 && index < worm.pieces.length) {
      const tail = worm.pieces.splice(index);
      tail[0].userData.body.material = headMat;
      worms.push({ pieces: tail, dir: -worm.dir, diving: false });
    }
    if (!worm.pieces.length) worms.splice(worms.indexOf(worm), 1);
    else if (index === 0) worm.pieces[0].userData.body.material = headMat;
    if (score >= 12000) ctx.achieve(`${id}:score`);
  }
  function march() {
    for (const w of worms) {
      if (!w.pieces.length) continue;
      const head = w.pieces[0], nextX = head.position.x + w.dir * .52;
      const hitShroom = mushrooms.find(m => Math.abs(m.x - nextX) < .4 && Math.abs(m.z - head.position.z) < .42);
      if (hitShroom?.poison) w.diving = true;
      const blocked = w.diving || Math.abs(nextX) > 6.4 || !!hitShroom;
      const old = w.pieces.map(p => p.position.clone());
      if (blocked) { w.dir *= -1; head.position.z += .52; if (head.position.z > 5.7) w.diving = false; }
      else head.position.x = nextX;
      if (head.position.z > 5.8) { head.position.z = -5.8; head.position.x = clamp(head.position.x, -6, 6); }
      for (let i = 1; i < w.pieces.length; i++) w.pieces[i].position.copy(old[i - 1]);
    }
  }
  function update(dt) {
    if (state !== 'playing') return;
    dt = Math.min(dt, .05); elapsed += dt; stepTimer -= dt; shotTimer -= dt; spiderTimer -= dt; invuln -= dt;
    const ax = Input.axis().x;
    player.position.x = clamp(player.position.x + ax * dt * 6.2, -6.3, 6.3);
    player.position.z = clamp(player.position.z - Input.axis().y * dt * 3.5, 3.8, 6.1);
    player.visible = invuln <= 0 || Math.floor(elapsed * 12) % 2 === 0;
    if (Input.down('fire') || Input.pressed('fire')) fire();
    if (stepTimer <= 0) { march(); stepTimer = Math.max(.09, .3 - level * .018); }
    for (const w of worms) w.pieces.forEach((p, idx) => p.userData.legs?.forEach((l, li) => { l.rotation.z = Math.sin(elapsed * 20 + idx + li * 3) * .35; }));

    if (spiderTimer <= 0 && !spider) {
      const mesh = new THREE.Group(); mesh.position.set(-6.7, .32, 4.3); scene.add(mesh);
      const base = new THREE.Mesh(new THREE.OctahedronGeometry(.28, 1), new THREE.MeshStandardMaterial({ color: 0x3b2256 })); mesh.add(base);
      spider = { mesh, dir: 1 };
      model('emperor_scorpion', { height: .72 }).then(figure => {
        if (disposed || spider?.mesh !== mesh) return; figure.traverse(o => { o.userData.sharedAsset = true; });
        mesh.add(figure); base.visible = false; spiderAnim = new Animator(figure); spiderAnim.play('Walk');
      }).catch(() => {});
      spiderTimer = 11;
    }
    if (spider) {
      spiderAnim?.update(dt);
      spider.mesh.position.x += spider.dir * dt * 2.8;
      spider.mesh.position.z = 4.5 + Math.sin(elapsed * 4.5) * .9;
      spider.mesh.position.y = .32 + Math.abs(Math.sin(elapsed * 9)) * .3;
      if (Math.abs(spider.mesh.position.x) > 6.5) { scene.remove(spider.mesh); spider = null; spiderAnim = null; }
      else if (spider.mesh.position.distanceTo(player.position) < .6) hurt();
    }
    for (let i = shots.length - 1; i >= 0; i--) {
      const shot = shots[i]; shot.mesh.position.z -= dt * 13;
      if (shot.mesh.position.z < -7) { scene.remove(shot.mesh); shots.splice(i, 1); continue; }
      if (spider && shot.mesh.position.distanceTo(spider.mesh.position) < .5) {
        const close = spider.mesh.position.distanceTo(player.position) < 2.2;
        score += close ? 900 : 300; if (close) ctx.achieve(`${id}:spider`);
        fx.explosion(spider.mesh.position, 0x9b5cff, .5); Audio.sfx('pop');
        scene.remove(spider.mesh); spider = null; spiderAnim = null;
        scene.remove(shot.mesh); shots.splice(i, 1); ctx.hud({ score }); continue;
      }
      const mushroom = mushrooms.find(m => Math.abs(m.x - shot.mesh.position.x) < .35 && Math.abs(m.z - shot.mesh.position.z) < .35);
      if (mushroom) {
        mushroom.hp--; fx.burst(shot.mesh.position, 0xffaa44, 5);
        mushroom.mesh.scale.setScalar(.55 + mushroom.hp * .12);
        if (mushroom.hp <= 0) { scene.remove(mushroom.mesh); mushrooms.splice(mushrooms.indexOf(mushroom), 1); score += 10; ctx.hud({ score }); }
        scene.remove(shot.mesh); shots.splice(i, 1); continue;
      }
      let hit = false;
      for (const worm of [...worms]) {
        const index = worm.pieces.findIndex(p => p.position.distanceTo(shot.mesh.position) < .38);
        if (index >= 0) { splitWorm(worm, index); hit = true; break; }
      }
      if (hit) { scene.remove(shot.mesh); shots.splice(i, 1); }
    }
    for (const w of worms) if (w.pieces.some(p => p.position.distanceTo(player.position) < .44)) hurt();
    if (!worms.length) { level++; build(); }
    playerAv.update(dt, Input.axis(), Input.down('fire'), Input.down('alt'));
    fx.update(dt, camera);
  }
  return { id, title: 'GARDEN WYRM', scene, camera,
    start() { state = 'playing'; Save.countPlay(id); ctx.achieve(`${id}:play`); build(); },
    update, render() {}, pause() { state = 'paused'; }, resume() { if (state === 'paused') state = 'playing'; },
    restart() { score = 0; lives = 3; level = 1; elapsed = 0; shotsFired = splits = 0; state = 'playing'; build(); },
    dispose() { disposed = true; playerAv.dispose(); fx.dispose(); disposeTree(scene); boltGeo.dispose(); boltMat.dispose(); segGeo.dispose(); bodyMat.dispose(); headMat.dispose(); legMat.dispose(); mushroomStem.dispose(); mushroomCap.dispose(); },
    qa() { return { id, score, lives, level, state, player: player.position.toArray(), shotsFired, splits, worms: worms.length, segments: worms.reduce((n, w) => n + w.pieces.length, 0), mushrooms: mushrooms.length, elapsed }; },
  };
}

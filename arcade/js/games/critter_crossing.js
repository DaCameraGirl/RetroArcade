import * as THREE from 'three';
import { Input } from '../core/input.js';
import { Audio } from '../core/audio.js';
import { Save } from '../core/save.js';
import { Fx, glowSprite } from '../core/fx.js';
import { model, pbr, disposeTree, Animator } from '../core/assets.js';
import { attachArcadePlayerAvatar } from '../lobby/avatar.js';

const clamp = THREE.MathUtils.clamp;

function buildFrog(scale = 1) {
  const g = new THREE.Group();
  const green = new THREE.MeshPhysicalMaterial({ color: 0x3ae84f, emissive: 0x0d5c18, emissiveIntensity: .3, roughness: .28, clearcoat: .75 });
  const bellyMat = new THREE.MeshStandardMaterial({ color: 0xc2f580, roughness: .5 });
  const eyeWhite = new THREE.MeshBasicMaterial({ color: 0xfff8d8 });
  const pupilMat = new THREE.MeshBasicMaterial({ color: 0x101820 });
  const body = new THREE.Mesh(new THREE.SphereGeometry(.28, 16, 12), green);
  body.scale.set(1.15, .75, 1.32); body.position.y = .22; g.add(body);
  const belly = new THREE.Mesh(new THREE.SphereGeometry(.21, 12, 8), bellyMat);
  belly.scale.set(1.05, .45, 1.1); belly.position.set(0, .14, .03); g.add(belly);
  for (const sx of [-1, 1]) {
    const bulge = new THREE.Mesh(new THREE.SphereGeometry(.095, 12, 8), green);
    bulge.position.set(sx * .16, .39, -.17); g.add(bulge);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(.07, 10, 8), eyeWhite);
    eye.position.set(sx * .17, .41, -.22); g.add(eye);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(.036, 8, 6), pupilMat);
    pupil.position.set(sx * .17, .41, -.27); g.add(pupil);
  }
  const hindLegs = [];
  for (const sx of [-1, 1]) {
    const leg = new THREE.Group(); leg.position.set(sx * .24, .16, .16);
    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(.06, .18, 4, 8), green);
    thigh.rotation.x = Math.PI / 3; thigh.rotation.z = sx * -.35; thigh.position.set(sx * .06, -.02, .08); leg.add(thigh);
    const foot = new THREE.Mesh(new THREE.BoxGeometry(.14, .04, .18), green);
    foot.position.set(sx * .11, -.11, .02); leg.add(foot);
    g.add(leg); hindLegs.push(leg);
    const arm = new THREE.Mesh(new THREE.CapsuleGeometry(.045, .14, 4, 8), green);
    arm.position.set(sx * .23, .12, -.16); arm.rotation.x = -.3; g.add(arm);
  }
  g.userData.hindLegs = hindLegs;
  g.scale.setScalar(scale);
  return g;
}

export function createCritterCrossing(ctx) {
  const id = 'critter-crossing';
  const scene = new THREE.Scene(); scene.background = new THREE.Color('#29383e'); scene.fog = new THREE.Fog('#29383e', 16, 38);
  scene.add(new THREE.HemisphereLight(0xd6dfdf, 0x475651, 1.62));
  const moon = new THREE.DirectionalLight(0xd2e7ff, 1.9); moon.position.set(-5, 10, 4); scene.add(moon);
  const camera = new THREE.PerspectiveCamera(52, innerWidth / innerHeight, .1, 70);
  camera.position.set(0, 10.6, 14.5);
  const playerAv = attachArcadePlayerAvatar(scene, Save.settings.avatar, { name: 'Critter Crossing player', position: [-7.6, -0.5, 7.6], rotationY: Math.PI - 0.5, scale: 1.45, grip: 'relaxed' }); camera.lookAt(0, 0, 0);
  const fx = new Fx(scene, ctx.renderer.preset.particles, 500);

  const roadMat = pbr('asphalt', { repeat: 3, color: 0x627494 });
  const waterMat = new THREE.MeshPhysicalMaterial({ color: 0x0e5ca8, emissive: 0x052852, emissiveIntensity: .45, metalness: .35, roughness: .14, clearcoat: 1 });
  const woodMat = pbr('wood', { repeat: 2, color: 0xa67c56 });
  const ground = new THREE.Mesh(new THREE.BoxGeometry(15.2, .24, 15.2), pbr('grass', { repeat: 6, color: 0x637b59, roughness: .95 }));
  ground.position.y = -.18; scene.add(ground);
  const road = new THREE.Mesh(new THREE.BoxGeometry(14.6, .04, 5.2), roadMat); road.position.set(0, -.04, 2.35); scene.add(road);
  const river = new THREE.Mesh(new THREE.BoxGeometry(14.6, .08, 4.9), waterMat); river.position.set(0, -.05, -3.15); scene.add(river);
  // Shimmering river ripple bands.
  const ripples = [];
  for (let i = 0; i < 6; i++) {
    const r = new THREE.Mesh(new THREE.BoxGeometry(14, .01, .06), new THREE.MeshBasicMaterial({ color: 0x6be0ff, transparent: true, opacity: .3 }));
    r.position.set(0, .0, -1.2 - i * .78); scene.add(r); ripples.push(r);
  }
  for (const z of [.45, 1.65, 2.85, 4.05]) for (let x = -6; x < 7; x += 2.1) {
    const mark = new THREE.Mesh(new THREE.BoxGeometry(.8, .008, .045), new THREE.MeshBasicMaterial({ color: 0xf4dc8a }));
    mark.position.set(x, -.015, z); scene.add(mark);
  }
  for (const x of [-7.1, 7.1]) {
    const curb = new THREE.Mesh(new THREE.BoxGeometry(.12, .16, 13.5), new THREE.MeshStandardMaterial({ color: 0x4ad6ff, emissive: 0x155b7a, emissiveIntensity: .7 }));
    curb.position.set(x, .08, 0); scene.add(curb);
  }

  const hero = new THREE.Group(); hero.position.set(0, .14, 5.75); scene.add(hero);
  const frog = buildFrog(1.05); hero.add(frog);
  const heroRing = new THREE.Mesh(new THREE.TorusGeometry(.48, .04, 8, 24), new THREE.MeshBasicMaterial({ color: 0xffe47a, toneMapped: false }));
  heroRing.rotation.x = Math.PI / 2; heroRing.position.y = -.06; hero.add(heroRing);
  const heroGlow = glowSprite('#78ff8c', 1.1, .2); heroGlow.position.y = .15; hero.add(heroGlow);

  const traffic = [], platforms = [], dens = [];
  let disposed = false;
  const carNames = ['car', 'taxi', 'sports', 'truck'];
  for (let lane = 0; lane < 4; lane++) {
    const z = .8 + lane * 1.15, dir = lane % 2 ? -1 : 1;
    for (let n = 0; n < 3; n++) {
      const mesh = new THREE.Group(); mesh.position.set(-5.5 + n * 4.6 + (lane % 2) * 1.2, .26, z); scene.add(mesh);
      const shell = new THREE.Mesh(new THREE.BoxGeometry(1.2, .38, .65), new THREE.MeshPhysicalMaterial({ color: [0xff655a, 0xfec35b, 0x6cd8ff, 0xc9a7ef][lane], metalness: .5, roughness: .3, clearcoat: 1 })); mesh.add(shell);
      const light = glowSprite(dir > 0 ? '#ffeaaa' : '#ff6868', .55, .55); light.position.set(dir * .62, .1, 0); mesh.add(light);
      traffic.push({ mesh, z, dir, speed: 1.9 + lane * .42, width: .95 });
      model(carNames[(lane + n) % 4], { height: .6 }).then(figure => {
        if (disposed) return; figure.traverse(o => { o.userData.sharedAsset = true; });
        figure.rotation.y = dir > 0 ? Math.PI / 2 : -Math.PI / 2; figure.position.y = -.27; mesh.add(figure); shell.visible = false;
      }).catch(() => {});
    }
  }
  const turtleMat = new THREE.MeshStandardMaterial({ color: 0xd9733b, roughness: .45 });
  const shellRingMat = new THREE.MeshStandardMaterial({ color: 0x39b664, roughness: .5 });
  const gatorAnims = [];
  for (let lane = 0; lane < 3; lane++) {
    const z = -1.7 - lane * 1.25, dir = lane % 2 ? -1 : 1;
    const isTurtles = lane === 1;
    for (let n = 0; n < 4; n++) {
      const mesh = new THREE.Group(); mesh.position.set(-6 + n * 3.8 + (lane % 2) * 1.3, .08, z); scene.add(mesh);
      if (isTurtles) {
        for (const tx of [-.52, 0, .52]) {
          const shell = new THREE.Mesh(new THREE.SphereGeometry(.28, 12, 8, 0, Math.PI * 2, 0, Math.PI * .55), turtleMat);
          shell.scale.set(1, .65, 1.15); shell.position.x = tx; mesh.add(shell);
          const rim = new THREE.Mesh(new THREE.TorusGeometry(.24, .04, 6, 12), shellRingMat);
          rim.rotation.x = Math.PI / 2; rim.position.set(tx, .03, 0); mesh.add(rim);
        }
        platforms.push({ mesh, z, dir, speed: 1.25, width: 1.05, divePeriod: 7.5, diveOffset: n * 1.9, submerged: false });
      } else if (lane === 2 && n === 3) {
        // GLB Factory animated river gator platform
        const log = new THREE.Mesh(new THREE.CylinderGeometry(.24, .28, 2.3, 10), woodMat);
        log.rotation.z = Math.PI / 2; mesh.add(log);
        model('gator', { height: .65 }).then(fig => {
          if (disposed) return; fig.traverse(o => { o.userData.sharedAsset = true; });
          fig.rotation.y = dir > 0 ? Math.PI / 2 : -Math.PI / 2; fig.position.y = .02;
          mesh.add(fig); log.visible = false;
          const a = new Animator(fig); a.play('Walk'); gatorAnims.push(a);
        }).catch(() => {});
        platforms.push({ mesh, z, dir, speed: 1.05 + lane * .25, width: 1.25, divePeriod: 0, submerged: false });
      } else {
        const log = new THREE.Mesh(new THREE.CylinderGeometry(.28, .32, 2.45, 12), woodMat);
        log.rotation.z = Math.PI / 2; mesh.add(log);
        const wake = glowSprite('#7ae0ff', .95, .15); wake.position.y = -.05; mesh.add(wake);
        platforms.push({ mesh, z, dir, speed: 1.05 + lane * .25, width: 1.3, divePeriod: 0, submerged: false });
      }
    }
  }
  for (let i = 0; i < 5; i++) {
    const x = -5.6 + i * 2.8, mesh = new THREE.Group(); mesh.position.set(x, .07, -5.85); scene.add(mesh);
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(.62, .62, .06, 18), new THREE.MeshStandardMaterial({ color: 0x628d60, emissive: 0x243820, emissiveIntensity: .18, roughness: .74 }));
    mesh.add(pad);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(.56, .06, 10, 20), new THREE.MeshBasicMaterial({ color: 0x80ffbc, toneMapped: false }));
    ring.rotation.x = Math.PI / 2; ring.position.y = .04; mesh.add(ring);
    const seatedFrog = buildFrog(.7); seatedFrog.position.y = .05; seatedFrog.rotation.y = Math.PI; seatedFrog.visible = false; mesh.add(seatedFrog);
    const light = glowSprite('#70ffb0', 1.2, .25); light.position.y = .15; mesh.add(light);
    dens.push({ mesh, ring, seatedFrog, light, x, occupied: false });
  }

  const rainCount = ctx.renderer.preset.particles > 1 ? 220 : 100, rainPos = new Float32Array(rainCount * 3);
  for (let i = 0; i < rainCount; i++) { rainPos[i * 3] = Math.random() * 18 - 9; rainPos[i * 3 + 1] = Math.random() * 9; rainPos[i * 3 + 2] = Math.random() * 18 - 9; }
  const rainGeo = new THREE.BufferGeometry(); rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
  const rain = new THREE.Points(rainGeo, new THREE.PointsMaterial({ color: 0xa8d8ff, size: .035, transparent: true, opacity: .5 })); scene.add(rain);

  let score = 0, lives = 3, level = 1, state = 'ready', elapsed = 0, roundTimer = 45, invuln = 0, homes = 0, hopCooldown = 0, hopAnim = 0, shotsFired = 0, rides = 0;
  function hud() { ctx.hud({ score, hi: Save.hi(id), level: `ROUND ${level} · ${Math.ceil(roundTimer)}s`, lives: '♥'.repeat(Math.max(lives, 0)), title: 'CRITTER CROSSING' }); }
  function resetHero() { hero.position.set(0, .14, 5.75); hero.rotation.y = 0; roundTimer = 45; invuln = 1.2; hopAnim = 0; hud(); }
  function hurt() { if (invuln > 0) return; lives--; Audio.sfx('splash'); fx.explosion(hero.position, 0x80ffaa, .55); if (lives <= 0) { state = 'over'; ctx.gameOver(score); return; } resetHero(); }
  function home() {
    const den = dens.find(d => Math.abs(d.x - hero.position.x) < .75);
    if (!den || den.occupied) { hurt(); return; }
    den.occupied = true; den.ring.material.color.set('#ffe178'); den.seatedFrog.visible = true;
    homes++; score += 500 + Math.ceil(roundTimer) * 10; fx.burst(den.mesh.position, 0xffe27e, 35); Audio.sfx('cheer'); ctx.hud({ score });
    if (homes === 5) {
      ctx.achieve(`${id}:dens`); level++; homes = 0;
      dens.forEach(d => { d.occupied = false; d.ring.material.color.set('#80ffbc'); d.seatedFrog.visible = false; });
      traffic.forEach(t => t.speed *= 1.12); platforms.forEach(l => l.speed *= 1.08);
    }
    resetHero();
  }
  function update(dt) {
    if (state !== 'playing') return; dt = Math.min(dt, .05); elapsed += dt; roundTimer -= dt; invuln -= dt; hopCooldown -= dt;
    for (const a of gatorAnims) a.update(dt);
    hopAnim = Math.max(0, hopAnim - dt * 5.8);
    const dir = Input.dir4() || (Input.pressed('fire') ? 'up' : null);
    if (dir && hopCooldown <= 0) {
      hero.position.x += dir === 'left' ? -1.1 : dir === 'right' ? 1.1 : 0;
      hero.position.z += dir === 'up' ? -1.12 : dir === 'down' ? 1.12 : 0;
      hero.position.x = clamp(hero.position.x, -6.5, 6.5); hero.position.z = clamp(hero.position.z, -6.3, 6.25);
      hero.rotation.y = dir === 'left' ? Math.PI / 2 : dir === 'right' ? -Math.PI / 2 : dir === 'down' ? Math.PI : 0;
      hopCooldown = .17; hopAnim = 1; shotsFired++; Audio.sfx('hop');
    }
    hero.position.y = .14 + Math.sin(hopAnim * Math.PI) * .38;
    frog.userData.hindLegs.forEach(l => { l.rotation.x = -hopAnim * .75; });
    for (const t of traffic) { t.mesh.position.x += t.dir * t.speed * dt; if (t.mesh.position.x > 8) t.mesh.position.x = -8; if (t.mesh.position.x < -8) t.mesh.position.x = 8; }
    for (const l of platforms) {
      l.mesh.position.x += l.dir * l.speed * dt;
      if (l.mesh.position.x > 8.8) l.mesh.position.x = -8.8; if (l.mesh.position.x < -8.8) l.mesh.position.x = 8.8;
      if (l.divePeriod > 0) {
        const phase = ((elapsed + l.diveOffset) % l.divePeriod) / l.divePeriod;
        l.submerged = phase > .76;
        l.mesh.position.y = l.submerged ? -.34 : phase > .62 ? .03 + Math.sin(elapsed * 22) * .04 : .08;
      }
    }
    for (let i = 0; i < ripples.length; i++) ripples[i].position.x = Math.sin(elapsed * 1.4 + i) * .4;
    for (let i = 0; i < rainCount; i++) { rainPos[i * 3 + 1] -= dt * 6; if (rainPos[i * 3 + 1] < .15) { rainPos[i * 3 + 1] = 8.5; rainPos[i * 3] = Math.random() * 18 - 9; } }
    rainGeo.attributes.position.needsUpdate = true;

    if (hero.position.z < -1.15 && hero.position.z > -5.2) {
      const riding = platforms.find(l => !l.submerged && Math.abs(hero.position.z - l.z) < .54 && Math.abs(hero.position.x - l.mesh.position.x) < l.width);
      if (riding) { hero.position.x += riding.dir * riding.speed * dt; rides++; if (Math.abs(hero.position.x) > 6.7) hurt(); }
      else hurt();
    }
    if (hero.position.z > .25 && hero.position.z < 4.9) {
      if (traffic.some(t => Math.abs(hero.position.z - t.z) < .48 && Math.abs(hero.position.x - t.mesh.position.x) < t.width)) hurt();
    }
    if (hero.position.z < -5.35) home();
    if (roundTimer <= 0) hurt();
    playerAv.update(dt, Input.axis(), Input.down('fire'), Input.down('alt'));
    fx.update(dt, camera); hud();
  }
  return { id, title: 'CRITTER CROSSING', scene, camera,
    start() { state = 'playing'; Save.countPlay(id); ctx.achieve(`${id}:play`); hud(); },
    update, render() {}, pause() { state = 'paused'; }, resume() { if (state === 'paused') state = 'playing'; },
    restart() { score = 0; lives = 3; level = 1; elapsed = 0; homes = 0; rides = 0; dens.forEach(d => { d.occupied = false; d.ring.material.color.set('#80ffbc'); d.seatedFrog.visible = false; }); state = 'playing'; resetHero(); },
    dispose() { disposed = true; playerAv.dispose(); fx.dispose(); disposeTree(scene); },
    qa() { return { id, score, lives, level, state, player: hero.position.toArray(), modelLoaded: true, frogLoaded: true, homes, roundTimer, rides, shotsFired, occupiedDens: dens.filter(d => d.occupied).length, traffic: traffic.length, logs: platforms.length, elapsed }; },
  };
}

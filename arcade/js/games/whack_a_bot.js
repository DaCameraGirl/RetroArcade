import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { Input } from '../core/input.js';
import { Audio } from '../core/audio.js';
import { Save } from '../core/save.js';
import { Fx } from '../core/fx.js';
import { model, pbr, canvasTexture, disposeTree, Animator } from '../core/assets.js';
import { attachArcadePlayerAvatar } from '../lobby/avatar.js';

const clamp = THREE.MathUtils.clamp;

const BOARD_CONFIGS = [
  { name: 'CLASSIC 3×3', coords: [[-2.4, -2.4], [0, -2.4], [2.4, -2.4], [-2.4, 0], [0, 0], [2.4, 0], [-2.4, 2.4], [0, 2.4], [2.4, 2.4]] },
  { name: 'TWIN BANKS 3×4', coords: [[-3.3, -2.2], [-1.3, -2.2], [1.3, -2.2], [3.3, -2.2], [-3.3, 0], [-1.3, 0], [1.3, 0], [3.3, 0], [-3.3, 2.2], [-1.3, 2.2], [1.3, 2.2], [3.3, 2.2]] },
  { name: 'DIAMOND RING', coords: [[0, -3.2], [-2.2, -1.6], [2.2, -1.6], [-3.4, 0], [0, 0], [3.4, 0], [-2.2, 1.6], [2.2, 1.6], [0, 3.2]] },
  { name: 'OVERDRIVE 4×4', coords: [[-3.0, -3.0], [-1.0, -3.0], [1.0, -3.0], [3.0, -3.0], [-3.0, -1.0], [-1.0, -1.0], [1.0, -1.0], [3.0, -1.0], [-3.0, 1.0], [-1.0, 1.0], [1.0, 1.0], [3.0, 1.0], [-3.0, 3.0], [-1.0, 3.0], [1.0, 3.0], [3.0, 3.0]] },
  { name: 'CROSSFIRE 5-STAR', coords: [[0, -3.3], [-2.8, -1.2], [2.8, -1.2], [-1.8, 0], [0, 0], [1.8, 0], [-2.8, 1.6], [2.8, 1.6], [0, 3.2]] },
  { name: 'CIRCUIT RING', coords: [[0, -3.2], [2.2, -2.2], [3.2, 0], [2.2, 2.2], [0, 3.2], [-2.2, 2.2], [-3.2, 0], [-2.2, -2.2], [0, 0]] },
];

function botVoice(line, pitch = 0.65) {
  try {
    if (typeof speechSynthesis === 'undefined' || Save.settings.muted || speechSynthesis.speaking) return;
    const u = new SpeechSynthesisUtterance(line);
    u.pitch = pitch; u.rate = 1.15;
    speechSynthesis.speak(u);
  } catch {}
}

const AI_LOGOS = [
  { code: 'CL', sym: '✳', bg: '#ea580c', fg: '#fff7ed' },
  { code: 'GPT', sym: '✺', bg: '#059669', fg: '#ecfdf5' },
  { code: 'GEM', sym: '✦', bg: '#2563eb', fg: '#eff6ff' },
  { code: 'GRK', sym: '⊘', bg: '#1e293b', fg: '#f8fafc' },
  { code: 'LL', sym: '∞', bg: '#7c3aed', fg: '#f5f3ff' },
];
let aiLogoIdx = 0;

function makeAiBadgeTex(kind) {
  const ai = AI_LOGOS[(aiLogoIdx++) % AI_LOGOS.length];
  return canvasTexture(128, 128, (g, w, h) => {
    g.fillStyle = kind === 'bomb' ? '#dc2626' : kind === 'gold' ? '#ca8a04' : ai.bg;
    g.fillRect(0, 0, w, h);
    g.strokeStyle = '#ffffff';
    g.lineWidth = 6;
    g.strokeRect(5, 5, w - 10, h - 10);
    g.fillStyle = kind === 'bomb' || kind === 'gold' ? '#ffffff' : ai.fg;
    g.font = 'bold 46px sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(kind === 'bomb' ? '⚠' : kind === 'gold' ? '★' : ai.sym, w / 2, h * 0.36);
    g.font = 'bold 28px monospace';
    g.fillText(kind === 'bomb' ? 'BUG' : kind === 'gold' ? 'VIP' : ai.code, w / 2, h * 0.74);
  });
}

function buildBotVisual(kind) {
  const g = new THREE.Group();
  const color = kind === 'gold' ? 0xffe048 : kind === 'bomb' ? 0xff3b52 : kind === 'boss' ? 0xc84bff : 0x48d8ff;
  const bodyMat = new THREE.MeshPhysicalMaterial({ color, emissive: color, emissiveIntensity: .35, metalness: .6, roughness: .22, clearcoat: .8 });
  const r = kind === 'boss' ? .52 : .35;
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(r * .85, r, r * 1.3, 12), bodyMat);
  torso.position.y = r * .65; g.add(torso);
  const badge = new THREE.Mesh(new THREE.PlaneGeometry(r * 1.15, r * 1.15), new THREE.MeshBasicMaterial({ map: makeAiBadgeTex(kind) }));
  badge.position.set(0, r * .7, r * .92); g.add(badge);
  const head = new THREE.Group(); head.position.y = r * 1.65; g.add(head);
  head.add(new THREE.Mesh(new RoundedBoxGeometry(r * 1.24, r * .91, r * 1.03, 3, r * .13), bodyMat));
  const bezel = new THREE.Mesh(new RoundedBoxGeometry(r * 1.10, r * .44, r * .12, 2, r * .048),
    new THREE.MeshStandardMaterial({ color: '#1e2a3a', roughness: .30, metalness: .54 }));
  bezel.position.set(0, r * .05, r * .50);
  head.add(bezel);
  for (const sx of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(r * .2, 8, 6), new THREE.MeshBasicMaterial({ color: kind === 'bomb' ? 0xd8bd72 : 0xffffff }));
    eye.position.set(sx * r * .31, r * .05, r * .58); head.add(eye);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(r * .22, r * .75, r * .22), bodyMat);
    arm.position.set(sx * r * 1.05, r * .75, 0); arm.rotation.z = sx * .45; g.add(arm);
  }
  const mouth = new THREE.Mesh(new THREE.BoxGeometry(r * .6, r * .16, r * .1), new THREE.MeshBasicMaterial({ color: 0x101420 }));
  mouth.position.set(0, -r * .22, r * .48); head.add(mouth);
  const ant = new THREE.Mesh(new THREE.CylinderGeometry(.03, .03, r * .7, 6), new THREE.MeshStandardMaterial({ color: 0xd0d8e8, metalness: .8 }));
  ant.position.y = r * .7; head.add(ant);
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(r * .18, 8, 6), new THREE.MeshBasicMaterial({ color: kind === 'bomb' ? 0xff2840 : 0x78ff9a }));
  bulb.position.y = r * 1.1; head.add(bulb);
  g.userData.updateBot = t => {
    head.rotation.z = Math.sin(t * 14) * .16;
    mouth.scale.y = 0.8 + Math.abs(Math.sin(t * 18)) * 0.9;
  };
  return g;
}

export function createWhackABot(ctx) {
  const id = 'whack-a-bot';
  const scene = new THREE.Scene(); scene.background = new THREE.Color('#2a2823'); scene.fog = new THREE.Fog('#2a2823', 16, 40);
  scene.add(new THREE.HemisphereLight(0xffe9cf, 0x56534c, 1.8));
  const key = new THREE.DirectionalLight(0xffeee0, 1.9); key.position.set(-5, 11, 7); scene.add(key);
  const camera = new THREE.PerspectiveCamera(48, innerWidth / innerHeight, .1, 70);
  camera.position.set(0, 9.8, 10.6);
  const playerAv = attachArcadePlayerAvatar(scene, Save.settings.avatar, { name: 'Whack-a-Bot player', position: [-4.6, -0.4, 5.6], rotationY: Math.PI - 0.55, scale: 1.35 }); camera.lookAt(0, .2, 0);
  const ray = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const playfield = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const intersection = new THREE.Vector3();

  const cabinetMat = pbr('wood', { repeat: 3, color: 0x53627d, roughness: .52 });
  const table = new THREE.Mesh(new RoundedBoxGeometry(9.2, .45, 9.2, 4, .16), cabinetMat);
  table.position.y = -.24; scene.add(table);
  const enclosure = new THREE.Mesh(new RoundedBoxGeometry(8.98, .92, 8.92, 4, .28),
    new THREE.MeshStandardMaterial({ color: '#243044', roughness: .40, metalness: .48 }));
  enclosure.position.y = -.64;
  scene.add(enclosure);
  const frontArt = canvasTexture(760, 170, (g, w, h) => {
    g.fillStyle = '#17273d'; g.fillRect(0, 0, w, h);
    for (let x = 12; x < w; x += 12) for (let y = 12; y < h; y += 12) {
      g.fillStyle = x % 3 ? '#304761' : '#264057'; g.fillRect(x, y, 4, 4);
    }
    g.strokeStyle = '#809bb2'; g.lineWidth = 3; g.strokeRect(8, 8, w - 16, h - 16);
    g.fillStyle = '#d6e5f2'; g.font = 'bold 55px Georgia'; g.textAlign = 'center';
    g.fillText('Whack-A-Bot', w / 2, 103);
  });
  const fascia = new THREE.Mesh(new THREE.PlaneGeometry(5.22, .62),
    new THREE.MeshBasicMaterial({ map: frontArt }));
  fascia.position.set(0, -.62, 4.475);
  scene.add(fascia);
  for (const [bx, bz, w, d, c] of [[0, -4.6, 9.4, .22, 0xc48b9f], [0, 4.6, 9.4, .22, 0x8fb3d9], [-4.6, 0, .22, 9.4, 0xc48b9f], [4.6, 0, .22, 9.4, 0x8fb3d9]]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(w, .32, d), new THREE.MeshStandardMaterial({ color: new THREE.Color(c).lerp(new THREE.Color(0x7f786e), .8), metalness: .56, roughness: .42 }));
    rail.position.set(bx, .12, bz); scene.add(rail);
  }

  const fx = new Fx(scene, ctx.renderer.preset.particles, 650);
  const boardGroup = new THREE.Group(); scene.add(boardGroup);

  // Mechanical mallet cursor
  const mallet = new THREE.Group(); mallet.position.set(0, 1.4, 0); scene.add(mallet);
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(.07, .096, 1.4, 16), pbr('wood', { color: 0x8d6b55, roughness: .46 }));
  handle.rotation.x = Math.PI / 2; handle.position.z = .7; mallet.add(handle);
  const head = new THREE.Mesh(new THREE.CylinderGeometry(.36, .36, .74, 26),
    new THREE.MeshPhysicalMaterial({ color: 0x3e526d, metalness: .56, roughness: .26, clearcoat: .4 }));
  head.rotation.z = Math.PI / 2; mallet.add(head);
  for (const sign of [-1, 1]) {
    const tip = new THREE.Mesh(new THREE.CylinderGeometry(.363, .397, .075, 26),
      new THREE.MeshStandardMaterial({ color: '#222d40', roughness: .86 }));
    tip.rotation.z = sign * Math.PI / 2;
    tip.position.x = sign * .387;
    mallet.add(tip);
  }

  const ringGeo = new THREE.TorusGeometry(.68, .08, 8, 22);
  const ringMat = new THREE.MeshBasicMaterial({ color: 0x8fb3d9, toneMapped: false });
  const pitGeo = new THREE.CylinderGeometry(.62, .62, .1, 20);
  const pitMat = new THREE.MeshBasicMaterial({ color: 0x05020a });

  let holes = [], round = 1, score = 0, lives = 3, combo = 0, timeLeft = 35, state = 'ready', elapsed = 0, spawnClock = .6, swing = 0, shotsFired = 0, whacks = 0, cursorX = 0, cursorZ = 0, disposed = false;
  let strike = null, lastSwing = null;

  const diffMult = () => Save.settings.difficulty === 'hard' ? 1.35 : Save.settings.difficulty === 'normal' ? .8 : 1.0;

  function hud() {
    ctx.hud({ score, hi: Save.hi(id), level: `ROUND ${round} · ${Math.ceil(timeLeft)}s · ×${Math.min(5, 1 + Math.floor(combo / 3))}`, lives: '♥'.repeat(Math.max(0, lives)), title: 'WHACK-A-BOT' });
  }

  function buildBoard() {
    for (const hole of holes) for (const bot of hole.holder.children) disposeTree(bot);
    while (boardGroup.children.length) boardGroup.remove(boardGroup.children[0]);
    holes = [];
    const cfg = BOARD_CONFIGS[(round - 1) % BOARD_CONFIGS.length];
    for (const [x, z] of cfg.coords) {
      const pit = new THREE.Mesh(pitGeo, pitMat); pit.position.set(x, .01, z); boardGroup.add(pit);
      const rim = new THREE.Mesh(ringGeo, ringMat); rim.rotation.x = Math.PI / 2; rim.position.set(x, .04, z); boardGroup.add(rim);
      const holder = new THREE.Group(); holder.position.set(x, -.8, z); holder.visible = false; boardGroup.add(holder);
      holes.push({ x, z, holder, active: false, kind: 'std', hp: 1, timer: 0, rise: 0, retract: 0 });
    }
    timeLeft = 35;
    spawnClock = .45;
    swing = 0;
    strike = lastSwing = null;
    hud();
    Audio.sfx('levelup');
  }

  function popBot(hole) {
    while (hole.holder.children.length) {
      const previous = hole.holder.children[0];
      hole.holder.remove(previous);
      disposeTree(previous);
    }
    const isBoss = round % 3 === 0 && !holes.some(h => h.active && h.kind === 'boss') && Math.random() < .25;
    const isBonus = round % 4 === 0;
    const r = Math.random();
    const kind = isBoss ? 'boss' : isBonus ? (r < .55 ? 'gold' : 'std') : r < .18 ? 'gold' : r < .32 ? 'bomb' : 'std';
    hole.kind = kind;
    hole.hp = kind === 'boss' ? 3 : 1;
    hole.active = true;
    hole.rise = 0;
    hole.timer = (kind === 'gold' ? 1.15 : kind === 'boss' ? 3.2 : 1.75) / diffMult() / (1 + round * .06);
    hole.holder.add(buildBotVisual(kind));
    hole.holder.visible = true;
    Audio.sfx('pop', { vol: .35 });
    if (kind === 'boss') botVoice('Mega bot online!', 0.5);
    else if (kind === 'gold') botVoice('Golden bot!', 1.4);
  }

  function whackAt(wx, wz) {
    let target, nearest = Infinity;
    for (const hole of holes) {
      if (!hole.active || hole.rise < .40) continue;
      const distance = (hole.x - wx) ** 2 + (hole.z - wz) ** 2;
      const reach = hole.kind === 'boss' ? .88 : .71;
      if (distance >= reach ** 2 || distance >= nearest) continue;
      target = hole;
      nearest = distance;
    }
    lastSwing = target?.kind ?? 'miss';
    if (target) {
      if (target.kind === 'bomb') {
        target.active = false; target.retract = .19;
        combo = 0; lives--; Audio.sfx('explode');
        fx.explosion(new THREE.Vector3(target.x, .5, target.z), 0xff3b52, 1.0);
        hud();
        if (lives <= 0) { state = 'over'; ctx.gameOver(score); }
        return;
      }
      target.hp--;
      whacks++;
      if (target.hp > 0) {
        Audio.sfx('brick'); fx.burst(new THREE.Vector3(target.x, .7, target.z), 0xc84bff, 10);
        return;
      }
      target.active = false; target.retract = .19;
      combo++;
      const mult = Math.min(5, 1 + Math.floor(combo / 3));
      const pts = (target.kind === 'gold' ? 350 : target.kind === 'boss' ? 600 : 100) * mult;
      score += pts;
      if (target.kind === 'gold') timeLeft += 2;
      if (combo >= 10) ctx.achieve(`${id}:combo`);
      if (score >= 12000) ctx.achieve(`${id}:score`);
      fx.burst(new THREE.Vector3(target.x, .6, target.z), target.kind === 'gold' ? 0xffe048 : 0x8fb3d9, 18);
      fx.ring(new THREE.Vector3(target.x, .1, target.z), 0xc48b9f, 1.1);
      Audio.sfx(target.kind === 'gold' ? 'power' : 'hit');
      if (target.kind === 'std' && whacks % 4 === 0) botVoice('Ouch! My circuits!', 0.75);
      hud();
    } else {
      combo = 0;
      hud();
    }
  }

  function update(dt) {
    if (state !== 'playing') return;
    dt = Math.min(dt, .05); elapsed += dt; timeLeft -= dt; spawnClock -= dt;
    swing = Math.max(0, swing - dt * 7);

    const a = Input.axis();
    if (Math.abs(a.x) + Math.abs(a.y) > .1) {
      cursorX = clamp(cursorX + a.x * dt * 8.5, -3.8, 3.8);
      cursorZ = clamp(cursorZ - a.y * dt * 8.5, -3.8, 3.8);
    } else if (Input.pointer.moved || Input.pointer.down) {
      camera.updateMatrixWorld();
      ray.setFromCamera(pointer.set(Input.pointer.ndcX, Input.pointer.ndcY), camera);
      if (ray.ray.intersectPlane(playfield, intersection)) {
        cursorX = clamp(intersection.x, -3.8, 3.8);
        cursorZ = clamp(intersection.z, -3.8, 3.8);
      }
    }
    if (swing <= 0 && (Input.pressed('fire') || Input.pointer.clicked)) {
      strike = { x: cursorX, z: cursorZ, landed: false };
      swing = 1;
      shotsFired++;
      Audio.sfx('whoosh', { vol: .5 });
    }
    mallet.position.set(swing > 0 ? strike.x : cursorX, 1.25 - Math.sin(swing * Math.PI) * .85, swing > 0 ? strike.z : cursorZ);
    mallet.rotation.x = -Math.sin(swing * Math.PI) * .95;

    if (strike && !strike.landed && swing <= .54) {
      strike.landed = true;
      whackAt(strike.x, strike.z);
    }

    if (spawnClock <= 0) {
      const free = holes.filter(h => !h.active && h.retract <= 0);
      if (free.length) popBot(free[Math.floor(Math.random() * free.length)]);
      spawnClock = Math.max(.28, (.95 - round * .08) / diffMult());
    }

    for (const h of holes) {
      if (h.retract > 0) {
        h.retract = Math.max(0, h.retract - dt);
        h.holder.position.y = -.82 + h.retract / .19 * 1.14;
        h.holder.visible = h.retract > 0;
        continue;
      }
      if (!h.active) continue;
      h.rise = Math.min(1, h.rise + dt * 7);
      h.holder.position.y = -.8 + h.rise * .85;
      h.holder.rotation.y = Math.sin(elapsed * 5 + h.x) * .25;
      h.holder.children[0]?.userData?.updateBot?.(elapsed + h.x);
      h.timer -= dt;
      if (h.timer <= 0) { h.active = false; h.retract = .19; }
    }

    if (timeLeft <= 0) {
      round++;
      buildBoard();
    }
    playerAv.update(dt, Input.axis(), Input.down('fire'));
    fx.update(dt, camera);
    hud();
  }

  return { id, title: 'WHACK-A-BOT', scene, camera,
    start() { state = 'playing'; Save.countPlay(id); ctx.achieve(`${id}:play`); buildBoard(); },
    update, render() {}, pause() { state = 'paused'; }, resume() { if (state === 'paused') state = 'playing'; },
    restart() { score = 0; lives = 3; round = 1; combo = 0; elapsed = 0; shotsFired = whacks = 0; state = 'playing'; buildBoard(); },
    dispose() { disposed = true; playerAv.dispose(); fx.dispose(); disposeTree(scene); ringGeo.dispose(); ringMat.dispose(); pitGeo.dispose(); pitMat.dispose(); },
    qa() { return { id, score, lives, level: round, state, holes: holes.length, activeBots: holes.filter(h => h.active).length, lastSwing, swingReady: swing <= 0,
      retracting: holes.filter(h => h.retract > 0).length, shotsFired, whacks, bullets: 0, player: [cursorX, 0, cursorZ], elapsed }; },
  };
}

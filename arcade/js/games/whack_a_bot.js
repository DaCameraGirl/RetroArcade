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
  { id: 'chatgpt',  code: 'GPT',  name: 'ChatGPT',  sym: '✺', bg: '#059669', fg: '#ecfdf5', hex: 0x10a37f, accent: 0x6ee7b7 },
  { id: 'claude',   code: 'CLD',  name: 'Claude',   sym: '✳', bg: '#c86a3a', fg: '#fff7ed', hex: 0xd97745, accent: 0xfcd3a1 },
  { id: 'gemini',   code: 'GEM',  name: 'Gemini',   sym: '✦', bg: '#3b66d4', fg: '#eff6ff', hex: 0x4f7df3, accent: 0xc4b5fd },
  { id: 'deepseek', code: 'DS',   name: 'DeepSeek', sym: '◈', bg: '#0369a1', fg: '#e0f2fe', hex: 0x0284c7, accent: 0x7dd3fc },
  { id: 'copilot',  code: 'CPL',  name: 'Copilot',  sym: '⋈', bg: '#0f766e', fg: '#f0fdfa', hex: 0x0d9488, accent: 0x99f6e4 },
];
let aiLogoIdx = 0;

function makeAiBadgeTex(kind, ai) {
  return canvasTexture(128, 128, (g, w, h) => {
    g.fillStyle = kind === 'bomb' ? '#b91c1c' : kind === 'gold' ? '#b8953f' : ai.bg;
    g.fillRect(0, 0, w, h);
    g.strokeStyle = kind === 'gold' ? '#fff4d6' : '#ffffff';
    g.lineWidth = 6;
    g.strokeRect(5, 5, w - 10, h - 10);
    g.fillStyle = kind === 'bomb' || kind === 'gold' ? '#ffffff' : ai.fg;
    g.font = 'bold 46px sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(kind === 'bomb' ? '⚠' : kind === 'gold' ? '★' : ai.sym, w / 2, h * 0.36);
    g.font = 'bold 26px monospace';
    g.fillText(kind === 'bomb' ? 'BUG' : kind === 'gold' ? 'VIP' : ai.code, w / 2, h * 0.74);
  });
}

function buildBotVisual(kind) {
  const ai = AI_LOGOS[(aiLogoIdx++) % AI_LOGOS.length];
  const g = new THREE.Group();
  g.userData.aiId = kind === 'bomb' ? 'bomb' : kind === 'gold' ? 'gold' : kind === 'boss' ? 'boss' : ai.id;
  const color = kind === 'gold' ? 0xd9b86c : kind === 'bomb' ? 0xd93a4f : kind === 'boss' ? 0x7c3aed : ai.hex;
  const accentCol = kind === 'gold' ? 0xfff3c4 : kind === 'bomb' ? 0xffb4b4 : kind === 'boss' ? 0xe9d5ff : ai.accent;
  const bodyMat = new THREE.MeshPhysicalMaterial({ color, emissive: color, emissiveIntensity: 0.22, metalness: 0.45, roughness: 0.26, clearcoat: 0.65 });
  const accentMat = new THREE.MeshStandardMaterial({ color: accentCol, emissive: accentCol, emissiveIntensity: 0.35, metalness: 0.5, roughness: 0.25 });
  const r = kind === 'boss' ? 0.52 : 0.36;

  const torso = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.86, r, r * 1.28, 14), bodyMat);
  torso.position.y = r * 0.64; g.add(torso);
  const badge = new THREE.Mesh(new THREE.PlaneGeometry(r * 1.18, r * 1.18), new THREE.MeshBasicMaterial({ map: makeAiBadgeTex(kind, ai) }));
  badge.position.set(0, r * 0.68, r * 0.92); g.add(badge);

  const head = new THREE.Group(); head.position.y = r * 1.65; g.add(head);
  head.add(new THREE.Mesh(new RoundedBoxGeometry(r * 1.26, r * 0.92, r * 1.04, 3, r * 0.14), bodyMat));
  const bezel = new THREE.Mesh(new RoundedBoxGeometry(r * 1.10, r * 0.44, r * 0.12, 2, r * 0.05),
    new THREE.MeshStandardMaterial({ color: '#141c2c', roughness: 0.28, metalness: 0.55 }));
  bezel.position.set(0, r * 0.06, r * 0.50);
  head.add(bezel);
  for (const sx of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(r * 0.19, 8, 6), new THREE.MeshBasicMaterial({ color: kind === 'bomb' ? 0xfcd34d : 0xf8fafc }));
    eye.position.set(sx * r * 0.30, r * 0.06, r * 0.58); head.add(eye);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(r * 0.22, r * 0.72, r * 0.22), bodyMat);
    arm.position.set(sx * r * 1.05, r * 0.74, 0); arm.rotation.z = sx * 0.45; g.add(arm);
  }
  const mouth = new THREE.Mesh(new THREE.BoxGeometry(r * 0.56, r * 0.14, r * 0.1), new THREE.MeshBasicMaterial({ color: 0x0f172a }));
  mouth.position.set(0, -r * 0.22, r * 0.48); head.add(mouth);

  // Distinct, recognizable AI silhouette crest on top of each bot's head
  let crest = null;
  if (kind === 'bomb') {
    crest = new THREE.Mesh(new THREE.ConeGeometry(r * 0.26, r * 0.7, 6), accentMat);
    crest.position.y = r * 0.85; head.add(crest);
  } else if (ai.id === 'chatgpt') {
    // Emerald swirl ring halo
    crest = new THREE.Mesh(new THREE.TorusGeometry(r * 0.34, r * 0.08, 8, 18), accentMat);
    crest.position.y = r * 0.90; crest.rotation.x = Math.PI / 4; head.add(crest);
  } else if (ai.id === 'claude') {
    // Terracotta sunburst crown rays
    crest = new THREE.Group();
    crest.position.y = r * 0.72;
    for (let i = 0; i < 6; i++) {
      const ray = new THREE.Mesh(new THREE.ConeGeometry(r * 0.08, r * 0.42, 5), accentMat);
      const a = (i / 6) * Math.PI * 2;
      ray.position.set(Math.cos(a) * r * 0.22, 0.08, Math.sin(a) * r * 0.22);
      ray.rotation.z = -Math.cos(a) * 0.55;
      ray.rotation.x = Math.sin(a) * 0.55;
      crest.add(ray);
    }
    head.add(crest);
  } else if (ai.id === 'gemini') {
    // Gleaming 4-point star gem
    crest = new THREE.Mesh(new THREE.OctahedronGeometry(r * 0.32, 0), accentMat);
    crest.scale.set(0.85, 1.35, 0.85);
    crest.position.y = r * 0.94; head.add(crest);
  } else if (ai.id === 'deepseek') {
    // Ocean dorsal whale fin crest
    crest = new THREE.Mesh(new THREE.ConeGeometry(r * 0.20, r * 0.62, 4), accentMat);
    crest.scale.set(0.45, 1, 1.25);
    crest.position.set(0, r * 0.76, -0.04); crest.rotation.x = -0.38; head.add(crest);
  } else {
    // Copilot twin aviation visor wings
    crest = new THREE.Group();
    crest.position.y = r * 0.76;
    for (const sx of [-1, 1]) {
      const wing = new THREE.Mesh(new THREE.BoxGeometry(r * 0.46, r * 0.14, r * 0.28), accentMat);
      wing.position.set(sx * r * 0.42, 0.06, 0);
      wing.rotation.z = sx * 0.32;
      crest.add(wing);
    }
    head.add(crest);
  }

  g.userData.updateBot = t => {
    head.rotation.z = Math.sin(t * 14) * 0.14;
    mouth.scale.y = 0.8 + Math.abs(Math.sin(t * 18)) * 0.85;
    if (crest) crest.rotation.y = t * (ai.id === 'gemini' || ai.id === 'chatgpt' ? 2.6 : 0.8);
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
  const playerAv = attachArcadePlayerAvatar(scene, Save.settings.avatar, { name: 'Whack-a-Bot player', position: [-4.6, -0.4, 5.6], rotationY: Math.PI - 0.55, scale: 1.35, grip: 'mallet' }); camera.lookAt(0, .2, 0);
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
    playerAv.update(dt, Input.axis(), Input.down('fire'), Input.down('alt'));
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

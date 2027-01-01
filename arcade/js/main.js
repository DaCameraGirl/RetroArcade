import * as THREE from 'three';
import { createRenderer, responsiveFov } from './core/renderer.js';
import { Input, bindTouch, isTouch } from './core/input.js';
import { Save } from './core/save.js';
import { Audio, TRACKS } from './core/audio.js';
import { UI } from './core/ui.js';
import { createRoom } from './lobby/room.js';
import { createPlayer } from './lobby/player.js';
import { createGame } from './games/engine.js';
// Every interactive station on the floor: cabinets, recreation tables, sports and wing facilities.
// Put the player on a walkable spot beside a station where it is the nearest
// interactive station (front first, then a widening ring around it).
function standBy(c) {
  const before = player.position.clone();
  for (const r of [1.25, 1.6, 2.0, 2.4, 2.75]) {
    for (let k = 0; k < 16; k++) {
      const a = k === 0 ? 0 : (k % 2 ? 1 : -1) * Math.ceil(k / 2) * Math.PI / 8;
      const spot = new THREE.Vector3(Math.sin(a) * r, 0, Math.cos(a) * r).applyQuaternion(c.group.quaternion).add(c.group.position);
      if (player.teleport(spot.x, spot.z) && player.nearest(allStations()) === c) return true;
    }
  }
  player.teleport(before.x, before.z);
  return false;
}const allStations = () => [...room.cabinets, ...(room.recTables || []), ...(room.sportsStations || []), ...(room.wingStations || [])];
import { arcadeHDR, setAnisotropy } from './core/assets.js';
import { GAMES, PRIZES, ACHIEVEMENTS, RESORT_AREAS, getDailyChallenge, getWeeklyChallenge } from './data.js';

const $ = id => document.getElementById(id);
window.addEventListener('retroarcade3d:save-error', () => {
  UI.toast('SAVE UNAVAILABLE', 'Browser storage failed. Progress may not persist after closing.');
});
const canvas = $('gl');
let renderer, room, player, game = null, mode = 'boot', activeCabinet = null;
let last = performance.now(), time = 0, transition = null, paused = false, finishingGame = false;

function show(id, yes) { $(id).classList.toggle('hidden', !yes); }
function webglAvailable() {
  try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch { return false; }
}
function cameraTarget(cabinet) {
  const p = cabinet.screen.getWorldPosition(new THREE.Vector3());
  const normal = cabinet.screenNormal.clone().applyQuaternion(cabinet.group.quaternion);
  if (normal.y > 0.7) {
    return { point: p.clone().add(new THREE.Vector3(0, 2.2, 2.4)), look: p };
  }
  return { point: p.clone().addScaledVector(normal, .72), look: p };
}
function animateTransition(to, duration, done) {
  if (Save.settings.reducedMotion) duration = Math.min(duration, 0.08);
  const fromPos = player.camera.position.clone();
  const fromQ = player.camera.quaternion.clone();
  const dummy = new THREE.Object3D(); dummy.position.copy(to.point); dummy.lookAt(to.look);
  transition = { fromPos, fromQ, toPos: to.point, toQ: dummy.quaternion, start: time, duration, done };
}
const TOUCH_LABELS = {
  // Initial 5 overhauled games
  'neon-hoops':        { a: 'SHOOT', b: 'SPRINT', stick: true },
  'grand-slam-tennis': { a: 'SWING', b: 'LOB', stick: true },
  'neon-bowling':      { a: 'BOWL', b: 'SPIN', stick: true },
  'claw-crane-mania':  { a: 'DROP', b: 'CAM', stick: true },
  'rhythm-beatdown':   { a: '', b: '', stick: false },
  // Batch 1 (sports & table)
  'royal-greens-golf': { a: 'SWING', b: 'CLUB', stick: true },
  'neon-pool':         { a: 'SHOOT', b: 'SPIN', stick: true },
  'neon-air-hockey':   { a: 'STRIKE', b: '', stick: true },
  'neon-pong':         { a: 'SERVE', b: '', stick: true },
  'neon-shuffleboard': { a: 'SLIDE', b: '', stick: true },
  // Batch 2 (motorsport, pinball, gallery, skee)
  'skee-roll-blitz':   { a: 'ROLL', b: 'FINE', stick: true },
  'cosmic-pinball':    { a: 'LAUNCH', b: 'NUDGE', stick: true },
  'memory-matrix':     { a: 'SELECT', b: '', stick: true },
  'apex-gp':           { a: 'GAS', b: 'BRAKE', stick: true },
  'target-gallery':    { a: 'FIRE', b: '', stick: true },
  // Batch 3 (classic arcade & shooters)
  'spore-runner':      { a: 'DASH', b: '', stick: true },
  'brick-blitz':       { a: 'LAUNCH', b: '', stick: true },
  'rock-drift':        { a: 'FIRE', b: 'HYPR', stick: true },
  'orbit-siege':       { a: 'FIRE', b: '', stick: true },
  'swarm-strike':      { a: 'FIRE', b: '', stick: true },
  'sky-shield':        { a: 'FIRE', b: 'BOMB', stick: false },
  // Batch 4 (grid & platformers)
  'critter-crossing':  { a: 'HOP', b: '', stick: true },
  'garden-wyrm':       { a: 'FIRE', b: '', stick: true },
  'pyramid-pogo':      { a: 'HOP', b: 'PAUSE', stick: true },
  'burrow-blaster':    { a: 'PUMP', b: '', stick: true },
  'girder-gauntlet':   { a: 'JUMP', b: '', stick: true },
  // Batch 5 (action & defense)
  'feather-fury':      { a: 'FIRE', b: '', stick: true },
  'sky-joust':         { a: 'FLAP', b: '', stick: true },
  'garden-of-doom':    { a: 'FIRE', b: 'SHOVEL', stick: true },
  'whack-a-bot':       { a: 'WHACK', b: '', stick: true },
};
function applyTouchLabels(gameId) {
  const cfg = TOUCH_LABELS[gameId] || { a: 'ACT', b: 'ALT', stick: true };
  const btnA = $('btn-a'), btnB = $('btn-b'), stick = $('stick');
  if (btnA) { const l = cfg.a || 'A'; btnA.textContent = l; btnA.style.display = cfg.a ? '' : 'none'; btnA.classList.toggle('tbtn--word', l.length > 2); btnA.classList.toggle('tbtn--long', l.length >= 6); }
  if (btnB) { const l = cfg.b || 'B'; btnB.textContent = l; btnB.style.display = cfg.b ? '' : 'none'; btnB.classList.toggle('tbtn--word', l.length > 2); btnB.classList.toggle('tbtn--long', l.length >= 6); }
  if (stick) stick.style.display = cfg.stick === false ? 'none' : '';
}
function switchHud() {
  show('boot', mode === 'boot'); show('lobby-hud', mode === 'lobby'); show('game-hud', mode === 'playing');
  document.body.classList.toggle('game-mode', mode === 'playing');
  document.body.classList.toggle('lobby-mode', mode === 'lobby');
  const touchOn = isTouch() && (mode === 'lobby' || mode === 'playing');
  show('touch', touchOn);
  show('btn-use', mode === 'lobby');
  $('touch').classList.toggle('sky', game?.id === 'sky-shield');
  if (mode === 'playing' && game) applyTouchLabels(game.id);
  else if (mode === 'lobby') applyTouchLabels(null);
}
function playJukebox() {
  if (mode === 'playing' && game) return;
  if (Save.settings.jukeboxOn) Audio.playMusic(Save.settings.track);
  else Audio.stopMusic();
  const name = TRACKS.find(t => t.id === Save.settings.track)?.title || 'Jukebox';
  UI.nowPlaying(Save.settings.jukeboxOn ? `♫ ${name}` : 'Jukebox off');
}
function achieve(id, score = 0) {
  const key = id.endsWith(':score') ? id : id;
  if (key.endsWith(':score')) {
    const target = ACHIEVEMENTS.find(a => a.id === key)?.val || 8000;
    if (score < target) return;
  }
  if (Save.unlockAch(key) && !key.endsWith(':play')) UI.toast('ACHIEVEMENT UNLOCKED', key.replace(':', ' · '));
}
async function finishGame(score) {
  if (!game || mode !== 'playing' || finishingGame) return;
  finishingGame = true;
  game.pause(); paused = true;
  const id = game.id, data = GAMES.find(g => g.id === id);
  const tickets = Save.addTickets(Math.min(250, Math.floor(score / data.ticketRate) + 5));
  const daily = getDailyChallenge();
  if (id === daily.game && score >= daily.targetScore && !Save.isDailyDone(daily.date)) {
    const bonus = Save.completeDaily(daily.date, daily.reward);
    if (bonus) UI.toast('DAILY CHALLENGE COMPLETE!', `+${bonus} tickets`);
  }
  const weekly = getWeeklyChallenge();
  if (id === weekly.game && score >= weekly.targetScore && !Save.isWeeklyDone(weekly.week)) {
    const bonus = Save.completeWeekly(weekly.week, weekly.reward);
    if (bonus) UI.toast('WEEKLY CHALLENGE COMPLETE!', `+${bonus} tickets`);
  }
  if (game.qa?.()?.elapsed) Save.recordTime(game.qa().elapsed);
  UI.tickets(Save.data.tickets);
  if (Save.data.ticketsEarned >= 1000) achieve('lobby:tickets');
  let rank = -1;
  if (Save.qualifies(id, score)) {
    const initials = await UI.initials(score, Save.board(id).filter(e => e.s > score).length + 1);
    rank = Save.submitScore(id, score, initials); achieve('lobby:fame');
  }
  const choice = await UI.gameOver(game, score, tickets, rank);
  if (choice === 'again') restartGame(); else exitCabinet();
}
function updateControlsCard(g) {
  const box = $('gh-controls');
  if (!box || !g) return;
  const c = g.ctrl || {};
  box.innerHTML = `<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px"><b style="color:#8fb3d9">${g.title} CONTROLS</b><span style="color:#94a3b8;font-size:10px">Press H</span></div>
    <div><b style="color:#8fb3d9">KB:</b> ${c.kb || g.controls}</div>
    <div style="margin-top:3px"><b style="color:#d8bd72">MOUSE:</b> ${c.mouse || 'N/A'}</div>
    <div style="margin-top:3px"><b style="color:#c48b9f">TOUCH:</b> ${c.touch || 'Virtual Stick & A/B'}</div>`;
}
function toggleControlsCard(force) {
  const box = $('gh-controls');
  if (!box) return;
  const next = typeof force === 'boolean' ? force : box.classList.contains('hidden');
  box.classList.toggle('hidden', !next);
}
function syncMuteBtn() {
  const b = $('mute-btn');
  if (b) b.textContent = Save.settings.muted ? 'MUTED' : 'SOUND ON';
}
function syncCamBtn() {
  const b = $('cam-btn');
  if (b) b.textContent = Save.settings.cam === 'third' ? '3RD PERSON (V)' : '1ST PERSON (V)';
}
function toggleMute() {
  const next = !Save.settings.muted;
  Save.setSetting('muted', next);
  Audio.setVolumes({ muted: next });
  syncMuteBtn();
}
const trackedCabinets = new Set();
function enterCabinet(cabinet) {
  if (mode !== 'lobby' || UI.open) return;
  activeCabinet = cabinet; mode = 'entering'; Input.clear(); UI.prompt(''); document.exitPointerLock?.();
  Audio.unlock(); Audio.resume(); Audio.sfx('coin'); Audio.stopMusic(.25);
  animateTransition(cameraTarget(cabinet), .48, () => {
    finishingGame = false;
    game = createGame(cabinet.game.id, { renderer, hud: v => UI.hud(v), achieve, gameOver: finishGame });
    UI.hud({ score: 0, hi: Save.hi(cabinet.game.id), level: '', lives: '', title: cabinet.game.title });
    game.start(); mode = 'playing'; paused = false; renderer.resetPacing();
    Audio.unlock(); Audio.resume();
    Audio.setVolumes({ ...Save.volume(game.id), master: Save.settings.master, muted: Save.settings.muted });
    Audio.playMusic(cabinet.game.music);
    renderer.crt = Save.settings.crt; switchHud();
    updateControlsCard(cabinet.game); toggleControlsCard(false);
    if (!trackedCabinets.has(cabinet.game.id)) {
      trackedCabinets.add(cabinet.game.id);
      try { window.pulse?.track?.('play:' + cabinet.game.id); } catch {}
    }
    if (Object.keys(Save.data.plays).length === GAMES.length) achieve('lobby:all');
  });
}
function exitCabinet() {
  if (!game) return;
  finishingGame = false;
  toggleControlsCard(false);
  game.dispose(); game = null; paused = false;
  Input.clear(); renderer.crt = false; mode = 'exiting';
  Audio.resume(); Audio.stopMusic(.25);
  Audio.setVolumes({ ...Save.volume('lobby'), master: Save.settings.master, muted: Save.settings.muted });
  const away = player.position.clone().add(new THREE.Vector3(0, 1.65, 0));
  animateTransition({ point: away, look: away.clone().add(new THREE.Vector3(0, 0, -1)) }, .42, () => {
    mode = 'lobby'; activeCabinet = null; renderer.resetPacing(); switchHud(); playJukebox();
  });
}
function pauseGame() {
  if (!game || paused) return;
  paused = true; game.pause(); Audio.suspend(); UI.pauseMenu(game);
}
function resumeGame() { if (!game) return; paused = false; game.resume(); Audio.resume(); }
function restartGame() { if (!game) return; finishingGame = false; paused = false; game.restart(); Audio.resume(); Audio.playMusic(activeCabinet?.game.music); }
function begin() {
  // Arrival from the casino map: ./?area=bowling and so on.
  const arrival = RESORT_AREAS.find(a => a.page === 'arcade' && a.id === new URLSearchParams(location.search).get('area'));
  if (arrival && mode === 'boot') player.teleport(arrival.pos[0], arrival.pos[2]);
  Audio.unlock();
  Audio.setVolumes({ ...Save.volume('lobby'), master: Save.settings.master, muted: Save.settings.muted });
  mode = 'lobby'; switchHud(); playJukebox(); syncMuteBtn(); syncCamBtn();
  $('boot-start').blur();
}
let lastMinimap = 0;
function drawMinimap() {
  const mm = $('minimap');
  if (!mm || mode !== 'lobby' || time - lastMinimap < 0.08) return;
  lastMinimap = time;
  if (document.body.classList.contains('touch')) {
    const hudTop = document.querySelector('#lobby-hud .hud-top');
    if (hudTop) mm.style.top = `${Math.ceil(hudTop.getBoundingClientRect().bottom + 8)}px`;
  } else if (mm.style.top) {
    mm.style.top = '';
  }
  const g = mm.getContext('2d');
  const w = mm.width, h = mm.height;
  g.clearRect(0, 0, w, h);
  const mapX = x => ((x + 26) / 48) * w;
  const mapZ = z => ((z + 26) / 38) * h;
  const rect = (x1, z1, x2, z2, fill, stroke) => {
    const px = mapX(x1), pz = mapZ(z1), pw = mapX(x2) - px, ph = mapZ(z2) - pz;
    g.fillStyle = fill; g.fillRect(px, pz, pw, ph);
    if (stroke) { g.strokeStyle = stroke; g.lineWidth = 1; g.strokeRect(px, pz, pw, ph); }
  };
  rect(-9, -11, 9, 11, 'rgba(143,179,217,0.14)', '#8fb3d9');
  rect(-25, -8.4, -9, 8.4, 'rgba(57,255,154,0.14)', '#6fae8c');
  rect(9, -7, 21, 10.5, 'rgba(196,139,159,0.14)', '#c48b9f');
  rect(-12.5, -25, -1.5, -11, 'rgba(216,189,114,0.14)', '#d8bd72');
  rect(1.5, -25, 14.5, -11, 'rgba(239,68,68,0.14)', '#ef4444');
  g.fillStyle = '#cbd5e1'; g.font = 'bold 8px sans-serif'; g.textAlign = 'center';
  g.fillText('ARCADE', mapX(0), mapZ(0));
  g.fillText('SPORTS', mapX(-17), mapZ(0));
  g.fillText('POOL', mapX(15), mapZ(1.5));
  g.fillText('BOWL', mapX(-7), mapZ(-18));
  g.fillText('APEX', mapX(8), mapZ(-18));
  const px = mapX(player.position.x), pz = mapZ(player.position.z);
  g.fillStyle = '#d8bd72';
  g.beginPath(); g.arc(px, pz, 3.8, 0, Math.PI * 2); g.fill();
}
const raycaster = new THREE.Raycaster();
const tapNdc = new THREE.Vector2();
function findTappedStation(ndcX, ndcY) {
  const stations = allStations();
  tapNdc.set(ndcX, ndcY);
  raycaster.setFromCamera(tapNdc, player.camera);
  const hits = raycaster.intersectObjects(stations.map(s => s.group), true);
  if (!hits.length) return null;
  let obj = hits[0].object;
  while (obj) {
    const found = stations.find(s => s.group === obj);
    if (found) return found;
    obj = obj.parent;
  }
  return null;
}

function frame(now) {
  requestAnimationFrame(frame);
  if (!window.arcadeQA?.skipRender && renderer.skipFrame(now)) return;
  const elapsed = Math.min((now - last) / 1000, .15);
  const dt = Math.min(elapsed, .05); last = now; time += dt;
  Input.poll();
  if (mode === 'lobby' && !UI.open) {
    player.update(elapsed); room.update(time, player.position);
    const near = player.nearest(allStations());
    const dPrize = player.position.distanceTo(new THREE.Vector3(3.5, 0, 9.2));
    const dJuke = player.position.distanceTo(new THREE.Vector3(-3.6, 0, 9.2));
    const dSnacks = player.position.distanceTo(new THREE.Vector3(7.7, 0, 10.1));
    const dVend = player.position.distanceTo(new THREE.Vector3(-7.7, 0, 7.5));
    const dDress = player.position.distanceTo(new THREE.Vector3(-7.7, 0, 10.0));
    const dTourney = player.position.distanceTo(new THREE.Vector3(19.4, 0, -5.2));
    const dSecret = !Save.hasUnlock('secret-golden-token') ? player.position.distanceTo(new THREE.Vector3(-8.2, 0, -9.8)) : 99;
    if (near) UI.prompt(`<b>${near.game.title}</b> · E / USE to play`);
    else if (dPrize < 2.7) UI.prompt('PRIZE COUNTER · E / USE');
    else if (dJuke < 2.7) UI.prompt('JUKEBOX · E / USE');
    else if (dSnacks < 2.4) UI.prompt('CONCESSION STAND · E / USE');
    else if (dVend < 2.4) UI.prompt('VENDING MACHINE · E / USE');
    else if (dDress < 2.4) UI.prompt('DRESSING ROOM · E / USE');
    else if (dTourney < 2.5) UI.prompt('CHAMPIONSHIPS · E / USE');
    else if (dSecret < 2.0) UI.prompt('GOLDEN SECRET TOKEN · E / USE');
    else if (player.position.z > 8.8 && Math.abs(player.position.x) < 2.1) UI.prompt('CASINO LOUNGE · E / USE to enter');
    else UI.prompt('');
    const hasPrompt = !!(near || dPrize < 2.7 || dJuke < 2.7 || dSnacks < 2.4 || dVend < 2.4 || dDress < 2.4 || dTourney < 2.5 || dSecret < 2.0 || (player.position.z > 8.8 && Math.abs(player.position.x) < 2.1));
    $('btn-use')?.classList.toggle('ready', hasPrompt);
    if (Input.lookTap.pending) {
      const tapped = findTappedStation(Input.lookTap.ndcX, Input.lookTap.ndcY);
      if (tapped) {
        if (player.position.distanceTo(tapped.group.position) < 4.2) enterCabinet(tapped);
        else UI.toast(tapped.game.title, 'Walk closer or open Resort Map to jump there');
      }
    }
    if (Input.pressed('view')) { player.toggleView(); syncCamBtn(); }
    if (Input.pressed('pause')) UI.lobbyMenu();
    drawMinimap();
    if (Input.pressed('interact')) {
      if (near) enterCabinet(near);
      else if (dPrize < 2.7) UI.prizes();
      else if (dJuke < 2.7) UI.jukebox();
      else if (dSnacks < 2.4) UI.concessionMenu('snacks');
      else if (dVend < 2.4) UI.concessionMenu('vending');
      else if (dDress < 2.4) UI.avatarMenu();
      else if (dTourney < 2.5) UI.tournaments();
      else if (dSecret < 2.0 && Save.unlockItem('secret-golden-token')) { Save.addTickets(100); Audio.sfx('cheer'); UI.toast('SECRET FOUND!', '+100 Bonus Tickets!'); }
      else if (player.position.z > 8.8 && Math.abs(player.position.x) < 2.1) location.href = 'lounge.html' + (location.search || '');
    }
  } else if (mode === 'playing' && game) {
    if (Input.pressed('pause')) pauseGame();
    if (!paused && !UI.open) game.update(dt);
  }
  if (transition) {
    const t = Math.min(1, (time - transition.start) / transition.duration), e = t * t * (3 - 2 * t);
    player.camera.position.lerpVectors(transition.fromPos, transition.toPos, e);
    player.camera.quaternion.copy(transition.fromQ).slerp(transition.toQ, e);
    if (t >= 1) { const done = transition.done; transition = null; done(); }
  }
  const scene = mode === 'playing' && game ? game.scene : room.scene;
  const camera = mode === 'playing' && game ? game.camera : player.camera;
  camera.aspect = innerWidth / innerHeight;
  if (camera.userData.baseFov == null) camera.userData.baseFov = camera.fov;
  if (!camera.userData.customFit) {
    camera.fov = responsiveFov(camera.userData.baseFov, camera.aspect, mode === 'playing' ? 1.25 : 1.0, mode === 'playing' ? 102 : 86);
  }
  camera.updateProjectionMatrix();
  if (!window.arcadeQA?.skipRender) {
    renderer.renderer.toneMappingExposure = scene === room.scene ? room.exposure : 1;
    renderer.frame(scene, camera, time);
    renderer.measure(dt * 1000);
  }
  Input.endFrame();
}
function ensureHdrEnv() {
  if (!renderer.preset.reflect || renderer.hdrEnv) return;
  arcadeHDR(renderer.renderer).then(hdr => {
    if (hdr) {
      renderer.hdrEnv = hdr.env;
      if (renderer.preset.reflect) {
        room.scene.environment = hdr.env;
        if (game) game.scene.environment = hdr.env;
      }
    }
  });
}
function boot() {
  if (!webglAvailable()) { show('boot', false); show('nogl', true); return; }
  try {
    const touch = isTouch();
    setAnisotropy(touch ? 1 : 4);
    renderer = createRenderer(canvas, Save.settings.preset || (touch ? 'Low' : 'Medium'));
    room = createRoom({ touchLighting: touch });
    room.setEnv(Save.settings.envMode);
    player = createPlayer(room.scene, room.cabinets, { startX: 3.5, startZ: 6.25 });
    ensureHdrEnv();
    room.setLightBudget(renderer.preset.lights);
    UI.app = { renderer, lobbyResume() {}, playJukebox, achieve, syncMuteBtn,
      updateAvatar(cfg) { player.rebuildAvatar(cfg); },
      enterGame(id) { const c = room.cabinets.find(x => x.game.id === id) || (room.recTables || []).find(x => x.game.id === id) || (room.sportsStations || []).find(x => x.game.id === id) || (room.wingStations || []).find(x => x.game.id === id); if (c) enterCabinet(c); },
      onPrize(p) { room.addPrize(p); achieve('lobby:prize'); if (Save.data.prizes.length >= 5) achieve('lobby:collector'); },
      resumeGame, restartGame, exitCabinet,
      setPreset(v) { renderer.setPreset(v); room.setLightBudget(renderer.preset.lights); ensureHdrEnv(); room.scene.environment = renderer.preset.reflect ? renderer.hdrEnv || null : null; if (game) game.scene.environment = renderer.preset.reflect ? renderer.hdrEnv || null : null; }, applyCrt() { renderer.crt = Save.settings.crt; },
      viewMode() { return Save.settings.view || 'full'; }, setViewMode(v) { Save.setSetting('view', v); },
      setCamMode(v) { Save.setSetting('cam', v); syncCamBtn(); },
      setEnvMode(v) { Save.setSetting('envMode', v); room.setEnv(v); },
      fastTravel(pos) {
        if (!pos || pos.length < 3) return;
        player.teleport(pos[0], pos[2]);
      },
      toggleFullscreen() { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen(); },
    };
    Save.data.prizes.forEach(id => { const p = PRIZES.find(x => x.id === id); if (p) room.addPrize(p); });
    Save.onChange(() => UI.tickets(Save.data.tickets)); UI.tickets(Save.data.tickets);
    bindTouch($('touch')); $('boot-bar').firstElementChild.style.width = '100%';
    document.body.classList.toggle('touch', isTouch());
    // Compile the lobby's shaders and upload its textures behind the loading
    // screen, so the first steps on the floor do not freeze.
    $('boot-status').textContent = 'Preparing the floor…';
    const warm = (async () => {
      const r = renderer.renderer, seen = new Set();
      room.scene.traverse(o => (Array.isArray(o.material) ? o.material : o.material ? [o.material] : []).forEach(m => {
        for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap']) if (m[k] && !seen.has(m[k])) { seen.add(m[k]); try { r.initTexture(m[k]); } catch {} }
      }));
      try { await r.compileAsync(room.scene, player.camera); } catch {}
    })();
    const route = new URLSearchParams(location.search);
    const autoEnter = route.get('enter') === '1' && !route.has('chooseAvatar') && !route.has('qa');
    const ready = () => {
      $('boot-status').textContent = 'The floor is open.';
      $('boot-start').disabled = false;
      $('boot-avatar').disabled = false;
      if (autoEnter && mode === 'boot') {
        begin();
        // Browser autoplay policy: resume audio cleanly on the first interaction inside the floor.
        const unlockOnce = () => { Audio.unlock(); Audio.resume(); };
        window.addEventListener('pointerdown', unlockOnce, { once: true, capture: true });
        window.addEventListener('keydown', unlockOnce, { once: true, capture: true });
      }
    };
    Promise.race([warm, new Promise(ok => setTimeout(ok, 8000))]).then(ready);
    $('boot-start').addEventListener('click', begin);
    $('boot-avatar').addEventListener('click', () => {
      Audio.unlock();
      UI.avatarMenu({ fromBoot: true, onSave: begin });
    });
    $('avatar-btn')?.addEventListener('click', () => { document.exitPointerLock?.(); UI.avatarMenu(); });
    $('resort-btn')?.addEventListener('click', () => { document.exitPointerLock?.(); UI.resortDirectory(); });
    $('minimap')?.addEventListener('click', () => { document.exitPointerLock?.(); UI.resortDirectory(); });
    $('prompt')?.addEventListener('click', () => { if (mode === 'lobby' && !UI.open) Input.tap('interact'); });
    $('cam-btn')?.addEventListener('click', () => { player.toggleView(); syncCamBtn(); });
    $('mute-btn')?.addEventListener('click', toggleMute);
    $('gh-help')?.addEventListener('click', () => toggleControlsCard());
    window.addEventListener('keydown', e => {
      if (e.code === 'KeyM' && !UI.open && mode !== 'boot') toggleMute();
      if (e.code === 'KeyN' && !UI.open && mode === 'lobby') { document.exitPointerLock?.(); UI.resortDirectory(); }
      if (e.code === 'KeyH' && mode === 'playing' && !UI.open) toggleControlsCard();
    });
    if (Save.settings.reducedMotion) document.body.classList.add('reduced-motion');
    $('menu-btn').addEventListener('click', () => UI.lobbyMenu());
    $('gh-pause').addEventListener('click', pauseGame);
    canvas.addEventListener('click', () => { if (mode === 'lobby' && !isTouch() && !UI.open) canvas.requestPointerLock?.(); });
    document.addEventListener('visibilitychange', () => { if (document.hidden && mode === 'playing') pauseGame(); });
    window.addEventListener('blur', () => { if (mode === 'playing') pauseGame(); });
    window.addEventListener('resize', () => { player.camera.aspect = innerWidth / innerHeight; player.camera.updateProjectionMatrix(); lastMinimap = -1; drawMinimap(); });
    if (route.has('chooseAvatar')) {
      const fromCasino = route.get('from') === 'casino';
      UI.avatarMenu({ fromBoot: true, onSave: fromCasino ? () => { location.href = 'lounge.html'; } : begin });
    }
    if (new URLSearchParams(location.search).has('qa')) window.arcadeQA = {
      state: () => ({ mode, paused, game: game?.qa() || null, lobbyPosition: player.position.toArray(), lobbyLook: player.look, cameraPosition: player.camera.position.toArray(), avatarVisible: player.avatar.visible, animState: player.animState, modelReady: player.modelReady, nearest: player.nearest(allStations())?.game.id || null, audio: Audio.qa(), renderer: { ...renderer.stats, dpr: renderer.dpr, exposure: renderer.renderer.toneMappingExposure, info: { ...renderer.renderer.info.memory } } }),
      scene: () => (mode === 'playing' && game ? game.scene : room.scene), camera: () => (mode === 'playing' && game ? game.camera : player.camera), three: THREE, renderInfo: () => ({ ...renderer.renderer.info.render, programs: renderer.renderer.info.programs?.length, ...renderer.renderer.info.memory }),
      start: begin, enter: id => { const c = room.cabinets.find(c => c.game.id === id) || (room.recTables || []).find(c => c.game.id === id) || (room.sportsStations || []).find(c => c.game.id === id) || (room.wingStations || []).find(c => c.game.id === id); if (c) enterCabinet(c); },
      approach: id => { const c = allStations().find(x => x.game.id === id); return c ? standBy(c) : false; },
      enterRecPool: () => { const c = (room.recTables || []).find(t => t.game.id === 'neon-pool'); if (c) enterCabinet(c); },
      poolQa: () => game,
      exit: exitCabinet, input: Input, finish: () => game && finishGame(game.qa().score), capture: () => game?.qaCapture?.(),
      tennisPoint: winner => game?.qaAwardPoint?.(winner),
      golfHole: () => game?.qaFinishHole?.(),
      bowlingRoll: pinfall => game?.qaRoll?.(pinfall) ?? false,
      sporeComplete: () => game?.qaCompleteBoard?.() ?? false,
      sporeHurt: () => game?.qaHurt?.() ?? false,
      restart: () => game?.restart?.(),
      hammer: () => game?.qaHammer?.(), barrel: () => game?.qaBarrel?.(), girderFloor: fl => game?.qaSetFloor?.(fl), doomLevel: lv => game?.qaSetLevel?.(lv), doomBoss: () => game?.qaSpawnBoss?.(),
    };
    requestAnimationFrame(frame);
  } catch (err) { console.error(err); $('boot-status').textContent = `Unable to start arcade: ${err.message}`; }
}
boot();

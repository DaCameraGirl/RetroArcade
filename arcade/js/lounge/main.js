import * as THREE from 'three';
import { createRenderer } from '../core/renderer.js';
import { Input, bindTouch, isTouch } from '../core/input.js';
import { Save } from '../core/save.js';
import { Audio } from '../core/audio.js';
import { createPlayer } from '../lobby/player.js';
import { createLoungeRoom } from './room.js';
import { LoungeGames } from './games.js';
import { validDice } from './dice.js';
import { casinoEnvironment, simplifyMaterials } from './interiors.js';

const $ = id => document.getElementById(id);
let room, player, renderer, mode = 'boot', selected = null, last = performance.now(), time = 0, qaView = null;
const position = new THREE.Vector3();
const normal = new THREE.Vector3();
const side = new THREE.Vector3();
const seatPosition = new THREE.Vector3();
const seatLook = new THREE.Vector3();
const spinButton = new THREE.Vector3();
const syncCam = () => { const b = $('lounge-cam-btn'); if (b) b.textContent = Save.settings.cam === 'third' ? '3RD PERSON (V)' : '1ST PERSON (V)'; };
function show(id, yes) { $(id).classList.toggle('hidden', !yes); }
window.addEventListener('retroarcade3d:save-error', () => {
  const message = 'PRACTICE CREDIT SAVE FAILED · this balance may not persist.';
  $('lounge-status').textContent = message;
  const line = document.querySelector('#lounge-status-line');
  if (line) line.textContent = message;
});
function returnToArcade() { location.href = './' + (location.search || ''); }

function boot() {
  try {
    renderer = createRenderer($('gl'), Save.settings.preset || (isTouch() ? 'Low' : 'Medium'));
    room = createLoungeRoom();
    room.scene.environment = casinoEnvironment(renderer.renderer);
    if (renderer.presetName === 'Low') { simplifyMaterials(room.scene); room.lite(); }
    player = createPlayer(room.scene, room.stations, {
      bounds: { x: 10.45, z: 11.45 },
      sportsRoom: { minX: -20.4, maxX: -10.45, minZ: -8.4, maxZ: 8.4, archMinZ: -2.8, archMaxZ: 2.8 },
      extraBoxes: [[0, -10.2, 3.3, .8]],
      startZ: 8.2,
    });
    bindTouch($('touch'));
    document.body.classList.toggle('touch', isTouch());
    $('lounge-status').textContent = 'The casino is ready.';
    $('lounge-start').disabled = false;
    $('lounge-start').addEventListener('click', () => {
      Audio.unlock(); Audio.resume();
      Audio.setVolumes({ ...Save.volume('lobby'), master: Save.settings.master, muted: Save.settings.muted });
      Audio.playMusic('lounge-jazz');
      mode = 'walk'; show('lounge-boot', false); show('lounge-hud', true); show('touch', isTouch());
      syncCam();
      LoungeGames.meters();
    });
    document.querySelectorAll('.lounge-back, .boot-link').forEach(a => {
      if (a.getAttribute('href') === './') a.setAttribute('href', './' + (location.search || ''));
    });
    $('gl').addEventListener('click', () => { if (mode === 'walk' && !isTouch()) $('gl').requestPointerLock?.(); });
    $('lounge-cam-btn')?.addEventListener('click', () => { player.toggleView(); syncCam(); });
    const directory = $('lounge-directory');
    $('lounge-directory-stations').innerHTML = [
      ['Slot lounge', room.stations.filter(item => item.kind === 'slot')],
      ['Poker', room.stations.filter(item => ['poker', 'draw'].includes(item.kind))],
      ['Card and table salon', room.stations.filter(item => ['blackjack', 'sicbo', 'roulette'].includes(item.kind))],
    ].map(([label, stations]) => `<section><h3>${label}</h3><div class="lounge-directory-grid">${stations.map(({ station }) =>
      `<button class="pill btn" data-lounge-station="${station.id}">${station.title}</button>`).join('')}</div></section>`).join('');
    $('lounge-directory-btn').addEventListener('click', () => {
      document.exitPointerLock?.(); Input.clear(); directory.showModal();
    });
    directory.addEventListener('click', e => {
      const id = e.target.closest('[data-lounge-station]')?.dataset.loungeStation;
      const item = room.stations.find(station => station.station.id === id);
      if (!item) return;
      directory.close();
      item.group.getWorldPosition(position);
      normal.set(0, 0, 1).applyQuaternion(item.group.quaternion);
      player.teleport(position.x + normal.x * 2.0, position.z + normal.z * 2.0);
      sit(item);
    });
    directory.addEventListener('close', () => Input.clear());
    $('lounge-avatar-btn')?.addEventListener('click', () => { location.href = './?chooseAvatar=1&from=casino'; });
    $('lounge-leave').addEventListener('click', stand);
    $('lounge-game-content').addEventListener('click', e => LoungeGames.click(e.target.closest('[data-a]')?.dataset.a));
    $('lounge-play').addEventListener('keydown', e => { if (e.key === 'Escape') { e.stopPropagation(); stand(); } });
    window.addEventListener('message', e => {
      if (e.origin !== location.origin || e.source !== $('lounge-game-content').querySelector('iframe')?.contentWindow) return;
      if (e.data?.type === 'lounge-bank' && Number.isFinite(e.data.credits)) {
        LoungeGames.syncCredits(e.data.credits);
      }
      if (e.data?.type === 'lounge-sfx' && e.data.sfx) {
        Audio.sfx(e.data.sfx);
      }
      if (e.data?.type === 'lounge-dice' && selected?.dice && validDice(e.data.faces)) {
        selected.dice.set(e.data.faces, e.data.rolling === true);
        if (e.data.rolling) Audio.sfx('start');
      }
      if (e.data?.type === 'lounge-video-hand' && selected?.kind === 'poker' && Array.isArray(e.data.cards)
          && e.data.cards.length <= 5 && e.data.cards.every(card => /^(10|[2-9AJQK])$/.test(card?.rank) && /^[♠♥♦♣]$/u.test(card?.suit))) {
        selected.displayHand(e.data.cards);
      }
    });
    window.addEventListener('resize', () => { player.camera.aspect = innerWidth / innerHeight; player.camera.updateProjectionMatrix(); });
    if (new URLSearchParams(location.search).has('qa')) window.loungeQA = {
      start: () => $('lounge-start').click(),
      cabinetOutlines: () => Object.fromEntries(room.stations.filter(item => item.kind === 'slot').map(item => {
        const housing = item.group.getObjectByName('Cabinet housing');
        const outline = housing?.geometry.parameters.shapes;
        return [item.station.id, outline?.getPoints().map(({ x, y }) => [x, y]) ?? []];
      })),
      state: () => ({
        mode, position: player.position.toArray(), look: player.look,
        avatarVisible: player.avatar.visible, animState: player.animState, modelReady: player.modelReady,
        nearest: player.nearest(room.stations)?.station.id || null,
        game: LoungeGames.qa(),
        renderer: { fps: renderer.stats.fps, gpuMs: renderer.stats.gpuMs, gpuRenderer: renderer.stats.gpuRenderer },
      }),
      enter: id => { const item = room.stations.find(s => s.station.id === id); if (item) sit(item); },
      click: a => LoungeGames.click(a),
      leave: stand,
      input: Input,
      view: (...v) => { qaView = v.length >= 6 ? v.map(Number) : null; },
    };
    requestAnimationFrame(frame);
  } catch (err) { console.error(err); $('lounge-status').textContent = 'Unable to open lounge: ' + err.message; }
}
function sit(item) {
  if (mode !== 'walk') return;
  selected = item; mode = 'seated'; Input.clear(); document.exitPointerLock?.();
  item.group.getWorldPosition(position);
  normal.set(0, 0, 1).applyQuaternion(item.group.quaternion);
  side.set(normal.z, 0, -normal.x);
  const slot = item.kind === 'slot';
  seatPosition.copy(position).addScaledVector(normal, slot ? 1.20 : item.kind === 'poker' ? 1.14 : 1.55);
  seatLook.copy(position).addScaledVector(side, innerWidth >= 1024 && slot ? .57 : 0);
  player.camera.position.copy(position).addScaledVector(normal, slot ? 2.40 : 2.65).addScaledVector(side, slot ? 1.06 : 0);
  player.camera.position.y = slot ? 1.91 : 2.15;
  player.camera.lookAt(seatLook.x, slot ? 1.40 : 1.27, seatLook.z);
  player.sitAt(seatPosition.x, seatPosition.z, item.group.rotation.y + Math.PI, 0);
  $('lounge-game-title').textContent = item.station.title;
  show('lounge-play', true); show('touch', false); show('lounge-hud', false);
  LoungeGames.enter(item);
  Audio.sfx('select');
}
function stand() {
  if (mode !== 'seated' || !LoungeGames.leave()) return;
  selected = null; mode = 'walk'; show('lounge-play', false); show('lounge-hud', true); show('touch', isTouch());
  player.update(0); Audio.sfx('back');
}
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min((now - last) / 1000, .05); last = now; time += dt; Input.poll();
  if (mode === 'walk' && !$('lounge-directory').open) {
    player.update(dt);
    const near = player.nearest(room.stations);
    const atExit = player.position.z > 9.6 && Math.abs(player.position.x) < 2.2;
    const prompt = $('lounge-prompt');
    prompt.textContent = near ? `${near.station.title} · E / USE TO SIT AND PLAY` : atExit ? 'EXIT TO ARCADE · E / USE' : '';
    prompt.classList.toggle('hidden', !near && !atExit);
    if (Input.pressed('view')) { player.toggleView(); syncCam(); }
    if (Input.pressed('interact')) {
      if (near) sit(near);
      else if (atExit) returnToArcade();
    }
  } else if (mode === 'seated') {
    player.sitAt(seatPosition.x, seatPosition.z, selected.group.rotation.y + Math.PI, dt);
    if (selected.kind === 'slot' && selected.displayState?.manual && selected.displayState.spinning
        && performance.now() - selected.displayState.started < 310) {
      selected.group.localToWorld(spinButton.set(0, .83, .617));
      player.reachAt(spinButton);
    }
    if (Input.pressed('pause')) stand();
  }
  room.update(time);
  if (qaView) { player.camera.position.set(qaView[0], qaView[1], qaView[2]); player.camera.lookAt(qaView[3], qaView[4], qaView[5]); }
  player.camera.aspect = innerWidth / innerHeight; player.camera.updateProjectionMatrix();
  if (!window.loungeQA?.skipRender) {
    renderer.frame(room.scene, player.camera, time);
    renderer.measure(dt * 1000);
  }
  Input.endFrame();
}
boot();

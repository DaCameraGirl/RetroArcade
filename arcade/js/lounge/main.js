import * as THREE from 'three';
import { createRenderer } from '../core/renderer.js';
import { Input, bindTouch, isTouch } from '../core/input.js';
import { Save } from '../core/save.js';
import { Audio } from '../core/audio.js';
import { createPlayer } from '../lobby/player.js';
import { createLoungeRoom } from './room.js';
import { LoungeGames } from './games.js';

const $ = id => document.getElementById(id);
let room, player, renderer, mode = 'boot', selected = null, last = performance.now(), time = 0;
const position = new THREE.Vector3();
const normal = new THREE.Vector3();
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
    player = createPlayer(room.scene, room.stations, {
      bounds: { x: 10.45, z: 11.45 },
      sportsRoom: { minX: -20.4, maxX: -10.45, minZ: -8.4, maxZ: 8.4, archMinZ: -2.8, archMaxZ: 2.8 },
      extraBoxes: [[0, -10.2, 3.3, .8]],
      startZ: 8.2,
    });
    bindTouch($('touch'));
    document.body.classList.toggle('touch', isTouch());
    $('lounge-status').textContent = 'The practice lounge is open.';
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
    $('lounge-avatar-btn')?.addEventListener('click', () => { location.href = './?chooseAvatar=1'; });
    $('lounge-leave').addEventListener('click', stand);
    $('lounge-game-content').addEventListener('click', e => LoungeGames.click(e.target.closest('[data-a]')?.dataset.a));
    $('lounge-play').addEventListener('keydown', e => { if (e.key === 'Escape') { e.stopPropagation(); stand(); } });
    window.addEventListener('message', e => {
      if (e.origin !== location.origin) return;
      if (e.data?.type === 'lounge-bank' && Number.isFinite(e.data.credits)) {
        LoungeGames.syncCredits(e.data.credits);
      }
      if (e.data?.type === 'lounge-sfx' && e.data.sfx) {
        Audio.sfx(e.data.sfx);
      }
    });
    window.addEventListener('resize', () => { player.camera.aspect = innerWidth / innerHeight; player.camera.updateProjectionMatrix(); });
    if (new URLSearchParams(location.search).has('qa')) window.loungeQA = {
      start: () => $('lounge-start').click(),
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
    };
    requestAnimationFrame(frame);
  } catch (err) { console.error(err); $('lounge-status').textContent = 'Unable to open lounge: ' + err.message; }
}
function sit(item) {
  if (mode !== 'walk') return;
  selected = item; mode = 'seated'; Input.clear(); document.exitPointerLock?.();
  item.group.getWorldPosition(position);
  normal.set(0, 0, 1).applyQuaternion(item.group.quaternion);
  player.camera.position.copy(position).addScaledVector(normal, 2.3); player.camera.position.y = 1.7;
  player.camera.lookAt(position.x, 1.45, position.z);
  player.avatar.visible = false;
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
  if (mode === 'walk') {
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
  } else if (mode === 'seated' && Input.pressed('pause')) stand();
  room.update(time);
  player.camera.aspect = innerWidth / innerHeight; player.camera.updateProjectionMatrix();
  renderer.frame(room.scene, player.camera, time); renderer.measure(dt * 1000); Input.endFrame();
}
boot();

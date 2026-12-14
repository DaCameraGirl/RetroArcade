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
import { createCasinoStaff } from './staff.js';
import { RESORT_AREAS, areaHref } from '../data.js';

const $ = id => document.getElementById(id);
let room, staff, player, renderer, reachUntil = 0, lastCoveredRender = 0, mode = 'boot', selected = null, last = performance.now(), time = 0, qaView = null;
const position = new THREE.Vector3();
const normal = new THREE.Vector3();
const side = new THREE.Vector3();
const seatPosition = new THREE.Vector3();
const seatLook = new THREE.Vector3();
const spinButton = new THREE.Vector3();
const feltPoint = new THREE.Vector3();
// Grand Salon camera: seat pose, the current goal and the eased look-at point.
const seatCam = new THREE.Vector3(), seatAim = new THREE.Vector3(), camGoal = new THREE.Vector3(), lookGoal = new THREE.Vector3(), lookNow = new THREE.Vector3();
const shotFwd = new THREE.Vector3(), shotSide = new THREE.Vector3(), shotBase = new THREE.Vector3();
const reducedEffects = () => !!(Save.settings.reducedMotion || matchMedia?.('(prefers-reduced-motion: reduce)').matches);
const isSlot = item => item?.kind === 'slot' || item?.kind === 'grand-slot';
const reachTable = () => { if (mode === 'seated' && !isSlot(selected)) reachUntil = performance.now() + 520; };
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
    const environment = casinoEnvironment(renderer.renderer);
    if (renderer.presetName === 'Low') {
      // Reflections only where they read (metals); walls, floors and fabric skip
      // the per-pixel environment lookup on phones and software rendering.
      simplifyMaterials(room.scene); room.lite();
      room.scene.traverse(o => {
        for (const m of [].concat(o.material || [])) if (m.isMeshStandardMaterial && m.metalness > .5) m.envMap = environment;
      });
      room.environment = environment;
    } else room.scene.environment = environment;
    staff = createCasinoStaff(room.scene, room.stations, { maxStaff: renderer.presetName === 'Low' ? 3 : 5 });
    player = createPlayer(room.scene, room.stations, {
      bounds: { x: 10.45, z: 11.45 },
      sportsRoom: { minX: -20.4, maxX: -10.45, minZ: -8.4, maxZ: 8.4, archMinZ: -2.8, archMaxZ: 2.8 },
      // East wing: the Observatory specialty games (archway z = -2.6..2.6 in the x = 11 wall).
      recRoom: { minX: 10.45, maxX: 22.4, minZ: -8.4, maxZ: 8.4, archMinZ: -2.5, archMaxZ: 2.5, jamb: 11.4 },
      // North wing: Dedicated Exotic 3D Slot Salon (archway x = -7.6..-3.8 in the z = -12 wall).
      exoticRoom: { minX: -10.4, maxX: 10.4, minZ: -27.4, maxZ: -11.45, archMinX: -7.4, archMaxX: -4.0, jamb: -12.35 },
      extraBoxes: [
        [0, -10.2, 3.3, .8], // Grand Bar counter
        [-2.2, -8.85, .28, .28], [-.75, -8.85, .28, .28], [.75, -8.85, .28, .28], [2.2, -8.85, .28, .28], // Bar stools
        [0, -19.2, 1.9, 1.9], // Exotic Salon centerpiece ottoman
        [-9.6, -26.4, .42, .42], [9.6, -26.4, .42, .42], [9.6, -13.2, .42, .42], // Exotic Salon urn planters
        [-9.4, -10.4, .42, .42], [9.4, -10.4, .42, .42], [-9.4, 10.4, .42, .42], [9.4, 10.4, .42, .42], // Atrium urn planters
        [-19.8, -7.8, .42, .42], [-19.8, 7.8, .42, .42], // Slot Lounge urn planters
        ...staff.colliders,
      ],
      startZ: 8.2,
    });
    bindTouch($('touch'));
    document.body.classList.toggle('touch', isTouch());
    $('lounge-status').textContent = 'The casino is ready.';
    $('lounge-start').disabled = false;
    $('lounge-start').addEventListener('click', startLounge);
    function startLounge() {
      Audio.unlock(); Audio.resume();
      Audio.setVolumes({ ...Save.volume('lobby'), master: Save.settings.master, muted: Save.settings.muted });
      Audio.playMusic('lounge-jazz');
      mode = 'walk'; show('lounge-boot', false); show('lounge-hud', true); show('touch', isTouch());
      // Arrival from the resort map: lounge.html?area=casino-observatory and so on.
      const arrival = RESORT_AREAS.find(a => a.page === 'casino' && a.id === new URLSearchParams(location.search).get('area'));
      if (arrival) player.teleport(arrival.pos[0], arrival.pos[2]);
      syncCam();
      LoungeGames.meters();
    }
    const loungeRoute = new URLSearchParams(location.search);
    if (loungeRoute.get('enter') === '1' && !loungeRoute.has('qa')) {
      startLounge();
      const unlockOnce = () => { Audio.unlock(); Audio.resume(); Audio.playMusic('lounge-jazz'); };
      window.addEventListener('pointerdown', unlockOnce, { once: true, capture: true });
      window.addEventListener('keydown', unlockOnce, { once: true, capture: true });
    }
    document.querySelectorAll('.lounge-back, .boot-link').forEach(a => {
      if (a.getAttribute('href') === './') a.setAttribute('href', './' + (location.search || ''));
    });
    $('gl').addEventListener('click', () => { if (mode === 'walk' && !isTouch()) $('gl').requestPointerLock?.(); });
    $('lounge-cam-btn')?.addEventListener('click', () => { player.toggleView(); syncCam(); });
    const directory = $('lounge-directory');
    $('lounge-directory-stations').innerHTML = [
      ['Slot lounge', room.stations.filter(item => item.kind === 'slot' && item.station.wing !== 'exotic')],
      ['Exotic 3D Slot Salon', room.stations.filter(item => item.station.wing === 'exotic')],
      ['The Grand Salon', room.stations.filter(item => item.kind === 'grand-slot')],
      ['Poker', room.stations.filter(item => ['poker', 'draw'].includes(item.kind))],
      ['Card and table salon', room.stations.filter(item => ['blackjack', 'sicbo', 'roulette'].includes(item.kind))],
      ['The Observatory', room.stations.filter(item => ['holdem', 'craps', 'starfall'].includes(item.kind))],
    ].map(([label, stations]) => `<section><h3>${label}</h3><div class="lounge-directory-grid">${stations.map(({ station }) =>
      `<button class="pill btn" data-lounge-station="${station.id}">${station.title}</button>`).join('')}</div></section>`).join('')
      + `<section><h3>Walk to a casino room</h3><div class="lounge-directory-grid">${RESORT_AREAS.filter(a => a.page === 'casino').map(a =>
        `<button class="pill btn" data-lounge-area="${a.id}" title="${a.desc}">${a.name}</button>`).join('')}</div></section>`
      + `<section><h3>Elsewhere in the resort</h3><div class="lounge-directory-grid">${RESORT_AREAS.filter(a => a.page === 'arcade').map(a =>
        `<a class="pill btn" data-resort-area="${a.id}" href="${areaHref(a)}" title="${a.desc}">${a.name}</a>`).join('')}</div></section>`;
    $('lounge-directory-btn').addEventListener('click', () => {
      document.exitPointerLock?.(); Input.clear(); directory.showModal();
    });
    directory.addEventListener('click', e => {
      const area = RESORT_AREAS.find(a => a.id === e.target.closest('[data-lounge-area]')?.dataset.loungeArea);
      if (area && mode === 'walk') { directory.close(); player.teleport(area.pos[0], area.pos[2]); return; }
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
    $('lounge-game-content').addEventListener('click', e => {
      const action = e.target.closest('[data-a]')?.dataset.a;
      if (action) reachTable();
      LoungeGames.click(action);
    });
    $('lounge-play').addEventListener('keydown', e => { if (e.key === 'Escape') { e.stopPropagation(); stand(); } });
    window.addEventListener('message', e => {
      if (e.origin !== location.origin || e.source !== $('lounge-game-content').querySelector('iframe')?.contentWindow) return;
      if (e.data?.type === 'lounge-bank' && Number.isFinite(e.data.credits)) {
        LoungeGames.syncCredits(e.data.credits);
        reachTable();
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
        staff: staff.members.map(m => ({ name: m.holder.name, greeting: m.greet > 0, yaw: +m.holder.rotation.y.toFixed(3) })),
        avatarVisible: player.avatar.visible, animState: player.animState, modelReady: player.modelReady,
        nearest: player.nearest(room.stations)?.station.id || null,
        game: LoungeGames.qa(),
        renderer: { fps: renderer.stats.fps, gpuMs: renderer.stats.gpuMs, gpuRenderer: renderer.stats.gpuRenderer, programs: renderer.renderer.info.programs?.length ?? null, calls: renderer.renderer.info.render.calls, triangles: renderer.renderer.info.render.triangles },
      }),
      salon: () => room.stations.filter(i => i.kind === 'grand-slot').map(i => {
        const screen = i.group.getObjectByName('Salon screen');
        let sum = 0; i.group.traverse(o => { sum += o.rotation.x + o.rotation.y * 1.3 + o.rotation.z * 1.7 + o.position.y * 2.1; });
        return { id: i.station.id, position: i.group.position.toArray(), screen: !!screen, signature: +sum.toFixed(5),
          wheel: i.group.getObjectByName('Prize wheel')?.rotation.z ?? null,
          rings: ['Prize wheel', 'Golden wheel', 'Jackpot wheel'].map(n => i.group.getObjectByName(n)?.rotation.z ?? null),
          upper: !!(i.group.getObjectByName('Aurora upper display') || i.group.getObjectByName('Lantern upper display')),
          shot: i.salonShot?.() ?? null };
      }),
      camera: () => player.camera.position.toArray().map(v => +v.toFixed(3)),
      enter: id => { const item = room.stations.find(s => s.station.id === id); if (item) sit(item); },
      teleport: (x, z) => { if (mode === 'walk') player.teleport(x, z); return player.position.toArray(); },
      click: a => LoungeGames.click(a),
      leave: stand,
      input: Input,
      view: (...v) => { qaView = v.length >= 6 ? v.map(Number) : null; },
      reaching: () => mode === 'seated' && performance.now() < reachUntil,
      luxury: () => {
        const names = [];
        room.scene.traverse(o => { if (o.name) names.push(o.name); });
        const signature = group => {
          let sum = 0;
          group.traverse(o => { sum += o.rotation.x + o.rotation.y * 1.3 + o.rotation.z * 1.7 + o.position.y * 2.1 + o.scale.x * .7; });
          if (group.isInstancedMesh) for (let i = 0; i < group.count; i++) sum += group.instanceMatrix.array[i * 16 + 13];
          return +sum.toFixed(5);
        };
        return {
          environment: !!(room.scene.environment || room.environment),
          preset: renderer.presetName,
          chandeliers: names.filter(n => n === 'Crystal chandelier').length,
          coffered: names.filter(n => n === 'Coffered ceiling' || n === 'Atrium ceiling').length,
          plaques: names.filter(n => n.startsWith('Plaque:')).map(n => n.slice(7)),
          slots: room.stations.filter(i => i.kind === 'slot').map(i => {
            const bulbs = i.bulbs;
            const colours = [];
            for (let k = 0; k < bulbs.count; k++) colours.push(+bulbs.instanceColor.array[k * 3].toFixed(3));
            return { id: i.station.id, animated: typeof i.animate === 'function', bulbs: bulbs.count, signature: signature(i.group), lit: colours };
          }),
        };
      },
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
  const slot = isSlot(item);
  const pose = item.seat;
  seatPosition.copy(position).addScaledVector(normal, pose?.dist ?? (slot ? 1.20 : item.kind === 'poker' ? 1.14 : 1.55));
  seatLook.copy(position).addScaledVector(side, innerWidth >= 1024 && slot ? .57 : 0);
  player.camera.position.copy(position).addScaledVector(normal, pose?.camDist ?? (slot ? 2.40 : 2.65)).addScaledVector(side, slot ? 1.06 : 0);
  player.camera.position.y = pose?.camY ?? (slot ? 1.91 : 2.15);
  const lookY = pose?.lookY ?? (slot ? 1.40 : 1.27);
  player.camera.lookAt(seatLook.x, lookY, seatLook.z);
  seatCam.copy(player.camera.position); seatAim.set(seatLook.x, lookY, seatLook.z); lookNow.copy(seatAim);
  player.sitAt(seatPosition.x, seatPosition.z, item.group.rotation.y + Math.PI, 0);
  $('lounge-game-title').textContent = item.station.title;
  show('lounge-play', true); show('touch', false); show('lounge-hud', false);
  LoungeGames.enter(item);
  staff.greet(item);
  Audio.sfx('select');
}
function stand() {
  if (mode !== 'seated' || !LoungeGames.leave()) return;
  selected = null; mode = 'walk'; show('lounge-play', false); show('lounge-hud', true); show('touch', isTouch());
  player.update(0); Audio.sfx('back');
}
// Seated Grand Salon shots: 'seat' (the sit pose), 'screen' (dolly toward the cabinet display
// for bonus intros) and 'topper' (frame the Lucky Carousel's physical wheel, full screen).
function salonCamera(dt) {
  const shot = selected.salonShot?.() || 'seat';
  if (shot === 'seat') { camGoal.copy(seatCam); lookGoal.copy(seatAim); }
  else {
    selected.group.getWorldPosition(shotBase);
    shotFwd.set(0, 0, 1).applyQuaternion(selected.group.quaternion);
    shotSide.set(shotFwd.z, 0, -shotFwd.x);
    const docked = innerWidth >= 1024 && shot === 'screen';
    if (shot === 'screen') {
      camGoal.copy(shotBase).addScaledVector(shotFwd, 1.75).addScaledVector(shotSide, docked ? .55 : 0); camGoal.y = 1.62;
      lookGoal.copy(shotBase).addScaledVector(shotSide, docked ? .42 : 0); lookGoal.y = 1.5;
    } else {
      const half = Math.tan(THREE.MathUtils.degToRad(player.camera.fov) / 2);
      const dist = Math.max(1.7, 1.2 / half, 1.0 / (half * player.camera.aspect));
      camGoal.copy(shotBase).addScaledVector(shotFwd, dist); camGoal.y = 2.62;
      lookGoal.copy(shotBase).addScaledVector(shotFwd, .24); lookGoal.y = 2.9;
    }
  }
  const k = reducedEffects() ? 1 : 1 - Math.exp(-dt * 2.6);
  player.camera.position.lerp(camGoal, k);
  lookNow.lerp(lookGoal, k);
  player.camera.lookAt(lookNow);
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
    if (isSlot(selected) && selected.displayState?.manual && selected.displayState.spinning) {
      const spinAge = performance.now() - selected.displayState.started;
      if (selected.leverBall && spinAge < 510) {
        selected.leverBall.getWorldPosition(spinButton);
        player.reachAt(spinButton);
      } else if (spinAge < 380) {
        selected.group.localToWorld(spinButton.set(selected.kind === 'grand-slot' ? .38 : 0, .83, .617));
        player.reachAt(spinButton);
      }
    }
    if (!isSlot(selected) && performance.now() < reachUntil) {
      selected.group.getWorldPosition(feltPoint);
      feltPoint.addScaledVector(normal.set(0, 0, 1).applyQuaternion(selected.group.quaternion), .62);
      feltPoint.y = 1.08;
      player.reachAt(feltPoint);
    }
    if (selected.kind === 'grand-slot') salonCamera(dt);
    if (Input.pressed('pause')) stand();
  }
  room.update(time, player?.position);
  staff.update(dt, mode === 'seated' ? selected : null, seatPosition);
  if (qaView) { player.camera.position.set(qaView[0], qaView[1], qaView[2]); player.camera.lookAt(qaView[3], qaView[4], qaView[5]); }
  player.camera.aspect = innerWidth / innerHeight; player.camera.updateProjectionMatrix();
  // Card, dice and roulette panels cover the room almost completely, so the
  // hidden 3D scene drops to four frames a second while a guest is seated there.
  const covered = mode === 'seated' && !isSlot(selected);
  const due = !covered || time - lastCoveredRender >= .25;
  if (!window.loungeQA?.skipRender && due) {
    if (covered) lastCoveredRender = time;
    renderer.frame(room.scene, player.camera, time);
    renderer.measure(dt * 1000);
  }
  Input.endFrame();
}
boot();

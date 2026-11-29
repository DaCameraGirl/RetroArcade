import * as THREE from 'three';
import { Save } from './save.js';
import { Audio, TRACKS } from './audio.js';
import { GAMES, ACHIEVEMENTS, PRIZES, gameById, getDailyChallenge } from '../data.js';
import { PRESET_NAMES } from './renderer.js';
import { AVATAR_OPTIONS, loadCustomAvatar } from '../lobby/avatar.js';

const $ = s => document.querySelector(s);
const modal = $('#modal'), box = $('#modal-box');
let onCloseFn = null;
let keyHandler = null;

export const UI = {
  app: null,
  get open() { return !modal.classList.contains('hidden'); },
  show(html, { onClose = null, keys = null } = {}) {
    box.innerHTML = html; modal.classList.remove('hidden'); onCloseFn = onClose; keyHandler = keys;
    const first = box.querySelector('button, input'); if (first) setTimeout(() => first.focus({ preventScroll: true }), 30);
  },
  close(silent = false) {
    if (modal.classList.contains('hidden')) return;
    modal.classList.add('hidden'); box.innerHTML = ''; keyHandler = null;
    const fn = onCloseFn; onCloseFn = null; if (fn && !silent) fn();
  },
  toast(title, sub = '') {
    const t = document.createElement('div'); t.className = 'toast'; t.innerHTML = `${title}${sub ? `<small>${sub}</small>` : ''}`;
    $('#toasts').appendChild(t); setTimeout(() => t.remove(), 3900);
  },
  banner(text, sub = '') {
    const b = $('#gh-banner');
    if (!text) { b.classList.add('hidden'); return; }
    b.innerHTML = text + (sub ? `<small>${sub}</small>` : ''); b.classList.remove('hidden');
  },
  hud({ score, hi, level, lives, title }) {
    if (score !== undefined) $('#gh-score').textContent = Math.floor(score).toLocaleString();
    if (hi !== undefined) $('#gh-hi').textContent = Math.floor(hi).toLocaleString();
    if (level !== undefined) $('#gh-level').textContent = level;
    if (title !== undefined) $('#gh-title').textContent = title;
    if (lives !== undefined) $('#gh-lives').textContent = lives;
  },
  tickets(n) { $('#ticket-count').textContent = n.toLocaleString(); },
  nowPlaying(text) { $('#now-playing').textContent = text; },
  prompt(text) { const p = $('#prompt'); if (!text) p.classList.add('hidden'); else { p.innerHTML = text; p.classList.remove('hidden'); } },

  // ---------- Menus ----------
  settingsHtml(gameId) {
    const s = Save.settings, v = Save.volume(gameId || 'lobby');
    const seg = (name, opts, cur) => `<div class="seg" data-seg="${name}">${opts.map(o => `<button class="${o === cur ? 'on' : ''}" data-v="${o}">${o.toUpperCase()}</button>`).join('')}</div>`;
    return `
      <h3>${gameId ? 'SOUND FOR THIS GAME' : 'ARCADE SOUND'}</h3>
      <div class="row">Master <input type="range" min="0" max="1" step="0.05" value="${s.master}" data-master></div>
      <div class="row">Music <input type="range" min="0" max="1" step="0.05" value="${v.music}" data-vol="music"></div>
      <div class="row">Effects <input type="range" min="0" max="1" step="0.05" value="${v.sfx}" data-vol="sfx"></div>
      <div class="row">Audio <button class="mbtn" data-act="mute" style="padding:8px 12px">${s.muted ? 'UNMUTE' : 'MUTE'}</button></div>
      <h3>GAMEPLAY & GRAPHICS</h3>
      <div class="row">Difficulty ${seg('difficulty', ['normal', 'arcade', 'hard'], s.difficulty || 'arcade')}</div>
      <div class="row">Preset ${seg('preset', PRESET_NAMES, this.app.renderer.presetName)}</div>
      <div class="row">CRT filter ${seg('crt', ['on', 'off'], s.crt ? 'on' : 'off')}</div>
      <div class="row">Game view ${seg('view', ['cabinet', 'full'], this.app.viewMode())}</div>
      <div class="row">Camera ${seg('cam', ['first', 'third'], s.cam)}</div>
      <div class="row">Atmosphere ${seg('env', ['neon', 'day', 'night', 'party'], s.envMode || 'neon')}</div>
      <div class="row">Look speed <input type="range" min="0.3" max="2.5" step="0.1" value="${s.sens}" data-sens></div>
      <div class="row">Fullscreen <button class="mbtn" data-act="fs" style="padding:8px 12px">TOGGLE</button></div>
      <p class="muted" id="perf-line"></p>`;
  },
  bindSettings(gameId) {
    box.querySelector('[data-master]')?.addEventListener('input', e => {
      const val = parseFloat(e.target.value);
      Save.setSetting('master', val);
      Audio.setVolumes({ master: val });
    });
    box.querySelectorAll('[data-vol]').forEach(el => el.addEventListener('input', () => {
      Save.setVolume(gameId || 'lobby', el.dataset.vol, parseFloat(el.value)); Audio.setVolumes(Save.volume(gameId || 'lobby'));
    }));
    box.querySelector('[data-act=mute]')?.addEventListener('click', e => {
      const next = !Save.settings.muted;
      Save.setSetting('muted', next);
      Audio.setVolumes({ muted: next });
      e.target.textContent = next ? 'UNMUTE' : 'MUTE';
      this.app.syncMuteBtn?.();
    });
    box.querySelector('[data-sens]')?.addEventListener('input', e => Save.setSetting('sens', parseFloat(e.target.value)));
    box.querySelectorAll('[data-seg]').forEach(seg => seg.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
      seg.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b));
      const v = b.dataset.v, name = seg.dataset.seg;
      Audio.sfx('select');
      if (name === 'preset') { Save.setSetting('preset', v); this.app.setPreset(v); }
      if (name === 'difficulty') { Save.setSetting('difficulty', v); }
      if (name === 'crt') { Save.setSetting('crt', v === 'on'); this.app.applyCrt(); }
      if (name === 'view') { Save.setSetting('view', v); this.app.setViewMode(v); }
      if (name === 'cam') { Save.setSetting('cam', v); this.app.setCamMode(v); }
      if (name === 'env') { Save.setSetting('envMode', v); this.app.setEnvMode?.(v); }
    }));
    box.querySelector('[data-act=fs]')?.addEventListener('click', () => this.app.toggleFullscreen());
    const perf = box.querySelector('#perf-line');
    if (perf) { const st = this.app.renderer.stats; perf.textContent = `Running at about ${st.fps || '?'} fps, render scale ${this.app.renderer.dpr.toFixed(2)}.`; }
  },
  lobbyMenu() {
    Audio.sfx('select');
    this.show(`<h2>NEON NIGHTS</h2>
      <div class="menu-list">
        <button class="mbtn primary" data-a="resume">BACK TO THE FLOOR</button>
        <button class="mbtn" data-a="daily">DAILY CHALLENGE</button>
        <button class="mbtn" data-a="prizes">3D PRIZE SHOP</button>
        <button class="mbtn" data-a="trophy">TROPHY ROOM</button>
        <button class="mbtn" data-a="boards">HIGH SCORES</button>
        <button class="mbtn" data-a="ach">ACHIEVEMENTS</button>
        <button class="mbtn" data-a="avatar">AVATAR</button>
        <button class="mbtn" data-a="jukebox">JUKEBOX</button>
        <button class="mbtn" data-a="settings">SETTINGS</button>
        <button class="mbtn" data-a="help">HOW TO PLAY</button>
        <button class="mbtn" data-a="casino">GO TO THE CASINO FLOOR</button>
      </div>`, { onClose: () => this.app.lobbyResume() });
    box.onclick = e => {
      const a = e.target.closest('[data-a]')?.dataset.a; if (!a) return;
      if (a === 'resume') this.close();
      if (a === 'daily') this.dailyChallenge();
      if (a === 'prizes') this.prizes();
      if (a === 'trophy') this.trophyRoom();
      if (a === 'boards') this.boards();
      if (a === 'ach') this.achievements();
      if (a === 'avatar') this.avatarMenu();
      if (a === 'jukebox') this.jukebox();
      if (a === 'settings') { this.show(`<h2>SETTINGS</h2>${this.settingsHtml(null)}<div class="menu-list" style="margin-top:16px"><button class="mbtn primary" data-a="back">DONE</button></div>`, { onClose: () => this.app.lobbyResume() }); this.bindSettings(null); box.onclick = ev => { if (ev.target.closest('[data-a=back]')) this.lobbyMenu(); }; }
      if (a === 'help') this.help();
      if (a === 'casino') location.href = '../index.html';
    };
  },
  avatarMenu() {
    const cur = { ...Save.settings.avatar };
    const seg = (k, opts) => `<div class="seg" data-av="${k}">${opts.map(o => `<button class="${o === cur[k] ? 'on' : ''}" data-v="${o}">${o.toUpperCase()}</button>`).join('')}</div>`;
    const swatches = (k, cols) => `<div class="seg" data-av="${k}">${cols.map(c => `<button class="${c === cur[k] ? 'on' : ''}" data-v="${c}" style="background:${c};min-width:24px;height:24px;border:2px solid ${c === cur[k] ? '#fff' : 'transparent'}" aria-label="${c}"></button>`).join('')}</div>`;
    let previewRaf = 0, previewRen = null, previewScene = null, previewGroup = null, previewAnim = null, rotY = 0.35, dragging = false, lastX = 0;
    const stopPreview = () => {
      cancelAnimationFrame(previewRaf);
      if (previewRen) { previewRen.dispose(); previewRen = null; }
      this.app.lobbyResume();
    };
    this.show(`<h2>CUSTOMIZE AVATAR</h2>
      <div style="display:flex;gap:14px;flex-wrap:wrap;align-items:flex-start;justify-content:center">
        <div style="display:flex;flex-direction:column;align-items:center">
          <canvas id="av-preview" width="210" height="270" style="border-radius:12px;background:radial-gradient(#241344,#0a0616);border:1px solid #3ff6ff66;cursor:grab"></canvas>
          <small class="muted" style="margin-top:4px">Drag to rotate</small>
        </div>
        <div style="flex:1;min-width:250px">
          <div class="row">Character ${seg('gender', AVATAR_OPTIONS.genders)}</div>
          <div class="row">Outfit ${seg('outfit', AVATAR_OPTIONS.outfits)}</div>
          <div class="row">Hair ${seg('hairStyle', AVATAR_OPTIONS.hairStyles)}</div>
          <div class="row">Glasses ${seg('glasses', AVATAR_OPTIONS.glasses)}</div>
          <div class="row">Jewelry ${seg('jewelry', AVATAR_OPTIONS.jewelry)}</div>
          <div class="row">Skin ${swatches('skinColor', AVATAR_OPTIONS.skinColors)}</div>
          <div class="row">Hair Color ${swatches('hairColor', AVATAR_OPTIONS.hairColors)}</div>
          <div class="row">Eyes ${swatches('eyeColor', AVATAR_OPTIONS.eyeColors)}</div>
          <div class="row">Top ${swatches('clothingColor', AVATAR_OPTIONS.clothingColors)}</div>
          <div class="row">Pants ${swatches('pantsColor', AVATAR_OPTIONS.pantsColors)}</div>
        </div>
      </div>
      <div class="menu-list" style="margin-top:12px"><button class="mbtn primary" data-a="back">DONE</button></div>`, { onClose: stopPreview });

    const cv = box.querySelector('#av-preview');
    if (cv) {
      try {
        previewRen = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true });
        previewRen.setSize(210, 270, false);
        previewScene = new THREE.Scene();
        previewScene.add(new THREE.HemisphereLight(0xd8e8ff, 0x261838, 2.2));
        const key = new THREE.DirectionalLight(0xffffff, 1.8); key.position.set(2, 4, 3); previewScene.add(key);
        const cam = new THREE.PerspectiveCamera(36, 210 / 270, .1, 20);
        cam.position.set(0, 1.0, 2.95); cam.lookAt(0, .88, 0);
        previewGroup = new THREE.Group(); previewScene.add(previewGroup);
        const refreshModel = () => {
          loadCustomAvatar(cur).then(res => {
            if (!previewRen) return;
            previewGroup.clear();
            previewGroup.add(res.root);
            previewAnim = res.animator;
          }).catch(() => {});
        };
        refreshModel();
        cv.addEventListener('pointerdown', e => { dragging = true; lastX = e.clientX; cv.style.cursor = 'grabbing'; });
        window.addEventListener('pointerup', () => { dragging = false; if (cv) cv.style.cursor = 'grab'; });
        cv.addEventListener('pointermove', e => { if (dragging) { rotY += (e.clientX - lastX) * 0.015; lastX = e.clientX; } });
        let prevT = performance.now();
        const tick = now => {
          if (!previewRen) return;
          const dt = Math.min(0.05, (now - prevT) / 1000); prevT = now;
          if (!dragging) rotY += dt * 0.65;
          previewGroup.rotation.y = rotY;
          previewAnim?.update(dt);
          previewRen.render(previewScene, cam);
          previewRaf = requestAnimationFrame(tick);
        };
        previewRaf = requestAnimationFrame(tick);
      } catch {}
    }

    box.onclick = e => {
      const b = e.target.closest('[data-v]');
      if (b) {
        const k = b.closest('[data-av]').dataset.av;
        cur[k] = b.dataset.v;
        Save.setSetting('avatar', { ...cur });
        this.app.updateAvatar?.(cur);
        Audio.sfx('select');
        stopPreview();
        this.avatarMenu();
        return;
      }
      if (e.target.closest('[data-a=back]')) { stopPreview(); this.lobbyMenu(); }
    };
  },
  help() {
    this.show(`<h2>HOW TO PLAY</h2>
      <p>Walk the floor with <b>WASD</b>; hold <b>Shift</b> to run. Click the screen to capture the mouse. Move it to look left, right, up, down and behind you. Press <b>Esc</b> to release it. Press <b>V</b> to switch between third and first person. On touch screens, use the left stick and drag the right side to look.</p>
      <p>Walk up to a cabinet and press <b>E</b> or tap <b>USE</b> to play. Every game pauses with <b>P</b>, <b>Esc</b> or the pause button.</p>
      <p>Finishing a game pays out tickets. Spend them at the prize counter by the door. Press <b>V</b> on the floor to switch between first and third person.</p>
      <div class="menu-list"><button class="mbtn primary" data-a="back">BACK</button></div>`, { onClose: () => this.app.lobbyResume() });
    box.onclick = e => { if (e.target.closest('[data-a=back]')) this.lobbyMenu(); };
  },
  boardTable(id) {
    const b = Save.board(id);
    if (!b.length) return '<p class="muted center">No scores yet. Be the first.</p>';
    return `<table class="board">${b.map((e, i) => `<tr><td>${i + 1}.</td><td>${e.n}</td><td>${e.d || ''}</td><td>${e.s.toLocaleString()}</td></tr>`).join('')}</table>`;
  },
  boards(sel = GAMES[0].id) {
    this.show(`<h2>HIGH SCORES</h2>
      <div class="seg" style="justify-content:center;margin-bottom:12px">${GAMES.map(g => `<button class="${g.id === sel ? 'on' : ''}" data-g="${g.id}">${g.title}</button>`).join('')}</div>
      ${this.boardTable(sel)}
      <div class="menu-list" style="margin-top:14px"><button class="mbtn primary" data-a="back">BACK</button></div>`, { onClose: () => this.app.lobbyResume() });
    box.onclick = e => {
      const g = e.target.closest('[data-g]'); if (g) { Audio.sfx('select'); this.boards(g.dataset.g); }
      if (e.target.closest('[data-a=back]')) this.lobbyMenu();
    };
  },
  dailyChallenge() {
    const d = getDailyChallenge();
    const done = Save.isDailyDone(d.date);
    const g = gameById(d.game);
    this.show(`<h2>DAILY CHALLENGE</h2>
      <p class="center muted">${d.date}</p>
      <div class="prize" style="flex-direction:column;align-items:flex-start;gap:6px">
        <div><b style="color:var(--cyan)">${d.title}</b> · <span>${g?.title || d.game}</span></div>
        <div>${d.desc}</div>
        <div style="color:var(--yellow);font-weight:bold">Reward: +${d.reward} Tickets · Status: ${done ? 'CLAIMED ✓' : 'OPEN'}</div>
      </div>
      <div class="menu-list" style="margin-top:14px"><button class="mbtn primary" data-a="back">BACK</button></div>`, { onClose: () => this.app.lobbyResume() });
    box.onclick = e => { if (e.target.closest('[data-a=back]')) this.lobbyMenu(); };
  },
  trophyRoom() {
    const trophies = PRIZES.filter(p => p.cat === 'trophy' || p.cat === 'collectible');
    const owned = trophies.filter(p => Save.ownsPrize(p.id));
    const achGot = ACHIEVEMENTS.filter(a => Save.hasAch(a.id)).length;
    const played = Object.keys(Save.data.plays).length;
    this.show(`<h2>PERSONAL TROPHY ROOM</h2>
      <p class="center muted">Trophies: ${owned.length}/${trophies.length} · Achievements: ${achGot}/${ACHIEVEMENTS.length} · Cabinets Played: ${played}/${GAMES.length}</p>
      ${trophies.map(p => {
        const own = Save.ownsPrize(p.id);
        return `<div class="ach ${own ? 'got' : ''}"><i></i><div><b>${p.name}</b><span>${own ? p.desc : 'Redeem at Prize Counter (' + p.cost + ' TIX)'}</span></div></div>`;
      }).join('')}
      <div class="menu-list" style="margin-top:14px"><button class="mbtn primary" data-a="back">BACK</button></div>`, { onClose: () => this.app.lobbyResume() });
    box.onclick = e => { if (e.target.closest('[data-a=back]')) this.lobbyMenu(); };
  },
  achievements() {
    const got = ACHIEVEMENTS.filter(a => Save.hasAch(a.id)).length;
    this.show(`<h2>ACHIEVEMENTS</h2><p class="center muted">${got} of ${ACHIEVEMENTS.length} unlocked</p>
      ${ACHIEVEMENTS.map(a => `<div class="ach ${Save.hasAch(a.id) ? 'got' : ''}"><i></i><div><b>${a.name}</b><span>${a.desc}</span></div></div>`).join('')}
      <div class="menu-list" style="margin-top:14px"><button class="mbtn primary" data-a="back">BACK</button></div>`, { onClose: () => this.app.lobbyResume() });
    box.onclick = e => { if (e.target.closest('[data-a=back]')) this.lobbyMenu(); };
  },
  jukebox() {
    const cur = Save.settings.track, on = Save.settings.jukeboxOn;
    const tracks = TRACKS.filter(t => t.jukebox);
    this.show(`<h2>JUKEBOX</h2><p class="center muted">Original chiptune songs made for Neon Nights</p>
      ${tracks.map(t => {
        const locked = t.prize && !Save.ownsPrize(t.prize);
        return `<div class="track ${t.id === cur && on ? 'on' : ''} ${locked ? 'locked' : ''}" data-t="${locked ? '' : t.id}"><b>${t.title}</b><span>${locked ? 'Prize counter' : t.bpm + ' bpm'}</span></div>`;
      }).join('')}
      <div class="menu-list" style="margin-top:14px"><button class="mbtn" data-a="off">${on ? 'TURN JUKEBOX OFF' : 'TURN JUKEBOX ON'}</button><button class="mbtn primary" data-a="close">DONE</button></div>`,
      { onClose: () => this.app.lobbyResume() });
    box.onclick = e => {
      const t = e.target.closest('[data-t]');
      if (t && t.dataset.t) {
        Save.setSetting('track', t.dataset.t); Save.setSetting('jukeboxOn', true); this.app.playJukebox(); this.app.achieve('lobby:dj'); this.jukebox(); return;
      }
      if (e.target.closest('[data-a=off]')) { Save.setSetting('jukeboxOn', !on); this.app.playJukebox(); this.jukebox(); }
      if (e.target.closest('[data-a=close]')) this.close();
    };
  },
  prizes(cat = 'all') {
    const t = Save.data.tickets;
    const cats = [['all', 'ALL'], ['trophy', 'TROPHIES'], ['collectible', 'COLLECTIBLES'], ['gear', 'AVATAR GEAR'], ['music', 'MUSIC & TRIM']];
    const items = cat === 'all' ? PRIZES : PRIZES.filter(p => p.cat === cat);
    const av = Save.settings.avatar || {};
    this.show(`<h2>3D PRIZE SHOP</h2><p class="center"><span class="ticket-ico"></span><b style="color:var(--yellow)">${t.toLocaleString()}</b> tickets · Owned: ${Save.data.prizes.length}/${PRIZES.length}</p>
      <div style="display:flex;gap:6px;flex-wrap:wrap;justify-content:center;margin-bottom:10px">
        ${cats.map(([id, lbl]) => `<button class="mbtn ${cat === id ? 'primary' : ''}" data-cat="${id}" style="padding:5px 9px;font-size:11px">${lbl}</button>`).join('')}
      </div>
      ${items.map(p => {
        const own = Save.ownsPrize(p.id);
        const equipped = own && p.gear && Object.entries(p.gear).every(([k, v]) => av[k] === v);
        const btnTxt = own ? (p.gear ? (equipped ? 'EQUIPPED' : 'EQUIP') : 'OWNED') : `${p.cost} TIX`;
        return `<div class="prize"><div><b>${p.name}</b><span>${p.desc}</span></div>
          <button class="mbtn ${own ? (p.gear && !equipped ? 'primary' : '') : (t >= p.cost ? 'primary' : '')}" data-p="${p.id}" ${own && !p.gear ? 'disabled' : ''} style="min-width:110px">${btnTxt}</button></div>`;
      }).join('')}
      <p class="muted center">Earn tickets across all 17 cabinets. Trophies appear in 3D on the counter &amp; Trophy Room.</p>
      <div class="menu-list"><button class="mbtn" data-a="trophy">TROPHY ROOM</button><button class="mbtn primary" data-a="close">DONE</button></div>`, { onClose: () => this.app.lobbyResume() });
    box.onclick = e => {
      const c = e.target.closest('[data-cat]')?.dataset.cat;
      if (c) { this.prizes(c); return; }
      if (e.target.closest('[data-a=trophy]')) { this.trophyRoom(); return; }
      const b = e.target.closest('[data-p]');
      if (b) {
        const p = PRIZES.find(x => x.id === b.dataset.p);
        if (!p) return;
        if (Save.ownsPrize(p.id)) {
          if (p.gear) {
            const nextAv = { ...Save.settings.avatar, ...p.gear };
            Save.setSetting('avatar', nextAv);
            this.app.updateAvatar?.(nextAv);
            Audio.sfx('power'); this.toast('GEAR EQUIPPED', p.name); this.prizes(cat);
          }
          return;
        }
        if (!Save.redeemPrize(p)) { Audio.sfx('denied'); this.toast('NOT ENOUGH TICKETS', `${p.cost - Save.data.tickets} more to go`); return; }
        if (p.gear) {
          const nextAv = { ...Save.settings.avatar, ...p.gear };
          Save.setSetting('avatar', nextAv);
          this.app.updateAvatar?.(nextAv);
        }
        Audio.sfx('cheer'); this.toast('PRIZE REDEEMED', p.name);
        this.app.onPrize(p); this.prizes(cat); return;
      }
      if (e.target.closest('[data-a=close]')) this.close();
    };
  },
  pauseMenu(game) {
    const g = gameById(game.id);
    const c = g.ctrl || {};
    this.show(`<h2>PAUSED</h2><p class="center muted">${g.title}</p>
      <div style="background:rgba(15,23,42,.8);border:1px solid rgba(63,246,255,.35);border-radius:10px;padding:10px 12px;margin:10px 0;font-size:12px;line-height:1.5">
        <div><b style="color:var(--cyan)">KEYBOARD:</b> ${c.kb || g.controls}</div>
        <div><b style="color:var(--yellow)">MOUSE:</b> ${c.mouse || 'N/A'}</div>
        <div><b style="color:var(--pink)">TOUCH:</b> ${c.touch || 'Virtual Stick &amp; A/B Buttons'}</div>
      </div>
      <div class="menu-list">
        <button class="mbtn primary" data-a="resume">RESUME</button>
        <button class="mbtn" data-a="restart">RESTART</button>
        <button class="mbtn" data-a="exit">LEAVE CABINET</button>
      </div>
      <h3>CONTROLS</h3><p class="muted">${g.controls}</p>
      ${this.settingsHtml(game.id)}
      <h3>TOP SCORES</h3>${this.boardTable(game.id)}`, { onClose: () => this.app.resumeGame() });
    this.bindSettings(game.id);
    box.onclick = e => {
      const a = e.target.closest('[data-a]')?.dataset.a; if (!a) return;
      if (a === 'resume') this.close();
      if (a === 'restart') { this.close(true); this.app.restartGame(); }
      if (a === 'exit') { this.close(true); this.app.exitCabinet(); }
    };
  },
  // Three letter initials picker that works with keyboard, gamepad and touch.
  initials(score, rank) {
    return new Promise(resolve => {
      const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789 '.split('');
      const last = (localStorage.getItem('retroarcade3d_initials') || 'AAA').padEnd(3, 'A').slice(0, 3);
      const idx = last.split('').map(c => Math.max(0, letters.indexOf(c)));
      let slot = 0;
      const render = () => {
        box.querySelector('.initials').innerHTML = idx.map((v, i) => `<div class="${i === slot ? 'on' : ''}"><button data-up="${i}">&#9650;</button><b>${letters[v]}</b><button data-dn="${i}">&#9660;</button></div>`).join('');
      };
      const done = () => { const n = idx.map(i => letters[i]).join('').trim() || 'YOU'; localStorage.setItem('retroarcade3d_initials', n); this.close(true); resolve(n); };
      this.show(`<h2>NEW HIGH SCORE</h2><p class="center" style="font-size:28px;color:var(--yellow)">${score.toLocaleString()}</p>
        <p class="center muted">Rank ${rank}. Enter your initials.</p><div class="initials"></div>
        <div class="menu-list"><button class="mbtn primary" data-a="ok">SAVE</button></div>`, {
        keys: e => {
          if (e.code === 'ArrowUp' || e.code === 'KeyW') idx[slot] = (idx[slot] + 1) % letters.length;
          else if (e.code === 'ArrowDown' || e.code === 'KeyS') idx[slot] = (idx[slot] + letters.length - 1) % letters.length;
          else if (e.code === 'ArrowRight' || e.code === 'KeyD') slot = Math.min(2, slot + 1);
          else if (e.code === 'ArrowLeft' || e.code === 'KeyA') slot = Math.max(0, slot - 1);
          else if (/^Key[A-Z]$/.test(e.code) && e.key.length === 1 && !['KeyW', 'KeyS', 'KeyA', 'KeyD'].includes(e.code)) { idx[slot] = letters.indexOf(e.key.toUpperCase()); slot = Math.min(2, slot + 1); }
          else if (e.code === 'Enter' || e.code === 'Space') { if (slot < 2) slot++; else done(); }
          else return;
          e.preventDefault(); Audio.sfx('tick'); render();
        },
      });
      render();
      box.onclick = e => {
        const up = e.target.closest('[data-up]'), dn = e.target.closest('[data-dn]');
        if (up) { slot = +up.dataset.up; idx[slot] = (idx[slot] + 1) % letters.length; Audio.sfx('tick'); render(); }
        if (dn) { slot = +dn.dataset.dn; idx[slot] = (idx[slot] + letters.length - 1) % letters.length; Audio.sfx('tick'); render(); }
        if (e.target.closest('[data-a=ok]')) done();
      };
    });
  },
  gameOver(game, score, tickets, rank) {
    return new Promise(resolve => {
      this.show(`<h2>GAME OVER</h2><p class="center" style="font-size:30px;color:var(--yellow)">${score.toLocaleString()}</p>
        ${rank >= 0 ? `<p class="center" style="color:var(--cyan)">Leaderboard rank ${rank + 1}</p>` : ''}
        <p class="center"><span class="ticket-ico"></span> You won <b style="color:var(--pink)">${tickets}</b> tickets</p>
        <h3>TOP SCORES</h3>${this.boardTable(game.id)}
        <div class="menu-list" style="margin-top:14px"><button class="mbtn primary" data-a="again">PLAY AGAIN</button><button class="mbtn" data-a="exit">LEAVE CABINET</button></div>`,
        { onClose: () => resolve('exit') });
      box.onclick = e => {
        const a = e.target.closest('[data-a]')?.dataset.a; if (!a) return;
        this.close(true); resolve(a);
      };
    });
  },
};

window.addEventListener('keydown', e => {
  if (!UI.open) return;
  if (keyHandler) { keyHandler(e); return; }
  if (e.code === 'Escape' || e.code === 'KeyP') { e.preventDefault(); UI.close(); }
}, true);

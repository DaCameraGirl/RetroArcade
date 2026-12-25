import * as THREE from 'three';
import { Save } from './save.js';
import { Audio, TRACKS } from './audio.js';
import { GAMES, ACHIEVEMENTS, PRIZES, TOURNAMENTS, RESORT_AREAS, areaHref, gameById, getDailyChallenge, getWeeklyChallenge } from '../data.js';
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
    box.innerHTML = html; box.scrollTop = 0; modal.classList.remove('hidden'); onCloseFn = onClose; keyHandler = keys;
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
    const seg = (name, opts, cur) => `<div class="seg" data-seg="${name}">${opts.map(o => `<button class="${o === cur ? 'on' : ''}" aria-pressed="${o === cur}" data-v="${o}">${o.toUpperCase()}</button>`).join('')}</div>`;
    return `
      <section class="settings-controls">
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
      <div class="row">Lighting ${seg('env', ['warm', 'day', 'night'], s.envMode)}</div>
      <div class="row">Reduced motion ${seg('motion', ['off', 'on'], s.reducedMotion ? 'on' : 'off')}</div>
      <div class="row">Look speed <input type="range" min="0.3" max="2.5" step="0.1" value="${s.sens}" data-sens></div>
      <div class="row">Fullscreen <button class="mbtn" data-act="fs" style="padding:8px 12px">TOGGLE</button></div>
      <p class="muted" id="perf-line"></p></section>`;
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
      seg.querySelectorAll('button').forEach(x => {
        x.classList.toggle('on', x === b);
        x.setAttribute('aria-pressed', x === b);
      });
      const v = b.dataset.v, name = seg.dataset.seg;
      Audio.sfx('select');
      if (name === 'preset') { Save.setSetting('preset', v); this.app.setPreset(v); }
      if (name === 'difficulty') { Save.setSetting('difficulty', v); }
      if (name === 'crt') { Save.setSetting('crt', v === 'on'); this.app.applyCrt(); }
      if (name === 'view') { Save.setSetting('view', v); this.app.setViewMode(v); }
      if (name === 'cam') { Save.setSetting('cam', v); this.app.setCamMode(v); }
      if (name === 'env') { Save.setSetting('envMode', v); this.app.setEnvMode?.(v); }
      if (name === 'motion') { Save.setSetting('reducedMotion', v === 'on'); document.body.classList.toggle('reduced-motion', v === 'on'); }
    }));
    box.querySelector('[data-act=fs]')?.addEventListener('click', () => this.app.toggleFullscreen());
    const perf = box.querySelector('#perf-line');
    if (perf) { const st = this.app.renderer.stats; perf.textContent = `Running at about ${st.fps || '?'} fps, render scale ${this.app.renderer.dpr.toFixed(2)}.`; }
  },
  lobbyMenu() {
    Audio.sfx('select');
    const rk = Save.resortRank();
    this.show(`<h2>RETROARCADE RESORT</h2>
      <p class="center muted">${Save.data.profile.name} · ${rk.title} (${rk.xp} XP) · ${rk.uniqueGames}/${GAMES.length} Games</p>
      <div class="menu-list">
        <button class="mbtn primary" data-a="resume">BACK TO THE FLOOR</button>
        <button class="mbtn" data-a="directory">RESORT DIRECTORY &amp; FAST TRAVEL</button>
        <button class="mbtn" data-a="profile">PLAYER PROFILE &amp; SAVE</button>
        <button class="mbtn" data-a="daily">DAILY &amp; WEEKLY CHALLENGES</button>
        <button class="mbtn" data-a="tourney">TOURNAMENTS</button>
        <button class="mbtn" data-a="prizes">3D PRIZE SHOP</button>
        <button class="mbtn" data-a="trophy">TROPHY ROOM</button>
        <button class="mbtn" data-a="boards">HIGH SCORES</button>
        <button class="mbtn" data-a="ach">ACHIEVEMENTS</button>
        <button class="mbtn" data-a="avatar">AVATAR</button>
        <button class="mbtn" data-a="jukebox">JUKEBOX</button>
        <button class="mbtn" data-a="settings">SETTINGS</button>
        <button class="mbtn" data-a="help">HOW TO PLAY</button>
        <button class="mbtn" data-a="casino">ENTER THE 3D CASINO</button>
      </div>`, { onClose: () => this.app.lobbyResume() });
    box.onclick = e => {
      const a = e.target.closest('[data-a]')?.dataset.a; if (!a) return;
      if (a === 'resume') this.close();
      if (a === 'directory') this.resortDirectory();
      if (a === 'profile') this.profileMenu();
      if (a === 'daily') this.dailyChallenge();
      if (a === 'tourney') this.tournaments();
      if (a === 'prizes') this.prizes();
      if (a === 'trophy') this.trophyRoom();
      if (a === 'boards') this.boards();
      if (a === 'ach') this.achievements();
      if (a === 'avatar') this.avatarMenu();
      if (a === 'jukebox') this.jukebox();
      if (a === 'settings') { this.show(`<h2>SETTINGS</h2>${this.settingsHtml(null)}<div class="menu-list" style="margin-top:16px"><button class="mbtn primary" data-a="back">DONE</button></div>`, { onClose: () => this.app.lobbyResume() }); this.bindSettings(null); box.onclick = ev => { if (ev.target.closest('[data-a=back]')) this.lobbyMenu(); }; }
      if (a === 'help') this.help();
      if (a === 'casino') location.href = 'lounge.html' + location.search;
    };
  },
  avatarMenu(opts = {}) {
    const cur = { ...Save.settings.avatar };
    let previewPose = 'Idle', faceView = false, previewVersion = 0;
    const seg = (k, items) => `<div class="seg" data-av="${k}">${items.map(o => `<button class="${o === cur[k] ? 'on' : ''}" data-v="${o}">${o.toUpperCase()}</button>`).join('')}</div>`;
    const swatches = (k, cols) => `<div class="seg" data-av="${k}">${cols.map(c => `<button class="${c === cur[k] ? 'on' : ''}" data-v="${c}" style="background:${c};min-width:24px;height:24px;border:2px solid ${c === cur[k] ? '#fff' : 'transparent'}" aria-label="${c}"></button>`).join('')}</div>`;
    let previewRaf = 0, previewRen = null, previewScene = null, previewGroup = null, previewAnim = null, rotation = 0, pointerId = null, lastX = 0;
    const stopPreview = () => {
      cancelAnimationFrame(previewRaf);
      if (previewRen) { previewRen.dispose(); previewRen = null; }
      this.app.lobbyResume?.();
    };
    this.show(`<h2>CHOOSE MY AVATAR</h2>
      <div style="display:flex;gap:14px;flex-wrap:wrap;align-items:flex-start;justify-content:center">
        <div style="display:flex;flex-direction:column;align-items:center">
          <canvas id="av-preview" width="210" height="270"></canvas>
          <small class="muted" style="margin-top:4px">Drag to rotate</small>
          <div class="seg" id="av-view-seg" style="margin-top:6px">
            <button class="on" data-view="body" aria-pressed="true">FULL BODY</button>
            <button data-view="face" aria-pressed="false">FACE</button>
          </div>
          <div class="seg" id="av-pose-seg" style="margin-top:6px">
            <button class="on" data-pose="Idle">IDLE</button>
            <button data-pose="Walking">WALK</button>
            <button data-pose="Running">RUN</button>
          </div>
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
          <div class="row">Shoes ${swatches('shoesColor', AVATAR_OPTIONS.shoesColors)}</div>
        </div>
      </div>
      <div class="menu-list" style="margin-top:12px;display:flex;gap:10px;justify-content:center;flex-wrap:wrap">
        <button class="mbtn primary" data-a="save-play" style="min-width:190px">SAVE &amp; PLAY</button>
        <button class="mbtn" data-a="back">${opts.fromBoot ? 'BACK' : 'CANCEL'}</button>
      </div>`, { onClose: stopPreview });

    const cv = box.querySelector('#av-preview');
    const faceCenter = new THREE.Vector3(0, 1.57, 0);
    const refreshModel = () => {
      if (!previewGroup) return;
      const version = ++previewVersion;
      loadCustomAvatar(cur).then(res => {
        if (!previewRen || version !== previewVersion) return;
        previewGroup.clear();
        previewGroup.add(res.root);
        previewAnim = res.animator;
        const eyes = ['LeftEye', 'RightEye'].map(n => res.root.getObjectByName(n)).filter(Boolean);
        const head = res.root.getObjectByName('Head');
        if (eyes.length === 2) {
          res.root.updateMatrixWorld(true);
          faceCenter.copy(eyes[0].getWorldPosition(new THREE.Vector3())).add(eyes[1].getWorldPosition(new THREE.Vector3())).multiplyScalar(.5);
          faceCenter.y -= .02;
        } else if (head) {
          head.getWorldPosition(faceCenter);
          faceCenter.y += .065;
        }
        cv.dataset.avatar = res.cfg.gender;
        cv.dataset.outfit = res.cfg.outfit;
        previewAnim?.play(previewPose, { fade: 0.1, speed: previewPose === 'Running' ? 1.15 : 1 });
      }).catch(() => {});
    };
    if (cv) {
      try {
        previewRen = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true });
        previewRen.setSize(210, 270, false);
        previewScene = new THREE.Scene();
        previewScene.add(new THREE.HemisphereLight(0xf6f8ff, 0x878494, 1.65));
        const key = new THREE.DirectionalLight(0xfff0e7, 1.7); key.position.set(2, 4, 3); previewScene.add(key);
        const rim = new THREE.DirectionalLight(0xbdd5ff, .85); rim.position.set(-2, 3, -3); previewScene.add(rim);
        const cam = new THREE.PerspectiveCamera(36, 210 / 270, .1, 20);
        cam.position.set(0, 0.92, 3.35); cam.lookAt(0, .85, 0);
        previewGroup = new THREE.Group(); previewScene.add(previewGroup);
        refreshModel();
        cv.addEventListener('pointerdown', e => {
          if (pointerId !== null) return;
          pointerId = e.pointerId;
          cv.setPointerCapture(pointerId);
          lastX = e.clientX;
          cv.style.cursor = 'grabbing';
        });
        cv.addEventListener('lostpointercapture', () => { pointerId = null; cv.style.cursor = 'grab'; });
        cv.addEventListener('pointermove', e => {
          if (e.pointerId !== pointerId) return;
          rotation += (e.clientX - lastX) * .015;
          lastX = e.clientX;
        });
        let prevT = performance.now();
        const tick = now => {
          if (!previewRen) return;
          const dt = Math.min(0.05, (now - prevT) / 1000); prevT = now;
          previewGroup.rotation.y = rotation;
          const height = faceView ? faceCenter.y : .85;
          const distance = faceView ? .77 : 3.35;
          const center = faceView && Math.abs(rotation) < .15 ? faceCenter.x : 0;
          cam.position.x += (center - cam.position.x) * Math.min(1, dt * 16);
          cam.position.y += (height - cam.position.y) * Math.min(1, dt * 16);
          cam.position.z += (distance - cam.position.z) * Math.min(1, dt * 16);
          cam.lookAt(cam.position.x, cam.position.y, 0);
          previewAnim?.update(dt);
          previewRen.render(previewScene, cam);
          previewRaf = requestAnimationFrame(tick);
        };
        previewRaf = requestAnimationFrame(tick);
      } catch {}
    }

    box.onclick = e => {
      const viewBtn = e.target.closest('[data-view]');
      if (viewBtn) {
        faceView = viewBtn.dataset.view === 'face';
        rotation = 0;
        box.querySelectorAll('#av-view-seg button').forEach(btn => {
          const selected = btn === viewBtn;
          btn.classList.toggle('on', selected);
          btn.setAttribute('aria-pressed', String(selected));
        });
        return;
      }
      const poseBtn = e.target.closest('[data-pose]');
      if (poseBtn) {
        previewPose = poseBtn.dataset.pose;
        box.querySelectorAll('#av-pose-seg button').forEach(btn => btn.classList.toggle('on', btn === poseBtn));
        previewAnim?.play(previewPose, { fade: 0.15, speed: previewPose === 'Running' ? 1.15 : 1 });
        Audio.sfx('select');
        return;
      }
      const b = e.target.closest('[data-v]');
      if (b) {
        const segEl = b.closest('[data-av]');
        const k = segEl.dataset.av;
        cur[k] = b.dataset.v;
        segEl.querySelectorAll('button').forEach(btn => {
          const on = btn === b;
          btn.classList.toggle('on', on);
          if (btn.style.background) btn.style.borderColor = on ? '#fff' : 'transparent';
        });
        Save.setSetting('avatar', { ...cur });
        this.app.updateAvatar?.(cur);
        refreshModel();
        Audio.sfx('select');
        return;
      }
      if (e.target.closest('[data-a=save-play]')) {
        Save.setSetting('avatar', { ...cur });
        this.app.setCamMode?.('third');
        this.app.updateAvatar?.(cur);
        Audio.sfx('power');
        this.close();
        opts.onSave?.();
        return;
      }
      if (e.target.closest('[data-a=back]')) {
        if (opts.fromBoot) this.close();
        else { stopPreview(); this.lobbyMenu(); }
      }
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
    const w = getWeeklyChallenge();
    const dDone = Save.isDailyDone(d.date);
    const wDone = Save.isWeeklyDone(w.week);
    const gd = gameById(d.game);
    const gw = gameById(w.game);
    this.show(`<h2>DAILY &amp; WEEKLY CHALLENGES</h2>
      <div class="prize" style="flex-direction:column;align-items:flex-start;gap:6px;margin-bottom:10px">
        <div style="font-size:11px;color:#94a3b8">DAILY (${d.date})</div>
        <div><b style="color:var(--cyan)">${d.title}</b> · <span>${gd?.title || d.game}</span></div>
        <div>${d.desc}</div>
        <div style="color:var(--yellow);font-weight:bold">Reward: +${d.reward} Tickets · Status: ${dDone ? 'CLAIMED ✓' : 'OPEN'}</div>
      </div>
      <div class="prize" style="flex-direction:column;align-items:flex-start;gap:6px">
        <div style="font-size:11px;color:#94a3b8">WEEKLY (${w.week})</div>
        <div><b style="color:#c48b9f">${w.title}</b> · <span>${gw?.title || w.game}</span></div>
        <div>${w.desc}</div>
        <div style="color:var(--yellow);font-weight:bold">Reward: +${w.reward} Tickets · Status: ${wDone ? 'CLAIMED ✓' : 'OPEN'}</div>
      </div>
      <div class="menu-list" style="margin-top:14px"><button class="mbtn primary" data-a="back">BACK</button></div>`, { onClose: () => this.app.lobbyResume() });
    box.onclick = e => { if (e.target.closest('[data-a=back]')) this.lobbyMenu(); };
  },
  profileMenu() {
    const rk = Save.resortRank();
    const totalPlays = Object.entries(Save.data.plays).filter(([k]) => !k.endsWith('_wins')).reduce((s, [, v]) => s + v, 0);
    const mins = Math.floor((Save.data.stats.totalTimeSec || 0) / 60);
    const pct = rk.nextXp > rk.xp ? Math.min(100, Math.round((rk.xp / rk.nextXp) * 100)) : 100;
    this.show(`<h2>PLAYER PROFILE &amp; CAREER</h2>
      <div class="prize" style="flex-direction:column;align-items:stretch;gap:8px">
        <div style="display:flex;gap:8px;align-items:center">
          <input id="prof-name" maxlength="16" value="${Save.data.profile.name}" style="flex:1;padding:6px 10px;border-radius:8px;border:1px solid #8fb3d9;background:#0f172a;color:#fff;font-weight:bold">
          <button class="mbtn primary" data-a="save-name">SAVE NAME</button>
        </div>
        <div style="color:#d8bd72;font-weight:bold">${rk.title} · ${rk.xp} XP</div>
        <div style="height:8px;background:#1e293b;border-radius:4px;overflow:hidden"><div style="width:${pct}%;height:100%;background:linear-gradient(90deg,#8fb3d9,#c48b9f)"></div></div>
        <div style="font-size:12px;color:#cbd5e1;display:grid;grid-template-columns:1fr 1fr;gap:4px">
          <span>Games Played: ${totalPlays}</span>
          <span>Unique Games: ${rk.uniqueGames}/${GAMES.length}</span>
          <span>Achievements: ${rk.achCount}/${ACHIEVEMENTS.length}</span>
          <span>Tickets Earned: ${Save.data.ticketsEarned.toLocaleString()}</span>
          <span>Playtime: ${mins} min</span>
          <span>Joined: ${Save.data.profile.joined}</span>
        </div>
        <div style="font-size:10px;color:#94a3b8;border-top:1px solid #334155;padding-top:6px">
          Local Profile: Career stats, leaderboards, and virtual casino credits are stored locally on your device. AI opponents are simulated locally.
        </div>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px">
        <button class="mbtn" data-a="export">EXPORT SAVE</button>
        <button class="mbtn" data-a="import">IMPORT SAVE</button>
        <button class="mbtn" data-a="reset" style="border-color:#ef4444;color:#fca5a5">RESET SAVE</button>
      </div>
      <div class="menu-list" style="margin-top:12px"><button class="mbtn primary" data-a="back">BACK</button></div>`, { onClose: () => this.app.lobbyResume() });
    box.onclick = e => {
      const a = e.target.closest('[data-a]')?.dataset.a; if (!a) return;
      if (a === 'save-name') {
        const val = box.querySelector('#prof-name')?.value?.trim() || 'GUEST';
        Save.setProfile({ name: val });
        this.toast('PROFILE SAVED', `Welcome, ${val}!`);
        this.profileMenu();
      } else if (a === 'export') {
        const blob = new Blob([Save.exportJSON()], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url; link.download = `retroarcade-save-${new Date().toISOString().slice(0, 10)}.json`;
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        this.toast('SAVE EXPORTED', 'JSON backup downloaded');
      } else if (a === 'import') {
        const raw = prompt('Paste your RetroArcade save JSON:');
        if (raw && Save.importJSON(raw)) {
          this.toast('SAVE IMPORTED', 'Profile & stats restored!');
          this.profileMenu();
        } else if (raw) {
          this.toast('INVALID SAVE', 'Could not parse JSON backup');
        }
      } else if (a === 'reset') {
        if (confirm('Reset all local scores, tickets, and achievements?')) {
          Save.reset();
          this.toast('SAVE RESET', 'Fresh resort career started');
          this.profileMenu();
        }
      } else if (a === 'back') this.lobbyMenu();
    };
  },
  resortDirectory() {
    const wings = [...RESORT_AREAS.filter(a => a.page === 'arcade'),
      { id: 'casino', name: 'Casino Doorway', desc: 'Walk through to the casino atrium', pos: [0, 0, 10.1] }];
    const casino = RESORT_AREAS.filter(a => a.page === 'casino');
    this.show(`<h2>RESORT DIRECTORY &amp; FAST TRAVEL</h2>
      <p class="center muted">Jump directly to any entertainment wing</p>
      ${wings.map(w => `<div class="prize"><div><b>${w.name}</b><span>${w.desc}</span></div>
        <button class="mbtn primary" data-tp="${w.id}">GO</button></div>`).join('')}
      <h3>THE GRAND CASINO · PRACTICE CREDITS ONLY</h3>
      ${casino.map(a => `<div class="prize"><div><b>${a.name}</b><span>${a.desc}</span></div>
        <a class="mbtn primary" data-area="${a.id}" href="${areaHref(a)}">GO</a></div>`).join('')}
      <h3>PLAY A CABINET · CAMPAIGN</h3>
      <p class="center muted">Story Campaign · <b>${GAMES.filter(g => Save.hi(g.id) > 0).length}/${GAMES.length} chapters cleared</b></p>
      <div class="cabinet-directory">${GAMES.map((g, idx) => `<button class="mbtn" data-cabinet="${g.id}">Ch.${idx + 1} · ${g.title}${Save.hi(g.id) > 0 ? ' ✓' : ''}</button>`).join('')}</div>
      <div class="menu-list" style="margin-top:12px"><button class="mbtn primary" data-a="back">BACK</button></div>`, { onClose: () => this.app.lobbyResume() });
    box.onclick = e => {
      const cabinet = e.target.closest('[data-cabinet]')?.dataset.cabinet;
      if (cabinet) { this.close(); this.app.enterGame(cabinet); return; }
      const tp = e.target.closest('[data-tp]')?.dataset.tp;
      if (tp) {
        const w = wings.find(x => x.id === tp);
        if (w) {
          this.app.fastTravel?.(w.pos);
          this.close();
          this.toast('FAST TRAVEL', w.name);
        }
        return;
      }
      if (e.target.closest('[data-a=back]')) this.lobbyMenu();
    };
  },
  tournaments() {
    const prog = Save.data.gameUnlocks;
    this.show(`<h2>CHAMPIONSHIP TOURNAMENTS</h2>
      <p class="muted center">Beat 3 progressively stronger bots in each championship to win trophies &amp; bonus tickets!</p>
      ${TOURNAMENTS.map(t => {
        const best = Save.hi(t.game);
        const roundsDone = t.rounds.filter(r => best >= r.targetScore).length;
        const won = roundsDone === t.rounds.length;
        return `<div class="prize" style="flex-direction:column;align-items:stretch;gap:8px">
          <div style="display:flex;justify-content:space-between;align-items:center">
            <b style="color:var(--cyan)">${t.title}</b>
            <span style="color:${won ? '#7fb894' : 'var(--yellow)'};font-size:12px">${won ? 'CHAMPION ✓' : `Round ${Math.min(roundsDone + 1, 3)}/3 · +${t.reward} TIX`}</span>
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap">
            ${t.rounds.map((r, i) => {
              const cleared = best >= r.targetScore;
              return `<span style="font-size:11px;padding:3px 7px;border-radius:6px;background:${cleared ? '#14532d' : '#1e293b'};border:1px solid ${cleared ? '#7fb894' : '#475569'}">${i + 1}. ${r.name} (${r.bot}: ${r.targetScore}+)</span>`;
            }).join('')}
          </div>
          <div style="display:flex;gap:8px;justify-content:flex-end">
            ${won && !prog['claimed_' + t.id] ? `<button class="mbtn primary" data-claim="${t.id}">CLAIM +${t.reward} TIX &amp; TROPHY</button>` : ''}
            <button class="mbtn ${won ? '' : 'primary'}" data-play="${t.game}">PLAY ${gameById(t.game)?.title || t.game}</button>
          </div>
        </div>`;
      }).join('')}
      <div class="menu-list" style="margin-top:12px"><button class="mbtn primary" data-a="back">BACK</button></div>`, { onClose: () => this.app.lobbyResume() });
    box.onclick = e => {
      const claimId = e.target.closest('[data-claim]')?.dataset.claim;
      if (claimId) {
        const t = TOURNAMENTS.find(x => x.id === claimId);
        if (t && Save.unlockItem('claimed_' + t.id)) {
          Save.addTickets(t.reward);
          const trophy = PRIZES.find(p => p.id === t.trophyId);
          if (trophy) { Save.addPrize(trophy.id); this.app.onPrize?.(trophy); }
          Audio.sfx('cheer'); this.toast('CHAMPIONSHIP WON!', `+${t.reward} Tickets & Trophy!`);
          this.tournaments();
        }
        return;
      }
      const playId = e.target.closest('[data-play]')?.dataset.play;
      if (playId) { this.close(); this.app.enterGame?.(playId); return; }
      if (e.target.closest('[data-a=back]')) this.lobbyMenu();
    };
  },
  concessionMenu(kind = 'snacks') {
    const items = kind === 'vending'
      ? [
          { id: 'soda-cyan', name: 'Blue Crystal Fizz', desc: 'Refreshing cyber soda · Speed boost feel!', cost: 10 },
          { id: 'soda-pink', name: 'Synthwave Berry', desc: 'Sparkling arcade energy drink', cost: 12 },
          { id: 'soda-gold', name: 'Golden Token Cola', desc: 'Limited-edition collector can', cost: 18 },
        ]
      : [
          { id: 'popcorn', name: 'Pixel Butter Popcorn', desc: 'Freshly popped by our arcade attendant', cost: 10 },
          { id: 'pretzel', name: 'Sea Salt Pretzel', desc: 'Warm & crispy between cabinet runs', cost: 14 },
          { id: 'combo', name: 'VIP Gamer Combo', desc: 'Popcorn + Soda + Lucky High-Five!', cost: 20 },
        ];
    this.show(`<h2>${kind === 'vending' ? 'VENDING MACHINE' : 'CONCESSION STAND'}</h2>
      <p class="center"><span class="ticket-ico"></span><b style="color:var(--yellow)">${Save.data.tickets.toLocaleString()}</b> tickets available</p>
      ${items.map(it => `<div class="prize"><div><b>${it.name}</b><span>${it.desc}</span></div>
        <button class="mbtn ${Save.data.tickets >= it.cost ? 'primary' : ''}" data-buy="${it.id}">${it.cost} TIX</button></div>`).join('')}
      <div class="menu-list" style="margin-top:12px"><button class="mbtn primary" data-a="close">DONE</button></div>`, { onClose: () => this.app.lobbyResume() });
    box.onclick = e => {
      const id = e.target.closest('[data-buy]')?.dataset.buy;
      if (id) {
        const it = items.find(x => x.id === id);
        if (!it || !Save.spendTickets(it.cost)) { Audio.sfx('denied'); this.toast('NOT ENOUGH TICKETS', 'Play cabinets to earn tickets!'); return; }
        Audio.sfx('power'); this.toast('ENJOY!', `Grabbed ${it.name}!`);
        this.concessionMenu(kind);
        return;
      }
      if (e.target.closest('[data-a=close]')) this.close();
    };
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
    this.show(`<h2>JUKEBOX</h2><p class="center muted">Original RetroArcade Grand chiptunes</p>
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
      <p class="muted center">Earn tickets across all ${GAMES.length} cabinets. Trophies appear in 3D on the counter &amp; Trophy Room.</p>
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
      <div style="background:rgba(15,23,42,.8);border:1px solid rgba(143,179,217,.35);border-radius:10px;padding:10px 12px;margin:10px 0;font-size:12px;line-height:1.5">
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
        const row = box.querySelector('.initials'); if (!row) return; // closed after SAVE
        row.innerHTML = idx.map((v, i) => `<div class="${i === slot ? 'on' : ''}"><button data-up="${i}">&#9650;</button><b>${letters[v]}</b><button data-dn="${i}">&#9660;</button></div>`).join('');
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
          else if (e.code === 'Enter' || e.code === 'Space') { e.preventDefault(); if (slot < 2) slot++; else { done(); return; } }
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

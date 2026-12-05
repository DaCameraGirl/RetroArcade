import { WORLDS, PLANTS, TUTORIAL_STEPS, levelConfig, plantPortrait } from './data.js';

export function createDoomUI(callbacks) {
  const root = document.createElement('div');
  root.id = 'doom-ui-root';
  root.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:26;font-family:system-ui,-apple-system,sans-serif;color:#fff';
  document.body.appendChild(root);

  const style = document.createElement('style');
  style.textContent = `
    #doom-ui-root button { pointer-events:auto; font-family:inherit; }
    .doom-top { position:fixed; top:50px; left:50%; transform:translateX(-50%); display:flex; gap:6px; align-items:center; flex-wrap:wrap; justify-content:center; max-width:98vw; pointer-events:none; }
    .doom-pill { background:rgba(10,16,28,.88); border:1px solid rgba(120,255,154,.45); border-radius:999px; padding:4px 10px; font-size:11px; display:flex; align-items:center; gap:6px; box-shadow:0 4px 16px rgba(0,0,0,.45); pointer-events:auto; max-width:52vw; overflow:hidden; text-overflow:ellipsis; }
    .doom-btn { cursor:pointer; background:rgba(24,38,54,.92); color:#dff; border:1px solid rgba(120,255,154,.55); border-radius:999px; padding:4px 9px; font-size:11px; font-weight:700; transition:transform .12s, background .12s; }
    .doom-btn:hover { transform:translateY(-1px); background:#234438; }
    .doom-wave { position:fixed; top:176px; left:50%; transform:translateX(-50%); background:linear-gradient(90deg,rgba(190,22,52,.92),rgba(110,12,38,.92)); border:2px solid #ff8899; padding:8px 20px; border-radius:12px; font-weight:900; letter-spacing:1.2px; font-size:16px; text-shadow:0 2px 8px #000; box-shadow:0 6px 24px rgba(255,40,80,.45); animation:doomPulse .7s ease-in-out infinite alternate; display:none; }
    .doom-tut { position:fixed; top:92px; left:50%; transform:translateX(-50%); width:min(540px,92vw); background:rgba(12,20,34,.94); border:2px solid #ffe448; border-radius:14px; padding:10px 14px; box-shadow:0 8px 30px rgba(0,0,0,.6); pointer-events:auto; display:none; }
    .doom-tut-arrow { display:inline-block; color:#ffe448; font-size:18px; animation:doomBounce .65s ease-in-out infinite alternate; margin-right:6px; }
    .doom-dock { position:fixed; bottom:10px; left:50%; transform:translateX(-50%); perspective:800px; display:none; gap:6px; flex-wrap:wrap; justify-content:center; max-width:97vw; background:rgba(10,15,24,.94); padding:8px 11px; border-radius:14px; border:1.5px solid rgba(120,255,154,.5); box-shadow:0 10px 30px rgba(0,0,0,.65); align-items:stretch; pointer-events:auto; }
    .doom-sun-box { display:flex; flex-direction:column; justify-content:center; align-items:center; background:linear-gradient(180deg,#3d2c08,#221804); border:2px solid #ffe448; border-radius:10px; padding:4px 10px; min-width:62px; }
    .doom-card { position:relative; overflow:hidden; display:flex; flex-direction:column; align-items:center; justify-content:space-between; width:82px; padding:6px 4px; border-radius:10px; border:2px solid #3f556e; background:linear-gradient(160deg,#243850 0%,#121d2b 65%,#0c131d 100%); box-shadow:0 5px 0 #080d14, 0 8px 14px rgba(0,0,0,.45), inset 0 1px 0 rgba(255,255,255,.22); color:#fff; cursor:pointer; transform:rotateX(6deg); transition:transform .14s ease, border-color .14s ease, box-shadow .14s ease; }
    .doom-card:hover { transform:rotateX(0deg) translateY(-3px); }
    .doom-card.sel { border-color:#78ff9a; box-shadow:0 0 16px rgba(120,255,154,.6), 0 6px 0 #14532d, inset 0 1px 0 rgba(255,255,255,.35); transform:rotateX(0deg) translateY(-5px) scale(1.04); }
    .doom-card.off { opacity:.52; }
    .doom-card-cd { position:absolute; left:0; bottom:0; right:0; background:rgba(0,0,0,.62); pointer-events:none; }
    .doom-modal { position:fixed; inset:0; background:rgba(5,9,18,.9); z-index:45; display:none; align-items:center; justify-content:center; padding:16px; pointer-events:auto; overflow:auto; touch-action:pan-y; -webkit-overflow-scrolling:touch; }
    .doom-modal-box { background:linear-gradient(180deg,#121d2e,#0b111d); border:2px solid rgba(120,255,154,.55); border-radius:16px; padding:18px 20px; width:min(740px,95vw); max-height:90dvh; overflow-y:auto; -webkit-overflow-scrolling:touch; touch-action:pan-y; box-shadow:0 16px 48px rgba(0,0,0,.75); }
    .doom-cta { cursor:pointer; background:linear-gradient(180deg,#2fd46b,#199646); color:#04160a; font-weight:900; border:none; border-radius:10px; padding:10px 18px; font-size:14px; letter-spacing:.5px; }
    .doom-cta.sec { background:#1e2d40; color:#cfe8ff; border:1px solid #486280; }
    @keyframes doomPulse { from { transform:translateX(-50%) scale(1); } to { transform:translateX(-50%) scale(1.05); } }
    @media (max-width: 900px), (max-height: 520px), (pointer: coarse) {
      .doom-top { top:max(46px, calc(env(safe-area-inset-top) + 44px)); gap:4px; }
      .doom-pill { font-size:10px; padding:3px 7px; max-width:94vw; }
      .doom-btn { font-size:10px; padding:3px 7px; }
      .doom-dock { bottom:max(6px, env(safe-area-inset-bottom)); max-width:98vw; padding:4px 6px; gap:5px; flex-wrap:nowrap; overflow-x:auto; justify-content:flex-start; }
      .doom-sun-box { min-width:44px; padding:3px 6px; flex:0 0 auto; }
      .doom-card { width:56px; padding:3px 2px; font-size:9px; flex:0 0 auto; transform:none; }
    }
    @keyframes doomBounce { from { transform:translateY(0); } to { transform:translateY(4px); } }
  `;
  root.appendChild(style);

  const topBar = document.createElement('div');
  topBar.className = 'doom-top';
  topBar.style.display = 'none';
  root.appendChild(topBar);

  const waveBanner = document.createElement('div');
  waveBanner.className = 'doom-wave';
  root.appendChild(waveBanner);

  const tutBox = document.createElement('div');
  tutBox.className = 'doom-tut';
  root.appendChild(tutBox);

  const dock = document.createElement('div');
  dock.className = 'doom-dock';
  root.appendChild(dock);

  const modal = document.createElement('div');
  modal.className = 'doom-modal';
  const modalBox = document.createElement('div');
  modalBox.className = 'doom-modal-box';
  modal.appendChild(modalBox);
  root.appendChild(modal);

  let voiceOn = false;
  let lastSpoken = '';

  function speak(text) {
    if (!voiceOn || !text || text === lastSpoken || typeof speechSynthesis === 'undefined') return;
    lastSpoken = text;
    try {
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.rate = 1.05;
      speechSynthesis.speak(u);
    } catch {}
  }

  function showWave(msg, ms = 2400) {
    waveBanner.textContent = msg;
    waveBanner.style.display = 'block';
    clearTimeout(waveBanner._t);
    waveBanner._t = setTimeout(() => { waveBanner.style.display = 'none'; }, ms);
  }

  function hideModal() {
    modal.style.display = 'none';
  }

  function renderTop(state) {
    if (state.state !== 'playing' && state.state !== 'paused') {
      topBar.style.display = 'none';
      return;
    }
    topBar.style.display = 'flex';
    const objText = state.tutorialActive
      ? 'TUTORIAL: Follow the guided steps below'
      : `${state.lc.mission.label}: ${state.lc.mission.desc} (${state.defeated}/${state.totalWave})`;
    topBar.innerHTML = `
      <div class="doom-pill"><b style="color:#78ff9a">OBJECTIVE</b> <span>${objText}</span></div>
      <button class="doom-btn" data-act="map">WORLD MAP</button>
      <button class="doom-btn" data-act="tut">TUTORIAL</button>
      <button class="doom-btn" data-act="help">HELP</button>
      <button class="doom-btn" data-act="restart">RESTART</button>
      <button class="doom-btn" data-act="pause">${state.state === 'paused' ? 'RESUME' : 'PAUSE'}</button>
    `;
  }

  function renderTutorial(state) {
    if (!state.tutorialActive || state.state !== 'playing') {
      tutBox.style.display = 'none';
      return;
    }
    const step = TUTORIAL_STEPS[state.tutStep] || TUTORIAL_STEPS[TUTORIAL_STEPS.length - 1];
    tutBox.style.display = 'block';
    tutBox.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px">
        <div><span class="doom-tut-arrow">⬇</span><b style="color:#ffe448;font-size:13px">${step.title}</b></div>
        <div style="display:flex;gap:6px">
          <button class="doom-btn" data-act="voice">${voiceOn ? 'VOICE ON' : 'VOICE OFF'}</button>
          <button class="doom-btn" data-act="skip-tut">SKIP TUTORIAL</button>
        </div>
      </div>
      <div style="margin-top:5px;font-size:12px;color:#e6f2ff">${step.text}</div>
    `;
    speak(step.voice);
  }

  function renderDock(state) {
    if (state.state !== 'playing' && state.state !== 'paused') {
      dock.style.display = 'none';
      return;
    }
    dock.style.display = 'flex';
    const avail = state.avail;
    const existing = state.hoveredPlant;
    const upCost = existing && existing.tier < 3 ? existing.tier * 75 : 0;
    const chorusCd = Math.ceil(state.chorusCd);
    const chorusReady = chorusCd <= 0 && state.sun >= 100;

    dock.innerHTML = `
      <div class="doom-sun-box">
        <div style="font-size:18px;line-height:1">☀</div>
        <b style="font-size:15px;color:#ffe448">${state.sun}</b>
        <small style="font-size:9px;color:#ffd888">SUN</small>
      </div>
      ${avail.map((p, i) => {
        const cd = state.cooldowns[PLANTS.indexOf(p)];
        const cdPct = p.cd > 0 ? Math.min(100, Math.round((cd / p.cd) * 100)) : 0;
        const ready = cd <= 0 && state.sun >= p.cost;
        const sel = !state.shovelMode && i === state.selectedCard;
        return `<button class="doom-card ${sel ? 'sel' : ''} ${ready ? '' : 'off'}" data-card="${i}" title="${p.desc}">
          <div class="doom-card-cd" style="height:${cdPct}%"></div>
          ${plantPortrait(p)}
          <div style="font-size:10px;font-weight:800;line-height:1.1;text-align:center">${p.name.replace('Savage ', '').replace('Killer ', '').replace('Venus ', '').replace('Angry ', '')}</div>
          <div style="font-size:10px;color:#ffe448;font-weight:700">☀${p.cost}${cd > 0 ? ` · ${Math.ceil(cd)}s` : ''}</div>
        </button>`;
      }).join('')}
      <div style="display:flex;flex-direction:column;gap:4px;justify-content:center;margin-left:4px">
        <button class="doom-btn" data-act="upgrade" style="border-color:${upCost && state.sun >= upCost ? '#ffe448' : '#445'}" ${upCost ? '' : 'disabled'}>
          ${upCost ? `⬆ UPGRADE T${existing.tier + 1} (☀${upCost})` : '⬆ UPGRADE'}
        </button>
        <div style="display:flex;gap:4px">
          <button class="doom-btn" data-act="shovel" style="border-color:${state.shovelMode ? '#ff8844' : '#445'};background:${state.shovelMode ? '#4a2010' : ''}">
            ⛏ SHOVEL (R)
          </button>
          <button class="doom-btn" data-act="special" style="border-color:${chorusReady ? '#ffe448' : '#445'};background:${chorusReady ? '#3a2a08' : ''}">
            🎵 CHORUS ${chorusCd > 0 ? `(${chorusCd}s)` : '(☀100)'}
          </button>
        </div>
      </div>
    `;
  }

  function showTitleMenu(progress) {
    modal.style.display = 'flex';
    const starsTotal = Object.values(progress.stars).reduce((a, b) => a + b, 0);
    modalBox.innerHTML = `
      <div style="text-align:center">
        <div style="font-size:11px;letter-spacing:2px;color:#78ff9a;font-weight:800">NEON NIGHTS ARCADE ORIGINAL</div>
        <h2 style="margin:4px 0 8px;font-size:28px;color:#ffe448;text-shadow:0 2px 14px rgba(255,228,72,.35)">🌻 GARDEN OF DOOM 🧟</h2>
        <p style="color:#cfe2ff;font-size:13px;max-width:520px;margin:0 auto 14px">
          Defend your lawn across 6 worlds & 30 missions! Collect sunlight, grow singing & chomping Killer Plants, upgrade your defense, and unleash the Giant Singing Sunflower.
        </p>
        <div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap;margin-bottom:12px">
          <button class="doom-cta" data-act="start-tut">🎓 PLAY TUTORIAL (RECOMMENDED)</button>
          <button class="doom-cta sec" data-act="start-camp">▶ CONTINUE (LV ${progress.unlocked}/30)</button>
          <button class="doom-cta sec" data-act="open-map">🗺 WORLD MAP (★ ${starsTotal}/90)</button>
        </div>
        <div style="font-size:11px;color:#8fa8c8">Controls: Click tiles & sun orbs directly, OR use WASD/Arrows + Space to plant, R for Shovel, F for Doom Chorus.</div>
      </div>
    `;
  }

  function showBriefing(lc, tutorialActive) {
    modal.style.display = 'flex';
    const newPlants = PLANTS.filter(p => p.unlock === lc.lv);
    modalBox.innerHTML = `
      <div style="text-align:center">
        <div style="font-size:11px;color:#78ff9a;font-weight:800">WORLD ${lc.worldIdx + 1}: ${lc.world.name.toUpperCase()} · MISSION ${lc.lv}/30</div>
        <h2 style="margin:6px 0;color:#ffe448">${tutorialActive ? 'INTERACTIVE TUTORIAL' : lc.mission.label.toUpperCase()}</h2>
        <p style="color:#dff0ff;font-size:14px;margin:6px auto 12px;max-width:480px">${tutorialActive ? 'Learn sunlight, planting, defending lanes, upgrading, special abilities, and shoveling step-by-step!' : lc.mission.desc}</p>
        <div style="display:flex;gap:12px;justify-content:center;flex-wrap:wrap;margin-bottom:14px;font-size:12px;color:#b8d4f0">
          <span>☀ Start Sun: <b>${lc.startSun}</b></span>
          <span>🧟 Wave Size: <b>${lc.waveCount}</b></span>
          ${lc.isBoss ? `<span style="color:#ff6878">👑 Boss: <b>${lc.world.bossName}</b></span>` : ''}
        </div>
        ${newPlants.length ? `<div style="background:rgba(120,255,154,.1);border:1px solid #78ff9a;border-radius:10px;padding:8px;margin-bottom:14px">
          <div style="font-size:11px;color:#78ff9a;font-weight:800">NEW PLANT UNLOCKED!</div>
          <div style="font-size:13px;font-weight:700">${newPlants.map(p => `${p.name} (☀${p.cost}) — ${p.desc}`).join('<br>')}</div>
        </div>` : ''}
        <div style="display:flex;gap:10px;justify-content:center">
          <button class="doom-cta" data-act="begin-mission">START MISSION ▶</button>
          <button class="doom-cta sec" data-act="open-map">WORLD MAP</button>
        </div>
      </div>
    `;
  }

  function showWorldMap(progress, currentLevel) {
    modal.style.display = 'flex';
    const worldsHtml = WORLDS.map((w, wi) => {
      const lvBtns = Array.from({ length: 5 }, (_, si) => {
        const lv = wi * 5 + si + 1;
        const cfg = levelConfig(lv);
        const open = lv <= progress.unlocked;
        const stars = progress.stars[lv] || 0;
        const starStr = stars ? '★'.repeat(stars) + '☆'.repeat(3 - stars) : (cfg.isBoss ? 'BOSS' : cfg.mission.label.split(' ')[0].toUpperCase());
        return `<button data-lv="${lv}" ${open ? '' : 'disabled'} style="padding:7px 9px;border-radius:8px;border:1.5px solid ${lv === currentLevel ? '#78ff9a' : open ? '#4a607a' : '#262b36'};background:${open ? '#182432' : '#101218'};color:${open ? '#fff' : '#555'};cursor:${open ? 'pointer' : 'not-allowed'};font-size:11px;min-width:92px">
          <div style="font-weight:800">Lv ${lv}</div><div style="color:${cfg.isBoss ? '#ff6278' : '#ffe448'};font-size:10px">${starStr}</div></button>`;
      }).join('');
      return `<div style="background:rgba(255,255,255,.04);border:1px solid #303a4c;border-radius:10px;padding:10px 12px;margin:6px 0">
        <div style="font-weight:800;color:#78ff9a;margin-bottom:6px;font-size:13px">World ${wi + 1}: ${w.name} · Boss: ${w.bossName}</div>
        <div style="display:flex;gap:6px;flex-wrap:wrap">${lvBtns}</div>
      </div>`;
    }).join('');
    modalBox.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">
        <h3 style="margin:0;color:#ffe448">6-WORLD CAMPAIGN MAP</h3>
        <button class="doom-btn" data-act="close-modal">RESUME</button>
      </div>
      ${worldsHtml}
    `;
  }

  function showHelp() {
    modal.style.display = 'flex';
    modalBox.innerHTML = `
      <h3 style="margin-top:0;color:#ffe448">HOW TO PLAY GARDEN OF DOOM</h3>
      <ul style="font-size:13px;line-height:1.6;color:#d8e8ff;padding-left:18px">
        <li><b>Collect Sun (☀):</b> Click glowing yellow Sun Orbs falling from the sky or grown by Sunflowers.</li>
        <li><b>Planting:</b> Click a Plant Card at the bottom, then click any <b>GREEN</b> tile on the lawn (or move with WASD and press Space).</li>
        <li><b>Upgrading:</b> Click an existing plant (or press Space on it) to upgrade it up to Tier 3!</li>
        <li><b>Shovel (R):</b> Click SHOVEL then click a plant to remove it and refund 50% Sun.</li>
        <li><b>Doom Chorus (F):</b> Spend ☀100 to unleash the Giant Singing Sunflower, boosting plants and blasting zombies!</li>
      </ul>
      <div style="text-align:center;margin-top:12px">
        <button class="doom-cta" data-act="close-modal">GOT IT!</button>
      </div>
    `;
  }

  function showResult({ win, lv, stars, score, unlockedPlant, isTutorial }) {
    modal.style.display = 'flex';
    modalBox.innerHTML = `
      <div style="text-align:center">
        <h2 style="margin:0 0 6px;font-size:26px;color:${win ? '#78ff9a' : '#ff6278'}">${win ? (isTutorial ? 'TUTORIAL COMPLETE!' : `MISSION ${lv} VICTORY!`) : 'THE ZOMBIES ATE YOUR LAWN!'}</h2>
        ${win ? `<div style="font-size:26px;color:#ffe448;margin-bottom:6px">${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}</div>` : ''}
        <div style="font-size:14px;color:#cfe2ff;margin-bottom:10px">Score: <b>${score}</b></div>
        ${unlockedPlant ? `<div style="background:rgba(120,255,154,.12);border:1px solid #78ff9a;border-radius:10px;padding:8px;margin-bottom:12px;font-size:12px">
          🎁 Unlocked: <b>${unlockedPlant.name}</b> — ${unlockedPlant.desc}
        </div>` : ''}
        <div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap">
          ${win && lv < 30 ? `<button class="doom-cta" data-act="next-mission">${isTutorial ? 'START MISSION 1 ▶' : `NEXT MISSION (LV ${lv + 1}) ▶`}</button>` : ''}
          <button class="doom-cta sec" data-act="retry-mission">REPLAY</button>
          <button class="doom-cta sec" data-act="open-map">WORLD MAP</button>
          <button class="doom-cta sec" data-act="finish-game">SAVE &amp; EXIT</button>
        </div>
      </div>
    `;
  }

  root.addEventListener('click', e => {
    e.target.closest('button')?.blur();
    const card = e.target.closest('[data-card]');
    if (card) { callbacks.selectCard(Number(card.dataset.card)); return; }
    const lvBtn = e.target.closest('[data-lv]');
    if (lvBtn && !lvBtn.disabled) { hideModal(); callbacks.pickLevel(Number(lvBtn.dataset.lv)); return; }
    const act = e.target.closest('[data-act]')?.dataset.act;
    if (!act) return;
    if (act === 'voice') { voiceOn = !voiceOn; lastSpoken = ''; callbacks.refresh(); }
    else if (act === 'close-modal') { hideModal(); callbacks.resume(); }
    else if (act === 'help') { callbacks.pause(); showHelp(); }
    else callbacks.action(act);
  });

  return {
    render(state) { renderTop(state); renderTutorial(state); renderDock(state); },
    showWave,
    showTitleMenu,
    showBriefing,
    showWorldMap,
    showResult,
    hideModal,
    dispose() {
      try { speechSynthesis?.cancel(); } catch {}
      root.remove();
    },
  };
}

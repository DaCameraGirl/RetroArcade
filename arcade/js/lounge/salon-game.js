// Grand Salon slots: seated panel controller. Shares the lounge bank (practice credits)
// through the hooks games.js passes in; owns its own bet, round, stage and gate state.
// Bonus stages take over the whole screen; the Lucky Carousel wheel stage steps aside so the
// cabinet's physical 3D wheel shows through. Gates (launch, chest picks, wheel pulls) wait for
// the guest but never change a payout: the round is decided and saved when the wager is taken.
import { Audio } from '../core/audio.js';
import { Save } from '../core/save.js';
import { MACHINES, playRound, paytable } from './salon-slots.js';
import { buildTimeline, paintSalon, shownWin, stageInfo, holdAtGate, passGate, finishScene, pendingGate, SCREEN, GATE_AUTO_MS } from './salon-view.js';
import { CHEST_LAYOUT } from './salon-lantern.js';

const BETS = [5, 10, 20, 25, 50, 100];
const fmt = n => Math.floor(n).toLocaleString('en-US');
const $ = s => document.querySelector(s);
export const reducedEffects = () => !!(Save.settings.reducedMotion || globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches);

export function createSalonGame(bankApi) {
  const scenes = new Map();
  let item = null, busy = false, raf = 0, canvas = null, ctx = null, showRules = false, lastPaint = 0, stageKey = '';

  function sceneFor(machine) {
    if (!scenes.has(machine.id)) {
      scenes.set(machine.id, { machine, round: null, tl: null, start: 0, bet: machine.bet,
        idleStops: machine.strips.map((strip, reel) => (reel * 7 + 3) % strip.length), fired: 0, settled: true, message: '', gatesDone: 0, choices: [] });
    }
    const scene = scenes.get(machine.id);
    scene.reduced = reducedEffects();
    return scene;
  }
  const current = () => sceneFor(MACHINES[item.station.id]);

  function primaryLabel(scene, gate) {
    if (!busy) return 'SPIN';
    if (gate) return gate.kind === 'pick' ? 'OPEN A CHEST' : gate.kind === 'pull' ? 'SPIN THE WHEEL' : 'LAUNCH';
    return 'SKIP ▸▸';
  }

  // What is happening right now, for the status line while a round plays.
  function playingLine(scene) {
    const seg = stageInfo(scene, performance.now()).segment;
    const r = scene.round;
    const bonus = r.voyage ? 'Celestial Voyage' : r.hold && !['chamberIntro', 'chest', 'chamberEnd'].includes(seg) ? 'Hold & Spin' : r.chamber ? 'Treasure Chamber' : r.ride && /^r|ride/.test(seg) ? 'Carousel Ride' : r.chain ? 'Prize wheel' : null;
    return bonus && seg !== 'spin' && seg !== 'drop' ? `${bonus} in play. Press SKIP to jump to the result.` : 'Spinning. Press SKIP to jump to the result.';
  }

  function controls(scene) {
    const { bank } = bankApi;
    const t = performance.now() - scene.start;
    const win = scene.round ? shownWin(scene.tl, scene.round, t) : 0;
    const gate = busy ? scene.waiting : null;
    return `<div class="salon-readout">
        <span>CREDITS <b data-salon="credits">${fmt(bank.credits)}</b></span>
        <span>BET <b>${fmt(scene.bet)}</b></span>
        <span>WIN <b data-salon="win">${fmt(win)}</b></span>
      </div>
      <p id="lounge-status-line" class="salon-status" role="status">${gate ? `${gate.label}. Tap the screen or press ${primaryLabel(scene, gate)}.` : busy ? playingLine(scene) : scene.message || 'Choose a bet and spin. Practice credits only.'}</p>
      <div class="lounge-buttons salon-buttons">
        <button type="button" data-a="bet-down" ${busy || scene.bet === BETS[0] ? 'disabled' : ''} aria-label="Lower bet">BET −</button>
        <button type="button" data-a="spin" class="${busy ? (gate ? 'gate' : 'skip') : ''}" ${!busy && bankApi.bank.credits < scene.bet ? 'disabled' : ''}>${primaryLabel(scene, gate)}</button>
        <button type="button" data-a="bet-up" ${busy || scene.bet === BETS.at(-1) ? 'disabled' : ''} aria-label="Raise bet">BET +</button>
      </div>
      ${!busy && bankApi.bank.credits < BETS[0] ? '<div class="lounge-buttons"><button type="button" data-a="refill">REFILL FREE CREDITS</button></div>' : ''}
      <button type="button" class="salon-rules-toggle" data-a="salon-rules" aria-expanded="${showRules}">${showRules ? 'Hide' : 'Show'} rules &amp; pays</button>
      ${showRules ? rulesPanel(scene) : '<p class="salon-practice">Practice credits only · no cash value</p>'}`;
  }

  function rulesPanel(scene) {
    const p = paytable(scene.machine.id, scene.bet);
    const n = v => v.toLocaleString('en-US', { maximumFractionDigits: 2 });
    return `<div class="salon-rules" role="region" aria-label="${p.title} rules and pays" tabindex="0">
      <p class="salon-rules-tag">${p.tagline}</p>
      <table class="salon-paytable">
        <caption>Pays at your ${fmt(p.bet)}-credit bet, ${p.unit}</caption>
        <thead><tr><th scope="col">Symbol</th>${p.columns.map(c => `<th scope="col">${c}</th>`).join('')}</tr></thead>
        <tbody>${p.rows.map(r => `<tr><th scope="row">${r.symbol}</th>${r.pays.map(v => `<td>${n(v)}</td>`).join('')}</tr>`).join('')}</tbody>
      </table>
      <ul>${p.features.map(f => `<li>${f}</li>`).join('')}</ul>
      <p>${p.maxWin}</p>
      <p class="salon-practice">${p.note}</p>
    </div>`;
  }

  // Chest tap targets laid over the canvas while the Treasure Chamber waits for a pick.
  function chestButtons(scene) {
    const gate = scene.waiting;
    if (!busy || gate?.kind !== 'pick') return '';
    const open = new Set(scene.choices || []);
    return CHEST_LAYOUT.map((c, i) => `<button type="button" class="salon-chest" data-a="chest-${i}" ${open.has(i) ? 'disabled' : ''}
      style="left:${(c.x - c.s / 2) * 100}%;top:${(c.y - c.s * .55 * SCREEN.lantern[0] / SCREEN.lantern[1]) * 100}%;width:${c.s * 100}%;height:${c.s * 1.1 * SCREEN.lantern[0] / SCREEN.lantern[1] * 100}%"
      aria-label="Chest ${i + 1}${open.has(i) ? ', opened' : ''}"></button>`).join('');
  }

  function render() {
    const scene = current();
    const [W, H] = SCREEN[scene.machine.id];
    const focus = document.activeElement?.dataset?.a;
    $('#lounge-game-content').innerHTML = `<section class="lounge-salon salon-${scene.machine.id}" style="--salon-a:${scene.machine.a};--salon-b:${scene.machine.b};--salon-ar:${W / H}">
      <div class="salon-screen"><div class="salon-box"><canvas width="${W}" height="${H}" data-a="salon-canvas" aria-label="${scene.machine.title} screen"></canvas><div class="salon-targets"></div></div></div>
      <div class="salon-panel">${controls(scene)}</div>
    </section>`;
    canvas = $('.salon-screen canvas'); ctx = canvas.getContext('2d');
    sizeCanvas();
    stageKey = '';
    syncStage(scene, performance.now());
    if (focus) $(`.lounge-salon [data-a="${focus}"]`)?.focus({ preventScroll: true });
    paint(performance.now());
  }

  // Internal resolution follows the displayed size (capped at the design size) to keep phones light.
  function sizeCanvas() {
    if (!canvas || !item) return;
    const [W, H] = SCREEN[current().machine.id];
    const shown = canvas.getBoundingClientRect().width || W;
    const scale = Math.max(.45, Math.min(1, shown * Math.min(globalThis.devicePixelRatio || 1, 2) / W));
    const w = Math.round(W * scale), h = Math.round(H * scale);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  }

  function refreshPanel() {
    const panel = $('.salon-panel');
    if (!panel || !item) return;
    const focus = document.activeElement?.dataset?.a;
    const scene = current();
    panel.innerHTML = controls(scene);
    const targets = $('.salon-targets');
    if (targets) targets.innerHTML = chestButtons(scene);
    if (focus) panel.querySelector(`[data-a="${focus}"]`)?.focus({ preventScroll: true });
  }

  // Stage classes and gate prompts follow the timeline; rebuild the panel only when they change.
  function syncStage(scene, now) {
    const info = stageInfo(scene, now);
    const key = `${info.stage}|${info.see3d}|${info.gate ? info.gate.kind + (scene.gatesDone || 0) : ''}|${busy}|${busy ? playingLine(scene) : ''}`;
    if (key === stageKey) return info;
    stageKey = key;
    const section = $('.lounge-salon');
    if (section) {
      section.classList.toggle('salon-stage', info.stage);
      section.classList.toggle('salon-see3d', info.see3d);
      section.classList.toggle('salon-waiting', !!info.gate);
    }
    requestAnimationFrame(sizeCanvas);
    refreshPanel();
    return info;
  }

  function paint(now) {
    if (!item || !ctx) return;
    paintSalon(ctx, canvas.width, canvas.height, current(), now);
  }

  function fire(scene, t) {
    const events = scene.tl.events;
    while (scene.fired < events.length && events[scene.fired].t <= t) {
      const e = events[scene.fired++];
      Audio.sfx(e.sfx, { vol: e.vol ?? 1, rate: e.rate ?? 1 });
    }
  }

  function loop(now) {
    raf = 0;
    if (!item) return;
    const scene = current();
    if (scene.round && !scene.settled) {
      // QA builds may freeze the presentation clock (window.loungeQA.salonFreeze) while a slow
      // software-rendered screenshot is taken; the frame after a freeze also skips the stall.
      const frozen = !!window.loungeQA?.salonFreeze;
      if ((frozen || scene.frozen) && scene.lastNow != null) scene.start += now - scene.lastNow;
      scene.frozen = frozen; scene.lastNow = now;
      const gate = holdAtGate(scene, now);
      // QA builds (?qa) may hold gates open so a slow scripted browser can make every choice itself.
      if (gate && !window.loungeQA?.salonHoldGates && now - scene.waitingSince > GATE_AUTO_MS) passGate(scene);
      const t = now - scene.start;
      fire(scene, t);
      if (t >= scene.tl.duration && !pendingGate(scene)) settle(scene);
      const winEl = $('[data-salon="win"]');
      if (winEl) winEl.textContent = fmt(shownWin(scene.tl, scene.round, t));
    }
    syncStage(scene, now);
    if (now - lastPaint > 15) { paint(now); lastPaint = now; }
    raf = requestAnimationFrame(loop);
  }

  function settle(scene) {
    scene.settled = true; scene.waiting = null;
    const { paid } = bankApi.settle(scene.round);
    busy = false;
    if (item) item.displayState = { ...item.displayState, spinning: false, win: paid };
    const r = scene.round;
    const what = r.voyage ? 'Celestial Voyage · ' : r.chamber && r.hold ? 'Hold & Spin and Treasure Chamber · ' : r.hold ? (r.grand ? 'GRAND! ' : 'Hold & Spin · ') : r.chamber ? 'Treasure Chamber · '
      : r.ride ? 'Carousel Ride · ' : r.chain ? `${r.chain.length > 1 ? 'Wheel ladder' : 'Prize wheel'} · ` : r.feature === 'cascade' ? `${r.steps.length - 1} cascades · ` : '';
    scene.message = paid ? `${what}paid ${fmt(paid)} practice credits.` : 'No win this spin.';
    if (paid >= r.bet * 20) bankApi.celebrate(`${scene.machine.title} · +${fmt(paid)} CREDITS!`);
    stageKey = '';
    refreshPanel();
  }

  function spin() {
    const scene = current();
    const now = performance.now();
    if (busy) {
      if (scene.waiting) { passGate(scene); Audio.sfx('select'); return; }
      // Skip: pass every gate and jump to the end; the result is already decided and saved.
      finishScene(scene, now);
      scene.fired = scene.tl.events.length;
      Audio.sfx('select');
      return;
    }
    const wager = scene.bet;
    if (bankApi.bank.credits < wager) return;
    // QA builds (?qa) may inject a seeded generator to reach a specific feature deterministically.
    const round = playRound(scene.machine.id, wager, window.loungeQA?.salonRng || Math.random);
    if (!bankApi.take(scene.machine.id, wager, round)) {
      scene.message = 'Credits could not be saved. The wager was returned.';
      refreshPanel();
      return;
    }
    const from = scene.round ? (scene.round.ride?.spins.at(-1).stops || scene.round.stops) : scene.idleStops;
    busy = true;
    Object.assign(scene, { round, tl: buildTimeline(round, from, false), start: now, fired: 0, settled: false, gatesDone: 0, choices: [], waiting: null, waitingSince: null, message: '', lastNow: null, frozen: false });
    scene.idleStops = round.stops;
    item.displayState = { manual: true, spinning: true, started: scene.start, win: 0, salon: scene };
    Audio.sfx('salonSpin');
    stageKey = '';
    refreshPanel();
  }

  return {
    get busy() { return busy; },
    enter(next) {
      item = next;
      const scene = current();
      item.salonScene = scene;
      item.salonShot = () => stageInfo(scene, performance.now()).shot;
      render();
      if (!raf) raf = requestAnimationFrame(loop);
    },
    leave() {
      if (busy) return false;
      if (item) item.salonShot = null;
      item = null; canvas = ctx = null;
      if (raf) cancelAnimationFrame(raf); raf = 0;
      return true;
    },
    render() { if (item) render(); },
    click(action) {
      if (!item) return false;
      const scene = current();
      if (action === 'spin') { spin(); return true; }
      if (action === 'salon-rules') { showRules = !showRules; refreshPanel(); return true; }
      if (action === 'salon-canvas') {
        if (busy && scene.waiting && scene.waiting.kind !== 'pick') { passGate(scene); Audio.sfx('select'); }
        return true;
      }
      if (action.startsWith('chest-')) {
        if (busy && scene.waiting?.kind === 'pick') { passGate(scene, Number(action.slice(6))); Audio.sfx('select'); }
        return true;
      }
      if ((action === 'bet-down' || action === 'bet-up') && !busy) {
        const i = BETS.indexOf(scene.bet);
        scene.bet = BETS[Math.max(0, Math.min(BETS.length - 1, (i < 0 ? 2 : i) + (action === 'bet-up' ? 1 : -1)))];
        Audio.sfx('select'); refreshPanel(); paint(performance.now());
        return true;
      }
      return action === 'bet-down' || action === 'bet-up';
    },
    qa() {
      if (!item) return null;
      const s = current(), now = performance.now(), info = stageInfo(s, now);
      return { id: s.machine.id, bet: s.bet, busy, settled: s.settled, feature: s.round?.feature ?? null, win: s.round?.win ?? 0,
        duration: s.tl?.duration ?? 0, elapsed: s.round ? now - s.start : 0, grid: s.round?.grid ?? null,
        stage: info.stage, see3d: info.see3d, shot: info.shot, segment: info.segment, gate: s.waiting ? { kind: s.waiting.kind, label: s.waiting.label } : null,
        gatesDone: s.gatesDone || 0, gates: s.tl?.gates?.length ?? 0, choices: [...(s.choices || [])], reduced: !!s.reduced,
        canvas: canvas ? [canvas.width, canvas.height] : null,
        chain: s.round?.chain?.map(c => c.wheel) ?? null, picks: s.round?.chamber?.picks.length ?? 0 };
    },
  };
}

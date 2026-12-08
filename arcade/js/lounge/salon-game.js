// Grand Salon slots: seated panel controller. Shares the lounge bank (practice
// credits) through the hooks games.js passes in; owns its own bet and round state.
import { Audio } from '../core/audio.js';
import { MACHINES, playRound, paytable } from './salon-slots.js';
import { buildTimeline, paintSalon, shownWin } from './salon-view.js';

const BETS = [5, 10, 20, 25, 50, 100];
const fmt = n => Math.floor(n).toLocaleString('en-US');
const $ = s => document.querySelector(s);

export function createSalonGame(bankApi) {
  const scenes = new Map();
  let item = null, busy = false, raf = 0, canvas = null, ctx = null, showRules = false, lastPaint = 0;

  function sceneFor(machine) {
    if (!scenes.has(machine.id)) {
      scenes.set(machine.id, { machine, round: null, tl: null, start: 0, bet: machine.bet,
        idleStops: machine.strips.map((strip, reel) => (reel * 7 + 3) % strip.length), fired: 0, settled: true, message: '' });
    }
    return scenes.get(machine.id);
  }

  function controls(scene) {
    const { bank } = bankApi;
    const t = performance.now() - scene.start;
    const win = scene.round ? shownWin(scene.tl, scene.round, t) : 0;
    const spinLabel = busy ? 'SKIP ▸▸' : 'SPIN';
    return `<div class="salon-readout">
        <span>CREDITS <b data-salon="credits">${fmt(bank.credits)}</b></span>
        <span>BET <b>${fmt(scene.bet)}</b></span>
        <span>WIN <b data-salon="win">${fmt(win)}</b></span>
      </div>
      <p id="lounge-status-line" class="salon-status" role="status">${scene.message || 'Choose a bet and spin. Practice credits only.'}</p>
      <div class="lounge-buttons salon-buttons">
        <button type="button" data-a="bet-down" ${busy || scene.bet === BETS[0] ? 'disabled' : ''} aria-label="Lower bet">BET −</button>
        <button type="button" data-a="spin" class="${busy ? 'skip' : ''}" ${!busy && bankApi.bank.credits < scene.bet ? 'disabled' : ''}>${spinLabel}</button>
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
        <thead><tr><th scope="col">Symbol</th><th scope="col">3</th><th scope="col">4</th><th scope="col">5</th></tr></thead>
        <tbody>${p.rows.map(r => `<tr><th scope="row">${r.symbol}</th>${r.pays.map(v => `<td>${n(v)}</td>`).join('')}</tr>`).join('')}</tbody>
      </table>
      <ul>${p.features.map(f => `<li>${f}</li>`).join('')}</ul>
      <p>${p.maxWin}</p>
      <p class="salon-practice">${p.note}</p>
    </div>`;
  }

  function render() {
    const scene = sceneFor(MACHINES[item.station.id]);
    const focus = document.activeElement?.dataset?.a;
    $('#lounge-game-content').innerHTML = `<section class="lounge-salon salon-${scene.machine.id}" style="--salon-a:${scene.machine.a};--salon-b:${scene.machine.b}">
      <div class="salon-screen"><canvas width="960" height="600" aria-label="${scene.machine.title} reels"></canvas></div>
      <div class="salon-panel">${controls(scene)}</div>
    </section>`;
    canvas = $('.salon-screen canvas'); ctx = canvas.getContext('2d');
    if (focus) $(`.lounge-salon [data-a="${focus}"]`)?.focus({ preventScroll: true });
    paint(performance.now());
  }

  function refreshPanel() {
    const panel = $('.salon-panel');
    if (!panel || !item) return;
    const focus = document.activeElement?.dataset?.a;
    panel.innerHTML = controls(sceneFor(MACHINES[item.station.id]));
    if (focus) panel.querySelector(`[data-a="${focus}"]`)?.focus({ preventScroll: true });
  }

  function paint(now) {
    if (!item || !ctx) return;
    const scene = sceneFor(MACHINES[item.station.id]);
    paintSalon(ctx, canvas.width, canvas.height, scene, now);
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
    const scene = sceneFor(MACHINES[item.station.id]);
    if (scene.round) {
      const t = now - scene.start;
      fire(scene, t);
      if (!scene.settled && t >= scene.tl.duration) settle(scene);
      const winEl = $('[data-salon="win"]');
      if (winEl) winEl.textContent = fmt(shownWin(scene.tl, scene.round, t));
    }
    if (now - lastPaint > 15) { paint(now); lastPaint = now; }
    raf = requestAnimationFrame(loop);
  }

  function settle(scene) {
    scene.settled = true;
    const { paid } = bankApi.settle(scene.round);
    busy = false;
    if (item) item.displayState = { ...item.displayState, spinning: false, win: paid };
    const r = scene.round;
    scene.message = paid
      ? `${r.feature === 'hold' ? (r.grand ? 'GRAND! ' : 'Hold & Spin · ') : r.feature === 'wheel' ? 'Prize wheel · ' : r.feature === 'cascade' ? `${r.steps.length - 1} cascades · ` : ''}paid ${fmt(paid)} practice credits.`
      : 'No win this spin.';
    if (paid >= r.bet * 20) bankApi.celebrate(`${scene.machine.title} · +${fmt(paid)} CREDITS!`);
    refreshPanel();
  }

  function spin() {
    const scene = sceneFor(MACHINES[item.station.id]);
    if (busy) { // Skip: jump the presentation to its end; the result is already decided.
      scene.start = performance.now() - scene.tl.duration;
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
    const from = scene.round ? scene.round.stops : scene.idleStops;
    busy = true;
    Object.assign(scene, { round, tl: buildTimeline(round, from), start: performance.now(), fired: 0, settled: false, message: 'Reels spinning…' });
    scene.idleStops = round.stops;
    item.displayState = { manual: true, spinning: true, started: scene.start, win: 0, salon: scene };
    Audio.sfx('salonSpin');
    refreshPanel();
  }

  return {
    get busy() { return busy; },
    enter(next) {
      item = next;
      const scene = sceneFor(MACHINES[item.station.id]);
      item.salonScene = scene;
      render();
      if (!raf) raf = requestAnimationFrame(loop);
    },
    leave() {
      if (busy) return false;
      item = null; canvas = ctx = null;
      if (raf) cancelAnimationFrame(raf); raf = 0;
      return true;
    },
    render() { if (item) render(); },
    click(action) {
      if (!item) return false;
      const scene = sceneFor(MACHINES[item.station.id]);
      if (action === 'spin') { spin(); return true; }
      if (action === 'salon-rules') { showRules = !showRules; refreshPanel(); return true; }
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
      const s = sceneFor(MACHINES[item.station.id]);
      return { id: s.machine.id, bet: s.bet, busy, settled: s.settled, feature: s.round?.feature ?? null, win: s.round?.win ?? 0,
        duration: s.tl?.duration ?? 0, elapsed: s.round ? performance.now() - s.start : 0, grid: s.round?.grid ?? null };
    },
  };
}

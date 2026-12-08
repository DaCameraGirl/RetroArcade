// The Observatory's seated controller: Grand Hold'em, Grand Craps and the Starfall Peg Board.
// Shares the lounge bank (practice credits) through the hooks games.js passes in.
// Settlement rule, as in the Grand Salon: each outcome is decided when the guest commits credits
// and is written in the same save as the wager, so a reload can never pay twice or lose a win.
// The table and board animations replay that saved outcome; the credit meter holds the unrevealed
// amount back until the replay ends.
//   Hold'em: the ante deals a fixed nine-card deck. An unfinished hand (waiting for FOLD or CALL)
//            is saved and resumes after a reload. CALL takes the call and pays the result at once.
//   Craps:   chips on the felt are saved with the table; each ROLL is decided and settled in one save.
//   Starfall: the DROP takes the bet and pays the pocket in one save.
import { Audio } from '../core/audio.js';
import { Save } from '../core/save.js';
import * as Holdem from './holdem.js';
import * as Craps from './craps.js';
import * as Starfall from './starfall.js';
import { paintGrandCard } from './card-art.js';

const fmt = n => Math.floor(n).toLocaleString('en-US');
const $ = s => document.querySelector(s);
const reduced = () => !!(Save.settings.reducedMotion || globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
const cardImages = new Map();
function cardImage(card) {
  const key = card == null ? 'back' : card;
  if (!cardImages.has(key)) {
    const c = document.createElement('canvas'); c.width = 280; c.height = 392;
    if (card == null) paintGrandCard(c.getContext('2d'));
    else { const { rank, suit } = Holdem.cardOf(card); paintGrandCard(c.getContext('2d'), rank, suit); }
    cardImages.set(key, c.toDataURL());
  }
  return cardImages.get(key);
}
const cardTag = (card, up = true, label = '') => `<img class="obs-card" alt="${up && card != null ? Holdem.cardOf(card).rank + Holdem.cardOf(card).suit : 'Face-down card'}" src="${cardImage(up ? card : null)}"${label ? ` data-card="${label}"` : ''}>`;

export function validSpecial(saved) {
  const out = { holdem: null, craps: Craps.emptyTable() };
  if (saved && typeof saved === 'object') {
    if (Holdem.validPendingHand(saved.holdem) && saved.holdem.phase === 'decide') out.holdem = saved.holdem;
    if (Craps.validTable(saved.craps)) out.craps = { ...Craps.emptyTable(), point: saved.craps.point, bets: { ...saved.craps.bets }, rolls: saved.craps.rolls | 0, last: null };
  }
  return out;
}

export function createSpecialtyGame(api) {
  let item = null, busy = false, timer = 0, raf = 0, showRules = false;
  const ui = {
    holdem: { ante: 10, last: null, reveal: 5, message: '' },
    craps: { chip: 10, last: null, message: '' },
    starfall: { bet: 20, level: 'bright', drop: null, started: 0, message: '' },
  };
  const special = () => api.bank.special;
  const kind = () => item?.kind;
  const status = text => { const el = $('#lounge-status-line'); if (el) el.textContent = text; };

  function finish(after) {
    clearTimeout(timer); cancelAnimationFrame(raf); timer = raf = 0;
    busy = false; api.hide(0);
    after?.();
    render();
  }

  // ---------- Grand Hold'em ----------
  function holdemView() {
    const s = ui.holdem, hand = special().holdem;
    const live = hand ? { deck: hand.deck, ante: hand.ante, decide: true } : s.last;
    const d = live ? Holdem.deal(live.deck) : null;
    const boardShown = live ? (live.decide ? 3 : s.reveal) : 0;
    const dealerUp = !!live && !live.decide && s.reveal >= 5 && live.called !== undefined;
    item?.show?.(live ? { guest: d.guest, dealer: d.dealer, board: [...d.flop, d.turn, d.river], boardShown, dealerUp, ante: live.ante, called: !!live.called } : null);
    const board = d ? [...d.flop, d.turn, d.river].map((c, i) => i < boardShown ? cardTag(c, true, 'board') : '<span class="obs-card-slot"></span>').join('') : '<span class="obs-card-slot"></span>'.repeat(5);
    const guestCards = d ? d.guest.map(c => cardTag(c, true, 'guest')).join('') : '<span class="obs-card-slot"></span>'.repeat(2);
    const dealerCards = d ? d.dealer.map(c => cardTag(c, dealerUp, 'dealer')).join('') : '<span class="obs-card-slot"></span>'.repeat(2);
    const hint = hand ? Holdem.suggest(hand.deck) : null;
    const made = d && boardShown >= 3 ? Holdem.evaluate([...d.guest, ...d.flop, ...(boardShown > 3 ? [d.turn] : []), ...(boardShown > 4 ? [d.river] : [])]).name : '';
    const can = api.bank.credits >= s.ante * 3;
    const line = hand ? `Your ${made.toLowerCase()} after the flop. Fold, or call ${fmt(hand.ante * 2)}. House suggestion: ${hint.toUpperCase()}.`
      : busy ? 'Dealing the turn and the river…' : s.message || `Choose an ante and deal. You need ${fmt(s.ante * 3)} credits to cover the call.`;
    return `<div class="obs-felt obs-holdem">
        <div class="obs-row"><span class="obs-tag">Dealer</span>${dealerCards}</div>
        <div class="obs-row obs-board">${board}</div>
        <div class="obs-row"><span class="obs-tag">You</span>${guestCards}${made ? `<span class="obs-made">${made}</span>` : ''}</div>
      </div>
      ${readout([['ANTE', fmt(hand?.ante ?? s.ante)], ['CALL', hand ? fmt(hand.ante * 2) : s.last?.called ? fmt(s.last.ante * 2) : '—'], ['PAID', s.last && !busy ? fmt(s.last.result.paid) : '—']])}
      <p id="lounge-status-line" class="obs-status" role="status">${line}</p>
      <div class="lounge-buttons obs-buttons">
        ${hand ? `<button type="button" data-a="holdem-fold">FOLD</button><button type="button" data-a="holdem-call" class="primary">CALL ${fmt(hand.ante * 2)}</button>`
          : `<div class="obs-choice" role="group" aria-label="Ante">${Holdem.ANTES.map(a => `<button type="button" data-a="ante-${a}" aria-pressed="${a === s.ante}" ${busy ? 'disabled' : ''}>${a}</button>`).join('')}</div>
             <button type="button" data-a="holdem-deal" class="primary" ${busy || !can ? 'disabled' : ''}>DEAL</button>`}
      </div>`;
  }

  function holdemDeal() {
    const s = ui.holdem;
    if (busy || special().holdem || api.bank.credits < s.ante * 3) return;
    const deck = Holdem.shuffledDeck().slice(0, 9);
    const ok = api.transact(bank => {
      bank.credits -= s.ante;
      bank.special.holdem = { id: 'hd' + Date.now().toString(36), ante: s.ante, deck, phase: 'decide' };
    });
    if (!ok) { s.message = 'The deal could not be saved. Nothing was taken.'; render(); return; }
    s.last = null; s.message = '';
    Audio.sfx('pokerChips'); setTimeout(() => Audio.sfx('cardDeal'), 120); setTimeout(() => Audio.sfx('cardDeal'), 260);
    render();
  }

  function holdemAct(called) {
    const s = ui.holdem, hand = special().holdem;
    if (busy || !hand) return;
    if (called && api.bank.credits < hand.ante * 2) { s.message = 'Not enough credits to call.'; render(); return; }
    const result = Holdem.resolve(hand.deck, hand.ante, called);
    let paid = 0;
    const ok = api.transact((bank, credit) => {
      if (called) bank.credits -= hand.ante * 2;
      paid = credit(result.paid);
      bank.special.holdem = null;
    });
    if (!ok) { s.message = 'The hand could not be saved. Try again.'; render(); return; }
    s.last = { deck: hand.deck, ante: hand.ante, called, result: { ...result, paid } };
    if (!called) { s.reveal = 3; s.message = result.label; Audio.sfx('cardFlip'); render(); return; }
    busy = true; api.hide(paid); s.reveal = 3; render();
    const step = reduced() ? 160 : 650;
    const advance = () => {
      s.reveal++;
      Audio.sfx('cardFlip');
      if (s.reveal < 6) { render(); timer = setTimeout(advance, step); return; }
      s.reveal = 5;
      finish(() => {
        s.message = `${result.label} ${paid > 0 ? `Returned ${fmt(paid)}.` : ''}`.trim();
        if (result.outcome === 'win' || result.outcome === 'noqualify') { Audio.sfx('pokerChips'); if (paid >= hand.ante * 12) api.celebrate(`${result.guest.name.toUpperCase()} · ${fmt(paid)}`); }
      });
    };
    timer = setTimeout(advance, step);
  }

  // ---------- Grand Craps ----------
  function crapsView() {
    const s = ui.craps, table = special().craps;
    item?.show?.(table);
    const spot = key => {
      const amount = table.bets[key] || 0;
      const locked = busy || ((key === 'pass' || key === 'dontpass') && table.point !== 0);
      return `<button type="button" class="obs-spot ${amount ? 'has' : ''}" data-a="craps-${key}" ${locked ? 'disabled' : ''}>
        <b>${Craps.BETS[key].label}</b><small>${Craps.BETS[key].pays}</small>${amount ? `<span class="obs-chip">${fmt(amount)}</span>` : ''}</button>`;
    };
    const stake = Craps.staked(table);
    const dice = s.last && !busy ? s.last.dice : table.last;
    const line = busy ? 'Dice in the air…' : s.message || (table.point ? `The point is ${table.point}. Add Field, Any Seven or Big 6/8, or roll.` : 'Come-out roll. Place chips, then roll.');
    return `<div class="obs-felt obs-craps">
        <div class="obs-puck ${table.point ? 'on' : ''}">${table.point ? 'ON ' + table.point : 'OFF'}</div>
        <div class="obs-dice" aria-label="Last roll">${dice ? dice.map(v => `<span class="obs-die" data-v="${v}">${v}</span>`).join('') : '<span class="obs-die blank"></span><span class="obs-die blank"></span>'}</div>
        <div class="obs-layout">${['pass', 'dontpass', 'field', 'seven', 'big6', 'big8'].map(spot).join('')}</div>
      </div>
      ${readout([['ON TABLE', fmt(stake)], ['CHIP', fmt(s.chip)], ['LAST', s.last && !busy ? (s.last.paid ? '+' + fmt(s.last.paid) : '0') : '—']])}
      <p id="lounge-status-line" class="obs-status" role="status">${line}</p>
      <div class="lounge-buttons obs-buttons">
        <div class="obs-choice" role="group" aria-label="Chip">${Craps.CHIPS.map(c => `<button type="button" data-a="chip-${c}" aria-pressed="${c === s.chip}" ${busy ? 'disabled' : ''}>${c}</button>`).join('')}</div>
        <button type="button" data-a="craps-clear" ${busy || !Object.keys(table.bets).some(k => Craps.canRemove(table, k)) ? 'disabled' : ''}>TAKE DOWN</button>
        <button type="button" data-a="craps-roll" class="primary" ${busy || !stake ? 'disabled' : ''}>ROLL</button>
      </div>`;
  }

  function crapsBet(key) {
    const s = ui.craps, table = special().craps;
    if (busy || !Object.hasOwn(Craps.BETS, key)) return;
    if ((key === 'pass' || key === 'dontpass') && table.point !== 0) return;
    if (api.bank.credits < s.chip) { s.message = 'Not enough credits for that chip.'; render(); return; }
    if (Craps.staked(table) + s.chip > Craps.TABLE_MAX) { s.message = `The table maximum is ${fmt(Craps.TABLE_MAX)}.`; render(); return; }
    api.transact(bank => {
      bank.credits -= s.chip;
      bank.special.craps = { ...table, bets: { ...table.bets, [key]: (table.bets[key] || 0) + s.chip } };
    });
    s.message = ''; s.last = null; Audio.sfx('pokerChips'); render();
  }

  function crapsClear() {
    const table = special().craps;
    if (busy) return;
    const keys = Object.keys(table.bets).filter(k => Craps.canRemove(table, k));
    if (!keys.length) return;
    api.transact((bank, credit) => {
      const bets = { ...table.bets };
      for (const k of keys) { credit(bets[k]); delete bets[k]; }
      bank.special.craps = { ...table, bets };
    });
    ui.craps.message = table.point ? 'Chips taken down. The Pass Line stays until the point resolves.' : 'Chips returned.';
    Audio.sfx('back'); render();
  }

  function crapsRoll() {
    const s = ui.craps, table = special().craps;
    if (busy || !Craps.staked(table)) return;
    const dice = Craps.rollDice();
    const r = Craps.roll(table, dice);
    let paid = 0;
    const ok = api.transact((bank, credit) => { paid = credit(r.paid); bank.special.craps = r.table; });
    if (!ok) { s.message = 'The roll could not be saved. Nothing changed.'; render(); return; }
    s.last = { dice, paid, results: r.results, total: r.total, event: r.event };
    busy = true; api.hide(paid);
    item?.dice?.set(dice, true);
    Audio.sfx('diceRattle');
    render();
    timer = setTimeout(() => {
      Audio.sfx('diceLand');
      finish(() => {
        const won = r.results.filter(x => x.outcome === 'win').map(x => Craps.BETS[x.key].label);
        s.message = `${Craps.describe(r.event, r.total, r.table.point)}${won.length ? ` Winners: ${won.join(', ')}.` : ''}${paid ? ` Returned ${fmt(paid)}.` : ''}`;
        if (paid) Audio.sfx('pokerChips');
      });
    }, reduced() ? 300 : 1500);
  }

  // ---------- Starfall Peg Board ----------
  function starfallView() {
    const s = ui.starfall;
    const pays = Starfall.LEVELS[s.level].pays;
    const line = busy ? 'The star is falling… Press SKIP to land it.' : s.message || 'Pick a risk level and a bet, then drop a star.';
    return `<canvas class="obs-board" width="520" height="460" aria-label="Starfall board"></canvas>
      ${readout([['CREDITS', fmt(api.shownCredits())], ['BET', fmt(s.bet)], ['WIN', s.drop && !busy ? fmt(s.drop.win) : '—']])}
      <p id="lounge-status-line" class="obs-status" role="status">${line}</p>
      <div class="lounge-buttons obs-buttons">
        <div class="obs-choice" role="group" aria-label="Risk">${Object.entries(Starfall.LEVELS).map(([k, l]) => `<button type="button" data-a="level-${k}" aria-pressed="${k === s.level}" ${busy ? 'disabled' : ''}>${l.label}</button>`).join('')}</div>
        <div class="obs-choice" role="group" aria-label="Bet">${Starfall.BETS.map(b => `<button type="button" data-a="sbet-${b}" aria-pressed="${b === s.bet}" ${busy ? 'disabled' : ''}>${b}</button>`).join('')}</div>
        <button type="button" data-a="starfall-drop" class="primary ${busy ? 'skip' : ''}" ${!busy && api.bank.credits < s.bet ? 'disabled' : ''}>${busy ? 'SKIP ▸▸' : 'DROP'}</button>
      </div>
      <p class="obs-paytable">${pays.map(x => x + '×').join(' · ')}</p>`;
  }

  function paintBoard() {
    const canvas = $('.obs-board'); if (!canvas) return;
    const g = canvas.getContext('2d'), W = canvas.width, H = canvas.height, s = ui.starfall;
    const sky = g.createLinearGradient(0, 0, 0, H); sky.addColorStop(0, '#0a1330'); sky.addColorStop(1, '#2a1848');
    g.fillStyle = sky; g.fillRect(0, 0, W, H);
    const rows = Starfall.ROWS, gap = W / (rows + 2.2), rowH = (H - 90) / rows, top = 30;
    g.fillStyle = '#e0c084';
    for (let r = 0; r < rows; r++) for (let k = 0; k < r + 3; k++) {
      g.beginPath(); g.arc(W / 2 + (k - (r + 2) / 2) * gap, top + r * rowH, 3.2, 0, Math.PI * 2); g.fill();
    }
    const drop = s.drop;
    const u = drop ? (busy ? Math.min(1, (performance.now() - s.started) / s.duration) : 1) : 0;
    const lit = drop && u >= 1 ? drop.pocket : -1;
    const pays = Starfall.LEVELS[s.level].pays, cw = gap, y0 = top + rows * rowH - 8;
    pays.forEach((x, k) => {
      const cx = W / 2 + (k - 6) * cw;
      g.fillStyle = k === lit ? '#fff3c4' : x >= 3 ? '#ff7a59' : x >= 1 ? '#e8c46e' : '#5d6e9a';
      g.fillRect(cx - cw / 2 + 2, y0, cw - 4, 40);
      g.fillStyle = '#10142a'; g.font = `bold ${x >= 100 ? 11 : 13}px Arial`; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(x + '×', cx, y0 + 20);
    });
    if (drop) {
      const p = Starfall.ballAt(drop.steps, u);
      const x = W / 2 + p.x * gap, y = top + p.y * rowH - rowH * .5;
      const glow = g.createRadialGradient(x, y, 1, x, y, 18); glow.addColorStop(0, '#fff8dc'); glow.addColorStop(.35, '#ffd36baa'); glow.addColorStop(1, '#ffd36b00');
      g.fillStyle = glow; g.beginPath(); g.arc(x, y, 18, 0, Math.PI * 2); g.fill();
      if (busy && p.row !== s.lastRow) { s.lastRow = p.row; if (p.row >= 0) Audio.sfx('pegTick', { rate: 1 + p.row * .03, pan: p.x / 7 }); }
    }
    item?.show?.({ level: s.level, steps: drop?.steps, u, lit });
  }

  function starfallDrop() {
    const s = ui.starfall;
    if (busy) { finishDrop(); return; }
    if (api.bank.credits < s.bet) return;
    const drop = Starfall.drop(s.level, s.bet);
    let paid = 0;
    const ok = api.transact((bank, credit) => { bank.credits -= s.bet; paid = credit(drop.win); });
    if (!ok) { s.message = 'The drop could not be saved. Nothing was taken.'; render(); return; }
    s.drop = { ...drop, win: paid }; s.started = performance.now(); s.duration = reduced() ? 900 : Starfall.DROP_MS; s.lastRow = -2;
    busy = true; api.hide(paid);
    Audio.sfx('start');
    render();
    const loop = () => {
      paintBoard();
      if (performance.now() - s.started >= s.duration) { finishDrop(); return; }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
  }
  function finishDrop() {
    const s = ui.starfall, drop = s.drop;
    if (!busy || !drop) return;
    finish(() => {
      const x = Starfall.LEVELS[drop.level].pays[drop.pocket];
      s.message = `Landed in the ${x}× pocket. ${drop.win ? `Won ${fmt(drop.win)}.` : 'No win.'}`;
      Audio.sfx(x >= 1 ? 'starPocket' : 'diceLand');
      if (x >= 25) api.celebrate(`STARFALL ${x}× · ${fmt(drop.win)}`);
    });
  }

  // ---------- shared ----------
  function readout(cells) {
    return `<div class="obs-readout">${cells.map(([k, v]) => `<span>${k} <b>${v}</b></span>`).join('')}</div>`;
  }
  function rulesHtml() {
    if (kind() === 'holdem') return `<ul>
      <li>Post an ante to receive two cards; the flop is dealt face up. The dealer's two cards stay down.</li>
      <li>FOLD loses the ante. CALL adds twice the ante; the turn and river follow and the dealer shows.</li>
      <li>The dealer qualifies with a pair of fours or better. If not, the ante pays its table and the call is returned.</li>
      <li>If the dealer qualifies and you win, the ante pays its table and the call pays 1:1. Ties push; a dealer win takes both.</li>
      <li>Ante table: Royal flush 100:1, Straight flush 20:1, Four of a kind 10:1, Full house 3:1, Flush 2:1, anything else 1:1.</li>
      <li>The deck is shuffled when you post the ante. Following the suggested play returns about 98% of everything wagered over time.</li></ul>`;
    if (kind() === 'craps') return `<ul>
      <li>Come-out roll: 7 or 11 wins on Pass, 2, 3 or 12 loses. Don't Pass is the reverse, except 12 stands (a push).</li>
      <li>Any other total becomes the point. Pass wins if it rolls again before a 7; Don't Pass wins on the 7.</li>
      <li>Pass and Don't Pass bets go down on the come-out only. A Pass bet stays until the point resolves.</li>
      <li>Field (one roll): 3, 4, 9, 10, 11 pay 1:1, 2 pays 2:1, 12 pays 3:1; 5, 6, 7, 8 lose. Any Seven pays 4:1 for one roll.</li>
      <li>Big 6 and Big 8 pay 1:1 if that number rolls before a 7. Table maximum ${fmt(Craps.TABLE_MAX)}.</li>
      <li>Long-run return: Pass 98.6%, Don't Pass 98.6%, Field 97.2%, Big 6/8 90.9%, Any Seven 83.3%.</li></ul>`;
    return `<ul>
      <li>A star drops through twelve rows of pegs, falling left or right at each peg with equal chance, into one of thirteen pockets.</li>
      <li>The risk level only changes the pocket multipliers. Long-run return: Calm ${(Starfall.rtp('calm') * 100).toFixed(1)}%, Bright ${(Starfall.rtp('bright') * 100).toFixed(1)}%, Supernova ${(Starfall.rtp('supernova') * 100).toFixed(1)}%.</li>
      <li>The edge pockets are rare: about 1 drop in 4,096 lands in each. The top prize is ${Starfall.MAX_WIN_X}× the bet.</li>
      <li>The path is decided when you drop; SKIP lands it immediately.</li></ul>`;
  }
  function render() {
    const content = $('#lounge-game-content'); if (!content || !item) return;
    const body = kind() === 'holdem' ? holdemView() : kind() === 'craps' ? crapsView() : starfallView();
    const refill = !busy && api.bank.credits < 30 ? '<div class="lounge-buttons"><button type="button" data-a="refill">REFILL FREE CREDITS</button></div>' : '';
    content.innerHTML = `<div class="obs-panel" data-obs="${kind()}">${body}${refill}
      <details class="obs-rules" ${showRules ? 'open' : ''}><summary data-a="obs-rules">Rules and odds</summary>${rulesHtml()}<p>Practice credits only. No real-money value.</p></details></div>`;
    if (kind() === 'starfall') paintBoard();
    api.meters();
  }

  return {
    get busy() { return busy; },
    enter(next) {
      item = next; showRules = false;
      if (kind() === 'starfall') { ui.starfall.drop = null; ui.starfall.message = ''; }
      render();
    },
    // Unfinished Hold'em hands must be folded or called before leaving the seat.
    leave() {
      if (busy) return false;
      if (kind() === 'holdem' && special().holdem) { status('Finish the hand first: fold or call.'); return false; }
      item?.show?.(kind() === 'craps' ? special().craps : null);
      item = null; return true;
    },
    click(action) {
      if (!item) return;
      if (action === 'obs-rules') { showRules = !showRules; return; }
      if (action.startsWith('ante-') && !busy && !special().holdem) { const a = +action.slice(5); if (Holdem.ANTES.includes(a)) ui.holdem.ante = a; Audio.sfx('select'); render(); }
      else if (action === 'holdem-deal') holdemDeal();
      else if (action === 'holdem-fold') holdemAct(false);
      else if (action === 'holdem-call') holdemAct(true);
      else if (action.startsWith('chip-') && !busy) { const c = +action.slice(5); if (Craps.CHIPS.includes(c)) ui.craps.chip = c; Audio.sfx('select'); render(); }
      else if (action === 'craps-roll') crapsRoll();
      else if (action === 'craps-clear') crapsClear();
      else if (action.startsWith('craps-')) crapsBet(action.slice(6));
      else if (action.startsWith('level-') && !busy) { const l = action.slice(6); if (Starfall.LEVELS[l]) ui.starfall.level = l; Audio.sfx('select'); render(); }
      else if (action.startsWith('sbet-') && !busy) { const b = +action.slice(5); if (Starfall.BETS.includes(b)) ui.starfall.bet = b; Audio.sfx('select'); render(); }
      else if (action === 'starfall-drop' || (action === 'spin' && kind() === 'starfall')) starfallDrop();
    },
    render,
    qa() {
      if (!item) return null;
      return { kind: kind(), busy, holdem: { pending: special().holdem, last: ui.holdem.last && { ...ui.holdem.last.result, called: ui.holdem.last.called, ante: ui.holdem.last.ante }, reveal: ui.holdem.reveal },
        craps: { table: special().craps, last: ui.craps.last },
        starfall: { level: ui.starfall.level, bet: ui.starfall.bet, drop: ui.starfall.drop && { pocket: ui.starfall.drop.pocket, win: ui.starfall.drop.win, steps: ui.starfall.drop.steps } },
        ball: item.ball ? item.ball.position.toArray() : null };
    },
  };
}

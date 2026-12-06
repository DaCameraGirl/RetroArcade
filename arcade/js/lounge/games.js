import { Audio } from '../core/audio.js';
import { STATIONS } from './data.js';
import { slotSymbolUrl } from './symbols.js';

const KEY = 'retroarcade3d_lounge_v1';
const MAX_CREDITS = 1000000000;
const BETS = [5, 10, 20, 25, 50, 100];
const pick = a => a[Math.floor(Math.random() * a.length)];
const fmt = n => Math.floor(n).toLocaleString('en-US');
const bonusThemes = {
  'fruit-pick': { title: 'Orchard Bonus', choices: ['Red basket', 'Green basket', 'Gold basket'], awards: [4, 8, 12] },
  scarab: { title: 'Pharaoh’s Treasure Chamber', choices: ['Scarab chest', 'Ankh chest', 'Sun chest'], awards: [6, 12, 20] },
  'pearl-dive': { title: 'Deep-Sea Dive', choices: ['Coral reef', 'Sunken wreck', 'Pearl bed'], awards: [5, 11, 19] },
  'jungle-trail': { title: 'Hidden Jungle Trail', choices: ['Canopy', 'Temple', 'Emerald stream'], awards: [5, 10, 18] },
  'orbit-pick': { title: 'Orbital Expedition', choices: ['Moon base', 'Ring system', 'Nebula'], awards: [7, 12, 24] },
  'vault-keys': { title: 'Unlock the Dragon’s Vault', choices: ['Ruby key', 'Fire key', 'Obsidian key'], awards: [6, 13, 25] },
  'jewel-case': { title: 'The Crown Collection', choices: ['Diamond case', 'Sapphire case', 'Crown case'], awards: [8, 14, 22] },
  sevens: { title: '777 Multiplier', choices: ['Bronze', 'Silver', 'Platinum'], awards: [5, 10, 20] },
};

function loadBank() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (saved && typeof saved === 'object' && !Array.isArray(saved)) {
      return {
        credits: Number.isFinite(saved.credits)
          ? Math.min(MAX_CREDITS, Math.max(0, Math.floor(saved.credits))) : 2000,
        jackpot: Number.isFinite(saved.jackpot)
          ? Math.min(MAX_CREDITS, Math.max(5000, Math.floor(saved.jackpot))) : 5000,
        pendingSpin: saved.pendingSpin ?? null,
        earnedBonuses: Object.fromEntries(STATIONS.flatMap(({ id }) => {
          const value = saved.earnedBonuses?.[id];
          return value && Object.hasOwn(bonusThemes, value.type) && BETS.includes(value.wager) ? [[id, value]] : [];
        })),
      };
    }
  } catch {}
  return { credits: 2000, jackpot: 5000, pendingSpin: null, earnedBonuses: {} };
}
const bank = loadBank();
function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(bank));
    return true;
  } catch (error) {
    window.dispatchEvent(new CustomEvent('retroarcade3d:save-error', { detail: { message: error.message } }));
    return false;
  }
}
function credit(amount) {
  if (!Number.isSafeInteger(amount) || amount <= 0) return 0;
  const added = Math.min(amount, MAX_CREDITS - bank.credits);
  bank.credits += added;
  return added;
}
const $ = s => document.querySelector(s);

let active = null, busy = false, bet = 20, timer = null, lastResult = '', pendingBonus = null, lastWinAmount = 0;
const spinState = new Map();
const button = (id, label, disabled = false) => `<button type="button" data-a="${id}" ${disabled ? 'disabled' : ''}>${label}</button>`;

const SYMBOL_ART = {
  CHERRY: { icon: '🍒', color: '#ff4b6b' }, LEMON: { icon: '🍋', color: '#ffd94a' }, PLUM: { icon: '🫐', color: '#b06eff' }, BELL: { icon: '🔔', color: '#ffca4a' }, SEVEN: { icon: '777', color: '#ff3878' },
  SCARAB: { icon: '🪲', color: '#45ddc7' }, ANKH: { icon: '☥', color: '#f5c756' }, SUN: { icon: '☀', color: '#ffae38' }, CROWN: { icon: '👑', color: '#ffe16b' }, GEM: { icon: '💎', color: '#4ee6ff' }, WILD: { icon: '★', color: '#ff52d8' },
  PEARL: { icon: '◉', color: '#d6faff' }, CORAL: { icon: '🪸', color: '#ff708c' }, TURTLE: { icon: '🐢', color: '#58e38a' }, WHALE: { icon: '🐋', color: '#4fa8ff' }, SHELL: { icon: '🐚', color: '#ffd2a8' },
  BAR: { icon: 'BAR', color: '#70f9ff' }, STAR: { icon: '★', color: '#ffe452' }, BOLT: { icon: '⚡', color: '#ff4de8' }, DIAMOND: { icon: '◆', color: '#64f2ff' },
  GHOST: { icon: '👻', color: '#e6cfff' }, BAT: { icon: '🦇', color: '#b66aff' }, MOON: { icon: '🌙', color: '#ffe588' }, PUMPKIN: { icon: '🎃', color: '#ff8b45' }, CANDLE: { icon: '🕯', color: '#ffd69a' },
};

function meters() {
  const cr = $('#lounge-credits'), jp = $('#lounge-jackpot');
  if (cr) cr.textContent = fmt(bank.credits);
  if (jp) jp.textContent = fmt(bank.jackpot);
}
function celebrate(text, theme = '') {
  const t = $('#lounge-toast'); if (!t) return;
  t.dataset.slotTheme = theme;
  t.textContent = text; t.classList.remove('hidden');
  t.classList.remove('burst'); void t.offsetWidth; t.classList.add('burst');
  setTimeout(() => t.classList.add('hidden'), 2800);
  Audio.sfx('cheer');
}
function resultFor(s, reels, wager) {
  const n = reels.length;
  if (s.id === 'fruit') {
    const triple = reels.every(r => r === reels[0]);
    if (triple && reels[0] === 'SEVEN') return { win: wager * 80, label: 'TRIPLE SEVEN', jackpot: true };
    if (triple) return { win: wager * 12, label: 'THREE ' + reels[0], bonus: reels[0] === 'CHERRY' ? 'fruit-pick' : null };
    if (reels.filter(r => r === 'CHERRY').length >= 2) return { win: wager * 3, label: 'CHERRY PAIR' };
    return { win: 0, label: 'No fruit line' };
  }
  if (s.id === 'neon') {
    if (reels.every(r => r === 'SEVEN')) return { win: wager * 100, label: 'NEON 777', jackpot: true };
    if (reels.every(r => r === reels[0])) return { win: wager * 16, label: 'TRIPLE ' + reels[0], bonus: reels[0] === 'STAR' ? 'sevens' : null };
    if (reels.filter(r => r === 'SEVEN').length === 2) return { win: wager * 4, label: 'DOUBLE SEVEN' };
    if (reels.filter(r => r === 'STAR').length >= 2) return { win: wager * 2, label: 'STAR BONUS', bonus: 'sevens' };
    return { win: 0, label: 'No neon line' };
  }
  const target = reels.find(symbol => symbol !== 'WILD') || s.symbols[0];
  let run = 1;
  for (let i = 1; i < n; i++) {
    if (reels[i] === target || reels[i] === 'WILD') run++;
    else break;
  }
  const base = run >= 5 ? 30 : run === 4 ? 8 : run === 3 ? 3 : 0;
  const scatter = reels.filter(symbol => symbol === s.scatter).length;
  const bonus = scatter >= 3 ? s.bonus : null;
  const jackpot = reels.every(symbol => symbol === s.scatter);
  return { win: base * wager, label: base ? `${run} ${target} IN A ROW` : 'No line win', bonus, jackpot };
}

function creditResult(s, reels, wager) {
  const result = resultFor(s, reels, wager);
  const paid = credit(result.win + (result.jackpot ? bank.jackpot : 0));
  if (result.jackpot) bank.jackpot = 5000;
  if (bonusThemes[result.bonus]) bank.earnedBonuses[s.id] = { type: result.bonus, wager };
  bank.pendingSpin = null;
  save();
  return { result, paid };
}

function recoverSpin() {
  const pending = bank.pendingSpin;
  if (!pending) return;
  const station = STATIONS.find(s => s.kind === 'slot' && s.id === pending.id);
  if (station && BETS.includes(pending.wager) && Array.isArray(pending.reels) &&
      pending.reels.length === station.reels && pending.reels.every(symbol => station.symbols.includes(symbol))) {
    creditResult(station, pending.reels, pending.wager);
  } else {
    bank.pendingSpin = null;
    save();
  }
}
recoverSpin();
function status(text) { lastResult = text; const el = $('#lounge-status-line'); if (el) el.textContent = text; }

function symbolTile(sym) {
  const src = slotSymbolUrl(sym);
  if (src) return `<img class="reel-symbol" src="${src}" alt=""><small>${sym}</small>`;
  const art = SYMBOL_ART[sym] || { icon: sym[0], color: '#fff' };
  return `<em class="reel-icon" style="--sym:${art.color}">${art.icon}</em><small>${sym}</small>`;
}
function slotView() {
  const s = active.station, state = spinState.get(s.id) || { reels: s.symbols.slice(0, s.reels), spinning: false, win: 0 };
  const symbols = state.reels.map((v, i) => `<div class="lounge-reel ${state.win > 0 ? 'win' : ''}" style="--i:${i}">${symbolTile(v)}</div>`).join('');
  const theme = `theme-${s.id}`;
  $('#lounge-game-content').innerHTML = `<section class="lounge-slot ${theme}">
    <div class="slot-scene"><div class="slot-scene-art" aria-hidden="true"></div>
      <div class="lounge-reel-row ${state.spinning ? 'spinning' : ''}">${symbols}</div>
      <div class="lounge-slot-readout"><span>CREDITS <b>${fmt(bank.credits)}</b></span><span>BET <b>${fmt(bet)}</b></span><span>JACKPOT <b>${fmt(bank.jackpot)}</b></span></div>
    </div>
    <div class="lounge-control-panel"><p id="lounge-status-line">${lastResult || 'Choose a bet and spin. Fictional credits only.'}</p>
      <div class="lounge-buttons">${button('bet-down', 'BET −', busy)}${button('spin', busy ? 'SPINNING...' : 'SPIN', busy || bank.credits < bet)}${button('bet-up', 'BET +', busy)}</div>
      ${bank.credits < 5 ? button('refill', 'REFILL FREE CREDITS') : ''}
    </div>
    <div class="lounge-rules">${rules(s)}</div>
  </section>`;
}
function rules(s) {
  if (s.id === 'fruit') return 'Three reels · three matching fruit pay 12× · two cherries pay 3× · triple 7 pays 80× plus the virtual jackpot · triple cherry triggers Orchard Bonus.';
  if (s.id === 'egypt') return 'Five reels · adjacent left-to-right symbols + WILD pay · three scarabs open the Treasure Chest bonus.';
  if (s.id === 'ocean') return 'Five reels · adjacent left-to-right symbols + WILD pay · three pearls start a Deep-Sea Bonus Dive.';
  if (s.id === 'neon') return 'Three reels · two sevens pay 4× · triple 7 pays 100× plus the virtual jackpot · 2+ stars trigger the Neon 777 Multiplier.';
  if (s.id === 'haunt') return 'Five reels · adjacent left-to-right symbols + WILD pay · three ghosts trigger three Haunted Free Spins.';
  return `Three matching symbols pay 3×, four pay 8×, five pay 30×. Three ${s.scatter} symbols open ${bonusThemes[s.bonus].title}. Five pay the shared virtual jackpot.`;
}
function bonusView(type) {
  const theme = bonusThemes[type];
  $('#lounge-game-content').innerHTML = `<section class="lounge-bonus theme-${active.station.id}"><h2>${theme.title}</h2><p>Choose one reward. All prizes use virtual credits.</p>
    <div class="lounge-bonus-choices">${theme.choices.map((label, i) => button('bonus-' + i, label)).join('')}</div></section>`;
}
function settle(s, reels, wager, free = false) {
  if (bank.pendingSpin?.id !== s.id) return;
  const { result, paid } = creditResult(s, reels, wager);
  lastWinAmount = paid;
  if (result.jackpot && paid) celebrate(`${s.title} VIRTUAL JACKPOT · +${fmt(paid)} CREDITS!`, s.id);
  else if (paid) celebrate(`${s.title} · +${fmt(paid)} CREDITS!`);
  save(); meters();
  const state = { reels, spinning: false, win: paid }; spinState.set(s.id, state); active.displayState = state;
  busy = false; pendingBonus = result.bonus;
  if (result.bonus === 'haunted') {
    status('THE MANOR AWAKENS! Three free haunted spins.');
    hauntedFreeSpins(s, 3);
    return;
  }
  if (result.bonus) { bonusView(result.bonus); Audio.sfx('power'); }
  else { status(`${result.label}${paid ? ' · paid ' + fmt(paid) : ''}${free ? ' · FREE SPIN' : ''}`); slotView(); }
}
function hauntedFreeSpins(s, count) {
  if (count <= 0) { busy = false; pendingBonus = null; status('Haunted bonus complete.'); slotView(); return; }
  busy = true;
  const reels = Array.from({ length: s.reels }, () => pick(s.symbols));
  const state = { reels, spinning: true }; spinState.set(s.id, state); active.displayState = state; slotView();
  timer = setTimeout(() => {
    const result = resultFor(s, reels, bet);
    const paid = result.win + (reels.filter(r => r === 'GHOST').length >= 2 ? bet * 2 : 0);
    const credited = credit(paid); save(); meters();
    lastWinAmount = credited;
    const stop = { reels, spinning: false, win: credited }; spinState.set(s.id, stop); active.displayState = stop;
    Audio.sfx(credited ? 'cheer' : 'tick');
    if (credited) celebrate('HAUNTED FREE SPIN · +' + fmt(credited));
    status(`Haunted free spin ${4 - count}/3 · +${fmt(credited)}`);
    slotView(); timer = setTimeout(() => hauntedFreeSpins(s, count - 1), 650);
  }, 950);
}
function spin() {
  if (!active || busy || active.kind !== 'slot' || bank.credits < bet) return;
  const s = active.station; busy = true; pendingBonus = null; lastWinAmount = 0;
  const wager = bet;
  const reels = Array.from({ length: s.reels }, () => pick(s.symbols));
  const previousJackpot = bank.jackpot;
  bank.credits -= wager;
  bank.jackpot = Math.min(MAX_CREDITS, bank.jackpot + Math.max(1, Math.floor(wager * .08)));
  bank.pendingSpin = { id: s.id, reels, wager };
  if (!save()) {
    bank.credits += wager; bank.jackpot = previousJackpot; bank.pendingSpin = null;
    busy = false;
    status('Credits could not be saved. The wager was returned.');
    slotView();
    return;
  }
  meters();
  const stopAt = reels.map((_, index) => 560 + index * 165);
  const spinning = { reels, spinning: true, win: 0, stopAt, started: performance.now() };
  spinState.set(s.id, spinning); active.displayState = spinning;
  status('Reels spinning...'); slotView(); Audio.sfx('start');
  const curtain = setInterval(() => {
    const elapsed = performance.now() - spinning.started;
    document.querySelectorAll('.lounge-reel').forEach((node, i) => {
      const stopped = elapsed >= stopAt[i];
      const symbol = stopped ? reels[i] : s.symbols[(Math.floor(elapsed / 63) + i) % s.symbols.length];
      if (node.dataset.symbol !== symbol) { node.innerHTML = symbolTile(symbol); node.dataset.symbol = symbol; }
      if (stopped && !node.classList.contains('stopped')) {
        node.classList.add('stopped');
        Audio.sfx('tick', { vol: .36 });
      }
    });
  }, 62);
  timer = setTimeout(() => { clearInterval(curtain); settle(s, reels, wager); }, stopAt.at(-1) + 100);
}

const RED = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);
let lastRoulette = { num: 0, color: 'green' };
function rouletteView() {
  const numColor = lastRoulette.num === 0 ? '#276448' : RED.has(lastRoulette.num) ? '#a32835' : '#161d1a';
  $('#lounge-game-content').innerHTML = `<section class="lounge-roulette">
    <div class="roulette-orbit"><div class="roulette-wheel-face"><span style="background:${numColor}">${lastRoulette.num}</span></div><i class="roulette-ball"></i></div>
    <div class="roulette-console"><p>Choose a wager. Straight number pays 35×; red/black and odd/even pay 1×. Zero wins only a zero wager.</p>
      <div class="roulette-choices">${['red', 'black', 'odd', 'even', 'zero', '7', '17', '21'].map(x => button('choice-' + x, x.toUpperCase(), busy)).join('')}</div>
      <p>BET <b>${fmt(bet)}</b> · CREDITS <b>${fmt(bank.credits)}</b> · VIRTUAL JACKPOT <b>${fmt(bank.jackpot)}</b></p>
      <div class="lounge-buttons">${button('bet-down', 'BET −', busy)}${button('bet-up', 'BET +', busy)}</div>
      <p id="lounge-status-line">${lastResult || 'Place a fictional-credit wager.'}</p>
      ${bank.credits < 5 ? button('refill', 'REFILL FREE CREDITS') : ''}
    </div></section>`;
}
function roulette(choice) {
  if (busy || bank.credits < bet) return;
  busy = true; lastWinAmount = 0; bank.credits -= bet; bank.jackpot = Math.min(MAX_CREDITS, bank.jackpot + 1); save(); meters(); Audio.sfx('start');
  const panel = $('.lounge-roulette'); panel?.classList.add('rolling'); status('Wheel spinning...');
  timer = setTimeout(() => {
    const number = Math.floor(Math.random() * 37), red = RED.has(number);
    lastRoulette = { num: number, color: number === 0 ? 'green' : red ? 'red' : 'black' };
    const win = choice === 'zero' ? number === 0 : choice === 'red' ? number !== 0 && red : choice === 'black' ? number !== 0 && !red : choice === 'odd' ? number % 2 === 1 : choice === 'even' ? number !== 0 && number % 2 === 0 : Number(choice) === number;
    const paid = win ? bet * (choice === 'zero' || Number.isFinite(Number(choice)) ? 36 : 2) : 0;
    lastWinAmount = credit(paid); save(); meters(); busy = false;
    lastResult = `Ball landed on ${number} ${number === 0 ? 'GREEN' : red ? 'RED' : 'BLACK'} · ${lastWinAmount ? 'PAID ' + fmt(lastWinAmount) : 'NO WIN'}`;
    rouletteView(); if (lastWinAmount) celebrate('ROULETTE · +' + fmt(lastWinAmount) + ' CREDITS!');
    else Audio.sfx('tick');
  }, 1900);
}
function chooseBonus(index) {
  const earned = bank.earnedBonuses[active.station.id];
  if (earned?.type !== pendingBonus || !BETS.includes(earned.wager)) return;
  const awards = bonusThemes[pendingBonus].awards;
  if (!Number.isInteger(index) || index < 0 || index >= awards.length) return;
  const award = awards[index];
  const prize = earned.wager * (pendingBonus === 'jewel-case' ? award : award + pick([0, 1, 3]));
  delete bank.earnedBonuses[active.station.id];
  lastWinAmount = credit(prize); save(); meters(); pendingBonus = null; Audio.sfx('cheer');
  status('BONUS PRIZE · +' + fmt(lastWinAmount) + ' fictional credits'); slotView(); celebrate('BONUS · +' + fmt(lastWinAmount) + ' CREDITS!');
}
function refill() {
  const added = credit(2000);
  save(); meters();
  status(added ? `${fmt(added)} free practice credits added.` : 'Practice credit balance limit reached.');
  render();
}
function render() {
  if (!active) return;
  $('#lounge-game-title').textContent = active.station.title;
  if (active.kind === 'slot') { if (pendingBonus) bonusView(pendingBonus); else slotView(); }
  else if (active.kind === 'roulette') rouletteView();
  else $('#lounge-game-content').innerHTML = `<div class="lounge-table-wrap"><iframe title="${active.station.title}" src="lounge/table.html?game=${active.kind}&credits=${bank.credits}"></iframe><p>Practice Credits synced with Lounge HUD · Local fictional chips only.</p></div>`;
}
export const LoungeGames = {
  get bank() { return { ...bank }; },
  get busy() { return busy; },
  enter(item) {
    active = item; lastResult = ''; bet = item.station.bet || 25; lastWinAmount = 0;
    const earned = bank.earnedBonuses[item.station.id];
    pendingBonus = earned?.type ?? null;
    render(); meters();
  },
  leave() {
    const content = $('#lounge-game-content');
    if (busy || content.querySelector('iframe')?.contentDocument?.querySelector('.sic-die.rolling')) return false;
    active = null; content.replaceChildren(); return true;
  },
  syncCredits(credits) {
    if (!Number.isFinite(credits)) return;
    bank.credits = Math.min(MAX_CREDITS, Math.max(0, Math.floor(credits)));
    save(); meters();
  },
  click(action) {
    if (!active || !action) return;
    if (action === 'bet-down' && !busy) { bet = BETS[Math.max(0, BETS.indexOf(bet) - 1)]; Audio.sfx('select'); render(); }
    else if (action === 'bet-up' && !busy) { bet = BETS[Math.min(BETS.length - 1, BETS.indexOf(bet) + 1)]; Audio.sfx('select'); render(); }
    else if (action === 'spin') spin();
    else if (action.startsWith('choice-')) roulette(action.slice(7));
    else if (action.startsWith('bonus-') && pendingBonus) chooseBonus(Number(action.slice(6)));
    else if (action === 'refill') refill();
  },
  meters,
  qa() { return { active: active?.station.id || null, busy, bet, bank: { ...bank }, reels: active?.displayState?.reels || null, bonus: pendingBonus, lastWin: lastWinAmount, lastResult }; },
};

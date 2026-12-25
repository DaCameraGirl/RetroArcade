import { Audio } from '../core/audio.js';
import { STATIONS } from './data.js';
import { slotSymbolUrl } from './symbols.js';
import { reelFrame } from './slot-reels.js';
import { evaluateLines, lineOptions, validLines, triggersFreeSpins, FREE_SPIN_AWARD, windowFor } from './slot-lines.js';
import { validPendingWin } from './salon-slots.js';
import { createSalonGame, reducedEffects } from './salon-game.js';
import { createSpecialtyGame, validSpecial } from './specialty-game.js';
import { POCKETS, DOZENS, COLUMNS, EVEN_MONEY, SPIN_MS, pocketColor, rouletteReturn,
  rouletteMotion, validRouletteBet, focusRoulette } from './roulette.js';

const KEY = 'retroarcade3d_lounge_v1';
const MAX_CREDITS = 1000000000;
const BETS = [5, 10, 20, 25, 50, 100];
const pick = a => a[Math.floor(Math.random() * a.length)];
const fmt = n => Math.floor(n).toLocaleString('en-US');
const SLOT_SFX = {
  garden: 'slotGarden', paradise: 'slotParadise', sovereign: 'slotSovereign',
  pharaoh: 'slotPharaoh', atlantis: 'slotAtlantis', nebula: 'slotNebula',
  caldera: 'slotCaldera', imperial: 'slotImperial', glacier: 'slotGlacier',
  rainforest: 'slotRainforest', crown: 'slotCrown', deco: 'slotDeco',
};
const bonusThemes = {
  'fruit-pick': { title: 'Orchard Bonus', choices: ['Red basket', 'Green basket', 'Gold basket'], awards: [4, 8, 12] },
  scarab: { title: 'Pharaoh’s Treasure Chamber', choices: ['Scarab chest', 'Ankh chest', 'Sun chest'], awards: [6, 12, 20] },
  'pearl-dive': { title: 'Deep-Sea Dive', choices: ['Coral reef', 'Sunken wreck', 'Pearl bed'], awards: [5, 11, 19] },
  'jungle-trail': { title: 'Hidden Jungle Trail', choices: ['Canopy', 'Temple', 'Emerald stream'], awards: [5, 10, 18] },
  'orbit-pick': { title: 'Orbital Expedition', choices: ['Moon base', 'Ring system', 'Nebula'], awards: [7, 12, 24] },
  'vault-keys': { title: 'Unlock the Dragon’s Vault', choices: ['Ruby key', 'Fire key', 'Obsidian key'], awards: [6, 13, 25] },
  'jewel-case': { title: 'The Crown Collection', choices: ['Diamond case', 'Sapphire case', 'Crown case'], awards: [8, 14, 22] },
  sevens: { title: '777 Multiplier', choices: ['Bronze', 'Silver', 'Platinum'], awards: [5, 10, 20] },
  'conservatory-bloom': { title: 'Emerald Conservatory Bloom', choices: ['Lotus glasshouse', 'Orchid terrace', 'Gilded fountain'], awards: [6, 12, 22] },
  'lagoon-chest': { title: 'Solstice Lagoon Treasure', choices: ['Coral cove', 'Palm pavilion', 'Sunset pearl'], awards: [6, 11, 20] },
  'chrono-vault': { title: 'Sovereign Chrono Vault', choices: ['Gold calibre', 'Sapphire rotor', 'Tourbillon crown'], awards: [8, 15, 26] },
  'anubis-tomb': { title: 'Royal Anubis Chamber', choices: ['Canopic seal', 'Golden scarab', 'Sun sarcophagus'], awards: [6, 12, 22] },
  'sunken-vault': { title: 'Atlantis Abyss Vault', choices: ['Trident gate', 'Pearl chamber', 'Abyssal throne'], awards: [6, 12, 21] },
  'star-chart': { title: 'Celestial Orrery Alignment', choices: ['Lunar ring', 'Solar eclipse', 'Grand nebula'], awards: [7, 14, 24] },
  'magma-forge': { title: 'Obsidian Caldera Forge', choices: ['Basalt anvil', 'Ember core', 'Phoenix crest'], awards: [7, 13, 25] },
  'dynasty-seal': { title: 'Imperial Dynasty Treasury', choices: ['Jade seal', 'Lantern hall', 'Dragon throne'], awards: [8, 14, 26] },
  'crystal-cavern': { title: 'Arctic Aurora Cavern', choices: ['Ice prism', 'Frost crown', 'Aurora vault'], awards: [6, 12, 21] },
  'canopy-temple': { title: 'Emerald Canopy Sanctuary', choices: ['Mist terrace', 'Jaguar gate', 'Golden falls'], awards: [6, 11, 20] },
  'royal-vault': { title: 'Imperial Treasury Vault', choices: ['Scepter case', 'Chalice alcove', 'Crown vault'], awards: [8, 15, 26] },
  'deco-gala': { title: 'Gatsby Grand Gala', choices: ['Champagne tower', 'Sunburst safe', 'Diamond penthouse'], awards: [8, 14, 25] },
};

function validFreeSpins(v) {
  if (!v || typeof v !== 'object') return null;
  const st = STATIONS.find(x => x.kind === 'slot' && x.id === v.id);
  if (!st || !BETS.includes(v.wager) || !validLines(st.reels, v.lines) || !Number.isInteger(v.left) || v.left < 1 || v.left > FREE_SPIN_AWARD) return null;
  return { id: v.id, left: v.left, wager: v.wager, lines: v.lines };
}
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
        pendingRoulette: saved.pendingRoulette ?? null,
        freeSpins: validFreeSpins(saved.freeSpins),
        special: validSpecial(saved.special),
        earnedBonuses: Object.fromEntries(STATIONS.flatMap(({ id }) => {
          const value = saved.earnedBonuses?.[id];
          return value && Object.hasOwn(bonusThemes, value.type) && BETS.includes(value.wager) ? [[id, value]] : [];
        })),
      };
    }
  } catch {}
  return { credits: 2000, jackpot: 5000, pendingSpin: null, pendingRoulette: null, freeSpins: null, earnedBonuses: {}, special: validSpecial(null) };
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

let active = null, busy = false, bet = 20, timer = null, lastResult = '', pendingBonus = null, lastWinAmount = 0, lines = 1, lastHits = [];
const spinState = new Map();
const button = (id, label, disabled = false) => `<button type="button" data-a="${id}" ${disabled ? 'disabled' : ''}>${label}</button>`;

const SYMBOL_ART = {
  CHERRY: { icon: '🍒', color: '#ff4b6b' }, LEMON: { icon: '🍋', color: '#ffd94a' }, PLUM: { icon: '🫐', color: '#b06eff' }, BELL: { icon: '🔔', color: '#ffca4a' }, SEVEN: { icon: '777', color: '#ff3878' },
  SCARAB: { icon: '🪲', color: '#45ddc7' }, ANKH: { icon: '☥', color: '#f5c756' }, SUN: { icon: '☀', color: '#ffae38' }, CROWN: { icon: '👑', color: '#ffe16b' }, GEM: { icon: '💎', color: '#4ee6ff' }, WILD: { icon: '★', color: '#ff52d8' },
  PEARL: { icon: '◉', color: '#d6faff' }, CORAL: { icon: '🪸', color: '#ff708c' }, TURTLE: { icon: '🐢', color: '#58e38a' }, WHALE: { icon: '🐋', color: '#4fa8ff' }, SHELL: { icon: '🐚', color: '#ffd2a8' },
  BAR: { icon: 'BAR', color: '#70f9ff' }, STAR: { icon: '★', color: '#ffe452' }, BOLT: { icon: '⚡', color: '#ff4de8' }, DIAMOND: { icon: '◆', color: '#64f2ff' },
  GHOST: { icon: '👻', color: '#e6cfff' }, BAT: { icon: '🦇', color: '#b66aff' }, MOON: { icon: '🌙', color: '#ffe588' }, PUMPKIN: { icon: '🎃', color: '#ff8b45' }, CANDLE: { icon: '🕯', color: '#ffd69a' },
  LOTUS: { icon: '🪷', color: '#58e0aa' }, FIREFLY: { icon: '✦', color: '#f5d976' }, KEY: { icon: '🗝', color: '#e8c474' },
  PALM: { icon: '🌴', color: '#39d0a0' }, HIBISCUS: { icon: '🌺', color: '#f5a278' }, PARROT: { icon: '🦜', color: '#47d6cf' },
  CHRONO: { icon: '⏱', color: '#e6c57a' }, TOURBILLON: { icon: '⚙', color: '#7fa8f0' }, PRISM: { icon: '◇', color: '#c8dff8' }, ORBIT: { icon: '◉', color: '#e8cf8f' },
  ANUBIS: { icon: '☥', color: '#e6be6c' }, PYRAMID: { icon: '▲', color: '#f0cb78' }, EYE: { icon: '👁', color: '#55d9c8' },
  TRIDENT: { icon: 'Ψ', color: '#4cd4e8' }, OCTOPUS: { icon: '🐙', color: '#82a8f0' },
  ORRERY: { icon: '◎', color: '#f0d48e' }, ECLIPSE: { icon: '◐', color: '#9cb4f8' },
  VOLCANO: { icon: '▲', color: '#e68256' }, MAGMA: { icon: '🔥', color: '#ff9c60' }, PHOENIX: { icon: '✦', color: '#f4be68' },
  EMPEROR: { icon: '♛', color: '#e6c26e' }, LANTERN: { icon: '🏮', color: '#f07860' }, JADE: { icon: '◆', color: '#56d6a0' },
  GLACIER: { icon: '❄', color: '#b8e4ff' }, SNOWFLAKE: { icon: '✻', color: '#d8f0ff' }, WOLF: { icon: '◆', color: '#9ec0ea' },
  TOUCAN: { icon: '✦', color: '#44d498' }, WATERFALL: { icon: '≋', color: '#60d8d8' },
  SCEPTER: { icon: '†', color: '#e8c474' }, CHALICE: { icon: '🏆', color: '#d96c88' }, TIARA: { icon: '♕', color: '#f0d698' },
  SUNBURST: { icon: '✺', color: '#e6ca82' }, MARTINI: { icon: '▽', color: '#a8c8f0' }, GRAMOPHONE: { icon: '♫', color: '#e6c478' },
};

// Credits already paid by a specialty round whose replay has not finished yet.
let hiddenWin = 0;
const shownCredits = () => Math.max(0, bank.credits - hiddenWin);
function meters() {
  const cr = $('#lounge-credits'), jp = $('#lounge-jackpot');
  if (cr) cr.textContent = fmt(shownCredits());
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
// The machine's single-line rule, applied to the symbols on one payline.
function lineResult(s, reels, wager) {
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

function resultFor(s, reels, wager, lineCount = 1) {
  return evaluateLines(s, reels, wager, lineCount, (symbols, w) => lineResult(s, symbols, w));
}

function creditResult(s, reels, wager, lineCount = 1, free = false) {
  const result = resultFor(s, reels, wager, lineCount);
  const paid = credit(result.win + (result.jackpot ? bank.jackpot : 0));
  if (result.jackpot) bank.jackpot = 5000;
  if (bonusThemes[result.bonus]) bank.earnedBonuses[s.id] = { type: result.bonus, wager };
  result.freeSpinsAwarded = false;
  if (!free && triggersFreeSpins(s, reels)) { bank.freeSpins = { id: s.id, left: FREE_SPIN_AWARD, wager, lines: result.lines }; result.freeSpinsAwarded = true; }
  bank.pendingSpin = null;
  save();
  return { result, paid };
}

function recoverSpin() {
  const pending = bank.pendingSpin;
  if (!pending) return;
  // Grand Salon rounds are decided when the wager is taken; a reload pays the stored total once.
  if (pending.salon) {
    if (validPendingWin(pending.id, pending.wager, pending.win)) credit(pending.win);
    bank.pendingSpin = null;
    save();
    return;
  }
  const station = STATIONS.find(s => s.kind === 'slot' && s.id === pending.id);
  if (station && BETS.includes(pending.wager) && Array.isArray(pending.reels) &&
      pending.reels.length === station.reels && pending.reels.every(symbol => station.symbols.includes(symbol))) {
    creditResult(station, pending.reels, pending.wager, validLines(station.reels, pending.lines) ? pending.lines : 1, !!pending.free);
  } else {
    bank.pendingSpin = null;
    save();
  }
}
recoverSpin();
function status(text) { lastResult = text; const el = $('#lounge-status-line'); if (el) el.textContent = text; }

function symbolTile(sym) {
  const src = slotSymbolUrl(sym);
  if (src) return `<img class="reel-symbol" src="${src}" alt="${sym}" title="${sym}"><small>${sym}</small>`;
  const art = SYMBOL_ART[sym] || { icon: sym[0], color: '#fff' };
  return `<em class="reel-icon" style="--sym:${art.color}">${art.icon}</em><small>${sym}</small>`;
}
function slotView() {
  const s = active.station, state = spinState.get(s.id) || { reels: s.symbols.slice(0, s.reels), spinning: false, win: 0 };
  // Each reel shows a 3-row window; winning cells glow and winning lines are drawn over the reels.
  const lit = new Set();
  if (!state.spinning) for (const h of lastHits) h.rows.forEach((row, reel) => lit.add(`${reel}:${row}`));
  const symbols = state.reels.map((v, i) => `<div class="lounge-reel ${state.win > 0 ? 'win' : ''}" style="--i:${i}"><div class="reel-film">${windowFor(s, v).map((sym, row) =>
    `<div class="reel-cell${lit.has(`${i}:${row}`) ? ' hit' : ''}">${symbolTile(sym)}</div>`).join('')}</div></div>`).join('');
  const n = s.reels, linesSvg = state.spinning ? '' : lastHits.map((h, k) => `<polyline class="pay-line" style="--k:${k}" points="${h.rows.map((row, reel) => `${(reel + .5) * 100 / n},${(row + .5) * 100 / 3}`).join(' ')}"/>`).join('');
  const fsLeft = bank.freeSpins?.id === s.id ? bank.freeSpins.left : 0;
  const lineBet = (fsLeft ? bank.freeSpins.wager / bank.freeSpins.lines : bet / lines);
  const theme = `theme-${s.id}`;
  $('#lounge-game-content').innerHTML = `<section class="lounge-slot ${theme}${reducedEffects() ? ' calm' : ''}">
    <div class="slot-scene"><div class="slot-scene-art" aria-hidden="true"></div>
      <div class="lounge-reel-row rows-3 ${state.spinning ? 'spinning' : ''}">${symbols}<svg class="pay-lines" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${linesSvg}</svg></div>
      <div class="lounge-slot-readout"><span>CREDITS <b>${fmt(bank.credits)}</b></span><span>BET <b>${fmt(fsLeft ? bank.freeSpins.wager : bet)}</b></span><span>LINES <b>${fsLeft ? bank.freeSpins.lines : lines}</b></span><span>LINE BET <b>${lineBet % 1 ? lineBet.toFixed(1) : lineBet}</b></span>${fsLeft ? `<span class="free-spins">FREE SPINS <b>${fsLeft}</b></span>` : ''}<span>JACKPOT <b>${fmt(bank.jackpot)}</b></span></div>
    </div>
    <div class="lounge-control-panel"><p id="lounge-status-line">${lastResult || 'Choose a bet and spin. Fictional credits only.'}</p>
      <div class="lounge-buttons">${button('bet-down', 'BET −', busy || !!fsLeft)}${button('lines', `LINES ${fsLeft ? bank.freeSpins.lines : lines}`, busy || !!fsLeft)}${button('spin', busy ? 'SPINNING...' : fsLeft ? `FREE SPIN (${fsLeft})` : 'SPIN', busy || (!fsLeft && bank.credits < bet))}${button('bet-up', 'BET +', busy || !!fsLeft)}</div>
      ${bank.credits < 5 ? button('refill', 'REFILL FREE CREDITS') : ''}
    </div>
    <div class="lounge-rules">${rules(s)}</div>
  </section>`;
}
function animateSlot(station, state) {
  const slots = [...document.querySelectorAll('.lounge-reel')];
  const paint = now => {
    if (active?.displayState !== state) return;
    let moving = false;
    for (const [i, slot] of slots.entries()) {
      const reel = reelFrame(station, state, i, now);
      const film = slot.firstElementChild;
      if (slot.dataset.symbol !== reel.current || !slot.dataset.started) {
        slot.dataset.started = '1';
        slot.dataset.symbol = reel.current;
        film.innerHTML = [reel.before2, reel.before, reel.current, reel.after, reel.after2].map(symbol =>
          `<div class="reel-cell">${symbolTile(symbol)}</div>`).join('');
        film.classList.add('rolling');
      }
      // Five cells, three visible: shift by one cell (20% of the film) plus the sub-cell motion.
      film.style.setProperty('--roll', `${-(1 + reel.movement) * 20}%`);
      if (!reel.stopped) moving = true;
      else if (!slot.classList.contains('stopped')) {
        slot.classList.add('stopped');
        Audio.sfx('tick', { vol: .36 });
      }
    }
    if (moving) requestAnimationFrame(paint);
  };
  paint(performance.now());
}

function presentSpin(station, reels, manual) {
  const state = {
    reels, manual, spinning: true, win: 0, started: performance.now(),
    from: spinState.get(station.id)?.reels || station.symbols.slice(0, station.reels),
    stopAt: reels.map((_, index) => (manual ? 560 : 440) + index * (manual ? 165 : 95)),
  };
  spinState.set(station.id, state);
  active.displayState = state;
  slotView();
  animateSlot(station, state);
  return state.stopAt.at(-1) + 100;
}
function rules(s) {
  const n = s.reels, opts = lineOptions(n).join(', ');
  const extra = ` Choose ${opts} lines; the total bet is split evenly across the active lines and each line pays left to right from reel 1. Bonus rounds and the jackpot are judged on the centre line.${n === 5 && s.symbols.includes('WILD') && s.bonus !== 'haunted' ? ` WILD on the centre row of reels 2, 3 and 4 awards ${FREE_SPIN_AWARD} free spins at the same bet and lines.` : ''} Fictional credits only: no cash value, no purchases, no prizes.`;
  return baseRules(s) + extra;
}
function baseRules(s) {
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
function settle(s, reels, wager, free = false, lineCount = 1) {
  if (bank.pendingSpin?.id !== s.id) return;
  const { result, paid } = creditResult(s, reels, wager, lineCount, free);
  lastHits = result.hits;
  Audio.sfx(paid ? (paid >= wager * 10 ? 'levelup' : 'coin') : 'tick', { vol: paid ? .6 : .3 });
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
  const freeNote = result.freeSpinsAwarded ? ` · ${FREE_SPIN_AWARD} FREE SPINS AWARDED` : free ? ` · FREE SPIN${bank.freeSpins?.id === s.id ? ` · ${bank.freeSpins.left} LEFT` : ' · FEATURE COMPLETE'}` : '';
  if (result.freeSpinsAwarded) { celebrate(`${s.title} · ${FREE_SPIN_AWARD} FREE SPINS!`, s.id); Audio.sfx('power'); }
  if (result.bonus) { bonusView(result.bonus); Audio.sfx('power'); }
  else { status(`${result.label}${paid ? ' · paid ' + fmt(paid) : ''}${freeNote}`); slotView(); }
}
function hauntedFreeSpins(s, count) {
  if (count <= 0) { busy = false; pendingBonus = null; status('Haunted bonus complete.'); slotView(); return; }
  busy = true;
  const reels = Array.from({ length: s.reels }, () => pick(s.symbols));
  const duration = presentSpin(s, reels, false);
  timer = setTimeout(() => {
    const result = resultFor(s, reels, bet, lines);
    lastHits = result.hits;
    const paid = result.win + (reels.filter(r => r === 'GHOST').length >= 2 ? bet * 2 : 0);
    const credited = credit(paid); save(); meters();
    lastWinAmount = credited;
    const stop = { reels, spinning: false, win: credited }; spinState.set(s.id, stop); active.displayState = stop;
    Audio.sfx(credited ? 'cheer' : 'tick');
    if (credited) celebrate('HAUNTED FREE SPIN · +' + fmt(credited));
    status(`Haunted free spin ${4 - count}/3 · +${fmt(credited)}`);
    slotView(); timer = setTimeout(() => hauntedFreeSpins(s, count - 1), 650);
  }, duration);
}
function spin() {
  if (!active || busy || active.kind !== 'slot') return;
  if (bank.freeSpins?.id !== active.station.id && bank.credits < bet) return;
  const s = active.station; busy = true; pendingBonus = null; lastWinAmount = 0; lastHits = [];
  const fs = bank.freeSpins?.id === s.id ? bank.freeSpins : null;
  const wager = fs ? fs.wager : bet, lineCount = fs ? fs.lines : lines;
  const reels = Array.from({ length: s.reels }, () => pick(s.symbols));
  const previousJackpot = bank.jackpot, previousFree = fs ? { ...fs } : null;
  if (fs) { fs.left -= 1; if (fs.left <= 0) bank.freeSpins = null; }
  else {
    bank.credits -= wager;
    bank.jackpot = Math.min(MAX_CREDITS, bank.jackpot + Math.max(1, Math.floor(wager * .08)));
  }
  bank.pendingSpin = { id: s.id, reels, wager, lines: lineCount, ...(fs ? { free: true } : {}) };
  if (!save()) {
    if (!fs) bank.credits += wager;
    bank.jackpot = previousJackpot; bank.pendingSpin = null; bank.freeSpins = previousFree;
    busy = false;
    status('Credits could not be saved. The wager was returned.');
    slotView();
    return;
  }
  meters();
  status('Reels spinning...');
  const duration = presentSpin(s, reels, true);
  Audio.sfx(SLOT_SFX[active.station.id] || 'start');
  timer = setTimeout(() => settle(s, reels, wager, !!fs, lineCount), duration);
}

const salon = createSalonGame({
  get bank() { return bank; },
  take(id, wager, round) {
    if (bank.pendingSpin || bank.credits < wager) return false;
    bank.credits -= wager;
    bank.pendingSpin = { id, salon: true, wager, win: round.win };
    if (!save()) { bank.credits += wager; bank.pendingSpin = null; return false; }
    lastWinAmount = 0; meters();
    return true;
  },
  settle(round) {
    if (bank.pendingSpin?.id !== round.id || !bank.pendingSpin.salon) return { paid: 0 };
    const paid = credit(round.win);
    bank.pendingSpin = null;
    save(); meters();
    lastWinAmount = paid;
    return { paid };
  },
  celebrate: text => celebrate(text),
});

let lastRoulette = null;
let rouletteCanvas, roulettePreview, wheelPose;
const rouletteChips = [];
const rouletteWager = bets => bets.reduce((total, [, chips]) => total + chips, 0);

function settleRoulette() {
  const pending = bank.pendingRoulette;
  if (!pending) return null;
  const balance = bank.credits;
  const paid = credit(pending.bets.reduce((total, [choice, chips]) => {
    return total + chips * rouletteReturn(choice, pending.number);
  }, 0));
  bank.pendingRoulette = null;
  if (!save()) {
    bank.credits = balance;
    bank.pendingRoulette = pending;
    return null;
  }
  return { number: pending.number, paid, bets: pending.bets };
}

function recoverRoulette() {
  const pending = bank.pendingRoulette;
  if (!pending) return;
  const valid = POCKETS.includes(pending.number) && Array.isArray(pending.bets) && pending.bets.length
    && pending.bets.every(pair => Array.isArray(pair) && pair.length === 2 && validRouletteBet(pair[0])
      && Number.isSafeInteger(pair[1]) && pair[1] > 0)
    && rouletteWager(pending.bets) <= MAX_CREDITS;
  if (valid) {
    lastRoulette = settleRoulette();
    wheelPose = rouletteMotion({ number: pending.number, rotor: 0, ball: 0, started: 0 }, SPIN_MS);
  } else {
    bank.pendingRoulette = null;
    save();
  }
}
recoverRoulette();

function rouletteResult(result) {
  return `Ball landed on ${result.number} ${pocketColor(result.number).toUpperCase()} · ${result.paid ? 'RETURN ' + fmt(result.paid) + ' CREDITS' : 'NO WIN'}`;
}

function rouletteView() {
  const focus = document.activeElement?.dataset.a;
  const awaiting = !!bank.pendingRoulette;
  const total = rouletteWager(rouletteChips);
  const settled = !busy && !awaiting && !total ? lastRoulette : null;
  const chipBets = new Map(settled?.bets || rouletteChips);
  const locked = busy || awaiting;
  const layoutScroll = $('.roulette-layout-scroll')?.scrollLeft || 0;
  const cell = (id, label, classes = '', style = '') => {
    const staked = chipBets.get(id);
    const winning = settled && (String(settled.number) === id || (settled.bets.some(([choice]) => choice === id) && rouletteReturn(id, settled.number)));
    const name = /^\d+$/.test(id) ? `${label} ${pocketColor(Number(id))}` : label;
    return `<button class="roulette-cell ${classes} ${winning ? 'winning' : ''}" style="${style}" data-a="chip-${id}"
      aria-label="${name}${staked ? ', ' + fmt(staked) + ' credits placed' : ''}" ${locked ? 'disabled' : ''}>
      ${label}${staked ? `<span class="roulette-chip" aria-hidden="true">${fmt(staked)}</span>` : ''}</button>`;
  };
  $('#lounge-game-content').innerHTML = `<section class="lounge-roulette">
    <div class="roulette-view">
      <div class="roulette-wheel-slot"></div>
      <p id="lounge-status-line" data-pocket="${settled?.number ?? ''}" role="status">${lastResult || (settled ? rouletteResult(settled) : 'Select a chip value and place your bets.')}</p>
    </div>
    <div class="roulette-console">
      <p class="roulette-guide">Single-zero roulette · Practice credits<br><span>Choose a chip, then tap a betting area. Press Spin to place all chips.</span></p>
      <div class="roulette-layout-scroll" role="group" aria-label="Roulette betting layout" tabindex="0"><div class="roulette-layout">
        ${cell('0', '0', 'green zero')}
        ${Array.from({ length: 36 }, (_, i) => {
          const n = i + 1;
          return cell(String(n), n, pocketColor(n), `grid-area:${3 - i % 3}/${2 + Math.floor(i / 3)}`);
        }).join('')}
        ${COLUMNS.map(([id, name], i) => cell(id, '2:1', 'column', `grid-area:${3 - i}/14`).replace('aria-label="2:1', `aria-label="${name}, pays 2 to 1`)).join('')}
        ${DOZENS.map(([id, name], i) => cell(id, name, 'dozen', `grid-area:4/${2 + i * 4}/5/span 4`)).join('')}
        ${EVEN_MONEY.map(([id, name], i) => cell(id, name, id, `grid-area:5/${2 + i * 2}/6/span 2`)).join('')}
      </div></div>
      <div class="roulette-wagers"><span>Balance <b>${fmt(bank.credits)}</b></span><span>On layout <b>${fmt(total)}</b></span></div>
      <div class="roulette-denominations" role="group" aria-label="Chip value">
        ${BETS.map(amount => `<button data-a="denom-${amount}" aria-pressed="${bet === amount}" ${locked ? 'disabled' : ''}>${amount}</button>`).join('')}
      </div>
      <div class="lounge-buttons roulette-actions">
        ${button('clear-chips', 'Clear', locked || !total)}
        ${awaiting && !busy ? button('retry-roulette', 'Settle round') : button('spin-roulette', busy ? 'Spinning…' : 'Spin', locked || !total)}
        ${bank.credits < 5 && !locked ? button('refill', 'Free credits') : ''}
      </div>
      <p class="roulette-pays">Single number 35:1 · Dozens and columns 2:1 · Outside even-money bets 1:1. Winning chips are returned with their payout. Zero wins on a straight zero bet.</p>
    </div></section>`;
  $('.roulette-layout-scroll').scrollLeft = layoutScroll;
  if (!rouletteCanvas) {
    rouletteCanvas = document.createElement('canvas');
    rouletteCanvas.setAttribute('role', 'img');
    rouletteCanvas.setAttribute('aria-label', 'Three-dimensional single-zero roulette wheel');
    roulettePreview = focusRoulette(active.roulette, rouletteCanvas);
  }
  if (roulettePreview) {
    $('.roulette-wheel-slot').append(rouletteCanvas);
    roulettePreview.draw();
  }
  if (focus) $('button[data-a="' + focus + '"]')?.focus({ preventScroll: true });
}

function addRouletteChip(choice) {
  if (busy || bank.pendingRoulette || !validRouletteBet(choice)) return;
  if (rouletteWager(rouletteChips) + bet > bank.credits) {
    status('Choose a smaller chip or clear the layout.');
    return;
  }
  const placed = rouletteChips.find(pair => pair[0] === choice);
  if (placed) placed[1] += bet;
  else rouletteChips.push([choice, bet]);
  lastResult = '';
  Audio.sfx('select');
  rouletteView();
}

function finishRoulette() {
  busy = false;
  const result = settleRoulette();
  if (result) {
    rouletteChips.length = 0;
    lastRoulette = result;
    lastWinAmount = result.paid;
    lastResult = rouletteResult(result);
    Audio.sfx(lastWinAmount ? 'cheer' : 'tick');
  } else {
    lastResult = 'The round is recorded. Select Settle round to retry saving the payout.';
  }
  meters();
  rouletteView();
}

function spinRoulette() {
  const total = rouletteWager(rouletteChips);
  if (busy || bank.pendingRoulette || !total || total > bank.credits) return;
  const number = pick(POCKETS);
  bank.credits -= total;
  bank.pendingRoulette = { number, bets: rouletteChips.map(pair => [...pair]) };
  if (!save()) {
    bank.credits += total;
    bank.pendingRoulette = null;
    status('Credits could not be saved. The wager was returned.');
    return;
  }
  busy = true;
  lastResult = 'No more bets · Wheel spinning';
  lastWinAmount = 0;
  meters();
  rouletteView();
  Audio.sfx(SLOT_SFX[active.station.id] || 'start');
  const spin = { number, started: performance.now(), rotor: wheelPose?.rotor || 0, ball: wheelPose?.angle || 0 };
  const animate = now => {
    wheelPose = rouletteMotion(spin, now);
    active.roulette.apply(wheelPose);
    roulettePreview?.draw();
    if (now < spin.started + SPIN_MS) requestAnimationFrame(animate);
    else finishRoulette();
  };
  requestAnimationFrame(animate);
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
const SPECIAL_KINDS = ['holdem', 'craps', 'starfall'];
const isSpecial = item => SPECIAL_KINDS.includes(item?.kind);
const special = createSpecialtyGame({
  get bank() { return bank; },
  // Apply one change to the bank and save it; if the save fails the bank is restored unchanged.
  transact(change) {
    const before = JSON.stringify(bank);
    change(bank, credit);
    if (save()) { meters(); return true; }
    Object.assign(bank, JSON.parse(before));
    meters();
    return false;
  },
  hide(amount) { hiddenWin = Math.max(0, amount | 0); meters(); },
  shownCredits,
  meters,
  celebrate: text => celebrate(text),
});
function render() {
  if (!active) return;
  if (isSpecial(active)) { $('#lounge-game-title').textContent = active.station.title; special.render(); return; }
  $('#lounge-game-title').textContent = active.station.title;
  if (active.kind === 'slot') { if (pendingBonus) bonusView(pendingBonus); else slotView(); }
  else if (active.kind === 'grand-slot') salon.render();
  else if (active.kind === 'roulette') rouletteView();
  else $('#lounge-game-content').innerHTML = `<div class="lounge-table-wrap"><iframe title="${active.station.title}" src="lounge/table.html?game=${active.kind}&credits=${bank.credits}"></iframe><p>Practice Credits synced with Lounge HUD · Local fictional chips only.</p></div>`;
}
export const LoungeGames = {
  get bank() { return { ...bank }; },
  get busy() { return busy || salon.busy || special.busy; },
  enter(item) {
    active = item; lastResult = ''; bet = item.station.bet || 25; lastWinAmount = 0; lastHits = [];
    if (item.kind === 'slot') lines = lineOptions(item.station.reels).at(-1);
    const earned = bank.earnedBonuses[item.station.id];
    pendingBonus = earned?.type ?? null;
    if (item.roulette) item.roulette.apply(wheelPose);
    if (item.kind === 'grand-slot') { salon.enter(item); meters(); return; }
    if (isSpecial(item)) { special.enter(item); meters(); return; }
    render(); meters();
  },
  leave() {
    const content = $('#lounge-game-content');
    if (active?.kind === 'grand-slot' && !salon.leave()) return false;
    if (isSpecial(active) && !special.leave()) return false;
    if (busy || content.querySelector('iframe')?.contentDocument?.querySelector('.sic-die.rolling')) return false;
    if (active?.roulette) {
      roulettePreview?.dispose();
      roulettePreview = rouletteCanvas = null;
      rouletteChips.length = 0;
    }
    active = null; content.replaceChildren(); return true;
  },
  syncCredits(credits) {
    if (!Number.isFinite(credits)) return;
    bank.credits = Math.min(MAX_CREDITS, Math.max(0, Math.floor(credits)));
    save(); meters();
  },
  click(action) {
    if (!active || !action) return;
    if (active.kind === 'grand-slot' && action !== 'refill') { salon.click(action); return; }
    if (isSpecial(active) && action !== 'refill') { special.click(action); return; }
    if (action === 'bet-down' && !busy) { bet = BETS[Math.max(0, BETS.indexOf(bet) - 1)]; Audio.sfx('select'); render(); }
    else if (action === 'bet-up' && !busy) { bet = BETS[Math.min(BETS.length - 1, BETS.indexOf(bet) + 1)]; Audio.sfx('select'); render(); }
    else if (action === 'spin') spin();
    else if (action === 'lines' && !busy && active.kind === 'slot' && bank.freeSpins?.id !== active.station.id) {
      const opts = lineOptions(active.station.reels); lines = opts[(opts.indexOf(lines) + 1) % opts.length]; Audio.sfx('select'); render();
    }
    else if (active.kind === 'roulette' && action.startsWith('chip-')) addRouletteChip(action.slice(5));
    else if (active.kind === 'roulette' && action === 'spin-roulette') spinRoulette();
    else if (active.kind === 'roulette' && action === 'retry-roulette' && !busy && bank.pendingRoulette) finishRoulette();
    else if (active.kind === 'roulette' && action === 'clear-chips' && !busy && !bank.pendingRoulette) {
      rouletteChips.length = 0; lastResult = ''; rouletteView();
    }
    else if (active.kind === 'roulette' && action.startsWith('denom-') && !busy && !bank.pendingRoulette) {
      const amount = Number(action.slice(6));
      if (BETS.includes(amount)) { bet = amount; rouletteView(); }
    }
    else if (action.startsWith('bonus-') && pendingBonus) chooseBonus(Number(action.slice(6)));
    else if (action === 'refill') refill();
  },
  meters,
  qa() { return { active: active?.station.id || null, busy: busy || salon.busy || special.busy, salon: salon.qa(), special: special.qa(), shownCredits: shownCredits(), bet, bank: { ...bank }, reels: active?.displayState?.reels || null, bonus: pendingBonus, lastWin: lastWinAmount, lastResult, lines, hits: lastHits, freeSpins: bank.freeSpins ? { ...bank.freeSpins } : null,
    roulette: active?.roulette ? { outcome: lastRoulette?.number, wheel: wheelPose, stake: rouletteWager(rouletteChips) } : null }; },
};

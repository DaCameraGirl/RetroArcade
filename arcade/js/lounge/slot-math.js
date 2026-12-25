// Payout model for the classic slot cabinets (fictional credits only).
//
// Every machine draws its centre stops from weighted reels and pays from a
// per-symbol paytable. The weights and pays below are tuned so the long-run
// return to player, counting line wins, pick bonuses, free spins and the
// shared virtual jackpot, sits between 92% and 97% on every machine.
// tests/classic-slot-math-rules.mjs enumerates every outcome exactly and also
// runs a large seeded simulation to confirm it.

export const JACKPOT_SEED = 5000;
export const JACKPOT_CONTRIBUTION = 0.01;

// 3-reel machines: [symbol, weight] per reel.
const WEIGHTS_3 = {
  fruit: { CHERRY: 5, LEMON: 7, PLUM: 7, BELL: 5, SEVEN: 1 },
  neon: { SEVEN: 1, BAR: 7, STAR: 3, BOLT: 7, DIAMOND: 6 },
};

// 5-reel machines: symbols[0] is the scatter, symbols[5] is WILD and the
// four in between run from premium to low.
const W5 = [2, 3, 4, 5, 6, 1];
const PAY5 = [
  // pays for 3, 4 and 5 in a row from reel 1
  [17, 55, 220],  // scatter as a line symbol
  [11, 33, 120],  // premium
  [9, 22, 65],
  [5, 13, 40],
  [3, 8, 20],    // low
  [17, 55, 220],  // five WILDs
];

export function reelWeights(station) {
  if (station.reels === 3) return station.symbols.map(sym => WEIGHTS_3[station.id]?.[sym] ?? 4);
  return station.symbols.map((_, i) => W5[i] ?? 3);
}

export function drawReel(station, rand = Math.random) {
  const w = reelWeights(station), total = w.reduce((a, b) => a + b, 0);
  let r = rand() * total;
  for (let i = 0; i < w.length; i++) { r -= w[i]; if (r < 0) return station.symbols[i]; }
  return station.symbols[w.length - 1];
}
export const drawReels = (station, rand = Math.random) => Array.from({ length: station.reels }, () => drawReel(station, rand));
// Every cell of the 3-row window is an independent weighted draw, so each
// payline has the same return and the line count only changes volatility.
export const drawGrid = (station, rand = Math.random) => Array.from({ length: station.reels }, () => [drawReel(station, rand), drawReel(station, rand), drawReel(station, rand)]);

export function payFor(station, symbol, run) {
  const i = station.symbols.indexOf(symbol);
  const row = PAY5[i] || PAY5[4];
  return run >= 5 ? row[2] : run === 4 ? row[1] : run === 3 ? row[0] : 0;
}
export const paytable = station => station.reels === 3 ? null
  : station.symbols.map((symbol, i) => ({ symbol, pays: PAY5[i] }));

// The machine's single-line rule, applied to the symbols on one payline.
export function lineResult(s, reels, wager) {
  const n = reels.length;
  if (s.id === 'fruit') {
    const triple = reels.every(r => r === reels[0]);
    if (triple && reels[0] === 'SEVEN') return { win: wager * 60, label: 'TRIPLE SEVEN', jackpot: true };
    if (triple) return { win: wager * (reels[0] === 'BELL' ? 18 : 9), label: 'THREE ' + reels[0], bonus: reels[0] === 'CHERRY' ? 'fruit-pick' : null };
    if (reels[0] === 'CHERRY' && reels[1] === 'CHERRY') return { win: wager * 3, label: 'CHERRY PAIR' };
    if (reels[0] === 'CHERRY') return { win: wager * 1, label: 'CHERRY' };
    return { win: 0, label: 'No fruit line' };
  }
  if (s.id === 'neon') {
    if (reels.every(r => r === 'SEVEN')) return { win: wager * 80, label: 'NEON 777', jackpot: true };
    if (reels.every(r => r === reels[0])) return { win: wager * (reels[0] === 'DIAMOND' ? 16 : 10), label: 'TRIPLE ' + reels[0], bonus: reels[0] === 'STAR' ? 'sevens' : null };
    if (reels.filter(r => r === 'SEVEN').length === 2) return { win: wager * 6, label: 'DOUBLE SEVEN' };
    if (reels.filter(r => r === 'STAR').length === 2) return { win: wager * 2, label: 'STAR PAIR' };
    return { win: 0, label: 'No neon line' };
  }
  const target = reels.find(symbol => symbol !== 'WILD') || 'WILD';
  let run = 1;
  for (let i = 1; i < n; i++) {
    if (reels[i] === target || reels[i] === 'WILD') run++;
    else break;
  }
  const base = payFor(s, target, run);
  const scatter = reels.filter(symbol => symbol === s.scatter).length;
  const bonus = scatter >= 3 ? s.bonus : null;
  const jackpot = reels.every(symbol => symbol === s.scatter);
  return { win: base * wager, label: base ? `${run} ${target} IN A ROW` : 'No line win', bonus, jackpot };
}

// Pick bonuses hide their prizes behind the choices, so the expected prize is
// the average award (times the line-independent wager).
export const bonusValue = awards => awards.reduce((a, b) => a + b, 0) / awards.length;
export function shuffledAwards(awards, rand = Math.random) {
  const a = awards.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

// Pick-bonus themes: prizes are multiples of the triggering wager.
export const bonusThemes = {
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

// Midnight Manor's haunted feature: free spins at the triggering bet.
export const HAUNTED_SPINS = 10;

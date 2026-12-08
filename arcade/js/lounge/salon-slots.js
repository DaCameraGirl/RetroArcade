// Grand Salon slot collection: rules and outcome generation (no DOM, no three.js).
// Three 5×3 video slots that differ in how they pay, not just in colour:
//   aurora   – 243 ways, winning symbols shatter and cascade with a rising multiplier.
//   lantern  – 20 fixed lines; 6+ lantern coins start Hold & Spin (3 respins, reset on a new lantern).
//   carousel – 10 fixed lines; wilds on reels 2–4 expand to the full reel; 3 tickets spin the prize wheel.
// A whole round (cascades, respins, wheel stop) is decided when the wager is taken,
// so the presentation only replays it and a reload can settle it exactly once.
// Practice credits only: there is no real-money wagering anywhere in RetroArcade.

export const ROWS = 3;
export const COLS = 5;
export const WILD = 'WILD';
export const MAX_WIN_X = 2500;

export const LINES = [
  [1, 1, 1, 1, 1], [0, 0, 0, 0, 0], [2, 2, 2, 2, 2], [0, 1, 2, 1, 0], [2, 1, 0, 1, 2],
  [0, 0, 1, 2, 2], [2, 2, 1, 0, 0], [1, 0, 0, 0, 1], [1, 2, 2, 2, 1], [1, 0, 1, 2, 1],
  [1, 2, 1, 0, 1], [0, 1, 0, 1, 0], [2, 1, 2, 1, 2], [0, 1, 1, 1, 0], [2, 1, 1, 1, 2],
  [1, 1, 0, 1, 1], [1, 1, 2, 1, 1], [0, 2, 0, 2, 0], [2, 0, 2, 0, 2], [0, 2, 2, 2, 0],
];

export const CASCADE_LADDER = [1, 2, 3, 5, 8];
export const LANTERN_VALUES = [
  { x: .5, w: 30 }, { x: 1, w: 28 }, { x: 2, w: 18 }, { x: 3, w: 10 }, { x: 5, w: 7 },
  { x: 10, w: 4, label: 'MINI' }, { x: 25, w: 1.6, label: 'MINOR' }, { x: 100, w: .25, label: 'MAJOR' },
];
export const LANTERN_GRAND_X = 500;
export const WHEEL = [
  { x: 10, w: 15 }, { x: 25, w: 9 }, { x: 15, w: 14 }, { x: 50, w: 5 }, { x: 12, w: 15 }, { x: 100, w: 1.5 },
  { x: 20, w: 12 }, { x: 30, w: 7 }, { x: 15, w: 14 }, { x: 250, w: .4 }, { x: 20, w: 12 }, { x: 40, w: 6 },
];

// Pays: [3, 4, 5 of a kind]. Ways pays are coins per way at a 25-coin bet; line pays are line-bet multiples.
export const MACHINES = {
  aurora: {
    id: 'aurora', title: 'AURORA CASCADE', mechanic: 'ways', a: '#7df2d0', b: '#a48cff', bet: 25,
    tagline: '243 ways · Cascading wins · Multiplier ×1 → ×8',
    pays: { NORTHSTAR: [3.2, 10, 32], PRISM: [2.4, 6.5, 20], MOONSTONE: [1.6, 5, 13], SNOWFLAKE: [1, 2.6, 8], TOURMALINE: [.8, 2, 6.5], CRESCENT: [.65, 1.6, 5] },
    weights: [
      { NORTHSTAR: 3, PRISM: 4, MOONSTONE: 5, SNOWFLAKE: 7, TOURMALINE: 8, CRESCENT: 9 },
      { NORTHSTAR: 3, PRISM: 4, MOONSTONE: 5, SNOWFLAKE: 7, TOURMALINE: 8, CRESCENT: 9, WILD: 2 },
      { NORTHSTAR: 3, PRISM: 4, MOONSTONE: 5, SNOWFLAKE: 7, TOURMALINE: 8, CRESCENT: 9, WILD: 2 },
      { NORTHSTAR: 3, PRISM: 4, MOONSTONE: 5, SNOWFLAKE: 7, TOURMALINE: 8, CRESCENT: 9, WILD: 2 },
      { NORTHSTAR: 3, PRISM: 4, MOONSTONE: 5, SNOWFLAKE: 7, TOURMALINE: 8, CRESCENT: 9 },
    ],
  },
  lantern: {
    id: 'lantern', title: 'LANTERN FESTIVAL', mechanic: 'lines', lines: 20, coin: 'LANTERN', a: '#ff6b5a', b: '#ffd27a', bet: 20,
    tagline: '20 lines · 6+ lanterns start Hold & Spin · Fill all 15 for the Grand',
    pays: { WILD: [14, 70, 280], KOI: [14, 56, 220], LOTUS: [11, 42, 140], FAN: [8.5, 28, 84], JADE: [5.5, 17, 56], BLOSSOM: [4.2, 14, 42] },
    weights: [
      { KOI: 6, LOTUS: 8, FAN: 12, JADE: 16, BLOSSOM: 18, LANTERN: 11 },
      { KOI: 6, LOTUS: 8, FAN: 12, JADE: 16, BLOSSOM: 18, LANTERN: 11, WILD: 4 },
      { KOI: 6, LOTUS: 8, FAN: 12, JADE: 16, BLOSSOM: 18, LANTERN: 11, WILD: 4 },
      { KOI: 6, LOTUS: 8, FAN: 12, JADE: 16, BLOSSOM: 18, LANTERN: 11, WILD: 4 },
      { KOI: 6, LOTUS: 8, FAN: 12, JADE: 16, BLOSSOM: 18, LANTERN: 11 },
    ],
    respinChance: .055,
  },
  carousel: {
    id: 'carousel', title: 'LUCKY CAROUSEL', mechanic: 'lines', lines: 10, scatter: 'TICKET', a: '#ff8fc8', b: '#ffe08a', bet: 20,
    tagline: '10 lines · Expanding wilds · 3 tickets spin the prize wheel',
    pays: { HORSESHOE: [10, 30, 98], CLOVER: [7.6, 20, 63], BALLOON: [5, 15, 40], CHIME: [3.8, 10, 25], RIBBON: [2.5, 7.6, 20] },
    weights: [
      { HORSESHOE: 3, CLOVER: 4, BALLOON: 6, CHIME: 8, RIBBON: 10, TICKET: 3 },
      { HORSESHOE: 3, CLOVER: 4, BALLOON: 6, CHIME: 8, RIBBON: 10, WILD: 1 },
      { HORSESHOE: 3, CLOVER: 4, BALLOON: 6, CHIME: 8, RIBBON: 10, WILD: 1, TICKET: 3 },
      { HORSESHOE: 3, CLOVER: 4, BALLOON: 6, CHIME: 8, RIBBON: 10, WILD: 1 },
      { HORSESHOE: 3, CLOVER: 4, BALLOON: 6, CHIME: 8, RIBBON: 10, TICKET: 3 },
    ],
  },
};

// Seeded shuffle so each machine's reel strips are fixed across sessions.
function seeded(seed) { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
function buildStrip(weights, seed) {
  const strip = [];
  for (const [symbol, count] of Object.entries(weights)) for (let i = 0; i < count; i++) strip.push(symbol);
  const r = seeded(seed);
  for (let i = strip.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [strip[i], strip[j]] = [strip[j], strip[i]]; }
  // Avoid long stacks of one symbol in a row on the strip.
  for (let i = 2; i < strip.length; i++) {
    if (strip[i] === strip[i - 1] && strip[i] === strip[i - 2]) {
      const k = strip.findIndex((s, j) => j > i && s !== strip[i]);
      if (k > 0) [strip[i], strip[k]] = [strip[k], strip[i]];
    }
  }
  return strip;
}
for (const [index, machine] of Object.values(MACHINES).entries()) {
  machine.strips = machine.weights.map((w, reel) => buildStrip(w, 9173 + index * 101 + reel * 7));
  machine.symbols = [...new Set(machine.weights.flatMap(w => Object.keys(w)))];
}

const pickWeighted = (table, rng) => {
  const total = table.reduce((a, t) => a + t.w, 0);
  let roll = rng() * total;
  for (const t of table) if ((roll -= t.w) < 0) return t;
  return table.at(-1);
};
const cell = (reel, row) => reel * ROWS + row;

export function windowAt(machine, stops) {
  return stops.map((stop, reel) => {
    const strip = machine.strips[reel];
    return Array.from({ length: ROWS }, (_, row) => strip[(stop + row) % strip.length]);
  });
}

// ---- Evaluation ---------------------------------------------------------------
export function evaluateWays(machine, grid, bet) {
  const unit = bet / 25;
  const wins = [];
  for (const [symbol, pays] of Object.entries(machine.pays)) {
    let ways = 1, k = 0;
    const cells = [];
    for (let reel = 0; reel < COLS; reel++) {
      const hits = grid[reel].map((s, row) => (s === symbol || s === WILD ? row : -1)).filter(row => row >= 0);
      if (!hits.length) break;
      ways *= hits.length; k++;
      for (const row of hits) cells.push(cell(reel, row));
    }
    if (k >= 3) wins.push({ symbol, count: k, ways, amount: pays[k - 3] * ways * unit, cells });
  }
  return wins;
}

function lineRun(line, grid, pays) {
  const symbols = line.map((row, reel) => grid[reel][row]);
  let wilds = 0;
  while (wilds < COLS && symbols[wilds] === WILD) wilds++;
  const target = symbols.find(s => s !== WILD);
  let run = 0;
  if (target && pays[target]) while (run < COLS && (symbols[run] === target || symbols[run] === WILD)) run++;
  const targetPay = run >= 3 ? pays[target][run - 3] : 0;
  const wildPay = wilds >= 3 && pays[WILD] ? pays[WILD][wilds - 3] : 0;
  if (!targetPay && !wildPay) return null;
  return wildPay > targetPay ? { symbol: WILD, count: wilds, pay: wildPay } : { symbol: target, count: run, pay: targetPay };
}

export function evaluateLines(machine, grid, bet) {
  const lineBet = bet / machine.lines;
  const wins = [];
  LINES.slice(0, machine.lines).forEach((line, index) => {
    const hit = lineRun(line, grid, machine.pays);
    if (hit) wins.push({ line: index, symbol: hit.symbol, count: hit.count, amount: hit.pay * lineBet,
      cells: line.slice(0, hit.count).map((row, reel) => cell(reel, row)) });
  });
  return wins;
}

const sum = wins => wins.reduce((a, w) => a + w.amount, 0);

// ---- Rounds -------------------------------------------------------------------
function auroraRound(machine, grid, bet, rng) {
  const steps = [];
  let current = grid.map(r => [...r]);
  for (let i = 0; i < 24; i++) {
    const wins = evaluateWays(machine, current, bet);
    const multiplier = CASCADE_LADDER[Math.min(i, CASCADE_LADDER.length - 1)];
    const stepWin = sum(wins) * multiplier;
    steps.push({ grid: current.map(r => [...r]), wins, multiplier, win: stepWin });
    if (!wins.length) break;
    const cleared = new Set(wins.flatMap(w => w.cells));
    const next = current.map((column, reel) => {
      const kept = column.filter((_, row) => !cleared.has(cell(reel, row)));
      const strip = machine.strips[reel];
      const fresh = Array.from({ length: ROWS - kept.length }, () => strip[Math.floor(rng() * strip.length)]);
      return [...fresh, ...kept];
    });
    // Each refilled cell remembers how far it fell so the presentation can drop it in.
    steps.at(-1).falls = current.map((column, reel) => {
      const removedBelow = row => column.slice(row + 1).filter((_, j) => cleared.has(cell(reel, row + 1 + j))).length;
      const keptRows = column.map((_, row) => row).filter(row => !cleared.has(cell(reel, row)));
      const freshCount = ROWS - keptRows.length;
      const drop = Array(ROWS).fill(0);
      keptRows.forEach(row => { drop[row + removedBelow(row)] = removedBelow(row); });
      for (let row = 0; row < freshCount; row++) drop[row] = freshCount;
      return drop;
    });
    current = next;
  }
  return { steps, win: steps.reduce((a, s) => a + s.win, 0), feature: steps.length > 2 ? 'cascade' : null };
}

function lanternRound(machine, grid, bet, rng) {
  const values = Array(COLS * ROWS).fill(null);
  grid.forEach((column, reel) => column.forEach((s, row) => {
    if (s === machine.coin) values[cell(reel, row)] = pickWeighted(LANTERN_VALUES, rng);
  }));
  const wins = evaluateLines(machine, grid, bet);
  const base = sum(wins);
  const coins = values.filter(Boolean).length;
  if (coins < 6) return { steps: [{ grid, wins, win: base, values }], win: base, feature: null };
  const hold = [];
  let held = values.map(v => v && { ...v }), respins = 3;
  while (respins > 0 && held.some(v => !v)) {
    const landed = [];
    held = held.map((v, i) => {
      if (v) return v;
      if (rng() < machine.respinChance) { landed.push(i); return pickWeighted(LANTERN_VALUES, rng); }
      return null;
    });
    respins = landed.length ? 3 : respins - 1;
    hold.push({ values: held.map(v => v && { ...v }), landed, respins });
  }
  const grand = held.every(Boolean);
  const holdWin = (held.reduce((a, v) => a + (v ? v.x : 0), 0) + (grand ? LANTERN_GRAND_X : 0)) * bet;
  return { steps: [{ grid, wins, win: base, values }], hold, grand, holdWin, win: base + holdWin, feature: 'hold' };
}

function carouselRound(machine, grid, bet, rng) {
  // A wild covers its reel except a ticket, which stays visible and keeps counting.
  const expanded = grid.map(column => (column.includes(WILD) ? column.map(s => (s === machine.scatter ? s : WILD)) : [...column]));
  const wildReels = grid.map((column, reel) => (column.includes(WILD) ? reel : -1)).filter(r => r >= 0);
  const wins = evaluateLines(machine, expanded, bet);
  const tickets = grid.flat().filter(s => s === machine.scatter).length;
  const base = sum(wins);
  if (tickets < 3) return { steps: [{ grid, expanded, wildReels, wins, win: base }], win: base, feature: wildReels.length ? 'expand' : null };
  const segment = WHEEL.indexOf(pickWeighted(WHEEL, rng));
  const wheelWin = WHEEL[segment].x * bet;
  return { steps: [{ grid, expanded, wildReels, wins, win: base }], wheel: { segment, x: WHEEL[segment].x }, wheelWin, win: base + wheelWin, feature: 'wheel' };
}

export function playRound(id, bet, rng = Math.random) {
  const machine = MACHINES[id];
  if (!machine || !Number.isSafeInteger(bet) || bet <= 0) throw new Error('Unknown salon machine or invalid bet');
  const stops = machine.strips.map(strip => Math.floor(rng() * strip.length));
  const grid = windowAt(machine, stops);
  const round = machine.id === 'aurora' ? auroraRound(machine, grid, bet, rng)
    : machine.id === 'lantern' ? lanternRound(machine, grid, bet, rng) : carouselRound(machine, grid, bet, rng);
  round.id = id; round.bet = bet; round.stops = stops; round.grid = grid;
  round.win = Math.min(Math.floor(round.win + 1e-9), bet * MAX_WIN_X);
  return round;
}

// A stored pending round is accepted only if its total is a plausible payout.
export function validPendingWin(id, bet, win) {
  return !!MACHINES[id] && Number.isSafeInteger(bet) && bet > 0 && Number.isSafeInteger(win) && win >= 0 && win <= bet * MAX_WIN_X;
}

export const PRACTICE_NOTE = 'Practice credits only. They have no cash value and cannot be bought or redeemed. Free refills are available when you run low.';

// Rules and pays for the in-machine panel. Pays are practice credits at the given bet, so the
// table always matches what a win credits (the round total is rounded down once, at the end).
export function paytable(id, bet = MACHINES[id].bet) {
  const m = MACHINES[id];
  const scale = m.mechanic === 'ways' ? bet / 25 : bet / m.lines;
  const round2 = n => Math.round(n * 100) / 100;
  const rows = Object.entries(m.pays).map(([symbol, p]) => ({ symbol, pays: p.map(x => round2(x * scale)) }));
  const wheel = [...new Set(WHEEL.map(s => s.x))].sort((a, b) => a - b);
  const features = m.mechanic === 'ways' ? [
    'Pays left to right on adjacent reels, in any row. Each matching symbol in a reel multiplies the ways; table values are per way.',
    'WILD lands on reels 2–4 and substitutes for every symbol.',
    `Winning symbols shatter and new ones fall in. Each cascade raises the multiplier ${CASCADE_LADDER.map(x => '×' + x).join(' → ')}.`,
  ] : m.id === 'lantern' ? [
    'Pays left to right on 20 lines. WILD lands on reels 2–4 and substitutes for every symbol except LANTERN.',
    `Six or more LANTERNs start Hold & Spin. Each lantern shows ${LANTERN_VALUES.map(v => v.label ? `${v.label} ${v.x}×` : v.x + '×').join(', ')} the bet.`,
    `Lanterns lock and you get 3 respins. Every new lantern resets the respins to 3. Filling all 15 positions adds the GRAND, ${LANTERN_GRAND_X}× the bet.`,
  ] : [
    'Pays left to right on 10 lines.',
    'A WILD on reels 2–4 expands to cover its reel. A TICKET on that reel stays in place and still counts toward the wheel.',
    `TICKETs land on reels 1, 3 and 5. Three of them spin the prize wheel for ${wheel.join(', ')}× the bet. The wheel on top of the cabinet turns with it.`,
  ];
  return { title: m.title, tagline: m.tagline, bet, unit: m.mechanic === 'ways' ? 'per way' : 'per line', rows, features,
    maxWin: `Maximum win per spin: ${MAX_WIN_X}× the bet (${(MAX_WIN_X * bet).toLocaleString('en-US')} credits).`, note: PRACTICE_NOTE };
}

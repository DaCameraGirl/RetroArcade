// Grand Salon slot collection: rules and outcome generation (no DOM, no three.js).
// Three machines that differ in how they play, not just in how they look:
//   aurora   – 6×5 cluster pays. Groups of 5+ touching crystals pay, shatter and cascade; the
//              multiplier climbs with each cascade. 4+ COMETs start Celestial Voyage: free cascades
//              with a multiplier that never resets and a 10-star constellation that pays when complete.
//   lantern  – 5×4, 40 lines. 6+ lanterns start a 20-position Hold & Spin (golden dragon lanterns
//              collect every locked value; all 20 add the GRAND). 3 PEARLs open the Treasure Chamber.
//   carousel – 3-4-5-4-3 curved reels, 720 ways. A wild on reels 2–4 expands over its reel; a ticket
//              on that reel stays a ticket. 3+ tickets climb the three-tier prize wheel or start the
//              Carousel Ride (free spins with sticky wild reels).
// A whole round, including every respin, wheel stop and chest prize, is decided when the wager is
// taken, so the presentation only replays it and a reload can settle it exactly once. Choices the
// player makes (which chest to open) only change where a prize is revealed, never its value.
// Practice credits only: there is no real-money wagering anywhere in RetroArcade.

export const WILD = 'WILD';
export const PRACTICE_NOTE = 'Practice credits only. They have no cash value and cannot be bought or redeemed. Free refills are available when you run low.';

// ---- Aurora constants -----------------------------------------------------------
export const AURORA_LADDER = [1, 2, 3, 5, 8, 12];
export const VOYAGE_LADDER = [1, 2, 3, 5, 8, 12, 15, 20, 25, 30];
export const VOYAGE_SPINS = 9;
export const VOYAGE_RETRIGGER = 3;
export const VOYAGE_MAX = 20;
export const CONSTELLATION_STARS = 10;
export const CONSTELLATION_X = 50;
export const CLUSTER_BANDS = [[5, 6], [7, 8], [9, 11], [12, 15], [16, 30]];

// ---- Lantern constants ----------------------------------------------------------
export const LANTERN_VALUES = [
  { x: .5, w: 30 }, { x: 1, w: 28 }, { x: 2, w: 18 }, { x: 3, w: 10 }, { x: 5, w: 6 },
  { x: 10, w: 3, label: 'MINI' }, { x: 25, w: 1.1, label: 'MINOR' }, { x: 100, w: .16, label: 'MAJOR' },
];
export const LANTERN_GRAND_X = 1000;
export const CHESTS = 12;
export const CHEST_PRIZES = [
  { x: 1, w: 30 }, { x: 2, w: 26 }, { x: 3, w: 18 }, { x: 5, w: 12 }, { x: 8, w: 7 }, { x: 12, w: 4 }, { x: 20, w: 2 }, { x: 50, w: .4 },
];

// ---- Carousel constants ---------------------------------------------------------
// Wheel segments: x = multiple of the bet; kind = a step to another wheel or the ride.
export const WHEELS = {
  prize: [
    { x: 8, w: 10 }, { x: 15, w: 8 }, { x: 10, w: 10 }, { kind: 'ride', w: 8 }, { x: 25, w: 5 }, { x: 12, w: 9 },
    { kind: 'upgrade', w: 4 }, { x: 40, w: 2.5 }, { x: 10, w: 10 }, { x: 20, w: 6 }, { kind: 'ride', w: 8 }, { x: 15, w: 8 },
    { x: 30, w: 3 }, { kind: 'upgrade', w: 4 }, { x: 12, w: 9 }, { x: 50, w: 1.5 },
  ],
  golden: [
    { x: 25, w: 12 }, { x: 50, w: 8 }, { x: 30, w: 11 }, { x: 100, w: 3 }, { x: 40, w: 10 }, { kind: 'jackpot', w: 4 },
    { x: 35, w: 10 }, { x: 75, w: 5 }, { x: 30, w: 11 }, { x: 150, w: 1.5 }, { x: 45, w: 9 }, { x: 60, w: 6 },
  ],
  jackpot: [
    { x: 50, label: 'MINI', w: 30 }, { x: 100, label: 'MINOR', w: 14 }, { x: 50, label: 'MINI', w: 30 }, { x: 250, label: 'MAJOR', w: 5 },
    { x: 50, label: 'MINI', w: 30 }, { x: 100, label: 'MINOR', w: 14 }, { x: 50, label: 'MINI', w: 30 }, { x: 1000, label: 'GRAND', w: 1 },
  ],
};
export const WHEEL_NAMES = { prize: 'PRIZE WHEEL', golden: 'GOLDEN WHEEL', jackpot: 'JACKPOT RING' };
export const RIDE_SPINS = 8;

// ---- Lantern paylines: 40 lines over 4 rows, built from shapes in a fixed order. ----
const SHAPES = [
  [0, 0, 0, 0, 0], [0, 1, 2, 1, 0], [0, -1, -2, -1, 0], [0, 1, 0, 1, 0], [0, -1, 0, -1, 0], [0, 0, 1, 0, 0], [0, 0, -1, 0, 0],
  [0, 1, 1, 1, 0], [0, -1, -1, -1, 0], [0, 0, 1, 2, 2], [0, 0, -1, -2, -2], [0, 1, 2, 2, 2], [0, -1, -2, -2, -2], [0, 1, 2, 3, 3],
  [0, 1, 1, 0, 0], [0, -1, -1, 0, 0], [0, 0, 1, 1, 0], [0, 0, -1, -1, 0], [0, 1, 0, 0, 1], [0, -1, 0, 0, -1],
];
export const LINES = (() => {
  const lines = [], seen = new Set();
  for (const shape of SHAPES) for (let base = 0; base < 4; base++) {
    const line = shape.map(d => base + d);
    if (line.some(r => r < 0 || r > 3) || seen.has(line.join())) continue;
    seen.add(line.join()); lines.push(line);
  }
  return lines.slice(0, 40);
})();

// ---- Machines -------------------------------------------------------------------
// Pays: aurora – multiples of the bet per cluster, by cluster size band (5–6, 7–8, 9–11, 12–15, 16+).
//       lantern – multiples of the line bet (bet / 40) for 3/4/5 of a kind.
//       carousel – per way, in multiples of bet / 50, for 3/4/5 of a kind.
export const MACHINES = {
  aurora: {
    id: 'aurora', title: 'AURORA CASCADE', mechanic: 'cluster', cols: 6, rows: [5, 5, 5, 5, 5, 5], scatter: 'COMET',
    a: '#7df2d0', b: '#a48cff', bet: 25, maxWinX: 5000,
    tagline: '6×5 cluster pays · Cascades raise the multiplier · 4 comets start Celestial Voyage',
    pays: {
      NORTHSTAR: [3.5, 8.7, 26, 87, 325], PRISM: [2.2, 5.5, 15, 48, 175], MOONSTONE: [1.5, 3.5, 9.8, 30, 110],
      SNOWFLAKE: [1.1, 2.4, 6.5, 20, 65], TOURMALINE: [0.88, 2, 5.2, 15, 48], CRESCENT: [0.65, 1.5, 3.9, 11, 35],
    },
    weights: Array.from({ length: 6 }, () => ({ NORTHSTAR: 32, PRISM: 40, MOONSTONE: 48, SNOWFLAKE: 56, TOURMALINE: 64, CRESCENT: 72, WILD: 8, COMET: 9 })),
  },
  lantern: {
    id: 'lantern', title: 'LANTERN FESTIVAL', mechanic: 'lines', cols: 5, rows: [4, 4, 4, 4, 4], lines: 40, coin: 'LANTERN', scatter: 'PEARL',
    a: '#ff6b5a', b: '#ffd27a', bet: 20, maxWinX: 2500,
    tagline: '5×4 · 40 lines · 6 lanterns start a 20-position Hold & Spin · 3 pearls open the Treasure Chamber',
    pays: { DRAGON: [33, 130, 650], WILD: [33, 130, 650], KOI: [19, 74, 296], LOTUS: [14, 49, 196], FAN: [10.5, 33, 116], JADE: [7, 19, 74], BLOSSOM: [4.4, 13, 49] },
    weights: [
      { DRAGON: 3, KOI: 5, LOTUS: 7, FAN: 10, JADE: 13, BLOSSOM: 15, LANTERN: 6, PEARL: 3 },
      { DRAGON: 3, KOI: 5, LOTUS: 7, FAN: 10, JADE: 13, BLOSSOM: 15, LANTERN: 6, WILD: 3 },
      { DRAGON: 3, KOI: 5, LOTUS: 7, FAN: 10, JADE: 13, BLOSSOM: 15, LANTERN: 6, WILD: 3, PEARL: 3 },
      { DRAGON: 3, KOI: 5, LOTUS: 7, FAN: 10, JADE: 13, BLOSSOM: 15, LANTERN: 6, WILD: 3 },
      { DRAGON: 3, KOI: 5, LOTUS: 7, FAN: 10, JADE: 13, BLOSSOM: 15, LANTERN: 6, WILD: 3, PEARL: 3 },
    ],
    respinChance: .065, dragonChance: .06,
  },
  carousel: {
    id: 'carousel', title: 'LUCKY CAROUSEL', mechanic: 'ways', cols: 5, rows: [3, 4, 5, 4, 3], scatter: 'TICKET', waysUnit: 50,
    a: '#ff8fc8', b: '#ffe08a', bet: 20, maxWinX: 2500,
    tagline: 'Curved 3-4-5-4-3 reels · 720 ways · Expanding wilds · 3 tickets ride the three-tier prize wheel',
    pays: { HORSE: [2.8, 9.6, 36], HORSESHOE: [1.9, 6, 21], CLOVER: [1.5, 4.3, 15], BALLOON: [1.1, 2.8, 9.6], CHIME: [0.8, 2.1, 7.1], RIBBON: [0.6, 1.7, 5.2] },
    weights: [
      { HORSE: 3, HORSESHOE: 4, CLOVER: 5, BALLOON: 7, CHIME: 8, RIBBON: 9, TICKET: 2 },
      { HORSE: 3, HORSESHOE: 4, CLOVER: 5, BALLOON: 7, CHIME: 8, RIBBON: 9, WILD: 1 },
      { HORSE: 3, HORSESHOE: 4, CLOVER: 5, BALLOON: 7, CHIME: 8, RIBBON: 9, WILD: 1, TICKET: 2 },
      { HORSE: 3, HORSESHOE: 4, CLOVER: 5, BALLOON: 7, CHIME: 8, RIBBON: 9, WILD: 1 },
      { HORSE: 3, HORSESHOE: 4, CLOVER: 5, BALLOON: 7, CHIME: 8, RIBBON: 9, TICKET: 2 },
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
  // Lucky Carousel: on the centre reel the WILD sits two stops above a TICKET, so a ticket under an
  // expanding wild (which stays a ticket and still counts) can happen in the base game.
  if (machine.id === 'carousel') {
    const strip = machine.strips[2], w = strip.indexOf(WILD), at = (strip.indexOf(machine.scatter) - 2 + strip.length) % strip.length;
    [strip[w], strip[at]] = [strip[at], strip[w]];
  }
  machine.symbols = [...new Set(machine.weights.flatMap(w => Object.keys(w)))];
  machine.offsets = machine.rows.map((_, reel) => machine.rows.slice(0, reel).reduce((a, b) => a + b, 0));
  machine.cells = machine.rows.reduce((a, b) => a + b, 0);
}

const pickWeighted = (table, rng) => table[pickIndex(table, rng)];
function pickIndex(table, rng) {
  const total = table.reduce((a, t) => a + t.w, 0);
  let roll = rng() * total;
  for (let i = 0; i < table.length; i++) if ((roll -= table[i].w) < 0) return i;
  return table.length - 1;
}
export const cellId = (machine, reel, row) => machine.offsets[reel] + row;
export function cellPos(machine, id) {
  let reel = 0;
  while (reel < machine.cols - 1 && id >= machine.offsets[reel + 1]) reel++;
  return [reel, id - machine.offsets[reel]];
}
const sum = wins => wins.reduce((a, w) => a + w.amount, 0);

export function windowAt(machine, stops) {
  return stops.map((stop, reel) => {
    const strip = machine.strips[reel];
    return Array.from({ length: machine.rows[reel] }, (_, row) => strip[(stop + row) % strip.length]);
  });
}
const spinStops = (machine, rng) => machine.strips.map(strip => Math.floor(rng() * strip.length));

// ---- Evaluation -----------------------------------------------------------------
// Clusters: orthogonally touching cells of one symbol (WILD joins any cluster). Needs 5+.
export function evaluateClusters(machine, grid, bet) {
  const C = machine.cols, R = machine.rows[0], wins = [];
  for (const symbol of Object.keys(machine.pays)) {
    const seen = new Uint8Array(C * R);
    for (let c = 0; c < C; c++) for (let r = 0; r < R; r++) {
      const start = c * R + r;
      if (grid[c][r] !== symbol || seen[start]) continue;
      const inCluster = new Uint8Array(C * R), stack = [start], cells = [];
      inCluster[start] = 1;
      while (stack.length) {
        const i = stack.pop(), cc = (i / R) | 0, rr = i % R;
        cells.push(i);
        if (grid[cc][rr] === symbol) seen[i] = 1;
        for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nc = cc + dc, nr = rr + dr;
          if (nc < 0 || nc >= C || nr < 0 || nr >= R) continue;
          const j = nc * R + nr, s = grid[nc][nr];
          if (!inCluster[j] && (s === symbol || s === WILD)) { inCluster[j] = 1; stack.push(j); }
        }
      }
      if (cells.length < 5) continue;
      const band = CLUSTER_BANDS.findIndex(([a, b]) => cells.length >= a && cells.length <= b);
      wins.push({ symbol, size: cells.length, band, cells: cells.sort((a, b) => a - b), amount: machine.pays[symbol][band] * bet });
    }
  }
  return wins;
}

function lineRun(line, grid, pays) {
  const symbols = line.map((row, reel) => grid[reel][row]);
  let wilds = 0;
  while (wilds < symbols.length && symbols[wilds] === WILD) wilds++;
  const target = symbols.find(s => s !== WILD);
  let run = 0;
  if (target && pays[target]) while (run < symbols.length && (symbols[run] === target || symbols[run] === WILD)) run++;
  const targetPay = run >= 3 ? pays[target][run - 3] : 0;
  const wildPay = wilds >= 3 && pays[WILD] ? pays[WILD][wilds - 3] : 0;
  if (!targetPay && !wildPay) return null;
  return wildPay > targetPay ? { symbol: WILD, count: wilds, pay: wildPay } : { symbol: target, count: run, pay: targetPay };
}

export function evaluateLines(machine, grid, bet) {
  const lineBet = bet / machine.lines, wins = [];
  LINES.slice(0, machine.lines).forEach((line, index) => {
    const hit = lineRun(line, grid, machine.pays);
    if (hit) wins.push({ line: index, symbol: hit.symbol, count: hit.count, amount: hit.pay * lineBet,
      cells: line.slice(0, hit.count).map((row, reel) => cellId(machine, reel, row)) });
  });
  return wins;
}

// Ways: a symbol pays when it (or WILD) appears on adjacent reels from the left; ways = product of hits.
export function evaluateWays(machine, grid, bet) {
  const unit = bet / machine.waysUnit, wins = [];
  for (const [symbol, pays] of Object.entries(machine.pays)) {
    let ways = 1, k = 0;
    const cells = [];
    for (let reel = 0; reel < machine.cols; reel++) {
      const hits = grid[reel].map((s, row) => (s === symbol || s === WILD ? row : -1)).filter(row => row >= 0);
      if (!hits.length) break;
      ways *= hits.length; k++;
      for (const row of hits) cells.push(cellId(machine, reel, row));
    }
    if (k >= 3) wins.push({ symbol, count: k, ways, amount: pays[k - 3] * ways * unit, cells });
  }
  return wins;
}

// ---- Aurora ---------------------------------------------------------------------
function refill(machine, grid, cleared, rng) {
  const R = machine.rows[0];
  const falls = [], next = grid.map((column, reel) => {
    const keptRows = column.map((_, row) => row).filter(row => !cleared.has(reel * R + row));
    const fresh = R - keptRows.length;
    const strip = machine.strips[reel];
    const drop = Array(R).fill(0);
    keptRows.forEach((row, k) => { drop[fresh + k] = fresh + k - row; });
    for (let row = 0; row < fresh; row++) drop[row] = fresh;
    falls.push(drop);
    return [...Array.from({ length: fresh }, () => strip[Math.floor(rng() * strip.length)]), ...keptRows.map(row => column[row])];
  });
  return { next, falls };
}

function cascades(machine, grid, bet, rng, multiplierFor) {
  const steps = [];
  let current = grid.map(c => [...c]);
  for (let i = 0; i < 40; i++) {
    const wins = evaluateClusters(machine, current, bet);
    const multiplier = multiplierFor(i, wins.length > 0);
    const step = { grid: current, wins, multiplier, win: sum(wins) * multiplier };
    steps.push(step);
    if (!wins.length) break;
    const cleared = new Set(wins.flatMap(w => w.cells));
    const { next, falls } = refill(machine, current, cleared, rng);
    step.cleared = [...cleared].sort((a, b) => a - b); step.falls = falls;
    current = next;
  }
  return steps;
}
const comets = (machine, grid) => grid.flat().filter(s => s === machine.scatter).length;

function auroraRound(machine, grid, bet, rng) {
  const steps = cascades(machine, grid, bet, rng, i => AURORA_LADDER[Math.min(i, AURORA_LADDER.length - 1)]);
  const base = steps.reduce((a, s) => a + s.win, 0);
  const found = comets(machine, steps.at(-1).grid);
  if (found < 4) return { steps, win: base, feature: steps.length > 2 ? 'cascade' : null, comets: found };
  // Celestial Voyage: the multiplier climbs with every winning cascade and never resets.
  let level = 0, stars = 0, constellationWin = 0, constellationAt = null, awarded = VOYAGE_SPINS;
  const spins = [];
  for (let n = 0; n < awarded; n++) {
    const stops = spinStops(machine, rng);
    const spinSteps = cascades(machine, windowAt(machine, stops), bet, rng, (i, won) => {
      const m = VOYAGE_LADDER[Math.min(level, VOYAGE_LADDER.length - 1)];
      if (won) level++;
      return m;
    });
    spinSteps.forEach((step, i) => {
      if (!step.wins.length || stars >= CONSTELLATION_STARS) return;
      step.star = stars++;
      if (stars === CONSTELLATION_STARS) { constellationWin = CONSTELLATION_X * bet; constellationAt = { spin: n, step: i }; }
    });
    const found = comets(machine, spinSteps.at(-1).grid);
    const added = found >= 3 ? Math.min(VOYAGE_RETRIGGER, VOYAGE_MAX - awarded) : 0;
    awarded += added;
    spins.push({ stops, steps: spinSteps, comets: found, added, level, stars, win: spinSteps.reduce((a, s) => a + s.win, 0) });
  }
  const voyageWin = spins.reduce((a, s) => a + s.win, 0) + constellationWin;
  return { steps, comets: found, voyage: { spins, awarded, stars, constellationWin, constellationAt, win: voyageWin }, win: base + voyageWin, feature: 'voyage' };
}

// ---- Lantern --------------------------------------------------------------------
function lanternRound(machine, grid, bet, rng) {
  const values = Array(machine.cells).fill(null);
  grid.forEach((column, reel) => column.forEach((s, row) => {
    if (s === machine.coin) values[cellId(machine, reel, row)] = { ...pickWeighted(LANTERN_VALUES, rng) };
  }));
  const wins = evaluateLines(machine, grid, bet);
  const base = sum(wins);
  const round = { steps: [{ grid, wins, win: base, values }], win: base, feature: null };
  if (values.filter(Boolean).length >= 6) {
    const hold = [];
    let held = values.map(v => v && { ...v }), respins = 3;
    while (respins > 0 && held.some(v => !v)) {
      const landed = [], dragons = [];
      held = held.map((v, i) => {
        if (v) return v;
        if (rng() >= machine.respinChance) return null;
        landed.push(i);
        if (rng() < machine.dragonChance) { dragons.push(i); return { x: 1, dragon: true }; }
        return { ...pickWeighted(LANTERN_VALUES, rng) };
      });
      // A golden dragon lantern collects the value of every other locked lantern.
      for (const i of dragons) held[i].x += held.reduce((a, v, j) => a + (v && j !== i ? v.x : 0), 0);
      respins = landed.length ? 3 : respins - 1;
      hold.push({ values: held.map(v => v && { ...v }), landed, dragons, respins });
    }
    const grand = held.every(Boolean);
    const holdWin = (held.reduce((a, v) => a + (v ? v.x : 0), 0) + (grand ? LANTERN_GRAND_X : 0)) * bet;
    Object.assign(round, { hold, grand, holdWin, feature: 'hold' });
    round.win += holdWin;
  }
  const pearls = grid.flat().filter(s => s === machine.scatter).length;
  if (pearls >= 3) {
    const picks = [];
    let prizes = 0, doubled = false;
    for (;;) {
      if (prizes >= 3 && (prizes >= 9 || rng() < .42)) break;
      if (!doubled && prizes >= 1 && rng() < .07) { picks.push({ type: 'double' }); doubled = true; continue; }
      picks.push({ type: 'prize', x: pickWeighted(CHEST_PRIZES, rng).x }); prizes++;
    }
    picks.push({ type: 'collect' });
    const chamberWin = picks.reduce((a, p) => a + (p.type === 'prize' ? p.x : 0), 0) * (doubled ? 2 : 1) * bet;
    round.chamber = { picks, doubled, win: chamberWin };
    round.win += chamberWin;
    round.feature = round.feature === 'hold' ? 'hold+chamber' : 'chamber';
  }
  return round;
}

// ---- Carousel -------------------------------------------------------------------
// A WILD covers its reel except a TICKET, which stays visible and keeps counting.
const expandReel = (machine, column) => column.map(s => (s === machine.scatter ? s : WILD));

function rideRound(machine, bet, rng) {
  // The ride starts with one wild reel already locked (reel 2, 3 or 4).
  const first = 1 + Math.floor(rng() * 3), sticky = new Set([first]), spins = [];
  for (let n = 0; n < RIDE_SPINS; n++) {
    const stops = spinStops(machine, rng);
    const grid = windowAt(machine, stops);
    const fresh = grid.map((c, reel) => (c.includes(WILD) && !sticky.has(reel) ? reel : -1)).filter(r => r >= 0);
    fresh.forEach(r => sticky.add(r));
    const expanded = grid.map((column, reel) => (sticky.has(reel) ? expandReel(machine, column) : [...column]));
    const wins = evaluateWays(machine, expanded, bet);
    spins.push({ stops, grid, expanded, sticky: [...sticky].sort(), fresh, wins, win: sum(wins) });
  }
  return { first, spins, win: spins.reduce((a, s) => a + s.win, 0) };
}

function carouselRound(machine, grid, bet, rng) {
  const expanded = grid.map(column => (column.includes(WILD) ? expandReel(machine, column) : [...column]));
  const wildReels = grid.map((column, reel) => (column.includes(WILD) ? reel : -1)).filter(r => r >= 0);
  const wins = evaluateWays(machine, expanded, bet);
  const tickets = grid.flat().filter(s => s === machine.scatter).length;
  const base = sum(wins);
  const step = { grid, expanded, wildReels, wins, win: base };
  if (tickets < 3) return { steps: [step], tickets, win: base, feature: wildReels.length ? 'expand' : null };
  const chain = [];
  let wheel = tickets >= 4 ? 'golden' : 'prize', wheelWin = 0, ride = null;
  while (wheel) {
    const segment = pickIndex(WHEELS[wheel], rng), s = WHEELS[wheel][segment];
    chain.push({ wheel, segment });
    if (s.kind === 'upgrade') wheel = 'golden';
    else if (s.kind === 'jackpot') wheel = 'jackpot';
    else if (s.kind === 'ride') { ride = rideRound(machine, bet, rng); wheel = null; }
    else { wheelWin = s.x * bet; wheel = null; }
  }
  const featureWin = wheelWin + (ride ? ride.win : 0);
  return { steps: [step], tickets, chain, wheelWin, ride, win: base + featureWin, feature: ride ? 'ride' : 'wheel' };
}

export function playRound(id, bet, rng = Math.random) {
  const machine = MACHINES[id];
  if (!machine || !Number.isSafeInteger(bet) || bet <= 0) throw new Error('Unknown salon machine or invalid bet');
  const stops = spinStops(machine, rng);
  const grid = windowAt(machine, stops);
  const round = id === 'aurora' ? auroraRound(machine, grid, bet, rng)
    : id === 'lantern' ? lanternRound(machine, grid, bet, rng) : carouselRound(machine, grid, bet, rng);
  round.id = id; round.bet = bet; round.stops = stops; round.grid = grid;
  round.uncapped = round.win;
  round.win = Math.min(Math.floor(round.win + 1e-9), bet * machine.maxWinX);
  return round;
}

// A stored pending round is accepted only if its total is a plausible payout.
export function validPendingWin(id, bet, win) {
  const m = MACHINES[id];
  return !!m && Number.isSafeInteger(bet) && bet > 0 && Number.isSafeInteger(win) && win >= 0 && win <= bet * m.maxWinX;
}

// Rules and pays for the in-machine panel. Pays are practice credits at the given bet, so the
// table always matches what a win credits (the round total is rounded down once, at the end).
export function paytable(id, bet = MACHINES[id].bet) {
  const m = MACHINES[id];
  const round2 = n => Math.round(n * 100) / 100;
  const scale = m.mechanic === 'cluster' ? bet : m.mechanic === 'lines' ? bet / m.lines : bet / m.waysUnit;
  const rows = Object.entries(m.pays).map(([symbol, p]) => ({ symbol, pays: p.map(x => round2(x * scale)) }));
  const list = xs => xs.join(', ');
  let columns, unit, features;
  if (id === 'aurora') {
    columns = CLUSTER_BANDS.map(([a, b]) => (b >= 30 ? `${a}+` : a === b ? `${a}` : `${a}–${b}`));
    unit = 'per cluster, by cluster size';
    features = [
      'Clusters of 5 or more touching symbols (up, down, left or right) pay anywhere on the 6×5 field. WILD joins any cluster.',
      `Winning clusters shatter and new crystals fall in. Each cascade raises the multiplier: ${AURORA_LADDER.map(x => '×' + x).join(' → ')}.`,
      `4 or more COMETs on the field after the cascades start Celestial Voyage: ${VOYAGE_SPINS} free spins. The multiplier keeps climbing across every free spin, up to ×${VOYAGE_LADDER.at(-1)}. 3 or more COMETs in a free spin add ${VOYAGE_RETRIGGER} spins (up to ${VOYAGE_MAX}).`,
      `Each winning cascade during the voyage lights one star of the constellation. Lighting all ${CONSTELLATION_STARS} stars pays ${CONSTELLATION_X}× the bet.`,
    ];
  } else if (id === 'lantern') {
    columns = ['3', '4', '5']; unit = 'per line, 40 lines';
    features = [
      'Pays left to right on 40 lines. WILD lands on reels 2–5 and substitutes for every symbol except LANTERN and PEARL.',
      `6 or more LANTERNs start Hold & Spin on all 20 positions. Each lantern shows ${list(LANTERN_VALUES.map(v => (v.label ? `${v.label} ${v.x}×` : v.x + '×')))} the bet.`,
      'Lanterns lock and you get 3 respins. Every new lantern resets the respins to 3. A golden DRAGON lantern collects the value of every locked lantern.',
      `Filling all 20 positions adds the GRAND, ${LANTERN_GRAND_X}× the bet.`,
      `3 PEARLs on reels 1, 3 and 5 open the Treasure Chamber. Choose chests one at a time. Each holds ${list(CHEST_PRIZES.map(p => p.x + '×'))} the bet or a DOUBLE, until you find COLLECT. The prizes are decided when you spin; your choice decides which chest reveals each one.`,
    ];
  } else {
    columns = ['3', '4', '5']; unit = 'per way';
    const prizeX = [...new Set(WHEELS.prize.filter(s => s.x).map(s => s.x))].sort((a, b) => a - b);
    const goldX = [...new Set(WHEELS.golden.filter(s => s.x).map(s => s.x))].sort((a, b) => a - b);
    features = [
      'Reels hold 3, 4, 5, 4 and 3 symbols: 720 ways. A symbol pays when it lands on adjacent reels from the left; table values are per way.',
      'A WILD on reels 2–4 expands to cover its reel. A TICKET on that reel stays in place and still counts toward the wheel.',
      `3 TICKETs spin the Prize Wheel: ${list(prizeX)}× the bet, RIDE or UPGRADE. 4 or more TICKETs start on the Golden Wheel.`,
      `UPGRADE moves to the Golden Wheel: ${list(goldX)}× the bet or JACKPOT. JACKPOT spins the Jackpot Ring: MINI 50×, MINOR 100×, MAJOR 250×, GRAND 1000×.`,
      `RIDE starts the Carousel Ride: ${RIDE_SPINS} free spins. Any reel a WILD expands on stays wild for the rest of the ride. The wheel on top of the cabinet turns with every wheel bonus.`,
    ];
  }
  return { title: m.title, tagline: m.tagline, bet, unit, columns, rows, features,
    maxWin: `Maximum win per spin: ${m.maxWinX.toLocaleString('en-US')}× the bet (${(m.maxWinX * bet).toLocaleString('en-US')} credits).`, note: PRACTICE_NOTE };
}

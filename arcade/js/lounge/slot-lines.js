// Paylines for the classic slot cabinets.
//
// Each reel shows a 3-row window cut from its strip: the symbol above the
// stopped symbol, the stopped symbol, and the one below. The stored round is
// still the centre symbol of each reel, so saves, reload recovery and the 3D
// cabinet screens keep working unchanged.
//
// The total wager is split evenly across the active lines. Every line pays
// line bet x line multiplier, so the long-run return per credit is the same
// whatever the line count; more lines mean more frequent, smaller wins.
// Bonus rounds, the shared jackpot and free spins are decided on the centre
// line only, exactly as on the single-line machines.

export const ROW = { TOP: 0, MID: 1, BOT: 2 };

// Row index for each reel, left to right.
const LINES_3 = [
  [1, 1, 1], [0, 0, 0], [2, 2, 2], [0, 1, 2], [2, 1, 0],
];
const LINES_5 = [
  [1, 1, 1, 1, 1], [0, 0, 0, 0, 0], [2, 2, 2, 2, 2], [0, 1, 2, 1, 0], [2, 1, 0, 1, 2],
  [0, 0, 1, 2, 2], [2, 2, 1, 0, 0], [1, 0, 0, 0, 1], [1, 2, 2, 2, 1], [1, 0, 1, 2, 1],
];

export const lineSet = reelCount => (reelCount === 3 ? LINES_3 : LINES_5);
export const lineOptions = reelCount => (reelCount === 3 ? [1, 3, 5] : [1, 5, 10]);
export const validLines = (reelCount, lines) => lineOptions(reelCount).includes(lines);

// Freely awarded spins: WILD on the centre row of reels 2, 3 and 4.
export const FREE_SPIN_AWARD = 5;
export function triggersFreeSpins(station, reels) {
  if (station.reels !== 5 || !station.symbols.includes('WILD') || station.bonus === 'haunted') return false;
  return reels[1] === 'WILD' && reels[2] === 'WILD' && reels[3] === 'WILD';
}

export function windowFor(station, symbol) {
  const s = station.symbols, n = s.length, i = Math.max(0, s.indexOf(symbol));
  return [s[(i - 1 + n) % n], s[i], s[(i + 1) % n]];
}
export const gridFor = (station, reels) => reels.map(symbol => windowFor(station, symbol));

// A stored grid is valid when it has three known symbols per reel and its
// centre row matches the stored round.
export const validGrid = (station, grid, reels) => Array.isArray(grid) && grid.length === station.reels &&
  grid.every((cell, i) => Array.isArray(cell) && cell.length === 3 && cell.every(sym => station.symbols.includes(sym)) && (!reels || cell[1] === reels[i]));

// lineEval(symbolsOnLine, wager) -> { win, label, bonus?, jackpot? } is the
// machine's original single-line rule. It runs with a unit wager to read the
// multiplier for each line.
export function evaluateLines(station, reels, wager, lines, lineEval, drawn) {
  const count = validLines(station.reels, lines) ? lines : 1;
  const grid = validGrid(station, drawn, reels) ? drawn : gridFor(station, reels);
  const defs = lineSet(station.reels).slice(0, count);
  const hits = [];
  let multiplier = 0;
  let centre = null;
  defs.forEach((rows, index) => {
    const symbols = rows.map((row, reel) => grid[reel][row]);
    const r = lineEval(symbols, 1);
    if (index === 0) centre = r;
    if (r.win > 0) { multiplier += r.win; hits.push({ line: index + 1, rows, label: r.label, multiplier: r.win }); }
  });
  const win = Math.floor(multiplier * wager / count);
  const label = hits.length === 0 ? centre.label
    : hits.length === 1 ? `${hits[0].label}${count > 1 ? ` on line ${hits[0].line}` : ''}`
    : `${hits.length} winning lines`;
  return { win, label, bonus: centre.bonus || null, jackpot: !!centre.jackpot, hits, lines: count, grid };
}

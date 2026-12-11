// Starfall Peg Board: an original peg-drop game (practice credits only).
// A star is released above twelve rows of brass pegs. At each peg it falls left or right with
// equal chance, so it lands in one of thirteen pockets with binomial odds. The whole path is
// decided when the wager is taken; the board then replays it. The guest picks a risk level, which
// only changes the pocket multipliers.

export const ROWS = 12;
export const BETS = [10, 20, 50, 100];
export const LEVELS = {
  calm: { label: 'Calm', pays: [8, 3, 1.6, 1.3, 1.1, 1, .4, 1, 1.1, 1.3, 1.6, 3, 8] },
  bright: { label: 'Bright', pays: [26, 9, 4, 2, 1.2, .5, .3, .5, 1.2, 2, 4, 9, 26] },
  supernova: { label: 'Supernova', pays: [200, 25, 6, 2, .7, .2, .2, .2, .7, 2, 6, 25, 200] },
};
export const MAX_WIN_X = 200;

const binom = (n, k) => { let r = 1; for (let i = 1; i <= k; i++) r = r * (n - k + i) / i; return r; };
export const pocketOdds = k => binom(ROWS, k) / 2 ** ROWS;

// Exact return to player at a given bet (pays are applied to the bet and rounded down).
export function rtp(level, bet = 10) {
  return LEVELS[level].pays.reduce((sum, x, k) => sum + pocketOdds(k) * Math.floor(bet * x + 1e-9), 0) / bet;
}

export function drop(level, bet, random = Math.random) {
  const steps = Array.from({ length: ROWS }, () => (random() < .5 ? 0 : 1));
  const pocket = steps.reduce((a, b) => a + b, 0);
  const win = Math.floor(bet * LEVELS[level].pays[pocket] + 1e-9);
  return { level, bet, steps, pocket, win, id: 'sf' + Date.now().toString(36) + Math.floor(random() * 1e6).toString(36) };
}

// Ball position along the path at time fraction u (0..1), in board units: x in pegs from the
// centre line, y in rows from the top. Each row is a short parabolic hop between pegs.
export function ballAt(steps, u) {
  const t = Math.max(0, Math.min(1, u)) * (steps.length + 1);
  if (t < 1) return { x: 0, y: t * t - 1, row: -1 };
  const row = Math.min(steps.length - 1, Math.floor(t - 1));
  const f = Math.min(1, t - 1 - row);
  let x = 0;
  for (let i = 0; i < row; i++) x += steps[i] ? .5 : -.5;
  const dir = steps[row] ? .5 : -.5;
  // Hop: up a little off the peg, then down to the next row.
  return { x: x + dir * f, y: row + f - Math.sin(Math.PI * f) * .28, row };
}

export const DROP_MS = 2600;

export function validPendingDrop(p) {
  return !!p && typeof p === 'object' && Object.hasOwn(LEVELS, p.level) && BETS.includes(p.wager)
    && Number.isSafeInteger(p.win) && p.win >= 0 && p.win <= p.wager * MAX_WIN_X;
}

// Grand Craps: a dice table with a come-out roll and a point (practice credits only).
// Bets: PASS, DON'T PASS (bar 12), FIELD (one roll), ANY SEVEN (one roll), BIG 6 and BIG 8.
// Every payout is a whole number of credits. Each roll is decided and settled in one save.

export const BETS = {
  pass: { label: 'Pass Line', pays: '1:1', removable: 'comeout' },
  dontpass: { label: "Don't Pass", pays: '1:1, 12 pushes on the come-out', removable: 'always' },
  field: { label: 'Field', pays: '2, 3, 4, 9, 10, 11, 12 win · 2 pays 2:1, 12 pays 3:1', removable: 'always' },
  seven: { label: 'Any Seven', pays: '4:1, one roll', removable: 'always' },
  big6: { label: 'Big 6', pays: '1:1 when 6 rolls before 7', removable: 'always' },
  big8: { label: 'Big 8', pays: '1:1 when 8 rolls before 7', removable: 'always' },
};
export const CHIPS = [5, 10, 25, 50, 100];
export const TABLE_MAX = 1000;
export const POINTS = [4, 5, 6, 8, 9, 10];

export const emptyTable = () => ({ point: 0, bets: {}, rolls: 0, last: null });

export function validTable(t) {
  if (!t || typeof t !== 'object' || !(t.point === 0 || POINTS.includes(t.point))) return false;
  if (!t.bets || typeof t.bets !== 'object') return false;
  let sum = 0;
  for (const [k, v] of Object.entries(t.bets)) {
    if (!Object.hasOwn(BETS, k) || !Number.isSafeInteger(v) || v <= 0) return false;
    sum += v;
  }
  return sum <= TABLE_MAX;
}

export const staked = t => Object.values(t.bets).reduce((a, b) => a + b, 0);

export function canRemove(t, key) {
  return !!t.bets[key] && (BETS[key].removable === 'always' || t.point === 0);
}

// Resolve one roll against the table. Returns { table, paid, results } where `paid` is the credit
// returned to the guest (winning stakes plus winnings) and `results` lists each settled bet.
export function roll(table, dice) {
  const [a, b] = dice;
  const total = a + b;
  const bets = { ...table.bets };
  const results = [];
  let paid = 0;
  const win = (key, x) => { const amount = bets[key] + bets[key] * x; paid += amount; results.push({ key, outcome: 'win', amount }); delete bets[key]; };
  const lose = key => { results.push({ key, outcome: 'lose', amount: 0 }); delete bets[key]; };
  const push = key => { paid += bets[key]; results.push({ key, outcome: 'push', amount: bets[key] }); delete bets[key]; };

  if (bets.field) {
    if (total === 2) win('field', 2);
    else if (total === 12) win('field', 3);
    else if ([3, 4, 9, 10, 11].includes(total)) win('field', 1);
    else lose('field');
  }
  if (bets.seven) { if (total === 7) win('seven', 4); else lose('seven'); }
  for (const [key, n] of [['big6', 6], ['big8', 8]]) {
    if (!bets[key]) continue;
    if (total === n) win(key, 1); else if (total === 7) lose(key);
  }
  let point = table.point;
  let event;
  if (point === 0) {
    if (total === 7 || total === 11) { event = 'natural'; if (bets.pass) win('pass', 1); if (bets.dontpass) lose('dontpass'); }
    else if (total === 2 || total === 3 || total === 12) {
      event = 'craps';
      if (bets.pass) lose('pass');
      if (bets.dontpass) { if (total === 12) results.push({ key: 'dontpass', outcome: 'stand', amount: 0 }); else win('dontpass', 1); }
    } else { event = 'point'; point = total; }
  } else if (total === point) {
    event = 'hit'; point = 0;
    if (bets.pass) win('pass', 1);
    if (bets.dontpass) lose('dontpass');
  } else if (total === 7) {
    event = 'sevenout'; point = 0;
    if (bets.pass) lose('pass');
    if (bets.dontpass) win('dontpass', 1);
  } else event = 'roll';
  return { table: { point, bets, rolls: (table.rolls || 0) + 1, last: [a, b] }, paid, results, total, event };
}

export function describe(event, total, point) {
  return {
    natural: `${total}: a natural. Pass wins.`,
    craps: `${total}: craps. Pass loses${total === 12 ? ", Don't Pass stands" : ", Don't Pass wins"}.`,
    point: `${total} is the point. Roll it again before a 7.`,
    hit: `${total}: the point is made. Pass wins.`,
    sevenout: `7 out. Don't Pass wins; the puck comes off.`,
    roll: `${total}. The point is still ${point}.`,
  }[event];
}

export const rollDice = (random = Math.random) => [1 + Math.floor(random() * 6), 1 + Math.floor(random() * 6)];

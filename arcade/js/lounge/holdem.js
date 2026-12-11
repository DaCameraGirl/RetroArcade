// Grand Hold'em: heads-up casino hold'em against the house (practice credits only).
// The guest posts an ANTE and sees two hole cards and the flop. They FOLD (lose the ante) or
// CALL for twice the ante. The turn and river follow. The dealer qualifies with a pair of fours
// or better. If the dealer does not qualify, the ante pays its bonus table and the call is
// returned. If the dealer qualifies, the better five-card hand from seven wins: the ante pays its
// table and the call pays 1:1. Ties push.
// The whole deck order is fixed when the ante is taken, so a reload resumes the same hand.

export const RANKS = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
export const SUITS = ['♠', '♥', '♦', '♣'];
export const ANTES = [5, 10, 20, 25, 50, 100];
export const CATEGORY = ['High card', 'Pair', 'Two pair', 'Three of a kind', 'Straight', 'Flush', 'Full house', 'Four of a kind', 'Straight flush', 'Royal flush'];
// Ante bonus (to 1) by category index when the guest wins or the dealer does not qualify.
export const ANTE_PAYS = [1, 1, 1, 1, 1, 2, 3, 10, 20, 100];
export const MAX_WIN_X = 100 + 1 + 4; // royal ante bonus + ante back + call returned and paid (per ante)

export const cardOf = n => ({ rank: RANKS[n % 13], suit: SUITS[Math.floor(n / 13)] });
export const validCard = n => Number.isInteger(n) && n >= 0 && n < 52;

export function shuffledDeck(random = Math.random) {
  const deck = Array.from({ length: 52 }, (_, i) => i);
  for (let i = 51; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

// Score the best five of 5..7 cards. Returns { score, category, name, best } where a larger score
// is a stronger hand (category first, then tiebreak ranks).
export function evaluate(cards) {
  const values = cards.map(n => n % 13), suits = cards.map(n => Math.floor(n / 13));
  let best = null;
  const choose = (start, picked) => {
    if (picked.length === 5) {
      const s = score5(picked.map(i => values[i]), picked.map(i => suits[i]));
      if (!best || s.score > best.score) best = { ...s, best: picked.map(i => cards[i]) };
      return;
    }
    for (let i = start; i <= cards.length - (5 - picked.length); i++) choose(i + 1, [...picked, i]);
  };
  choose(0, []);
  return best;
}

function score5(values, suits) {
  const counts = new Map();
  for (const v of values) counts.set(v, (counts.get(v) || 0) + 1);
  // Ranks ordered by (count, value), strongest first.
  const groups = [...counts].sort((a, b) => b[1] - a[1] || b[0] - a[0]);
  const flush = suits.every(s => s === suits[0]);
  const distinct = [...new Set(values)].sort((a, b) => b - a);
  let straightHigh = -1;
  if (distinct.length === 5) {
    if (distinct[0] - distinct[4] === 4) straightHigh = distinct[0];
    else if (distinct.join() === '12,3,2,1,0') straightHigh = 3; // A-2-3-4-5: five high
  }
  let category;
  if (straightHigh >= 0 && flush) category = straightHigh === 12 ? 9 : 8;
  else if (groups[0][1] === 4) category = 7;
  else if (groups[0][1] === 3 && groups[1][1] === 2) category = 6;
  else if (flush) category = 5;
  else if (straightHigh >= 0) category = 4;
  else if (groups[0][1] === 3) category = 3;
  else if (groups[0][1] === 2 && groups[1][1] === 2) category = 2;
  else if (groups[0][1] === 2) category = 1;
  else category = 0;
  const ties = straightHigh >= 0 ? [straightHigh] : groups.map(g => g[0]);
  let score = category;
  for (let i = 0; i < 5; i++) score = score * 13 + (ties[i] ?? 0);
  return { score, category, name: CATEGORY[category] };
}

// Board positions in the fixed deck: guest hole 0-1, dealer hole 2-3, flop 4-6, turn 7, river 8.
export const deal = deck => ({ guest: deck.slice(0, 2), dealer: deck.slice(2, 4), flop: deck.slice(4, 7), turn: deck[7], river: deck[8] });

export function dealerQualifies(hand) {
  return hand.category > 1 || (hand.category === 1 && hand.score >= pairScore(2));
}
// Smallest score of a pair of fours (value index 2).
function pairScore(v) { let s = 1; for (const t of [v, 0, 0, 0, 0]) s = s * 13 + t; return s; }

// Settle a hand. `called` false means the guest folded after the flop.
// Returns the credits returned to the guest (stakes included) and a description.
export function resolve(deck, ante, called) {
  const d = deal(deck);
  if (!called) return { paid: 0, outcome: 'fold', label: 'Folded. The ante goes to the house.' };
  const board = [...d.flop, d.turn, d.river];
  const guest = evaluate([...d.guest, ...board]);
  const dealer = evaluate([...d.dealer, ...board]);
  const call = ante * 2;
  const bonus = ante * ANTE_PAYS[guest.category];
  if (!dealerQualifies(dealer)) {
    return { paid: ante + bonus + call, outcome: 'noqualify', guest, dealer,
      label: `Dealer does not qualify (${dealer.name}). Ante pays ${ANTE_PAYS[guest.category]}:1, call returned.` };
  }
  if (guest.score > dealer.score) {
    return { paid: ante + bonus + call * 2, outcome: 'win', guest, dealer,
      label: `${guest.name} beats ${dealer.name}. Ante pays ${ANTE_PAYS[guest.category]}:1, call pays 1:1.` };
  }
  if (guest.score === dealer.score) return { paid: ante + call, outcome: 'push', guest, dealer, label: `Tie on ${guest.name}. Both bets push.` };
  return { paid: 0, outcome: 'lose', guest, dealer, label: `Dealer's ${dealer.name} beats ${guest.name}.` };
}

// A house-suggested play, shown as a hint: call with a pair or better, four to a flush, four to
// a straight, or any hole card ten or higher; otherwise fold (about 16% of hands).
export function suggest(deck) {
  const d = deal(deck);
  const five = [...d.guest, ...d.flop];
  const made = evaluate(five);
  if (made.category >= 1) return 'call';
  if (d.guest.some(n => n % 13 >= 8)) return 'call';
  const suits = five.map(n => Math.floor(n / 13));
  if ([0, 1, 2, 3].some(s => suits.filter(x => x === s).length >= 4)) return 'call';
  const set = new Set(five.map(n => n % 13));
  for (let lo = 0; lo <= 9; lo++) if ([0, 1, 2, 3].every(k => set.has(lo + k))) return 'call';
  return 'fold';
}

export function validPendingHand(p) {
  return !!p && typeof p === 'object' && ANTES.includes(p.ante) && Array.isArray(p.deck) && p.deck.length === 9
    && p.deck.every(validCard) && new Set(p.deck).size === 9 && (p.phase === 'decide' || p.phase === 'called')
    && typeof p.id === 'string' && p.id.length < 40;
}

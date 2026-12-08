# The Observatory and resort navigation: design notes

Date: 2026-12-08 · Branch: `feat/grand-casino-expansion` (PR #8, which already contains all of PR #7) · The owner's brief asks for one consolidated, navigable resort: distinct gaming rooms, original specialty games (not reskinned machines), poker and dice facilities, coherent navigation, and no production deploy.

## What was missing

The casino had twelve slots, video poker, draw poker, blackjack, sic bo and roulette in one atrium and one west wing. It had no poker table played against the house, no craps, and no specialty room. The arcade's Resort Map treated the whole casino as a single doorway and described it as "5 Slot Rooms". The casino directory listed only seats.

## Decisions (made by the builder, as the brief allows)

- **A new room, not more machines in the atrium.** The east wall now has a 5.6 m arch into the Observatory (x 11–23, z −9–9), with its own look: lapis silk, gilded sunbursts, a painted night sky and a turning orrery. The existing tables and walls are unchanged except the east wall, which now has the arch.
- **Three original games, one per facility type:**
  - Poker: **Grand Hold'em**, heads-up casino hold'em with an ante, a call of twice the ante, and a dealer who qualifies with fours.
  - Dice: **Grand Craps**, with Pass, Don't Pass, Field, Any Seven and Big 6/8, chosen so every payout is a whole credit.
  - Specialty: **Starfall Peg Board**, a binomial peg drop with three risk tables and exact returns. It uses no physics simulation: a seeded path makes the return exact and the replay deterministic.
- **Settlement.** Each wager is settled in the same save that takes it, a stricter form of the Grand Salon rule, and the meter holds back the unrevealed amount during the replay. Only one state ever waits for the guest: an unfinished Hold'em hand at the fold/call decision. It is saved, resumes after a reload, and blocks leaving the seat. Craps chips on the felt persist with the table, as at a real table.
- **The 3D stations mirror the game:**
  - Hold'em: the cards are dealt on the felt, and the dealer's cards turn at showdown.
  - Craps: two dice roll in a tray, the puck moves to the point, and chip stacks sit on the bet spots.
  - Starfall: the star falls through brass pegs on the cabinet, and the pocket row follows the risk level.
- **Navigation.** `RESORT_AREAS` (`arcade/js/data.js`) is the single list of areas on both pages. Arrivals use `?area=`. The casino directory walks to a room without taking a seat.

## Verification

- `tests/observatory-rules.mjs`: ranking, including wheel straights, kickers and two trips; settlement on fixed decks; craps resolution; and returns from 200,000 simulated hands per game, exact for Starfall.
- `tests/casino-observatory-qa.mjs`: the arch walk and the wall block, real-click play of every game checked against the page's own rules, the double press, reload recovery of a saved hand and of craps chips, the phone fit (emulation), and the cross-page links.
- Not verified: physical phones and real-GPU frame rates.

# RetroArcade Grand

The Grand entrance opens into the [3D arcade and sports pavilion](arcade/) or the [walkable casino](arcade/lounge.html). Review development is on `feat/luxury-arcade-production` and [PR #7](https://github.com/DaCameraGirl/RetroArcade/pull/7). See the [production handoff](ARCADE_3D_HANDOFF.md) for gameplay evidence and review status.

<div align="center">

![JavaScript](https://img.shields.io/badge/JavaScript-64.6%25-F7DF1E?style=for-the-badge&logo=javascript&logoColor=black)
![CSS](https://img.shields.io/badge/CSS-30.5%25-1572B6?style=for-the-badge&logo=css&logoColor=white)
![HTML](https://img.shields.io/badge/HTML-4.9%25-E34F26?style=for-the-badge&logo=html5&logoColor=white)

**A 30-cabinet arcade, sports pavilion, and casino with virtual credits**

</div>

---

## Grand casino

The casino directory opens nine classic slots, the three Grand Salon video slots, Video Poker, Five-Card Draw, Blackjack, Sic Bo, and Roulette. Slots and tables share a practice-credit balance stored in the browser. The Arcade doorway and navigation button return to the 3D arcade.

The walkable casino uses ivory and Nero Marquina marble, champagne brass, jewel lacquer and velvet under coffered ceilings, crystal chandeliers and warm pooled light. Each slot cabinet has a chasing bulb marquee and an animated topper: a scarab and sun disk, an aquarium dome, a jade mask with fronds, a ringed planet, a coiled dragon, a brilliant-cut diamond, swinging cherries, ruby sevens, and a moonlit gothic arch. Croupiers stand behind the card and dice tables and greet a seated guest. The bartender works the Grand Bar, and the player's avatar reaches to the felt when chips go down. The finishes and lighting are procedural. On the Low graphics preset, the casino uses lighter materials and fewer lights.

### The Grand Salon

Three 5×3 video slots stand along the slot lounge's north wall. They are a separate expansion with their own rules engine (`arcade/js/lounge/salon-slots.js`), so the nine classic cabinets are unchanged.

- **Aurora Cascade** pays 243 ways. Winning symbols shatter, new symbols drop in, and each cascade raises the multiplier ×1, ×2, ×3, ×5, ×8. The cabinet is a pearl-lacquer arched tower with moving aurora ribbons.
- **Lantern Festival** has 20 lines. Six or more lanterns start Hold & Spin: lanterns lock, three respins reset on every new lantern, and filling all 15 positions adds the 500× Grand. The cabinet is a vermilion pagoda with swaying paper lanterns.
- **Lucky Carousel** has 10 lines. A wild on reels 2–4 expands to fill its reel, leaving any ticket in place, and three tickets spin a prize wheel. The wheel on top of the cabinet turns with the on-screen bonus.

Each round is decided when the wager is taken. The animation replays the stored result, so pressing Spin again only fast-forwards it, and a reload pays the stored total once. Simulated returns are about 94–96% of practice credits wagered. Symbols, cabinets and sounds are procedural and original.

Each machine has a **Show rules & pays** panel. It holds a paytable in practice credits at the current bet, the feature instructions, the maximum win and the practice-credit note: practice credits have no cash value and cannot be bought or redeemed.

- `npm run test:salon` checks the rules, the in-machine paytable and the return to player. It replays one pinned Lucky Carousel round, a TICKET under an expanding WILD, and checks the payout and the painted screen. It also paints every animation phase in Node, without a browser.
- `npm run test:salon:browser` (`tests/casino-salon-qa.mjs`) plays each machine's feature in the page on desktop and in phone emulation, and checks credit accounting, reload recovery, each rules panel and the pinned Carousel round.
- `npm run test:casino` runs the casino regression and the Grand casino expansion check (`tests/casino-grand-expansion-qa.mjs`).
- `npm run footage:casino` renders deterministic 30 fps development footage of the casino with `tools/capture-casino-footage.mjs`. Set `ARCADE_PREVIEW` to capture a hosted build instead of the local checkout. The footage needs FFmpeg on the `PATH`, or its location in the `FFMPEG` variable.

## Classic catalog

The original browser games are available at [Classic games](classic.html).

| Area | Games |
|---|---|
| **Card Tables** | Klondike, Tri-Peaks, FreeCell, Pyramid |
| **Table Games** | Blackjack, Sic Bo |
| **Poker Tables** | Pogo-style poker rooms with Jacks or Better and 5-Card Draw |
| **Slot Machines** | RetroArcade Reels |
| **Classic Arcade** | Frog Crossing, Snake |

Klondike, Tri-Peaks, FreeCell, and Pyramid use card-table rules inside the full-width casino play area. Frog Crossing is a canvas arcade cabinet with coin/start controls, traffic, logs, lives, homes, score, and local hi-score. Blackjack is now a dedicated full-width table module with a felt table, dealer shoe, visible chips, bet controls, hit/stand/split/double actions, dealer play, Arcade Chips payouts, and longer win/lose/push result ceremonies. Poker Tables now opens through a room and table lobby with selectable rooms, visible table occupancy, seat buttons, table chat, table-entry ambience, and the existing poker engines mounted inside the chosen table. Jacks or Better is a dedicated video poker table with hold/draw controls, a paytable, and persisted Arcade Chips. 5-Card Draw is a dedicated poker table module with six seats, antes, cleaner card-back dealing, animated draw replacements, Web Audio shuffle/card/timer/win sounds, a visible timed betting round, bot calls/raises/folds, player call-or-fold responses, staged showdown, and persisted Arcade Chips. Sic Bo is now a dedicated dice-table module with a felt betting board, animated dice, chip balance, bet controls, single/total/triple betting zones, and Arcade Chips payouts. RetroArcade Reels is now a dedicated slot-machine module with a physical cabinet, animated reel strips, Arcade Chips balance, bet controls, hold buttons, paytable, win lights, and coin feedback. Snake is a dedicated Phaser 3/WebGL game module with a garden scene, sprite-based snake animation, collision scenery, particles, camera follow, score, and local hi-score. Placeholder mini-game loops are no longer listed as playable games.

---

## 🚀 Play Now

The [public site](https://dacameragirl.github.io/RetroArcade/) serves the approved `main` branch.

To run the Grand review branch locally, serve the repository over HTTP.
```bash
git clone https://github.com/DaCameraGirl/RetroArcade.git
cd RetroArcade
git switch feat/luxury-arcade-production
python -m http.server 8000
```

Open [the local Grand entrance](http://localhost:8000).

---

## 🛠️ Built With

- **JavaScript** – Game logic & interactions
- **Phaser 3** – 2D/2.5D arcade runtime for Snake and future cabinet games
- **Dedicated game modules** – Blackjack, Poker, Sic Bo, Slots, and Snake now mount inside the shared RetroArcade shell
- **CSS** – Retro arcade styling
- **HTML** – Clean, semantic markup

No build step. GitHub Pages loads Phaser from a pinned CDN script, then each dedicated game module owns its own scene. The shell Back button returns to the main arcade floor, and Pause now toggles the shell timer, pause overlay, and supported mounted game timers.

---

<div align="center">
<sub>🕹️ Built by <a href="https://github.com/DaCameraGirl">DaCameraGirl</a></sub>
</div>

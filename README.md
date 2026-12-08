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

Three video slots stand along the slot lounge's north wall. Each has its own reel layout, bonus game, screen shape, scenery, sounds and cabinet. They use their own rules engine (`arcade/js/lounge/salon-slots.js`), so the nine classic cabinets are unchanged.

- **Aurora Cascade** is a 6×5 cluster game under a celestial sky. Five or more touching symbols pay anywhere. Winning clusters shatter, crystals fall in, and each cascade raises the multiplier from ×1 to ×12. Four or more COMETs launch the **Celestial Voyage**: 9 free spins in which the multiplier keeps climbing to ×30 and never resets. Three COMETs add 3 spins, up to 20. Each winning cascade lights a star of the Wanderer constellation, and all ten pay 50× the bet. The cabinet is a pearl arched tower with a tall curved screen and an arched upper display of the aurora and the constellation.
- **Lantern Festival** is a 5×4 game with 40 lines, set at a palace with floating lanterns and a golden dragon. Six lanterns open the palace doors to a 20-position **Hold & Spin** court. Respins reset to three on every new lantern, a golden DRAGON lantern collects every locked value, and a full court adds the 1,000× Grand. Three PEARLs open the **Treasure Chamber**: the guest opens chests one at a time until COLLECT. The prizes are fixed when the spin is taken; the guest's choice only decides which chest reveals each one. The cabinet is a vermilion pagoda with two screens: the reels below, and above them the palace sky with the dragon circling the jackpot plaques.
- **Lucky Carousel** turns its 3-4-5-4-3 reels (720 ways) on a curved carnival drum. A WILD on reels 2–4 expands over its reel; a TICKET on that reel stays a TICKET and still counts. Three TICKETs pull the **Prize Wheel**. UPGRADE climbs to the Golden Wheel, JACKPOT to the Jackpot Ring, and RIDE starts the **Carousel Ride**: 8 free spins in which every expanded reel stays wild. Four TICKETs start on the Golden Wheel. Each wheel is a ring of the enormous three-ring 3D wheel above the cabinet. During the wheel bonus the screen steps aside and the camera turns to the physical wheel.

Bonus stages take over the whole screen, and the seated camera moves between the seat, the cabinet screen and the Carousel wheel. Some moments wait for the guest: launching the voyage, picking a chest, pulling the wheel. These waits never change a payout, and each one passes on its own after 9 seconds. Each round is decided when the wager is taken. The animation replays the stored result, so pressing Spin during play only fast-forwards it, and a reload pays the stored total once. With reduced motion (the setting or the system preference), the camera cuts instead of moving and the scenery calms down. Symbols, scenery, cabinets and sounds are procedural and original.

Simulated over 400,000 spins per machine, at the default bet:

| Machine | Return | Hit rate | Bonus frequency | Max win |
|---|---|---|---|---|
| Aurora Cascade | 94.4% | 28% | Voyage 1 in 81 | 5,000× |
| Lantern Festival | 94.2% | 55% | Hold & Spin 1 in 198, Chamber 1 in 154 | 2,500× |
| Lucky Carousel | 95.2% | 63% | Wheel 1 in 95, Ride 1 in 580 | 2,500× |

Each machine has a **Show rules & pays** panel. It holds a paytable in practice credits at the current bet, the feature instructions, the maximum win and the practice-credit note: practice credits have no cash value and cannot be bought or redeemed.

- `npm run test:salon` checks every rule (clusters and gravity, the voyage ladder and constellation, lines, Hold & Spin and dragons, the chamber, ways, the wheel ladder and the ride), the in-machine paytables, and the returns. It also replays one pinned Lucky Carousel round, a TICKET under an expanding WILD, and checks the payout and the painted screen. Finally it paints every stage of all three machines in Node, at full and reduced effects, passing every gate and the skip path, without a browser.
- `npm run test:salon:browser` (`tests/casino-salon-qa.mjs`) plays every bonus in the page and passes each wait with a real click: the voyage launch, chest picks and wheel pulls. It checks the 3D wheel stage, credit accounting, reload recovery, each rules panel, the pinned Carousel round, reduced effects and the phone layout in emulation. It saves a screenshot of every stage.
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

# 🕹️ RetroArcade

> **3D arcade development:** The `arcade-3d` branch contains the 30-cabinet RetroArcade 3D resort at [`arcade/`](arcade/). See [`ARCADE_3D_HANDOFF.md`](ARCADE_3D_HANDOFF.md) for implementation and QA evidence. The production casino on `main` is unchanged.

<div align="center">

![JavaScript](https://img.shields.io/badge/JavaScript-F7DF1E?style=for-the-badge&logo=javascript&logoColor=black)
![CSS](https://img.shields.io/badge/CSS-1572B6?style=for-the-badge&logo=css&logoColor=white)
![HTML](https://img.shields.io/badge/HTML-E34F26?style=for-the-badge&logo=html5&logoColor=white)
![Phaser 3](https://img.shields.io/badge/Phaser_3-8B5CF6?style=for-the-badge)

**Retro casino arcade floor with honest playable rooms and cabinet/table rebuilds in progress**

</div>

---

![RetroArcade casino floor with Card Tables, Table Games, Poker Tables, Slot Machines and Classic Arcade](docs/screenshots/casino-floor-2026-11-27.jpg)

<sub>Main floor as captured on 2026-11-27 (commit d13b43e).</sub>

## Playable Casino Floor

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

**Live demo:** https://dacameragirl.github.io/RetroArcade/

Or clone and open locally:
```bash
git clone https://github.com/DaCameraGirl/RetroArcade.git
cd RetroArcade
# then open index.html in your browser
```

---

## 🧊 RetroArcade 3D (in development)

A walkable 3D arcade is being built on the `arcade-3d` branch. Its public preview is the separate [RetroArcade-3D-Preview](https://github.com/DaCameraGirl/RetroArcade-3D-Preview) repo, playable at https://dacameragirl.github.io/RetroArcade-3D-Preview/arcade/. The casino on `main` described here is unchanged by that work.

---

## 🛠️ Built With

- **JavaScript** – Game logic & interactions
- **Phaser 3** – 2D/2.5D arcade runtime for Snake and future cabinet games
- **Dedicated game modules** – Blackjack, Poker, Sic Bo, Slots, and Snake now mount inside the shared RetroArcade shell
- **CSS** – Retro arcade styling
- **HTML** – Clean, semantic markup

No build step. GitHub Pages loads Phaser from a pinned CDN script, then each dedicated game module owns its own scene. The shell Back button returns to the main arcade floor, and Pause now toggles the shell timer, pause overlay, and supported mounted game timers.

---

## Status and license

The casino floor is live on GitHub Pages and in active development. Chips are play money only (Arcade Chips), nothing can be bought or cashed out. This repository has no LICENSE file, so no license is granted.

---

<div align="center">
<sub>🕹️ Built by <a href="https://github.com/DaCameraGirl">DaCameraGirl</a></sub>
</div>

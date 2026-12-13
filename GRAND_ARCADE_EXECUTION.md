# Grand Retro Arcade — Persistent Execution Checklist

**Branch:** `feat/production-gameplay-overhaul-5games`  
**PR:** #10 (`https://github.com/DaCameraGirl/RetroArcade/pull/10`)  
**Base Commit:** `b21d96e`  
**Production Safety:** Do NOT merge into `main` or modify production until owner approves.

---

## Completed Tasks
- [x] Shared mobile-first `TOUCH_LABELS` across all 30 games (`arcade/js/main.js`)
- [x] Fixed `special` action keymap + mobile scroll prevention (`arcade/js/core/input.js`)
- [x] Avatar hand proportion refinement (`0.86`) + `attachArcadePlayerAvatar` helper (`arcade/js/lobby/avatar.js`)
- [x] Persistent `clawInventory` save storage (`arcade/js/core/save.js`)
- [x] **Grand Hoops** complete overhaul (`neon_hoops.js`) — verified 25/25 suite
- [x] **Grand Slam Tennis** overhaul (`grand_slam_tennis.js`) — fixed inverted Z, lob, deuce/advantage
- [x] **Championship Bowling** overhaul (`neon_bowling.js`) — ball scale, release sync, smooth camera
- [x] **Rhythm Beatdown** redesign (`rhythm_beatdown.js`) — luxury stage, tutorial, 5 tracks, beginner fail-protection, calibration, results
- [x] **Grand Claw Boutique** redesign (`claw_crane_mania.js`) — glass cabinet, chrome gantry, Royal Cheetah Plush, shared plush geos (`-338` geos), operator avatar
- [x] **Air Hockey** virtual joystick fix (`neon_air_hockey.js`)
- [x] **Royal Greens Golf** mobile `CLUB` button fix (`royal_greens_golf.js`)
- [x] **30 / 30** avatar coverage across all arcade games
- [x] **Whack-a-Bot** 5 distinct AI bots: ChatGPT, Claude, Gemini, DeepSeek, Copilot (`whack_a_bot.js`)
- [x] **Swarm Strike** Sector 6 Solar Citadel + `titan` species (`swarm_strike.js`)
- [x] **Orbit Siege** lower deck brass trim + 4 defensive energy pylons (`orbit_siege.js`)
- [x] Grand Casino rules & payout tests (`test:salon`, `test:observatory`) passing

---

## Active Queue (Execute Continuously)

### Batch 1 — Finish Remaining 3
- [x] **Garden of Doom** (`garden_of_doom.js`): verified `fitBoardCamera()` mobile framing + functional advancement to level 2
- [x] **Spore Runner** (`spore_runner.js`): tightened dash `moveClock` snap + `0.78s` corner-turn buffer + verified responsive dash & move
- [x] **Ping Pong** (`neon_pong.js`): verified sculpted paddle proportions & clean mobile load

### Cross-Browser Testing
- [x] Install Playwright Firefox binary (`npx playwright install firefox` — Firefox 159.0 installed)
- [x] **Chromium, Firefox 159, and WebKit** mobile entrance + Grand Casino lounge all **PASS (`errs=0`)** (`qa/cross-browser/report.json`)

### Batch 2 — Flagship Sports Deep Functional Verification
- [x] Basketball: movement, dribbling, jump shot scoring verification (`overhaul-5games-qa.mjs`)
- [x] Bowling: approach, release, pin settle & strike frame advance verification (`batch2-sports-qa.mjs`)
- [x] Tennis: serve, rally, lob, deuce → ad → game verification (`batch2-sports-qa.mjs`)
- [x] Golf: club switch (mobile `CLUB`/`alt`), swing & hole completion (`lv=2`) (`batch2-sports-qa.mjs`)
- [x] Pool: mobile entry & `SHOOT`/`SPIN` controls verification (`batch2-sports-qa.mjs`)

### Batch 3 — Arcade Action
- [x] Air Hockey: avatar visibility + striker movement + fire strike verification (`batch3-4-qa.mjs`)
- [x] Skee-Roll: mobile entry & touch controls verification (`batch3-4-qa.mjs`)
- [x] Cosmic Pinball: mobile entry & touch controls verification (`batch3-4-qa.mjs`)
- [x] Rhythm Beatdown: timing sync + tutorial + beginner fail protection + lane input verification (`batch3-4-qa.mjs`)

### Batch 4 — Motors, Claw, Whack, Shuffleboard
- [x] Whack-a-Bot: 5 distinct AI characters (`chatgpt`, `claude`, `gemini`, `deepseek`, `copilot`), hit detection & scoring (`batch3-4-qa.mjs`, `whack-ai-bots-qa.mjs`)
- [x] Apex GP: vehicle handling & driver animation check (`batch3-4-qa.mjs`)
- [x] Turbo Drift GP: steering, drifting & mobile controls (`shots=1 score=36`) (`batch3-4-qa.mjs`)
- [x] Shuffleboard: aiming, release & scoring check (`batch3-4-qa.mjs`)

### Batch 5 — Luxury Casino & Remaining Games
- [x] Exotic 3D slot machine room verified (`salon-aurora`, `salon-lantern`, `salon-carousel` — `test:salon` PASS)
- [x] Virtual-credit integrity & payout regression verification (`test:observatory` PASS + `lounge-credits-qa.mjs` PASS: 1234→1224 persisted, jackpot 5000→5001)
- [x] Dual-arm reactive avatar animation upgrade (`Walking`/`Idle` transitions + `fire`/`alt` arm gestures wired across all 16 classic/shooter games)
- [x] Casino mobile touch labels updated from `A/B` to `PLAY/VIEW` (`arcade/lounge.html`) and arcade shell defaults to `ACT/ALT` (`arcade/index.html`)

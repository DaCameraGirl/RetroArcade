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
- [ ] Fix `batch1-crossbrowser-qa.mjs` root `/` path bug & verify Chromium + Firefox + WebKit PASS

### Batch 2 — Flagship Sports Deep Functional Verification
- [ ] Basketball: movement, dribbling, jump shot scoring verification
- [ ] Bowling: approach, release, pin settle & 10-frame scoring verification
- [ ] Tennis: serve, rally, lob, deuce/advantage/set verification
- [ ] Golf: club switch, swing, hole completion verification
- [ ] Pool: aiming, power, shot release verification

### Batch 3 — Arcade Action
- [ ] Air Hockey: avatar visibility + striker movement verification
- [ ] Skee-Roll: aiming consistency + release + scoring verification
- [ ] Cosmic Pinball: flipper responsiveness + plunger + scoring verification
- [ ] Rhythm Beatdown: timing sync + tutorial + beginner fail protection verification

### Batch 4 — Motors, Claw, Whack, Shuffleboard
- [ ] Whack-a-Bot: verify all 5 AI characters (`chatgpt`, `claude`, `gemini`, `deepseek`, `copilot`), hit detection & scoring
- [ ] Apex GP: vehicle handling & driver animation check
- [ ] Turbo Drift GP: steering, drifting & mobile controls check
- [ ] Shuffleboard: aiming, release & scoring check

### Batch 5 — Luxury Casino & Remaining Games
- [ ] Exotic 3D slot machine room audit & mobile polish (`salon-*`, `lounge/*`)
- [ ] Virtual-credit integrity & payout regression verification
- [ ] Refresh Netlify draft preview & verify latest PR #10 CI matrix green

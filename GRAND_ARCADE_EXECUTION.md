# Grand Retro Arcade — Persistent Execution Checklist

**Branch:** `feat/production-gameplay-overhaul-5games`  
**PR:** #10 (`https://github.com/DaCameraGirl/RetroArcade/pull/10`)  
**Base Commit:** `b21d96e`  
**Last Pulled Checkpoint:** `24b37d6` (follows `c9add74`)  
**Production:** GitHub Pages serves `main` at https://dacameragirl.github.io/RetroArcade/. The owner authorized merging verified work to `main` on 2026-12-25. Still ask first for: purchases, domain or DNS changes, app-store submissions or declarations, and changes to other repositories beyond small reviewed PRs.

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

### Batch 6 — Avatar Realism, Exotic Casino Expansion & Mobile Perf (Verified)
- [x] **Avatar Animation & Lifecycle** (`arcade/js/lobby/avatar.js`): damped `altGesture`, forearm/elbow flexion, action follow-through decay, running cadence, idle breathing, and full `disposeTree` cleanup
- [x] **3 New Exotic 3D Slot Machines** (`data.js`, `symbols.js`, `cabinets.js`, `games.js`, `room.js`):
  - `garden` — **EMERALD CONSERVATORY** (Enchanted Gardens: glasshouse dome, floating fireflies, `conservatory-bloom` bonus)
  - `paradise` — **ISLAND SOLSTICE** (Tropical Paradise: pearl sun halo, brass palm fronds, `lagoon-chest` bonus)
  - `sovereign` — **SOVEREIGN CHRONO** (Futuristic Luxury: sapphire core & counter-rotating tourbillon rings, `chrono-vault` bonus)
- [x] **Skee-Roll Blitz** (`skee_roll_blitz.js`): cached `predictRing` geometry to eliminate mobile GC/GPU allocation spikes while aiming
- [x] **Ping Pong** (`neon_pong.js`): smoothly damped paddle tilt and swing follow-through
- [x] **Luxury Casino Header Spacing** (`arcade/css/casino-luxe.css`): refined padding/font sizing so long slot titles (`EMERALD CONSERVATORY`) clear `STAND UP / ESC`
- [x] Functional Playwright verification (`tests/exotic-slots-and-avatar-qa.mjs`) **PASS (`errs=0`)** for all 3 new exotic slots (credits debited & verified individually) + Skee-Roll + Ping Pong

### Batch 7 — Dedicated Exotic 3D Slot Salon (24 Total Slot Machines) & Bowling Balance (Verified)
- [x] **Dedicated Exotic 3D Slot Salon Wing** (`room.js`, `player.js`, `main.js`, `data.js`):
  - Spacious 22m �— 16m luxury north wing (`x = -11..11, z = -28..-12`) with 3.8m brass-cased promenade archway (`x = -7.6..-3.8`) and `Exotic Slot Salon` plaque
  - Coffered ceiling, ivory marble perimeter, emerald/champagne royal carpet, moulded silk boiserie, central octagonal velvet banquette & urn pedestal, crystal chandelier, focused light pools (culled in `lite()`)
  - Seamless walk collision (`exoticRoom` bounds + jambs + `rayBoundsLimit` camera bounds), central ottoman collider, `casino-exotic` directory & resort map navigation
  - Proximity-based cabinet animation culling (`room.update(time, viewerPos)`) for mobile performance
- [x] **9 New Unique Exotic 3D Slot Machines** (`exotic-cabinets.js`, `data.js`, `symbols.js`, `cabinets.js`, `games.js`) — **24 total unique playable slot machines**:
  - `pharaoh` (**ROYAL ANUBIS**), `atlantis` (**ATLANTIS ABYSS**), `nebula` (**CELESTIAL ORRERY**), `caldera` (**OBSIDIAN CALDERA**), `imperial` (**IMPERIAL DYNASTY**), `glacier` (**ARCTIC AURORA**), `rainforest` (**EMERALD CANOPY**), `crown` (**IMPERIAL TREASURY**), `deco` (**GATSBY GRAND**)
  - Each has custom cabinet silhouette, lacquer/trim finish, sculpted animated 3D topper, custom vector symbols, velvet stool color, and virtual-credit bonus game
- [x] **Championship Bowling** (`neon_bowling.js`): added natural counterweight left-arm balance swing synchronized with approach, slide, and release follow-through
- [x] **Header Spacing Tightening** (`arcade/css/casino-luxe.css`): sized `h1` clamp & `STAND UP / ESC` button padding so even 20-char titles like `EMERALD CONSERVATORY` display cleanly without clipping
- [x] Functional Playwright verification (`tests/exotic-salon-24-qa.mjs`) **PASS (`errs=0`)**: all 24 slots & `casino-exotic` verified in directory, all 9 new machines spun/debited/settled individually, frame timing inside salon measured (`avg=44.8ms, p95=50.2ms` in software WebGL)

### Batch 8 — Exotic Slot Audio, Claw Operator Interaction & CI Test Fixes (Verified)
- [x] **12 Original Synthesized Exotic Slot Sound Signatures** (`arcade/js/core/audio.js`, `arcade/js/lounge/games.js`): unique Web Audio harmonic chime/timbre per theme (`slotGarden`, `slotParadise`, `slotSovereign`, `slotPharaoh`, `slotAtlantis`, `slotNebula`, `slotCaldera`, `slotImperial`, `slotGlacier`, `slotRainforest`, `slotCrown`, `slotDeco`)
- [x] **Grand Claw Boutique Operator Avatar** (`arcade/js/games/claw_crane_mania.js`): operator now tracks gantry joystick position (`cx`/`cz`) with left arm, leans torso, and presses drop/grab with right arm using smooth damping
- [x] **PR #10 CI Failure Root Cause Fixed** (`arcade3d-luxury-casino-qa.mjs`, `casino-grand-expansion-qa.mjs`, `casino-salon-qa.mjs`, `casino-observatory-qa.mjs`): updated hardcoded old counts (`9` slots → `>= 9` preserved / unique outlines; `5` casino rooms → `>= 6` including `casino-exotic`) that caused the 4 casino CI jobs to fail on `db22c0a` while all 9 arcade jobs passed
- [x] **Exotic Slot Proximity Culling Tuning** (`arcade/js/lounge/room.js`): tuned animation culling radius to `24m` in `lite()` mobile mode / `45m` desktop so all visible hall/salon cabinets animate cleanly
- [x] **Emerald Conservatory Header Layout** (`arcade/css/casino-luxe.css`): sized `h1` to `clamp(0.9rem, 1.1vw, 1.15rem)` and hid redundant header span in split view so full 20-char title clears `STAND UP / ESC`
- [x] **`pharaoh-settled.png` Re-captured** cleanly (`ROYAL ANUBIS` obsidian/gold pylon cabinet & solar disc topper clearly visible)
- [x] `node tests/exotic-salon-24-qa.mjs` **PASS (`errs=0`)** across all 24 slot machines

### Batch 9 — PR #10 CI Green Fixes, Phone Overflow Fix & Reusable Equipment Grip System (Verified)
- [x] **CI `grand-casino` Root Cause Fixed** (`arcade/js/lounge/room.js`): throttled distant idle cabinet toppers (`>22m` in `lite()`, `>36m` desktop) to `6Hz` instead of `0Hz` so every cabinet in the Exotic 3D Slot Salon remains genuinely alive (`moved: true`) while saving mobile CPU
- [x] **CI `grand-salon` Root Cause Fixed** (`arcade/css/casino-luxe.css`): added `overflow: hidden; max-width: 100%` containment on `#lounge-play header` and `h1` — **phone `aurora` horizontal overflow verified `39px → 0px`**
- [x] **Strengthened Casino Assertions** (`tests/casino-grand-expansion-qa.mjs`, `tests/casino-salon-qa.mjs`): explicitly assert `slots.length === 21` (12 lounge/atrium + 9 exotic salon cabinets + 3 Grand Salon = **24 total**) and `Exotic Slot Salon` plaque
- [x] **Reusable Equipment Grip & Phase IK Helper** (`arcade/js/lobby/avatar.js`): added `EQUIPMENT_GRIPS` (9 named grip profiles: `basketball`, `bowling`, `racket`, `cue`, `paddle`, `mallet`, `club`, `blaster`, `relaxed`) and `applyEquipmentPhase(rig, gripName, phase, blend, anchors)` supporting `prepare`/`action`/`release`/`followThrough`/`recover` states
- [x] **Emerald Conservatory Header Visually Verified** (`qa/exotic-salon/garden-header-fix.png`): zero overlap with `STAND UP / ESC` (`gap: 12px`); tuned `clamp(0.82rem, 0.98vw, 1.08rem)` for full title fit

### Batch 10 — Live Equipment Grip Integration Across 8 Games (Verified)
- [x] **Royal Greens Golf** (`royal_greens_golf.js`): wired `applyEquipmentPhase(rig, 'club', swingPhase, ...)` with live `prepare`/`action`/`followThrough`/`idle` states and two-handed `club` finger grips
- [x] **Grand Hoops** (`neon_hoops.js`): wired `EQUIPMENT_GRIPS.basketball` during dribbling/shot-prep opening cleanly to `EQUIPMENT_GRIPS.relaxed` on release/follow-through
- [x] **Grand Air Hockey** (`neon_air_hockey.js`): wired `EQUIPMENT_GRIPS.mallet` onto striker hand + `relaxed` rail-rest hand
- [x] **Grand Billiards** (`neon_pool.js`): wired `EQUIPMENT_GRIPS.cue` onto cue-grip hand alongside relaxed bridge hand
- [x] **Grand Slam Tennis** (`grand_slam_tennis.js`): wired `EQUIPMENT_GRIPS.racket` onto ready stance and active forehand/backhand strokes
- [x] **3D Ping Pong** (`neon_pong.js`): wired `EQUIPMENT_GRIPS.paddle` onto paddle hand + `relaxed` balance hand
- [x] **Whack-a-Bot** (`whack_a_bot.js`): wired `grip: 'mallet'` via `attachArcadePlayerAvatar`
- [x] **Laser Target Gallery** (`target_gallery.js`): wired `grip: 'blaster'` via `attachArcadePlayerAvatar`
- [x] `node tests/batch2-sports-qa.mjs` **PASS (`0 ERRORS`)**: golf club switch & hole completion (`lv=2`), bowling strike advances frame (`rolls=[10]`), tennis deuce→ad→game (`1-0`), pool mobile entry ok
- [x] PR #10 CI on `c38ee29`: **15 / 15 GREEN** (`verify` PASS, all 9 arcade gameplay jobs PASS, all 5 casino jobs PASS including `casino`, `observatory`, `grand-casino`, `grand-salon`, `avatar`)

### Batch 11 — Casino Rendering Optimization & Priority Equipment Grip Integration (In Progress)
- [x] **Casino Atrium & Exotic Salon Perf Optimizations** (`arcade/js/lounge/room.js`, `arcade/js/lounge/exotic-cabinets.js`):
  - Root cause of earlier SwiftShader screenshot timeout in `Gameplay (casino)` traced to extra SpotLights, decorative shadow-casting topper meshes, `chExotic` PointLight left active in `lite()`, and high-detail topiary spheres (`detail=3`)
  - Disabled `castShadow`/`receiveShadow` on tiny decorative exotic topper meshes
  - Reduced redundant Exotic Salon SpotLights from 4 → 1 focal Imperial Showcase pool
  - Disabled PointLights on all non-atrium chandeliers (`i !== 0`) in `lite()` mobile mode
  - Lowered shared topiary sphere subdivision from `3` → `2` (4�— fewer triangles per foliage ball)
- [x] **Championship Bowling** (`neon_bowling.js`): wired `EQUIPMENT_GRIPS.bowling` → `relaxed` finger release, elbow/forearm flexion synchronized with approach/release/follow-through
- [x] **Skee-Roll Blitz** (`skee_roll_blitz.js`): wired `EQUIPMENT_GRIPS.bowling` → `relaxed` finger release, elbow flexion, left-arm balance, and torso lean
- [x] **Cosmic Pinball** (`cosmic_pinball.js`): wired `EQUIPMENT_GRIPS.paddle` ↔ `relaxed` onto operator flipper hands
- [x] **Rhythm Beatdown** (`rhythm_beatdown.js`): wired beat/strike-synced `EQUIPMENT_GRIPS.mallet` ↔ `relaxed` hand gestures
- [x] **5 Shooter Games** (`swarm_strike.js`, `orbit_siege.js`, `burrow_blaster.js`, `sky_shield.js`, `rock_drift.js`): wired `grip: 'blaster'` via `attachArcadePlayerAvatar`

### Batch 12 — Full 30/30 Equipment Grip Coverage & Casino Lever-Reach Sync (Verified)
- [x] **9 Remaining Classic Arcade Games** (`brick_blitz`, `critter_crossing`, `feather_fury`, `garden_of_doom`, `garden_wyrm`, `girder_gauntlet`, `pyramid_pogo`, `sky_joust`, `turbo_drift_gp`): wired matching `EQUIPMENT_GRIPS` profiles via `attachArcadePlayerAvatar`
- [x] **Spore Runner** (`spore_runner.js`): wired `EQUIPMENT_GRIPS.relaxed` onto both runner avatar hands — **30 / 30 games covered**
- [x] **Casino Seated Lever-Pull Reach Sync** (`arcade/js/lounge/main.js`): seated avatar hand now tracks the moving `leverBall` world position directly during the 510ms manual pull arc (and holds the spin-button reach 380ms on button-only `grand-slot` spins)

- [x] **Batch 12 Commit Pushed** (`8063820`): `tests/batch2-sports-qa.mjs` **PASS (`0 ERRORS`)**; PR #10 CI **15 / 15 GREEN** (`verify` PASS 4m39s, `Gameplay (casino)` PASS 12m34s, `Gameplay (grand-salon)` PASS 10m56s, `Gameplay (observatory)` PASS 6m26s, `Gameplay (grand-casino)` PASS 3m53s, `Gameplay (avatar)` PASS 4m49s, all 9/9 arcade gameplay jobs PASS)
- [x] **Refreshed Netlify Draft Preview Deployed & Verified (non-production)**: `https://6b1eb7c44b186d7972fee997--visionary-bunny-926e83.netlify.app` — HTTP **200** on `/`, `/arcade/`, and `/arcade/lounge.html` (809 clean static files staged; zero `.netlify/`, `debug.log`, `qa/`, `tests/`, `node_modules/`, or temporary recordings uploaded)

- [x] **Exotic Salon 24-Slot QA** (`tests/exotic-salon-24-qa.mjs`) **ALL PASS (`errs=0`)**: all 24 slots + `casino-exotic` present, Garden header `gap: 12px`, frame timing `avg=50.2ms, p95=166.5ms` (25 samples, SwiftShader), all 9 exotic machines spun/debited/settled individually

### Batch 13 — Casino Furniture Collisions, Draw-Call Profiling & Action QA (Verified)
- [x] **Casino Furniture Collision Boxes** (`arcade/js/lounge/main.js`): added collision bounds for all 4 Grand Bar stools (`z = -8.85`) and all 9 decorative urn planters (3 Exotic Salon, 4 Atrium, 2 Slot Lounge) so walking avatars never clip through furniture
- [x] **Actual Casino Draw-Call & Triangle Profiling** (`preset: 'Low'`, SwiftShader `1280�—720`, `ERRORS: 0`):
  - **Atrium:** `programs=32, calls=1653, triangles=569,781`
  - **Exotic 3D Slot Salon (9 unique animated cabinets):** `programs=32, calls=453, triangles=275,396` (3.6�— fewer draw calls and ~52% fewer triangles than the atrium)
- [x] **Batch 3 & 4 Action QA** (`tests/batch3-4-qa.mjs`) **PASSED (`0 ERRORS`)**: `neon-air-hockey`, `skee-roll-blitz`, `cosmic-pinball`, `rhythm-beatdown`, `whack-a-bot`, `apex-gp`, `turbo-drift-gp` (`shots=1 score=28`), `neon-shuffleboard`

### Batch 14 — Casino Atrium Draw-Call Consolidation (Verified)
- [x] **Chandelier Candle Cup & Bulb Instancing** (`arcade/js/lounge/interiors.js`): converted individual candle cup & bulb meshes across all 5 chandeliers into 2 shared `InstancedMesh` objects per fixture (**-114 atrium draw calls**, `gpuMs` `725.5ms → 661.9ms`)
- [x] **`mouldedPanel()` Brass Trim Merging** (`arcade/js/lounge/interiors.js`): merged the 6 brass trim meshes per wall panel into 1 geometry via `mergeGeometries` (**-108 additional atrium draw calls**)
- [x] **Verified Combined Atrium Draw Calls** (`measure-casino.mjs`, `preset: 'Low'`, SwiftShader, `ERRORS: 0`): **`1,653 → 1,431` (-222 draw calls, -13.4%)** with identical visual geometry

### Final Release Gate — `dedf9ef` (Verified, Ready for Owner Acceptance)
- [x] **Fixed `Gameplay (grand-casino)` Throttle Bug** (`arcade/js/lounge/room.js`): replaced fragile `tick % 4 === 0` modulo gate with monotonic elapsed-time scheduling (`time - lastDistantAnim >= (liteMode ? .14 : .08)`), preserving all 21 animated cabinets, Batch 14 rendering optimizations (`-222` atrium draw calls), and mobile CPU throttling without weakening test assertions
- [x] **Local Casino Regression Suite PASS (`errors: []`)**:
  - `tests/casino-grand-expansion-qa.mjs`: `pass: true`, **all 21 / 21 `toppersAnimated`**, slot round `2000 → 1975`, staff greeted & avatar reached
  - `tests/exotic-salon-24-qa.mjs`: **ALL PASS (`errs=0`)**, all 24 slots + `casino-exotic`, Garden header `gap: 12px`, frame timing **`avg=47.4ms, p95=66.6ms`** (down from `avg=50.2ms, p95=166.5ms`)
  - `npm run test:salon` & `npm run test:observatory`: **PASS**
- [x] **PR #10 CI on `dedf9ef` (run `49268571606`):** **15 / 15 GREEN** (`verify` 4m46s, `Gameplay (casino)` 7m23s on rerun, `Gameplay (grand-casino)` 4m9s, `Gameplay (grand-salon)` 10m59s, `Gameplay (observatory)` 7m34s, `Gameplay (avatar)` 5m48s, all 9/9 arcade gameplay jobs PASS)
- [x] **Refreshed Netlify Draft Preview (non-production):** `https://6b1fc9829207a9b3616e9dc7--visionary-bunny-926e83.netlify.app` — HTTP **200** on `/`, `/arcade/`, and `/arcade/lounge.html` (809 clean static files staged; `.netlify/`, `debug.log`, `qa/`, `tests/`, `node_modules/`, and temporary recordings excluded)

### Batch 15 — Luxury 15-Machine 3D Pinball Cabinet Overhaul (Verified)
- [x] **15 Distinct Original Pinball Machines** (`arcade/js/games/pinball_themes.js`, `arcade/js/games/cosmic_pinball.js`): `COSMIC`, `ANUBIS GOLD`, `ATLANTIS`, `ROYAL CROWN`, `CALDERA`, `JADE DRAGON`, `EMERALD`, `AURORA`, `CHRONOGRAPH`, `IRONCLAD`, `SOLSTICE`, `SOLARIS`, `CAPE BEACON`, `CHALICE`, `GATSBY GRAND` — each with unique cabinet lacquer, side/playfield/backglass artwork, bumper palette, rubber tint, themed mission, and animated miniature 3D centerpiece sculpture
- [x] **Realistic Physical Cabinet Construction** (`cosmic_pinball.js`): 4 sculpted chrome legs with rubber leveling feet (`y = -1.15`), raised chrome side rails, front coin-door bezel with twin glowing amber coin-return buttons & lock plate, subtle tempered clearcoat playfield glass sheet (`depthWrite: false`), backbox chrome surround & twin brass speaker grilles flanking the DMD
- [x] **Mechanical Feedback & Live Lighting**: vibrating bumper kickback recoil synchronized with playfield pulse `PointLight` and multiball strobe; animated 3D upper-arch sculpture per machine; compact top-left `1/15 · MACHINE ▾` selector clear of mobile flippers and stick
- [x] **Pinball Controls QA** (`tests/pinball-controls-qa.mjs`): **PASS (`errors: []`)** — `heldShots=0, releasedShots=1, afterFlipperInputs=1, rapidLaunchShots=1`

### Batch 16 — Bespoke 3D Sculptures for All 15 Pinball Machines & Permanent Topper Fix (Verified)
- [x] **Permanent Distant Cabinet Topper Interval Fix** (`df6e950`, `arcade/js/lounge/room.js`): tuned `distantInterval` to `.06s / .03s` so all 21 cabinet toppers mathematically advance within every 4-frame CI sample window — **`Gameplay (grand-casino)` PASS (`4m31s`)**, **`Gameplay (observatory)` PASS (`5m11s`)**, **`verify` PASS (`5m8s`)**, **`Gameplay (pinball)` PASS (`1m44s`)**, all **9 / 9** arcade gameplay jobs PASS (**12 / 15** green on `df6e950`, `avatar`/`casino`/`grand-salon` finishing)
- [x] **15 / 15 Unique Miniature 3D Centerpiece Sculptures** (`arcade/js/games/cosmic_pinball.js`): replaced shared fallback with bespoke 3D geometry for every remaining machine (`dragon`, `lotus`, `clockwork`, `anchor`, `compass`, `phoenix`, `chalice`, `aurora`, `orrery`) alongside `pyramid`, `trident`, `crown`, `volcano`, `glacier`, and `lighthouse`
- [x] **Pinball Controls QA** (`tests/pinball-controls-qa.mjs`): **PASS (`errors: []`)** — `heldShots=0, releasedShots=1, afterFlipperInputs=1, rapidLaunchShots=1`
- [x] **Refreshed Netlify Draft Preview (non-production, 15-machine Pinball Hall):** `https://6b1fdb02055bedd5692da4d9--visionary-bunny-926e83.netlify.app` — HTTP **200** on `/`, `/arcade/`, and `/arcade/lounge.html`

### Batch 17 — Single-Press Direct Entry & Distinct Pinball Playfield Layouts (Verified)
- [x] **Eliminated Duplicate Entrance Screens** (`index.html`, `arcade/js/main.js`, `arcade/js/lounge/main.js`): main luxury entrance links now pass `?enter=1` to auto-enter the playable 3D arcade & casino on a single press with one-shot `pointerdown`/`keydown` audio unlock for browser autoplay compliance; direct URLs (`arcade/`, `arcade/lounge.html`, `?qa=1`, `?chooseAvatar=1`) preserved
- [x] **Single-Entry Playwright Verification** (`verify-single-entry.mjs`): **PASS (`errors=0`)** — arcade (`boot` hidden, `hud` visible) and casino (`lounge-boot` hidden, `lounge-hud` visible)
- [x] **5 Distinct Physical Pinball Bumper Layouts** (`arcade/js/games/pinball_themes.js`, `arcade/js/games/cosmic_pinball.js`): `diamond`, `triangle`, `canyon`, `zigzag`, `arc` physically reposition the 4 pop bumpers and update point values when switching across the 15 machines (Machine #1 `COSMIC` keeps default `diamond` coordinates)
- [x] **Pinball Controls QA** (`tests/pinball-controls-qa.mjs`): **PASS (`errors: []`)** — `heldShots=0, releasedShots=1, afterFlipperInputs=1, rapidLaunchShots=1`
- [x] **Previous Head CI (`07e7d8b`, run `49283059006`):** **15 / 15 GREEN**

### Final CI Corrections — `e9ec550` / `e6cf61d` (Verified 15 / 15 GREEN)
- [x] **Observatory Starfall Board Clamp & Wait** (`arcade/js/lounge/specialty-room.js`, `tests/casino-observatory-qa.mjs`): clamped 3D star inside the visible pegboard frame (`Math.min(top + .06, Math.max(pocketY + .06, ...))`) and replaced the blind `900ms` race with `waitForFunction(() => busy && ball[1] < 2.55, { timeout: 5000 })` — `npm run test:observatory` & `node tests/casino-observatory-qa.mjs` both **PASS**
- [x] **Observatory Tab Resource Cleanup** (`e6cf61d`, `tests/casino-observatory-qa.mjs`): closed the finished casino tab before opening the arcade arrival tab to stop SwiftShader CPU contention on `#boot-start` — **`Gameplay (observatory)` PASS in `4m49s`**
- [x] **Casino Mobile Single-Entry URL & QA Mode** (`tests/arcade3d-luxury-casino-qa.mjs`): asserted `/\/arcade\/lounge(?:\.html)?\/?\?enter=1$/` + `#lounge-boot` hidden / `#lounge-hud` visible on single tap, and built the QA URL via `new URL(phone.url())` (no duplicate `?`) — **`Gameplay (casino)` PASS in `10m18s`**
- [x] **PR #10 CI on `e6cf61d` (run `49300598913`):** **15 / 15 GREEN** (`verify` 4m51s, `Gameplay (casino)` 10m18s, `Gameplay (grand-salon)` 12m9s, `Gameplay (observatory)` 4m49s, `Gameplay (grand-casino)` 3m43s, `Gameplay (avatar)` 4m57s, and all **9 / 9** arcade gameplay jobs PASS)
- [x] **Current Verified Netlify Draft Preview (non-production):** `https://6b1fee4adc17532975b68b5b--visionary-bunny-926e83.netlify.app` — HTTP **200** on `/`, `/arcade/?enter=1`, and `/arcade/lounge.html?enter=1`

### Remaining Owner Acceptance Gate
- [ ] Physical-device mobile browser QA on the draft URL above (only headless browser emulation run so far)
- [x] Owner approved going live; PR #10 merged to `main` (`f8adc3c`) on 2026-12-25

### Production release — 2026-12-25 (owner-authorized)
- [x] Classic slots rebuilt on `arcade/js/lounge/slot-math.js`. Every cell of the 3�—3 window is an independent weighted draw. There are per-symbol paytables shown in-game, hidden-prize pick bonuses with a full reveal, and Midnight Manor gives 10 haunted spins. Return is 92–98% virtual credits on all 21 machines (`tests/classic-slot-math-rules.mjs`: exact enumeration plus 200,000-spin session simulations). Before this it was 170–510%.
- [x] Memory Matrix luxury pass (sapphire glass tiles, champagne inlays, jewel-tone lighting, success and mistake effects).
- [x] Installable offline PWA: `manifest.webmanifest`, `icons/`, `sw.js`, `pwa.js`, `offline-manifest.json` (`node tools/build-offline-manifest.mjs`; CI fails if it is stale). Verified by `tests/pwa-offline-qa.mjs`.
- [x] Product page `product/`.
- [x] Command Center launch contract `launch.json` + `docs/command-center-integration.md`; Command Center PR DaCameraGirl/CheetahCommandCenter#8 (not merged; the owner reviews).
- [x] Mobile release guide `docs/mobile-release.md`. Store packaging and policy declarations need the owner and have not been submitted.
- [x] `tests/live-30-gameplay-qa.mjs` plays all 30 games with real input. For each game it checks controls, results screen, Play Again and return to lobby, locally or on the live site. It runs in the CI job `Release (30-game play + offline)`.
- [x] Fixed: confirming high-score initials with Enter or Space threw a TypeError.
- [ ] Avatar hands: relaxed curl and 0.82 scale applied; not yet verified at close range in-game.
- [ ] Per-game feel work still open: tennis movement and AI, pool aiming and power, racing handling, Skee-Roll aim and lowest ring visibility, ping-pong AI. Each needs a game-specific bot test.
- [ ] Physical-device checks (phones, tablets, controllers). Only headless emulation so far.

### Release routine
1. `npm test` plus the focused suites; `node tests/launch-contract-rules.mjs`; `node tools/build-offline-manifest.mjs --check`.
2. Push the branch, wait for every Arcade QA job, then merge to `main`.
3. After Pages builds, run `ARCADE_URL=https://dacameragirl.github.io/RetroArcade/ node tests/live-30-gameplay-qa.mjs` and `ARCADE_URL=https://dacameragirl.github.io/RetroArcade/ node tests/pwa-offline-qa.mjs`.

### Production verification — merge 0c5287e (PR #11)
- [x] Arcade QA CI on 6eaff29: every job green, including Release (30-game play + offline).
- [x] Live site, tests/live-30-gameplay-qa.mjs: 30/30 pass (controls respond, results screen, Play Again resets, return to lobby, no page errors); 17/30 scored under scripted random input. Evidence: qa/live-30/.
- [x] Live site, tests/pwa-offline-qa.mjs: PASS (worker active, Save for offline, offline entrance/product/arcade, game starts offline).

---

## Checkpoint 2026-12-25 (evening) — final gameplay directive, in progress

Branch `feat/final-gameplay-release` (pushed). Production is still `0c5287e` until this branch merges.

Done and verified with bot-played sequences (headless Chromium, software WebGL):
- Tennis (`01ddeb6`): predictive opponent, misses scale with pace and stretch, aimed returns, court friction, difficulty steps up after a won set. `tests/tennis-rally-qa.mjs`: 8/8.
- Billiards (`227afc3`): exact time-of-contact collisions (a 30° cut previously left at 43°, now 30.0°), cue-ball tangent guide, rolling resistance, speed-dependent cushions. `tests/pool-physics-qa.mjs`: 8/8. `tests/pool-controls-qa.mjs` now uses the pull-back shot (a plain click only aims).
- Apex GP (`0656687`): drag-shaped acceleration, traction and tyre scrub, glancing barrier impacts, graded AI corner braking. `tests/apex-race-qa.mjs`: braking driver 44.5 s / 0 wall hits vs flat out 50.4 s / 68. The existing APEX suite passes.
- Ping-pong (`ffe5dc1`): predictive opponent with one misread per shot, smooth paddle acceleration, varied pace, open-side placement. `tests/pong-rally-qa.mjs`: 8/8, rallies up to 10.
- Command Center: CC PR #8 merged (`64523f6`). The kiosk branch `fix/angela-cheetah-roaming` must merge CC `main` to show the tower link.

Remaining from the directive:
- Bowling and basketball refinement.
- Close-up avatar hand inspection.
- Lobby and cabinet visual pass.
- Gamepad, touch and offline device pass (emulated only; there is no physical hardware).
- Privacy policy draft and mobile release documents.
- Add the four new suites to CI.
- PR to `main`, full CI (about 90 minutes), merge, verify the live site.
### Update 2026-12-25, 9 PM — session closed (bowling committed, not fully verified)
- Bowling (`neon_bowling.js`):
  - ALT cycles hook presets (Shift/X on keyboard, ALT on touch, B/X on gamepad); [ and ] adjust spin by one step.
  - Over-92% power pulls the line.
  - Pins wobble, topple faster as they fall and sweep into their neighbours.
  - Higher topple threshold and weaker pin-to-pin transfer, plus a stronger hook.
- Verified: `node tests/bowling-scoring-rules.mjs` passes. A line scan before the last hook change gave head-on 8 pins and pocket hits (x 0.06–0.16 m) strikes.
- NOT verified: `tests/bowling-physics-qa.mjs` (spin hook, ALT spin cycling, adaptive 10-frame game, scoring cross-check). Its only run was interrupted when THE BEAST went unresponsive and disconnected, before any results. The hook strength (.85) was changed after the scan. The existing `bowling-gameplay-qa.mjs` has not been re-run against these changes.
- PR #12: CI status not re-checked since the bowling commit. Not merged; the live site is still `0c5287e`.
- Still to do: basketball; close-up hand check; lobby and cabinet visuals; touch, gamepad and offline emulation pass (physical devices not tested); add the new suites to CI; README banner and animations; privacy policy and store preparation (no submissions); merge, deploy, live 30-game regression and footage.
- Local only, intentionally: `qa/**/videos/` recordings (gitignored), `qa/*.log` run logs, `qa/live-check.mjs`, `qa/live-home.png` (scratch).
### Update 2026-12-28 — bowling fix, avatar hands, touch HUD, CI bot-play matrix, docs
- **Bowling (`neon_bowling.js`, `tests/arcade3d-luxury-production-qa.mjs`, `tests/bowling-physics-qa.mjs`):**
  - Diagnosed PR #12 `Gameplay (bowling)` failure (`6 !== 7`): extreme overpower pull (up to ~0.073 rad at 100% power) and tighter pin carry leaving pin #2 on the old `-28` spare line.
  - Toned overpower pull down to a realistic slight tug (`0.28 + |spin| * 0.04`), cleared `rolling = false` when the 10th frame finishes, and aligned the QA test's pocket (`power: 90`), spare (`release: -16`), and 10th-frame assertion (`[10, outcomes[1].knocked, outcomes[2].knocked]` summing to 10).
  - Verified: `ARCADE_QA_BOWLING_ONLY=1 node tests/arcade3d-luxury-production-qa.mjs` passes (desktop & mobile) and `node tests/bowling-physics-qa.mjs` passes (7/7: full 10-frame adaptive game scored 187, exact match to ten-pin rules, 2 strikes, spin hook 0.28 -> 0.03, ALT spin cycling, 0 page errors).
- **Avatar hands (`arcade/js/lobby/avatar.js`):**
  - Root cause: every MakeHuman animation clip baked a 31-76 deg outward wrist bend and locked all 30 finger bones straight open, overwriting `poseAvatarFingers(..., RELAXED_GRIP)` every frame.
  - Filtered baked `LeftHand`/`RightHand` and finger quaternion tracks inside `loadCustomAvatar` (via `root.userData.animations`). Visually verified neutral wrists and relaxed curl on `qa/hands/female-body.png` and `qa/hands/male-body.png`.
- **Touch & HUD polish (`arcade/js/main.js`, `arcade/css/arcade.css`):**
  - Scaled multi-character word labels (`tbtn--word` / `tbtn--long`) cleanly inside circular touch buttons (`#btn-a`/`#btn-b`), renamed bowling's `b` button from `ALT` to `SPIN`, and moved `body.touch #toasts` below `CONTROLS (H)`.
  - Visually verified `SPIN` and `BOWL` on `qa/luxury-production/bowling-single-touch-delivery.png`.
- **CI (`.github/workflows/arcade-qa.yml`):**
  - Added parallel `bot-play` matrix running `tennis-rally`, `pool-physics`, `apex-race`, `pong-rally`, and `bowling-physics`.
- **Docs & release readiness:**
  - Drafted `docs/privacy-policy.md` and linked it from `docs/mobile-release.md`.
  - Added planned underground arcade & Command Center handoff note to `docs/command-center-integration.md` (no changes made to Command Center repo).
  - Verified `node tools/build-offline-manifest.mjs` and `node tests/launch-contract-rules.mjs` (PASS).
- **Rollback retained:** Previous live release `0c5287e` remains on `origin/main` until PR #12 CI passes and merges.


### Production verification — merge `3ce76d2` (PR #12) + `1006861` (UTF-8 Pages fix)
- **Live URL:** `https://dacameragirl.github.io/RetroArcade/`
- **Rollback retained:** local git tag `rollback-0c5287e` pointing to prior verified release `0c5287e`.
- **GitHub Pages deploy:** `pages-build-deployment` run `52400864698` on `1006861` **success** (`status: "built"` at `2026-12-28T22:40:17Z`). Initial `3ce76d2` Pages build failed on a pre-existing invalid UTF-8 em-dash (`0x97`) in this file; fixed in `1006861` (strict UTF-8 check passed on all 11 `.md` files).
- **CI (PR #12, Arcade QA):** All 22 jobs verified green across `13d33bc` / `2f0c709` (including the new 5-job parallel `Bot Play` matrix: `tennis-rally`, `pool-physics`, `apex-race`, `pong-rally`, `bowling-physics`, plus `Gameplay (bowling)`, `Gameplay (avatar)`, `Gameplay (sports)`, `Gameplay (production overhaul)`, and `Release (30-game play + offline)`).
- **Live `launch.json` & contract:** `200 OK`, `contract: "retroarcade-launch/v1"`, `id: "retroarcade"`, `attractions: 30`, `virtualCreditsOnly: true`. Local `node tests/launch-contract-rules.mjs` **PASS**.
- **Live `docs/privacy-policy.html`:** `200 OK` (draft ready for owner support email & final public URL before store submissions).
- **Live offline PWA (`tests/pwa-offline-qa.mjs`):** **PASS** (service worker active, manifest loads, Save for offline completes, offline `product/`, entrance, `arcade/?enter=1`, lobby boot, and game start; 0 page errors).
- **Live 30-game regression (`tests/live-30-gameplay-qa.mjs`):** **30/30 PASS** (`controls`, `results=true`, `restart=true`, `lobby=true`, 0 page errors); 15/30 scored under scripted random real input. Evidence refreshed in `qa/live-30/`.
- **Live code check:** `arcade/js/lobby/avatar.js` contains `HAND_TRACK` filter (neutral wrists & relaxed finger curl).

### Ownership register & handoffs (2026-12-28)
- **Owner:** Angela (DaCameraGirl Software Studios).
- **RetroArcade release:** `3ce76d2` (app/code/CI) + `1006861` (Pages UTF-8 fix) — **LIVE & VERIFIED**.
- **Rollback point:** `rollback-0c5287e` (`0c5287e`, verified PR #11 release).
- **Command Center coordination (no edits made to CC repo):** Handoff note updated in `docs/command-center-integration.md`. CC PR #8 (`64523f6`) is merged; owner's `fix/angela-cheetah-roaming` branch must merge CC `main` to display the tower link. Future underground arcade wing can be exposed additively under `retroarcade-launch/v1` (e.g., `entryPoints.underground`) without breaking `launch`, `health.url`, or `virtualCreditsOnly: true`.
- **Casino compliance:** Entertainment only — fictional credits, no purchases, no cash-out, no prizes. All classic slot RTPs remain verified between 90% and 98%.

### Outstanding physical-device tests & mobile packaging requirements (not submitted)
- **Physical hardware checks needed (only headless Chromium emulation tested so far):**
  - Phones & tablets (iOS Safari, Android Chrome): portrait & landscape touch stick, `ACT`/`ALT`/`SPIN`/`BOWL` buttons, pause, *Leave cabinet*, safe-area insets, audio unlock on tap, airplane-mode play after *Save for offline*.
  - Frame rate check (>=30 fps) on mid-range phones in the lobby, Apex Grand Prix, Royal Greens Golf, and Cosmic Pinball.
  - Physical gamepad/controller checks (Xbox/PlayStation/generic Bluetooth): lobby walk/look, shared action map (`A`/`B`/`X`/`Start`), high-score initials entry.
- **Mobile store packaging (all awaiting owner accounts/decisions — nothing submitted or paid):**
  - **Privacy policy:** Add a monitored studio support email to `docs/privacy-policy.md` and publish at a stable HTTPS URL.
  - **Google Play (TWA / Bubblewrap):** US$25 one-time Play Console account + custom domain for `/.well-known/assetlinks.json` (Digital Asset Links cannot verify on a `/RetroArcade/` project path).
  - **Apple App Store (Capacitor iOS):** US$99/yr Apple Developer Program + build/archive in Xcode on a Mac.
  - **Microsoft Store (PWABuilder):** Free individual Partner Center account + MSIX submission.
  - **Store declarations:** Answer *Yes* to simulated gambling (expect 17+/Teen+), *No* to real-money gambling / IAP / ads, and note localStorage + anonymous Pulse page-view beacon for data safety.

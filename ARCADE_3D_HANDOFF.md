# RetroArcade 3D implementation status

## 2026-11-28 Phase 4 Level Diversity & 15th Cabinet (Whack-A-Bot) Checkpoint

- **Whack-A-Bot (15th Cabinet)** (`arcade/js/games/whack_a_bot.js`): Added 3D whack-a-mole arcade table with 4 rotating board layouts (`Classic 3×3`, `Twin Banks 3×4`, `Diamond Ring`, `Overdrive 4×4`), standard/gold/bomb/boss bots, mechanical neon mallet swings, combo multipliers (`×1`–`×5`), difficulty scaling, `g-whack` soundtrack, and cabinet side/marquee art (`qa/arcade3d/whack-a-bot.png`).
- **Level Diversity Overhaul**:
  - **Girder Gauntlet** (`arcade/js/games/girder_gauntlet.js`): Replaced the single repeating stage with 4 distinct floor configurations (`Crane Tower`, `Rivet Gaps & Lifts`, `Foundry Criss-Cross`, `Boss Summit`) featuring broken girder jumping gaps, moving vertical elevators, varied ladder positions, and patrolling flame-spark hazards.
  - **Feather Fury** (`arcade/js/games/feather_fury.js`): 30 unique fortress configurations across 8 architectural archetypes, varied materials (`wood`, `ice`, `stone`), elevations, and curated bird squads.
  - **Garden of Doom** (`arcade/js/games/garden_of_doom.js`): 30 unique layouts with per-level environmental obstacles (mossy boulders, garden ponds, midnight gravestones), varied starting sun, and wave counts.
  - **Brick Blitz, Orbit Siege, Swarm Strike, Sky Joust, Burrow Blaster**: Added distinct multi-pattern brick walls, invader/swarm formations, island layouts, and pre-dug tunnel chambers per level/wave.
- **Automated Diversity & Visual Contact Sheet** (`tests/arcade3d-diversity.mjs`): Verified `30/30` unique Feather Fury configurations, `30/30` unique Garden of Doom configurations, and `4/4` unique Girder Gauntlet floors, and generated `qa/arcade3d/level-diversity-contact-sheet.png` (18 thumbnails).

## 2026-11-28 Phase 3 Character Quality, Gameplay Depth & 60-Level Verification

- **Garden of Doom** (`arcade/js/games/garden_of_doom.js`): Expressive 3D plant characters (eyes, eyebrows, leaves, stems, silhouettes, idle/attack-recoil/hurt animations), 3-tier plant upgrades on occupied tiles (`75`/`150` sun, golden crown + faster/twin/triple fire), larger animated GLB creatures (`monster`, `emperor_scorpion`, `gator`) with floating HP bars, icy frost shells when chilled, spin-shrink defeat animations, custom crowned bosses every 5th level with minion summons, and 3 10-level biomes (Sunny Meadow, Sunset Patio, Midnight Graveyard).
- **Feather Fury** (`arcade/js/games/feather_fury.js`): Larger expressive birds with bellies/wings/tail feathers, expressive pig-goblin targets with ears, and slingshot elastic rubber bands across 30 levels.
- **Sky Joust** (`arcade/js/games/sky_joust.js`): 1.28× armored knight riders + articulated feathered birds and every-3rd-wave 1.75× Dread Knight Bosses (`hp: 3`).
- **Pyramid Pogo** (`arcade/js/games/pyramid_pogo.js`): Closer camera framing (`0, 6.4, 11.4`), larger 1.15m rabbit, coiled 3D spring-serpent & spiked enemies, and tile activation rings.
- **Space & Vehicle Games** (`swarm_strike.js`, `rock_drift.js`): Shield rings during invulnerability, thruster glow, and animated `lionfish` boss-row models.
- **Difficulty Selection**: Added `normal`, `arcade`, `hard` difficulty setting in `arcade/js/core/save.js` and `arcade/js/core/ui.js`.
- **60-Level Campaign Coverage**: `tests/arcade3d-campaign60.mjs` passed (`pass: true`, all 30 Garden of Doom levels planted + 5 mowers verified; all 30 Feather Fury levels launched + structures/targets verified; 0 errors).

## 2026-11-28 Phase 2 Visual, Rigged Avatar & Verification Checkpoint

- **Rigged Male & Female Avatars + Live 3D Preview**: Replaced the primitive cylinder/box avatar with skeletal-rigged Quaternius/GLB_FACTORY human models (`avatar.glb` for female, `avatar_male.glb` and `avatar_male_long.glb` for male with tintable `Shirt`/`Pants`/`Skin`/`Hair`/`Eyes` materials) in `arcade/js/lobby/avatar.js` and `arcade/js/lobby/player.js`. Added `AVATAR` modal in `arcade/js/core/ui.js` with a live drag-to-rotate 3D preview canvas, outfits (`casual`, `longsleeve`, `skirt`), hairstyles, glasses, jewelry, and color swatches. Verified in `qa/arcade3d/avatar-female.png` and `qa/arcade3d/avatar-male.png`.
- **Phase 2 Visual Overhauls**:
  - **Sky Joust** (`arcade/js/games/sky_joust.js`): Armored knights riding articulated feathered birds, floating grass/rock islands with a center waterfall, medieval castle skyline, sunset clouds, and textured molten lava floor.
  - **Feather Fury** (`arcade/js/games/feather_fury.js`): Sunny/sunset/twilight sky progression across 30 levels, rolling hills, trees, clouds, stone-pedestal slingshot, textured wood/stone/ice fortresses, and 1–3 star ratings.
  - **Garden of Doom** (`arcade/js/games/garden_of_doom.js`): Fixed cottage shed roof, added sunny sky, hills, trees, white picket fence, 5×9 textured checkerboard lawn, 5 plant cards with cooldowns, 5 lane lawn mowers, animated `monster`/`emperor_scorpion`/`gator` enemies, and 30 levels.
  - **Burrow Blaster** (`arcade/js/games/burrow_blaster.js`): Underground rock cavern perimeter, glowing cyan crystal deposits, textured soil strata (`pbr('soil')`), and animated `scorpion`/`monster` creatures.
  - **Girder Gauntlet** (`arcade/js/games/girder_gauntlet.js`): Glowing foundry furnace vents and floor hazard trim.
  - **Swarm Strike** (`arcade/js/games/swarm_strike.js`): Scaled and animated `lionfish` boss-row models via `Animator`.
  - **Brick Blitz / Orbit Siege / Pyramid Pogo / Rock Drift**: Added synthwave sunset & wireframe mountains (`brick_blitz.js`), ringed moon & crater ridges (`orbit_siege.js`), coiled 3D spring-serpent & spiked enemies (`pyramid_pogo.js`), and distant gas giant (`rock_drift.js`).
- **Audio & Save Persistence Fix**: Removed the 120ms debounce in `arcade/js/core/save.js` so mute, volume, and avatar settings persist immediately across page reloads.

## Verification (Automated vs. Manual)

- `tests/arcade3d.mjs`: Passed all 14 cabinets (`errors: 0`, `externalRequests: 0`, `audioAllRunning: true`, `geometryStable: true` at `890`, `54–60` FPS across all 14 games, all 9 mechanic checks passing, mobile touch entry/fire/exit passing, WebGL fallback, corrupt save recovery, and original casino Frog Crossing launch passing).
- `tests/arcade3d-phase2.mjs`: Passed (`pass: true`, `audioBufferCheck.maxAmp: 0.434`, cabinet switching across `spore-runner`, `feather-fury`, and `garden-of-doom` keeping `AudioContext.state === 'running'` and `musicSources === 1` with incrementing `sfxCount`, mute persistence across reload, and level-30 state verification for Garden of Doom and Feather Fury).
- `tests/arcade3d-camera.mjs`: Passed all 9 checks (`29` FPS / `34.89 ms` GPU during headless video capture).
- `tests/lounge3d.mjs`: Passed (`pass: true`, `errors: 0`, `external: 0`, `60` FPS / `5.86 ms` GPU, all 8 casino stations + return to arcade).
- **Remaining Manual Verification**: Human playtesting through all 30 levels of Garden of Doom and Feather Fury, real-speaker audio listening across desktop/iOS/Android browsers, and sustained mobile/Chromebook frame-rate profiling remain open.

Branch: `arcade-3d`. The original `main` branch and `spades-online/` have not been edited.

## Implemented

- One shared Three.js renderer with four graphics presets, adaptive pixel ratio, bloom/CRT on higher presets and nonblocking WebGL GPU timer queries.
- Walkable neon arcade floor, 14 cabinet models with animated attract screens, first and third person visitor camera, keyboard and touch controls, cabinet camera transition, jukebox, prize counter, and walkable 3D Casino Lounge (`arcade/lounge.html`).
- Shared 3D game runtime for 14 themed cabinets with scoring, lives, levels, bullets or movement, pause, restart, sound, high scores, tickets and achievements.
- WebGL fallback, corrupt save recovery, browser regression harness and gameplay screenshots in `qa/arcade3d/` and `qa/lounge3d/`.
- A 3D arcade entry on the casino floor; the existing casino games remain in their original modules.

# RetroArcade 3D implementation status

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

# RetroArcade 3D implementation status

## 2026-11-28 13-cabinet & lounge checkpoint

- **New games added**: `Feather Fury` (`arcade/js/games/feather_fury.js` — Joust-style flapping bird-knight aerial combat above a lava floor with floating platforms, rival bird-knights, and collectible eggs) and `Garden of Doom` (`arcade/js/games/garden_of_doom.js` — 5-lane garden tower defense with selectable seed turrets, sun energy, and marching doom bugs). Both are registered in `arcade/js/games/engine.js`, `arcade/js/data.js`, `arcade/js/lobby/art.js`, `arcade/js/core/audio.js`, and `arcade/js/main.js`, and the arcade room layout in `arcade/js/lobby/room.js` now seats 13 cabinets (7 left, 6 right).
- **Offline lounge & mobile fixes**: `arcade/lounge/table.css` was generated from `style.css` without external Google Fonts or Unsplash URLs so `arcade/lounge/table.html` makes zero external requests. Inline data favicons were added to `arcade/lounge.html` and `arcade/lounge/table.html` to eliminate 404s. `arcade/js/games/critter_crossing.js` now supports hopping forward on `fire` (`Space` / `A`) so mobile touch controls work on every cabinet.
- **Verification**:
  - `tests/arcade3d.mjs` passed all checks across all **13** cabinets (0 errors, 0 external requests, 60 FPS across all 13 games, all 8 mechanic checks passing including `girder-gauntlet`, `feather-fury`, and `garden-of-doom`, geometry stable at 693, mobile touch entry/fire/exit passing, WebGL fallback, corrupt save recovery, and original casino Frog Crossing launch passing).
  - `tests/arcade3d-camera.mjs` passed all 9 checks (third-person default, avatar model & Idle/Walking animations, 360° yaw, vertical pitch, walking, Spore Runner maze entry, 0 errors; 33 FPS / 37.81 ms GPU during video capture).
  - `tests/lounge3d.mjs` passed (`pass: true`, 0 errors, 0 external requests, 60 FPS / 4.76 ms GPU, all 5 slots + Video Poker + Blackjack + Roulette + return to arcade).

Branch: `arcade-3d`. The original `main` branch and the nested `spades-online/` checkout have not been edited.

## Implemented

- One shared Three.js renderer with four graphics presets, adaptive pixel ratio, bloom/CRT on higher presets and nonblocking WebGL GPU timer queries.
- Walkable neon arcade floor, 13 cabinet models with animated attract screens, first and third person visitor camera, keyboard and touch controls, cabinet camera transition, jukebox, prize counter, and walkable 3D Casino Lounge (`arcade/lounge.html`).
- Shared 3D game runtime for 13 themed cabinets with scoring, lives, levels, bullets or movement, pause, restart, sound, high scores, tickets and achievements.
- WebGL fallback, corrupt save recovery, browser regression harness and gameplay screenshots in `qa/arcade3d/` and `qa/lounge3d/`.
- A 3D arcade entry on the casino floor; the existing casino games remain in their original modules.

## Work still needed before this meets the approved full specification

The game runtime is an **early playable prototype**. Spore Runner has generated connected corridors, beetle pathfinding, glow seeds and instanced spores; Brick Blitz has a bouncing ball, multi hit bricks and four power ups; Rock Drift has textured Blender asteroids, drift, splitting, wrap and a hostile saucer. Orbit Siege has a marching formation, destructible bunkers, enemy projectiles and a mystery ship. Swarm Strike has dive attacks, a basic bonus wave, a captor and rescue path and a twin shot pickup, though curved entry remains. Sky Shield has three batteries, aimed interceptors, blast spheres, splitting warheads and a bomber. Critter Crossing has vehicle traffic, river logs that carry the raccoon, five home dens and a round timer. Garden Wyrm has marching segmented worms that split when shot, mushrooms, a gnome and a roaming spider. Pyramid Pogo now has discrete cube hops, two escape discs and moving enemies. Burrow Blaster has an instanced diggable soil map, inflatable enemies and falling rocks. Girder Gauntlet has ladders, gravity, jumps, rolling barrels, a timed hammer power up and a CC0 kitten to rescue. All 11 need additional gameplay balance, manual play sessions, art direction, lighting and animation polish before the approved exceptional quality bar is met. Enemy movement in Pyramid Pogo is still a rough approximation; Swarm Strike entry paths remain simple. The screenshots show the current visual quality and should be reviewed before calling the art complete.

Some player and enemy models are loaded from the bundled CC0 GLBs. The rigged raccoon, robot, rabbit, spider, blob, spiky and cat models were invisible in browser gameplay; Blender baked static derivatives are now visible, with original rigged assets retained for future animation work. Other shapes and arenas still need asset driven scenery, Blender optimization, animation polish and stronger lighting. Three.js 0.160.0 is bundled locally under its MIT license so gameplay does not depend on the external CDN. `arcade/assets/hdri/night.hdr` has unknown provenance and is unused. Do not copy it to a public preview until its source is verified or replace it with a documented CC0 HDRI.

## Validation

Run `py -3.11 -m http.server 8765` at the repository root, then `node tests/arcade3d.mjs`. The test writes `qa/arcade3d/report.json` and lobby, mobile and per game PNG screenshots. The report records the actual WebGL renderer, FPS, GPU timer duration when supported, and geometry counts. FPS and GPU timing are measured on the test machine, not a guarantee for mobile or Chromebook hardware.

The browser test checks boot, 11 cabinet entries and state changes, touch entry, hidden tab pause, five repeated enter/exit cycles, a corrupt save, WebGL fallback, and the existing Frog Crossing launch. It does not prove that the 11 game designs are complete or balanced. Run manual play sessions and mobile device testing before a final release.

The separate GitHub Pages preview was browser tested on 2026-11-28 with `node tests/arcade3d-hosted.mjs`: all 11 cabinets entered and rendered, with no page errors or external asset requests. The sampled hosted frame rates were 51–57 FPS and WebGL GPU timer results were 1.48–4.78 ms on ANGLE / AMD Radeon(TM) Graphics / Direct3D11. The local full regression sampled 60 FPS in all 11 games in its last run, while its immediate mobile emulation sample was 38 FPS and 25.97 ms GPU. These are short headless browser samples on one machine; they are not sustained performance guarantees, and real phone or Chromebook testing remains open. See `qa/arcade3d/hosted-report.json` and `qa/arcade3d/report.json` for the raw results.

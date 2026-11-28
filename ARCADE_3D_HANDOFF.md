# RetroArcade 3D implementation status

Branch: `arcade-3d`. The original `main` branch and the nested `spades-online/` checkout have not been edited.

## Implemented

- One shared Three.js renderer with four graphics presets, adaptive pixel ratio, bloom/CRT on higher presets and nonblocking WebGL GPU timer queries.
- Walkable neon arcade floor, 11 cabinet models with animated attract screens, first and third person visitor camera, keyboard and touch controls, cabinet camera transition, jukebox and prize counter interfaces.
- Shared 3D game runtime for 11 themed cabinets with scoring, lives, levels, bullets or movement, pause, restart, sound, high scores, tickets and achievements.
- WebGL fallback, corrupt save recovery, browser regression harness and gameplay screenshots in `qa/arcade3d/`.
- A 3D arcade entry on the casino floor; the existing casino games remain in their original modules.

## Work still needed before this meets the approved full specification

The game runtime is an **early playable prototype**. Spore Runner has generated connected corridors, beetle pathfinding, glow seeds and instanced spores; Brick Blitz has a bouncing ball, multi hit bricks and four power ups; Rock Drift has textured Blender asteroids, drift, splitting, wrap and a hostile saucer. Orbit Siege has a marching formation, destructible bunkers, enemy projectiles and a mystery ship. Swarm Strike has dive attacks, a basic bonus wave, a captor and rescue path and a twin shot pickup, though curved entry remains. Sky Shield has three batteries, aimed interceptors, blast spheres, splitting warheads and a bomber. Critter Crossing has vehicle traffic, river logs that carry the raccoon, five home dens and a round timer. Garden Wyrm has marching segmented worms that split when shot, mushrooms, a gnome and a roaming spider. Pyramid Pogo now has discrete cube hops, two escape discs and moving enemies. Burrow Blaster has an instanced diggable soil map, inflatable enemies and falling rocks. Girder Gauntlet has ladders, gravity, jumps, rolling barrels, a timed hammer power up and a CC0 kitten to rescue. All 11 need additional gameplay balance, manual play sessions, art direction, lighting and animation polish before the approved exceptional quality bar is met. Enemy movement in Pyramid Pogo is still a rough approximation; Swarm Strike entry paths remain simple. The screenshots show the current visual quality and should be reviewed before calling the art complete.

Some player and enemy models are loaded from the bundled CC0 GLBs. The rigged raccoon, robot, rabbit, spider, blob, spiky and cat models were invisible in browser gameplay; Blender baked static derivatives are now visible, with original rigged assets retained for future animation work. Other shapes and arenas still need asset driven scenery, Blender optimization, animation polish and stronger lighting. Three.js 0.160.0 is bundled locally under its MIT license so gameplay does not depend on the external CDN. `arcade/assets/hdri/night.hdr` has unknown provenance and is unused. Do not copy it to a public preview until its source is verified or replace it with a documented CC0 HDRI.

## Validation

Run `py -3.11 -m http.server 8765` at the repository root, then `node tests/arcade3d.mjs`. The test writes `qa/arcade3d/report.json` and lobby, mobile and per game PNG screenshots. The report records the actual WebGL renderer, FPS, GPU timer duration when supported, and geometry counts. FPS and GPU timing are measured on the test machine, not a guarantee for mobile or Chromebook hardware.

The browser test checks boot, 11 cabinet entries and state changes, touch entry, hidden tab pause, five repeated enter/exit cycles, a corrupt save, WebGL fallback, and the existing Frog Crossing launch. It does not prove that the 11 game designs are complete or balanced. Run manual play sessions and mobile device testing before a final release.

The separate GitHub Pages preview was browser tested on 2026-11-28 with `node tests/arcade3d-hosted.mjs`: all 11 cabinets entered and rendered, with no page errors or external asset requests. The sampled hosted frame rates were 51–57 FPS and WebGL GPU timer results were 1.48–4.78 ms on ANGLE / AMD Radeon(TM) Graphics / Direct3D11. The local full regression sampled 60 FPS in all 11 games in its last run, while its immediate mobile emulation sample was 38 FPS and 25.97 ms GPU. These are short headless browser samples on one machine; they are not sustained performance guarantees, and real phone or Chromebook testing remains open. See `qa/arcade3d/hosted-report.json` and `qa/arcade3d/report.json` for the raw results.

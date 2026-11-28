# RetroArcade 3D implementation status

Branch: `arcade-3d`. The original `main` branch and the nested `spades-online/` checkout have not been edited.

## Implemented

- One shared Three.js renderer with four graphics presets, adaptive pixel ratio, bloom/CRT on higher presets and nonblocking WebGL GPU timer queries.
- Walkable neon arcade floor, 11 cabinet models with animated attract screens, first and third person visitor camera, keyboard and touch controls, cabinet camera transition, jukebox and prize counter interfaces.
- Shared 3D game runtime for 11 themed cabinets with scoring, lives, levels, bullets or movement, pause, restart, sound, high scores, tickets and achievements.
- WebGL fallback, corrupt save recovery, browser regression harness and gameplay screenshots in `qa/arcade3d/`.
- A 3D arcade entry on the casino floor; the existing casino games remain in their original modules.

## Work still needed before this meets the approved full specification

The game runtime is an **early playable prototype**. Several genres still share simplified behavior and do not yet implement their defining systems in full. Spore Runner now has generated connected corridors, beetle pathfinding, glow seeds and instanced spores, though it still needs maze and enemy tuning. Brick Blitz now has a bouncing ball, multi hit bricks and four power ups, but still needs tuning. Rock Drift now has textured Blender asteroids, drift, splitting and wrap, but still needs a saucer and hyperspace tuning. Orbit Siege now has a marching formation, destructible bunkers, enemy projectiles and a mystery ship, but needs wave and art tuning. Swarm Strike now has dive attacks, a basic bonus wave, a twin shot pickup and licensed spider models for its lead row, but needs curved entry paths, capture behavior and stronger art. Sky Shield now has three selectable batteries, aimed interceptors, expanding blast spheres, splitting warheads and a bomber, but needs art and balance work. Critter Crossing now has vehicle traffic, moving river logs that carry the raccoon, five occupied home dens and a round timer, but needs play tuning and stronger rain and street art. Garden Wyrm lacks segmented splitting; Pyramid Pogo lacks escape discs; Burrow Blaster lacks a tunnel map and falling rocks; Girder Gauntlet lacks ladders and jumping physics. The screenshots show the current visual quality and should be reviewed before calling the art complete.

Some player and enemy models are loaded from the bundled CC0 GLBs; other shapes and arenas still need asset driven scenery, Blender optimization, animation polish and stronger lighting. `arcade/assets/hdri/night.hdr` has unknown provenance and is unused. Do not copy it to a public preview until its source is verified or replace it with a documented CC0 HDRI.

## Validation

Run `py -3.11 -m http.server 8765` at the repository root, then `node tests/arcade3d.mjs`. The test writes `qa/arcade3d/report.json` and lobby, mobile and per game PNG screenshots. The report records the actual WebGL renderer, FPS, GPU timer duration when supported, and geometry counts. FPS and GPU timing are measured on the test machine, not a guarantee for mobile or Chromebook hardware.

The browser test checks boot, 11 cabinet entries and state changes, touch entry, hidden tab pause, five repeated enter/exit cycles, a corrupt save, WebGL fallback, and the existing Frog Crossing launch. It does not prove that the 11 game designs are complete or balanced. Run manual play sessions and mobile device testing before a final release.

# RetroArcade 3D Arcade Design

Approved by Angela on 2026-11-27.

## Intent

Turn RetroArcade into an immersive, walkable 1980s arcade in 3D, with 11 original 3D arcade games built on classic genre mechanics. Keep every existing casino game working and keep the public site unchanged until Angela approves the upgrade.

## Goals

- A first person walkable arcade (optional third person camera) with detailed cabinets, illuminated marquees, joysticks, buttons, animated screens, neon ceiling lights, signs, textured materials and patterned carpet.
- Cinematic camera transitions into and out of each cabinet. Optional fullscreen.
- 11 complete original 3D games with progressive difficulty, scoring, saved high scores, pause, restart, independent sound settings, keyboard and touch controls, particles, explosions and sound effects.
- A jukebox with original music, arcade tickets, a prize counter, persistent achievements and local leaderboards.
- Low, Medium, High and Ultra graphics presets. Low must look good, not only run fast.

## Non goals and anti goals

- No proprietary names, characters, art, music, maze layouts or level layouts from the original arcade games. Mechanics are shared, everything visible and audible is original.
- No placeholder games, mockups or "coming soon" cabinets.
- No paid assets, subscriptions or paid hosting.
- No changes to `main`, to the public deployment, or to the nested `spades-online` repository.

## Constraints

- Static site, no build step, GitHub Pages hosting.
- Three.js 0.160.0 from jsDelivr through an import map, the same as After Dark.
- Must run on desktop, Chromebook and mobile browsers.

## Approaches considered

1. **3D lobby with 2D pixel games on cabinet screens.** Cheapest and fastest, rejected because Angela wants real 3D games.
2. **3D lobby and 3D games in one Three.js app with a shared renderer (picked).** One renderer and one WebGL context, each game is its own scene module. Fits After Dark experience and avoids context limits.
3. **Separate page per game.** Simple isolation, but breaks the cabinet entry transition and reloads assets every time.

## Layout

```
index.html                 existing casino (one new "Enter 3D Arcade" cabinet only)
arcade/index.html          3D arcade entry, import map, HUD markup
arcade/css/arcade.css
arcade/js/main.js          boot, state machine (lobby, entering, playing, exiting)
arcade/js/core/            renderer + presets, audio, input, save, assets, fx, ui
arcade/js/lobby/           room, cabinets, player controller, jukebox, prize counter
arcade/js/games/           one module per game, shared game base
arcade/assets/             textures, models, hdri (all free, all logged)
arcade/ASSET_MANIFEST.md   source, author, license and use for every third party file
tests/arcade3d.mjs         Playwright run, screenshots and metrics into qa/arcade3d/
```

The arcade has a "Casino Floor" doorway that links back to `../index.html`.

## The 11 games

| Cabinet | Genre mechanic | Original theme |
|---|---|---|
| Spore Runner | maze chase, power pellets, frightened enemies, wrap tunnels | a glowing firefly in a night mushroom forest hedge maze, shade beetles |
| Girder Gauntlet | climb sloped girders and ladders, jump rolling hazards, hammer power up | a little robot climbing a construction tower, a crane mech rolling oil drums, rescue a kitten |
| Garden Wyrm | segmented worm that splits when shot, mushroom field, spider | a garden gnome with a seed blaster in a moonlit vegetable patch |
| Orbit Siege | marching formation, destructible bunkers, mystery ship | crystal drones over a lunar base, a hover tank |
| Critter Crossing | traffic lanes, river of floating platforms, home dens, timer | a raccoon crossing a rainy neon street and canal |
| Swarm Strike | curved entry paths, formation, dive attacks, bonus stages | an orbital fighter against beetle mechs above a ringed planet |
| Burrow Blaster | dig tunnels, inflate enemies, falling rocks | a mole miner in layered soil, goggle blobs and ember lizards |
| Rock Drift | inertia ship, splitting rocks, saucers, hyperspace, wrap | a nebula field with displaced rock meshes |
| Pyramid Pogo | hop cubes to flip their color, falling enemies, escape discs | a spring creature on a floating crystal pyramid in the clouds |
| Brick Blitz | paddle and ball, multi hit bricks, power ups | a neon synthwave arena |
| Sky Shield | aimed interceptors, blast spheres, splitting warheads, bombers | a coastal night city with three batteries |

The existing 2D Frog Crossing stays in the casino unchanged.

## Shared systems

- **Game contract.** Each game module exports `{ id, title, create(ctx) }`. The instance has `start()`, `update(dt)`, `render()`, `pause()`, `resume()`, `restart()`, `dispose()` and `qa()` (state for tests). `ctx` gives the shared renderer, input, audio, fx, save and HUD.
- **Input.** One action map (move axes, fire, alt, pause) fed by keyboard, mouse and a touch overlay with a joystick and two buttons. Touch is shown automatically on coarse pointer devices.
- **Audio.** Web Audio. Music is pre rendered once per track into a buffer and played by one looping source (After Dark lesson). Effects are short synthesized buffers. Master, music and effects gains, stored per game.
- **Save.** localStorage. Top 10 leaderboard per game with three letter initials, achievements, tickets, prizes owned, settings.
- **Tickets and prizes.** Game over awards tickets from score. Prizes cost tickets and appear on a shelf in the arcade, some unlock jukebox tracks or cabinet trim.
- **FX.** Pooled instanced particles, shockwave rings, screen shake, hit flash.

## Graphics presets (After Dark lessons)

- The same light count in every preset, so changing presets or entering areas never recompiles shaders mid play.
- Low: no post processing, no dynamic shadows, pixel ratio up to 1, emissive neon plus additive glow sprites, textured materials, baked looking hemisphere and fill lights. Built to look good on its own.
- Medium: adds image based reflections from a Poly Haven HDRI and more particles.
- High: adds bloom, CRT post pass and a reflective floor strip.
- Ultra: adds dynamic shadows and full device pixel ratio.
- Adaptive pixel ratio responds to measured frame time on every preset.
- Repeated objects (pellets, bricks, voxels, carpet details, cabinet parts) use instancing.
- Models stream in after the room is interactive.

## Hosting

- Branch `arcade-3d` in `DaCameraGirl/RetroArcade`. `main` stays as is, and Pages keeps serving `main`.
- Preview at the new free public repo `DaCameraGirl/RetroArcade-3D-Preview` on GitHub Pages, pushed from the branch contents.

## Testing

`tests/arcade3d.mjs` uses installed Chrome and Playwright. It loads the arcade, walks, enters every cabinet, drives each game's core mechanic through `?qa=1` hooks, checks score or state changes, and saves gameplay screenshots, frame metrics and errors to `qa/arcade3d/`. The existing casino is smoke tested too.

## Left to the builder

Exact level tuning, model choices among CC0 sources, music composition, achievement list wording and prize list.

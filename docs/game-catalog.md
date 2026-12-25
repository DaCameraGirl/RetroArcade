# Canonical game catalog

Source of truth: `arcade/js/data.js` (`GAMES`, `FACILITY_GAME_IDS`, `CABINET_GAMES`, `RETIRED_GAMES`).
Each game has exactly one launch destination in the 3D arcade.

## Dedicated facilities (7, never duplicated as cabinets)

| ID | Title | Facility |
|---|---|---|
| neon-pool | Grand Billiards | Recreation room table |
| neon-pong | 3D Ping Pong | Recreation room table |
| neon-bowling | Championship Bowling | Bowling Alley wing |
| neon-hoops | Grand Hoops Basketball | Sports pavilion court |
| royal-greens-golf | Royal Greens Golf | Sports pavilion green |
| grand-slam-tennis | Grand Slam Tennis | Sports pavilion court |
| apex-gp | Apex Grand Prix | Motorsport Pavilion simulator |

## Cabinets (23)

spore-runner, brick-blitz, rock-drift, orbit-siege, swarm-strike, sky-shield, critter-crossing,
garden-wyrm, pyramid-pogo, burrow-blaster, girder-gauntlet, feather-fury, sky-joust,
garden-of-doom, whack-a-bot, neon-air-hockey, cosmic-pinball, skee-roll-blitz,
claw-crane-mania, memory-matrix, rhythm-beatdown, target-gallery, neon-shuffleboard.

Same-genre games that play differently (for example the space shooters Rock Drift, Orbit Siege
and Swarm Strike) are kept as distinct games.

## Removed duplicates

| Removed | Why | Replacement |
|---|---|---|
| 7 cabinet copies of the facility games | Every game in `GAMES` used to get a cabinet, so each facility game appeared twice | Facility games now launch only at their facility |
| turbo-drift-gp (Turbo Drift GP cabinet) | Second racing game duplicating the Apex Grand Prix pavilion | memory-matrix (Memory Matrix), an original sequence-recall game |

`arcade/js/games/turbo_drift_gp.js` stays in the repository but is no longer registered.
Saved Turbo Drift GP scores in browser storage are not deleted.

## Navigation

`arcadeQA.enter()` and the in-game `enterGame()` resolve cabinets, recreation tables, sports
stations and wing stations, so every game can still be entered by ID.

## Verification

`node tests/catalog-dedup-qa.mjs` checks the catalog rules, launches all 7 facility games,
confirms the retired ID launches nothing, and plays Memory Matrix with real key presses through
3 rounds and the 4x4 grid. It then loses all 3 lives, enters initials, uses Play Again, returns
to the hub and relaunches 4 times with a renderer-memory leak check. Screenshots go to `qa/catalog/`.

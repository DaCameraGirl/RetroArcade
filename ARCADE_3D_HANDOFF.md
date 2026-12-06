# RetroArcade 3D implementation status

## Luxury production review for PR #7

- **Owner playtest follow-up from `5456df8`, implemented in `ac6086d6dad073abf7bc4778bd2c5bc555bd94f4`.** Championship Bowling uses independent release position, angle, power and spin. The lane applies speed loss and a later hook, and each pin needs a collision impulse before it falls. Solo browser matches exercise a pocket strike, a partial rack and spare conversion, a gutter, a weak ball, two deliveries with different spin, and real tenth-frame fill balls. Skee-Roll derives launch from ramp speed and slope. The ball can rebound from the rims and board, and only a ball that crosses a pocket opening earns points. Desktop and phone checks cover both side pockets, a bullseye, weak and wide misses, and reaching the third round through real releases. Reports, screenshots, and recordings are under `qa/luxury-production/skill-deliveries/`.
- **Spore Runner progression.** Lantern Garden, Sapphire Conservatory, Amethyst Grotto, and Emerald Labyrinth vary maze geometry, shortcut density, and rival patrol starts. The board fit accounts for the nearer edge of the maze on a phone. The progression test plays through three consecutive boards with active rivals, asserts each score carries forward, and opens the fourth board using the completion button.
- **Shared resort camera at `b709e337bd4a5fd09348472d8bc10072089d4da4`.** Third person limits orbit pitch and retracts along the current view when furniture or a wall blocks it. The camera eases back out as space opens. A focused desktop test checks both pitch limits, the reset key, retraction beside the entry furniture, the first-person toggle, and return from Skee-Roll. See `qa/luxury-production/resort-camera/`.
- **Hosted review for `b709e337bd4a5fd09348472d8bc10072089d4da4`.** Both review branches received the commit. The draft serves its commit marker, four updated gameplay or camera modules, and the bowling pin GLB with matching SHA-256 hashes. Netlify rewrites the casino and classic route links in both entry pages to extensionless URLs. [Netlify draft](https://6b159ecb9536222dbd21665e--retroarcade-pr7-review.netlify.app/) · [GitHub Actions run](https://github.com/DaCameraGirl/RetroArcade/actions/runs/47680823892).
- **Garden of Doom and touch navigation at `55f2a187c567e05bcdc40c7d639378b3ea4f1836`.** The nine mission types now open with different lane formations. Alternating worlds mirror the formations, and the first contact callout names the threatened lane. The 30-mission combat run confirms real early spawns, distinct adjacent obstacle layouts, completion, and score carryover. It uses predictable late spawns to exercise every mission. A Chromium handset profile also verified touch orbit, walking, and the first-person toggle. See `qa/luxury-production/garden-mission-layouts/` and `qa/luxury-production/resort-touch-camera/`.
- **Avatar eyes.** Both fitted face profiles use two synchronized globe and iris pivots with small gaze changes. Blinking now varies its timing and closure. The in-game avatar test checks the pair of visible eyes, blink deformation, gaze motion, neck weights, independently curling fingers, and equipment alignment for both profiles. See `qa/luxury-production/avatar-gaze/`.
- **Apex bodywork and circuits at `cee50d8579a79cca5230876ad8b379a3bf802afc`.** All eight editable car scenes are under `tools/apex-source/`. The closed cars have revised body profiles, wheel openings, integrated glazing, split rear lamps, shorter exhausts, and a diffuser fascia. The open-wheel car has a revised nose and rear monocoque. The playable garage loads the selected car. Each circuit has trackside seating, pit bays, signage, and a distinct horizon treatment. The browser run checks each garage model, acceleration and braking order, lap times, championship scoring, and the phone cockpit. See `qa/apex-gp-evidence/review-candidate/`. Run Blender in the background with `tools/build_apex_cars.py` to regenerate the GLBs. Set `ARCADE_APEX_BLEND_SOURCE=tools/apex-source` to also save the uncollapsed Blender scenes.
- **Laser Target.** The three early waves introduce rail, crossing, and vertical movement. Visible target geometry responds throughout its rise and return, and the score is based on the nearest ray intersection. Tests clear two waves with ordinary mouse input and one with touch, confirming scoreless misses and matching points to the shot and wave. See `qa/luxury-production/laser-waves/`.
- **Billiards stance and tailoring.** The visual cue raises its butt to clear the rail, the bridge hand approaches above the cushion, and the player bends less deeply. The fitted jacket adds clearance through the waist and blends more skinning samples. The close-ups in `qa/luxury-production/billiards-tailoring/` show both playable profiles. Further full-body tailoring and hand posing remain open.
- **Pinball and Whack-A-Bot.** Pinball accepts simultaneous independent touches on its two flippers. Ball search nudges a stationary ball and can return it to the plunger after repeated attempts. Browser play preserved the plunger, ramp and orbit scoring, and three-ball multiball. Whack-A-Bot judges contact at the bottom of the swing and uses the raised bot and mallet footprint. The browser test contrasts a near miss with a center strike. See `qa/luxury-production/pinball-touch/` and `qa/luxury-production/mallet-contact/`.
- **Nine casino cabinet housings.** All nine slots use individually shaped, beveled housings and themed engravings around recessed screen bezels. Browser checks compare the nine outlines, enter each seat, and check round settlement, reload recovery, casino-to-arcade travel, and phone play with virtual credits. See `qa/luxury-production/cabinet-profiles/`.
- **Garage controls on phones.** The three race-start buttons remain visible while circuit, vehicle, and difficulty options scroll. The landscape racing regression verifies 44-pixel controls, all eight garage previews, and the full championship. See `qa/apex-gp-evidence/responsive-garage/`.
- **Acceptance still open.** The broader avatar anatomy, tailoring and locomotion reconstruction, physical handset verification, Apex exterior and cockpit art acceptance, and the remaining casino, sports and arcade revisions require owner-playtest work. Public release requires Angela's explicit approval.

- **Grand card and dice salon after `20e670f`.** Sic Bo reuses its betting engine with a shared animated dice tray in the close-up and the walkable casino. The actual upper faces are derived from the settled cube orientations. Blackjack and both poker games use an original engraved digital deck. Blackjack leaves both hands visible with the result in flow. Five-Card Draw keeps its opponent and betting engine with explicit discard state. The dedicated Video Poker cabinet mirrors its active hand and uses the 1–5 credit 9/6 schedule, including the 250 and 4,000 credit Royal Flush returns at one and five credits. [Operator paytable](https://cms.rationalcdn.com/v3/assets/blteecf9626d9a38b03/blt13368ef0ee5415c3/65d5c20c747576f6ede48224/GameRules_JacksOrBetter_En.pdf#page=1).
- **Owner arcade input corrections.** Skee-Roll now uses the selected target, lateral release and strength for each throw. Desktop and phone controls consistently placed left and right throws at opposite sides of the ramp and hit 400-point side pockets. The center release still hits the 300-point pocket at the default strength. Laser Target uses the camera's projected ray, nearest visible target geometry and explicit hit/miss feedback. The first wave advances after eight hits. Spore Runner carries a brief blocked turn to the next open corner on desktop and touch, with a slower early rival curve and the existing maze art.
- **Slot cabinets and casino finish.** All nine cabinet housings have shaped panels, themed engraved fascia art, upholstered seats and a tighter seated camera. The same reel position drives the cabinet screen and its close-up through each staggered stop. Table seating aligns with the seat positions, and the atrium has graphite-backed jewel-tone wall panels and metal trim.
- **Replacement avatar anatomy.** The previous avatar appearance failed owner review. The latest pass uses head and hand geometry derived from the CC0 MakeHuman anatomical mesh family, fitted neck and wrist joins, a blink shape, and updated hair surfaces. The separate Blender hand studies include individually articulated fingers, while the playable hands are weighted to the existing equipment rigs. The study renders and editable scenes accompany the browser evidence.
- **Sports and arcade visuals.** Table Tennis has laminated paddle blades, rubber faces, net clamps and graphite wall panels. The billiards lounge adds upholstery, a recessed rug and a lower desktop aiming view. The eight Apex models have revised diffuser, valance and exhaust details, with station-side guardrails on the circuits. Whack-A-Bot has a finished cabinet front, mallet faces and animated target retraction. Garden of Doom adds low groundcover beyond the playable rows.

- **Grand avatar reconstruction after `388ef84`.** The shared avatar loader uses Blender-refined body meshes for the female profile and both male outfits. Original fitted hair, hands with visible fingers and nails, rubber-soled lace-up sneakers, and outerwear details follow the existing rigs. The original skeletons and motion clips carry through customization, locomotion, seating and existing equipment interactions. New eyelid shapes add blinks to animated avatars. The asset manifest records the CC0 source rigs and local Blender build scripts.
- **Shared resort interface.** The pause and settings menus, concession and prize dialogs, score entry and shared touch controls use graphite, sapphire, violet and emerald. The avatar editor uses the same palette with neutral display lighting.
- **Single-zero roulette.** The walkable casino table uses a numbered 37-pocket rotor and a fitted betting surface. The close-up shows the same wheel assembly as the table. The chip layout accepts straight numbers, dozens, columns and even-money wagers. The ball settles in the selected pocket and one stored round settles the combined wager, including after a reload. The pocket order follows [58 Pa. Code § 617a.1](https://www.pacodeandbulletin.gov/secure/pacode/data/pacode_serial_2026.pdf#page=659). The accepted wagers use standard net payouts of 35:1, 2:1 and 1:1. [European roulette rules](https://help.danskespil.dk/en/casino-help/roulette/rgleuropeanroulette).
- **RetroArcade Grand entrance and circulation.** The root entrance routes directly to the 3D arcade and casino. The arcade menu and casino return controls lead between the walkable spaces. The original flat catalog remains available at `classic.html`. The main arcade and casino use graphite, black marble, metallic trim, and jewel-toned architectural lights. The original entrance image was generated with the built-in image tool and saved as `arcade/assets/grand-entrance.webp`. The prompt used a text-free editorial photograph of a graphite arcade with black marble, polished chrome, sapphire and emerald seats, a chandelier, and open dark space at left for the web title.
- **Grand slot lounge.** Pharaoh's Fortune, Ocean's Treasure, Wild Kingdom, Cosmic Riches, Dragon's Vault, and Diamond Dynasty have individualized cabinet shapes, original graphical symbols, staggered reels, theme-specific bonuses and jackpot effects. The slot wallet records the wager and result together so a refresh can settle an in-flight spin once. Retained card and table games use the same virtual-credit balance. The casino directory provides station selection and seated avatars. Check `qa/luxury-production/grand-casino-report.json` and the Grand screenshots.
- **Casino table floor.** The walkable salon has five tables, including Sic Bo with an in-world dice tray and Five-Card Draw with the original poker engine. The browser regression enters through the casino directory and checks a settled Sic Bo payout and the Five-Card Draw ante against the shared practice-credit balance. The phone check verifies that the touch camera region leaves the directory, avatar, and camera buttons reachable. The hosted phone checks for both tables are recorded in `qa/luxury-production/grand-casino-phone-tables-report.json`. The atrium has separate poker signage, recessed ceiling lights, and permanent wall fixtures.

- **Hosted Bowling reproduction and correction.** On review build `61d1343`, one Space release produced a strike followed by two automated opponent balls in the default VS AI mode. Solo is now the default. Explicit VS AI rounds show the opponent turn, time that turn independently of ball travel, and color the opponent's ball separately. Player releases require neutral controls after pit settlement and ball return. Full desktop and phone games used player-facing controls and recorded one ball per action, including input sent during the first active delivery. See `qa/luxury-production/bowling-hosted-reproduction.json` and `qa/luxury-production/bowling-input-report.json`.

- **Garden campaign.** The World Map returns to the title, briefing, live mission, or results that opened it. Takeover requires both the zombie wave and the outposts to clear. The finale records its stars and offers a replay after reload. Mission retries keep the score earned in earlier missions. The lawn camera fits between the measured HUD and seed tray, with all 45 tiles reachable by touch in the portrait and landscape checks. Chromium cleared all 30 missions with scripted enemy lanes and normal combat, including Omega Titan. See `qa/luxury-production/garden-campaign-report.json`, `qa/luxury-production/garden-combat-report.json`, and the companion screenshots.
- **Avatar equipment.** Both existing rigs have revised cheek, nose, jaw, lip, and eye detail, with separate surface roughness for skin, eyes, and clothing. Pool uses the player's bridge and cue hands, Bowling and Skee-Roll display the held ball through delivery, and Tennis binds the racket to either rig's hand. The focused browser report records hand alignment, one shot per release, and Skee-Roll scoring for each profile. See `qa/luxury-production/avatar-participation-report.json`.
- **Sports poses.** Ping Pong and Air Hockey use two hand-posed competitors. Shuffleboard follows the puck hand through release. Royal Greens Golf keeps the golfer and club in view through the stroke, with a shorter swing for the putter. The focused browser run verifies a Ping Pong rally, a scored Shuffleboard frame, an Air Hockey puck hit, a drive, and a putt. See `qa/luxury-production/sports-participation-report.json`.
- **Apex Grand Prix.** Standings now record the order in which cars finish, AI racers brake toward a speed target in corners, and fast cars respond less sharply to full steering. Championship points include the final circuit. Play Again clears the completed championship and starts a new Harbor race. The focused test drives a three-lap time trial, exercises the four-race championship and replay through the score screen, and uses the touch throttle and cockpit controls. The landscape race panel sits above the road view. See `qa/luxury-production/apex-grand-race-report.json`.
- **Gameplay verified.** Focused browser runs covered Pool cue locking and release, Bowling single deliveries and frame scoring, Skee-Roll pocket scoring and round progression, Pinball flippers and earned multiball, Garden mission 1 completion to mission 2, Apex boarding and camera modes, Ping Pong exchanges, Shuffleboard frame advancement, Rhythm timing, Spore Runner touch movement, and the Neon Nights gameplay gate. Portrait and landscape settings checks are recorded with the gameplay evidence in `qa/luxury-production/`.
- **Art direction.** The showroom and game spaces use the provided reference pack with their existing cabinet art. The review includes saved cabinet captures, Pinball's illuminated mechanical playfield, Apex's existing sculpted Blender cars, and the visible avatars in Bowling, Pinball, Tennis, and Spore Runner. Spore Runner is the existing cabinet corresponding to the runner request.
- **Latest targeted evidence.** Rhythm registers one strike per touch or focused key press. The fixed-step browser chart reached stage 3 with all five lives and a 74-note combo. Its walnut theater has a beat-animated avatar and separate, visible hit rings and input pads. The avatar editor has a stable face view for both existing rigs, with matched pairs of irises and selectable colors. See `qa/luxury-production/rhythm-report.json` and the face captures in the same directory.
- **Remaining production work.** The latest avatars still need owner visual acceptance, a more realistic full-body wardrobe and independent finger articulation during gameplay. Physical-device acceptance, human testing of vehicle balance across the Apex roster, and the remaining casino, sports, racing and arcade visual refinements remain open.
- **Delivery.** Push review commits to `feat/luxury-arcade-production` and PR #7's head, `feat/apex-gp-blender-cars`. Approval builds use drafts on the separate Netlify review site. GitHub Pages production continues to use `main`.

## 2026-12-03 Mobile release candidate

- **Base:** `main` at merged PR #3 (`52d548d`); the bowling and Spore Runner gameplay repairs are preserved.
- **Phone play:** The resort directory now offers direct touch entry to all 30 cabinets. The shared input layer handles touch aim/drag and prevents synthesized mouse presses from duplicating a finger input. Lobby look, movement, cabinet prompts, pause, controls, score menus, return to lobby, safe areas, and narrow game overlays were adjusted. Portrait camera framing, low-detail mobile startup, 44-pixel button targets, the landscape Hoops aiming area, and Pool's portrait/landscape shot controls were corrected.
- **Mobile evidence:** `qa/mobile-evidence/chromium-mobile-qa-report.json` and `qa/mobile-evidence/webkit/webkit-mobile-qa-report.json` record 30 cabinet touch paths at each of 320, 360, 390, and 430 pixels, plus portrait and landscape layout checks, touch movement/look, direct cabinet selection, menus, a single 40-ticket prize purchase, pause/exit, and zero browser errors. Screenshots in the same folder show representative play surfaces.
- **Focused regression:** Three-sport QA passed with a Hoops swish, completed Golf tour, and Tennis match; fictional-credit settlement/reload and PR #3 bowling/Spore Runner repair QA passed with zero browser errors. This is automated browser evidence, not a claim of physical-device playtesting or full gameplay completion in all 30 cabinets.
- **Release:** PR #4 targets `main`. Arcade QA CI and GitHub Pages deployment must complete on the final commit before the public mobile smoke test in `tests/arcade3d-mobile-live-smoke.mjs` can confirm the release.

## 2026-12-02 Owner Gameplay Acceptance Repairs

- **Branch/base**: `repair/gameplay-acceptance-2026-12`, based on released `main` checkpoint `99ccfda`. Public release remains unchanged.
- **Championship Bowling** (`arcade/js/games/neon_bowling.js`): Added a per-delivery input arming latch. A released/held keyboard, mouse, or touch action cannot retrigger a second ball after the rack reset; inputs during pinsetter evaluation are discarded. The game camera now tracks viewport aspect changes, and portrait layout moves the control panel clear of touch actions. Focused acceptance checks verified one delivery per input, portrait touch input, a 300-pin perfect game, 150-pin spare scoring, tenth-frame fill balls, and match completion.
- **Spore Runner** (`arcade/js/games/spore_runner.js`): Stop processing the movement/collision portion of a tick as soon as the last pellet enters the level-complete state, preventing an end-of-board collision from replacing progression with game over. Added responsive camera framing with a lower-screen safe area for touch controls, resize handling, and a clean timer reset on restart. The existing deterministic seeded maze generation produced distinct level 1/2 layouts in acceptance.
- **Focused gameplay QA** (`tests/arcade3d-gameplay-repair-qa.mjs`, `npm run test:gameplay-repair`): Exercises real bowling keyboard/mouse/touch deliveries and the pinsetter lock, then frame/scoring/game-over paths; plays and scores a Spore Runner move, completes a board, checks bonus tickets and next-board progression, verifies portrait safe bounds, restart, lives, and game-over.
- **Evidence**: `qa/gameplay-evidence/repairs/` (bowling mobile delivery/tenth frame, Spore Runner completion/mobile screenshots, acceptance JSON, and `videos/gameplay-repair-acceptance.webm`). Browser errors: 0.
- **Delivery**: Implementation commit `412baef6404ce5300743b602cc00e1a292434e9a`; PR #3 is open against `main` and mergeable. GitHub reports no PR status checks for this branch (the repository currently has only the Pages deployment workflow, sourced from `main`). The repair has not been merged or deployed.
- **Scope**: No other cabinet was changed because the owner-provided gameplay defects and existing repository evidence did not identify another concrete failing mechanic; previously recorded catalog and sports results remain preserved and were not rerun. Broader release authorization is still separate from this repair.

## Final Release Handoff — PR #3 (Awaiting Owner Authorization)

- **Release candidate**: `DaCameraGirl/RetroArcade#3`, `repair/gameplay-acceptance-2026-12` at `58cc3662b39eba69d6098b80d3121775688957e6`, based on released `main` at `99ccfdaa5da65a80f8b4960c324075695d495d75`. The repair commits are `412baef6404ce5300743b602cc00e1a292434e9a`, `48969f2112ec79feee1e864e4f1dc5425c0bfbf0`, and `58cc3662b39eba69d6098b80d3121775688957e6`. PR #3 is open and mergeable. No PR checks are configured/reported; do not treat the Pages workflow as a test gate.
- **Regression evidence**:
  - `qa/gameplay-evidence/repairs/gameplay-repair-report.json` records Bowling single-input/pinsetter lock, 300-pin perfect game, 150-pin spare/tenth-frame game, and Spore Runner scoring, reward, distinct next board, portrait framing, restart, lives, and game-over results (`errors: []`).
  - `qa/gameplay-evidence/repairs/` contains the representative screenshots and `videos/gameplay-repair-acceptance.webm`.
  - `qa/gameplay-evidence/final/production-catalog-report.json` records prior 30-cabinet entry/control/state/exit checks; it is not a full-gameplay certification.
  - `qa/gameplay-evidence/final/sports-qa-report.json`, `sports-transition-qa-report.json`, `qa/resort-expansion/resort-qa-report.json`, and the existing milestone/wallet evidence preserve earlier focused regression results. Those passing suites were not rerun for this repair.
- **Release gate**: Wait for explicit owner authorization. Until then, do not merge PR #3, push to `main`, or publish a preview. The current GitHub Pages configuration is legacy branch publishing from `main` at `/`; the repair branch is not the deployment source.
- **Deploy after authorization**: Merge PR #3 to `main` using the approved merge method and record the resulting main commit SHA. Monitor the `pages-build-deployment` workflow for a successful run on that SHA. Then GET `https://dacameragirl.github.io/RetroArcade/` and `https://dacameragirl.github.io/RetroArcade/arcade/` and confirm both return HTTP 200. Report the deployed main commit and Pages run URL; do not describe the PR-head SHA as deployed.
- **Rollback**: With owner/incident authorization, create a revert commit from current `main` for the release commit (`git revert -m 1 <merge-sha>` for a merge commit, or `git revert <release-sha>` for a squash commit). Push the revert through the repository’s normal reviewed PR path; never reset or force-push `main`. Wait for the Pages deployment of the revert to succeed, verify the same two public URLs, and report the rollback commit and workflow run.

## 2026-12-01 Production Catalog Completion (Phase 15)

- **Catalog Completion**: The 30-cabinet catalog now passes sequential enter/control/state/exit browser verification through `tests/arcade3d-production-qa.mjs`.
- **Input Reliability**: Shared input clearing now releases held keyboard/touch actions, pending edges, joystick axes, pointer state, and look/wheel accumulation during disable, blur, and cabinet transitions.
- **Save Reliability**: Save migration and boot normalization now sanitize corrupt leaderboard, statistics, achievement, play-count, volume, avatar, and settings fields before gameplay.
- **Evidence**: `qa/gameplay-evidence/final/production-catalog-report.json` records all 30 cabinet IDs with zero reported browser errors.
- **Existing Verification Preserved**: The sports, wallet, mobile reset, bowling, 9-ball pool, Apex cockpit, fast-travel, lounge-credit, milestone, and resort evidence remain in place.
- **Release State**: All development completion checks pass. Real-speaker audio listening and owner-only physical-phone/mobile gesture verification remain physical-device checks, not code blockers. Public preview publication remains under the owner's release authorization process.

## 2026-12-02 Focused Sports Release Gate (Phase 16)

- **Scope**: Completed focused browser QA for Neon Hoops, Royal Greens Golf, and Grand Slam Tennis only; no new cabinets or full-catalog retest.
- **Transitions**: All three cabinets entered and exited with zero reported browser errors. The test now dismisses the actual initials/game-over UI before continuing between games, avoiding a stale modal blocking the next cabinet.
- **Gameplay**: Neon Hoops scored a 275-point swish and verified one-time ticket payout; Royal Greens completed a nine-hole tour at 34 strokes against par 34; Grand Slam resolved a point, verified tiebreak scoring/serve order, and completed a best-of-three match.
- **Existing safeguards**: Touch input reset and wallet award/spend/reload checks passed unchanged.
- **Evidence**: `qa/gameplay-evidence/final/sports-qa-report.json`, `qa/gameplay-evidence/final/sports-transition-qa-report.json`, and the focused sports screenshots. The previously verified 30-cabinet report remains preserved and was not rerun.
- **Release**: PR #1 was approved, merged to `main` as `c0b7ebfe7cd9c054ddcc3e874a0bd68f2aabce7c`, and deployed successfully through GitHub Pages workflow run `46912041770`.
- **Live verification**: The existing RetroArcade landing page and the new `/arcade/` route both return HTTP 200. The landing page retains the casino entry and now links to the 3D arcade.
- **Preservation**: Casino game mechanics and wallet implementation were not changed. The existing landing page received the approved 3D-arcade entry and Pulse counters/launch tracking; the previously verified 30-cabinet report remains preserved.

## Current Synchronization & Certification Status (Phase 11)

- **Branch**: `arcade-3d` (remote: `https://github.com/DaCameraGirl/RetroArcade.git`)
- **Base Commit Verified**: `fae8a8d` (*Add Game 30 (Apex Grand Prix) and Phases 6-10 Grand Resort Expansion*)
- **Certification Status**: **NOT PRODUCTION-CERTIFIED** — smoke/entry-exit QA (`tests/arcade3d-resort-qa.mjs`, `tests/arcade3d-milestone-qa.mjs`) passed for 30 cabinets, but deeper gameplay verification (complete game sessions, authentic scoring rules, AI behavior, multi-level depth across all 30 games, save v2 migration/corruption recovery, and independent certification matrix) is pending in Phases 12–17.
- **Production Preservation**: `main` (`473797a`) and existing public deployment are preserved untouched.

## 2026-12-01 Sports Gameplay & Wallet Reliability (Phase 12)

- **Neon Hoops** (`arcade/js/games/neon_hoops.js`): Calibrated the charging window to the shot arc, use time-stable ballistic integration, resolve rim-plane crossings before rim deflection, and keep the power preview aligned with the actual trajectory. A controlled release now produces a repeatable swish and score.
- **Royal Greens Golf** (`arcade/js/games/royal_greens_golf.js`): Added out-of-bounds stroke/penalty recovery and a per-hole pickup limit so a nine-hole tour can progress even after repeated misses. Hole results consistently update round totals and completion.
- **Grand Slam Tennis** (`arcade/js/games/grand_slam_tennis.js`): Replaced the short game-count ending with a best-of-three match, six-game sets, win-by-two rules, 7-point tiebreaks, alternating tiebreak serves, set history, and explicit match win/loss state.
- **Tickets, prizes & casino credits** (`arcade/js/core/save.js`, `arcade/js/main.js`, `arcade/js/lounge/games.js`, `arcade/js/lounge/main.js`): Validate ticket award/spend amounts, make game-over payouts idempotent, cap balances, keep redemptions atomic, cap fictional practice-credit balances/payouts, and notify players when browser storage fails instead of silently appearing to save.
- **Targeted gameplay verification** (`tests/arcade3d-sports-qa.mjs`, `tests/lounge-credits-qa.mjs`): Exercised a scored basketball swish, charged golf drive and nine-hole tour completion, an actual tennis point, tiebreak serve order, full match completion, single-award behavior for repeated game-over callbacks, ticket/prize persistence after reload, and a casino slot wager with credit persistence after reload plus recovery from a corrupt jackpot field. The sports browser run also confirms clean launch/exit for the selected cabinets.
- **Evidence**: `qa/gameplay-evidence/final/` (sports screenshots, completed-tour screenshot, QA reports, and `videos/sports-gameplay.webm` plus `credits/videos/lounge-credit-spin.webm`).
- **Still pending**: The three sports games now have targeted gameplay coverage; deeper complete-session and scoring verification remains open for the rest of the 30-game catalog, alongside broader save migration/corruption and independent certification work. Branch remains **NOT PRODUCTION-CERTIFIED**.

## 2026-12-01 Animated Cabinet Visuals (Phase 13)

- **CRT and controls** (`arcade/js/lobby/cabinet.js`, `arcade/js/lobby/room.js`): Drive the existing cabinet CRT shader with room time for gently moving scanlines and low-amplitude phosphor flicker; animate button-cap emissive output alongside the joystick and attract screens.
- **Targeted visual verification**: Browser-launched the lobby and Neon Hoops with no reported browser errors; the focused basketball shot still scored 275 points. Lobby screenshot: `qa/gameplay-evidence/final/arcade-lobby.png`.
- **Still pending**: End-to-end gameplay and responsive-control verification across the remaining catalog and broader visual polish/certification work. Branch remains **NOT PRODUCTION-CERTIFIED**.

## 2026-12-01 Touch Input Reset Reliability (Phase 14)

- **Input lifecycle** (`arcade/js/core/input.js`): Disabling the shared input map now clears held and edge-triggered actions from touch and keyboard as well as the analog touch stick and pointer state, preventing a held mobile control from sticking across pauses/transitions.
- **Targeted regression check** (`tests/arcade3d-sports-qa.mjs`): Verified disabling input releases a held touch action, pending press edge, and joystick axis; the same browser run retained the Neon Hoops 275-point swish, idempotent rewards, and wallet reload persistence.
- **Still pending**: Full touch-device gesture/control verification and complete gameplay coverage of the remaining catalog. Branch remains **NOT PRODUCTION-CERTIFIED**.

## 2026-11-30 Grand Entertainment Resort Expansion (30 Games, Phases 6–10) (`arcade-3d`)

- **Game 30 — Apex Grand Prix & Motorsport Pavilion (Phase 8)** (`arcade/js/games/apex_gp.js`, `arcade/js/lobby/room.js`, `arcade/js/lobby/player.js`, `arcade/js/games/engine.js`, `arcade/js/data.js`):
  - Added Game 30 (`apex-gp`) bringing the resort roster to an even **30 games** (`lobby:all` updated to 30).
  - Dedicated North-East **Motorsport Pavilion** (`x = 1.5..14.5, z = -25..-11`) accessed via illuminated archway (`x = 4.8..8.2, z = -11`) with checkered pit-lane floor and 3D simulator rig.
  - 4 original closed-loop circuits (*Harbor Neon Circuit*, *Sunset Canyon*, *Cyber Speedway*, *Alpine Switchback*), 4 original vehicles (*Valkyrie GT*, *Apex Formula*, *Neon Interceptor*, *Titan Drift*), **Cockpit Cam** (animated steering wheel & dash) & **Chase Cam**, 3 AI opponents, `SINGLE RACE`, `CHAMPIONSHIP`, and `TIME TRIAL` modes, and `Rookie`/`Pro`/`Master` difficulty.
- **Championship Bowling Alley (Phase 6)** (`arcade/js/games/neon_bowling.js`, `arcade/js/lobby/room.js`):
  - Dedicated North-West **Championship Bowling Alley** (`x = -12.5..-1.5, z = -25..-11`) accessed via illuminated archway (`x = -8.2..-4.8, z = -11`).
  - Upgraded `neon-bowling` with 3 polished lanes, animated pinsetter sweep bar, ball return hood & rack, adjustable ball weight (`8–16 lb`), aiming, power & hook spin, pin-to-pin chain-reaction physics, authentic 10-frame scoring, `SOLO`, `VS AI`, `2P LOCAL`, `TOURNAMENT`, and `PRACTICE` modes, and new achievements (`neon-bowling:turkey`, `neon-bowling:champ`).
- **Executive Billiards Club (Phase 7)** (`arcade/js/games/neon_pool.js`, `arcade/js/lobby/room.js`):
  - Upgraded East Wing into **Executive Billiards Club** with brass pendant lighting and lounge signage.
  - Added **9-Ball** diamond rack & official lowest-ball-first ruleset alongside **8-Ball**, **Practice** mode, toggleable **Trajectory Assist**, and achievements (`neon-pool:9ball`, `neon-pool:break`).
- **Multi-Level Depth Upgrades**:
  - Expanded `girder_gauntlet.js` (`STAGE_CONFIGS`) from 4 to **6** distinct stages (`SKYWAY GANTRY`, `REACTOR CORE`).
  - Expanded `whack_a_bot.js` (`BOARD_CONFIGS`) from 4 to **6** distinct board layouts (`CROSSFIRE 5-STAR`, `CIRCUIT RING`).
- **Resort Championship System (Phase 9) & Grand Resort Experience (Phase 10)** (`arcade/js/core/save.js`, `arcade/js/core/ui.js`, `arcade/js/main.js`, `arcade/index.html`):
  - Versioned save schema (`v2` migration from `v1`), Player Profile & Career Stats, Resort Rank XP, Weekly Challenges (`getWeeklyChallenge()`), expanded `TOURNAMENTS`, and JSON Save Export/Import/Reset.
  - Interactive **Resort Directory & Fast Travel** (`KeyN` / `RESORT MAP (N)` button), live 2D **Minimap HUD**, and **Reduced Motion** accessibility toggle.
- **Verification & Evidence**:
  - `tests/arcade3d-resort-qa.mjs`: Verified all **30** games, Bowling, 9-Ball Pool, Apex GP Cockpit Cam, and Fast Travel (`qa/resort-expansion/resort-qa-report.json` + screenshots).

## 2026-11-30 Sports Pavilion Expansion (29 Cabinets) & Luxury Casino Overhaul (`arcade-3d`)

- **Premium Sports Pavilion** (`arcade/js/lobby/room.js`, `arcade/js/lobby/player.js`, `arcade/js/main.js`, `arcade/js/data.js`, `arcade/js/core/audio.js`, `arcade/js/games/engine.js`):
  - Added a dedicated West Wing **Sports Pavilion** (`x = -25..-9, z = -8.4..8.4`) accessed via an illuminated archway (`z = 2.7..6.1`) with stadium hardwood & turf-inlaid flooring, arena ceiling trusses, floodlight banks, trophy/memorabilia display cases, championship banners, spectator bleachers, and 3 distinctive interactive sports stations (`sportsStations`).
  - Added 3 sports soundtracks (`g-hoops`, `g-golf`, `g-tennis`), 3 trophy prizes (`trophy-hoops`, `trophy-golf`, `trophy-tennis`), 3 daily challenges, and updated `lobby:all` to 29 cabinets.
- **Game 27 — Neon Hoops Basketball** (`arcade/js/games/neon_hoops.js`):
  - Hardwood half-court with 3-point arc, glass backboard, breakaway rim, animated 12-strand net, trajectory preview, rim/backboard collision physics, swish/bank-shot detection, streak multiplier (`×1`–`×5` ON FIRE), `TIMED 60s` / `3-PT CONTEST` / `PRACTICE` modes, and `Easy` / `Medium` / `Hard` difficulty.
- **Game 28 — Royal Greens Golf** (`arcade/js/games/royal_greens_golf.js`):
  - 9 distinct landscaped holes (pars 3–5, doglegs, bunkers, water hazards, trees, terrain elevation), 5 clubs (`Driver`, `3-Wood`, `5-Iron`, `Wedge`, `Putter`), wind physics, ball-following camera, optional trajectory preview, `9-HOLE TOUR` / `DRIVING RANGE` / `MINI GOLF` modes, and `Easy` / `Pro` difficulty.
- **Game 29 — Grand Slam Tennis** (`arcade/js/games/grand_slam_tennis.js`):
  - Regulation 3D hard court, animated net, stadium seating, umpire chair, animated player & AI avatars with rackets, serves/forehands/lobs/smashes, authentic tennis scoring (`0/15/30/40/DEUCE/AD/TIEBREAK`), `FULL MATCH` / `PRACTICE` modes, and `Easy` / `Medium` / `Hard` AI.
- **Luxury Casino Overhaul** (`arcade/js/lounge/room.js`, `arcade/js/lounge/main.js`, `arcade/js/lobby/player.js`):
  - Transformed the Casino Lounge into a grand resort-style atrium with veined marble flooring, plush burgundy/gold carpet runners, 3 tiered crystal & gold chandeliers, fluted marble/brass columns, velvet-rope stanchions, VIP marble & mahogany bar, and a dedicated **Grand Slots Room** West Wing (`x = -21..-11`) housing all 5 themed slot cabinets while preserving all 8 practice-credit stations.
- **Verification & Evidence**:
  - `tests/arcade3d-sports-qa.mjs`: Verified all 29 cabinets (`totalCabinets: 29`, `errors: []`) and saved screenshots/videos to `C:\Users\enter\Downloads\GAME_ASSETS\sports-evidence\`.
  - `tests/arcade3d-luxury-casino-qa.mjs`: Verified the Luxury Casino Atrium and all 8 stations (`errors: []`) and saved evidence to `C:\Users\enter\Downloads\GAME_ASSETS\luxury-casino-evidence\`.

## 2026-11-29 Owner Gameplay Feedback & 26-Game Quality Milestone (`arcade-3d`)

- **P0 — Player Avatar & Camera** (`arcade/js/lobby/player.js`, `arcade/js/lobby/avatar.js`, `arcade/js/core/input.js`, `arcade/js/core/assets.js`, `arcade/js/lobby/room.js`, `arcade/index.html`):
  - Fixed third-person camera clipping into the character's head and body with ray-bounds limiting, minimum clearance (`>= 1.2m` safety shell), and obstacle over-shoulder lift.
  - Added smooth camera rotation damping, adjustable scroll/`+`/`-` zoom (`2.1m`–`6.0m`), and camera reset (`KeyC`).
  - Added dual pulsing floor rings and floating `"★ YOU"` badge to clearly distinguish the player from NPC visitors.
  - Upgraded male and female avatars with sculpted expressive faces (blinking eyelids, irises, eyebrows, smiles), fitted multi-part hairstyles, glasses, and proper male/female bone attachments (`MiddleHand.L`, `Foot.L`, `Foot.R`).
- **P1 — Pac-Man Level Completion (`spore-runner`)** (`arcade/js/games/spore_runner.js`):
  - Added BFS reachability guarantee from spawn so every pellet and power pellet is reachable.
  - Displays remaining dots (`LEVEL X · N DOTS`) in the HUD, triggers a `LEVEL COMPLETE!` overlay with bonus points and tickets when `remaining === 0`, and advances to the next maze with increased difficulty.
- **P1 — Neon Air Hockey (`neon-air-hockey`)** (`arcade/js/games/neon_air_hockey.js`):
  - Added `Easy` (default), `Medium`, `Hard`, and `Expert` difficulty settings, `VS BOT`, `2-PLAYER`, and `PRACTICE` modes, capped puck velocity, 3-step sub-stepped collisions, puck/mallet shadows, neon goal creases, and goal celebration banners.
- **P1 — 3D Ping Pong (`neon-pong`)** (`arcade/js/games/neon_pong.js`):
  - Defaulted to forgiving `Easy` mode, added an interactive 4-step `PRACTICE TUTORIAL` (`+25` tickets), upgraded paddles with collars/handles/butt caps, added forward/backward swing velocity + contact-position directional aiming + spin + smash mechanics, scaled ball shadows, and tournament court barriers/lines.
- **P1 — 3D Neon Pool (`neon-pool`)** (`arcade/js/games/neon_pool.js`):
  - Added pocket mouth cushion openings so balls entering pockets are never bounced away by flat rails, plus recessed pocket wells and animated ball-drop physics.
  - Replaced laminate surface with smooth woven billiard baize felt, added diamond rail sights, multi-part cue stick with striking animation, high-contrast numbered balls, and a full Billiards Lounge room (hardwood floor, wainscoting, cue rack, neon sign, high-mounted 3-shade pendant light).
- **P2 — Garden of Doom Visual Overhaul (`garden-of-doom`)** (`arcade/js/games/doom/models.js`):
  - Replaced balloon-sphere trees with sculpted multi-branched stylized trees per world, upgraded the cottage/HQ with porch overhang, door, framed windows, and chimney, added rolling horizon hills, clouds, stepping-stone paths, and distant neighborhood houses, and enhanced zombie facial expressions and scale.
- **Cheetah Pulse & 26-Cabinet Audit** (`arcade/js/main.js`, `tests/arcade3d-milestone-qa.mjs`):
  - Deduplicated per-cabinet `play:` event tracking in `arcade/js/main.js` wrapped in `try/catch` so analytics never blocks gameplay.
  - Verified all 26 cabinets, P0 avatar/camera, P1 fixes, and P2 Garden of Doom in headless Chromium (`0` console/page errors), with acceptance screenshots and videos saved to `C:\Users\enter\Downloads\GAME_ASSETS\milestone-evidence\`.

## 2026-11-29 Phase 5: Ultimate Arcade Experience, P0 Avatar Locomotion & Garden of Doom Overhaul (`arcade-3d`)

- **P0 Avatar Locomotion & Camera Accessibility** (`arcade/js/core/input.js`, `arcade/js/core/assets.js`, `arcade/js/lobby/player.js`, `arcade/index.html`, `arcade/lounge.html`, `arcade/js/main.js`, `arcade/js/lounge/main.js`):
  - Added `ShiftRight` to `KEYMAP.run`, fixed procedural rig fallback walk/run state matching and `Animator.play()` weight/crossfade guards, clamped third-person camera `desired.y >= 0.25`, added avatar model-load fallback, and added visible `3RD PERSON (V)` / `1ST PERSON (V)` HUD toggle buttons in both the Arcade Lobby and Casino Lounge.
- **Arcade Rewards System & Personal Trophy Room** (`arcade/js/data.js`, `arcade/js/core/save.js`, `arcade/js/core/ui.js`, `arcade/js/lobby/avatar.js`):
  - Atomic `Save.redeemPrize()` prevents duplicate rewards and save manipulation; expanded `PRIZES` with collectible trophies (`Garden Guardian Trophy`, `Bot Basher Trophy`, `Dragon Trophy`) and exclusive avatar gear (`Neon Kicks`, `Cyber Visor`, `Champion Crown`, `Starlight Medallion`, `Cyber Neon Jacket`).
  - Added `PERSONAL TROPHY ROOM` and `DAILY CHALLENGE` modals (`getDailyChallenge()` with `Save.completeDaily()` bonus ticket payouts).
- **Living Arcade Environment** (`arcade/js/lobby/room.js`):
  - Added patrolling walking NPCs (`avatar_male`, `cat`), animated Prize Counter Attendant (`rabbit` waving behind counter), Snack & Soda concession/vending stands, and `Atmosphere` switcher (`neon`, `day`, `night`, `party`).
- **Garden of Doom Player Experience Overhaul** (`arcade/js/games/garden_of_doom.js`, `arcade/js/games/doom/ui.js`, `arcade/js/games/doom/models.js`, `arcade/js/games/doom/data.js`):
  - Guided 7-step interactive tutorial (sunlight, planting, defending lanes, upgrading, Doom Chorus, shoveling, wave completion) with animated arrows, highlighted 3D rings, optional `speechSynthesis` voice, and `SKIP TUTORIAL`.
  - Large character-portrait plant cards, cooldown overlays, green/gold/orange/red 3D tile indicators, mouse/touch raycasting, 6-World Campaign Map, Mission Briefings, Victory/Defeat screens, and **Giant Singing Carnivorous Sunflower** with animated jaw, Web Audio melody, and humorous lyrics.
- **Feather Fury & Whack-A-Bot Phase 5 Upgrades** (`arcade/js/games/feather_fury.js`, `arcade/js/games/whack_a_bot.js`):
  - Feather Fury: TNT explosive chain-reaction crates, flying/patrolling targets, and dramatic slow-motion destruction (`0.32x` time-scale).
  - Whack-A-Bot: Articulated animated malfunctioning robot heads/mouths/arms, humorous synthesized robot voices, golden bonus rounds, and multi-hit Mega Bosses.
- **Verification**:
  - Verified all 15 cabinets (`allCabinetsOk: true`, `errors: []`), avatar locomotion, Daily Challenge, and Trophy Room in headless Chromium.
  - Saved live P0 and Garden of Doom new-player acceptance recordings in `C:\Users\enter\Downloads\GAME_ASSETS\`.
  - **Outstanding**: Owner personal verification of live deployed preview (`https://dacameragirl.github.io/RetroArcade-3D-Preview/arcade/`), real-speaker audio listening, and full 30-level human playtest.

## 2026-11-28 Garden of Doom Major Gameplay & Visual Overhaul (`arcade-3d`)

- **12 Killer Garden Plants** (`arcade/js/games/doom/data.js`, `arcade/js/games/doom/models.js`, `arcade/js/games/garden_of_doom.js`):
  - `Savage Sunflower` (sun + melee bite with teeth), `Killer Cactus` (shades + piercing spikes), `Frost Fern` (55% chill), `Venus Doomtrap` (swallows non-bosses whole), `Toxic Mushroom` (poison clouds), `Electric Orchid` (3-target chain lightning), `Vampire Rose` (lifesteal fangs), `Coconut Crusher` (rolling bowling coconuts + knockback), `Thorn Ivy` (roots/immobilizes zombies), `Jalapeno Inferno` (full-lane firestorm), `Pumpkin Cannon` (3x3 explosive pumpkin carnage), `Angry Watermelon` (heavy splash + knockback), each with 3-tier upgrades.
- **6 Worlds x 5 Levels = 30 Unique Levels & 8 Mission Types**:
  - Worlds: `Suburban Backyard`, `Haunted Cemetery`, `Abandoned Farm`, `Toxic Swamp`, `Midnight Carnival`, `Zombie Apocalypse`, each with unique scenery, hazards, and giant bosses + `g-doom-boss` music (`arcade/js/core/audio.js`).
  - Missions: `Garden Defense`, `Rescue Mission` (protect garden gnomes), `Zombie Stampede` (hardware-scaled fast horde), `Survival Onslaught`, `Boss Battle`, `Garden Takeover` (destructible zombie outposts), `Limited Resources`, `Midnight Massacre` (cursor spotlight in darkness), and `Mystery Seeds`.
  - Comedic zombie damage: zombies drop their trousers at <=55% HP to reveal polka-dot boxers.
- **Verified Automated Suites (all passing, 0 errors, 60 FPS across 15 cabinets)**:
  - `tests/arcade3d-doom-worlds.mjs` (6 worlds, 6 bosses, 12 plants, `qa/arcade3d/doom-worlds-contact-sheet.png`, `qa/arcade3d/doom-gameplay.webm`)
  - `tests/arcade3d-diversity.mjs` (30 Feather Fury + 30 Garden of Doom + 4 Girder Gauntlet unique levels)
  - `tests/arcade3d.mjs`, `tests/arcade3d-phase2.mjs`, `tests/arcade3d-campaign60.mjs`, `tests/arcade3d-camera.mjs`, `tests/lounge3d.mjs`

## 2026-11-28 Phase 4 Level Diversity & 15th Cabinet (Whack-A-Bot) Checkpoint (`90a6413`)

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

## Grand resort review

The showroom reference guides the arched entrances, coffered ceiling and chrome details. The sports pavilion uses upholstered banquettes on the existing seating footprint, and the motorsport pavilion uses sapphire wall panels.

The anatomical face uses the body rig around the collar and transitions to the head bone above the neck. Both hands use the MakeHuman study's five three-joint finger chains. Equipment poses set curl per finger. Jacket and hoodie details are separate fitted components and use the selected garment color.

To regenerate the wardrobe, run Blender in background mode with `--python tools/build_grand_avatars.py`. To regenerate the rigged hands from the Blender anatomy studies, use `--python tools/export_grand_anatomical_heads.py -- qa/luxury-production/avatar-anatomy-studies`. Run the focused browser suites in `tests/arcade3d-luxury-production-qa.mjs` with `ARCADE_QA_AVATAR_ONLY=1` and `ARCADE_QA_APEX_ONLY=1`.

Apex uses separate acceleration, braking, steering and grip values for each chassis in both time trials and races. The vehicle picker describes each car's handling before the player starts a race.

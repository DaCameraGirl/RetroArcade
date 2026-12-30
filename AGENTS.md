# RetroArcade Grand — instructions for agents

Live site: https://arcade.dacameragirlstudios.com/. GitHub Pages serves `main`; a merge to
`main` deploys. `CNAME` holds the custom domain: never delete it. Owner: Angela (DaCameraGirl Software Studios).

## Rules
- Preserve the luxury look: midnight blue, sapphire, silver and champagne gold. No neon redesigns,
  cartoon or playground styling.
- The casino is entertainment only: fictional credits, no purchases, no cash-out, no prizes. Keep
  every classic slot between 90% and 98% return (`tests/classic-slot-math-rules.mjs` enforces it).
- Never weaken an assertion to get a pass. If a rule changes, read the expected value from the
  game's own module, as the casino tests do with `slot-math.js`.
- Ask the owner before: purchases, domains or DNS, app-store submissions or policy declarations,
  and changes to other repositories (Command Center changes go through small PRs only).
- On THE BEAST (the owner's Windows PC): never open visible windows for background work, and
  stop any process you started.
- Do not commit recorded videos (`qa/**/videos/` is ignored). Commit screenshots and reports.

## Layout
- `index.html` is the resort entrance, `arcade/` the 3D arcade (`arcade/js/main.js`), and
  `arcade/lounge.html` the casino (`arcade/js/lounge/`). `product/` is the public product page.
- Game catalog: `arcade/js/data.js`, documented in `docs/game-catalog.md`. There are 30 games:
  23 cabinets plus 7 facilities.
- Classic slot maths: `arcade/js/lounge/slot-math.js` (weights, paytables, bonuses) and
  `slot-lines.js` (paylines).
- PWA: `manifest.webmanifest`, `icons/`, `sw.js`, `pwa.js`. After adding or removing files, run
  `node tools/build-offline-manifest.mjs` (CI fails if `offline-manifest.json` is stale).
- Command Center launch contract: `launch.json` plus `docs/command-center-integration.md`.
- Mobile store preparation: `docs/mobile-release.md`.
- Progress log and checklist: `GRAND_ARCADE_EXECUTION.md`.

## Controls
- Lobby: WASD or arrows to walk, mouse or right-side drag to look, E or Use to enter.
- Games: the shared action map is fire/act (Space, click, tap ACT, gamepad A), alt (tap ALT,
  gamepad B/X), pause (Esc, gamepad Start). H shows each game's own controls.
- Every game ends on the results screen, with SAVE initials (keyboard, touch or gamepad),
  PLAY AGAIN or LEAVE CABINET.

## Tests
- Rules (fast): `node tests/classic-slot-math-rules.mjs`, `node tests/classic-slot-lines-rules.mjs`,
  `node tests/bowling-scoring-rules.mjs`, `node tests/launch-contract-rules.mjs`,
  `npm run test:salon`, `npm run test:observatory`.
- Gameplay (browser): `npm test`, `node tests/live-30-gameplay-qa.mjs` (all 30 games with real
  input; `ARCADE_URL=local` serves the checkout, otherwise it tests the live site),
  `node tests/pwa-offline-qa.mjs`, plus the focused suites selected by `ARCADE_QA_*_ONLY`
  (see `.github/workflows/arcade-qa.yml`). Bot-played gameplay suites: `tests/tennis-rally-qa.mjs`,
  `tests/pool-physics-qa.mjs`, `tests/apex-race-qa.mjs`, `tests/pong-rally-qa.mjs`,
  `tests/bowling-physics-qa.mjs` (all in CI `bot-play` matrix).
- CI (Arcade QA) runs on pull requests to `main`. The full run takes about 90 minutes because
  software WebGL is slow; test waits scale by `SLOW = process.env.CI ? 4 : 1`.

## Known limitations
- All browser testing runs in headless Chromium (plus earlier Firefox and WebKit entrance
  checks). No physical phone, tablet or gamepad has been tested.
- The 30-game test plays with scripted random input. It proves controls respond and that the
  results, restart and lobby-return paths work. Skilled play is covered only by the dedicated
  suites (hoops, bowling, tennis, golf, pool entry, skee aim, apex, pinball, spore, garden, slots).
- Avatar hands: relaxed finger curl and neutral wrists enforced by filtering baked MakeHuman hand/wrist tracks; visually verified on male and female previews (`qa/hands/`).
- Current progress and the remaining queue: the last checkpoint in `GRAND_ARCADE_EXECUTION.md`.
- Store packages are not built. The site is at a domain root, so Digital Asset Links can now be served.

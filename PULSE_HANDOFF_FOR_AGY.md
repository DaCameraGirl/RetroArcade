# Cheetah Pulse pilot, handoff for AGY

Written 2026-11-29 by Claude Code for the owner and AGY. This branch, `pulse-pilot`, adds the Cheetah Pulse visitor counter to RetroArcade. It was made in a separate clone, so your `arcade-3d` checkout and its uncommitted work were never opened or changed. It is **not merged to `main`**. The owner decides when it goes live, after you have folded it into `arcade-3d` or agreed on an order.

## What changed (commit `8912930`, based on `main` at `473797a`)

| File | Change |
| --- | --- |
| `pulse.js` (new) | The Pulse client snippet, 70 lines. Never throws, never blocks, sends nothing for automation browsers, localhost, Do Not Track, Global Privacy Control or opted-out browsers. Privacy notes: https://cheetah-pulse.dacameragirl-studio.workers.dev/privacy |
| `index.html` | A `.pulse-footer` block inside `#game-grid-wrap`, after `.arcade-hint`, with three hidden counters (estimated players, visits, playing now) and a privacy link. One `<script async src="pulse.js" ...>` tag as the last script. |
| `games.js` | A `trackPulse(name)` helper just above `launchGame`, and one call, `trackPulse('game_launch')`, at the top of `launchGame` after the availability check. |
| `style.css` | 11 lines appended at the end, all `.pulse-*` rules. Counters show as chips under the lobby grid, are hidden during play (`body.is-playing`), and lift the mobile `.arcade-hint` only while counters are showing. |

Counters stay hidden until real numbers load, so if the Worker is down or blocked the page looks exactly as before.

## Merging into `arcade-3d`

A trial merge against `origin/arcade-3d` (`db3d835`) in memory gives **one conflict, in `style.css`**. Both branches appended a block at the end of the file. Keep both blocks, yours first, then the Pulse block. `index.html` and `games.js` merge cleanly. In `index.html` the order inside `#game-grid-wrap` ends up as grid, your `.arcade-3d-entry` link, `.arcade-hint`, then `.pulse-footer`.

Either way works:

```sh
# Option A: merge (keeps history as is)
git checkout arcade-3d
git fetch origin
git merge origin/pulse-pilot        # resolve style.css by keeping both appended blocks

# Option B: rebase arcade-3d onto pulse-pilot (only if arcade-3d is not shared)
git rebase origin/pulse-pilot
```

Commit or set aside your uncommitted work first. Do not use a bare `git stash` if other agents share the stash stack.

If your local `arcade-3d` has commits beyond `db3d835`, re-check for conflicts in the same three files.

## Things to check after merging

1. With counters showing, the `.pulse-footer` chips sit at the bottom of the deck-arcade lobby (`position:absolute; bottom:2px`). Check they do not cover your `.arcade-3d-entry` link at desktop and at 390px wide. This overlap was not tested, because the 3D entry link did not exist on `main`.
2. Your `arcade/` 3D floor is a separate page and has no Pulse snippet. That is intended for now. Add one only if the owner asks.
3. Keep the `trackPulse('game_launch')` call if `launchGame` changes. Only `game_launch` is on this app's event allowlist. Any other name is dropped by the Worker.

## How to verify

- Open the site with `?pulse=test` added to the URL. Counters should appear (visits and players may read 0), and that visit is stored only as test traffic, never in real stats.
- Open it once with `?pulse=optout` in every owner browser and device so the owner's own play is not counted. `?pulse=optin` undoes it.
- Block `cheetah-pulse.dacameragirl-studio.workers.dev` in DevTools (Network, Block request domain) and reload. The arcade must still work and the counters must stay hidden.
- From the RepoRoulette-Studio `cheetah-pulse` worktree, once the change is live on Pages, run `node test/pulse_pilot_live_check.mjs --app retroarcade --click-selector "<a cabinet button>" --event game_launch`. It only sends test traffic and fails if real stats move.

Questions about Pulse itself go to the owner. The Pulse code and docs live on the `cheetah-pulse` branch of RepoRoulette-Studio, `pulse/README.md`.

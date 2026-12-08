# Grand Salon redesign: design notes

Date: 2026-12-07 · Branch: `feat/grand-casino-expansion` (PR #8) · Owner authorization: change the three Grand Salon machines' reel configurations, bonus mechanics and paytables. Keep the nine classic machines, production and the Unreal installation untouched.

## Intent

The owner found the first Grand Salon machines visually boring and too alike: three rectangular 5×3 screens. Each machine now needs its own gameplay and look: its own reel shape, bonus structure, scenery, sound palette and cabinet silhouette. It must keep the verified practice-credit accounting, which settles exactly once, recovers after a reload, and keeps the corrected ticket-under-wild rule.

## Machines

| | Aurora Cascade | Lantern Festival | Lucky Carousel |
|---|---|---|---|
| Theme | Celestial: auroras, crystals, a ringed planet | Illuminated palace: lanterns, golden dragons | Mechanical carnival: drum, Ferris wheel, brass |
| Reels | 6×5 cluster pays (5+ touching) | 5×4, 40 lines | Curved 3-4-5-4-3, 720 ways |
| Base feature | Cascades with gravity, ladder ×1 to ×12 | Lantern values on reels | WILD expands on reels 2–4; a TICKET on that reel stays a TICKET |
| Bonus | Celestial Voyage: 9 free spins (+3 on retrigger, max 20); the multiplier persists up to ×30; 10-star constellation pays 50× | 20-position Hold & Spin with dragon collectors and a 1,000× Grand; Treasure Chamber chest picks | Prize → Golden → Jackpot wheel ladder; RIDE: 8 free spins with sticky wild reels |
| Screen | Portrait, 1000×1120 | 1120×900 | Wide, 1280×800 |
| Cabinet | Pearl arch, curved portrait screen, arched upper display | Pagoda, dual screen with a palace upper display | Curved panoramic screen under a three-ring 3D wheel |
| Max win | 5,000× | 2,500× | 2,500× |

## Fairness and settlement

- `playRound` decides the whole round, including free spins, respins, chest contents and the wheel chain. It happens at wager time, before `take()` stores `{id, wager, win}` as the pending spin. Recovery after a reload pays that stored total once, if `validPendingWin` accepts it under the machine's `maxWinX`.
- Interactive moments are **gates** on the presentation clock: the voyage launch, each chest pick and each wheel pull. A gate freezes the replay until it is passed. A click passes it, it passes on its own after `GATE_AUTO_MS` (9 s), and Skip passes it as well. A chest pick chooses which chest *reveals* the next predetermined prize, never which prize is won. The rules panel says so.
- Spin during play fast-forwards (skip). It never takes a second wager.

## Approaches considered

1. **Re-skin the 5×3 machines.** It's cheap, but it doesn't meet the request for different gameplay and non-rectangular interfaces. Rejected.
2. **Shared base, per-machine views (chosen).** One rules engine with three mechanics (clusters, lines, ways) and one timeline and gate model, with a separate painter module per machine. The controller, settlement and recovery stay shared, so the verified accounting is reused rather than rebuilt.
3. **Separate mini-apps per machine** (iframes like the arcade games). Each machine would be fully isolated, but that would duplicate the bank and recovery logic, and cabinets could no longer mirror the screen. Rejected.

## Calls made by the builder

- The voyage multiplier rises on each winning cascade, not on each spin. That keeps the climb tied to visible wins.
- The constellation needs one star per winning cascade during the voyage. About 2.3% of voyages complete it, a rare goal.
- Lantern chamber picks: at least three prizes, at most one DOUBLE, then COLLECT.
- Carousel centre-reel strip: the WILD sits two stops above a TICKET, so the corrected ticket-under-wild rule can occur in the base game.
- The physical 3D element is the Carousel's three-ring wheel. Mechanical (physical) reel strips were not built; the reels are painted on canvas screens.
- The camera shots are `seat`, `screen` (bonus intros) and `topper` (Carousel wheel). They ease at about 2.6/s, and reduced effects cut between them.

## Verification

- `npm run test:salon` covers the rules, paytables and returns (400,000 spins per machine, 92–98% band), the pinned ticket/wild regression on painted cells, and painting every stage of all three machines at full and reduced effects through every gate and the skip path.
- The CI job `grand-salon` (`tests/casino-salon-qa.mjs`) plays every bonus in Chromium. It passes gates with real clicks, checks the 3D wheel stage and camera shot, exact settlement, reload recovery, the rules panels, reduced effects and the phone layout in emulation. It saves screenshots as the `arcade-grand-salon-evidence` artifact.
- Physical phones and real-time performance on low-end GPUs have not been verified.

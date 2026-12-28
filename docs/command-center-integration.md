# Command Center integration contract (retroarcade-launch/v1)

This is how Cheetah Command Center's Studio Operations tower launches RetroArcade Grand.
RetroArcade owns everything on this side of the contract. The Command Center owns its own
catalog, tiles and kiosk behavior. Neither side changes the other's internals.

## What RetroArcade publishes

A static file is published with every GitHub Pages release:

`https://dacameragirl.github.io/RetroArcade/launch.json`

| Field | Meaning | Stability |
|---|---|---|
| `contract` | Always `retroarcade-launch/v1` for this version of the contract | Changes only with a new contract version |
| `id` | `retroarcade`, matching the Command Center catalog id and alias | Fixed |
| `launch` | The URL the tower opens: `…/arcade/?enter=1&source=command-center` | Kept working; a move keeps a redirect |
| `entryPoints.arcade` / `.casino` / `.product` | Direct entrances | Kept working |
| `artwork` | 512×512 PNG tile art | May be refreshed |
| `health.url` | This file; a 200 response with the expected `contract` means the release is up | Fixed |
| `virtualCreditsOnly` | Always `true`; the casino has no cash value, purchases or prizes | Fixed |

RetroArcade guarantees:

1. `launch` opens the arcade straight past the entrance page (`enter=1`) on desktop, tablet,
   phone and kiosk screens. It needs no sign-in, cookies or third-party scripts beyond the
   studio's existing Pulse page-view beacon.
2. `source=command-center` only labels the visit for analytics. It changes no behavior.
3. The arcade works inside the kiosk's normal browser window. It must not be put in an iframe:
   the arcade needs fullscreen, pointer lock and gamepad access, which iframes restrict.
4. Once a browser has loaded the site, it keeps working offline through the service worker. The
   kiosk can also use the product page's "Save for offline" action to keep a full local copy.
5. `launch.json` is covered by `tests/launch-contract-rules.mjs`, which runs in CI. A change
   that breaks a field fails the build.

## What the Command Center does

In `web/src/components/studio-applications.ts`, the RetroArcade catalog entry carries the
`launch` URL above plus a short description, the same way the Year in Review entry does:

```ts
{ id: 'retroarcade', label: 'RetroArcade', aliases: ['retroarcade'],
  artwork: '/studio/year-in-review/retroarcade.webp',
  launch: 'https://dacameragirl.github.io/RetroArcade/arcade/?enter=1&source=command-center',
  description: 'RetroArcade Grand: a walkable 3D arcade resort with 30 attractions.' },
```

The tower then shows a launch action for the tile. No local service is involved
(`localService` is not set), so the tile works from every machine, not just the iMac.

Optional: the Command Center can poll `health.url` to show the tile as available or down. It
should treat any response other than 200 with `contract === 'retroarcade-launch/v1'` as down.

## Changing the contract

Only additive changes are allowed within v1. Removing or renaming a field, or changing what
`launch` opens, requires `retroarcade-launch/v2`, published alongside v1 until the Command
Center has moved.


## Planned underground arcade & owner handoff

- **Current status:** Command Center PR #8 is merged (`64523f6`). To show the tower link on the
  kiosk, the owner's `fix/angela-cheetah-roaming` branch needs to merge Command Center `main`.
  RetroArcade agents do not modify the Command Center repository directly.
- **Underground arcade readiness:** When the underground arcade wing is published, it can be
  exposed additively under `retroarcade-launch/v1` (e.g., adding `entryPoints.underground` and
  updating `attractions` in `launch.json`) while keeping `launch`, `health.url`, `id`, and
  `virtualCreditsOnly: true` unchanged.

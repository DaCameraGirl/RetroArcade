# Mobile release guide

RetroArcade Grand reaches phones and tablets in two stages. Stage 1 is live now. Stage 2 needs
owner accounts and decisions. Nothing in this guide has been submitted, declared or paid for.

## Stage 1: installable web app (done, free)

- The site is a Progressive Web App: `manifest.webmanifest`, icons in `icons/`, the service
  worker `sw.js` and its registration in `pwa.js`.
- **Android (Chrome, Edge, Samsung Internet):** open the site and choose *Install app* or
  *Add to Home screen*. It opens fullscreen like a native app.
- **iPhone and iPad (Safari):** Share → *Add to Home Screen*. iOS uses
  `apple-touch-icon.png` and runs the site as a standalone app.
- **Offline:** after the first visit, the pages, code and three.js modules are cached. The
  product page's *Save for offline* button downloads every model, texture and sound (about 38 MB).
- **Updates:** code and styles load network-first, so players get each GitHub Pages release
  the next time they open the app online. Models and sounds refresh when
  `offline-manifest.json` changes version.
- **Release check:** `node tests/launch-contract-rules.mjs` (manifest, icons, worker and the offline
  list) and `node tests/pwa-offline-qa.mjs` (the site loads and plays with the network off).

## Stage 2: store packages (needs the owner)

| Store | Packaging | Owner action needed | Cost |
|---|---|---|---|
| Google Play | Trusted Web Activity built with Bubblewrap (wraps the live PWA) | Play Console account; Digital Asset Links file on the site; content questionnaire | One-time US$25 developer fee |
| Apple App Store | Capacitor iOS shell around the same build (needs a Mac with Xcode) | Apple Developer Program; App Store Connect listing; review | US$99 per year |
| Microsoft Store | PWABuilder package of the live site | Partner Center account | Free for individuals |

Do not use paid cloud build minutes. All three can be built on the studio's own machines.

### Declarations the owner must make

These are policy statements only the account holder can make. They are drafted here and have
not been submitted.

- **Simulated gambling:** the casino lounge simulates slots, roulette, hold'em and craps with
  fictional credits. Google Play's content rating questionnaire and Apple's age rating both
  ask about simulated gambling. Answer yes. Expect an adult or 17+ rating on Apple and at least
  Teen on Google Play.
- **No real-money gambling:** credits cannot be bought, cashed out or exchanged for prizes. There
  are no in-app purchases and no ads.
- **Data safety / privacy nutrition label:** progress, settings and credits stay in the
  browser's local storage on the device. The studio's Pulse beacon records anonymous page views
  (no accounts, no advertising IDs). A privacy policy URL is required. A draft is ready in
  [`docs/privacy-policy.md`](privacy-policy.md) — add a studio support email and publish it at a
  stable HTTPS URL before submitting.
- **Target audience:** not designed for children. Choose 18+ (or 17+) as the target age group
  because of the simulated casino.

### Store listing material (ready)

- Icons: `icons/icon-512.png` (store icon) and `icons/icon-maskable-512.png` (Android adaptive).
- Screenshots: gameplay captures in `qa/live-30/` (desktop) and `qa/mobile-evidence/` (phone).
- Short description: "Walk a 3D luxury arcade resort with 30 attractions. Free to play;
  casino games use virtual credits only."
- Long description: adapt the product page (`product/index.html`).

### Build steps once accounts exist

1. **Google Play (TWA):** `npx @bubblewrap/cli init --manifest https://dacameragirl.github.io/RetroArcade/manifest.webmanifest`,
   then `bubblewrap build`. Publish the generated `assetlinks.json`. GitHub Pages serves a
   project site under `/RetroArcade/`, so Digital Asset Links needs `/.well-known/` on a domain
   root, which means a custom domain. The owner has said Cloudflare and the domain come later.
   Until then, the Play package cannot verify, and Android players should use the installable
   web app.
2. **iOS (Capacitor):** `npm i @capacitor/core @capacitor/ios`, `npx cap init "RetroArcade Grand" com.dacameragirl.retroarcade --web-dir .`,
   `npx cap add ios`, open in Xcode, set the signing team, then archive. Lock orientation to
   allow landscape and portrait, and keep the status bar hidden in games.
3. **Microsoft Store:** submit the manifest URL at pwabuilder.com, download the MSIX package
   and upload it in Partner Center.

## Device checks before any store submission

- Touch: the movement stick, action buttons, pause and *Leave cabinet* in portrait and landscape
  (`node tests/arcade3d-mobile-qa.mjs`, `node tests/full-30-gameplay-qa.mjs`).
- Performance: hold 30 fps or better on a mid-range phone in the lobby and in the three heaviest
  games (Apex Grand Prix, Royal Greens Golf, Cosmic Pinball). Touch devices start on the Low
  quality preset, and players can change it in Settings.
- Audio starts only after a tap (mobile autoplay rules).
- Offline: turn on airplane mode after *Save for offline* and play one game of each type.

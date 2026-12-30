# Moving to arcade.dacameragirlstudios.com without losing progress

Status: prepared, not switched on. The arcade stays at https://dacameragirl.github.io/RetroArcade/ until Angela approves the move.

## Why it needs care
Browsers keep saves per address. Setting a custom domain makes GitHub redirect the old address, and the new address starts empty.

## How saves move
1. Every project on `dacameragirl.github.io` shares one browser storage area, so a copy of `transfer/` in a small repository there, `retroarcade-progress`, can read RetroArcade's saves before and after the move. There is no deadline for players.
2. The new address shows "Played at our old address?" to a browser with no progress. It leads to the copy, which reads the saves and returns with them after the `#` in the address. Browsers do not send that part to any server.
3. The new address shows what it found, asks, backs up what it had, writes, reads back and can undo. The old saves are never changed or deleted.
4. A file copy (save and load) covers another device, a blocked transfer or a very large save.

`transfer/save-transfer.mjs` lists every key that moves. A new save key must be added there; a test compares the list with the code.
Not moved: the offline download (it downloads again) and the anonymous "seen before" marker for visit counts. An installed app must be installed again from the new address.

## Order of the switch
1. Create the public repository `retroarcade-progress` with the files of `transfer/` as its root and turn on Pages. Keep it permanently and never give it a custom domain.
2. Verify the domain in GitHub's Pages settings.
3. In one release: set `OPEN` to `true` in `transfer/page.mjs` (here and in the copy), add `CNAME`, and update the github.io addresses in `product/`, `launch.json` and tests.
4. Add the DNS record straight after, wait for the certificate, enforce HTTPS.
5. Check with a real save made on the old address before the switch, in Chrome, Edge, Firefox and Safari on a phone.
6. Undo if needed: remove `CNAME` and the custom domain. The old address returns with its saves as they were. Progress made at the new address in between stays there and can be carried back with the file copy.

## Checks
`node --test tests/save-transfer.test.mjs` and `python tests/save-transfer-browser.py`. The browser test passes in Chromium, Firefox and WebKit (the Safari engine), with the old address redirecting as GitHub does. Not yet run: a real iPhone or Android phone, the real addresses.

# Session patches over uncommitted owner work

Some game files had uncommitted owner rewrites when this session started. When a
session fix depends on that rewrite, it can't be committed on its own. The fix
stays in the working tree on top of the owner's changes, and its exact diff is
recorded here so it can be reviewed or reapplied. Each patch goes from the
owner's uncommitted version to the session's version.

| Patch | File | What it does | Verified by |
|---|---|---|---|
| `hoops-live-rebound.patch` | `arcade/js/games/neon_hoops.js` | Live rebound phase: the ball rolls, bounces off the walls, and is collected on foot or by a courtside rebounder's ballistic lob pass, with no snap back into the hand. Net drag on made shots, a 0.22 s catch blend, a ~0.25 s shot gather instead of a one-frame snap, and the ball released from where it is held (the old code read the hand mid-frame, so the ball dropped 0.5 m). Clearer HUD mode label. Peak ball speed is exposed for QA. | `node tests/hoops-gameplay-qa.mjs` |

Also in the working tree only: `arcade/js/games/neon_pong.js` renames the inner
paddle-tilt constants `p1TargetX` and `p1TargetZ` to `p1PaddleX` and `p1PaddleZ`.
They shadowed the player-position variables, so the owner's ping pong rewrite
threw an error every frame.

To reapply over a fresh copy of the owner's version: `git apply docs/patches/<name>.patch`.

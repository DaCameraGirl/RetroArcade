# Resort avatar provenance

The avatars used by the player, the casino staff, lobby guests and every game
participant are the `human_*.glb` files in `arcade/assets/models/`. They are
built by our own Blender script from openly licensed CC0 human assets. No paid
or proprietary asset is used.

## Sources

| Input | What is used | License | Source |
| --- | --- | --- | --- |
| MakeHuman base mesh `hm08` (`data/3dobjs/base.obj`) | Body topology and UVs | CC0 1.0 (explicit release, September 2020) | MPFB 2.0.18 package, `add-on-mpfb-v2.0.18.zip`, SHA-256 `c075b3e9b94b8e5556a5f03f4653602d02ea306de08126e8f55ed6dee28a2dad`, from <https://extensions.blender.org/add-ons/mpfb/> |
| MakeHuman targets (`data/targets/**`) | Gender, ethnicity blend, muscle, weight, height, proportions, small face refinements, Smile morph | CC0 1.0 | same package |
| MakeHuman Mixamo rig and weights (`data/rigs/standard/rig.mixamo.json`, `weights.mixamo.json`) | Skeleton joint placement and skin weights (52 bones, three joints per finger) | CC0 (stated in the files) | same package |
| MakeHuman system assets | Skins, high-poly eyes, eyebrows, eyelashes, 7 hair styles, 9 garments, 2 shoes | CC0 1.0 (all 94 assets marked CC0 in `packs/makehuman_system_assets.json`) | `makehuman_system_assets_cc0.zip`, SHA-256 `b542127a8e25547c7c29c19f2d1d2adb9a664c80396ecd694095dbc8028a0107`, from <http://files.makehumancommunity.org/asset_packs/makehuman_system_assets/> |
| Quaternius "Animated Woman" (`arcade/assets/models/avatar.glb`) | Idle, Walking, Running, Sitting and SitIdle motion, retargeted | CC0 1.0 | <https://poly.pizza/m/9kF7eTDbhO> |

Only data files are read from the MPFB package. MPFB's GPL program code is not
run, bundled or redistributed.

## What is ours

* `tools/prepare_human_textures.py` turns the CC0 textures into tint-ready
  detail maps. Skin, hair and clothing take the player's chosen colours at
  runtime. Printed MakeHuman logos on the stock tees are discarded: tops are
  rebuilt from each garment's ambient-occlusion fold map. Watermarks in unused
  atlas corners are filled.
* `tools/build_human_avatars.py` blends the targets, fits every proxy to the
  body, builds the rig, adds eye bones for gaze, computes a procedural Blink
  shape from the eyelid margins, retargets the clips and synthesises the
  TurnLeft/TurnRight steps. It splits garments into top and bottom by UV
  island, and records which body faces each outfit covers. It exports
  Draco-compressed GLBs with WebP textures.
* `arcade/js/lobby/avatar.js` binds hair and outfit parts to the body skeleton.
  It tints the materials, hides covered skin and plays blink and gaze.

## Rebuild

```sh
# Unpack data/ from the MPFB zip and the system asset zip into a scratch folder.
python tools/prepare_human_textures.py <system-assets> <scratch>/textures
blender --background --factory-startup --python tools/build_human_avatars.py -- \
    <mpfb>/data <system-assets> <scratch>/textures
node tools/render-avatar-lab.mjs qa/avatar-lab   # review renders
```

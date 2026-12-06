# Arcade asset licensing manifest

The files in `assets/models/` are catalogued individually in [`models.json`](assets/models/models.json): each downloaded `.glb` entry gives its title, creator, CC0 license, Poly Pizza listing and exact download URL. Poly Pizza hosts work credited to Quaternius, Kenney, Polygonal Mind and CreativeTrio. The original downloads are kept intact. `asteroid.glb` is a custom mesh made in Blender 5.1 using the ambientCG Rock030 CC0 maps; [`tools/build_asteroid.py`](../tools/build_asteroid.py) reproduces it. Models currently used in the lobby and games are listed below; the remaining downloaded files are retained for the planned visual pass.

| Model files | Current use |
| --- | --- |
| `avatar.glb` | Source rig and fallback for the female visitor, CC0 Quaternius/GLB_FACTORY |
| `grand_body_female.glb`, `grand_body_male.glb`, `grand_body_male_long.glb` | Grand visitors and participants. Blender sculpt and topology refinement from the three bundled CC0 Quaternius source rigs, with their skinning and animation clips. Rebuild with [sculpt_grand_avatar_bases.py](../tools/sculpt_grand_avatar_bases.py). |
| `grand_avatar_female.glb`, `grand_avatar_male.glb` | Original Blender hair, articulated hand surfaces, sneakers and garment trim. Rebuild with [build_grand_avatars.py](../tools/build_grand_avatars.py). |
| `grand_face_female.glb`, `grand_face_male.glb` | Original Blender lip and eyelid surfaces with paired blink shapes. Rebuild with [build_grand_face_details.py](../tools/build_grand_face_details.py). |
| `grand_anatomical_head_*.glb`, `grand_anatomical_hands_*.glb` | Blender face, eyelid, neck, iris, brow and hand geometry based on the MakeHuman v1.3.0 CC0 base mesh and adult morphs. The Grand bind-space export fits the existing game rigs. [Asset license](https://www.makehumancommunity.org/about/license.html) and [pinned input data](https://github.com/makehumancommunity/makehuman/tree/v1.3.0/makehuman/data). |
| `ship_a.glb`, `ship_b.glb`, `speeder.glb` | Rock Drift and Swarm Strike ships, the Rock Drift saucer and Orbit Siege craft |
| `raccoon_static.glb` | Critter Crossing player; Blender baked from the original Quaternius CC0 raccoon with armature removed |
| `raccoon.glb` | Original animated Quaternius raccoon retained as the documented source |
| `gnome.glb` | Garden Wyrm player |
| `rabbit_static.glb`, `robot_static.glb` | Pyramid Pogo, Burrow Blaster and Girder Gauntlet player meshes baked from the original CC0 assets |
| `cat_static.glb` | Girder Gauntlet rescue kitten, Blender baked from the original [Quaternius CC0 cat](https://poly.pizza/m/qKICY6xla2) |
| `hammer.glb` | Girder Gauntlet power up, [CreativeTrio CC0 Sledge Hammer](https://poly.pizza/m/yfAhQ8PECT) |
| `rabbit.glb`, `robot.glb` | Original animated CC0 sources retained for future rig work |
| `asteroid.glb`, `spiky_static.glb`, `mech.glb`, `spider_static.glb`, `blob_static.glb`, `worm.glb` | Game enemies; Worm is Quaternius CC0 from [Poly Pizza](https://poly.pizza/m/KiNAaBa4cK) |
| `spiky.glb`, `spider.glb`, `blob.glb` | Original animated CC0 sources retained for future rig work |
| `car.glb`, `sports.glb`, `taxi.glb`, `truck.glb` | Critter Crossing traffic |
| `stool.glb`, `plant.glb` | Lobby seating and greenery; [Kenney bar stool](https://poly.pizza/m/2do92chR2k) and [Quaternius plant](https://poly.pizza/m/RptHDDjUGW), both CC0 |
| `duck.glb`, `chicken.glb`, `cat.glb`, `birb.glb`, `dragon.glb` | Prize counter collectibles; `cat.glb` is also the source for the Girder rescue kitten |
| `bat.glb`, `car2.glb`, `police.glb`, `pickup.glb`, `slime.glb`, `mushroom.glb`, `mushnub.glb`, `astronaut.glb` | Downloaded CC0 assets held for further scene work |
| `avatar_male.glb`, `avatar_male_long.glb` | Male source rigs and fallback outfits, CC0 Quaternius/GLB_FACTORY |
| `gator.glb`, `lionfish.glb`, `monster.glb`, `scorpion.glb` | Procedural rigged creature models exported from `GLB_FACTORY` (animated in-engine via `Animator` node rigs); used in Garden of Doom, Critter Crossing, Burrow Blaster, Swarm Strike |
| `emperor_scorpion.glb` | Rigged scorpion (`Attack`, `Idle`, `Walk` skeletal clips); used in Garden of Doom and Garden Wyrm |

The static conversions are reproducible with [`tools/build_raccoon_static.py`](../tools/build_raccoon_static.py); they retain the original materials and mesh geometry. The original rigged models were not reliably visible in the browser scene. The static versions are a visual reliability fix; animation polish remains open.

The anatomical meshes are reproducible with [build_grand_anatomy_studies.py](../tools/build_grand_anatomy_studies.py) and [export_grand_anatomical_heads.py](../tools/export_grand_anatomical_heads.py). The first script saves editable Blender studies and rendering setups. The second exports the surfaces into the two existing avatar bind spaces. The study files and renders are in [avatar-anatomy-studies](../qa/luxury-production/avatar-anatomy-studies).

The texture sets in `assets/textures/` are catalogued individually in [`textures.json`](assets/textures/textures.json). Each map file (`*_color.jpg`, `*_normal.jpg`, `*_rough.jpg`, `*_metal.jpg`, `*_ao.jpg`) inherits its set's ambientCG source page and CC0 1.0 license. The lobby uses carpet, brick, ceiling, laminate and brushed metal. Game floors use moss, soil, asphalt and rock. The other sets are held for further scene work.

| Font file | Source | License | Use |
| --- | --- | --- | --- |
| `fonts/PressStart2P-Regular.ttf` | [Google Fonts, Press Start 2P](https://fonts.google.com/specimen/Press+Start+2P) | SIL Open Font License 1.1 | Arcade UI |
| `fonts/VT323-Regular.ttf` | [Google Fonts, VT323](https://fonts.google.com/specimen/VT323) | SIL Open Font License 1.1 | Arcade UI |

| HDRI file | Source | Creator | License | Use |
| --- | --- | --- | --- | --- |
| `hdri/neon_photostudio_1k.hdr` | [Poly Haven Neon Photostudio](https://polyhaven.com/a/neon_photostudio), [exact 1K download](https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/1k/neon_photostudio_1k.hdr), MD5 `df19f0735e91abfb02558d898114efd3` | Sergej Majboroda | CC0 | Medium and higher reflections |

`hdri/night.hdr` was present in the handoff. Its Radiance header has no creator or source metadata. It is **not loaded by the current app**; its origin and license need verification before use or inclusion in a public preview. The procedural cabinet art and synthesized audio are original to this project. Three.js 0.160.0 is bundled in `vendor/three/` from the official npm tarball (SHA-1 `cd1e4dbd01aee0719280a9086d75545db52b7a8f`) under its included MIT `LICENSE`.

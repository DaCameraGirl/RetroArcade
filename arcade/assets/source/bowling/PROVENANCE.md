# Bowling equipment provenance

`bowling_ball.blend`, `bowling_pin.blend`, and their GLB exports are original
geometry generated in this repository by `tools/build_bowling_equipment.py`
using Blender 5.1. No third-party model, texture, or paid service was used.

The owner-provided concept in
`docs/art-direction/RetroArcade-Luxury-References/02-Bowling/` is an appearance
reference. It is not embedded in either GLB or loaded by the runtime.

The ball is 0.42 m in diameter with three physical finger bores. The pin is
0.47 m tall with a lathed body and two red neck bands. Both use PBR glTF
materials. Gameplay collision remains in the existing simplified physics code.

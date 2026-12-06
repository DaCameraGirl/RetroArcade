# Art direction: authentic luxury, not neon

## Venue palette

RetroArcade Grand uses the December 6 palette for shared resort architecture and navigation. Use graphite and black marble for the main floor, brushed chrome for trim, and sapphire, emerald, and violet to distinguish destinations. Keep natural materials where the equipment calls for them, including bowling lanes and cue shafts.
- Warm ivory #E9E0D1; natural walnut #563B2E; oak #B68C59; charcoal #333435.
- Brushed steel #9EA4A7; restrained brass #B08A53; billiard green #205B45; court blue #326F99.
- These values are a starting point only; do not recolor branded cabinet artwork indiscriminately.
- Use warm, neutral lights around 3000–3500 K in lounges and neutral task lighting in courts. Maintain sufficient visibility and avoid excessive bloom.
- Use neutral task lighting for gameplay and separate jewel-toned architectural wash from the work surface. Keep metals readable across the graphics presets.
- Real material detail: wood grain following construction, fine metal roughness, glass reflections, cloth texture, readable typography, sensible scale and contact shadows.
- Distinct stylized game worlds remain appropriate for space, rhythm and maze games. No gratuitous neon borders or glowing primitive models.

## Asset production
- Establish model scale in meters and realistic equipment proportions. Use clean UVs, appropriate pivots, compact meshes and invisible simplified collision proxies.
- Author base color in sRGB, normal/roughness/metallic in linear space; use compressed textures/atlases where supported. No fake emissive materials to hide missing geometry.
- Selected avatar stays consistent across activities, with proper face anatomy, exactly two visible eyes, hand grips, equipment sockets and natural animations. Use clear gameplay camera framing.
- Prefer reusable models, lazy loading, instancing, selectable shadow/graphics quality and no high-cost always-on reflection effects; target the owner's integrated-GPU desktop and mobile.
- Document provenance and licensing for every externally sourced production asset. Artwork here is AI-generated concept reference; no third-party asset license or production geometry is implied.

## Visual acceptance
Compare screenshots from the actually running game to the local references: silhouette, scale, materials, equipment placement, camera readability, lighting and avatar participation. A static mockup or a standalone Blender render is not a gameplay acceptance result. Do not claim an image is a UV-ready texture or GLB. Preserve functional gameplay and verify input edge cases, scoring and progression.

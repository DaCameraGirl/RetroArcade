# Blender workflow for RetroArcade Grand

Model and texture in a working `.blend` file. For animated assets, give each action a distinct name and check scale, pivot and motion in the target game. Use the existing project reference boards for visual review.

The Rock Drift builder can write a new review GLB with embedded color and normal maps. Run from the repository root in PowerShell.

```powershell
$review = Join-Path $env:TEMP ("rock-drift-review-" + (Get-Date -Format yyyyMMdd-HHmmss) + ".glb")
blender --background --factory-startup --disable-autoexec --python-exit-code 1 --python tools/build_asteroid.py -- --output $review
```

Open the review GLB in Blender to check geometry, UVs and materials. Evaluate approved exports in the game's own viewer for model scale, pivot, performance and gameplay readability before publishing. The project also has dedicated builders for avatars, bowling equipment and Apex cars. Review their output locations before running them, because those builders can write project assets directly.

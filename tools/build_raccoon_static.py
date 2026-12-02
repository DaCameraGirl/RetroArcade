"""Bake a bundled CC0 GLB's visible meshes to a browser-friendly static mesh.

Usage: blender --background --python tools/build_raccoon_static.py -- robot
Without a model argument, bakes raccoon for reproducibility of the first fix.
"""
import bpy
import sys
from pathlib import Path
from mathutils import Vector

root = Path(__file__).resolve().parents[1]
name = sys.argv[sys.argv.index('--') + 1] if '--' in sys.argv else 'raccoon'
if name not in {'raccoon', 'robot', 'rabbit', 'spider', 'blob', 'spiky', 'cat', 'avatar'}:
    raise SystemExit('Unsupported source model')
source = root / f'arcade/assets/models/{name}.glb'
target = root / f'arcade/assets/models/{name}_static.glb'
bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete(use_global=False)
bpy.ops.import_scene.gltf(filepath=str(source))
deps = bpy.context.evaluated_depsgraph_get()
baked = []
for obj in list(bpy.data.objects):
    if obj.type != 'MESH' or not obj.data.materials:
        continue
    bounds=[obj.matrix_world @ Vector(c) for c in obj.bound_box]
    print('SOURCE', obj.name, len(obj.data.polygons), [(m.name, m.blend_method if hasattr(m, 'blend_method') else '') for m in obj.data.materials],
          'world_min',tuple(min(p[i] for p in bounds) for i in range(3)), 'world_max',tuple(max(p[i] for p in bounds) for i in range(3)))
    evaluated = obj.evaluated_get(deps)
    mesh = bpy.data.meshes.new_from_object(evaluated, preserve_all_data_layers=True, depsgraph=deps)
    copy = bpy.data.objects.new(obj.name + '_static', mesh)
    bpy.context.collection.objects.link(copy)
    copy.matrix_world = obj.matrix_world.copy()
    baked.append(copy)
for obj in bpy.data.objects:
    obj.select_set(obj in baked)
bpy.context.view_layer.objects.active = baked[0]
bpy.ops.export_scene.gltf(filepath=str(target), export_format='GLB', use_selection=True, export_apply=True, export_yup=True)
print('EXPORTED', target, target.stat().st_size, 'bytes', len(baked), 'meshes')

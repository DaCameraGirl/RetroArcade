"""Build the Rock Drift asteroid GLB in Blender 5.1.

Run: blender --background --factory-startup --python tools/build_asteroid.py
Pass -- --output PATH to stage a new GLB for review.
The mesh is original; its embedded rock maps are the ambientCG Rock030 CC0 set.
"""
import argparse
from pathlib import Path
import random
import sys

import bpy
from mathutils import noise

ROOT = Path(__file__).resolve().parents[1]
DEFAULT_OUTPUT = ROOT / "arcade/assets/models/asteroid.glb"
TEX = ROOT / "arcade/assets/textures"

parser = argparse.ArgumentParser()
parser.add_argument("--output", type=Path, help="Write a new review GLB at this path.")
args = parser.parse_args(sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else [])
output = args.output.resolve() if args.output is not None else DEFAULT_OUTPUT
if args.output is not None:
    if output.suffix.lower() != ".glb":
        parser.error("--output must end in .glb")
    if output.exists():
        parser.error(f"review output already exists: {output}")
    output.parent.mkdir(parents=True, exist_ok=True)

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=3, radius=1)
rock = bpy.context.object
rock.name = "RockDrift_Asteroid"
rng = random.Random(1984)
for vertex in rock.data.vertices:
    direction = vertex.co.normalized()
    broad = noise.noise_vector(direction * 2.1).length - 0.85
    fine = noise.noise(direction * 7.4)
    radius = 1 + broad * 0.21 + fine * 0.12 + rng.uniform(-0.035, 0.035)
    vertex.co *= radius
rock.data.update()
for polygon in rock.data.polygons:
    polygon.use_smooth = True
bpy.context.view_layer.objects.active = rock
bpy.ops.object.mode_set(mode="EDIT")
bpy.ops.mesh.select_all(action="SELECT")
bpy.ops.uv.smart_project(island_margin=0.02)
bpy.ops.object.mode_set(mode="OBJECT")

material = bpy.data.materials.new("Rock030_CC0")
material.use_nodes = True
nodes = material.node_tree.nodes
links = material.node_tree.links
bsdf = nodes.get("Principled BSDF")
bsdf.inputs["Roughness"].default_value = 0.82

def image_node(name, file, color_space):
    image = bpy.data.images.load(str(TEX / file))
    image.colorspace_settings.name = color_space
    node = nodes.new("ShaderNodeTexImage")
    node.name = name
    node.image = image
    return node

color = image_node("Rock030 color", "rock_color.jpg", "sRGB")
normal = image_node("Rock030 normal", "rock_normal.jpg", "Non-Color")
normal_map = nodes.new("ShaderNodeNormalMap")
normal_map.inputs["Strength"].default_value = 0.65
links.new(color.outputs["Color"], bsdf.inputs["Base Color"])
links.new(normal.outputs["Color"], normal_map.inputs["Color"])
links.new(normal_map.outputs["Normal"], bsdf.inputs["Normal"])
rock.data.materials.append(material)

bpy.ops.export_scene.gltf(filepath=str(output), export_format="GLB", use_selection=True, export_apply=True)
print(f"Exported {output}")

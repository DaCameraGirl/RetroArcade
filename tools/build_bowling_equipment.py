"""Build original, meter-scale bowling equipment for the playable alley.

Run with Blender 5.1 in background mode. The .blend source and GLBs are saved
inside the existing arcade asset tree; no third-party model is used.
"""

from pathlib import Path
import math
import bpy


ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "arcade" / "assets" / "source" / "bowling"
MODELS = ROOT / "arcade" / "assets" / "models"
SOURCE.mkdir(parents=True, exist_ok=True)


def material(name, color, roughness, metallic=0):
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*color, 1)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*color, 1)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    return mat


def clear():
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)


def export(name):
    bpy.ops.object.select_all(action="DESELECT")
    for obj in bpy.context.scene.objects:
        if obj.type == "MESH":
            obj.select_set(True)
    bpy.ops.export_scene.gltf(
        filepath=str(MODELS / f"{name}.glb"),
        export_format="GLB",
        use_selection=True,
        export_apply=True,
    )


clear()
shell = material("Burgundy resin", (0.25, 0.025, 0.055), 0.17, 0.18)
hole_material = material("Finger-hole interior", (0.012, 0.008, 0.011), 0.36)
bpy.ops.mesh.primitive_uv_sphere_add(segments=48, ring_count=32, radius=0.21)
ball = bpy.context.object
ball.name = "Bowling ball - drilled resin"
ball.data.materials.append(shell)
bpy.ops.object.shade_smooth()

for index, (x, y, radius) in enumerate(((-0.047, 0.065, 0.027), (0.046, 0.068, 0.027), (0, -0.025, 0.032))):
    bpy.ops.mesh.primitive_cylinder_add(vertices=24, radius=radius, depth=0.19, location=(x, y, 0.175))
    cutter = bpy.context.object
    cutter.name = f"Finger bore {index + 1}"
    bpy.context.view_layer.objects.active = ball
    mod = ball.modifiers.new("Finger hole", "BOOLEAN")
    mod.operation = "DIFFERENCE"
    mod.solver = "EXACT"
    mod.object = cutter
    bpy.ops.object.modifier_apply(modifier=mod.name)
    bpy.data.objects.remove(cutter, do_unlink=True)

# Dark socket walls are part of the physical bore; the separate inset disks
# keep the holes readable under browser lighting without emissive shading.
for x, y, radius in ((-0.047, 0.065, 0.027), (0.046, 0.068, 0.027), (0, -0.025, 0.032)):
    bpy.ops.mesh.primitive_cylinder_add(vertices=24, radius=radius * 0.92, depth=0.003, location=(x, y, 0.083))
    bpy.context.object.name = "Finger bore floor"
    bpy.context.object.data.materials.append(hole_material)

export("bowling_ball")
bpy.ops.wm.save_as_mainfile(filepath=str(SOURCE / "bowling_ball.blend"))

clear()
ivory = material("Pin ivory", (0.89, 0.87, 0.81), 0.28)
red = material("Pin red bands", (0.55, 0.028, 0.025), 0.28)
profile = [
    (0.0, 0.0), (0.073, 0.0), (0.087, 0.012), (0.096, 0.045),
    (0.101, 0.09), (0.092, 0.145), (0.073, 0.205), (0.056, 0.265),
    (0.052, 0.312), (0.058, 0.355), (0.057, 0.389), (0.047, 0.42),
    (0.034, 0.451), (0.018, 0.467), (0.0, 0.47),
]
segments = 32
verts = []
faces = []
for radius, z in profile:
    for i in range(segments):
        theta = 2 * math.pi * i / segments
        verts.append((radius * math.cos(theta), radius * math.sin(theta), z))
for row in range(len(profile) - 1):
    for i in range(segments):
        j = (i + 1) % segments
        faces.append((row * segments + i, row * segments + j, (row + 1) * segments + j, (row + 1) * segments + i))
mesh = bpy.data.meshes.new("Bowling pin lathe")
mesh.from_pydata(verts, [], faces)
mesh.update()
pin = bpy.data.objects.new("Competition bowling pin", mesh)
bpy.context.collection.objects.link(pin)
pin.data.materials.append(ivory)
for polygon in mesh.polygons:
    polygon.use_smooth = True
bpy.context.view_layer.objects.active = pin
bpy.ops.object.select_all(action="DESELECT")
pin.select_set(True)
bpy.ops.object.mode_set(mode="EDIT")
bpy.ops.mesh.select_all(action="SELECT")
bpy.ops.uv.smart_project(island_margin=0.02)
bpy.ops.object.mode_set(mode="OBJECT")

for z, radius in ((0.344, 0.058), (0.375, 0.058)):
    bpy.ops.mesh.primitive_torus_add(major_segments=32, minor_segments=8, location=(0, 0, z), major_radius=radius, minor_radius=0.007)
    band = bpy.context.object
    band.name = "Red neck band"
    band.data.materials.append(red)
    bpy.ops.object.shade_smooth()

export("bowling_pin")
bpy.ops.wm.save_as_mainfile(filepath=str(SOURCE / "bowling_pin.blend"))

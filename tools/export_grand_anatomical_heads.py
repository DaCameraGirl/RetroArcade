"""Fit the Blender head and hand surfaces to the two Grand avatar bind spaces.

Run build_grand_anatomy_studies.py first, then:
blender --background --python tools/export_grand_anatomical_heads.py -- STUDIES
"""

from math import exp
from pathlib import Path
import sys

import bmesh
import bpy
from mathutils import Matrix, Vector


ROOT = Path(__file__).resolve().parents[1]
PROFILES = {
    "female": (48.61, 52.28, 2.65, 1.27, 3.50, 3.15),
    "male": (44.67, 48.17, 2.18, 1.04, 3.20, 2.75),
}
MODELS = ROOT / "arcade" / "assets" / "models"
sys.path.insert(0, str(ROOT / "tools"))
sys.dont_write_bytecode = True
from sculpt_grand_avatar_bases import AvatarFile


def bind(side, front, height, female):
    return Vector((front, -height, side) if female else (side, -height, -front)) * .001


def neck_limits(model, cut, female):
    avatar = AvatarFile(MODELS / model)
    body = avatar.doc["meshes"][0]["primitives"]
    primitive = body[0] if female else next(
        part for part in body if avatar.doc["materials"][part["material"]]["name"] == "Skin")
    attrs = primitive["attributes"]
    coords = avatar.read(attrs["POSITION"])
    uv = avatar.read(attrs["TEXCOORD_0"]) if female else None
    neck = []
    for i, (x, y, z) in enumerate(coords):
        side, front = (y * 1000, x * 1000) if female else (x * 1000, -y * 1000)
        if abs(side) < 2.5 and abs(z * 1000 - cut) <= .40 and (not female or int(uv[i][1] * 32) == 1):
            neck.append((side, front))
    sides, fronts = zip(*neck)
    return max(abs(min(sides)), max(sides)), min(fronts), max(fronts)


def prepare(studies, profile):
    bpy.ops.wm.open_mainfile(filepath=str(studies / f"{profile}-face-study.blend"))
    skin = bpy.data.objects["Sculpted head and neck"]
    eyes = [bpy.data.objects[f"{side} eyeball"] for side in ("l", "r")]
    brow = bpy.data.objects["Groomed brows"]
    # Convert the groom to mesh for the runtime. The Blender study keeps the
    # editable splines and studio lighting.
    bpy.ops.object.select_all(action="DESELECT")
    bpy.context.view_layer.objects.active = brow
    brow.select_set(True)
    bpy.ops.object.convert(target="MESH")
    brow = bpy.context.object
    brow.name = "GrandBrows"
    measures = [eye.location.copy() for eye in eyes]
    radius = max((vert.co.length for vert in eyes[0].data.vertices))
    eye_height, crown, front_eye, side_eye, down, depth = PROFILES[profile]
    raw_crown = max(vertex.co.z for vertex in skin.data.vertices)
    raw_eye = (measures[0] + measures[1]) * .5
    up = (crown - eye_height) / ((raw_crown - raw_eye.z) * 10)
    lateral = side_eye / (abs(measures[0].x) * 10)
    female = profile == "female"
    limit = 43.86 if female else 40.27
    plane = raw_eye.z + (limit - eye_height) / (down * 10)
    seam_side, seam_min, seam_max = neck_limits("grand_body_" + profile + ".glb", limit, female)
    cage = bmesh.new()
    cage.from_mesh(skin.data)
    bmesh.ops.bisect_plane(cage, geom=list(cage.verts) + list(cage.edges) + list(cage.faces),
                           dist=.00005, plane_co=(0, 0, plane), plane_no=(0, 0, 1), clear_inner=True)
    cage.to_mesh(skin.data)
    cage.free()

    def measures_at(point):
        side = point.x * lateral * 10
        height = eye_height + (point.z - raw_eye.z) * 10 * (up if point.z > raw_eye.z else down)
        front = front_eye - (point.y - (raw_eye.y - radius)) * 10 * depth
        return side, front, height

    ring = [measures_at(vertex.co) for vertex in skin.data.vertices if abs(vertex.co.z - plane) < .0002]
    source_side = max(abs(point[0]) for point in ring)
    source_min = min(point[1] for point in ring)
    source_max = max(point[1] for point in ring)

    def transform(point):
        side, front, height = measures_at(point)
        blend = 1 - max(0, min(1, (height - limit) / 1.05))
        if blend:
            depth_trim = .11
            fit_front = seam_min + depth_trim + (seam_max - seam_min - 2 * depth_trim) * (front - source_min) / (source_max - source_min)
            front += (fit_front - front) * blend
            side += (side * (seam_side - .11) / source_side - side) * blend
        return bind(side, front, height, female)

    # Use brand palette skin colors in-engine while retaining the local lip
    # and cheek variation authored in the Blender studies.
    color = (.50, .285, .207) if female else (.44, .257, .173)
    for point in skin.data.color_attributes["Skin"].data:
        point.color = tuple(min(1, current / baseline) for current, baseline in zip(point.color, color)) + (1,)
    mat = skin.data.materials[0]
    mat.name = "GrandDermis"
    shader = mat.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = (1, 1, 1, 1)
    shader.inputs["Subsurface Weight"].default_value = 0
    shader.inputs["Roughness"].default_value = .62
    skin.name = "GrandFacialSkin"

    # A continuous deformation of the upper lid keeps the iris seated in the
    # socket. Use the authored rest mesh as the Blink shape's basis.
    skin.shape_key_add(name="Basis")
    key = skin.shape_key_add(name="Blink")
    for vertex in key.data:
        for eye in measures:
            relative = vertex.co - eye
            if abs(relative.x) <= .027 and relative.y < -.005 and -.0035 <= relative.z < .028:
                horizontal = exp(-(relative.x / .020) ** 6)
                vertical = exp(-((relative.z - .005) / .014) ** 2)
                vertex.co.z -= .015 * horizontal * vertical
                vertex.co.y -= .0017 * horizontal * vertical
    skin.data.shape_keys.key_blocks["Blink"].value = 0

    objects = [skin, brow]
    for old, suffix in (("l", "Left"), ("r", "Right")):
        ball = bpy.data.objects[f"{old} eyeball"]
        iris = bpy.data.objects[f"{old} iris"]
        ball.name = "GrandEye" + suffix
        iris.name = "GrandIris" + suffix
        for mat in iris.data.materials:
            if "radial iris" in mat.name:
                mat.name = "GrandIris"
            elif "limbal ring" in mat.name:
                mat.name = "GrandLimbus"
        objects += [ball, iris]
    bpy.ops.object.select_all(action="DESELECT")
    for obj in objects:
        matrix = obj.matrix_world.copy()
        keys = [[vertex.co.copy() for vertex in shape.data]
                for shape in obj.data.shape_keys.key_blocks] if obj.data.shape_keys else []
        for vertex in obj.data.vertices:
            vertex.co = transform(matrix @ vertex.co)
        if obj.data.shape_keys:
            for shape, originals in zip(obj.data.shape_keys.key_blocks, keys):
                for vertex, original in zip(shape.data, originals):
                    vertex.co = transform(matrix @ original)
        obj.matrix_world = Matrix.Identity(4)
        # Only the studies retain render subdivision. Their analytic surfaces
        # retain the editable cage and single-level runtime eyelid morph.
        obj.select_set(True)
    bpy.ops.export_scene.gltf(
        filepath=str(MODELS / f"grand_anatomical_head_{profile}.glb"),
        export_format="GLB",
        export_yup=True,
        use_selection=True,
        export_cameras=False,
        export_lights=False,
        export_morph=True,
    )


def export_hands(studies, profile):
    bpy.ops.wm.open_mainfile(filepath=str(studies / f"{profile}-hand-study.blend"))
    raw = bpy.data.objects["Anatomical hand and wrist"]
    bones = bpy.data.armatures[0].bones
    origin = bones["Palm"].head_local
    tip = bones["Finger 3.3"].tail_local
    length_axis = (tip - origin).normalized()
    cross = bones["Finger 2.1"].head_local - bones["Finger 5.1"].head_local
    cross = (cross - length_axis * cross.dot(length_axis)).normalized()
    dorsal = length_axis.cross(cross).normalized()
    female = profile == "female"
    wrist, front, height = (17.56, -.53, 40.41) if female else (20.06, -.80, 38.00)
    length_factor = (6.26 if female else 5.72) / (tip - origin).length
    digits = ("Thumb", "Index", "Middle", "Ring", "Little")
    bpy.ops.object.select_all(action="DESELECT")
    mat = bpy.data.materials.new("Skin")
    mat.use_nodes = True
    mat.node_tree.nodes.get("Principled BSDF").inputs["Roughness"].default_value = .62
    exported = []
    for sign, label in ((1, "Left"), (-1, "Right")):
        def transform(coordinate):
            point = coordinate - origin
            length = point.dot(length_axis)
            return bind(sign * (wrist + length * length_factor),
                        front + point.dot(cross) * 39,
                        height + point.dot(dorsal) * 39 - max(0, length) * 7.0, female)

        vertices = [transform(vertex.co) for vertex in raw.data.vertices]
        faces = [tuple(polygon.vertices) for polygon in raw.data.polygons]
        if sign == 1:
            faces = [tuple(reversed(face)) for face in faces]
        name = "Hand_" + label
        socket = bpy.data.objects.new(name, None)
        bpy.context.collection.objects.link(socket)
        armature = bpy.data.armatures.new(name)
        rig = bpy.data.objects.new(name + "_Rig", armature)
        bpy.context.collection.objects.link(rig)
        rig.parent = socket
        bpy.context.view_layer.objects.active = rig
        rig.select_set(True)
        bpy.ops.object.mode_set(mode="EDIT")
        names = {"Palm": "Grand" + label + "Palm"}
        for i, digit in enumerate(digits, 1):
            for joint in range(1, 4):
                names[f"Finger {i}.{joint}"] = f"Grand{label}{digit}{joint}"
        for old_name, new_name in names.items():
            source = bones[old_name]
            bone = armature.edit_bones.new(new_name)
            bone.head = transform(source.head_local)
            bone.tail = transform(source.tail_local)
            # Positive local X flexes toward the palm on either mirrored hand.
            bone.align_roll(transform(source.head_local - dorsal * .02) - bone.head)
            if source.parent:
                bone.parent = armature.edit_bones[names[source.parent.name]]
        bpy.ops.object.mode_set(mode="OBJECT")
        rig.select_set(False)

        mesh = bpy.data.meshes.new(name + "_Skin")
        mesh.from_pydata(vertices, [], faces)
        mesh.update()
        for face in mesh.polygons:
            face.use_smooth = True
        mesh.materials.append(mat)
        obj = bpy.data.objects.new(name + "_Skin", mesh)
        bpy.context.collection.objects.link(obj)
        obj.parent = rig
        groups = [obj.vertex_groups.new(name=names[group.name]) for group in raw.vertex_groups]
        for vertex in raw.data.vertices:
            for weight in vertex.groups:
                groups[weight.group].add([vertex.index], weight.weight, "REPLACE")
        modifier = obj.modifiers.new("Finger skinning", "ARMATURE")
        modifier.object = rig
        exported.extend((socket, rig, obj))
    for obj in exported:
        obj.select_set(True)
    bpy.ops.export_scene.gltf(filepath=str(MODELS / f"grand_anatomical_hands_{profile}.glb"),
                              export_format="GLB", export_yup=True, use_selection=True)


folder = Path(sys.argv[sys.argv.index("--") + 1]).resolve()
for gender in PROFILES:
    prepare(folder, gender)
    export_hands(folder, gender)

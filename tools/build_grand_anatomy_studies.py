"""Generate Blender anatomy studies from the pinned MakeHuman v1.3.0 CC0 data.

Usage: blender --background --python tools/build_grand_anatomy_studies.py -- INPUT OUTPUT
INPUT contains base.obj and the african, asian, and caucasian young-adult
female/male macro targets from makehuman/data/targets/macrodetails on v1.3.0.
"""

import math
from pathlib import Path
import random
import sys

import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from mathutils.geometry import intersect_point_line


def load_mesh(source):
    vertices, faces, groups = [], [], {}
    selected = ""
    for line in (source / "base.obj").read_text().splitlines():
        fields = line.split()
        if not fields:
            continue
        if fields[0] == "v":
            vertices.append(Vector(tuple(map(float, fields[1:4]))))
        elif fields[0] == "g":
            selected = fields[1]
        elif fields[0] == "f":
            face = tuple(int(item.split("/")[0]) - 1 for item in fields[1:])
            if selected == "body":
                faces.append(face)
            else:
                groups.setdefault(selected, set()).update(face)
    return vertices, faces, groups


def shape_profile(base, source, profile):
    result = [vertex.copy() for vertex in base]
    factors = {"female": (.28, .39, .33), "male": (.35, .24, .41)}[profile]
    for name, weight in zip(("african", "asian", "caucasian"), factors):
        target = source / f"{name}-{profile}-young.target"
        for line in target.read_text().splitlines():
            if not line or line.startswith("#"):
                continue
            vertex, *offset = line.split()
            result[int(vertex)] += weight * Vector(tuple(map(float, offset)))
    return result


def average(points):
    return sum(points, Vector()) / len(points)


def cast(point):
    return Vector((point.x, -point.z, point.y)) * .1


def material(name, color, roughness):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    shader = mat.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = (*color, 1)
    shader.inputs["Roughness"].default_value = roughness
    return mat


def clay(color):
    skin = material("Skin • anatomy light study", color, .49)
    nodes = skin.node_tree.nodes
    links = skin.node_tree.links
    shader = nodes.get("Principled BSDF")
    shader.inputs["Subsurface Weight"].default_value = .12
    shader.inputs["Subsurface Scale"].default_value = .021
    shade = nodes.new("ShaderNodeVertexColor")
    shade.layer_name = "Skin"
    links.new(shade.outputs["Color"], shader.inputs["Base Color"])
    noise = nodes.new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = 210
    bump = nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = .11
    bump.inputs["Distance"].default_value = .0012
    links.new(noise.outputs["Fac"], bump.inputs["Height"])
    links.new(bump.outputs["Normal"], shader.inputs["Normal"])
    return skin


def create_piece(name, vertices, faces, include, skin, color_at):
    use_faces = [face for face in faces if all(include(vertices[i]) for i in face)]
    used = sorted({i for face in use_faces for i in face})
    indexes = {i: j for j, i in enumerate(used)}
    geometry = bpy.data.meshes.new(name)
    geometry.from_pydata([cast(vertices[i]) for i in used], [], [tuple(indexes[i] for i in face) for face in use_faces])
    geometry.update()
    shades = geometry.color_attributes.new(name="Skin", domain="POINT", type="FLOAT_COLOR")
    for i, source in enumerate(used):
        shades.data[i].color = (*color_at(vertices[source]), 1)
    obj = bpy.data.objects.new(name, geometry)
    bpy.context.collection.objects.link(obj)
    geometry.materials.append(skin)
    for polygon in geometry.polygons:
        polygon.use_smooth = True
    subdivision = obj.modifiers.new("Anatomy refinement", "SUBSURF")
    subdivision.levels = 1
    subdivision.render_levels = 2
    return obj


def add_eye(eye, radius, iris_color, side):
    shell = material(f"{side} sclera", (.83, .82, .76), .26)
    bpy.ops.mesh.primitive_uv_sphere_add(segments=48, ring_count=24, radius=radius, location=eye)
    spheroid = bpy.context.object
    spheroid.name = f"{side} eyeball"
    spheroid.data.materials.append(shell)
    for face in spheroid.data.polygons:
        face.use_smooth = True

    iris = material(f"{side} radial iris", iris_color, .4)
    ring = material(f"{side} limbal ring", tuple(t * .37 for t in iris_color), .39)
    pupil = material(f"{side} pupil", (.011, .014, .017), .3)
    vertices, faces = [], []
    count = 64
    for band in (.001, .147, .189, .292, .320):
        r = radius * band
        front = eye.y - math.sqrt(radius * radius - r * r) - .00017
        for i in range(count):
            angle = i * math.tau / count
            vertices.append((eye.x + r * math.cos(angle), front, eye.z + r * math.sin(angle)))
    faces.append(tuple(range(count))[::-1])
    for j in range(4):
        for i in range(count):
            k = j * count + i
            nk = j * count + (i + 1) % count
            faces.append((k, nk, nk + count, k + count))
    surface = bpy.data.meshes.new(f"{side} iris")
    surface.from_pydata(vertices, [], faces)
    surface.update()
    obj = bpy.data.objects.new(f"{side} iris", surface)
    bpy.context.collection.objects.link(obj)
    for mat in (pupil, iris, ring):
        surface.materials.append(mat)
    for face in surface.polygons:
        face.material_index = 0 if face.index <= count else 2 if face.index > count * 3 else 1
        face.use_smooth = True


def eyebrows(head, eyes, profile):
    rng = random.Random(10)
    silhouette = BVHTree.FromPolygons([vertex.co for vertex in head.data.vertices],
                                     [tuple(face.vertices) for face in head.data.polygons])
    curve = bpy.data.curves.new("Individual brow fibres", "CURVE")
    curve.dimensions = "3D"
    curve.resolution_u = 2
    curve.bevel_depth = .00025
    curve.bevel_resolution = 1
    strand = material("Brow hair", (.042, .026, .018), .63)
    curve.materials.append(strand)
    for eye in eyes:
        origin = cast(eye)
        side = math.copysign(1, origin.x)
        for i in range(230):
            t = i / 229
            x = origin.x + side * (.053 * t - .026 + rng.uniform(-.002, .002))
            arc = math.sin(t * math.pi)
            z = origin.z + .016 + .008 * arc + rng.uniform(-.0023, .0023) * (1.09 - t)
            coordinates = []
            for step in range(4):
                px = x + step * side * (.001 + .0006 * t)
                pz = z + step * (.0011 - .0014 * t)
                point, *_ = silhouette.ray_cast(Vector((px, -.6, pz)), Vector((0, 1, 0)))
                if point is not None:
                    point.y -= .00036
                    coordinates.append(point)
            if len(coordinates) < 2:
                continue
            spline = curve.splines.new("POLY")
            spline.points.add(len(coordinates) - 1)
            for pt, coord in zip(spline.points, coordinates):
                pt.co = (*coord, 1)
            spline.points[-1].radius = .29
    piece = bpy.data.objects.new("Groomed brows", curve)
    bpy.context.collection.objects.link(piece)


def rig_hand(piece, center_of):
    armature = bpy.data.armatures.new("Articulated hand")
    rig = bpy.data.objects.new("Articulated hand", armature)
    bpy.context.collection.objects.link(rig)
    bpy.context.view_layer.objects.active = rig
    rig.select_set(True)
    bpy.ops.object.mode_set(mode="EDIT")
    wrist = armature.edit_bones.new("Palm")
    wrist.head = cast(center_of("joint-l-hand"))
    wrist.tail = cast(center_of("joint-l-hand-2"))
    orientation = (cast(center_of("joint-l-finger-2-1")) - cast(center_of("joint-l-finger-5-1"))).cross(
        wrist.tail - wrist.head).normalized()
    wrist.align_roll(orientation)
    bones = {wrist.name: (wrist.head.copy(), wrist.tail.copy())}
    digit_parts = []
    for digit in range(1, 6):
        parent = wrist
        finger = []
        for joint in range(1, 4):
            name = f"Finger {digit}.{joint}"
            bone = armature.edit_bones.new(name)
            bone.head = cast(center_of(f"joint-l-finger-{digit}-{joint}"))
            bone.tail = cast(center_of(f"joint-l-finger-{digit}-{joint + 1}"))
            bone.align_roll(orientation)
            bone.parent = parent
            bone.use_connect = joint > 1
            parent = bone
            bones[name] = (bone.head.copy(), bone.tail.copy())
            finger.append(name)
        digit_parts.append(finger)
    bpy.ops.object.mode_set(mode="OBJECT")
    groups = {name: piece.vertex_groups.new(name=name) for name in bones}
    wrist_base, wrist_end = bones["Palm"]
    hand_axis = (wrist_end - wrist_base).normalized()

    def distance(point, name):
        a, b = bones[name]
        _, t = intersect_point_line(point, a, b)
        return (point - a.lerp(b, max(0, min(1, t)))).length_squared

    for vertex in piece.data.vertices:
        hand_distance = (vertex.co - wrist_base).dot(hand_axis)
        finger = min(digit_parts, key=lambda part: min(distance(vertex.co, name) for name in part))
        base = bones[finger[0]][0]
        first_axis = (bones[finger[0]][1] - base).normalized()
        base_distance = (vertex.co - base).dot(first_axis)
        amount = max(0, min(1, (base_distance + .008) / .019))
        if hand_distance < .026:
            amount = 0
        if amount < 1:
            groups["Palm"].add([vertex.index], 1 - amount, "REPLACE")
        if amount:
            weights = sorted(((name, 1 / (.000027 + distance(vertex.co, name))) for name in finger), key=lambda item: -item[1])[:2]
            total = sum(value for _, value in weights)
            for name, value in weights:
                groups[name].add([vertex.index], amount * value / total, "REPLACE")
    mod = piece.modifiers.new("Finger skinning", "ARMATURE")
    mod.object = rig
    mod.use_deform_preserve_volume = True
    piece.modifiers.move(len(piece.modifiers) - 1, 0)
    for i, finger in enumerate(digit_parts):
        for j, name in enumerate(finger):
            bone = rig.pose.bones[name]
            bone.rotation_mode = "XYZ"
            bone.rotation_euler.x = (.12 + .055 * i) * [1, 1.72, .75][j]
    return rig


def aim(obj, target):
    obj.rotation_euler = (target - obj.location).to_track_quat("-Z", "Y").to_euler()


def area(name, location, target, energy, size, color):
    data = bpy.data.lights.new(name, "AREA")
    data.energy = energy
    data.shape = "DISK"
    data.size = size
    data.color = color
    light = bpy.data.objects.new(name, data)
    bpy.context.collection.objects.link(light)
    light.location = location
    aim(light, target)


def setup_scene(target, offset, output, name):
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 22
    scene.cycles.use_denoising = True
    scene.render.resolution_x = 840
    scene.render.resolution_y = 920
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.world = bpy.data.worlds.new("Blue-gray studio")
    scene.world.use_nodes = True
    scene.world.node_tree.nodes["Background"].inputs["Color"].default_value = (.075, .104, .16, 1)
    scene.world.node_tree.nodes["Background"].inputs["Strength"].default_value = .41
    scene.view_settings.view_transform = "AgX"
    key = target + Vector((-.24, -.36, .35))
    fill = target + Vector((.31, -.27, .13))
    rim = target + Vector((.20, .195, .25))
    area("Warm key", key, target, 10, .27, (1, .86, .77))
    area("Cool fill", fill, target, 4, .36, (.72, .84, 1))
    area("Edge light", rim, target, 8, .22, (.78, .88, 1))
    data = bpy.data.cameras.new("Anatomy review camera")
    camera = bpy.data.objects.new("Anatomy review camera", data)
    bpy.context.collection.objects.link(camera)
    camera.location = target + Vector(offset)
    data.lens = 72
    aim(camera, target)
    scene.camera = camera
    bpy.context.preferences.filepaths.save_version = 0
    scene.render.filepath = str(output / f"{name}.png")
    bpy.ops.wm.save_as_mainfile(filepath=str(output / f"{name}.blend"))
    bpy.ops.render.render(write_still=True)


def run(source, output):
    output.mkdir(parents=True, exist_ok=True)
    base, faces, groups = load_mesh(source)
    for profile in ("female", "male"):
        vertices = shape_profile(base, source, profile)
        center_of = lambda group: average([vertices[i] for i in groups[group]])
        skin_color = (.50, .285, .207) if profile == "female" else (.44, .257, .173)
        for study in ("face", "hand"):
            bpy.ops.wm.read_factory_settings(use_empty=True)
            skin = clay(skin_color)
            if study == "face":
                center = center_of("joint-head")
                mouth = center_of("joint-mouth")
                eye_names = ["joint-l-eye", "joint-r-eye"]
                eyes = [center_of(name) for name in eye_names]
                eye_height = average(eyes).y
                minimum = center.y - 1.05

                def face_color(point):
                    lip = math.exp(-((point.y - mouth.y) / .106) ** 2 - (point.x / .38) ** 4 -
                                   ((point.z - mouth.z - .15) / .22) ** 2)
                    cheek = math.exp(-((abs(point.x) - .41) / .2) ** 2 - ((point.y - eye_height + .31) / .26) ** 2
                                     - ((point.z - 1.1) / .49) ** 2)
                    return (skin_color[0] * (1 + .13 * lip),
                            skin_color[1] * (1 - .31 * lip - .13 * cheek),
                            skin_color[2] * (1 - .16 * lip - .10 * cheek))

                head = create_piece("Sculpted head and neck", vertices, faces,
                                    lambda p: p.y > minimum and abs(p.x) < 1.23, skin, face_color)
                for side, eye in zip(("l", "r"), eyes):
                    measured = [vertices[i] for i in groups[f"helper-{side}-eye"]]
                    radius = max((item - eye).length for item in measured) * .094
                    add_eye(cast(eye), radius, (.18, .30, .22) if profile == "female" else (.22, .15, .091), side)
                eyebrows(head, eyes, profile)
                target = cast(Vector((0, eye_height - .18, .56)))
                print("HEAD", profile, "shapes", len(head.data.vertices), "eyes", eyes, "neck cutoff", minimum,
                      "crown", max(vertex.co.z for vertex in head.data.vertices))
                setup_scene(target, (.17, -.70, .065), output, f"{profile}-face-study")
            else:
                wrist = center_of("joint-l-hand")
                distal = center_of("joint-l-finger-3-3")
                axis = (distal - wrist).normalized()
                piece = create_piece("Anatomical hand and wrist", vertices, faces,
                                     lambda p: (p - wrist).dot(axis) > -.42 and (p - wrist).length < 2.45,
                                     skin, lambda p: skin_color)
                rig_hand(piece, center_of)
                center = average([vertex.co for vertex in piece.data.vertices])
                print("HAND", profile, len(piece.data.vertices), "wrist", wrist, "axis", axis)
                setup_scene(center, (.25, -.32, .48), output, f"{profile}-hand-study")


if __name__ == "__main__":
    arguments = sys.argv[sys.argv.index("--") + 1:]
    run(*(Path(path).resolve() for path in arguments))

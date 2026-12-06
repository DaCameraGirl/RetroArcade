"""Build the Grand avatar hair, hands, footwear and tailoring in rig bind space.

Run with Blender --background --factory-startup --python tools/build_grand_avatars.py.
The retained Quaternius rigs provide the proportions at attachment points and
the animation tracks. The visible components generated here are original.
"""

from math import cos, pi, sin, sqrt
from pathlib import Path
import sys

import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from mathutils.geometry import interpolate_bezier

sys.path.insert(0, str(Path(__file__).resolve().parent))
sys.dont_write_bytecode = True
from sculpt_grand_avatar_bases import AvatarFile

OUTPUT = Path(__file__).resolve().parents[1] / "arcade" / "assets" / "models"


def material(name, roughness, metallic=0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    shader = mat.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Roughness"].default_value = roughness
    shader.inputs["Metallic"].default_value = metallic
    return mat


def mesh_object(name, coords, faces, materials, indices=None):
    mesh = bpy.data.meshes.new(name)
    # The original skinned meshes have different bind axes. Export Y-up
    # so the generated vertex coordinates can share their existing skins.
    def bind(side, front, height):
        coord = (front, -height, side) if FEMALE else (side, -height, -front)
        return [axis * .001 for axis in coord]
    mesh.from_pydata([bind(*p) for p in coords], [], faces)
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    for mat in materials:
        mesh.materials.append(mat)
    for i, face in enumerate(mesh.polygons):
        face.use_smooth = True
        if indices:
            face.material_index = indices[i]
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.mesh.normals_make_consistent(inside=False)
    bpy.ops.object.mode_set(mode="OBJECT")
    obj.select_set(False)
    return obj


class Surface:
    def __init__(self):
        self.points = []
        self.faces = []
        self.indices = []

    def rings(self, rings, mat=0, strips=None, caps=True):
        offset = len(self.points)
        count = len(rings[0])
        for j, ring in enumerate(rings):
            self.points.extend(ring)
            if j:
                previous = offset + (j - 1) * count
                for k in range(count):
                    a, b = previous + k, previous + (k + 1) % count
                    self.faces.append((a, b, b + count, a + count))
                    self.indices.append(strips[j - 1] if strips else mat)
        if caps:
            end = len(self.points) - count
            self.faces += [tuple(range(offset, offset + count))[::-1], tuple(range(end, end + count))]
            self.indices += [mat, mat]

    def tube(self, points, radii, mat=0, aspect=1, sides=8):
        coords = [Vector(point) for point in points]
        rings = []
        for i, point in enumerate(coords):
            tangent = (coords[min(i + 1, len(coords) - 1)] - coords[max(0, i - 1)]).normalized()
            normal = tangent.cross(Vector((0, 0, 1))).normalized()
            if normal.length < .001:
                normal = tangent.cross(Vector((0, 1, 0))).normalized()
            binormal = tangent.cross(normal).normalized()
            rings.append([
                point + normal * (radii[i] * cos(a)) + binormal * (radii[i] * aspect * sin(a))
                for a in angles(sides)
            ])
        self.rings(rings, mat)

    def export(self, name, materials):
        return mesh_object(name, self.points, self.faces, materials, self.indices)


def angles(count):
    return [2 * pi * i / count for i in range(count)]


def curve(points, count=12):
    return interpolate_bezier(*(Vector(point) for point in points), count)


def make_hair(style):
    head = (3.54, 4.03, 4.28, -.46, 48.36) if FEMALE else (2.71, 3.45, 3.58, -.77, 45.19)
    rx, ry, rz, depth, height = head
    bulk = {"Short": -.10, "Default": .11, "Long": .15, "Ponytail": .05, "Afro": .63}[style]

    def scalp(a, t, offset=0):
        front = max(0, cos(a))
        hairline = 1.72 - (.71 if FEMALE else .64) * front ** 1.32 + .24 * max(0, -cos(a))
        hairline += .15 * sin(a * 1.70 + .33) * front
        if style in ("Long", "Ponytail"):
            hairline += .10 * (1 - front)
        p = .012 + t * hairline
        relief = bulk + offset + .044 * sin(a * 26 + p * 5) * sin(p) ** 2
        return (
            (rx + relief) * sin(p) * sin(a),
            depth + (ry + relief) * sin(p) * cos(a),
            height + (rz + relief) * cos(p),
        )

    hair = Surface()
    hair.rings([[scalp(a, j / 21) for a in angles(80)] for j in range(22)], caps=False)
    hair.faces.append(tuple(range(80))[::-1])
    hair.indices.append(0)

    if style == "Afro":
        for i in range(122):
            a = i * 2.399963
            t = sqrt((i + 1) / 123)
            center = Vector(scalp(a, t, .13))
            path = [center + Vector((.22 * cos(q), .22 * sin(q), .11 * q)) for q in angles(9)]
            hair.tube(path, [.13] * len(path), 1 + i % 3)
    else:
        # Swept, tapered locks laid over the scalp. Their phase shifts from
        # root to tip to form a part and carry highlights along the hair.
        for i, a in enumerate(angles(67)):
            sweep = (.35 + .12 * sin(a * 3)) if FEMALE else (.56 + .11 * sin(a * 2))
            end = .89 + .10 * sin(i * 2.399963)
            curve_offset = .011 * cos(i * 1.611)
            path = [scalp(a + sweep * max(0, 1 - t / end) ** 1.35 + curve_offset * sin(t * pi * 2), t, .023)
                    for t in [.04 + (end - .04) * j / 17 for j in range(18)]]
            width = (.071 if style == "Short" else .118) * (1 + .27 * sin(i * 2.399963))
            radii = [.021 + width * sin(pi * j / 17) ** .78 for j in range(18)]
            hair.tube(path, radii, 1 + i % 3, .46, sides=6)

        if style == "Long" or (style == "Default" and FEMALE):
            length = 6.7 if style == "Long" else 4.35
            for i in range(43):
                a = 1.54 + i / 42 * (2 * pi - 3.08)
                x, y, z = scalp(a, .71 + .04 * sin(i), .08)
                width = .21 + .045 * cos(i * 1.17)
                bottom = z - length - .58 * sin(i / 42 * pi) + .29 * sin(i * 3.13)
                path = curve(((x, y, z), (x * 1.23, y * 1.11, z - 2.3),
                              (x * 1.19, y * 1.11, bottom + 1.5),
                              (x * 1.10, y - .35, bottom)))
                hair.tube(path, [width * (.30 + .70 * sin(pi * j / 12)) for j in range(12)],
                          1 + i % 3, 1.25)
        if style == "Ponytail":
            for i, a in enumerate(angles(24)):
                x, z = .48 * sin(a), .45 * cos(a)
                path = curve(((x, depth - ry + .05, height + .30 + z),
                              (x * 1.64, depth - ry - 1.75, height + .7 + z),
                              (x * 2, depth - ry - 1.55, height - 2.4 + z),
                              (x * .6 + .38, depth - ry - 1.06, height - 5.0 + z * .3)))
                hair.tube(path, [.08 + .19 * sin(pi * j / 12) for j in range(12)], 1 + i % 3, .85)
            tie_center = depth - ry - .28
            path = [(cos(a) * .56, tie_center, height + .32 + sin(a) * .53) for a in angles(24) + [0]]
            hair.tube(path, [.10] * len(path), 4)

    hair.export("Hair_" + style, HAIR)


def make_hand(sign):
    wrist, front, height = (17.57, -.46, 40.41) if FEMALE else (20.02, -.78, 38.02)
    size = .94 if FEMALE else 1
    hand = Surface()

    def point(x, y, z):
        return sign * (wrist + x * size), front + y * size, height + z * size

    profile = [
        (-.58, 0, .04, 1.05, .49), (-.15, -.02, .04, 1.05, .49),
        (.50, -.15, .01, 1.15, .54), (1.18, -.27, -.10, 1.39, .54),
        (1.87, -.27, -.22, 1.47, .51), (2.34, -.27, -.29, 1.39, .40),
        (2.60, -.22, -.30, 1.25, .27),
    ]
    hand.rings([[point(x, y + wide * cos(a), z + thick * sin(a)) for a in angles(20)]
                for x, y, z, wide, thick in profile])

    for i, (y, length) in enumerate(zip((.75, .02, -.68, -1.27), (2.46, 2.89, 2.58, 1.93))):
        start = 2.19 - .19 * max(0, i - 1)
        path = curve((point(start, y, -.18), point(start + length * .43, y + .08 - .05 * i, -.21),
                      point(start + length * .84, y + .05 - .09 * i, -.47),
                      point(start + length, y - .03, -.93 - .07 * i)))
        width = (.365, .372, .34, .276)[i]
        radii = [width * (1 - .26 * j / 11) for j in range(12)]
        radii[-1] *= .48
        hand.tube(path, radii, aspect=.80, sides=12)
        nail = [path[j] + Vector((0, 0, radii[j] * .74)) for j in range(7, 11)]
        hand.tube(nail, [width * v for v in (.30, .49, .47, .27)], 1, .15)

    thumb = curve((point(.43, .72, -.17), point(.64, 1.97, -.04),
                   point(1.73, 2.50, -.35), point(2.08, 2.35, -.78)))
    thumb_radii = [.50 - .17 * j / 11 for j in range(12)]
    thumb_radii[-1] *= .62
    hand.tube(thumb, thumb_radii, aspect=.84, sides=12)
    nail = [thumb[j] + Vector((0, 0, thumb_radii[j] * .79)) for j in range(7, 11)]
    hand.tube(nail, [.12, .19, .17, .09], 1, .15)
    hand.export("Hand_" + ("Left" if sign > 0 else "Right"), SKIN)


def make_sneaker(sign):
    shoe = Surface()
    center = 2.62 if FEMALE else 3.24
    heel = -2.25 if FEMALE else -1.02
    toe = 4.66 if FEMALE else 5.53
    bottom = -.16 if FEMALE else .023
    center_front = (toe + heel) / 2
    span = (toe - heel) / 2
    width = 1.51 if FEMALE else 1.39

    def profile(a, scale, height):
        return (sign * (center - .16 * cos(a) + width * scale * sin(a) * (1 + .13 * cos(a))),
                center_front + span * scale * cos(a),
                height + .17 * max(0, cos(a)) ** 5)

    bands = [(1, bottom), (1.033, bottom + .12), (1.026, .29), (1.002, .38), (.986, .48)]
    shoe.rings([[profile(a, scale, z) for a in angles(36)] for scale, z in bands],
               2, strips=[2, 2, 1, 1])
    rings = []
    for j in range(12):
        t = j / 11
        ring = []
        for a in angles(36):
            x, y, z = profile(a, .975, .45)
            inset = t ** .76
            ankle_front = heel + 1.30
            ring.append((x * (1 - inset) + (sign * (center + .72 * sin(a))) * inset,
                         y * (1 - inset) + (ankle_front + .74 * cos(a)) * inset,
                         z * (1 - t) + (2.21 + .13 * cos(a)) * t ** (.82 + .65 * max(0, cos(a)))))
        rings.append(ring)
    shoe.rings(rings, 0, strips=[3, 0, 0, 0, 0, 0, 0, 0, 0, 0, 3], caps=False)
    shoe.tube(rings[-1] + rings[-1][:1], [.084] * 37, 3)
    for j in range(5):
        y = heel + 2.05 + j * .33
        z = 2.18 - .181 * j
        x = sign * (center - .05)
        shoe.tube(curve(((x - .52, y, z - .09), (x - .18, y + .09, z),
                         (x + .16, y + .10, z), (x + .52, y + .19, z - .09)), 9), [.044] * 9, 1)
    for i in range(2):
        line = []
        for j in range(9):
            x = sign * (center + (1.33 + (.02 if FEMALE else -.12)) * (1 - .039 * j))
            y = center_front + .37 - j * .21 + i * .41
            z = .61 + j * .064
            line.append((x, y, z))
        shoe.tube(line, [.045] * 9, 3)
    shoe.export("Shoe_" + ("Left" if sign > 0 else "Right"), FOOTWEAR)


def make_tailoring(hoodie):
    garment = Surface()
    vertices, faces = read_surface("Shirt", 18)
    field = BVHTree.FromPolygons(vertices, faces, all_triangles=True)

    def fitted(side, height, lift):
        hit, *_ = field.ray_cast(Vector((side, 9, height)), Vector((0, -1, 0)), 16)
        return (side, hit.y + lift, height) if hit else None

    hem, neck = (26.8, 41.9) if FEMALE else (25.0, 38.9)
    def seam(samples, radius, material, lift=.14):
        path = [point for side, z in samples if (point := fitted(side, z, lift))]
        if len(path) > 1:
            garment.tube(path, [radius] * len(path), material, .72)

    if hoodie:
        hood_base = neck + (.38 if FEMALE else .51)
        # A draped hood behind the neck, with its edge turning into the neckline.
        hood = []
        for j in range(9):
            t = j / 8
            hood.append([
                ((2.03 + .38 * sin(pi * t)) * sin(angle),
                 -.65 - (1.11 + .84 * sin(pi * t)) * cos(angle),
                 hood_base + .67 * sin(pi * t) - (2.35 - .85 * abs(sin(angle))) * t)
                for angle in [-pi / 2 + pi * i / 24 for i in range(25)]
            ])
        garment.rings(hood, 3, caps=False)
        garment.tube(hood[0], [.088] * len(hood[0]), 0)
        for sign in (-1, 1):
            cord = [(sign * (.65 + .10 * sin(j / 17 * pi)), neck - j * .19) for j in range(18)]
            seam(cord, .058, 1, .13)
            seam(cord[-3:], .074, 2, .13)
            seam([(sign * (1.63 + j * .10), hem + 3.20 + j * .15) for j in range(13)], .075, 0)
        seam([(-2.38 + j * .17, hem + 2.75) for j in range(29)], .037, 1)
    else:
        panel = []
        for j in range(34):
            t = j / 33
            half = .82 + .22 * t + .77 * t ** 5
            z = hem + .25 + (neck - hem - .51) * t
            # A routed zipper panel needs a small clearance above the knit
            # torso through deep bends, especially at the waist seam.
            allowance = .19 + .13 * sin(pi * t) ** 2
            row = [fitted(half * (i / 4 - 1), z, allowance) for i in range(9)]
            if any(point is None for point in row):
                continue
            panel.append(row)
        offset = len(garment.points)
        for j, row in enumerate(panel):
            garment.points.extend(row)
            if j:
                for i in range(8):
                    a = offset + j * 9 + i
                    garment.faces.append((a - 9, a - 8, a + 1, a))
                    garment.indices.append(4)
        for sign in (-1, 1):
            edge = [row[0 if sign < 0 else -1] for row in panel]
            garment.tube(edge, [.103] * len(edge), 0, .70)
            seam([(x + sign * .15, z) for x, _, z in edge], .030, 1)
            pocket_top = hem + (5.00 if FEMALE else 4.25)
            pocket = [(sign * (1.26 + j * .14), pocket_top + j * .10) for j in range(13)]
            seam(pocket, .082, 0)
            seam([(side, z - .23) for side, z in pocket], .033, 1)
    seam([(-3.40 + j * .17, hem + .44) for j in range(41)], .047, 0)
    garment.export("Tailoring_Hoodie" if hoodie else "Tailoring_Jacket", CLOTH)


def read_surface(material, swatch):
    asset = AvatarFile(OUTPUT / ("grand_body_female.glb" if FEMALE else "grand_body_male_long.glb"))
    for primitive in asset.doc["meshes"][0]["primitives"]:
        name = asset.doc["materials"][primitive["material"]].get("name")
        if name == material or FEMALE:
            break
    attrs = primitive["attributes"]
    native = asset.read(attrs["POSITION"])
    vertices = [(y * 1000, x * 1000, z * 1000) if FEMALE else (x * 1000, -y * 1000, z * 1000)
                for x, y, z in native]
    indices = [i for i, in asset.read(primitive["indices"])]
    faces = [tuple(indices[i:i + 3]) for i in range(0, len(indices), 3)]
    if FEMALE:
        uv = asset.read(attrs["TEXCOORD_0"])
        faces = [tri for tri in faces if all(int(uv[i][1] * 32) == swatch for i in tri)]
    return vertices, faces


def make_female_sleeve(sign):
    vertices, skin = read_surface("Skin", 1)
    sleeve_faces = [tri for tri in skin if all(7.5 < sign * vertices[i][0] < 17.40 for i in tri)]
    used = sorted({i for tri in sleeve_faces for i in tri})
    mapping = {i: j for j, i in enumerate(used)}
    coords = []
    for i in used:
        side, front, height = vertices[i]
        t = min(1, max(0, (abs(side) - 8.3) / 9))
        center_depth = -.57 - .70 * t
        center_height = 41.80 - 1.45 * t
        folds = 1.12 + .03 * sin(abs(side) * 4.8) * t
        coords.append((side, center_depth + (front - center_depth) * folds,
                       center_height + (height - center_height) * folds))
    faces = [tuple(mapping[i] for i in tri) for tri in sleeve_faces]
    mesh_object("Sleeve_" + ("Left" if sign > 0 else "Right"), coords, faces, [CLOTH[3]])


for FEMALE in (True, False):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    HAIR = [material("Hair", .54), material("HairLight", .47), material("HairMid", .56),
            material("HairDeep", .62), material("HairTie", .8)]
    SKIN = [material("Skin", .65), material("Nails", .49)]
    FOOTWEAR = [material("ShoeUpper", .58), material("ShoeLaces", .88),
                material("ShoeRubber", .83), material("ShoeTrim", .66)]
    CLOTH = [material("ClothTrim", .82), material("ClothThread", .77), material("ClothHardware", .36, .55),
             material("ClothBody", .87), material("ClothUndershirt", .88)]
    for style in ("Default", "Short", "Long", "Ponytail", "Afro"):
        make_hair(style)
    for sign in (-1, 1):
        make_hand(sign)
        make_sneaker(sign)
        if FEMALE:
            make_female_sleeve(sign)
    for hoodie in (False, True):
        make_tailoring(hoodie)
    gender = "female" if FEMALE else "male"
    bpy.ops.export_scene.gltf(
        filepath=str(OUTPUT / f"grand_avatar_{gender}.glb"),
        export_format="GLB",
        export_yup=True,
    )

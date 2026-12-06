"""Build original eyelid and mouth surfaces for the two RetroArcade rigs.

Run with Blender --background --python tools/build_grand_face_details.py.
Dimensions are calibrated against the retained GLB bind meshes, in their
source units. The export carries the original face surfaces only.
"""

from math import cos, pi, sin
from pathlib import Path

import bpy


OUTPUT = Path(__file__).resolve().parents[1] / "arcade" / "assets" / "models"

FACES = {
    "female": {
        "lip_height": 45.49, "lip_front": 3.32, "lip_width": 0.72,
        "eye_height": 48.61, "eye_width": 0.44, "eye_side": 1.33, "eye_front": 2.66,
    },
    "male": {
        "lip_height": 42.79, "lip_front": 2.42, "lip_width": 0.73,
        "eye_height": 44.67, "eye_width": 0.38, "eye_side": 1.075, "eye_front": 2.205,
    },
}


def bind_point(female, side, front, height):
    """Convert the original glTF bind axes into Blender's export axes."""
    x, y, z = (front, side, height) if female else (side, -front, height)
    return (x * .001, -z * .001, y * .001)


def surface(name, coordinates, faces, female):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata([bind_point(female, *point) for point in coordinates], [], faces)
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    for polygon in mesh.polygons:
        polygon.use_smooth = True
    return obj


def lips(profile, female):
    segments, rows = 48, 7
    for name, sign in (("UpperLip", 1), ("LowerLip", -1)):
        vertices = []
        quads = []
        for i in range(segments + 1):
            t = i / segments * 2 - 1
            middle = max(0, 1 - t * t)
            outer = middle ** .68
            cupid = 1 + .23 * sin(pi * min(1, abs(t) * 3.5)) if sign > 0 else 1
            line = .018 * (2 * abs(t) - 1)
            thickness = (.13 if sign > 0 else .15) * outer * cupid
            lateral = t * profile["lip_width"]
            face_depth = profile["lip_front"] - .22 * abs(t) ** 1.6
            for j in range(rows):
                v = j / (rows - 1)
                bulge = (.043 + .091 * sin(v * pi)) * middle
                height = profile["lip_height"] + line + sign * (v * thickness + .012 * middle)
                vertices.append((lateral, face_depth + bulge, height))
                if i and j:
                    index = i * rows + j
                    quad = (index - rows - 1, index - 1, index, index - rows)
                    quads.append(quad if sign > 0 else tuple(reversed(quad)))
        surface(name, vertices, quads, female)


def eye_lids(profile, female):
    segments, rows = 72, 6
    for side in (-1, 1):
        vertices, quads = [], []
        for i in range(segments):
            phase = i / segments * 2 * pi
            s, c = sin(phase), cos(phase)
            vertical = (.17 if s > 0 else .125) * s
            for j in range(rows):
                v = j / (rows - 1)
                dx = c * (profile["eye_width"] + .10 * v)
                dz = vertical + (.135 if s > 0 else .105) * s * v + dx * side * .065
                depth = profile["eye_front"] + .027 - .15 * abs(c) ** 2 - .18 * v + .033 * sin(pi * v)
                vertices.append((side * profile["eye_side"] + dx, depth, profile["eye_height"] + dz))
                if j:
                    here = i * rows + j
                    next_row = ((i + 1) % segments) * rows + j
                    quads.append((here - 1, next_row - 1, next_row, here))
        surface("LeftEyelid" if side < 0 else "RightEyelid", vertices, quads, female)


for gender, profile in FACES.items():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    lips(profile, gender == "female")
    eye_lids(profile, gender == "female")
    bpy.ops.export_scene.gltf(
        filepath=str(OUTPUT / f"grand_face_{gender}.glb"),
        export_format="GLB",
        export_cameras=False,
        export_lights=False,
        export_yup=True,
    )

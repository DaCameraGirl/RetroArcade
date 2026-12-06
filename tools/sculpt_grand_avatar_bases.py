"""Sculpt the Grand body surfaces in Blender and retain the source GLB rigs.

Run with Blender --background --factory-startup --python tools/sculpt_grand_avatar_bases.py.
Each base comes from the corresponding Quaternius asset already in the arcade.
Blender processes the bind mesh and interpolates its weights. The GLB skeleton,
inverse bind matrices and animation clips are carried over byte for byte.
"""

import json
from math import exp
from pathlib import Path
import struct

import bpy


MODELS = Path(__file__).resolve().parents[1] / "arcade" / "assets" / "models"
FORMATS = {5121: "B", 5123: "H", 5125: "I", 5126: "f"}
SIZES = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4}


class AvatarFile:
    def __init__(self, path):
        source = path.read_bytes()
        header_length = struct.unpack_from("<I", source, 12)[0]
        end = 20 + header_length
        self.doc = json.loads(source[20:end])
        self.binary = bytearray(source[end + 8:])

    def read(self, key):
        accessor = self.doc["accessors"][key]
        view = self.doc["bufferViews"][accessor["bufferView"]]
        fmt = struct.Struct("<" + FORMATS[accessor["componentType"]] * SIZES[accessor["type"]])
        offset = view.get("byteOffset", 0) + accessor.get("byteOffset", 0)
        stride = view.get("byteStride", fmt.size)
        return [fmt.unpack_from(self.binary, offset + i * stride) for i in range(accessor["count"])]

    def write_accessor(self, values, component, kind, bounds=False, index=False):
        self.binary.extend(b"\0" * (-len(self.binary) % 4))
        offset = len(self.binary)
        fmt = struct.Struct("<" + FORMATS[component] * SIZES[kind])
        for value in values:
            self.binary.extend(fmt.pack(*value))
        view = {"buffer": 0, "byteOffset": offset, "byteLength": len(self.binary) - offset,
                "target": 34963 if index else 34962}
        accessor = {"bufferView": len(self.doc["bufferViews"]), "componentType": component,
                    "count": len(values), "type": kind}
        if bounds:
            accessor["min"] = [min(column) for column in zip(*values)]
            accessor["max"] = [max(column) for column in zip(*values)]
        self.doc["bufferViews"].append(view)
        self.doc["accessors"].append(accessor)
        return len(self.doc["accessors"]) - 1

    def save(self, path):
        self.binary.extend(b"\0" * (-len(self.binary) % 4))
        self.doc["buffers"][0]["byteLength"] = len(self.binary)
        description = json.dumps(self.doc, separators=(",", ":")).encode()
        description += b" " * (-len(description) % 4)
        chunks = struct.pack("<I4s", len(description), b"JSON") + description
        chunks += struct.pack("<I4s", len(self.binary), b"BIN\0") + self.binary
        path.write_bytes(struct.pack("<4sII", b"glTF", 2, len(chunks) + 12) + chunks)


def gaussian(x, center, radius):
    return exp(-((x - center) / radius) ** 2)


def sculpt_point(point, female, material, swatch):
    x, y, z = [coordinate * 1000 for coordinate in point]
    side, front = (y, x) if female else (x, -y)
    width = abs(side)
    shirt = swatch == 18 if female else material == "Shirt"
    pants = swatch == 25 if female else material == "Pants"
    skin = swatch == 1 if female else material == "Skin"
    if shirt:
        waist, chest = (32.4, 39.3) if female else (27.8, 35.5)
        side *= 1 - .045 * gaussian(z, waist, 4) * gaussian(width, 2.9, 1.8)
        front *= 1 + .04 * gaussian(z, chest, 2.8) * gaussian(width, 2.4, 2.3)
        folds = gaussian(z, waist, 4) * gaussian(width, 2.7, 2)
        front += .077 * folds * front * gaussian(front, 0, 4)
    elif pants:
        thigh = 20 if female else 21
        side *= 1 + .047 * gaussian(z, thigh, 5) * gaussian(width, 3.6, 1.8)
        if female:
            front += .085 * gaussian(z, 14, 3) * gaussian(front, 1.8, 1) * gaussian(width, 2.8, 1.4)
    elif skin and width < (4 if female else 3):
        if female:
            nose = gaussian(width, 0, .82) * gaussian(z, 46.90, 1.07)
            front -= .52 * nose * gaussian(front, 3.98, 1.60)
            side *= 1 + .065 * gaussian(z, 44.5, .91) * gaussian(front, 2.25, 1.36)
        else:
            cheek = gaussian(width, 1.44, .71) * gaussian(z, 43.68, .69)
            front += .085 * cheek * gaussian(front, 2.14, .66)
    return (front / 1000, side / 1000, z / 1000) if female else (side / 1000, -front / 1000, z / 1000)


def refine(asset, primitive, female):
    attrs = primitive["attributes"]
    material = asset.doc["materials"][primitive["material"]].get("name", "")
    if material in {"Eyes", "Hair", "Socks"}:
        return
    source = {name: asset.read(key) for name, key in attrs.items()}
    indices = [i for i, in asset.read(primitive["indices"])]
    positions = source["POSITION"]
    uv = source.get("TEXCOORD_0", [(0, 0)] * len(positions))
    # The shared female palette uses UV rows as material IDs. Weld within a
    # row so stitching, eyes, hair and clothing stay separated at boundaries.
    weld = {}
    vertices, vertex_sources, faces, loop_uv = [], [], [], []
    for start in range(0, len(indices), 3):
        triangle = []
        for i in indices[start:start + 3]:
            swatch = int(32 * uv[i][1]) if female else None
            key = (tuple(round(coordinate, 8) for coordinate in positions[i]), swatch)
            if key not in weld:
                weld[key] = len(vertices)
                vertices.append(sculpt_point(positions[i], female, material, swatch))
                vertex_sources.append(i)
            triangle.append(weld[key])
        if len(set(triangle)) == 3:
            faces.append(triangle)
            loop_uv.extend(uv[i] for i in indices[start:start + 3])

    mesh = bpy.data.meshes.new(material)
    mesh.from_pydata(vertices, [], faces)
    mesh.update()
    atlas = mesh.uv_layers.new(name="Atlas")
    for i, texcoord in enumerate(loop_uv):
        atlas.uv[i].vector = texcoord
    obj = bpy.data.objects.new(material, mesh)
    bpy.context.collection.objects.link(obj)
    bpy.context.view_layer.objects.active = obj

    bone_count = 1 + max(max(row) for row in source["JOINTS_0"])
    groups = [obj.vertex_groups.new(name=str(i)) for i in range(bone_count)]
    for i, original in enumerate(vertex_sources):
        for joint, weight in zip(source["JOINTS_0"][original], source["WEIGHTS_0"][original]):
            if weight:
                groups[joint].add([i], weight, "REPLACE")

    for polygon in mesh.polygons:
        polygon.use_smooth = True
    subdiv = obj.modifiers.new("Refined skin and cloth topology", "SUBSURF")
    subdiv.levels = 1
    subdiv.boundary_smooth = "PRESERVE_CORNERS"
    subdiv.uv_smooth = "NONE"
    # Control how far refinement can move the measured face and joints.
    crease = mesh.attributes.new("crease_edge", "FLOAT", "EDGE")
    crease.data.foreach_set("value", [.37 if female or material == "Skin" else .21] * len(crease.data))
    bpy.ops.object.modifier_apply(modifier=subdiv.name)

    mesh = obj.data
    mesh.calc_loop_triangles()
    atlas = mesh.uv_layers["Atlas"]
    geometry = {name: [] for name in (*attrs, "TEXCOORD_0")}
    remap = {}
    destination = []
    for tri in mesh.loop_triangles:
        for loop_index in tri.loops:
            i = mesh.loops[loop_index].vertex_index
            texcoord = tuple(atlas.uv[loop_index].vector)
            key = i, texcoord
            if key not in remap:
                remap[key] = len(remap)
                vertex = mesh.vertices[i]
                weights = sorted(((group.group, group.weight) for group in vertex.groups),
                                 key=lambda pair: -pair[1])[:4]
                total = sum(weight for _, weight in weights)
                weights += [(0, 0)] * (4 - len(weights))
                geometry["POSITION"].append(tuple(vertex.co))
                geometry["NORMAL"].append(tuple(vertex.normal))
                geometry["TEXCOORD_0"].append(texcoord)
                geometry["JOINTS_0"].append(tuple(joint for joint, _ in weights))
                geometry["WEIGHTS_0"].append(tuple(weight / total if total else float(j == 0)
                                                    for j, (_, weight) in enumerate(weights)))
            destination.append((remap[key],))

    kinds = {"POSITION": (5126, "VEC3"), "NORMAL": (5126, "VEC3"),
             "TEXCOORD_0": (5126, "VEC2"), "JOINTS_0": (5123, "VEC4"),
             "WEIGHTS_0": (5126, "VEC4")}
    primitive["attributes"] = {
        name: asset.write_accessor(geometry[name], *kind, bounds=name == "POSITION")
        for name, kind in kinds.items()
    }
    primitive["indices"] = asset.write_accessor(destination, 5123, "SCALAR", index=True)
    bpy.data.objects.remove(obj, do_unlink=True)


if __name__ == "__main__":
    for source, target in (("avatar", "female"), ("avatar_male", "male"), ("avatar_male_long", "male_long")):
        bpy.ops.wm.read_factory_settings(use_empty=True)
        asset = AvatarFile(MODELS / (source + ".glb"))
        for primitive in asset.doc["meshes"][0]["primitives"]:
            refine(asset, primitive, source == "avatar")
        asset.save(MODELS / ("grand_body_" + target + ".glb"))

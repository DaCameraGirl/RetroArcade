"""Build the resort avatars from the MakeHuman CC0 base model.

    blender --background --factory-startup --python tools/build_human_avatars.py -- \
        <mpfb-data> <makehuman_system_assets> <prepared-textures>

<mpfb-data> is the data/ folder of the MPFB 2.0.18 package (base mesh,
targets, rig and weights, all CC0). Only these data files are read; MPFB's
own code is never run. <prepared-textures> is the output of
tools/prepare_human_textures.py. See arcade/assets/source/avatars/PROVENANCE.md.

Outputs to arcade/assets/models:
  human_<gender>.glb               rig, body, eyes, brows, lashes, blink/smile
                                   morphs and every animation clip
  human_<gender>_hair_<style>.glb  one hair style on the same skeleton
  human_<gender>_outfit_<key>.glb  one outfit (top, bottom, shoes, socks)
"""
from collections import defaultdict
import gzip
import json
import math
from pathlib import Path
import sys

import bpy
import numpy as np
from mathutils import Matrix, Quaternion, Vector

ROOT = Path(__file__).resolve().parents[1]
MODELS = ROOT / 'arcade' / 'assets' / 'models'
ARGS = sys.argv[sys.argv.index('--') + 1:]
DATA, SYS, TEX = (Path(a) for a in ARGS[:3])
ONLY = ARGS[3] if len(ARGS) > 3 else None
GAIN = .6

# Body recipes: MakeHuman macro values for a young adult of each gender.
RECIPES = {
    'female': {'ethnic': {'caucasian': .45, 'african': .25, 'asian': .30}, 'muscle': .56, 'weight': .44,
               'height': .05, 'proportions': .7, 'brow': 'eyebrow009',
               'extra': {'breast/female-young-averagemuscle-averageweight-maxcup-averagefirmness': .12,
                         'nose/nose-scale-horiz-decr': .2, 'mouth/mouth-lowerlip-volume-incr': .15,
                         'mouth/mouth-upperlip-volume-incr': .1, 'eyes/l-eye-scale-incr': .12,
                         'eyes/r-eye-scale-incr': .12, 'chin/chin-prominent-decr': .15}},
    'male': {'ethnic': {'caucasian': .45, 'african': .25, 'asian': .30}, 'muscle': .66, 'weight': .5,
             'height': .03, 'proportions': .7, 'brow': 'eyebrow001',
             'extra': {'chin/chin-width-incr': .15, 'neck/neck-scale-horiz-incr': .2}},
}
# Hair styles per gender; arcade/js/lobby/avatar.js maps the saved hairStyle onto these.
HAIR = {'female': ['bob02', 'short03', 'short04', 'long01', 'ponytail01', 'afro01', 'braid01'],
        'male': ['bob02', 'short02', 'short04', 'long01', 'ponytail01', 'afro01', 'braid01']}
# Outfit key -> garment per gender, and shoes. Keys are the saved avatar values.
OUTFITS = {
    'casual': ({'female': 'female_casualsuit01', 'male': 'male_casualsuit04'}, 'shoes06'),
    'longsleeve': ({'female': 'male_casualsuit02', 'male': 'male_casualsuit02'}, 'shoes06'),
    'smart': ({'female': 'female_elegantsuit01', 'male': 'male_elegantsuit01'}, 'shoes04'),
    'sport': ({'female': 'female_sportsuit01', 'male': 'male_casualsuit06'}, 'shoes06'),
    'jacket': ({'female': 'male_casualsuit05', 'male': 'male_casualsuit05'}, 'shoes04'),
    'summer': ({'female': 'female_casualsuit02', 'male': 'male_casualsuit03'}, 'shoes06'),
}
CLIPS = {'Idle': 'Idle', 'Walking': 'Walking', 'Running': 'Running', 'Sitting': 'Sitting', 'SitIdle': 'SitIdle'}
FINGERS = ['Thumb', 'Index', 'Middle', 'Ring', 'Pinky']


# ---------------------------------------------------------------- data ---

def read_obj(path):
    verts, uvs, faces = [], [], []
    group = ''
    for line in open(path, encoding='utf8', errors='ignore'):
        t = line.split()
        if not t:
            continue
        if t[0] == 'v':
            verts.append([float(x) for x in t[1:4]])
        elif t[0] == 'vt':
            uvs.append((float(t[1]), float(t[2])))
        elif t[0] == 'g':
            group = t[1] if len(t) > 1 else ''
        elif t[0] == 'f':
            vs, ts = [], []
            for c in t[1:]:
                p = c.split('/')
                vs.append(int(p[0]) - 1)
                ts.append(int(p[1]) - 1 if len(p) > 1 and p[1] else -1)
            faces.append((vs, ts, group))
    return np.array(verts), uvs, faces


def target(rel):
    path = DATA / 'targets' / (rel + '.target.gz')
    idx, delta = [], []
    for line in gzip.open(path, 'rt'):
        t = line.split()
        if len(t) == 4 and not line.startswith('#'):
            idx.append(int(t[0]))
            delta.append([float(x) for x in t[1:]])
    return np.array(idx, int), np.array(delta).reshape(-1, 3)


def apply_target(V, rel, weight):
    if weight <= 0:
        return
    idx, delta = target(rel)
    if len(idx):
        V[idx] += weight * delta


def blend(value):
    """MakeHuman macro slider -> {min/average/max: weight}."""
    if value < .5:
        return {'min': (.5 - value) * 2, 'average': 1 - (.5 - value) * 2}
    return {'average': 1 - (value - .5) * 2, 'max': (value - .5) * 2}


def morph(gender):
    r = RECIPES[gender]
    V = BASE.copy()
    for race, w in r['ethnic'].items():
        apply_target(V, f'macrodetails/{race}-{gender}-young', w)
    for m, wm in blend(r['muscle']).items():
        for wt, ww in blend(r['weight']).items():
            combo = f'{m}muscle-{wt}weight'
            apply_target(V, f'macrodetails/universal-{gender}-young-{combo}', wm * ww)
            apply_target(V, f'macrodetails/proportions/{gender}-young-{combo}-idealproportions',
                         wm * ww * r['proportions'])
    end = 'maxheight' if r['height'] > 0 else 'minheight'
    apply_target(V, f'macrodetails/height/{gender}-young-averagemuscle-averageweight-{end}', abs(r['height']))
    for rel, w in r['extra'].items():
        if (DATA / 'targets' / (rel + '.target.gz')).exists():
            apply_target(V, rel, w)
        else:
            print('missing target', rel)
    return V


def to_blender(V):
    return np.stack([V[:, 0], -V[:, 2], V[:, 1]], 1) * .1


def from_blender_delta(D):
    return np.stack([D[:, 0], D[:, 2], -D[:, 1]], 1) * 10


def group_indices(name):
    out = []
    for a, b in GROUPS[name]:
        out.extend(range(a, b + 1))
    return np.array(out, int)


def read_mhclo(path):
    info = {'refs': [], 'delete': [], 'scale': {}, 'dir': path.parent}
    section = None
    for line in open(path, encoding='utf8', errors='ignore'):
        t = line.split()
        if not t or line.startswith('#'):
            continue
        if t[0] in ('verts', 'delete_verts', 'weights'):
            section = t[0]
            continue
        if section == 'verts' and t[0][0].isdigit():
            if len(t) == 1:
                info['refs'].append(([int(t[0])], [1.0], [0, 0, 0]))
            else:
                info['refs'].append(([int(x) for x in t[:3]], [float(x) for x in t[3:6]], [float(x) for x in t[6:9]]))
            continue
        if section == 'delete_verts' and t[0][0].isdigit():
            i = 0
            while i < len(t):
                if i + 2 < len(t) and t[i + 1] == '-':
                    info['delete'].extend(range(int(t[i]), int(t[i + 2]) + 1))
                    i += 3
                else:
                    info['delete'].append(int(t[i]))
                    i += 1
            continue
        if t[0] in ('x_scale', 'y_scale', 'z_scale'):
            info['scale']['xyz'.index(t[0][0])] = (int(t[1]), int(t[2]), float(t[3]))
        elif t[0] == 'obj_file':
            info['obj'] = t[1]
    info['mesh'] = read_obj(info['dir'] / info['obj'])
    return info


def fit(info, V):
    scale = np.ones(3)
    for axis, (a, b, den) in info['scale'].items():
        scale[axis] = abs(V[a][axis] - V[b][axis]) / den
    out = np.zeros((len(info['refs']), 3))
    for i, (idx, w, off) in enumerate(info['refs']):
        out[i] = np.dot(w, V[idx]) + np.array(off) * scale
    return out


def proxy_weights(info):
    W = np.zeros((len(info['refs']), WEIGHTS.shape[1]))
    for i, (idx, w, _) in enumerate(info['refs']):
        W[i] = np.dot(w, WEIGHTS[idx])
    return W


# ------------------------------------------------------------- blender ---

def clear():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def image(name):
    img = bpy.data.images.get(name) or bpy.data.images.load(str(TEX / name))
    return img


def material(name, texture=None, color=(1, 1, 1, 1), alpha=False, roughness=.6):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    bsdf = nodes.get('Principled BSDF')
    bsdf.inputs['Base Color'].default_value = color
    bsdf.inputs['Roughness'].default_value = roughness
    if texture:
        tex = nodes.new('ShaderNodeTexImage')
        tex.image = image(texture)
        mix = nodes.new('ShaderNodeMix')
        mix.data_type = 'RGBA'
        mix.blend_type = 'MULTIPLY'
        mix.inputs['Factor'].default_value = 1
        mat.node_tree.links.new(tex.outputs['Color'], mix.inputs['A'])
        mix.inputs['B'].default_value = color
        mat.node_tree.links.new(mix.outputs['Result'], bsdf.inputs['Base Color'])
        if alpha:
            mat.node_tree.links.new(tex.outputs['Alpha'], bsdf.inputs['Alpha'])
    return mat


def build_mesh(name, coords, faces, uvs, mats, face_mats=None):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata([tuple(c) for c in coords], [], [f for f in faces])
    mesh.update()
    layer = mesh.uv_layers.new(name='UVMap')
    loop = 0
    for fi, poly in enumerate(mesh.polygons):
        for li in poly.loop_indices:
            layer.data[li].uv = uvs[loop]
            loop += 1
    for m in mats:
        mesh.materials.append(m)
    if face_mats is not None:
        mesh.polygons.foreach_set('material_index', face_mats)
    mesh.polygons.foreach_set('use_smooth', [True] * len(mesh.polygons))
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    return obj


def skin_object(obj, arm, W):
    names = BONES
    groups = [obj.vertex_groups.new(name=n) for n in names]
    for v, row in enumerate(W):
        top = np.argsort(row)[::-1][:4]
        total = row[top].sum()
        if total <= 1e-6:
            groups[names.index('Head')].add([v], 1.0, 'REPLACE')
            continue
        for b in top:
            if row[b] > 1e-4:
                groups[b].add([v], float(row[b] / total), 'REPLACE')
    obj.parent = arm
    mod = obj.modifiers.new('Armature', 'ARMATURE')
    mod.object = arm


def build_armature(V, P):
    """V: morphed MakeHuman coords; P: the same in Blender space (meters, floor at 0)."""
    rig = json.load(open(DATA / 'rigs' / 'standard' / 'rig.mixamo.json'))['bones']
    data = bpy.data.armatures.new('Armature')
    arm = bpy.data.objects.new('Armature', data)
    bpy.context.collection.objects.link(arm)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode='EDIT')

    def joint(spec):
        if spec['strategy'] == 'CUBE':
            return P[group_indices(spec['cube_name'])].mean(0)
        if spec['strategy'] == 'MEAN':
            return P[spec['vertex_indices']].mean(0)
        return P[spec['vertex_index']]

    edit = {}
    for full, spec in rig.items():
        name = full.split(':')[-1]
        b = data.edit_bones.new(name)
        b.head = Vector(joint(spec['head']))
        b.tail = Vector(joint(spec['tail']))
        b.roll = spec.get('roll', 0)
        edit[name] = (b, spec)
    for name, (b, spec) in edit.items():
        parent = spec.get('parent')
        if parent:
            b.parent = edit[parent.split(':')[-1]][0]
            b.use_connect = bool(spec.get('use_connect')) and (b.head - b.parent.tail).length < 1e-4
    # Eye bones for gaze: children of the head at each eyeball centre.
    for side, helper in (('Left', 'helper-l-eye'), ('Right', 'helper-r-eye')):
        c = Vector(P[group_indices(helper)].mean(0))
        b = data.edit_bones.new(side + 'Eye')
        b.head, b.tail = c, c + Vector((0, -.025, 0))
        b.roll = 0
        b.parent = edit['Head'][0]
    # Finger rolls: +X rotation (three.js rotateX) curls each digit toward the palm.
    for side in ('Left', 'Right'):
        hand = data.edit_bones[side + 'Hand']
        lateral = (data.edit_bones[side + 'HandIndex1'].head - data.edit_bones[side + 'HandPinky1'].head).normalized()
        along = (data.edit_bones[side + 'HandMiddle1'].head - hand.head).normalized()
        palm = along.cross(lateral).normalized()
        # The palm faces the thigh in the rest A-pose: inward (toward x=0) and down.
        inward = Vector((-1 if side == 'Left' else 1, 0, -.6)).normalized()
        if palm.dot(inward) < 0:
            palm = -palm
        for digit in FINGERS:
            for j in (1, 2, 3):
                bone = data.edit_bones[f'{side}Hand{digit}{j}']
                direction = palm
                if digit == 'Thumb':
                    direction = (palm + lateral * -.6).normalized()
                bone.align_roll(direction)
    bpy.ops.object.mode_set(mode='OBJECT')
    return arm


def weights_matrix():
    w = json.load(open(DATA / 'rigs' / 'standard' / 'weights.mixamo.json'))['weights']
    W = np.zeros((len(BASE), len(BONES)))
    for full, pairs in w.items():
        name = full.split(':')[-1]
        if name not in BONES:
            continue
        for v, weight in pairs:
            W[v, BONES.index(name)] = weight
    for side, helper in (('Left', 'helper-l-eye'), ('Right', 'helper-r-eye')):
        idx = group_indices(helper)
        W[idx] = 0
        W[idx, BONES.index(side + 'Eye')] = 1
    return W


# ------------------------------------------------------------ faces ------

def boundary_vertices(faces):
    count = defaultdict(int)
    for f in faces:
        for a, b in zip(f, f[1:] + f[:1]):
            count[(min(a, b), max(a, b))] += 1
    out = set()
    for (a, b), n in count.items():
        if n == 1:
            out.update((a, b))
    return out


def blink_delta(P, body_faces):
    """Per-vertex Blender-space offsets that close both eyelids.

    The eyelash helper strips sit on the lid margins; their roots give the
    upper and lower margin angle across the eye.
    """
    D = np.zeros_like(P)
    for side in ('l', 'r'):
        eye = P[group_indices(f'helper-{side}-eye')]
        c = eye.mean(0)
        r = np.linalg.norm(eye - c, axis=1).max()
        lines = []
        for n in (1, 2):
            strip = P[group_indices(f'helper-{side}-eyelashes-{n}')] - c
            dist = np.linalg.norm(strip, axis=1)
            root = strip[dist <= np.median(dist)]
            lines.append(root)
        lines.sort(key=lambda d: d[:, 2].mean())
        lower, upper = lines
        xs_u, th_u = upper[:, 0], np.arctan2(upper[:, 2], -upper[:, 1])
        xs_l, th_l = lower[:, 0], np.arctan2(lower[:, 2], -lower[:, 1])
        ou, ol = np.argsort(xs_u), np.argsort(xs_l)

        def margin(x, xs, th, order):
            return np.interp(x, xs[order], th[order])

        body = np.concatenate([np.arange(13380)] + [group_indices(f'helper-{side}-eyelashes-{n}') for n in (1, 2)])
        rel = P[body] - c
        dist = np.linalg.norm(rel, axis=1)
        x = rel[:, 0]
        inside = (dist < r * 2.0) & (rel[:, 1] < r * .35) & (x > xs_u.min() - r * .15) & (x < xs_u.max() + r * .15)
        theta_all = np.arctan2(rel[:, 2], -rel[:, 1])
        rho = np.hypot(rel[:, 1], rel[:, 2])
        tu = margin(x, xs_u, th_u, ou)
        tl = margin(x, xs_l, th_l, ol)
        close = tl + (tu - tl) * .28
        # Upper lid: rotate down around the eyeball so its margin meets `close`.
        s = theta_all - tu
        fu = np.clip(1 - s / .75, 0, 1) ** 1.4 * (s > -.02)
        lift = np.clip(1 - (tl - theta_all) / .4, 0, 1) ** 1.6 * (theta_all < tl + .02)
        new_theta = theta_all - (tu - close) * fu * inside + (close - tl) * lift * inside * .9
        grow = 1 + .04 * np.maximum(fu, lift) * inside
        new = np.stack([x, -rho * grow * np.cos(new_theta), rho * grow * np.sin(new_theta)], 1)
        sel = inside & ((fu > 0) | (lift > 0))
        D[body[sel]] = (new - np.stack([x, rel[:, 1], rel[:, 2]], 1))[sel]
    return D


def target_delta(pairs):
    D = np.zeros_like(BASE)
    for rel, w in pairs:
        idx, delta = target(rel)
        D[idx] += w * delta
    return D


# ------------------------------------------------------------ garments ---

def uv_islands(faces, face_uvs):
    parent = list(range(len(faces)))

    def find(i):
        while parent[i] != i:
            parent[i] = parent[parent[i]]
            i = parent[i]
        return i

    edges = {}
    for fi, (f, t) in enumerate(zip(faces, face_uvs)):
        for k in range(len(f)):
            a, b = f[k], f[(k + 1) % len(f)]
            ua, ub = t[k], t[(k + 1) % len(f)]
            key = (min(a, b), max(a, b))
            uvkey = tuple(sorted([(a, ua), (b, ub)]))
            if key in edges and edges[key][1] == uvkey:
                parent[find(fi)] = find(edges[key][0])
            else:
                edges[key] = (fi, uvkey)
    return [find(i) for i in range(len(faces))]


def proxy_object(name, info, V, origin, mats, face_mats=None, keys=()):
    coords = to_blender(fit(info, V)) - origin
    _, uvs, faces = info['mesh']
    face_list = [f[0] for f in faces]
    loops = [uvs[t] if t >= 0 else (0, 0) for f in faces for t in f[1]]
    obj = build_mesh(name, coords, face_list, loops, mats, face_mats)
    for key, KV in keys:
        if not obj.data.shape_keys:
            obj.shape_key_add(name='Basis')
        sk = obj.shape_key_add(name=key)
        new = to_blender(fit(info, KV)) - origin
        if np.abs(new - coords).max() < 1e-6:
            obj.shape_key_remove(sk)
            continue
        for i, c in enumerate(new):
            sk.data[i].co = c
    return obj


def classify_garment(info, V, origin, waist, ankle, shoe=False):
    coords = to_blender(fit(info, V)) - origin
    _, uvs, faces = info['mesh']
    if shoe:
        return [1 if coords[f[0]][:, 2].mean() > ankle else 0 for f in faces]
    roots = uv_islands([f[0] for f in faces], [f[1] for f in faces])
    heights = defaultdict(list)
    for (f, _, _), root in zip(faces, roots):
        heights[root].extend(coords[f][:, 2])
    top = {root: np.mean(h) > waist for root, h in heights.items()}
    return [0 if top[root] else 1 for root in roots]


# -------------------------------------------------------------- motion ---

def import_source_clips():
    bpy.ops.import_scene.gltf(filepath=str(MODELS / 'avatar.glb'))
    src = next(o for o in bpy.context.scene.objects if o.type == 'ARMATURE' and o.name != 'Armature')
    return src


def world_rest(arm):
    return {b.name: (arm.matrix_world @ b.matrix_local) for b in arm.data.bones}


def retarget(src, tgt):
    """World-space retarget against the source's first Idle frame.

    The source file's bind pose is not a standing pose, so the neutral
    reference is Idle frame 0. Limb bones get an alignment rotation that maps
    the MakeHuman A-pose direction onto the source's arms-down direction.
    """
    scene = bpy.context.scene
    tgt_rest = world_rest(tgt)
    actions = {a.name.split('|')[-1]: a for a in bpy.data.actions}

    def use(action):
        src.animation_data.action = action
        if hasattr(src.animation_data, 'action_slot') and action.slots:
            src.animation_data.action_slot = action.slots[0]

    use(actions['Idle'])
    scene.frame_set(int(actions['Idle'].frame_range[0]))
    ref = {pb.name: src.matrix_world @ pb.matrix for pb in src.pose.bones}
    ref_head = {pb.name: src.matrix_world @ pb.head for pb in src.pose.bones}
    hip_ratio = tgt_rest['Hips'].translation.z / ref['Hips'].translation.z
    align = {}
    limbs = {'LeftShoulder': 'LeftArm', 'LeftArm': 'LeftForeArm', 'LeftForeArm': 'LeftHand',
             'RightShoulder': 'RightArm', 'RightArm': 'RightForeArm', 'RightForeArm': 'RightHand',
             'LeftUpLeg': 'LeftLeg', 'LeftLeg': 'LeftFoot', 'RightUpLeg': 'RightLeg', 'RightLeg': 'RightFoot',
             'LeftFoot': 'LeftToeBase', 'RightFoot': 'RightToeBase'}
    for name, child in limbs.items():
        tdir = tgt.data.bones[child].head_local - tgt.data.bones[name].head_local
        sdir = ref_head[child] - ref_head[name]
        align[name] = tdir.normalized().rotation_difference(sdir.normalized())
    neutral = {n: align.get(n, Quaternion()) @ m.to_quaternion() for n, m in tgt_rest.items()}
    clips = {}
    order = [b.name for b in sorted(tgt.data.bones, key=lambda b: len(b.parent_recursive))]
    for clip, source in CLIPS.items():
        action = actions.get(source)
        if not action:
            print('missing clip', source)
            continue
        use(action)
        start, end = (int(round(x)) for x in action.frame_range)
        frames = []
        for f in range(start, end + 1):
            scene.frame_set(f)
            pose = {pb.name: src.matrix_world @ pb.matrix for pb in src.pose.bones}
            world = {}
            out = {}
            for name in order:
                bone = tgt.data.bones[name]
                rest_rot = tgt_rest[name].to_quaternion()
                src_name = name
                if name.startswith(('LeftHand', 'RightHand')) and name[-1].isdigit():
                    digit = name[:-1]
                    if digit.endswith(('Middle', 'Ring', 'Pinky')):
                        src_name = digit.rsplit('Hand', 1)[0] + 'HandIndex' + name[-1]
                if src_name in pose and src_name in ref:
                    delta = pose[src_name].to_quaternion() @ ref[src_name].to_quaternion().inverted()
                    rot = delta @ neutral[name]
                    # Bring the source's slightly flared arms in against the torso.
                    for side, sign in (('Left', 1), ('Right', -1)):
                        if name.startswith((side + 'Arm', side + 'ForeArm', side + 'Hand')):
                            rot = Quaternion((0, 1, 0), sign * (.05 if clip.startswith('Sit') else .13)) @ rot
                else:
                    parent = bone.parent
                    rot = world[parent.name] @ (tgt_rest[parent.name].to_quaternion().inverted() @ rest_rot) if parent else rest_rot
                world[name] = rot
                parent_rot = world[bone.parent.name] if bone.parent else Quaternion()
                parent_rest = tgt_rest[bone.parent.name].to_quaternion() if bone.parent else Quaternion()
                local_rest = parent_rest.inverted() @ rest_rot
                basis = local_rest.inverted() @ parent_rot.inverted() @ rot
                loc = None
                if name == 'Hips':
                    shift = (pose['Hips'].translation - ref['Hips'].translation) * hip_ratio
                    loc = rest_rot.inverted() @ shift
                out[name] = (basis.normalized(), loc)
            frames.append(out)
        if clip != 'Sitting':
            # In-place loops: remove any forward drift of the hips.
            locs = np.array([list(fr['Hips'][1]) for fr in frames])
            trend = np.linspace(0, 1, len(frames))[:, None] * (locs[-1] - locs[0])
            for fr, t in zip(frames, trend):
                fr['Hips'] = (fr['Hips'][0], fr['Hips'][1] - Vector(t))
        clips[clip] = (frames, start)
    return clips


def turning(clips, sign):
    walk, start = clips['Walking']
    idle = clips['Idle'][0][0]
    out = []
    for fr in walk:
        pose = {}
        for name, (q, loc) in fr.items():
            base = idle[name][0]
            amount = .55 if ('Leg' in name or 'Foot' in name or 'Toe' in name) else .2
            rot = base.slerp(q, amount)
            if name in ('Spine1', 'Neck', 'Head'):
                rot = rot @ Quaternion((0, 1, 0), sign * .07)
            pose[name] = (rot, None if loc is None else idle[name][1].lerp(loc, .4))
        out.append(pose)
    return out, start


def key_clips(arm, clips):
    arm.animation_data_create()
    for pb in arm.pose.bones:
        pb.rotation_mode = 'QUATERNION'
    for clip, (frames, start) in clips.items():
        action = bpy.data.actions.new(clip)
        arm.animation_data.action = action
        for i, fr in enumerate(frames):
            for name, (q, loc) in fr.items():
                pb = arm.pose.bones[name]
                pb.rotation_quaternion = q
                pb.keyframe_insert('rotation_quaternion', frame=i + 1, group=name)
                if loc is not None:
                    pb.location = loc
                    pb.keyframe_insert('location', frame=i + 1, group=name)
        action.use_fake_user = True
        track = arm.animation_data.nla_tracks.new()
        track.name = clip
        track.strips.new(clip, 1, action)
        track.mute = True
        arm.animation_data.action = None
    for pb in arm.pose.bones:
        pb.rotation_quaternion = Quaternion()
        pb.location = Vector()


def export(path, objects, animations):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objects:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    options = dict(filepath=str(path), export_format='GLB', use_selection=True, export_yup=True,
                   export_skins=True, export_morph=True, export_morph_normal=False,
                   export_animations=animations, export_image_format='WEBP',
                   export_image_quality=82, export_extras=True, export_attributes=True,
                   export_try_sparse_sk=True, export_def_bones=False,
                   export_draco_mesh_compression_enable=True, export_draco_mesh_compression_level=7,
                   export_draco_position_quantization=14, export_draco_normal_quantization=10,
                   export_draco_texcoord_quantization=12, export_draco_generic_quantization=12)
    if animations:
        options['export_animation_mode'] = 'NLA_TRACKS'
        options['export_force_sampling'] = True
        options['export_optimize_animation_size'] = True
        options['export_optimize_animation_keep_anim_armature'] = False
    bpy.ops.export_scene.gltf(**options)
    print('exported', path.name, path.stat().st_size)


# ---------------------------------------------------------------- main ---

BASE, BASE_UV, BASE_FACES = read_obj(DATA / '3dobjs' / 'base.obj')
GROUPS = json.load(open(DATA / 'mesh_metadata' / 'basemesh_vertex_groups.json'))
BONES = [full.split(':')[-1] for full in json.load(open(DATA / 'rigs' / 'standard' / 'rig.mixamo.json'))['bones']]
BONES += ['LeftEye', 'RightEye']
WEIGHTS = weights_matrix()
BODY_FACES = [(f, t) for f, t, g in BASE_FACES if g == 'body']
SKIN = {'female': (.80, .62, .53, 1), 'male': (.74, .55, .45, 1)}

for gender in ('female', 'male'):
    if ONLY and ONLY != gender:
        continue
    r = RECIPES[gender]
    V = morph(gender)
    shoes = read_mhclo(SYS / 'clothes' / 'shoes06' / 'shoes06.mhclo')
    P0 = to_blender(V)
    sole = to_blender(fit(shoes, V))[:, 2].min()
    origin = np.array([0, 0, sole])
    P = P0 - origin

    # Expression deltas in MakeHuman space, shared by body and face proxies.
    blink = from_blender_delta(blink_delta(P, [f for f, _ in BODY_FACES]))
    smile = target_delta([('mouth/mouth-angles-up', 1), ('mouth/mouth-laugh-lines-out', .5),
                          ('mouth/mouth-dimples-in', .35), ('cheek/l-cheek-bones-incr', .25),
                          ('cheek/r-cheek-bones-incr', .25)])
    KEYS = [('Blink', V + blink), ('Smile', V + smile)]

    def scene_with_rig():
        clear()
        return build_armature(V, P)

    # ---- body file
    arm = scene_with_rig()
    used = sorted({v for f, _ in BODY_FACES for v in f})
    assert used[-1] < 13380
    body_uv = [BASE_UV[t] for f, ts in BODY_FACES for t in ts]
    skin_mat = material('Skin', f'skin_{gender}.png', SKIN[gender], roughness=.55)
    body = build_mesh('Body', P[:13380], [f for f, _ in BODY_FACES], body_uv, [skin_mat])
    skin_object(body, arm, WEIGHTS[:13380])
    body.shape_key_add(name='Basis')
    for key, KV in KEYS:
        sk = body.shape_key_add(name=key)
        coords = to_blender(KV[:13380]) - origin
        for i, c in enumerate(coords):
            sk.data[i].co = c
    # Body faces hidden under each outfit: bit per outfit key.
    hide = np.zeros(13380)
    for bit, (key, (garments, shoe)) in enumerate(OUTFITS.items()):
        deleted = set(read_mhclo(SYS / 'clothes' / garments[gender] / (garments[gender] + '.mhclo'))['delete'])
        deleted |= set(read_mhclo(SYS / 'clothes' / shoe / (shoe + '.mhclo'))['delete'])
        for v in deleted:
            if v < 13380:
                hide[v] += 2 ** bit
    attr = body.data.attributes.new('_hide', 'FLOAT', 'POINT')
    attr.data.foreach_set('value', hide)
    arm['outfitBits'] = json.dumps({key: bit for bit, key in enumerate(OUTFITS)})
    arm['heightMeters'] = float(P[:13380, 2].max())

    face_parts = [body]
    eye_info = read_mhclo(SYS / 'eyes' / 'high-poly' / 'high-poly.mhclo')
    # The outer cornea shell maps to the texture's corner swatch: its own clear material.
    _, eye_uv, eye_faces = eye_info['mesh']
    cornea = [1 if np.mean([eye_uv[i][0] for i in ts]) > .82 and np.mean([eye_uv[i][1] for i in ts]) < .18 else 0
              for _, ts, _ in eye_faces]
    eyes = proxy_object('Eyes', eye_info, V, origin, [material('Eyes', 'eyes.png', roughness=.18),
                                                      material('Cornea', None, (1, 1, 1, 1), roughness=.02)], cornea)
    skin_object(eyes, arm, proxy_weights(eye_info))
    brow_info = read_mhclo(SYS / 'eyebrows' / r['brow'] / (r['brow'] + '.mhclo'))
    brows = proxy_object('Brows', brow_info, V, origin, [material('Brows', r['brow'] + '.png', (.25, .17, .12, 1), True)], keys=KEYS)
    skin_object(brows, arm, proxy_weights(brow_info))
    lash_info = read_mhclo(SYS / 'eyelashes' / 'eyelashes02' / 'eyelashes02.mhclo')
    lashes = proxy_object('Lashes', lash_info, V, origin, [material('Lashes', 'eyelashes.png', (.1, .08, .07, 1), True)], keys=KEYS)
    skin_object(lashes, arm, proxy_weights(lash_info))

    src = import_source_clips()
    clips = retarget(src, arm)
    clips['TurnLeft'] = turning(clips, 1)
    clips['TurnRight'] = turning(clips, -1)
    for o in list(bpy.context.scene.objects):
        if o not in (arm, body, eyes, brows, lashes):
            bpy.data.objects.remove(o, do_unlink=True)
    for a in list(bpy.data.actions):
        a.use_fake_user = False
        if a.users == 0:
            bpy.data.actions.remove(a)
    key_clips(arm, clips)
    export(MODELS / f'human_{gender}.glb', [arm, body, eyes, brows, lashes], True)

    rest = {n: b.matrix_local.copy() for n, b in arm.data.bones.items()}
    waist = rest['Hips'].translation.z + .07
    ankle = rest['LeftFoot'].translation.z + .05

    # ---- hair files
    for style in HAIR[gender]:
        arm = scene_with_rig()
        info = read_mhclo(SYS / 'hair' / style / (style + '.mhclo'))
        hair = proxy_object('Hair', info, V, origin, [material('Hair', f'hair_{style}.png', (.23, .16, .11, 1), True, .5)])
        skin_object(hair, arm, proxy_weights(info))
        export(MODELS / f'human_{gender}_hair_{style}.glb', [arm, hair], False)

    # ---- outfit files
    for key, (garments, shoe) in OUTFITS.items():
        arm = scene_with_rig()
        name = garments[gender]
        info = read_mhclo(SYS / 'clothes' / name / (name + '.mhclo'))
        folds = f'{name}_folds.png' if (TEX / f'{name}_folds.png').exists() else f'{name}_weave.png'
        top = material('Top', folds, (.55, .12, .22, 1), roughness=.82)
        bottom = material('Bottom', f'{name}_weave.png', (.12, .14, .22, 1), roughness=.85)
        garment = proxy_object('Garment', info, V, origin, [top, bottom], classify_garment(info, V, origin, waist, ankle))
        skin_object(garment, arm, proxy_weights(info))
        sinfo = read_mhclo(SYS / 'clothes' / shoe / (shoe + '.mhclo'))
        shoes_mat = material('Shoes', f'{shoe}.png', (.08, .08, .09, 1), roughness=.5)
        socks = material('Socks', f'{shoe}.png', (1, 1, 1, 1), roughness=.9)
        footwear = proxy_object('Shoes', sinfo, V, origin, [shoes_mat, socks], classify_garment(sinfo, V, origin, waist, ankle, True))
        skin_object(footwear, arm, proxy_weights(sinfo))
        export(MODELS / f'human_{gender}_outfit_{key}.glb', [arm, garment, footwear], False)

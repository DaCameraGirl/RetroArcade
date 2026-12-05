import math
import os
import bpy
import bmesh
from mathutils import Vector, Matrix

OUT_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "arcade", "assets", "models"))
os.makedirs(OUT_DIR, exist_ok=True)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_pbr_mat(name, base_color, metallic=0.0, roughness=0.5, clearcoat=0.0, alpha=1.0, emission=None, emission_strength=0.0):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    bsdf = nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*base_color[:3], 1.0)
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = clearcoat
        bsdf.inputs["Coat Roughness"].default_value = 0.08
    if alpha < 1.0:
        bsdf.inputs["Alpha"].default_value = alpha
        mat.blend_method = "BLEND" if hasattr(mat, "blend_method") else "OPAQUE"
    if emission is not None and "Emission Color" in bsdf.inputs:
        bsdf.inputs["Emission Color"].default_value = (*emission[:3], 1.0)
        bsdf.inputs["Emission Strength"].default_value = emission_strength
    return mat


def create_lofted_mesh(name, sections, mat, subsurf=2, mirror_x=False, close_front=True, close_back=True):
    """
    Create a smooth lofted 3D surface from ordered cross-section rings.
    Each section is a list of (x, y, z) tuples with identical vertex count.
    """
    bm = bmesh.new()
    rings = []
    for sec in sections:
        ring = [bm.verts.new(pt) for pt in sec]
        rings.append(ring)

    n_rings = len(rings)
    n_pts = len(rings[0])
    for r in range(n_rings - 1):
        r0 = rings[r]
        r1 = rings[r + 1]
        for i in range(n_pts):
            ni = (i + 1) % n_pts
            try:
                bm.faces.new((r0[i], r0[ni], r1[ni], r1[i]))
            except ValueError:
                pass

    if close_front and n_pts >= 3:
        try:
            bm.faces.new(list(reversed(rings[0])))
        except ValueError:
            pass
    if close_back and n_pts >= 3:
        try:
            bm.faces.new(rings[-1])
        except ValueError:
            pass

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()

    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    obj.data.materials.append(mat)
    for p in obj.data.polygons:
        p.use_smooth = True

    if mirror_x:
        mod_m = obj.modifiers.new("Mirror", "MIRROR")
        mod_m.use_axis = (True, False, False)
        mod_m.use_clip = True
        mod_m.merge_threshold = 0.002

    if subsurf > 0:
        mod_s = obj.modifiers.new("Subsurf", "SUBSURF")
        mod_s.levels = subsurf
        mod_s.render_levels = subsurf

    return obj


def make_box(name, size, loc, mat, rot=(0, 0, 0), bevel=0.0, subsurf=0):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=size, verts=bm.verts)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    obj.location = loc
    obj.rotation_euler = rot
    obj.data.materials.append(mat)
    for p in obj.data.polygons:
        p.use_smooth = True
    if bevel > 0:
        b = obj.modifiers.new("Bevel", "BEVEL")
        b.width = bevel
        b.segments = 2
    if subsurf > 0:
        s = obj.modifiers.new("Subsurf", "SUBSURF")
        s.levels = subsurf
        s.render_levels = subsurf
    return obj


def make_curved_wing(name, span, chord, thickness, camber, sweep_back, loc, mat, arch_z=0.0, pitch=0.0):
    """Build a sculpted airfoil wing with span along X, chord along Y, pitched around loc."""
    n_x = 12
    n_prof = 12
    cp, sp = math.cos(pitch), math.sin(pitch)
    sections = []
    for ix in range(n_x + 1):
        u = (ix / n_x) * 2.0 - 1.0  # -1 .. +1
        x = u * (span * 0.5)
        y_off = abs(u) * sweep_back
        z_arch = (1.0 - u * u) * arch_z
        ring = []
        for ip in range(n_prof):
            ang = (ip / n_prof) * math.pi * 2.0
            py = math.cos(ang) * (chord * 0.5)
            pz = math.sin(ang) * (thickness * 0.5) * (0.65 + 0.35 * math.cos(ang))
            pz += (1.0 - (2.0 * py / chord) ** 2) * camber
            ry = py * cp - pz * sp
            rz = py * sp + pz * cp
            ring.append((x, loc[1] + ry - y_off, loc[2] + rz + z_arch))
        sections.append(ring)
    return create_lofted_mesh(name, sections, mat, subsurf=1, mirror_x=False, close_front=True, close_back=True)


def build_wheel_assembly(prefix, loc, radius, width, is_front, is_left, mats):
    """Create a realistic tire, sculpted alloy rim, spokes, hub, brake disc, and caliper."""
    steer_empty = bpy.data.objects.new(f"Steer_{prefix}" if is_front else f"Mount_{prefix}", None)
    steer_empty.location = loc
    bpy.context.collection.objects.link(steer_empty)

    spin_empty = bpy.data.objects.new(f"Wheel_{prefix}", None)
    spin_empty.parent = steer_empty
    bpy.context.collection.objects.link(spin_empty)

    # Sculpted tire profile via Lathe/Revolve around X axis
    bm = bmesh.new()
    n_seg = 24
    hw = width * 0.5
    r_rim = radius * 0.62
    r_outer = radius
    # Profile in (X, Z) revolved around X
    prof = [
        (-hw * 0.72, r_rim),
        (-hw * 0.98, r_rim + (r_outer - r_rim) * 0.45),
        (-hw * 0.94, r_outer * 0.96),
        (-hw * 0.72, r_outer),
        (0.0, r_outer * 1.015),
        (hw * 0.72, r_outer),
        (hw * 0.94, r_outer * 0.96),
        (hw * 0.98, r_rim + (r_outer - r_rim) * 0.45),
        (hw * 0.72, r_rim),
    ]
    rings = []
    for s in range(n_seg):
        a = (s / n_seg) * math.pi * 2.0
        ca, sa = math.cos(a), math.sin(a)
        rings.append([bm.verts.new((px, pz * sa, pz * ca)) for (px, pz) in prof])
    for s in range(n_seg):
        ns = (s + 1) % n_seg
        for i in range(len(prof) - 1):
            bm.faces.new((rings[s][i], rings[ns][i], rings[ns][i + 1], rings[s][i + 1]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    tire_mesh = bpy.data.meshes.new(f"Tire_{prefix}")
    bm.to_mesh(tire_mesh)
    bm.free()
    tire_obj = bpy.data.objects.new(f"Tire_{prefix}", tire_mesh)
    tire_obj.data.materials.append(mats["rubber"])
    for p in tire_obj.data.polygons:
        p.use_smooth = True
    tire_obj.parent = spin_empty
    bpy.context.collection.objects.link(tire_obj)

    # Recessed dark rim barrel (shifted inward so 5-Y-spokes & caliper are clearly visible)
    bm_r = bmesh.new()
    bmesh.ops.create_cone(bm_r, cap_ends=True, cap_tris=False, segments=20, radius1=r_rim * 0.96, radius2=r_rim * 0.96, depth=width * 0.42)
    bmesh.ops.rotate(bm_r, matrix=Matrix.Rotation(math.pi / 2, 3, "Y"), verts=bm_r.verts)
    rim_mesh = bpy.data.meshes.new(f"Rim_{prefix}")
    bm_r.to_mesh(rim_mesh)
    bm_r.free()
    rim_obj = bpy.data.objects.new(f"Rim_{prefix}", rim_mesh)
    rim_obj.location = (hw * 0.16 if is_left else -hw * 0.16, 0, 0)
    rim_obj.data.materials.append(mats["dark_metal"])
    for p in rim_obj.data.polygons:
        p.use_smooth = True
    rim_obj.parent = spin_empty
    bpy.context.collection.objects.link(rim_obj)

    # Outer 5-Y-Spoke alloy face
    side_x = -hw * 0.70 if is_left else hw * 0.70
    for i in range(5):
        ang = (i / 5.0) * math.pi * 2.0
        for s_off in (-0.16, 0.16):
            sa = ang + s_off * 0.45
            sp = make_box(
                f"Spoke_{prefix}_{i}_{s_off}",
                (width * 0.14, radius * 0.065, r_rim * 0.94),
                (side_x, math.sin(ang + s_off * 0.5) * r_rim * 0.46, math.cos(ang + s_off * 0.5) * r_rim * 0.46),
                mats["alloy"],
                rot=(sa, 0, 0),
                bevel=0.005,
            )
            sp.parent = spin_empty

    # Center-lock hub nut
    bm_h = bmesh.new()
    bmesh.ops.create_cone(bm_h, cap_ends=True, cap_tris=False, segments=12, radius1=radius * 0.15, radius2=radius * 0.12, depth=width * 0.18)
    bmesh.ops.rotate(bm_h, matrix=Matrix.Rotation(math.pi / 2, 3, "Y"), verts=bm_h.verts)
    hub_mesh = bpy.data.meshes.new(f"Hub_{prefix}")
    bm_h.to_mesh(hub_mesh)
    bm_h.free()
    hub_obj = bpy.data.objects.new(f"Hub_{prefix}", hub_mesh)
    hub_obj.location = (side_x * 1.12, 0, 0)
    hub_obj.data.materials.append(mats["accent"])
    hub_obj.parent = spin_empty
    bpy.context.collection.objects.link(hub_obj)

    # Stationary brake rotor + caliper (parented to steer_empty)
    bm_d = bmesh.new()
    bmesh.ops.create_cone(bm_d, cap_ends=True, cap_tris=False, segments=18, radius1=r_rim * 0.84, radius2=r_rim * 0.84, depth=width * 0.12)
    bmesh.ops.rotate(bm_d, matrix=Matrix.Rotation(math.pi / 2, 3, "Y"), verts=bm_d.verts)
    disc_mesh = bpy.data.meshes.new(f"Disc_{prefix}")
    bm_d.to_mesh(disc_mesh)
    bm_d.free()
    disc_obj = bpy.data.objects.new(f"Disc_{prefix}", disc_mesh)
    disc_obj.location = (side_x * 0.35, 0, 0)
    disc_obj.data.materials.append(mats["disc"])
    disc_obj.parent = steer_empty
    bpy.context.collection.objects.link(disc_obj)

    cal = make_box(
        f"Caliper_{prefix}",
        (width * 0.22, radius * 0.28, radius * 0.22),
        (side_x * 0.35, -radius * 0.26, radius * 0.22),
        mats["caliper"],
        bevel=0.015,
    )
    cal.parent = steer_empty


def add_common_details(body_root, mats, rear_y, wing_cfg, brake_loc, brake_w, head_pos, nitro_loc):
    # Curved aerodynamic rear wing + swan-neck pylons + sculpted endplates
    w_span, w_chord, w_z, w_y = wing_cfg
    w_main = make_curved_wing("RearWing_Main", w_span, w_chord, 0.045, 0.03, 0.04, (0, w_y, w_z), mats["carbon"], arch_z=0.025, pitch=-0.08)
    w_main.parent = body_root
    w_flap = make_curved_wing("RearWing_Flap", w_span * 0.98, w_chord * 0.52, 0.032, 0.02, 0.04, (0, w_y - w_chord * 0.28, w_z + 0.068), mats["accent"], arch_z=0.02, pitch=-0.28)
    w_flap.parent = body_root

    for side in (-1, 1):
        pylon = make_box(
            f"WingPylon_{side}",
            (0.04, 0.16, 0.34),
            (side * 0.28, w_y + 0.06, w_z - 0.15),
            mats["carbon"],
            rot=(-0.28, 0, 0),
            bevel=0.008,
        )
        pylon.parent = body_root
        ep = make_box(
            f"WingEndplate_{side}",
            (0.032, w_chord * 1.45, 0.28),
            (side * (w_span * 0.5 + 0.015), w_y - 0.05, w_z - 0.02),
            mats["paint"],
            bevel=0.01,
        )
        ep.parent = body_root

    # Multi-fin rear diffuser
    diff_base = make_box("DiffuserBase", (1.28, 0.34, 0.05), (0, rear_y + 0.12, 0.09), mats["carbon"], rot=(-0.18, 0, 0), bevel=0.01)
    diff_base.parent = body_root
    for fx in (-0.42, -0.16, 0.16, 0.42):
        fin = make_box(f"DiffFin_{fx}", (0.026, 0.32, 0.13), (fx, rear_y + 0.08, 0.11), mats["carbon"], bevel=0.005)
        fin.parent = body_root

    # Headlight blades
    hx, hy, hz, h_ang = head_pos
    for side in (-1, 1):
        hl = make_box(
            f"Headlight_{side}",
            (0.24, 0.16, 0.042),
            (side * hx, hy, hz),
            mats["headlight"],
            rot=(0.18, 0, side * h_ang),
            bevel=0.012,
        )
        hl.parent = body_root

    # Brake lights (named BrakeLights so Three.js can brighten emissive under braking)
    bl = make_box("BrakeLights", (brake_w, 0.06, 0.055), brake_loc, mats["brake"], bevel=0.012)
    bl.parent = body_root

    # Dual exhaust tips + Nitro afterburner cones
    nx, ny, nz = nitro_loc
    for side in (-1, 1):
        bm_e = bmesh.new()
        bmesh.ops.create_cone(bm_e, cap_ends=True, cap_tris=False, segments=14, radius1=0.052, radius2=0.044, depth=0.18)
        bmesh.ops.rotate(bm_e, matrix=Matrix.Rotation(math.pi / 2, 3, "X"), verts=bm_e.verts)
        em = bpy.data.meshes.new(f"Exhaust_{side}")
        bm_e.to_mesh(em)
        bm_e.free()
        eo = bpy.data.objects.new(f"Exhaust_{side}", em)
        eo.location = (side * nx, ny, nz)
        eo.data.materials.append(mats["alloy"])
        eo.parent = body_root
        bpy.context.collection.objects.link(eo)

        bm_f = bmesh.new()
        bmesh.ops.create_cone(bm_f, cap_ends=True, cap_tris=False, segments=12, radius1=0.065, radius2=0.004, depth=0.55)
        bmesh.ops.rotate(bm_f, matrix=Matrix.Rotation(-math.pi / 2, 3, "X"), verts=bm_f.verts)
        bmesh.ops.translate(bm_f, vec=(0, -0.275, 0), verts=bm_f.verts)
        fm = bpy.data.meshes.new(f"NitroFlame_{side}")
        bm_f.to_mesh(fm)
        bm_f.free()
        fo = bpy.data.objects.new(f"NitroFlame_{side}", fm)
        fo.location = (side * nx, ny - 0.08, nz)
        fo.data.materials.append(mats["flame"])
        fo.parent = body_root
        bpy.context.collection.objects.link(fo)


def build_formula_car(mats):
    body = bpy.data.objects.new("BodyGroup", None)
    bpy.context.collection.objects.link(body)

    # Sculpted F1 monocoque + stepped nosecone (Y=+2.25 front to Y=-2.15 rear)
    # Cross section: 8 points around center
    def f1_sec(y, w_top, w_bot, z_bot, z_top):
        return [
            (0.0, y, z_bot),
            (w_bot * 0.7, y, z_bot + 0.02),
            (w_bot, y, (z_bot + z_top) * 0.45),
            (w_top, y, z_top - 0.04),
            (0.0, y, z_top),
            (-w_top, y, z_top - 0.04),
            (-w_bot, y, (z_bot + z_top) * 0.45),
            (-w_bot * 0.7, y, z_bot + 0.02),
        ]

    hull_secs = [
        f1_sec(2.22, 0.12, 0.14, 0.12, 0.21),
        f1_sec(1.75, 0.20, 0.24, 0.14, 0.34),
        f1_sec(1.05, 0.28, 0.32, 0.12, 0.50),
        f1_sec(0.35, 0.30, 0.34, 0.10, 0.56),
        f1_sec(-0.35, 0.28, 0.34, 0.10, 0.62),
        f1_sec(-1.15, 0.22, 0.28, 0.11, 0.58),
        f1_sec(-1.85, 0.14, 0.18, 0.14, 0.42),
    ]
    create_lofted_mesh("F1_Monocoque", hull_secs, mats["paint"], subsurf=2).parent = body

    # Undercut sculpted Coke-bottle sidepods (mirrored X)
    pod_secs = [
        [(0.28, 0.78, 0.13), (0.64, 0.72, 0.14), (0.68, 0.70, 0.36), (0.36, 0.75, 0.48), (0.28, 0.78, 0.48)],
        [(0.28, 0.25, 0.12), (0.76, 0.25, 0.14), (0.78, 0.25, 0.38), (0.42, 0.25, 0.46), (0.28, 0.25, 0.46)],
        [(0.26, -0.55, 0.12), (0.66, -0.55, 0.15), (0.64, -0.55, 0.34), (0.34, -0.55, 0.42), (0.26, -0.55, 0.42)],
        [(0.18, -1.35, 0.13), (0.34, -1.35, 0.16), (0.32, -1.35, 0.30), (0.20, -1.35, 0.36), (0.16, -1.35, 0.36)],
    ]
    create_lofted_mesh("F1_Sidepods", pod_secs, mats["paint"], subsurf=2, mirror_x=True).parent = body

    # Airbox + dorsal shark fin
    airbox_secs = [
        f1_sec(-0.12, 0.14, 0.18, 0.54, 0.86),
        f1_sec(-0.55, 0.10, 0.16, 0.56, 0.84),
        f1_sec(-1.15, 0.04, 0.10, 0.50, 0.74),
        f1_sec(-1.68, 0.02, 0.06, 0.38, 0.56),
    ]
    create_lofted_mesh("F1_Airbox", airbox_secs, mats["accent"], subsurf=1).parent = body

    # Carbon floor plank
    make_box("F1_Floor", (1.42, 2.75, 0.035), (0, -0.25, 0.09), mats["carbon"], bevel=0.01).parent = body

    # Curved multi-element front wing
    fw1 = make_curved_wing("F1_FrontWing_Main", 1.94, 0.42, 0.035, 0.02, 0.12, (0, 2.08, 0.12), mats["carbon"], arch_z=0.015)
    fw1.parent = body
    fw2 = make_curved_wing("F1_FrontWing_Flap", 1.90, 0.22, 0.025, 0.015, 0.10, (0, 1.92, 0.17), mats["accent"], arch_z=0.015)
    fw2.parent = body
    for side in (-1, 1):
        ep = make_box(f"F1_FW_EP_{side}", (0.03, 0.48, 0.20), (side * 0.97, 2.00, 0.19), mats["paint"], bevel=0.008)
        ep.parent = body

    # Cockpit halo + driver helmet
    bpy.ops.mesh.primitive_torus_add(major_radius=0.28, minor_radius=0.026, major_segments=20, minor_segments=8, location=(0, 0.18, 0.62))
    halo = bpy.context.active_object
    halo.name = "F1_Halo"
    halo.scale = (0.85, 1.45, 0.7)
    halo.rotation_euler = (0.14, 0, 0)
    halo.data.materials.append(mats["carbon"])
    halo.parent = body

    bpy.ops.mesh.primitive_uv_sphere_add(segments=16, ring_count=10, radius=0.14, location=(0, -0.02, 0.61))
    helmet = bpy.context.active_object
    helmet.name = "F1_Helmet"
    helmet.data.materials.append(mats["accent"])
    helmet.parent = body

    # Exposed suspension wishbones
    for side in (-1, 1):
        for wy in (1.28, -1.22):
            for wz, ang_z in ((0.24, 0.08), (0.40, -0.10)):
                arm = make_box(f"Wishbone_{side}_{wy}_{wz}", (0.58, 0.05, 0.022), (side * 0.54, wy, wz), mats["carbon"], rot=(0, side * ang_z, side * 0.12))
                arm.parent = body

    # Wheels (open-wheel wide slicks)
    build_wheel_assembly("FL", (-0.88, 1.28, 0.32), 0.32, 0.28, True, True, mats)
    build_wheel_assembly("FR", (0.88, 1.28, 0.32), 0.32, 0.28, True, False, mats)
    build_wheel_assembly("RL", (-0.90, -1.24, 0.34), 0.34, 0.36, False, True, mats)
    build_wheel_assembly("RR", (0.90, -1.24, 0.34), 0.34, 0.36, False, False, mats)

    add_common_details(
        body, mats,
        rear_y=-1.92,
        wing_cfg=(1.72, 0.34, 0.86, -1.84),
        brake_loc=(0, -1.92, 0.34),
        brake_w=0.18,
        head_pos=(0.20, 2.02, 0.24, 0.12),
        nitro_loc=(0.14, -1.94, 0.25),
    )


def add_souped_up_engine(body_root, mats, blower=False, quad_exhaust=False, side_pipes=False, visible_v12=False):
    if blower:
        # Protruding chrome supercharger blower + triple intake scoop out of the hood
        block = make_box("BlowerBlock", (0.42, 0.56, 0.24), (0, 0.65, 0.68), mats["alloy"], bevel=0.02)
        block.parent = body_root
        scoop = make_box("BlowerScoop", (0.36, 0.44, 0.14), (0, 0.72, 0.84), mats["caliper"], bevel=0.02)
        scoop.parent = body_root
        for bx in (-0.11, 0, 0.11):
            intake = make_box(f"BlowerButterfly_{bx}", (0.08, 0.06, 0.08), (bx, 0.96, 0.84), mats["dark_metal"])
            intake.parent = body_root

    if visible_v12:
        # Exposed twin-bank V12 engine bay on rear deck
        for sx in (-0.16, 0.16):
            bank = make_box(f"V12Bank_{sx}", (0.14, 0.65, 0.10), (sx, -0.82, 0.60), mats["caliper"], rot=(0, sx * 0.25, 0), bevel=0.01)
            bank.parent = body_root

    if side_pipes:
        for side in (-1, 1):
            pipe = make_box(f"SidePipe_{side}", (0.09, 1.15, 0.09), (side * 0.96, -0.15, 0.14), mats["alloy"], bevel=0.02)
            pipe.parent = body_root

    if quad_exhaust:
        for sx in (-0.28, -0.14, 0.14, 0.28):
            tip = make_box(f"QuadTip_{sx}", (0.065, 0.18, 0.065), (sx, -2.06, 0.23), mats["alloy"], bevel=0.015)
            tip.parent = body_root


def build_closed_body_car(style, mats):
    """
    Build sculpted GT3, Endurance Prototype, or Track Hypercar with:
    - Curved aerodynamic fuselage
    - Integrated flared wheel arches
    - Contoured glass cockpit/windshield
    - Sculpted side intakes, splitter, rear wing & diffuser
    """
    body = bpy.data.objects.new("BodyGroup", None)
    bpy.context.collection.objects.link(body)

    is_proto = style == "prototype"
    is_gt3 = style == "gt3"
    is_hyper = style == "hyper"
    is_bull = style == "bull"
    is_trident = style == "trident"
    is_stuttgart = style == "stuttgart"
    is_blower = style == "blower"

    # Helper for half-car cross-sections (mirrored on X)
    # Points from centerline bottom -> outer sill -> outer shoulder -> top -> centerline top
    def half_sec(y, w_bot, w_mid, w_top, z_bot, z_mid, z_top, z_arch=0.0):
        return [
            (0.0, y, z_bot),
            (w_bot, y, z_bot + 0.02),
            (w_mid, y, z_mid + z_arch * 0.4),
            (w_top, y, z_top + z_arch),
            (0.0, y, z_top),
        ]

    if is_proto:
        # Endurance Prototype: low sunken nose between high sculpted fender pontoons
        secs = [
            half_sec(2.18, 0.84, 0.90, 0.68, 0.09, 0.20, 0.26, 0.08),
            half_sec(1.75, 0.88, 0.96, 0.78, 0.09, 0.34, 0.40, 0.24),
            half_sec(1.25, 0.90, 0.98, 0.82, 0.09, 0.42, 0.46, 0.30),
            half_sec(0.65, 0.86, 0.92, 0.72, 0.09, 0.38, 0.52, 0.12),
            half_sec(-0.15, 0.86, 0.92, 0.72, 0.09, 0.38, 0.54, 0.08),
            half_sec(-0.85, 0.90, 0.98, 0.82, 0.09, 0.42, 0.50, 0.24),
            half_sec(-1.35, 0.92, 1.00, 0.84, 0.09, 0.44, 0.48, 0.26),
            half_sec(-1.95, 0.84, 0.90, 0.76, 0.14, 0.38, 0.46, 0.12),
        ]
        canopy_secs = [
            half_sec(0.88, 0.42, 0.44, 0.34, 0.44, 0.52, 0.58),
            half_sec(0.32, 0.54, 0.52, 0.38, 0.48, 0.78, 0.96),
            half_sec(-0.35, 0.52, 0.48, 0.34, 0.48, 0.82, 0.98),
            half_sec(-1.15, 0.38, 0.32, 0.18, 0.44, 0.64, 0.76),
        ]
        wheel_z_f, wheel_z_r = 0.32, 0.34
        front_y, rear_y = 1.32, -1.30
    elif is_gt3:
        # GT3 Coupe: muscular widebody fenders, long sculpted hood, fastback greenhouse
        secs = [
            half_sec(2.14, 0.86, 0.92, 0.72, 0.09, 0.24, 0.36, 0.04),
            half_sec(1.65, 0.90, 0.98, 0.82, 0.09, 0.42, 0.56, 0.14),
            half_sec(1.18, 0.92, 1.00, 0.86, 0.09, 0.48, 0.64, 0.16),
            half_sec(0.55, 0.88, 0.94, 0.80, 0.09, 0.44, 0.68, 0.06),
            half_sec(-0.25, 0.88, 0.94, 0.80, 0.09, 0.44, 0.68, 0.06),
            half_sec(-0.95, 0.92, 1.00, 0.86, 0.09, 0.48, 0.68, 0.14),
            half_sec(-1.42, 0.94, 1.02, 0.86, 0.09, 0.50, 0.66, 0.14),
            half_sec(-2.02, 0.84, 0.90, 0.76, 0.16, 0.44, 0.62, 0.04),
        ]
        canopy_secs = [
            half_sec(0.76, 0.66, 0.64, 0.52, 0.60, 0.70, 0.74),
            half_sec(0.18, 0.70, 0.64, 0.52, 0.62, 0.94, 1.12),
            half_sec(-0.62, 0.68, 0.62, 0.48, 0.62, 0.96, 1.12),
            half_sec(-1.48, 0.60, 0.52, 0.38, 0.58, 0.74, 0.82),
        ]
        wheel_z_f, wheel_z_r = 0.32, 0.33
        front_y, rear_y = 1.28, -1.28
    elif is_bull:
        # Lamborghini wedge: ultra-low razor nose, aggressive haunches
        secs = [
            half_sec(2.24, 0.88, 0.94, 0.72, 0.07, 0.16, 0.24, 0.02),
            half_sec(1.75, 0.92, 1.00, 0.84, 0.07, 0.32, 0.44, 0.10),
            half_sec(1.25, 0.94, 1.02, 0.88, 0.07, 0.40, 0.52, 0.14),
            half_sec(0.45, 0.90, 0.96, 0.78, 0.07, 0.38, 0.54, 0.06),
            half_sec(-0.40, 0.92, 0.98, 0.80, 0.07, 0.42, 0.58, 0.08),
            half_sec(-1.10, 0.96, 1.06, 0.90, 0.08, 0.50, 0.64, 0.16),
            half_sec(-1.60, 0.96, 1.04, 0.88, 0.09, 0.48, 0.60, 0.12),
            half_sec(-2.08, 0.88, 0.94, 0.78, 0.14, 0.42, 0.54, 0.04),
        ]
        canopy_secs = [
            half_sec(1.02, 0.52, 0.50, 0.40, 0.44, 0.54, 0.58),
            half_sec(0.35, 0.62, 0.56, 0.44, 0.48, 0.82, 0.96),
            half_sec(-0.45, 0.58, 0.52, 0.40, 0.48, 0.80, 0.92),
            half_sec(-1.35, 0.46, 0.38, 0.26, 0.48, 0.64, 0.70),
        ]
        wheel_z_f, wheel_z_r = 0.32, 0.34
        front_y, rear_y = 1.28, -1.28
    elif is_stuttgart:
        # Porsche 911 Turbo: sloped hood, iconic curved fastback roofline, wide rear hips
        secs = [
            half_sec(2.10, 0.84, 0.90, 0.70, 0.09, 0.24, 0.34, 0.06),
            half_sec(1.62, 0.88, 0.96, 0.80, 0.09, 0.42, 0.54, 0.16),
            half_sec(1.18, 0.90, 0.98, 0.84, 0.09, 0.48, 0.62, 0.18),
            half_sec(0.50, 0.86, 0.92, 0.78, 0.09, 0.44, 0.66, 0.06),
            half_sec(-0.30, 0.88, 0.94, 0.80, 0.09, 0.46, 0.68, 0.08),
            half_sec(-1.05, 0.96, 1.06, 0.90, 0.09, 0.52, 0.70, 0.18),
            half_sec(-1.52, 0.94, 1.02, 0.86, 0.10, 0.50, 0.66, 0.14),
            half_sec(-2.00, 0.82, 0.88, 0.74, 0.16, 0.44, 0.60, 0.04),
        ]
        canopy_secs = [
            half_sec(0.72, 0.64, 0.62, 0.50, 0.58, 0.68, 0.72),
            half_sec(0.10, 0.68, 0.62, 0.50, 0.60, 0.96, 1.14),
            half_sec(-0.68, 0.66, 0.58, 0.46, 0.60, 0.94, 1.08),
            half_sec(-1.55, 0.56, 0.48, 0.34, 0.58, 0.72, 0.78),
        ]
        wheel_z_f, wheel_z_r = 0.32, 0.34
        front_y, rear_y = 1.24, -1.26
    elif is_blower:
        # Souped-up V8 Muscle: bold chiseled hood, tall rear stance, wide drag slicks
        secs = [
            half_sec(2.14, 0.88, 0.94, 0.78, 0.10, 0.32, 0.46, 0.04),
            half_sec(1.62, 0.92, 0.98, 0.86, 0.10, 0.46, 0.62, 0.12),
            half_sec(1.12, 0.94, 1.00, 0.88, 0.10, 0.50, 0.68, 0.14),
            half_sec(0.45, 0.90, 0.96, 0.84, 0.10, 0.48, 0.70, 0.06),
            half_sec(-0.35, 0.90, 0.96, 0.84, 0.10, 0.48, 0.70, 0.06),
            half_sec(-1.05, 0.94, 1.04, 0.90, 0.10, 0.52, 0.72, 0.16),
            half_sec(-1.52, 0.94, 1.02, 0.88, 0.12, 0.52, 0.70, 0.14),
            half_sec(-2.02, 0.86, 0.92, 0.80, 0.18, 0.48, 0.66, 0.04),
        ]
        canopy_secs = [
            half_sec(0.58, 0.68, 0.66, 0.54, 0.64, 0.72, 0.76),
            half_sec(0.05, 0.70, 0.64, 0.52, 0.64, 0.98, 1.16),
            half_sec(-0.68, 0.68, 0.62, 0.50, 0.64, 0.98, 1.14),
            half_sec(-1.45, 0.62, 0.54, 0.40, 0.62, 0.78, 0.84),
        ]
        wheel_z_f, wheel_z_r = 0.32, 0.36
        front_y, rear_y = 1.28, -1.26
    else:
        # Hypercar / Trident GT: cab-forward wedge teardrop, dramatic rear haunches & flying buttresses
        secs = [
            half_sec(2.20, 0.84, 0.90, 0.68, 0.08, 0.20, 0.30, 0.05),
            half_sec(1.70, 0.90, 0.98, 0.80, 0.08, 0.38, 0.50, 0.14),
            half_sec(1.22, 0.92, 1.00, 0.84, 0.08, 0.44, 0.56, 0.16),
            half_sec(0.45, 0.84, 0.88, 0.72, 0.08, 0.38, 0.56, 0.06),
            half_sec(-0.35, 0.86, 0.90, 0.74, 0.08, 0.40, 0.58, 0.08),
            half_sec(-1.05, 0.94, 1.04, 0.88, 0.08, 0.48, 0.64, 0.18),
            half_sec(-1.55, 0.94, 1.02, 0.84, 0.09, 0.48, 0.60, 0.14),
            half_sec(-2.06, 0.84, 0.90, 0.74, 0.14, 0.40, 0.54, 0.04),
        ]
        canopy_secs = [
            half_sec(0.95, 0.54, 0.52, 0.42, 0.50, 0.60, 0.64),
            half_sec(0.32, 0.62, 0.56, 0.44, 0.52, 0.88, 1.04),
            half_sec(-0.48, 0.58, 0.52, 0.40, 0.52, 0.86, 1.00),
            half_sec(-1.35, 0.44, 0.36, 0.24, 0.50, 0.66, 0.74),
        ]
        wheel_z_f, wheel_z_r = 0.32, 0.34
        front_y, rear_y = 1.28, -1.28

    create_lofted_mesh(f"{style}_Body", secs, mats["paint"], subsurf=2, mirror_x=True).parent = body
    create_lofted_mesh(f"{style}_Canopy", canopy_secs, mats["glass"], subsurf=2, mirror_x=True).parent = body

    # Carbon-fiber front splitter & side skirts
    splitter = make_curved_wing(f"{style}_Splitter", 1.88, 0.38, 0.035, 0.01, 0.10, (0, 2.08, 0.09), mats["carbon"], arch_z=0.0)
    splitter.parent = body
    for side in (-1, 1):
        skirt = make_box(f"{style}_Skirt_{side}", (0.14, 1.85, 0.06), (side * 0.91, 0.0, 0.09), mats["carbon"], bevel=0.01)
        skirt.parent = body
        canard = make_box(f"{style}_Canard_{side}", (0.14, 0.22, 0.025), (side * 0.96, 1.88, 0.22), mats["carbon"], rot=(0.22, side * 0.25, 0))
        canard.parent = body

    # Racing livery center stripe / roof scoop
    stripe = make_box(f"{style}_CenterAccent", (0.28, 2.35, 0.03), (0, 0.95, 0.65 if is_gt3 else 0.55), mats["accent"], rot=(-0.10, 0, 0), bevel=0.01)
    stripe.parent = body

    if is_proto:
        # Dorsal shark fin
        fin = make_box("Proto_SharkFin", (0.04, 1.15, 0.32), (0, -1.18, 0.78), mats["accent"], rot=(-0.18, 0, 0), bevel=0.01)
        fin.parent = body
    elif is_hyper or is_trident:
        # Twin flying buttresses
        for side in (-1, 1):
            but = make_box(f"Hyper_Buttress_{side}", (0.10, 0.95, 0.22), (side * 0.52, -0.92, 0.74), mats["paint"], rot=(-0.25, 0, side * -0.18), bevel=0.02)
            but.parent = body

    add_souped_up_engine(
        body, mats,
        blower=is_blower,
        quad_exhaust=is_bull or is_stuttgart or is_gt3,
        side_pipes=is_blower,
        visible_v12=is_bull or is_hyper or is_trident,
    )

    # Wheels seated inside sculpted arches
    build_wheel_assembly("FL", (-0.86, front_y, wheel_z_f), wheel_z_f, 0.26, True, True, mats)
    build_wheel_assembly("FR", (0.86, front_y, wheel_z_f), wheel_z_f, 0.26, True, False, mats)
    build_wheel_assembly("RL", (-0.88, rear_y, wheel_z_r), wheel_z_r, 0.32, False, True, mats)
    build_wheel_assembly("RR", (0.88, rear_y, wheel_z_r), wheel_z_r, 0.32, False, False, mats)

    add_common_details(
        body, mats,
        rear_y=-2.05,
        wing_cfg=(1.82, 0.32, 0.96 if is_gt3 else 0.90, -1.92),
        brake_loc=(0, -2.06, 0.44),
        brake_w=1.32,
        head_pos=(0.66, 2.02, 0.36 if is_gt3 else 0.32, 0.22),
        nitro_loc=(0.24, -2.06, 0.24),
    )


def export_car(filename, style, paint_rgb, accent_rgb, caliper_rgb, flame_rgb):
    clear_scene()
    mats = {
        "paint": make_pbr_mat("Paint", paint_rgb, metallic=0.72, roughness=0.18, clearcoat=1.0),
        "accent": make_pbr_mat("Accent", accent_rgb, metallic=0.55, roughness=0.22, clearcoat=0.8),
        "carbon": make_pbr_mat("Carbon", (0.04, 0.05, 0.07), metallic=0.25, roughness=0.42),
        "glass": make_pbr_mat("Glass", (0.02, 0.05, 0.09), metallic=0.15, roughness=0.06, clearcoat=1.0, alpha=0.88),
        "rubber": make_pbr_mat("Rubber", (0.03, 0.03, 0.035), metallic=0.02, roughness=0.86),
        "dark_metal": make_pbr_mat("DarkMetal", (0.08, 0.10, 0.13), metallic=0.75, roughness=0.35),
        "alloy": make_pbr_mat("Alloy", (0.82, 0.85, 0.90), metallic=0.90, roughness=0.18),
        "disc": make_pbr_mat("Disc", (0.48, 0.52, 0.56), metallic=0.85, roughness=0.34),
        "caliper": make_pbr_mat("Caliper", caliper_rgb, metallic=0.45, roughness=0.32),
        "headlight": make_pbr_mat("Headlight", (0.9, 0.98, 1.0), emission=(0.88, 0.97, 1.0), emission_strength=3.0),
        "brake": make_pbr_mat("BrakeLight", (0.75, 0.02, 0.02), emission=(0.95, 0.02, 0.02), emission_strength=1.2),
        "flame": make_pbr_mat("NitroFlame", flame_rgb, alpha=0.88, emission=flame_rgb, emission_strength=4.0),
    }

    if style == "formula":
        build_formula_car(mats)
    else:
        build_closed_body_car(style, mats)

    # Apply modifiers cleanly before export so Three.js loads fast without runtime subdivision
    bpy.ops.object.select_all(action="DESELECT")
    for obj in list(bpy.data.objects):
        if obj.type == "MESH" and obj.modifiers:
            bpy.context.view_layer.objects.active = obj
            for m in list(obj.modifiers):
                bpy.ops.object.modifier_apply(modifier=m.name)

    def join_group(parent_name, keep_names, out_name):
        parent = bpy.data.objects.get(parent_name)
        if not parent:
            return
        children = [c for c in list(parent.children) if c.type == "MESH" and c.name not in keep_names]
        if len(children) < 2:
            return
        bpy.ops.object.select_all(action="DESELECT")
        for c in children:
            c.select_set(True)
        bpy.context.view_layer.objects.active = children[0]
        bpy.ops.object.join()
        children[0].name = out_name

    # Merge static body meshes (preserving BrakeLights and NitroFlames for runtime animation)
    join_group("BodyGroup", {"BrakeLights", "NitroFlame_-1", "NitroFlame_1"}, "BodyMesh")
    # Merge each wheel's tire, rim, spokes, and hub into a single spinning mesh
    for w_name in ("Wheel_FL", "Wheel_FR", "Wheel_RL", "Wheel_RR"):
        join_group(w_name, set(), f"{w_name}_Mesh")
    # Merge each stationary brake disc & caliper
    for m_name in ("Steer_FL", "Steer_FR", "Mount_RL", "Mount_RR"):
        join_group(m_name, set(), f"{m_name}_BrakeMesh")

    out_path = os.path.join(OUT_DIR, filename)
    bpy.ops.export_scene.gltf(
        filepath=out_path,
        export_format="GLB",
        export_yup=True,
        export_apply=True,
        export_materials="EXPORT",
    )
    tri_count = sum(len(o.data.polygons) for o in bpy.data.objects if o.type == "MESH")
    size_kb = os.path.getsize(out_path) / 1024.0
    print(f"Exported {filename}: {tri_count} polys, {size_kb:.1f} KB")


def main():
    # 1. GT3 Racing (Valkyrie GT)
    export_car("apex_gt3.glb", "gt3", (0.04, 0.72, 0.92), (0.95, 0.97, 1.0), (1.0, 0.18, 0.65), (0.25, 0.96, 1.0))
    # 2. Formula 1 (Apex Formula)
    export_car("apex_formula.glb", "formula", (0.86, 0.08, 0.12), (1.0, 0.84, 0.15), (1.0, 0.85, 0.15), (0.25, 0.96, 1.0))
    # 3. Track Hypercar (Neon Interceptor)
    export_car("apex_hyper.glb", "hyper", (0.88, 0.16, 0.76), (0.08, 0.12, 0.20), (0.25, 0.96, 1.0), (1.0, 0.31, 0.85))
    # 4. Endurance Prototype (Titan Prototype)
    export_car("apex_prototype.glb", "prototype", (0.08, 0.82, 0.45), (0.06, 0.10, 0.16), (1.0, 0.50, 0.15), (0.22, 1.0, 0.60))
    # 5. Lambo-inspired Wedge V12 (Diablo V12)
    export_car("apex_bull.glb", "bull", (0.98, 0.42, 0.04), (0.08, 0.09, 0.12), (1.0, 0.85, 0.15), (1.0, 0.55, 0.10))
    # 6. Maserati-inspired Grand Tourer (Trident MC)
    export_car("apex_trident.glb", "trident", (0.08, 0.28, 0.88), (0.92, 0.95, 1.0), (0.25, 0.96, 1.0), (0.25, 0.96, 1.0))
    # 7. Porsche-inspired 911 Turbo (Stuttgart 911)
    export_car("apex_stuttgart.glb", "stuttgart", (0.76, 0.80, 0.86), (0.55, 0.98, 0.12), (0.55, 0.98, 0.12), (0.55, 0.98, 0.12))
    # 8. Supercharged V8 Muscle (Hellfire V8)
    export_car("apex_blower.glb", "blower", (0.07, 0.08, 0.10), (0.92, 0.10, 0.18), (0.95, 0.12, 0.18), (1.0, 0.35, 0.10))


if __name__ == "__main__":
    main()

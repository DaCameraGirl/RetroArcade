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
        bsdf.inputs["Coat Roughness"].default_value = 0.06
    if alpha < 1.0:
        bsdf.inputs["Alpha"].default_value = alpha
        if hasattr(mat, "blend_method"):
            mat.blend_method = "BLEND"
    if emission is not None and "Emission Color" in bsdf.inputs:
        bsdf.inputs["Emission Color"].default_value = (*emission[:3], 1.0)
        bsdf.inputs["Emission Strength"].default_value = emission_strength
    return mat


def create_lofted_mesh(name, sections, mat, subsurf=1, mirror_x=False, close_front=True, close_back=True, smooth=True):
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
        p.use_smooth = smooth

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


def make_box(name, size, loc, mat, rot=(0, 0, 0), bevel=0.0, subsurf=0, smooth=True):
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
        p.use_smooth = smooth
    if bevel > 0:
        b = obj.modifiers.new("Bevel", "BEVEL")
        b.width = bevel
        b.segments = 2
    if subsurf > 0:
        s = obj.modifiers.new("Subsurf", "SUBSURF")
        s.levels = subsurf
        s.render_levels = subsurf
    return obj


def make_cyl(name, r1, r2, depth, loc, mat, rot=(0, 0, 0), segs=16, smooth=True):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=segs, radius1=r1, radius2=r2, depth=depth)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    obj.location = loc
    obj.rotation_euler = rot
    obj.data.materials.append(mat)
    for p in obj.data.polygons:
        p.use_smooth = smooth
    return obj


def make_curved_wing(name, span, chord, thickness, camber, sweep_back, loc, mat, arch_z=0.0, pitch=0.0):
    n_x = 12
    n_prof = 12
    cp, sp = math.cos(pitch), math.sin(pitch)
    sections = []
    for ix in range(n_x + 1):
        u = (ix / n_x) * 2.0 - 1.0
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


def make_wheel_arch_flare(name, side, y_center, z_center, r_arch, x_inner, x_outer, thickness, mat):
    """Sculpted semicircular fender flare framing the wheel well."""
    n_ang = 12
    sections = []
    for i in range(n_ang + 1):
        # Angle from rear-bottom (-15 deg) over top (+195 deg)
        ang = math.radians(-18.0 + (216.0 * i / n_ang))
        ca, sa = math.cos(ang), math.sin(ang)
        r_in = r_arch
        r_out = r_arch + thickness
        y_in = y_center + ca * r_in
        z_in = z_center + sa * r_in
        y_out = y_center + ca * r_out
        z_out = z_center + sa * r_out
        ring = [
            (side * x_inner, y_in, z_in),
            (side * x_outer, y_in, z_in),
            (side * (x_outer + 0.015), y_out, z_out),
            (side * x_inner, y_out, z_out),
        ]
        sections.append(ring)
    return create_lofted_mesh(name, sections, mat, subsurf=1, mirror_x=False, close_front=True, close_back=True)


def build_wheel_assembly(prefix, loc, radius, width, is_front, is_left, mats):
    """Create a realistic tire with shoulder bevel, deep-dish barrel, multi-spoke rim, brake disc, and caliper."""
    steer_empty = bpy.data.objects.new(f"Steer_{prefix}" if is_front else f"Mount_{prefix}", None)
    steer_empty.location = loc
    bpy.context.collection.objects.link(steer_empty)

    spin_empty = bpy.data.objects.new(f"Wheel_{prefix}", None)
    spin_empty.parent = steer_empty
    bpy.context.collection.objects.link(spin_empty)

    bm = bmesh.new()
    n_seg = 28
    hw = width * 0.5
    r_rim = radius * 0.65
    r_outer = radius
    prof = [
        (-hw * 0.70, r_rim),
        (-hw * 0.98, r_rim + (r_outer - r_rim) * 0.42),
        (-hw * 0.95, r_outer * 0.95),
        (-hw * 0.76, r_outer),
        (0.0, r_outer * 1.012),
        (hw * 0.76, r_outer),
        (hw * 0.95, r_outer * 0.95),
        (hw * 0.98, r_rim + (r_outer - r_rim) * 0.42),
        (hw * 0.70, r_rim),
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

    # Recessed dark rim barrel + bright outer lip ring
    rim_obj = make_cyl(f"Rim_{prefix}", r_rim * 0.96, r_rim * 0.96, width * 0.44,
                       (hw * 0.18 if is_left else -hw * 0.18, 0, 0), mats["dark_metal"], rot=(0, math.pi / 2, 0), segs=22)
    rim_obj.parent = spin_empty

    side_x = -hw * 0.72 if is_left else hw * 0.72
    # Outer metallic rim lip ring (torus so 5-Y spokes & caliper remain completely visible)
    bpy.ops.mesh.primitive_torus_add(
        major_radius=r_rim * 0.98, minor_radius=r_rim * 0.06,
        major_segments=24, minor_segments=8,
        location=(side_x * 1.02, 0, 0), rotation=(0, math.pi / 2, 0)
    )
    lip_obj = bpy.context.active_object
    lip_obj.name = f"RimLip_{prefix}"
    lip_obj.data.materials.append(mats["alloy"])
    lip_obj.parent = spin_empty

    # 5-Y-Spoke concave alloy face
    for i in range(5):
        ang = (i / 5.0) * math.pi * 2.0
        for s_off in (-0.18, 0.18):
            sa = ang + s_off * 0.48
            sp = make_box(
                f"Spoke_{prefix}_{i}_{s_off}",
                (width * 0.11, radius * 0.052, r_rim * 0.92),
                (side_x * 0.92, math.sin(ang + s_off * 0.5) * r_rim * 0.48, math.cos(ang + s_off * 0.5) * r_rim * 0.48),
                mats["alloy"],
                rot=(sa, 0, 0),
                bevel=0.004,
            )
            sp.parent = spin_empty

    # Center-lock hub nut
    hub_obj = make_cyl(f"Hub_{prefix}", radius * 0.14, radius * 0.11, width * 0.16,
                       (side_x * 1.12, 0, 0), mats["accent"], rot=(0, math.pi / 2, 0), segs=12)
    hub_obj.parent = spin_empty

    # Stationary drilled brake rotor + caliper
    disc_obj = make_cyl(f"Disc_{prefix}", r_rim * 0.84, r_rim * 0.84, width * 0.10,
                        (side_x * 0.35, 0, 0), mats["disc"], rot=(0, math.pi / 2, 0), segs=20)
    disc_obj.parent = steer_empty

    cal = make_box(
        f"Caliper_{prefix}",
        (width * 0.22, radius * 0.28, radius * 0.22),
        (side_x * 0.35, -radius * 0.26, radius * 0.22),
        mats["caliper"],
        bevel=0.015,
    )
    cal.parent = steer_empty


def add_cockpit_interior(body_root, mats, seat_y=0.02, seat_z=0.34, dash_y=0.58, dash_z=0.58, wheel_y=0.34, wheel_z=0.62, rollcage=True):
    """Build a detailed racing cockpit interior visible through the semi-transparent windows."""
    # Dark interior tub floor & bulkhead
    make_box("CockpitTub", (0.98, 1.25, 0.06), (0, seat_y + 0.12, seat_z - 0.12), mats["carbon"]).parent = body_root
    make_box("CockpitBulkhead", (0.96, 0.08, 0.38), (0, seat_y - 0.45, seat_z + 0.12), mats["carbon"]).parent = body_root

    # Sculpted racing bucket seat (driver side x=0 for center or slight offset; kept centered to match avatar)
    make_box("SeatBase", (0.42, 0.44, 0.08), (0, seat_y + 0.06, seat_z - 0.04), mats["dark_metal"], bevel=0.02).parent = body_root
    make_box("SeatBack", (0.40, 0.10, 0.56), (0, seat_y - 0.14, seat_z + 0.22), mats["dark_metal"], rot=(0.22, 0, 0), bevel=0.025).parent = body_root
    make_box("SeatHeadrest", (0.24, 0.09, 0.18), (0, seat_y - 0.20, seat_z + 0.52), mats["accent"], rot=(0.15, 0, 0), bevel=0.02).parent = body_root
    for side in (-1, 1):
        make_box(f"SeatBolster_{side}", (0.07, 0.36, 0.18), (side * 0.21, seat_y + 0.02, seat_z + 0.05), mats["dark_metal"], rot=(0, 0, side * -0.2), bevel=0.015).parent = body_root

    # Dashboard cowl + glowing telemetry display
    make_box("DashCowl", (0.96, 0.34, 0.16), (0, dash_y, dash_z), mats["carbon"], rot=(-0.18, 0, 0), bevel=0.02).parent = body_root
    make_box("DashScreen", (0.28, 0.03, 0.09), (0, dash_y - 0.14, dash_z + 0.03), mats["headlight"], rot=(-0.35, 0, 0)).parent = body_root

    # Steering column + racing wheel
    make_cyl("SteerCol", 0.028, 0.032, 0.26, (0, (dash_y + wheel_y) * 0.5, (dash_z + wheel_z) * 0.5 - 0.02),
             mats["alloy"], rot=(1.15, 0, 0), segs=10).parent = body_root
    bpy.ops.mesh.primitive_torus_add(major_radius=0.14, minor_radius=0.018, major_segments=18, minor_segments=8, location=(0, wheel_y, wheel_z))
    sw = bpy.context.active_object
    sw.name = "CockpitSteerWheel"
    sw.rotation_euler = (1.18, 0, 0)
    sw.data.materials.append(mats["carbon"])
    sw.parent = body_root

    if rollcage:
        for side in (-1, 1):
            make_cyl(f"RollBar_{side}", 0.020, 0.020, 0.72, (side * 0.42, seat_y - 0.18, seat_z + 0.32),
                     mats["alloy"], rot=(0.45, 0, side * 0.12), segs=8).parent = body_root
        make_cyl("RollCross", 0.020, 0.020, 0.82, (0, seat_y - 0.36, seat_z + 0.54),
                 mats["alloy"], rot=(0, math.pi / 2, 0), segs=8).parent = body_root


def add_common_details(body_root, mats, rear_y, wing_cfg, brake_loc, brake_w, nitro_loc, wing_style="gt"):
    w_span, w_chord, w_z, w_y = wing_cfg
    if wing_style == "ducktail":
        duck = make_curved_wing("RearDucktail", w_span * 0.82, w_chord * 0.9, 0.055, 0.02, 0.06, (0, w_y + 0.12, w_z - 0.18), mats["paint"], arch_z=0.02, pitch=-0.28)
        duck.parent = body_root
    if wing_style != "none":
        w_main = make_curved_wing("RearWing_Main", w_span, w_chord, 0.042, 0.028, 0.04, (0, w_y, w_z), mats["carbon"], arch_z=0.025, pitch=-0.08)
        w_main.parent = body_root
        w_flap = make_curved_wing("RearWing_Flap", w_span * 0.98, w_chord * 0.50, 0.030, 0.02, 0.04, (0, w_y - w_chord * 0.28, w_z + 0.064), mats["accent"], arch_z=0.02, pitch=-0.26)
        w_flap.parent = body_root
        for side in (-1, 1):
            pylon = make_box(f"WingPylon_{side}", (0.036, 0.15, 0.34), (side * 0.28, w_y + 0.06, w_z - 0.15), mats["carbon"], rot=(-0.28, 0, 0), bevel=0.008)
            pylon.parent = body_root
            ep = make_box(f"WingEndplate_{side}", (0.030, w_chord * 1.45, 0.28), (side * (w_span * 0.5 + 0.015), w_y - 0.05, w_z - 0.02), mats["paint"], bevel=0.01)
            ep.parent = body_root

    # Multi-fin rear diffuser
    make_box("DiffuserBase", (1.32, 0.36, 0.045), (0, rear_y + 0.14, 0.09), mats["carbon"], rot=(-0.18, 0, 0), bevel=0.01).parent = body_root
    for fx in (-0.48, -0.24, 0.0, 0.24, 0.48):
        make_box(f"DiffFin_{fx}", (0.024, 0.34, 0.13), (fx, rear_y + 0.08, 0.11), mats["carbon"], bevel=0.004).parent = body_root

    # Brake lights (named BrakeLights so Three.js brightens emissive under braking)
    make_box("BrakeLights", (brake_w, 0.06, 0.052), brake_loc, mats["brake"], bevel=0.012).parent = body_root

    # Dual exhaust tips + Nitro afterburner cones
    nx, ny, nz = nitro_loc
    for side in (-1, 1):
        eo = make_cyl(f"Exhaust_{side}", 0.052, 0.044, 0.18, (side * nx, ny, nz), mats["alloy"], rot=(math.pi / 2, 0, 0), segs=14)
        eo.parent = body_root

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

    def f1_sec(y, w_top, w_bot, z_bot, z_top):
        return [
            (0.0, y, z_bot), (w_bot * 0.7, y, z_bot + 0.02), (w_bot, y, (z_bot + z_top) * 0.45),
            (w_top, y, z_top - 0.04), (0.0, y, z_top), (-w_top, y, z_top - 0.04),
            (-w_bot, y, (z_bot + z_top) * 0.45), (-w_bot * 0.7, y, z_bot + 0.02),
        ]

    hull_secs = [
        f1_sec(2.26, 0.10, 0.13, 0.13, 0.21),
        f1_sec(1.78, 0.19, 0.23, 0.14, 0.34),
        f1_sec(1.08, 0.27, 0.31, 0.12, 0.50),
        f1_sec(0.35, 0.30, 0.34, 0.10, 0.56),
        f1_sec(-0.35, 0.28, 0.34, 0.10, 0.62),
        f1_sec(-1.15, 0.21, 0.27, 0.11, 0.58),
        f1_sec(-1.88, 0.13, 0.17, 0.14, 0.42),
    ]
    create_lofted_mesh("F1_Monocoque", hull_secs, mats["paint"], subsurf=2).parent = body

    # Undercut sculpted Coke-bottle sidepods + radiator intake mouths
    pod_secs = [
        [(0.28, 0.80, 0.14), (0.64, 0.74, 0.15), (0.68, 0.72, 0.37), (0.36, 0.76, 0.48), (0.28, 0.80, 0.48)],
        [(0.28, 0.25, 0.12), (0.78, 0.25, 0.14), (0.78, 0.25, 0.39), (0.42, 0.25, 0.46), (0.28, 0.25, 0.46)],
        [(0.26, -0.55, 0.12), (0.66, -0.55, 0.15), (0.64, -0.55, 0.34), (0.34, -0.55, 0.42), (0.26, -0.55, 0.42)],
        [(0.18, -1.35, 0.13), (0.34, -1.35, 0.16), (0.32, -1.35, 0.30), (0.20, -1.35, 0.36), (0.16, -1.35, 0.36)],
    ]
    create_lofted_mesh("F1_Sidepods", pod_secs, mats["paint"], subsurf=2, mirror_x=True).parent = body
    for side in (-1, 1):
        make_box(f"F1_Intake_{side}", (0.32, 0.08, 0.22), (side * 0.49, 0.76, 0.30), mats["carbon"], bevel=0.01).parent = body
        make_box(f"F1_Bargeboard_{side}", (0.03, 0.55, 0.20), (side * 0.76, 0.82, 0.20), mats["carbon"], rot=(0, 0, side * 0.15)).parent = body

    airbox_secs = [
        f1_sec(-0.12, 0.14, 0.18, 0.54, 0.86),
        f1_sec(-0.55, 0.10, 0.16, 0.56, 0.84),
        f1_sec(-1.15, 0.04, 0.10, 0.50, 0.74),
        f1_sec(-1.68, 0.02, 0.06, 0.38, 0.56),
    ]
    create_lofted_mesh("F1_Airbox", airbox_secs, mats["accent"], subsurf=1).parent = body
    make_box("F1_Floor", (1.46, 2.80, 0.035), (0, -0.25, 0.09), mats["carbon"], bevel=0.01).parent = body

    # Curved multi-element front wing
    make_curved_wing("F1_FrontWing_Main", 1.96, 0.42, 0.035, 0.02, 0.12, (0, 2.10, 0.12), mats["carbon"], arch_z=0.015).parent = body
    make_curved_wing("F1_FrontWing_Flap", 1.92, 0.22, 0.025, 0.015, 0.10, (0, 1.94, 0.17), mats["accent"], arch_z=0.015).parent = body
    for side in (-1, 1):
        make_box(f"F1_FW_EP_{side}", (0.03, 0.48, 0.20), (side * 0.98, 2.02, 0.19), mats["paint"], bevel=0.008).parent = body

    # Cockpit halo + helmet + mirrors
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
    make_box("F1_Visor", (0.20, 0.10, 0.05), (0, 0.08, 0.63), mats["glass"], bevel=0.01).parent = body

    for side in (-1, 1):
        make_box(f"F1_Mirror_{side}", (0.14, 0.07, 0.06), (side * 0.44, 0.36, 0.56), mats["paint"], bevel=0.01).parent = body
        for wy in (1.28, -1.22):
            for wz, ang_z in ((0.24, 0.08), (0.40, -0.10)):
                make_box(f"Wishbone_{side}_{wy}_{wz}", (0.58, 0.05, 0.022), (side * 0.54, wy, wz), mats["carbon"], rot=(0, side * ang_z, side * 0.12)).parent = body

    build_wheel_assembly("FL", (-0.88, 1.28, 0.32), 0.32, 0.28, True, True, mats)
    build_wheel_assembly("FR", (0.88, 1.28, 0.32), 0.32, 0.28, True, False, mats)
    build_wheel_assembly("RL", (-0.90, -1.24, 0.34), 0.34, 0.36, False, True, mats)
    build_wheel_assembly("RR", (0.90, -1.24, 0.34), 0.34, 0.36, False, False, mats)

    add_common_details(body, mats, rear_y=-1.92, wing_cfg=(1.74, 0.34, 0.86, -1.84),
                       brake_loc=(0, -1.92, 0.34), brake_w=0.18, nitro_loc=(0.14, -1.94, 0.25))


def build_greenhouse(body_root, mats, cfg):
    """Build a realistic cabin greenhouse with body-colored A/B/C pillars, roof panel, and recessed tinted glass."""
    fy, my, ry = cfg["fy"], cfg["my"], cfg["ry"]
    z_base, z_roof = cfg["z_base"], cfg["z_roof"]
    w_base, w_roof = cfg["w_base"], cfg["w_roof"]

    # Sculpted roof skin
    roof_secs = [
        [(0.0, fy + 0.15, z_roof - 0.02), (w_roof * 0.92, fy + 0.15, z_roof - 0.04), (w_roof * 0.92, fy + 0.15, z_roof - 0.01), (0.0, fy + 0.15, z_roof + 0.01)],
        [(0.0, my, z_roof), (w_roof, my, z_roof - 0.02), (w_roof, my, z_roof + 0.02), (0.0, my, z_roof + 0.04)],
        [(0.0, ry - 0.15, z_roof - 0.08), (w_roof * 0.86, ry - 0.15, z_roof - 0.10), (w_roof * 0.86, ry - 0.15, z_roof - 0.06), (0.0, ry - 0.15, z_roof - 0.04)],
    ]
    create_lofted_mesh("RoofSkin", roof_secs, mats["paint"], subsurf=1, mirror_x=True).parent = body_root

    # Tinted glass windshield, rear glass, and side windows (recessed slightly inside pillars)
    ws_secs = [
        [(0.0, fy + 0.62, z_base + 0.02), (w_base * 0.88, fy + 0.56, z_base + 0.02), (w_base * 0.86, fy + 0.54, z_base + 0.04), (0.0, fy + 0.60, z_base + 0.04)],
        [(0.0, fy + 0.14, z_roof - 0.01), (w_roof * 0.88, fy + 0.14, z_roof - 0.03), (w_roof * 0.86, fy + 0.14, z_roof - 0.01), (0.0, fy + 0.14, z_roof + 0.01)],
    ]
    create_lofted_mesh("WindshieldGlass", ws_secs, mats["glass"], subsurf=1, mirror_x=True).parent = body_root

    rg_secs = [
        [(0.0, ry - 0.14, z_roof - 0.06), (w_roof * 0.82, ry - 0.14, z_roof - 0.08), (w_roof * 0.80, ry - 0.14, z_roof - 0.06), (0.0, ry - 0.14, z_roof - 0.04)],
        [(0.0, ry - 0.68, z_base + 0.02), (w_base * 0.78, ry - 0.62, z_base + 0.02), (w_base * 0.76, ry - 0.60, z_base + 0.04), (0.0, ry - 0.66, z_base + 0.04)],
    ]
    create_lofted_mesh("RearGlass", rg_secs, mats["glass"], subsurf=1, mirror_x=True).parent = body_root

    for side in (-1, 1):
        # Side window pane
        sw_len = (fy + 0.12) - (ry - 0.18)
        sw_mid = ((fy + 0.12) + (ry - 0.18)) * 0.5
        sw_h = (z_roof - z_base) * 0.85
        make_box(f"SideGlass_{side}", (0.03, sw_len, sw_h), (side * (w_base * 0.84), sw_mid, z_base + sw_h * 0.5 + 0.02),
                 mats["glass"], rot=(0, side * -0.30, 0)).parent = body_root

        # Sculpted A-pillar, B-pillar, C-pillar (tucked flush into roof corners)
        a_len = math.hypot(0.42, (z_roof - z_base) * 0.85)
        make_box(f"APillar_{side}", (0.048, a_len, 0.048), (side * ((w_base + w_roof) * 0.43), fy + 0.34, (z_base + z_roof) * 0.48),
                 mats["paint"], rot=(-0.66, side * -0.22, 0), bevel=0.01).parent = body_root
        make_box(f"BPillar_{side}", (0.040, 0.07, (z_roof - z_base) * 0.88), (side * ((w_base + w_roof) * 0.45), my - 0.05, (z_base + z_roof) * 0.48),
                 mats["carbon"], rot=(0, side * -0.26, 0), bevel=0.008).parent = body_root
        c_len = math.hypot(0.48, (z_roof - z_base) * 0.85)
        make_box(f"CPillar_{side}", (0.055, c_len, 0.060), (side * ((w_base + w_roof) * 0.42), ry - 0.38, (z_base + z_roof) * 0.46),
                 mats["paint"], rot=(0.58, side * -0.24, 0), bevel=0.012).parent = body_root

        # Aerodynamic side mirror
        make_box(f"MirrorStalk_{side}", (0.12, 0.04, 0.03), (side * (w_base * 0.96), fy + 0.25, z_base + 0.05), mats["carbon"], rot=(0, 0, side * 0.25)).parent = body_root
        make_box(f"MirrorPod_{side}", (0.13, 0.09, 0.075), (side * (w_base * 1.06), fy + 0.22, z_base + 0.08), mats["paint"], bevel=0.02).parent = body_root


def build_closed_body_car(style, mats):
    body = bpy.data.objects.new("BodyGroup", None)
    bpy.context.collection.objects.link(body)

    is_proto = style == "prototype"
    is_gt3 = style == "gt3"
    is_hyper = style == "hyper"
    is_bull = style == "bull"
    is_trident = style == "trident"
    is_stuttgart = style == "stuttgart"
    is_blower = style == "blower"

    # Cross-section helper with wheel-well recess factor (`well` pulls lower-mid X inward so tires sit in true cutouts)
    def half_sec(y, w_bot, w_mid, w_top, z_bot, z_mid, z_top, z_hood=0.0, well=0.0):
        wb = w_bot * (1.0 - well * 0.36)
        wm = w_mid * (1.0 - well * 0.22)
        return [
            (0.0, y, z_bot),
            (wb, y, z_bot + 0.02),
            (wm, y, z_mid),
            (w_top, y, z_top),
            (0.0, y, z_top + z_hood),
        ]

    if is_proto:
        # Titan LMDh: sunken central nose bridge between tall endurance fender pontoons
        secs = [
            half_sec(2.22, 0.84, 0.90, 0.72, 0.09, 0.22, 0.28, -0.06),
            half_sec(1.75, 0.88, 0.94, 0.80, 0.09, 0.36, 0.48, -0.14, well=0.45),
            half_sec(1.30, 0.90, 0.96, 0.82, 0.09, 0.44, 0.56, -0.18, well=1.0),
            half_sec(0.85, 0.88, 0.94, 0.76, 0.09, 0.42, 0.54, -0.08, well=0.45),
            half_sec(0.10, 0.86, 0.92, 0.74, 0.09, 0.40, 0.54, 0.0),
            half_sec(-0.85, 0.90, 0.96, 0.82, 0.09, 0.44, 0.54, 0.0, well=0.55),
            half_sec(-1.30, 0.92, 0.98, 0.84, 0.09, 0.46, 0.54, 0.0, well=1.0),
            half_sec(-1.72, 0.88, 0.94, 0.80, 0.11, 0.42, 0.50, 0.0, well=0.40),
            half_sec(-2.05, 0.82, 0.88, 0.76, 0.15, 0.38, 0.46, 0.0),
        ]
        gh_cfg = {"fy": 0.42, "my": -0.05, "ry": -0.62, "z_base": 0.52, "z_roof": 0.96, "w_base": 0.50, "w_roof": 0.36}
        wheel_z_f, wheel_z_r = 0.32, 0.34
        front_y, rear_y = 1.30, -1.30
        wing_cfg, wing_style = (1.88, 0.34, 0.88, -1.94), "gt"
        head_cfg = ("vertical", 0.74, 2.10, 0.36)
        tail_cfg = ("bar", 0.42)
    elif is_stuttgart:
        # Stuttgart 911: sloped hood between raised rounded front fender pods + iconic curved fastback + wide hips
        secs = [
            half_sec(2.12, 0.82, 0.88, 0.70, 0.09, 0.24, 0.32, -0.04),
            half_sec(1.68, 0.86, 0.94, 0.78, 0.09, 0.42, 0.56, -0.10, well=0.45),
            half_sec(1.24, 0.88, 0.96, 0.82, 0.09, 0.48, 0.62, -0.10, well=1.0),
            half_sec(0.75, 0.86, 0.92, 0.78, 0.09, 0.46, 0.64, -0.04, well=0.40),
            half_sec(0.05, 0.86, 0.92, 0.78, 0.09, 0.46, 0.66, 0.0),
            half_sec(-0.82, 0.94, 1.02, 0.88, 0.09, 0.50, 0.68, 0.0, well=0.55),
            half_sec(-1.26, 0.96, 1.04, 0.90, 0.09, 0.52, 0.68, 0.0, well=1.0),
            half_sec(-1.68, 0.90, 0.98, 0.84, 0.12, 0.48, 0.64, 0.0, well=0.35),
            half_sec(-2.02, 0.82, 0.88, 0.74, 0.16, 0.44, 0.58, 0.0),
        ]
        gh_cfg = {"fy": 0.30, "my": -0.22, "ry": -0.82, "z_base": 0.62, "z_roof": 1.12, "w_base": 0.64, "w_roof": 0.48}
        wheel_z_f, wheel_z_r = 0.32, 0.34
        front_y, rear_y = 1.24, -1.26
        wing_cfg, wing_style = (1.76, 0.30, 0.92, -1.90), "ducktail"
        head_cfg = ("oval", 0.68, 1.98, 0.46)
        tail_cfg = ("bar", 0.48)
    elif is_bull:
        # Diablo V12: sharp angular Italian wedge, ultra-low nose, wide rear haunches
        secs = [
            half_sec(2.26, 0.88, 0.92, 0.74, 0.07, 0.16, 0.22, 0.0),
            half_sec(1.76, 0.90, 0.96, 0.82, 0.07, 0.32, 0.40, 0.0, well=0.45),
            half_sec(1.28, 0.92, 0.98, 0.84, 0.07, 0.40, 0.48, 0.0, well=1.0),
            half_sec(0.75, 0.90, 0.94, 0.78, 0.07, 0.40, 0.52, 0.0, well=0.40),
            half_sec(-0.10, 0.92, 0.96, 0.80, 0.07, 0.42, 0.56, 0.0),
            half_sec(-0.85, 0.96, 1.04, 0.88, 0.08, 0.48, 0.62, 0.0, well=0.55),
            half_sec(-1.28, 0.96, 1.04, 0.90, 0.08, 0.50, 0.62, 0.0, well=1.0),
            half_sec(-1.72, 0.92, 1.00, 0.86, 0.10, 0.46, 0.58, 0.0, well=0.35),
            half_sec(-2.08, 0.86, 0.92, 0.78, 0.14, 0.42, 0.54, 0.0),
        ]
        gh_cfg = {"fy": 0.45, "my": -0.10, "ry": -0.72, "z_base": 0.52, "z_roof": 0.94, "w_base": 0.58, "w_roof": 0.42}
        wheel_z_f, wheel_z_r = 0.32, 0.34
        front_y, rear_y = 1.28, -1.28
        wing_cfg, wing_style = (1.84, 0.32, 0.86, -1.94), "gt"
        head_cfg = ("blade", 0.70, 2.12, 0.28)
        tail_cfg = ("split", 0.44)
    elif is_blower:
        # Hellfire V8: tall chiseled muscle hood, flat roof/C-pillars, wide rear drag stance
        secs = [
            half_sec(2.16, 0.88, 0.94, 0.82, 0.10, 0.34, 0.46, 0.03),
            half_sec(1.70, 0.90, 0.96, 0.84, 0.10, 0.46, 0.60, 0.04, well=0.45),
            half_sec(1.28, 0.92, 0.98, 0.86, 0.10, 0.52, 0.66, 0.04, well=1.0),
            half_sec(0.75, 0.90, 0.94, 0.84, 0.10, 0.50, 0.68, 0.03, well=0.40),
            half_sec(-0.10, 0.90, 0.94, 0.84, 0.10, 0.50, 0.70, 0.0),
            half_sec(-0.82, 0.94, 1.00, 0.88, 0.10, 0.54, 0.72, 0.0, well=0.55),
            half_sec(-1.26, 0.94, 1.02, 0.88, 0.11, 0.54, 0.72, 0.0, well=1.0),
            half_sec(-1.70, 0.90, 0.96, 0.84, 0.14, 0.52, 0.68, 0.0, well=0.35),
            half_sec(-2.04, 0.86, 0.92, 0.80, 0.18, 0.48, 0.64, 0.0),
        ]
        gh_cfg = {"fy": 0.18, "my": -0.30, "ry": -0.82, "z_base": 0.68, "z_roof": 1.15, "w_base": 0.66, "w_roof": 0.52}
        wheel_z_f, wheel_z_r = 0.32, 0.36
        front_y, rear_y = 1.28, -1.26
        wing_cfg, wing_style = (1.76, 0.30, 0.90, -1.92), "ducktail"
        head_cfg = ("quad_round", 0.66, 2.12, 0.38)
        tail_cfg = ("split", 0.50)
    elif is_hyper or is_trident:
        # Hypercar / Trident MC: cab-forward teardrop, sculpted waist, twin buttresses (hyper) or sleek GT (trident)
        secs = [
            half_sec(2.22, 0.84, 0.90, 0.70, 0.08, 0.22, 0.30, 0.0),
            half_sec(1.72, 0.88, 0.96, 0.78, 0.08, 0.38, 0.48, 0.02, well=0.45),
            half_sec(1.28, 0.90, 0.98, 0.82, 0.08, 0.44, 0.54, 0.02, well=1.0),
            half_sec(0.75, 0.86, 0.90, 0.74, 0.08, 0.40, 0.54, 0.02, well=0.40),
            half_sec(-0.10, 0.86, 0.90, 0.74, 0.08, 0.40, 0.56, 0.0),
            half_sec(-0.85, 0.92, 1.00, 0.86, 0.08, 0.48, 0.62, 0.0, well=0.55),
            half_sec(-1.28, 0.94, 1.02, 0.86, 0.08, 0.50, 0.62, 0.0, well=1.0),
            half_sec(-1.72, 0.88, 0.96, 0.80, 0.11, 0.46, 0.58, 0.0, well=0.35),
            half_sec(-2.06, 0.84, 0.90, 0.74, 0.14, 0.40, 0.52, 0.0),
        ]
        gh_cfg = {"fy": 0.42, "my": -0.14, "ry": -0.74, "z_base": 0.54, "z_roof": 1.02, "w_base": 0.58, "w_roof": 0.42}
        wheel_z_f, wheel_z_r = 0.32, 0.34
        front_y, rear_y = 1.28, -1.28
        wing_cfg, wing_style = (1.84, 0.32, 0.88, -1.92), "gt"
        head_cfg = ("blade", 0.66, 2.08, 0.32) if is_hyper else ("oval", 0.66, 2.06, 0.36)
        tail_cfg = ("bar", 0.44)
    else:
        # Valkyrie GT3 RS: muscular widebody coupe, long hood, aggressive aero
        secs = [
            half_sec(2.16, 0.86, 0.92, 0.74, 0.09, 0.26, 0.36, 0.02),
            half_sec(1.70, 0.90, 0.96, 0.82, 0.09, 0.42, 0.54, 0.04, well=0.45),
            half_sec(1.28, 0.92, 0.98, 0.84, 0.09, 0.48, 0.60, 0.04, well=1.0),
            half_sec(0.75, 0.88, 0.94, 0.80, 0.09, 0.46, 0.64, 0.02, well=0.40),
            half_sec(-0.10, 0.88, 0.94, 0.80, 0.09, 0.46, 0.66, 0.0),
            half_sec(-0.85, 0.92, 1.00, 0.86, 0.09, 0.50, 0.66, 0.0, well=0.55),
            half_sec(-1.28, 0.94, 1.02, 0.86, 0.09, 0.52, 0.66, 0.0, well=1.0),
            half_sec(-1.72, 0.90, 0.96, 0.82, 0.12, 0.48, 0.62, 0.0, well=0.35),
            half_sec(-2.04, 0.84, 0.90, 0.76, 0.16, 0.44, 0.58, 0.0),
        ]
        gh_cfg = {"fy": 0.28, "my": -0.24, "ry": -0.82, "z_base": 0.64, "z_roof": 1.12, "w_base": 0.64, "w_roof": 0.48}
        wheel_z_f, wheel_z_r = 0.32, 0.33
        front_y, rear_y = 1.28, -1.28
        wing_cfg, wing_style = (1.86, 0.34, 0.96, -1.92), "gt"
        head_cfg = ("blade", 0.68, 2.04, 0.38)
        tail_cfg = ("split", 0.46)

    create_lofted_mesh(f"{style}_Body", secs, mats["paint"], subsurf=1, mirror_x=True).parent = body

    # Sculpted fender wheel arch flares around all 4 wheels
    for side in (-1, 1):
        make_wheel_arch_flare(f"ArchF_{side}", side, front_y, wheel_z_f, wheel_z_f + 0.06, 0.74, 0.97, 0.065, mats["paint"]).parent = body
        make_wheel_arch_flare(f"ArchR_{side}", side, rear_y, wheel_z_r, wheel_z_r + 0.06, 0.76, 1.01, 0.070, mats["paint"]).parent = body

    # Greenhouse + detailed interior cockpit
    build_greenhouse(body, mats, gh_cfg)
    add_cockpit_interior(body, mats, seat_y=gh_cfg["my"], seat_z=gh_cfg["z_base"] - 0.14,
                         dash_y=gh_cfg["fy"] + 0.22, dash_z=gh_cfg["z_base"] + 0.02,
                         wheel_y=gh_cfg["fy"] - 0.02, wheel_z=gh_cfg["z_base"] + 0.06,
                         rollcage=not is_blower)

    # Recessed front grille mouth + aero slats + brake cooling ducts
    grille_z = 0.26 if is_blower else 0.18
    grille_h = 0.18 if is_blower else 0.12
    grille_y = 2.15 if is_blower else 2.18
    make_box("FrontGrille", (1.06, 0.08, grille_h), (0, grille_y, grille_z), mats["carbon"], bevel=0.015).parent = body
    if is_trident:
        make_box("TridentBar", (0.86, 0.04, 0.03), (0, grille_y + 0.04, grille_z), mats["alloy"]).parent = body
    for side in (-1, 1):
        make_box(f"BrakeDuct_{side}", (0.26, 0.08, 0.11), (side * 0.66, grille_y - 0.06, grille_z), mats["carbon"], rot=(0, 0, side * 0.22), bevel=0.01).parent = body
        # Side intake scoop behind door
        make_box(f"SideScoop_{side}", (0.08, 0.44, 0.20), (side * 0.90, -0.58, 0.34), mats["carbon"], rot=(0, 0, side * -0.08), bevel=0.015).parent = body
        # Side skirt aero blade & front canard
        make_box(f"Skirt_{side}", (0.14, 1.72, 0.05), (side * 0.91, 0.0, 0.09), mats["carbon"], bevel=0.01).parent = body
        make_box(f"Canard_{side}", (0.14, 0.22, 0.024), (side * 0.95, 1.88, 0.22), mats["carbon"], rot=(0.22, side * 0.25, 0)).parent = body

    # Carbon front splitter
    make_curved_wing(f"{style}_Splitter", 1.88, 0.38, 0.035, 0.01, 0.10, (0, 2.08, 0.09), mats["carbon"], arch_z=0.0).parent = body

    # Hood vents / center accent
    if is_gt3 or is_proto:
        make_box("HoodVent", (0.44, 0.38, 0.04), (0, 1.48, 0.56 if is_gt3 else 0.40), mats["carbon"], rot=(-0.18, 0, 0), bevel=0.01).parent = body
    if is_gt3 or is_trident or is_stuttgart:
        make_box("CenterStripe", (0.22, 1.55, 0.022), (0, 1.25, 0.56), mats["accent"], rot=(-0.12, 0, 0), bevel=0.006).parent = body

    # Distinct Headlight Assemblies (recessed dark housing + glowing LED signature)
    h_kind, hx, hy, hz = head_cfg
    for side in (-1, 1):
        make_box(f"HLHousing_{side}", (0.26, 0.18, 0.09), (side * hx, hy - 0.02, hz), mats["dark_metal"], rot=(0.15, 0, side * 0.20), bevel=0.015).parent = body
        if h_kind == "oval":
            make_cyl(f"HL_{side}", 0.09, 0.09, 0.05, (side * hx, hy + 0.02, hz + 0.01), mats["headlight"], rot=(1.1, 0, 0), segs=14).parent = body
        elif h_kind == "quad_round":
            for ox in (-0.06, 0.06):
                make_cyl(f"HL_{side}_{ox}", 0.052, 0.052, 0.06, (side * hx + ox, hy + 0.02, hz), mats["headlight"], rot=(math.pi / 2, 0, 0), segs=12).parent = body
        elif h_kind == "vertical":
            make_box(f"HL_{side}", (0.06, 0.18, 0.14), (side * hx, hy, hz + 0.03), mats["headlight"], rot=(-0.25, 0, side * 0.12), bevel=0.01).parent = body
        else:
            make_box(f"HL_{side}", (0.22, 0.14, 0.036), (side * hx, hy + 0.02, hz), mats["headlight"], rot=(0.18, 0, side * 0.22), bevel=0.01).parent = body

    # Model-specific signature aero & engine hardware
    if is_proto:
        make_box("Proto_SharkFin", (0.04, 1.15, 0.34), (0, -1.18, 0.80), mats["accent"], rot=(-0.18, 0, 0), bevel=0.01).parent = body
    elif is_hyper or is_trident:
        for side in (-1, 1):
            make_box(f"Hyper_Buttress_{side}", (0.09, 0.92, 0.20), (side * 0.52, -0.92, 0.72), mats["paint"], rot=(-0.25, 0, side * -0.18), bevel=0.02).parent = body
    elif is_blower:
        make_box("BlowerBlock", (0.42, 0.56, 0.24), (0, 1.05, 0.76), mats["alloy"], bevel=0.02).parent = body
        make_box("BlowerScoop", (0.36, 0.44, 0.14), (0, 1.10, 0.92), mats["caliper"], bevel=0.02).parent = body
        for bx in (-0.11, 0, 0.11):
            make_cyl(f"BlowerIntake_{bx}", 0.045, 0.045, 0.06, (bx, 1.34, 0.92), mats["dark_metal"], rot=(math.pi / 2, 0, 0), segs=12).parent = body
        for side in (-1, 1):
            make_cyl(f"SidePipe_{side}", 0.048, 0.048, 1.25, (side * 0.96, -0.15, 0.14), mats["alloy"], rot=(math.pi / 2, 0, 0), segs=12).parent = body

    if is_bull or is_hyper or is_trident:
        for sx in (-0.16, 0.16):
            make_box(f"V12Bank_{sx}", (0.13, 0.62, 0.09), (sx, -1.05, 0.64), mats["caliper"], rot=(0, sx * 0.25, 0), bevel=0.01).parent = body

    # Wheels seated cleanly inside wheel wells
    build_wheel_assembly("FL", (-0.86, front_y, wheel_z_f), wheel_z_f, 0.26, True, True, mats)
    build_wheel_assembly("FR", (0.86, front_y, wheel_z_f), wheel_z_f, 0.26, True, False, mats)
    build_wheel_assembly("RL", (-0.88, rear_y, wheel_z_r), wheel_z_r, 0.32, False, True, mats)
    build_wheel_assembly("RR", (0.88, rear_y, wheel_z_r), wheel_z_r, 0.32, False, False, mats)

    t_kind, tz = tail_cfg
    add_common_details(
        body, mats, rear_y=-2.05, wing_cfg=wing_cfg,
        brake_loc=(0, -2.06, tz),
        brake_w=1.34 if t_kind == "bar" else 1.10,
        nitro_loc=(0.24, -2.06, 0.24),
        wing_style=wing_style,
    )


def export_car(filename, style, paint_rgb, accent_rgb, caliper_rgb, flame_rgb):
    clear_scene()
    mats = {
        "paint": make_pbr_mat("Paint", paint_rgb, metallic=0.72, roughness=0.18, clearcoat=1.0),
        "accent": make_pbr_mat("Accent", accent_rgb, metallic=0.55, roughness=0.22, clearcoat=0.8),
        "carbon": make_pbr_mat("Carbon", (0.04, 0.05, 0.07), metallic=0.25, roughness=0.42),
        "glass": make_pbr_mat("Glass", (0.03, 0.07, 0.12), metallic=0.15, roughness=0.05, clearcoat=1.0, alpha=0.46),
        "rubber": make_pbr_mat("Rubber", (0.03, 0.03, 0.035), metallic=0.02, roughness=0.86),
        "dark_metal": make_pbr_mat("DarkMetal", (0.08, 0.10, 0.13), metallic=0.75, roughness=0.35),
        "alloy": make_pbr_mat("Alloy", (0.84, 0.87, 0.92), metallic=0.92, roughness=0.16),
        "disc": make_pbr_mat("Disc", (0.48, 0.52, 0.56), metallic=0.85, roughness=0.34),
        "caliper": make_pbr_mat("Caliper", caliper_rgb, metallic=0.45, roughness=0.32),
        "headlight": make_pbr_mat("Headlight", (0.92, 0.98, 1.0), emission=(0.90, 0.97, 1.0), emission_strength=3.2),
        "brake": make_pbr_mat("BrakeLight", (0.78, 0.02, 0.02), emission=(0.95, 0.02, 0.02), emission_strength=1.4),
        "flame": make_pbr_mat("NitroFlame", flame_rgb, alpha=0.88, emission=flame_rgb, emission_strength=4.0),
    }

    if style == "formula":
        build_formula_car(mats)
    else:
        build_closed_body_car(style, mats)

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

    join_group("BodyGroup", {"BrakeLights", "NitroFlame_-1", "NitroFlame_1"}, "BodyMesh")
    for w_name in ("Wheel_FL", "Wheel_FR", "Wheel_RL", "Wheel_RR"):
        join_group(w_name, set(), f"{w_name}_Mesh")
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
    export_car("apex_gt3.glb", "gt3", (0.04, 0.72, 0.92), (0.95, 0.97, 1.0), (1.0, 0.18, 0.65), (0.25, 0.96, 1.0))
    export_car("apex_formula.glb", "formula", (0.86, 0.08, 0.12), (1.0, 0.84, 0.15), (1.0, 0.85, 0.15), (0.25, 0.96, 1.0))
    export_car("apex_hyper.glb", "hyper", (0.88, 0.16, 0.76), (0.08, 0.12, 0.20), (0.25, 0.96, 1.0), (1.0, 0.31, 0.85))
    export_car("apex_prototype.glb", "prototype", (0.08, 0.82, 0.45), (0.06, 0.10, 0.16), (1.0, 0.50, 0.15), (0.22, 1.0, 0.60))
    export_car("apex_bull.glb", "bull", (0.98, 0.42, 0.04), (0.08, 0.09, 0.12), (1.0, 0.85, 0.15), (1.0, 0.55, 0.10))
    export_car("apex_trident.glb", "trident", (0.08, 0.28, 0.88), (0.92, 0.95, 1.0), (0.25, 0.96, 1.0), (0.25, 0.96, 1.0))
    export_car("apex_stuttgart.glb", "stuttgart", (0.76, 0.80, 0.86), (0.55, 0.98, 0.12), (0.55, 0.98, 0.12), (0.55, 0.98, 0.12))
    export_car("apex_blower.glb", "blower", (0.07, 0.08, 0.10), (0.92, 0.10, 0.18), (0.95, 0.12, 0.18), (1.0, 0.35, 0.10))


if __name__ == "__main__":
    main()

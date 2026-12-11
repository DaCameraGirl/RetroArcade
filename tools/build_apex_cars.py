import math
import os
import bpy
import bmesh
from mathutils import Vector, Matrix

OUT_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "arcade", "assets", "models"))
SOURCE_DIR = os.environ.get("ARCADE_APEX_BLEND_SOURCE")
os.makedirs(OUT_DIR, exist_ok=True)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def smoothstep(edge0, edge1, x):
    if edge1 == edge0:
        return 0.0
    t = max(0.0, min(1.0, (x - edge0) / (edge1 - edge0)))
    return t * t * (3.0 - 2.0 * t)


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
        bsdf.inputs["Coat Roughness"].default_value = 0.04
    if alpha < 1.0:
        bsdf.inputs["Alpha"].default_value = alpha
        if hasattr(mat, "blend_method"):
            mat.blend_method = "BLEND"
    if emission is not None and "Emission Color" in bsdf.inputs:
        bsdf.inputs["Emission Color"].default_value = (*emission[:3], 1.0)
        bsdf.inputs["Emission Strength"].default_value = emission_strength
    return mat


def link_obj(obj, parent=None):
    bpy.context.collection.objects.link(obj)
    if parent is not None:
        obj.parent = parent
    return obj


def make_lofted_mesh(name, sections, mat, subsurf=1, mirror_x=False, close_front=True,
                     close_back=True, smooth=True, parent=None, open_profile=False):
    bm = bmesh.new()
    rings = []
    for sec in sections:
        rings.append([bm.verts.new(pt) for pt in sec])
    n_pts = len(rings[0])
    for r in range(len(rings) - 1):
        r0, r1 = rings[r], rings[r + 1]
        for i in range(n_pts - 1 if open_profile else n_pts):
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
    link_obj(obj, parent)
    obj.data.materials.append(mat)
    for p in obj.data.polygons:
        p.use_smooth = smooth

    if mirror_x:
        m = obj.modifiers.new("Mirror", "MIRROR")
        m.use_axis = (True, False, False)
        m.use_clip = True
        m.merge_threshold = 0.002
    if subsurf > 0:
        s = obj.modifiers.new("Subsurf", "SUBSURF")
        s.levels = subsurf
        s.render_levels = subsurf
    return obj


def make_box(name, size, loc, mat, rot=(0, 0, 0), bevel=0.0, subsurf=0, smooth=True, parent=None):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=size, verts=bm.verts)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    link_obj(obj, parent)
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


def make_cyl(name, r1, r2, depth, loc, mat, rot=(0, 0, 0), segs=16, smooth=True, parent=None):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=segs, radius1=r1, radius2=r2, depth=depth)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    link_obj(obj, parent)
    obj.location = loc
    obj.rotation_euler = rot
    obj.data.materials.append(mat)
    for p in obj.data.polygons:
        p.use_smooth = smooth
    return obj


def make_airfoil_wing(name, span, chord, thickness, camber, sweep_back, loc, mat, arch_z=0.0, pitch=0.0, parent=None):
    n_x = 14
    n_prof = 12
    cp, sp = math.cos(pitch), math.sin(pitch)
    sections = []
    for ix in range(n_x + 1):
        u = (ix / n_x) * 2.0 - 1.0
        x = u * (span * 0.5)
        y_off = abs(u) * sweep_back
        z_off = (1.0 - u * u) * arch_z
        sec = []
        for ip in range(n_prof):
            ang = (ip / n_prof) * math.pi * 2.0
            cy = math.cos(ang) * (chord * 0.5)
            cz = math.sin(ang) * (thickness * 0.5) + camber * (1.0 - (math.cos(ang)) ** 2)
            # Taper trailing edge for realistic airfoil cross-section
            if cy < 0:
                cz *= 0.45 + 0.55 * (1.0 + cy / (chord * 0.5))
            ry = cy * cp - cz * sp
            rz = cy * sp + cz * cp
            sec.append((x, loc[1] + ry - y_off, loc[2] + rz + z_off))
        sections.append(sec)
    return make_lofted_mesh(name, sections, mat, subsurf=1, mirror_x=False, close_front=True, close_back=True, parent=parent)


def make_sculpted_endplate(name, side, x_pos, y_center, z_center, chord, height, mat, parent=None):
    """Tapered aerodynamic GT3 wing endplate instead of a flat rectangular slab."""
    hc = chord * 0.58
    hh = height * 0.52
    t = 0.014
    pts_outer = [
        (x_pos + side * t, y_center + hc * 0.85, z_center + hh * 0.72),
        (x_pos + side * t, y_center - hc * 0.95, z_center + hh * 0.92),
        (x_pos + side * t, y_center - hc * 1.05, z_center - hh * 0.55),
        (x_pos + side * t, y_center - hc * 0.15, z_center - hh * 1.05),
        (x_pos + side * t, y_center + hc * 0.65, z_center - hh * 0.45),
    ]
    pts_inner = [(x_pos - side * t, y, z) for (_, y, z) in pts_outer]
    return make_lofted_mesh(name, [pts_inner, pts_outer], mat, subsurf=1, close_front=True, close_back=True, parent=parent)


def build_wheel_assembly(prefix, loc, radius, width, is_front, is_left, mats):
    steer_empty = bpy.data.objects.new(f"Steer_{prefix}" if is_front else f"Mount_{prefix}", None)
    steer_empty.location = loc
    link_obj(steer_empty)

    spin_empty = bpy.data.objects.new(f"Wheel_{prefix}", None)
    link_obj(spin_empty, steer_empty)

    side = -1.0 if is_left else 1.0
    hw = width * 0.5
    rim_r = radius * 0.64

    # Revolved racing slick tire with realistic curved shoulder & sidewall
    tire_prof = [
        (rim_r * 0.94, -hw * 0.84),
        (rim_r * 1.02, -hw * 0.96),
        (radius * 0.88, -hw * 1.03),
        (radius * 0.97, -hw * 0.92),
        (radius, -hw * 0.72),
        (radius, 0.0),
        (radius, hw * 0.72),
        (radius * 0.97, hw * 0.92),
        (radius * 0.88, hw * 1.03),
        (rim_r * 1.02, hw * 0.96),
        (rim_r * 0.94, hw * 0.84),
    ]
    n_ang = 28
    rings = []
    for ia in range(n_ang):
        ang = (ia / n_ang) * math.pi * 2.0
        ca, sa = math.cos(ang), math.sin(ang)
        rings.append([(x_off, ca * r_pt, sa * r_pt) for (r_pt, x_off) in tire_prof])
    rings.append(rings[0])
    make_lofted_mesh(f"Tire_{prefix}", rings, mats["tire"], subsurf=0, close_front=False, close_back=False, parent=spin_empty)

    # Forged alloy rim barrel & dish
    barrel_prof = [
        (rim_r * 0.95, -hw * 0.82),
        (rim_r * 0.95, hw * 0.82),
        (rim_r * 0.87, hw * 0.82),
        (rim_r * 0.87, -hw * 0.82),
    ]
    b_rings = []
    for ia in range(24):
        ang = (ia / 24) * math.pi * 2.0
        ca, sa = math.cos(ang), math.sin(ang)
        b_rings.append([(x_off, ca * r_pt, sa * r_pt) for (r_pt, x_off) in barrel_prof])
    b_rings.append(b_rings[0])
    make_lofted_mesh(f"RimBarrel_{prefix}", b_rings, mats["alloy"], subsurf=0, close_front=False, close_back=False, parent=spin_empty)

    # Y-spoke forged rim (5 pairs of angled spokes + centerlock hub)
    spoke_len = rim_r * 0.76
    spoke_x = side * hw * 0.66
    for i in range(5):
        base_a = (i / 5.0) * math.pi * 2.0
        for s_off in (-0.17, 0.17):
            ang = base_a + s_off * 0.55
            cy = math.cos(ang) * (spoke_len * 0.56)
            cz = math.sin(ang) * (spoke_len * 0.56)
            make_box(f"Spoke_{prefix}_{i}_{s_off}", (0.022, 0.026, spoke_len),
                     (spoke_x, cy, cz), mats["alloy"], rot=(ang + math.pi / 2, 0, 0), bevel=0.004, parent=spin_empty)

    make_cyl(f"Hub_{prefix}", rim_r * 0.24, rim_r * 0.19, 0.055,
             (side * hw * 0.64, 0, 0), mats["alloy"], rot=(0, math.pi / 2, 0), segs=12, parent=spin_empty)
    make_cyl(f"CenterLock_{prefix}", rim_r * 0.11, rim_r * 0.08, 0.075,
             (side * hw * 0.71, 0, 0), mats["caliper"], rot=(0, math.pi / 2, 0), segs=8, parent=spin_empty)

    # Non-spinning drilled brake disc + 6-piston caliper + suspension wishbone
    make_cyl(f"Disc_{prefix}", rim_r * 0.75, rim_r * 0.75, 0.026,
             (side * hw * 0.16, 0, 0), mats["disc"], rot=(0, math.pi / 2, 0), segs=20, parent=steer_empty)
    make_box(f"Caliper_{prefix}", (0.068, 0.125, 0.18),
             (side * hw * 0.18, -rim_r * 0.52, rim_r * 0.26), mats["caliper"], rot=(0.45, 0, 0), bevel=0.014, parent=steer_empty)
    # Suspension arm
    make_cyl(f"Wishbone_{prefix}", 0.018, 0.018, 0.36,
             (-side * 0.18, 0, -0.02), mats["dark_metal"], rot=(0, math.pi / 2, 0), segs=8, parent=steer_empty)


def add_cockpit_interior(body_root, mats, seat_y=0.02, seat_z=0.30, dash_y=0.58, dash_z=0.56, wheel_y=0.35, wheel_z=0.58, rollcage=True):
    make_box("CockpitFloor", (0.96, 1.35, 0.05), (0, seat_y + 0.12, seat_z - 0.10), mats["carbon"], parent=body_root)
    make_box("CockpitBulkhead", (0.94, 0.08, 0.40), (0, seat_y - 0.45, seat_z + 0.14), mats["carbon"], parent=body_root)

    # Racing bucket seat
    make_box("SeatBase", (0.40, 0.44, 0.07), (0, seat_y + 0.05, seat_z - 0.02), mats["dark_metal"], bevel=0.02, parent=body_root)
    make_box("SeatBack", (0.38, 0.09, 0.54), (0, seat_y - 0.15, seat_z + 0.22), mats["dark_metal"], rot=(0.24, 0, 0), bevel=0.02, parent=body_root)
    make_box("SeatHeadrest", (0.22, 0.08, 0.17), (0, seat_y - 0.22, seat_z + 0.50), mats["accent"], rot=(0.15, 0, 0), bevel=0.02, parent=body_root)
    for side in (-1, 1):
        make_box(f"SeatBolster_{side}", (0.065, 0.34, 0.17), (side * 0.20, seat_y + 0.02, seat_z + 0.05),
                 mats["dark_metal"], rot=(0, 0, side * -0.2), bevel=0.015, parent=body_root)

    # Carbon dash + telemetry display
    make_box("DashCowl", (0.92, 0.32, 0.14), (0, dash_y, dash_z), mats["carbon"], rot=(-0.18, 0, 0), bevel=0.02, parent=body_root)
    make_box("DashScreen", (0.26, 0.03, 0.085), (0, dash_y - 0.13, dash_z + 0.03), mats["headlight"], rot=(-0.35, 0, 0), parent=body_root)

    # Steering column + GT wheel
    make_cyl("SteerCol", 0.026, 0.030, 0.26, (0, (dash_y + wheel_y) * 0.5, (dash_z + wheel_z) * 0.5 - 0.02),
             mats["alloy"], rot=(1.15, 0, 0), segs=10, parent=body_root)
    bpy.ops.mesh.primitive_torus_add(major_radius=0.135, minor_radius=0.017, major_segments=18, minor_segments=8, location=(0, wheel_y, wheel_z))
    sw = bpy.context.active_object
    sw.name = "CockpitSteerWheel"
    sw.rotation_euler = (1.18, 0, 0)
    sw.data.materials.append(mats["carbon"])
    sw.parent = body_root

    if rollcage:
        for side in (-1, 1):
            make_cyl(f"RollBar_{side}", 0.018, 0.018, 0.70, (side * 0.40, seat_y - 0.18, seat_z + 0.30),
                     mats["alloy"], rot=(0.45, 0, side * 0.12), segs=8, parent=body_root)
        make_cyl("RollCross", 0.018, 0.018, 0.78, (0, seat_y - 0.36, seat_z + 0.52),
                 mats["alloy"], rot=(0, math.pi / 2, 0), segs=8, parent=body_root)


def add_common_rear_aero(body_root, mats, rear_y, wing_cfg, brake_loc, brake_w, nitro_loc,
                         wing_style="gt", diffuser_w=1.34, tail_shape=None):
    w_span, w_chord, w_z, w_y = wing_cfg
    if wing_style == "ducktail":
        make_airfoil_wing("RearDucktail", w_span * 0.80, w_chord * 0.85, 0.05, 0.02, 0.06,
                          (0, w_y + 0.14, w_z - 0.19), mats["paint"], arch_z=0.02, pitch=-0.28, parent=body_root)
    if wing_style not in ("none", "ducktail"):
        make_airfoil_wing("RearWing_Main", w_span, w_chord, 0.038, 0.026, 0.045,
                          (0, w_y, w_z), mats["carbon"], arch_z=0.025, pitch=-0.08, parent=body_root)
        make_airfoil_wing("RearWing_Flap", w_span * 0.98, w_chord * 0.46, 0.026, 0.018, 0.045,
                          (0, w_y - w_chord * 0.27, w_z + 0.058), mats["accent"], arch_z=0.02, pitch=-0.25, parent=body_root)
        for side in (-1, 1):
            # Increasing chord at the bonded deck foot distributes the wing load.
            pylon = []
            for dz, fore, chord, thickness in ((-.37, .22, .21, .054), (-.26, .18, .16, .039),
                                               (-.10, .10, .095, .030), (.015, .045, .074, .035)):
                center = side * (.34 - .04 * (dz + .37) / .385)
                pylon.append([(center + sx * thickness / 2, w_y + fore + sy * chord / 2, w_z + dz)
                              for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1))])
            make_lofted_mesh(f"WingPylon_{side}", pylon, mats["carbon"], subsurf=1, parent=body_root)
            make_sculpted_endplate(f"WingEndplate_{side}", side, side * (w_span * 0.5 + 0.012),
                                   w_y - 0.04, w_z - 0.01, w_chord, 0.24, mats["paint"], parent=body_root)

    # Expanding diffuser with a raised trailing edge and recessed strakes.
    ctr = diffuser_w * 0.5
    ramp = [(rear_y + 0.41, 0.67, 0.082), (rear_y + 0.25, 0.80, 0.090),
            (rear_y + 0.095, 0.92, 0.13), (rear_y, 1.0, 0.176)]
    vertices = []
    faces = []
    for section, (y, taper, z) in enumerate(ramp):
        for sx, sz in ((-1, 0), (1, 0), (1, 1), (-1, 1)):
            vertices.append((sx * ctr * taper, y, z + sz * .028))
        if section:
            base = section * 4
            for i in range(4):
                j = (i + 1) % 4
                faces.append((base - 4 + i, base - 4 + j, base + j, base + i))
    faces.extend(((0, 3, 2, 1), (12, 13, 14, 15)))
    ramp_mesh = bpy.data.meshes.new("Rear diffuser")
    ramp_mesh.from_pydata(vertices, [], faces)
    ramp_mesh.update()
    ramp_panel = bpy.data.objects.new("Rear diffuser", ramp_mesh)
    bpy.context.collection.objects.link(ramp_panel)
    ramp_panel.parent = body_root
    ramp_mesh.materials.append(mats["carbon"])
    for surface in ramp_mesh.polygons:
        surface.use_smooth = True
    for index, spacing in enumerate((-0.80, -0.4, 0.0, 0.4, 0.8)):
        make_box(f"DiffuserStrake_{index}", (.019, .303, .086),
                 (spacing * ctr, rear_y + .153, .125),
                 mats["carbon"], rot=(-.22, 0, -.12 * spacing), bevel=.006, parent=body_root)
    if tail_shape is not None:
        fascia = []
        for y, width, bottom, top in ((rear_y + .104, ctr * .94, .15, .32),
                                      (rear_y + .032, ctr * 1.07, .17, .365),
                                      (rear_y - .018, ctr * 1.04, .18, .344),
                                      (rear_y - .030, ctr * .97, .188, .321)):
            fascia.append([(-width, y + .045, bottom + .03), (-width * .9, y, bottom),
                           (width * .9, y, bottom), (width, y + .045, bottom + .03),
                           (width * .88, y + .048, top - .035), (width * .69, y, top),
                           (-width * .69, y, top), (-width * .88, y + .048, top - .035)])
        make_lofted_mesh("Recessed diffuser fascia", fascia, mats["carbon"], subsurf=1, parent=body_root)

    # Brake lights (named BrakeLights so Three.js brightens emissive under braking)
    if tail_shape is None:
        make_box("BrakeLights", (brake_w, 0.045, 0.044), brake_loc, mats["brake"], bevel=0.012, parent=body_root)
    else:
        _, lens_y, lens_z = brake_loc
        lamp = []
        contour = {
            "gt_bar": ((.13, 0, .026), (.46, .01, .032), (.68, .055, .029), (.77, .076, .034)),
            "hyper_blade": ((.21, .005, .020), (.47, -.012, .030), (.63, .02, .040), (.75, .072, .068)),
            "y_tail": ((.22, -.048, .030), (.55, -.04, .027), (.69, .012, .050), (.81, .083, .032)),
            "quad_tail": ((.20, .01, .048), (.36, .015, .071), (.62, .01, .067), (.75, .043, .036)),
        }[tail_shape]
        for x, height, thickness in contour:
            inset = .02 + x * x * .085
            lamp.append([(x, lens_y + inset + dy, lens_z + height + sz * thickness / 2)
                         for dy, sz in ((0, -1), (.027, -1), (.027, 1), (0, 1))])
        port = make_lofted_mesh("BrakeLights", lamp, mats["brake"], subsurf=1, parent=body_root)
        mirror = port.modifiers.new("Paired rear lamps", "MIRROR")
        mirror.use_axis = (True, False, False)

    # Dual exhausts + Nitro afterburner cones
    nx, ny, nz = nitro_loc
    outlet_length = .16 if tail_shape is None else .116
    tip_y = ny - outlet_length * .5
    for side in (-1, 1):
        make_cyl(f"Exhaust_{side}", .048, .04, outlet_length, (side * nx, ny, nz),
                 mats["alloy"], rot=(math.pi / 2, 0, 0), segs=14, parent=body_root)
        make_cyl(f"ExhaustShadow_{side}", .032, .034, .007, (side * nx, tip_y - .003, nz),
                 mats["dark_metal"], rot=(math.pi / 2, 0, 0), segs=18, parent=body_root)
        bm_f = bmesh.new()
        bmesh.ops.create_cone(bm_f, cap_ends=True, cap_tris=False, segments=12, radius1=0.062, radius2=0.004, depth=0.55)
        bmesh.ops.rotate(bm_f, matrix=Matrix.Rotation(-math.pi / 2, 3, "X"), verts=bm_f.verts)
        bmesh.ops.translate(bm_f, vec=(0, -0.275, 0), verts=bm_f.verts)
        fm = bpy.data.meshes.new(f"NitroFlame_{side}")
        bm_f.to_mesh(fm)
        bm_f.free()
        fo = bpy.data.objects.new(f"NitroFlame_{side}", fm)
        fo.location = (side * nx, tip_y, nz)
        fo.data.materials.append(mats["flame"])
        link_obj(fo, body_root)


def build_formula_car(mats):
    body = bpy.data.objects.new("BodyGroup", None)
    link_obj(body)

    def f1_sec(y, w_top, w_bot, z_bot, z_top):
        return [
            (0.0, y, z_bot), (w_bot * 0.72, y, z_bot + 0.02), (w_bot, y, (z_bot + z_top) * 0.45),
            (w_top, y, z_top - 0.04), (0.0, y, z_top), (-w_top, y, z_top - 0.04),
            (-w_bot, y, (z_bot + z_top) * 0.45), (-w_bot * 0.72, y, z_bot + 0.02),
        ]

    hull_secs = [
        f1_sec(2.31, .107, .13, .145, .225),
        f1_sec(2.10, .132, .156, .142, .269),
        f1_sec(1.65, .181, .205, .13, .332),
        f1_sec(1.08, .247, .278, .12, .458),
        f1_sec(0.35, 0.29, 0.34, 0.10, 0.56),
        f1_sec(-0.35, 0.27, 0.33, 0.10, 0.62),
        f1_sec(-1.05, .225, .26, .105, .52),
        f1_sec(-1.57, .142, .18, .126, .395),
        f1_sec(-1.96, .106, .13, .152, .34),
    ]
    make_lofted_mesh("F1_Monocoque", hull_secs, mats["paint"], subsurf=2, parent=body)

    # Undercut sculpted Coke-bottle sidepods
    pod_secs = [
        [(0.28, 0.80, 0.14), (0.64, 0.74, 0.15), (0.68, 0.72, 0.37), (0.36, 0.76, 0.48), (0.28, 0.80, 0.48)],
        [(0.28, 0.25, 0.12), (0.78, 0.25, 0.14), (0.78, 0.25, 0.39), (0.42, 0.25, 0.46), (0.28, 0.25, 0.46)],
        [(0.26, -0.55, 0.12), (0.66, -0.55, 0.15), (0.64, -0.55, 0.34), (0.34, -0.55, 0.42), (0.26, -0.55, 0.42)],
        [(0.18, -1.35, 0.13), (0.34, -1.35, 0.16), (0.32, -1.35, 0.30), (0.20, -1.35, 0.36), (0.16, -1.35, 0.36)],
    ]
    make_lofted_mesh("F1_Sidepods", pod_secs, mats["paint"], subsurf=2, mirror_x=True, parent=body)
    for side in (-1, 1):
        make_box(f"F1_Intake_{side}", (0.30, 0.08, 0.21), (side * 0.48, 0.76, 0.30), mats["carbon"], bevel=0.01, parent=body)
        make_box(f"F1_Bargeboard_{side}", (0.025, 0.55, 0.19), (side * 0.76, 0.82, 0.20), mats["carbon"], rot=(0, 0, side * 0.15), parent=body)

    airbox_secs = [
        f1_sec(-0.12, 0.13, 0.17, 0.54, 0.86),
        f1_sec(-0.55, 0.09, 0.15, 0.56, 0.84),
        f1_sec(-1.15, 0.035, 0.09, 0.50, 0.74),
        f1_sec(-1.68, 0.02, 0.05, 0.38, 0.56),
    ]
    make_lofted_mesh("F1_Airbox", airbox_secs, mats["accent"], subsurf=1, parent=body)
    make_box("F1_Floor", (1.44, 2.80, 0.032), (0, -0.25, 0.09), mats["carbon"], bevel=0.01, parent=body)

    make_airfoil_wing("F1_FrontWing_Main", 1.94, 0.40, 0.032, 0.02, 0.12, (0, 2.10, 0.12), mats["carbon"], arch_z=0.015, parent=body)
    make_airfoil_wing("F1_FrontWing_Flap", 1.90, 0.20, 0.024, 0.015, 0.10, (0, 1.94, 0.17), mats["accent"], arch_z=0.015, parent=body)
    for side in (-1, 1):
        make_sculpted_endplate(f"F1_FW_EP_{side}", side, side * 0.97, 2.02, 0.18, 0.46, 0.19, mats["paint"], parent=body)

    bpy.ops.mesh.primitive_torus_add(major_radius=0.28, minor_radius=0.025, major_segments=20, minor_segments=8, location=(0, 0.18, 0.62))
    halo = bpy.context.active_object
    halo.name = "F1_Halo"
    halo.scale = (0.85, 1.45, 0.7)
    halo.rotation_euler = (0.14, 0, 0)
    halo.data.materials.append(mats["carbon"])
    halo.parent = body

    bpy.ops.mesh.primitive_uv_sphere_add(segments=16, ring_count=10, radius=0.135, location=(0, -0.02, 0.61))
    helmet = bpy.context.active_object
    helmet.name = "F1_Helmet"
    helmet.data.materials.append(mats["accent"])
    helmet.parent = body
    make_box("F1_Visor", (0.19, 0.09, 0.048), (0, 0.08, 0.63), mats["glass"], bevel=0.01, parent=body)

    for wy, wz in ((1.28, 0.32), (-1.24, 0.34)):
        for side in (-1, 1):
            for z_off in (-0.06, 0.06):
                make_cyl(f"F1_Arm_{wy}_{side}_{z_off}", 0.016, 0.016, 0.62,
                         (side * 0.56, wy, wz + z_off), mats["carbon"], rot=(0, math.pi / 2, 0), segs=6, parent=body)

    add_cockpit_interior(body, mats, seat_y=-0.06, seat_z=0.20, dash_y=0.45, dash_z=0.42, wheel_y=0.28, wheel_z=0.45, rollcage=False)
    add_common_rear_aero(body, mats, -1.96, (1.68, 0.34, 0.88, -1.84), (0, -1.96, 0.30), 0.24, (0.09, -1.96, 0.24), wing_style="gt", diffuser_w=0.92)

    build_wheel_assembly("FL", (-0.88, 1.28, 0.32), 0.32, 0.28, True, True, mats)
    build_wheel_assembly("FR", (0.88, 1.28, 0.32), 0.32, 0.28, True, False, mats)
    build_wheel_assembly("RL", (-0.90, -1.24, 0.34), 0.34, 0.36, False, True, mats)
    build_wheel_assembly("RR", (0.90, -1.24, 0.34), 0.34, 0.36, False, False, mats)
    return body


# ---------------------------------------------------------------------------
# Continuous Sculpted GT3 / Supercar / Prototype Shell Generator
# ---------------------------------------------------------------------------

CAR_SPECS = {
    "gt": {
        "y_front": 2.26, "y_rear": -2.22, "front_y": 1.38, "rear_y": -1.36,
        "wf": 0.32, "wr": 0.34, "half_w": 0.96, "waist_w": 0.90,
        "nose_z": 0.28, "hood_z": 0.68, "fender_boost": 0.09, "belt_z": 0.74,
        "roof_z": 1.15, "roof_w": 0.54, "ws_y0": 0.86, "ws_y1": 0.24, "roof_y1": -0.62, "fastback_end": -1.92,
        "rear_z": 0.82, "tumble": 0.14, "intake": "gt_duct", "headlight": "twin_bar", "taillight": "gt_bar",
        "wing": (1.88, 0.32, 1.08, -2.02), "wing_style": "gt", "shark_fin": False, "blower": False,
    },
    "hyper": {
        "y_front": 2.34, "y_rear": -2.26, "front_y": 1.44, "rear_y": -1.36,
        "wf": 0.32, "wr": 0.34, "half_w": 0.99, "waist_w": 0.86,
        "nose_z": 0.20, "hood_z": 0.56, "fender_boost": 0.14, "belt_z": 0.64,
        "roof_z": 1.03, "roof_w": 0.44, "ws_y0": 1.04, "ws_y1": 0.28, "roof_y1": -0.58, "fastback_end": -2.08,
        "rear_z": 0.68, "tumble": 0.20, "intake": "hyper_side", "headlight": "slit", "taillight": "hyper_blade",
        "wing": (1.84, 0.28, 0.94, -2.06), "wing_style": "gt", "shark_fin": True, "blower": False,
    },
    "prototype": {
        "y_front": 2.36, "y_rear": -2.28, "front_y": 1.44, "rear_y": -1.38,
        "wf": 0.32, "wr": 0.34, "half_w": 1.00, "waist_w": 0.88,
        "nose_z": 0.22, "hood_z": 0.48, "fender_boost": 0.24, "belt_z": 0.60,
        "roof_z": 1.06, "roof_w": 0.36, "ws_y0": 0.96, "ws_y1": 0.22, "roof_y1": -0.48, "fastback_end": -2.10,
        "rear_z": 0.66, "tumble": 0.24, "intake": "lmdh_pod", "headlight": "vertical", "taillight": "gt_bar",
        "wing": (1.94, 0.34, 1.04, -2.06), "wing_style": "gt", "shark_fin": True, "blower": False,
    },
    "bull": {
        "y_front": 2.30, "y_rear": -2.20, "front_y": 1.40, "rear_y": -1.34,
        "wf": 0.32, "wr": 0.35, "half_w": 1.01, "waist_w": 0.94,
        "nose_z": 0.21, "hood_z": 0.57, "fender_boost": 0.08, "belt_z": 0.67,
        "roof_z": 1.05, "roof_w": 0.52, "ws_y0": 1.12, "ws_y1": 0.26, "roof_y1": -0.52, "fastback_end": -1.96,
        "rear_z": 0.72, "tumble": 0.18, "intake": "hex_wedge", "headlight": "y_blade", "taillight": "y_tail",
        "wing": (1.90, 0.31, 1.00, -2.00), "wing_style": "gt", "shark_fin": False, "blower": False,
    },
    "trident": {
        "y_front": 2.28, "y_rear": -2.22, "front_y": 1.40, "rear_y": -1.35,
        "wf": 0.32, "wr": 0.34, "half_w": 0.97, "waist_w": 0.89,
        "nose_z": 0.24, "hood_z": 0.62, "fender_boost": 0.11, "belt_z": 0.70,
        "roof_z": 1.10, "roof_w": 0.48, "ws_y0": 0.96, "ws_y1": 0.24, "roof_y1": -0.60, "fastback_end": -2.02,
        "rear_z": 0.74, "tumble": 0.17, "intake": "gt_duct", "headlight": "boomerang", "taillight": "hyper_blade",
        "wing": (1.76, 0.26, 0.96, -2.02), "wing_style": "gt", "shark_fin": False, "blower": False,
    },
    "stuttgart": {
        "y_front": 2.22, "y_rear": -2.22, "front_y": 1.34, "rear_y": -1.34,
        "wf": 0.32, "wr": 0.34, "half_w": 0.96, "waist_w": 0.91,
        "nose_z": 0.25, "hood_z": 0.58, "fender_boost": 0.15, "belt_z": 0.74,
        "roof_z": 1.20, "roof_w": 0.52, "ws_y0": 0.80, "ws_y1": 0.16, "roof_y1": -0.52, "fastback_end": -2.14,
        "rear_z": 0.80, "tumble": 0.16, "intake": "clean", "headlight": "oval", "taillight": "gt_bar",
        "wing": (1.84, 0.30, 1.12, -2.00), "wing_style": "ducktail", "shark_fin": False, "blower": False,
    },
    "blower": {
        "y_front": 2.30, "y_rear": -2.20, "front_y": 1.42, "rear_y": -1.34,
        "wf": 0.32, "wr": 0.34, "half_w": 0.98, "waist_w": 0.95,
        "nose_z": 0.34, "hood_z": 0.77, "fender_boost": 0.06, "belt_z": 0.82,
        "roof_z": 1.21, "roof_w": 0.56, "ws_y0": 0.62, "ws_y1": 0.10, "roof_y1": -0.70, "fastback_end": -1.86,
        "rear_z": 0.86, "tumble": 0.12, "intake": "muscle_gill", "headlight": "quad_round", "taillight": "quad_tail",
        "wing": (1.76, 0.27, 1.06, -1.98), "wing_style": "gt", "shark_fin": False, "blower": True,
    },
}

# Nose and tail width ratios, hip flare, rear glass length and deck cutoff.
# Stations are measured in the same chassis coordinates as the wheel mounts.
BODY_FORMS = {
    "gt": (.78, .83, .135, .68, -1.53),
    "hyper": (.66, .80, .16, .52, -1.66),
    "prototype": (.64, .92, .125, .42, -1.42),
    "bull": (.57, .89, .14, .57, -1.57),
    "trident": (.73, .79, .12, .60, -1.60),
    "stuttgart": (.72, .86, .18, .91, -1.87),
    "blower": (.89, .91, .09, .32, -1.34),
}

def eval_car_section(spec, form, y):
    """Evaluate a 10-point half-cross-section (right side X >= 0) at longitudinal position y."""
    yf, yr = spec["y_front"], spec["y_rear"]
    fy, ry = spec["front_y"], spec["rear_y"]
    wf, wr = spec["wf"], spec["wr"]
    hw, ww = spec["half_w"], spec["waist_w"]

    # Longitudinal normalized t: 0 at nose, 1 at tail
    t = clamp_01((yf - y) / (yf - yr))

    # Nose/tail planform taper
    nose_width, tail_width, hip, _, deck_cutoff = form
    nose_taper = smoothstep(0.0, 0.19, t)
    tail_taper = 1.0 - (1.0 - tail_width) * smoothstep(0.80, 1.0, t)

    # Coke-bottle waist & muscular fender haunches
    f_flare = math.exp(-((y - fy) / 0.58) ** 2) * 0.08
    r_flare = math.exp(-((y - ry) / 0.57) ** 2) * hip
    waist_pinch = math.exp(-((y - 0.0) / 0.78) ** 2) * (hw - ww)
    outer_w = (hw - waist_pinch + f_flare + r_flare) * (nose_width + (1 - nose_width) * nose_taper) * tail_taper
    outer_w = max(0.32, outer_w)
    side_duct = spec["intake"] in ("hex_wedge", "hyper_side", "lmdh_pod", "gt_duct")
    intake_depth = .10 * math.exp(-((y + .53) / .24) ** 2) if side_duct else 0

    # Wheel arch cutout (raises bottom-outer edge smoothly over tires)
    z_floor = 0.11 + 0.05 * (1.0 - nose_taper) + 0.06 * smoothstep(0.90, 1.0, t)
    rocker = z_floor + .04
    z_sill = rocker
    for center, radius in ((fy, wf), (ry, wr)):
        outside = radius + .063
        distance = abs(y - center)
        if distance >= outside:
            continue
        lip = radius + math.sqrt(outside * outside - distance * distance)
        z_sill = max(z_sill, rocker + (lip - rocker) * (1 - smoothstep(outside - .028, outside, distance)))
    arch_lift = z_sill - rocker

    # Sculpted beltline & hood height
    z_belt = spec["belt_z"] - 0.05 * (1.0 - nose_taper) + 0.06 * math.exp(-((y - ry) / 0.70) ** 2)
    if y > spec["ws_y0"]:
        # Hood slope from windshield base down to nose
        ht = clamp_01((y - spec["ws_y0"]) / max(0.1, yf - spec["ws_y0"]))
        z_center_top = spec["hood_z"] * (1.0 - ht ** 1.45) + spec["nose_z"] * (ht ** 1.45)
        # Pontoon / fender crown vs center hood channel
        fender_lip = z_center_top + spec["fender_boost"] * math.exp(-((y - fy) / 0.65) ** 2) * (1.0 - 0.3 * ht)
        cowl = 1 - smoothstep(0, .28, ht)
        shoulder = max(z_belt * .68 + .12, fender_lip)
        z_sh = shoulder * (1 - cowl) + z_belt * cowl
        z_roof_edge = (z_sh - .01) * (1 - cowl) + (z_center_top - .045) * cowl
        z_crown = z_center_top
        w_roof = outer_w * .56 * (1 - cowl) + (outer_w - spec["tumble"]) * cowl
        w_sill_in = outer_w * (0.94 if arch_lift < 0.05 else 0.76)
    elif y >= spec["ws_y1"]:
        # Sloping windshield
        wt = clamp_01((spec["ws_y0"] - y) / max(0.05, spec["ws_y0"] - spec["ws_y1"]))
        wt_smooth = wt * wt * (3.0 - 2.0 * wt)
        z_sh = z_belt
        z_crown = spec["hood_z"] + (spec["roof_z"] - spec["hood_z"]) * wt_smooth
        z_roof_edge = z_crown - 0.045 * (1.0 - 0.3 * wt_smooth)
        w_roof = (outer_w - spec["tumble"]) * (1.0 - wt) + spec["roof_w"] * wt
        w_sill_in = outer_w * 0.96
    elif y >= spec["roof_y1"]:
        # Aerodynamic roof arch
        rt = clamp_01((spec["ws_y1"] - y) / max(0.05, spec["ws_y1"] - spec["roof_y1"]))
        arch = math.sin(rt * math.pi) * 0.028
        z_sh = z_belt
        z_crown = spec["roof_z"] + arch
        z_roof_edge = z_crown - 0.042
        w_roof = spec["roof_w"] * (1.0 - 0.06 * rt)
        w_sill_in = outer_w * 0.96
    else:
        # Fastback / rear engine deck tapering into tail
        ft = smoothstep(0, max(.1, spec["roof_y1"] - deck_cutoff), spec["roof_y1"] - y)
        tail_drop = smoothstep(.87, 1.0, t)
        z_sh = z_belt + (spec["rear_z"] - z_belt) * ft * .55 - tail_drop * .13
        z_crown = spec["roof_z"] + (spec["rear_z"] - spec["roof_z"]) * ft - tail_drop * .14
        z_roof_edge = z_crown - .035
        w_roof = spec["roof_w"] * .94 * (1.0 - ft) + (outer_w * .71) * ft
        w_sill_in = outer_w * (0.95 if arch_lift < 0.05 else 0.75)

    # 9-point half-cross-section from bottom-center -> outer -> arch -> shoulder -> roof -> top-center
    return [
        (0.0, y + .12 * smoothstep(.93, 1, t), z_floor),
        (w_sill_in * .78, y + .10 * smoothstep(.93, 1, t), z_floor),
        (w_sill_in, y, z_sill),
        (outer_w - intake_depth, y, max(z_sill + .026, (z_sill + z_sh) * .5)),
        (outer_w * .98 - intake_depth * .35, y, max(z_sill + .068, z_sh)),
        (outer_w - spec["tumble"] * 0.45, y, (z_sh + z_roof_edge) * 0.5),
        (w_roof, y, z_roof_edge),
        (w_roof * 0.52, y, (z_roof_edge + z_crown) * 0.5 + 0.012),
        (0.0, y, z_crown),
    ]


def clamp_01(v):
    return max(0.0, min(1.0, v))


def build_sculpted_gt_car(style, mats):
    spec = CAR_SPECS[style]
    form = BODY_FORMS[style]
    body = bpy.data.objects.new("BodyGroup", None)
    link_obj(body)

    # Build dense longitudinal stations with extra resolution around wheel arches & pillars
    yf, yr = spec["y_front"], spec["y_rear"]
    raw_ys = []
    for i in range(42):
        u = i / 41.0
        raw_ys.append(yf + (yr - yf) * u)
    # Add key feature stations so wheel arches & pillars stay crisp
    extra_ys = [
        spec["front_y"] + spec["wf"] + 0.14, spec["front_y"], spec["front_y"] - spec["wf"] - 0.14,
        spec["ws_y0"] + 0.04, spec["ws_y0"], spec["ws_y1"], spec["roof_y1"],
        spec["rear_y"] + spec["wr"] + .063, spec["rear_y"], spec["rear_y"] - spec["wr"] - .063,
        spec["front_y"] + spec["wf"] + .063, spec["front_y"] - spec["wf"] - .063,
        spec["ws_y0"] - .06, spec["ws_y1"] + .055, spec["roof_y1"] - .06,
        spec["roof_y1"] - form[3], form[4], -.73, -.59, -.46, -.35,
    ]
    ys = sorted(set([round(y, 3) for y in raw_ys + extra_ys if yr <= y <= yf]), reverse=True)

    sections = [eval_car_section(spec, form, y) for y in ys]
    shell = make_lofted_mesh(f"BodyShell_{style}", sections, mats["paint"], subsurf=1,
                             mirror_x=True, parent=body, open_profile=True)
    shell.data.materials.append(mats["glass"])
    shell.data.materials.append(mats["carbon"])
    side_duct = spec["intake"] in ("hex_wedge", "hyper_side", "lmdh_pod", "gt_duct")
    section_size = len(sections[0])
    for face in shell.data.polygons:
        if len(face.vertices) != 4:
            continue
        band = min(index % section_size for index in face.vertices)
        y = sum(shell.data.vertices[index].co.y for index in face.vertices) * .25
        windshield = spec["ws_y1"] + .055 <= y <= spec["ws_y0"] - .06 and band in (6, 7)
        side_window = spec["roof_y1"] - .10 <= y <= spec["ws_y1"] + .16 and band == 5
        rear_window = spec["roof_y1"] - form[3] <= y <= spec["roof_y1"] - .06 and band in (6, 7)
        if windshield or side_window or rear_window:
            face.material_index = 1
        elif side_duct and -.73 < y < -.35 and band == 3:
            face.material_index = 2

    # Add subtle edge creases on wheel arch lips and beltline for crisp automotive reflections
    # (Done cleanly via recessed dark wheel-well liners + carbon aero trim)
    for side in (-1, 1):
        # Recessed dark wheel-well liners behind the tires so body cutouts look deep & solid
        for wy, wr in ((spec["front_y"], spec["wf"]), (spec["rear_y"], spec["wr"])):
            make_cyl(f"WellLiner_{wy}_{side}", wr + 0.05, wr + 0.05, 0.26,
                     (side * (spec["half_w"] - 0.22), wy, wr), mats["dark_metal"], rot=(0, math.pi / 2, 0), segs=18, parent=body)

        # Carbon aero side-skirt blades
        make_box(f"SideSkirt_{side}", (0.12, 1.72, 0.036),
                 (side * (spec["waist_w"] + 0.02), 0.02, 0.105), mats["carbon"], bevel=0.008, parent=body)

        # Sculpted aerodynamic side mirrors on stalks
        make_cyl(f"MirrorStalk_{side}", 0.015, 0.020, 0.11,
                 (side * (spec["half_w"] - 0.02), spec["ws_y0"] - 0.22, spec["belt_z"] + 0.05),
                 mats["carbon"], rot=(0, side * 1.1, 0), segs=8, parent=body)
        make_box(f"MirrorPod_{side}", (0.15, 0.10, 0.072),
                 (side * (spec["half_w"] + 0.08), spec["ws_y0"] - 0.25, spec["belt_z"] + 0.08),
                 mats["paint"], rot=(0, 0, side * -0.14), bevel=0.022, subsurf=1, parent=body)

    # Carbon front splitter & dive-plane canards
    make_box("FrontSplitter", (spec["half_w"] * 1.94, 0.36, 0.032),
             (0, yf - 0.04, 0.095), mats["carbon"], bevel=0.012, parent=body)
    for side in (-1, 1):
        make_box(f"Canard_{side}", (0.14, 0.24, 0.020),
                 (side * (spec["half_w"] * 0.90), yf - 0.24, 0.23),
                 mats["carbon"], rot=(0.14, side * -0.18, 0), bevel=0.005, parent=body)

    # Recessed front radiator grille
    make_box("FrontGrille", (spec["half_w"] * 0.92, 0.07, 0.16),
             (0, yf - 0.03, 0.20), mats["dark_metal"], bevel=0.012, parent=body)

    # Distinct Headlights per vehicle
    hl_style = spec["headlight"]
    for side in (-1, 1):
        hx = side * (spec["half_w"] * 0.68)
        hy = yf - 0.20
        hz = spec["nose_z"] + 0.13
        if hl_style == "oval":
            make_cyl(f"HL_{side}", 0.11, 0.09, 0.07, (hx, hy, hz), mats["headlight"], rot=(math.pi / 2 - 0.35, 0, side * -0.18), segs=16, parent=body)
        elif hl_style == "quad_round":
            for ox in (-0.08, 0.08):
                make_cyl(f"HL_{side}_{ox}", 0.062, 0.055, 0.06, (hx + ox, yf - 0.07, hz + 0.06), mats["headlight"], rot=(math.pi / 2, 0, 0), segs=14, parent=body)
        elif hl_style == "vertical":
            make_box(f"HL_{side}", (0.075, 0.14, 0.18), (hx, hy - 0.06, hz + 0.08), mats["headlight"], rot=(0.25, 0, 0), bevel=0.015, parent=body)
        elif hl_style == "y_blade":
            make_box(f"HL_A_{side}", (0.20, 0.09, 0.036), (hx, hy, hz), mats["headlight"], rot=(0.18, 0, side * -0.35), bevel=0.008, parent=body)
            make_box(f"HL_B_{side}", (0.14, 0.07, 0.032), (hx - side * 0.06, hy + 0.04, hz - 0.04), mats["headlight"], rot=(0.18, 0, side * 0.45), bevel=0.008, parent=body)
        else:
            make_box(f"HL_{side}", (0.22, 0.11, 0.048), (hx, hy, hz), mats["headlight"], rot=(0.22, 0, side * -0.20), bevel=0.012, parent=body)

    # Distinct Side Intakes / Shark Fin / Supercharger Blower
    if spec["shark_fin"]:
        fin_secs = [
            [(0.025, spec["roof_y1"], spec["roof_z"] - 0.04), (0.025, spec["roof_y1"], spec["roof_z"] + 0.14), (-0.025, spec["roof_y1"], spec["roof_z"] + 0.14), (-0.025, spec["roof_y1"], spec["roof_z"] - 0.04)],
            [(0.018, -1.85, spec["rear_z"] - 0.02), (0.018, -1.85, spec["rear_z"] + 0.22), (-0.018, -1.85, spec["rear_z"] + 0.22), (-0.018, -1.85, spec["rear_z"] - 0.02)],
        ]
        make_lofted_mesh("SharkFin", fin_secs, mats["accent"], subsurf=0, parent=body)

    if spec["blower"]:
        make_box("BlowerScoop", (0.34, 0.56, 0.14), (0, 1.05, spec["hood_z"] + 0.04), mats["alloy"], bevel=0.022, parent=body)
        for ox in (-0.09, 0.0, 0.09):
            make_cyl(f"Butterfly_{ox}", 0.036, 0.036, 0.04, (ox, 1.33, spec["hood_z"] + 0.05), mats["brake"], rot=(math.pi / 2, 0, 0), segs=12, parent=body)

    # Hood extractor vent
    make_box("HoodVent", (0.48, 0.26, 0.035), (0, 1.32, spec["hood_z"] - 0.14), mats["carbon"], rot=(0.24, 0, 0), bevel=0.008, parent=body)

    add_cockpit_interior(body, mats, seat_y=0.02, seat_z=0.28, dash_y=0.56, dash_z=0.54, wheel_y=0.34, wheel_z=0.56, rollcage=True)

    brake_w = 1.24 if spec["taillight"] == "gt_bar" else 0.92
    add_common_rear_aero(
        body, mats, yr, spec["wing"],
        (0, yr - .033, (spec["rear_z"] - .12) * .74), brake_w,
        (0.29, yr + .030, .254),
        wing_style=spec["wing_style"],
        diffuser_w=spec["half_w"] * 1.38,
        tail_shape=spec["taillight"],
    )

    # Wheels
    build_wheel_assembly("FL", (-0.85, spec["front_y"], spec["wf"]), spec["wf"], 0.26, True, True, mats)
    build_wheel_assembly("FR", (0.85, spec["front_y"], spec["wf"]), spec["wf"], 0.26, True, False, mats)
    build_wheel_assembly("RL", (-0.87, spec["rear_y"], spec["wr"]), spec["wr"], 0.32, False, True, mats)
    build_wheel_assembly("RR", (0.87, spec["rear_y"], spec["wr"]), spec["wr"], 0.32, False, False, mats)
    return body


def export_car(filename, style, paint_rgb, accent_rgb, caliper_rgb, flame_rgb):
    clear_scene()
    mats = {
        "paint": make_pbr_mat("CarPaint", paint_rgb, metallic=.62, roughness=.21, clearcoat=1.0),
        "accent": make_pbr_mat("Accent", accent_rgb, metallic=0.45, roughness=0.24, clearcoat=0.6),
        "carbon": make_pbr_mat("CarbonFiber", (0.04, 0.045, 0.055), metallic=0.18, roughness=0.34),
        "dark_metal": make_pbr_mat("DarkMetal", (0.025, 0.028, 0.035), metallic=0.55, roughness=0.42),
        "alloy": make_pbr_mat("ForgedAlloy", (0.82, 0.85, 0.90), metallic=0.92, roughness=0.15),
        "disc": make_pbr_mat("BrakeDisc", (0.65, 0.68, 0.72), metallic=0.88, roughness=0.26),
        "tire": make_pbr_mat("RacingRubber", (0.03, 0.032, 0.038), metallic=0.0, roughness=0.80),
        "caliper": make_pbr_mat("Caliper", caliper_rgb, metallic=0.4, roughness=0.25, clearcoat=0.8),
        "glass": make_pbr_mat("TintedGlass", (0.04, 0.08, 0.14), metallic=0.15, roughness=0.05, clearcoat=1.0, alpha=0.42),
        "headlight": make_pbr_mat("HeadlightLED", (0.95, 0.98, 1.0), roughness=0.1, emission=(0.9, 0.96, 1.0), emission_strength=3.5),
        "brake": make_pbr_mat("BrakeLED", (0.95, 0.06, 0.10), roughness=0.15, emission=(0.95, 0.04, 0.08), emission_strength=1.4),
        "flame": make_pbr_mat("NitroFlame", flame_rgb, alpha=0.88, emission=flame_rgb, emission_strength=4.0),
    }

    if style == "formula":
        build_formula_car(mats)
    else:
        build_sculpted_gt_car(style, mats)

    if SOURCE_DIR:
        os.makedirs(SOURCE_DIR, exist_ok=True)
        bpy.context.preferences.filepaths.save_version = 0
        bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(os.path.join(SOURCE_DIR, filename.replace(".glb", ".blend"))),
                                   compress=True)

    # Apply modifiers & join static meshes per rig group for clean, fast Three.js rendering
    bpy.ops.object.select_all(action="DESELECT")
    for obj in list(bpy.data.objects):
        if obj.type == "MESH" and obj.modifiers:
            bpy.context.view_layer.objects.active = obj
            for mod in list(obj.modifiers):
                try:
                    bpy.ops.object.modifier_apply(modifier=mod.name)
                except Exception:
                    pass

    def join_group(parent_name, keep_names, out_name):
        parent = bpy.data.objects.get(parent_name)
        if not parent:
            return
        meshes = [c for c in list(parent.children) if c.type == "MESH" and c.name not in keep_names]
        if not meshes:
            return
        bpy.ops.object.select_all(action="DESELECT")
        for m in meshes:
            m.select_set(True)
        bpy.context.view_layer.objects.active = meshes[0]
        bpy.ops.object.join()
        joined = bpy.context.active_object
        joined.name = out_name
        joined.parent = parent

    join_group("BodyGroup", {"BrakeLights", "NitroFlame_-1", "NitroFlame_1"}, "BodyMesh")
    for w_name in ("Wheel_FL", "Wheel_FR", "Wheel_RL", "Wheel_RR"):
        join_group(w_name, set(), f"{w_name}_Mesh")
    for m_name in ("Steer_FL", "Steer_FR", "Mount_RL", "Mount_RR"):
        join_group(m_name, {"Wheel_FL", "Wheel_FR", "Wheel_RL", "Wheel_RR"}, f"{m_name}_Brakes")

    out_path = os.path.join(OUT_DIR, filename)
    bpy.ops.export_scene.gltf(
        filepath=out_path,
        export_format="GLB",
        export_apply=True,
        export_yup=True,
        export_normals=True,
        export_materials="EXPORT",
    )
    print(f"Exported {out_path}")


def main():
    cars = [
        ("apex_gt3.glb", "gt", (0.12, 0.72, 0.88), (0.94, 0.96, 0.98), (1.0, 0.22, 0.65), (0.25, 0.96, 1.0)),
        ("apex_formula.glb", "formula", (0.86, 0.14, 0.14), (0.98, 0.86, 0.20), (0.98, 0.86, 0.20), (1.0, 0.62, 0.18)),
        ("apex_hyper.glb", "hyper", (0.85, 0.16, 0.68), (0.10, 0.14, 0.22), (0.24, 0.94, 1.0), (1.0, 0.30, 0.85)),
        ("apex_prototype.glb", "prototype", (0.10, 0.82, 0.45), (0.06, 0.09, 0.16), (1.0, 0.50, 0.18), (0.22, 1.0, 0.60)),
        ("apex_bull.glb", "bull", (0.95, 0.38, 0.06), (0.08, 0.10, 0.14), (0.98, 0.88, 0.22), (1.0, 0.55, 0.15)),
        ("apex_trident.glb", "trident", (0.12, 0.35, 0.88), (0.94, 0.96, 0.98), (0.24, 0.94, 1.0), (0.25, 0.72, 1.0)),
        ("apex_stuttgart.glb", "stuttgart", (0.74, 0.78, 0.84), (0.48, 0.82, 0.10), (0.50, 0.85, 0.10), (0.65, 1.0, 0.25)),
        ("apex_blower.glb", "blower", (0.11, 0.14, 0.20), (0.86, 0.10, 0.24), (0.92, 0.16, 0.20), (1.0, 0.28, 0.25)),
    ]
    for c in cars:
        export_car(*c)


if __name__ == "__main__":
    main()

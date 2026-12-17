"""Build the house shell in Blender from blender/shell.json.

Run: blender -b --python blender/build.py
Or use blender/export.py, which calls this and then exports tour/house.glb.

Coordinates. The tour uses three.js axes in feet: x right, y up, z toward the street.
Blender is Z-up. We map tour (x, y, z) to Blender (x, -z, y). The glTF exporter
maps Blender (X, Y, Z) to glTF (X, Z, -Y), so tour coordinates come back unchanged.
1 Blender unit = 1 foot.

Phase 1 adds: PBR materials, baseboards, door and window casings, sills, glass,
bevels, real-scale UVs (set "UVMap") and a lightmap UV set ("UV_Lightmap").
"""
import json
import os

import bpy

HERE = os.path.dirname(os.path.abspath(__file__))
TEX = os.path.join(HERE, "textures")
SHELL = json.load(open(os.path.join(HERE, "shell.json")))
H1, FL2, TALL, SUNK = SHELL["H1"], SHELL["FL2"], SHELL["TALL"], SHELL["SUNK"]

BEVEL = 0.02          # feet, on exposed edges
BASE_H = 0.33         # baseboard height
BASE_T = 0.04         # baseboard thickness
CASE_W = 0.3          # door and window casing width
CASE_P = 0.05         # casing projection from the wall face

_mats = {}
UV_SCALE = {}         # material name -> feet per texture repeat


def hex_rgba(h):
    h = h.lstrip("#")
    return tuple(int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)) + (1,)


def flat(name, color, rough=0.8):
    """A plain Principled material."""
    if name not in _mats:
        m = bpy.data.materials.new(name)
        m.use_nodes = True
        b = m.node_tree.nodes["Principled BSDF"]
        b.inputs["Base Color"].default_value = color
        b.inputs["Roughness"].default_value = rough
        _mats[name] = m
    return _mats[name]


def _img(path, colorspace):
    img = bpy.data.images.load(path, check_existing=True)
    img.colorspace_settings.name = colorspace
    return img


def pbr(name, color_path, normal_path=None, rough_path=None, tint=(1, 1, 1, 1), feet=4.0, rough=0.7, normal_strength=1.0, flatten=0.0, gray=0.75, desat=1.0):
    """Principled material from image maps. `feet` is the real size of one texture repeat."""
    if name in _mats:
        return _mats[name]
    UV_SCALE[name] = feet
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    b = nt.nodes["Principled BSDF"]
    uv = nt.nodes.new("ShaderNodeUVMap")
    uv.uv_map = "UVMap"
    col = nt.nodes.new("ShaderNodeTexImage")
    col.image = _img(color_path, "sRGB")
    nt.links.new(uv.outputs["UV"], col.inputs["Vector"])
    color_out = col.outputs["Color"]
    if flatten > 0:   # calm the mottling: blend toward a flat grey and drop the saturation
        hs = nt.nodes.new("ShaderNodeHueSaturation")
        hs.inputs["Saturation"].default_value = desat
        nt.links.new(color_out, hs.inputs["Color"])
        fm = nt.nodes.new("ShaderNodeMix"); fm.data_type = "RGBA"; fm.blend_type = "MIX"
        fm.inputs["Factor"].default_value = flatten
        nt.links.new(hs.outputs["Color"], fm.inputs["A"])
        fm.inputs["B"].default_value = (gray, gray, gray, 1)
        color_out = fm.outputs["Result"]
    if tint != (1, 1, 1, 1):
        mix = nt.nodes.new("ShaderNodeMix")
        mix.data_type = "RGBA"
        mix.blend_type = "MULTIPLY"
        mix.inputs["Factor"].default_value = 1.0
        mix.inputs["B"].default_value = tint
        nt.links.new(color_out, mix.inputs["A"])
        nt.links.new(mix.outputs["Result"], b.inputs["Base Color"])
    else:
        nt.links.new(color_out, b.inputs["Base Color"])
    if normal_path:
        n = nt.nodes.new("ShaderNodeTexImage")
        n.image = _img(normal_path, "Non-Color")
        nt.links.new(uv.outputs["UV"], n.inputs["Vector"])
        nm = nt.nodes.new("ShaderNodeNormalMap")
        nm.inputs["Strength"].default_value = normal_strength
        nt.links.new(n.outputs["Color"], nm.inputs["Color"])
        nt.links.new(nm.outputs["Normal"], b.inputs["Normal"])
    if rough_path:
        r = nt.nodes.new("ShaderNodeTexImage")
        r.image = _img(rough_path, "Non-Color")
        nt.links.new(uv.outputs["UV"], r.inputs["Vector"])
        nt.links.new(r.outputs["Color"], b.inputs["Roughness"])
    else:
        b.inputs["Roughness"].default_value = rough
    _mats[name] = m
    return m


def set_feet(name, feet):
    UV_SCALE[name] = feet


def tx(folder, f):
    return os.path.join(TEX, folder, f)


# ---------------------------------------------------------------- materials
def WALL():
    return pbr("wall", tx("Plaster001", "color.jpg"), tx("Plaster001", "normal.jpg"), tx("Plaster001", "rough.jpg"),
               tint=hex_rgba("#efe6d6"), feet=3.0, normal_strength=0.8)


def TRIM():
    return flat("trim", hex_rgba("#f2efe8"), 0.5)


def GLASS():
    if "glass" not in _mats:
        m = flat("glass", (0.85, 0.93, 0.97, 1), 0.05)
        b = m.node_tree.nodes["Principled BSDF"]
        b.inputs["Alpha"].default_value = 0.18
        try:
            m.surface_render_method = "BLENDED"
        except Exception:
            m.blend_method = "BLEND"
    return _mats["glass"]


def FLOOR(kind):
    if kind == "tileGray":
        return pbr("tileGray", tx("Tiles141", "color.jpg"), tx("Tiles141", "normal.jpg"), tx("Tiles141", "rough.jpg"),
                   tint=hex_rgba("#f6f5f2"), feet=12.0, flatten=0.72, gray=0.9, desat=0.2)   # lighter grey (owner)   # 24 inch tiles: the texture holds 6 tiles per repeat, so 12 ft per repeat
    if kind == "tileBeige":
        return pbr("tileBeige", tx("Tiles141", "color.jpg"), tx("Tiles141", "normal.jpg"), tx("Tiles141", "rough.jpg"),
                   tint=hex_rgba("#e8dfcc"), feet=4.0)
    if kind == "tileBlack":
        return pbr("tileBlack", tx("Tiles138", "color.jpg"), tx("Tiles138", "normal.jpg"), tx("Tiles138", "rough.jpg"),
                   feet=2.0)
    if kind == "woodDark":
        return pbr("woodDark", tx("proc", "woodDark.png"), rough=0.35, feet=5.0)
    raise KeyError(kind)


def CEIL(kind):
    if kind == "cedar":
        return pbr("cedar", tx("proc", "cedar.png"), rough=0.6, feet=4.0)
    if kind == "whitePlank":
        return pbr("whitePlank", tx("proc", "whitePlank.png"), rough=0.6, feet=4.0)
    raise KeyError(kind)


def STAIR():
    return flat("stairTread", hex_rgba("#a8703f"), 0.45)


def RISER():
    return flat("stairRiser", hex_rgba("#f4f1ea"), 0.5)


# ---------------------------------------------------------------- geometry
def box(x0, x1, y0, y1, z0, z1, m, name="box"):
    """Axis-aligned box in tour coordinates (feet). Location is applied, so vertices are world coordinates."""
    if x1 - x0 < 1e-4 or y1 - y0 < 1e-4 or z1 - z0 < 1e-4:
        return None
    bpy.ops.mesh.primitive_cube_add(size=1)
    o = bpy.context.active_object
    o.name = name
    o.scale = (x1 - x0, z1 - z0, y1 - y0)
    o.location = ((x0 + x1) / 2, -(z0 + z1) / 2, (y0 + y1) / 2)
    bpy.ops.object.transform_apply(location=True, rotation=False, scale=True)
    o.data.materials.append(m)
    return o


def prism_zy(x0, x1, pts, m, name="prism"):
    """Extrude a polygon given as (z, y) points along x from x0 to x1 (tour coordinates, feet)."""
    import bmesh
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    lo = [bm.verts.new((x0, -z, y)) for z, y in pts]
    hi = [bm.verts.new((x1, -z, y)) for z, y in pts]
    n = len(pts)
    bm.faces.new(lo)
    bm.faces.new(list(reversed(hi)))
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new([lo[i], lo[j], hi[j], hi[i]])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    bm.to_mesh(me)
    bm.free()
    o = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(o)
    o.data.materials.append(m)
    return o


def base_strips(ax, c, t, a, b, y0, side):
    """Baseboard along a wall run [a, b]. side: +1, -1 or 0 for both faces."""
    for s in ([1, -1] if side == 0 else [side]):
        off0, off1 = (c + s * t / 2, c + s * (t / 2 + BASE_T))
        lo, hi = min(off0, off1), max(off0, off1)
        if ax == "x":
            box(a, b, y0, y0 + BASE_H, lo, hi, TRIM(), "baseboard")
        else:
            box(lo, hi, y0, y0 + BASE_H, a, b, TRIM(), "baseboard")


def casing(ax, c, t, o, w):
    """Flat casing around an opening, on both faces."""
    if o["b"] - o["a"] > 12 or o["y1"] >= w["y1"] - 0.01:
        return
    lo, hi = c - t / 2 - CASE_P, c + t / 2 + CASE_P
    y_lo, y_hi = o["y0"], o["y1"]
    parts = [
        (o["a"] - CASE_W, o["a"], y_lo, y_hi + CASE_W),
        (o["b"], o["b"] + CASE_W, y_lo, y_hi + CASE_W),
        (o["a"] - CASE_W, o["b"] + CASE_W, y_hi, y_hi + CASE_W),
    ]
    for a0, a1, ya, yb in parts:
        if ax == "x":
            box(a0, a1, ya, yb, lo, hi, TRIM(), "casing")
        else:
            box(lo, hi, ya, yb, a0, a1, TRIM(), "casing")
    if o["kind"] == "win" and o["y0"] > 0.5:   # sill
        if ax == "x":
            box(o["a"] - 0.1, o["b"] + 0.1, y_lo - 0.08, y_lo, c - t / 2 - 0.15, c + t / 2 + 0.15, TRIM(), "sill")
        else:
            box(c - t / 2 - 0.15, c + t / 2 + 0.15, y_lo - 0.08, y_lo, o["a"] - 0.1, o["b"] + 0.1, TRIM(), "sill")


EXT_SIDE = {("z", 0): 1, ("z", 20): -1, ("x", 0): 1, ("x", 50): -1}   # interior side of the four outer walls


def build_walls():
    n = 0
    for w in SHELL["walls"]:
        ax, c, t = w["ax"], w["c"], w["t"]
        side = EXT_SIDE.get((ax, c), 0) if w["lvl"] == 0 else 0

        def seg(a, b, ya, yb):
            nonlocal n
            if b - a < 0.01 or yb - ya < 0.01:
                return
            if ax == "x":
                box(a, b, ya, yb, c - t / 2, c + t / 2, WALL(), "wall")
            else:
                box(c - t / 2, c + t / 2, ya, yb, a, b, WALL(), "wall")
            n += 1
            if abs(ya - w["y0"]) < 1e-6 and yb - ya > 1.0:
                base_strips(ax, c, t, a, b, ya, side)

        cur = w["from"]
        for o in sorted(w["ops"], key=lambda p: p["a"]):
            seg(cur, o["a"], w["y0"], w["y1"])
            if o.get("low"):
                for la, lb, ya, yb in o["low"]:
                    seg(la, lb, ya, yb)
            else:
                seg(o["a"], o["b"], w["y0"], o["y0"])
            if o.get("high"):
                for ha, hb, ya, yb in o["high"]:
                    seg(ha, hb, ya, yb)
            else:
                seg(o["a"], o["b"], o["y1"], w["y1"])
            casing(ax, c, t, o, w)
            if o["kind"] == "win":
                if ax == "x":
                    box(o["a"], o["b"], o["y0"], o["y1"], c - 0.03, c + 0.03, GLASS(), "glass")
                else:
                    box(c - 0.03, c + 0.03, o["y0"], o["y1"], o["a"], o["b"], GLASS(), "glass")
            cur = o["b"]
        seg(cur, w["to"], w["y0"], w["y1"])
        if side:   # second-floor baseboard on the inside of the outer walls, clipped to where rooms exist upstairs
            if ax == "z":
                base_strips(ax, c, t, 0.4, 35, FL2, side)
            elif c == 0:   # back wall: skip the master French doors (x 10.5 to 19.5)
                base_strips(ax, c, t, 0.4, 10.5, FL2, side)
    return n


def build_rooms():
    for k, r in SHELL["rooms"].items():
        fy = 0 if r["lvl"] == 1 else FL2
        rects = r["floorRects"] or [[r["x0"], r["x1"], r["z0"], r["z1"]]]
        for x0, x1, z0, z1 in rects:
            box(x0, x1, fy - 0.5, fy, z0, z1, FLOOR(r["floor"]), "floor_" + k)
        cy = r["ch"] if r["ch"] else (H1 if r["lvl"] == 1 else TALL)
        sl = r.get("slope")
        if sl:   # pitched ceiling: underside y runs linearly from (z0, y0) to (z1, y1); gable fill goes in above the walls
            za, ya, zb, yb = sl["za"], sl["ya"], sl["zb"], sl["yb"]
            yz = lambda z: ya + (yb - ya) * (z - za) / (zb - za)
            zs = [r["z0"], r["z1"]]
            prism_zy(r["x0"], r["x1"], [(zs[0], yz(zs[0])), (zs[1], yz(zs[1])), (zs[1], yz(zs[1]) + 0.2), (zs[0], yz(zs[0]) + 0.2)], CEIL(r["ceil"]), "ceil_" + k)
            lo, hi = sorted(zs, key=yz)
            for xa, xb in ((r["x0"] - 0.2, r["x0"] + 0.2), (r["x1"] - 0.2, r["x1"] + 0.2)):
                prism_zy(xa, xb, [(zs[0], cy), (zs[1], cy), (zs[1], yz(zs[1])), (zs[0], yz(zs[0]))], WALL(), "gable_" + k)
            top_end = hi
            if yz(top_end) > cy + 0.01:   # the end wall on the high side rises to meet the ceiling
                prism_zy(r["x0"] - 0.2, r["x1"] + 0.2, [(top_end - 0.2, cy), (top_end + 0.2, cy), (top_end + 0.2, yz(top_end)), (top_end - 0.2, yz(top_end))], WALL(), "gable_end_" + k)
        else:
            box(r["x0"], r["x1"], cy, cy + 0.2, r["z0"], r["z1"], CEIL(r["ceil"]), "ceil_" + k)


def build_entry_and_stairs():
    d = SUNK["d"]
    box(SUNK["x0"], SUNK["x1"], -d - 0.5, -d, SUNK["z0"], SUNK["z1"], FLOOR("tileGray"), "floor_sunk")
    edge = flat("sunkEdge", hex_rgba("#d8d2c6"))
    box(SUNK["x0"] - 0.08, SUNK["x0"], -d, 0, SUNK["z0"], SUNK["z1"], edge, "sunk_edge")
    box(SUNK["x0"], SUNK["x1"], -d, 0, SUNK["z0"] - 0.08, SUNK["z0"], edge, "sunk_edge")
    ax0, ax1, bx0, bx1 = 16.9, 20.0, 14.0, 16.7
    ra = (7.5 + d) / 10
    sz, td = 36.67, (46 - 36.67) / 10   # stairs start 8 in past the sunken edge; treads are 11.2 in deep
    for i in range(10):
        top = -d + (i + 1) * ra
        box(ax0, ax1, top - 0.15, top, sz + i * td, sz + (i + 1) * td, STAIR(), "tread")
        box(ax0, ax1, -d + i * ra, top - 0.15, sz + i * td, sz + i * td + 0.08, RISER(), "riser")
        box(ax0, ax1, top - 0.15 - ra, top - 0.15, sz + i * td + 0.08, sz + (i + 1) * td, RISER(), "stair_under")   # white solid under each tread
    for j in range(4):
        top = 7.5 + (j + 1) * 0.625
        box(bx0, bx1, top - 0.15, top, 45 - j, 46 - j, STAIR(), "tread")
        box(bx0, bx1, 7.5 + j * 0.625, top - 0.15, 45.92 - j, 46 - j, RISER(), "riser")
        box(bx0, bx1, top - 0.15 - 0.625, top - 0.15, 45 - j, 45.92 - j, RISER(), "stair_under")
    box(bx0, 20, 7.1, 7.35, 46, 50, RISER(), "landing")
    box(bx0, 20, 7.35, 7.5, 46, 50, STAIR(), "landing")
    box(bx0, bx1, 9.2, 9.85, 35, 43, RISER(), "bridge")
    box(bx0, bx1, 9.85, 10, 35, 43, STAIR(), "bridge")


# ---------------------------------------------------------------- finishing
def meshes():
    return [o for o in bpy.context.scene.objects if o.type == "MESH"]


def bevel_all():
    for o in meshes():
        d = o.dimensions
        w = min(BEVEL, 0.3 * min(d.x, d.y, d.z))
        if w < 0.004:
            continue
        md = o.modifiers.new("bevel", "BEVEL")
        md.width = w
        md.segments = 1
        md.limit_method = "ANGLE"
        md.angle_limit = 0.5236
        bpy.context.view_layer.objects.active = o
        bpy.ops.object.modifier_apply(modifier="bevel")


def join_by_material():
    groups = {}
    for o in meshes():
        groups.setdefault(o.active_material.name, []).append(o)
    for name, objs in groups.items():
        bpy.ops.object.select_all(action="DESELECT")
        for o in objs:
            o.select_set(True)
        bpy.context.view_layer.objects.active = objs[0]
        bpy.ops.object.join()
        bpy.context.active_object.name = "shell_" + name


def box_project_uvs():
    """World-space box projection. One UV unit = UV_SCALE[material] feet."""
    for o in meshes():
        scale = UV_SCALE.get(o.active_material.name, 4.0)
        me = o.data
        layer = me.uv_layers.get("UVMap") or me.uv_layers.new(name="UVMap")
        for poly in me.polygons:
            nx, ny, nz = (abs(poly.normal.x), abs(poly.normal.y), abs(poly.normal.z))
            for li in poly.loop_indices:
                v = me.vertices[me.loops[li].vertex_index].co
                if nz >= nx and nz >= ny:
                    uv = (v.x, v.y)
                elif nx >= ny:
                    uv = (v.y, v.z)
                else:
                    uv = (v.x, v.z)
                layer.data[li].uv = (uv[0] / scale, uv[1] / scale)


def lightmap_uvs():
    """Second UV set, unwrapped and packed into one shared atlas for baking in Phase 3."""
    objs = meshes()
    for o in objs:
        lm = o.data.uv_layers.new(name="UV_Lightmap")
        o.data.uv_layers.active = lm
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=1.15, island_margin=0.001)
    bpy.ops.uv.pack_islands(margin=0.002)
    bpy.ops.object.mode_set(mode="OBJECT")
    for o in objs:   # keep UVMap first in the export so it becomes TEXCOORD_0
        o.data.uv_layers.active = o.data.uv_layers["UVMap"]


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    walls = build_walls()
    build_rooms()
    build_entry_and_stairs()
    pieces = len(meshes())
    bevel_all()
    join_by_material()
    box_project_uvs()
    lightmap_uvs()
    objs = meshes()
    tris = sum(len(o.data.polygons) for o in objs)
    print("BUILD_OK wall_segments=%d pieces=%d objects=%d faces=%d materials=%d" % (walls, pieces, len(objs), tris, len(bpy.data.materials)))


if __name__ == "__main__":
    main()

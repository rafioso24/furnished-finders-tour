"""Phase 3: bake lighting for the house shell, one lightmap per mood.

Run from the repo root:  blender -b --python blender/bake.py
Writes tour/lightmaps/<mood>.png (one shared atlas for all shell objects, UV_Lightmap).

What is baked: sun and sky light that enters through the windows, with bounces and
ambient occlusion (Cycles DIFFUSE bake, direct + indirect, no color).
The PNG stores irradiance / scale as 8-bit linear. scale is in tour/lightmaps/meta.json. The viewer multiplies it back.
What is not baked: furniture and props (they are still built in the browser).
"""
import json
import json
import math
import os
import sys

import bpy
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
sys.path.insert(0, HERE)
import build  # noqa: E402

SIZE = int(os.environ.get("BAKE_SIZE", "2048"))
SAMPLES = int(os.environ.get("BAKE_SAMPLES", "48"))
META = {}
OUT = os.path.join(ROOT, "tour", "lightmaps")

# Directions to the sun in tour coordinates (x east / kitchen side, y up, z south / front yard), from the real sun path
# in main.js sunVec(): Miami lat 25.8 N, mid-January, day = 12:30 solar, golden hour = 16:12 solar.
# Blender uses (x, -z, y).
import math as _m
def sun_vec(hour, lat=25.8, dec=-21.0):
    phi, d, H = _m.radians(lat), _m.radians(dec), _m.radians((hour - 12) * 15)
    el = _m.asin(_m.sin(phi) * _m.sin(d) + _m.cos(phi) * _m.cos(d) * _m.cos(H))
    az = _m.atan2(_m.sin(H), _m.cos(H) * _m.sin(phi) - _m.tan(d) * _m.cos(phi))
    return (-_m.sin(az) * _m.cos(el), _m.sin(el), _m.cos(az) * _m.cos(el))
MOODS = {
    "day":    dict(sun=sun_vec(12.5),  sun_color=(1.0, 0.97, 0.92), sun_strength=4.0,
                   sky=(0.55, 0.72, 1.0), sky_strength=1.1, lamp=0),
    "golden": dict(sun=sun_vec(16.2), sun_color=(1.0, 0.56, 0.29), sun_strength=3.2,
                   sky=(1.0, 0.62, 0.55), sky_strength=0.55, lamp=2500),
}


def shell():
    return [o for o in bpy.data.objects if o.type == "MESH" and o.name.startswith("shell_")]


def to_blender(v):
    x, y, z = v
    return Vector((x, -z, y)).normalized()


def setup_scene():
    sc = bpy.context.scene
    sc.render.engine = "CYCLES"
    sc.cycles.device = "CPU"
    sc.cycles.samples = SAMPLES
    sc.cycles.use_denoising = True
    sc.cycles.bake_type = "DIFFUSE"
    sc.render.bake.use_pass_direct = True
    sc.render.bake.use_pass_indirect = True
    sc.render.bake.use_pass_color = False
    sc.render.bake.margin = 6
    # glass would block the sun in the bake, so hide it
    for o in shell():
        if "glass" in o.name.lower():
            o.hide_render = True
    # ground plane so light bounces off the yard and street
    bpy.ops.mesh.primitive_plane_add(size=600, location=(10, -30, -0.05))
    g = bpy.context.active_object
    g.name = "bake_ground"
    m = bpy.data.materials.new("bake_ground")
    m.use_nodes = True
    m.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (0.25, 0.3, 0.18, 1)
    g.data.materials.append(m)
    # world
    w = bpy.data.worlds.new("bake_world")
    w.use_nodes = True
    sc.world = w
    # sun
    ld = bpy.data.lights.new("bake_sun", "SUN")
    ld.angle = math.radians(1.2)
    so = bpy.data.objects.new("bake_sun", ld)
    sc.collection.objects.link(so)
    return so, w


def add_furniture():
    """Furniture saved from the browser (?export=1) casts shadows and bounces color. It is not baked itself."""
    f = os.path.join(HERE, "export", "furniture.glb")
    if not os.path.exists(f) or os.environ.get("BAKE_FURNITURE") == "0":
        print("FURNITURE_SKIPPED")
        return []
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=f)
    new = [o for o in bpy.data.objects if o not in before]
    print("FURNITURE_OK", len([o for o in new if o.type == "MESH"]), "meshes")
    return new


def add_lamps():
    f = os.path.join(HERE, "export", "lamps.json")
    lamps = []
    if os.path.exists(f):
        for x, y, z in json.load(open(f)):
            ld = bpy.data.lights.new("bake_lamp", "POINT")
            ld.color = (1.0, 0.68, 0.37)
            ld.shadow_soft_size = 0.4
            ld.energy = 0
            lo = bpy.data.objects.new("bake_lamp", ld)
            lo.location = (x, -z, y - 0.2)
            bpy.context.scene.collection.objects.link(lo)
            lamps.append(lo)
    return lamps


def make_target_image(name):
    img = bpy.data.images.new(name, SIZE, SIZE, alpha=False, float_buffer=True)
    img.colorspace_settings.name = "Non-Color"
    for o in shell():
        for slot in o.material_slots:
            nt = slot.material.node_tree
            node = nt.nodes.new("ShaderNodeTexImage")
            node.image = img
            node.name = "bake_target"
            nt.nodes.active = node
    return img


def remove_target_nodes():
    for m in bpy.data.materials:
        if m.node_tree and "bake_target" in m.node_tree.nodes:
            m.node_tree.nodes.remove(m.node_tree.nodes["bake_target"])


def bake(mood, cfg, sun, world, lamps):
    d = to_blender(cfg["sun"])
    sun.rotation_euler = d.to_track_quat("Z", "Y").to_euler()   # light shines along -Z, so Z points at the sun
    sun.data.color = cfg["sun_color"]
    sun.data.energy = cfg["sun_strength"]
    bg = world.node_tree.nodes["Background"]
    bg.inputs["Color"].default_value = (*cfg["sky"], 1)
    bg.inputs["Strength"].default_value = cfg["sky_strength"]
    for lo in lamps:
        lo.data.energy = cfg.get("lamp", 0)
    img = make_target_image("lm_" + mood)
    # bake onto the lightmap UV set
    targets = [o for o in shell() if not o.hide_render]
    bpy.ops.object.select_all(action="DESELECT")
    for o in targets:
        o.data.uv_layers.active = o.data.uv_layers["UV_Lightmap"]
        o.select_set(True)
    bpy.context.view_layer.objects.active = targets[0]
    bpy.ops.object.bake(type="DIFFUSE")
    # scale to 8 bit: divide by the 99th percentile so the dark interior keeps its precision
    px = list(img.pixels)
    lum = sorted(0.3 * px[i] + 0.6 * px[i + 1] + 0.1 * px[i + 2] for i in range(0, len(px), 4 * 7) if px[i] + px[i + 1] + px[i + 2] > 0)
    scale = max(lum[int(len(lum) * 0.99)], 1e-3)
    META[mood] = round(scale, 4)
    for i in range(0, len(px), 4):
        px[i] = min(1.0, px[i] / scale)
        px[i + 1] = min(1.0, px[i + 1] / scale)
        px[i + 2] = min(1.0, px[i + 2] / scale)
        px[i + 3] = 1.0
    out = bpy.data.images.new("out_" + mood, SIZE, SIZE, alpha=False)
    out.colorspace_settings.name = "Non-Color"
    out.pixels = px
    os.makedirs(OUT, exist_ok=True)
    path = os.path.join(OUT, mood + ".webp")   # webp is about 5x smaller than png for these maps
    scn = bpy.context.scene
    scn.render.image_settings.file_format = "WEBP"
    scn.render.image_settings.quality = 92
    scn.render.image_settings.color_mode = "RGB"
    out.save_render(path, scene=scn)
    for o in targets:   # keep UVMap first for export
        o.data.uv_layers.active = o.data.uv_layers["UVMap"]
    remove_target_nodes()
    print("BAKE_OK", mood, path, os.path.getsize(path), "bytes")


def main():
    build.main()
    sun, world = setup_scene()
    add_furniture()
    lamps = add_lamps()
    only = os.environ.get("BAKE_MOOD")
    for mood, cfg in MOODS.items():
        if only and mood != only:
            continue
        bake(mood, cfg, sun, world, lamps)
    old = json.load(open(os.path.join(OUT, "meta.json"))) if os.path.exists(os.path.join(OUT, "meta.json")) else {}
    old.update(META)
    json.dump(old, open(os.path.join(OUT, "meta.json"), "w"))


main()

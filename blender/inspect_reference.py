"""Import blender/reference.glb and print scene size. Run: blender -b --python blender/inspect_reference.py"""
import bpy, os, mathutils
here = os.path.dirname(os.path.abspath(__file__))
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=os.path.join(here, "reference.glb"))
objs = [o for o in bpy.context.scene.objects if o.type == "MESH"]
lo = mathutils.Vector((1e9,) * 3); hi = mathutils.Vector((-1e9,) * 3)
for o in objs:
    for c in o.bound_box:
        w = o.matrix_world @ mathutils.Vector(c)
        lo = mathutils.Vector(map(min, lo, w)); hi = mathutils.Vector(map(max, hi, w))
print("MESHES", len(objs), "MATERIALS", len(bpy.data.materials), "IMAGES", len(bpy.data.images))
print("BOUNDS_MIN", tuple(round(v, 2) for v in lo), "BOUNDS_MAX", tuple(round(v, 2) for v in hi))

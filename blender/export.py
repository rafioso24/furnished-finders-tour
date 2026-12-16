"""Build the house, save house.blend, and export tour/house.glb plus tour/collision.json.

Run from the repo root:  blender -b --python blender/export.py
Then compress:           npx @gltf-transform/cli optimize tour/house.glb tour/house.min.glb --compress meshopt --texture-compress false
"""
import json
import os
import sys

import bpy

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
sys.path.insert(0, HERE)
import build  # noqa: E402

build.main()
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(HERE, "house.blend"))

glb = os.path.join(ROOT, "tour", "house.glb")
bpy.ops.export_scene.gltf(filepath=glb, export_format="GLB", export_yup=True, export_apply=True)
print("EXPORT_OK", glb, os.path.getsize(glb), "bytes")

# Phase 0 collision: the 88 rects recorded from main.js. Phase 1 replaces these with
# rects computed from the Blender walls and furniture footprints.
shell = json.load(open(os.path.join(HERE, "shell.json")))
out = {"source": "main.js COL (phase 0)", "units": "feet", "rects": shell["col"]}
json.dump(out, open(os.path.join(ROOT, "tour", "collision.json"), "w"))
print("COLLISION_OK", len(shell["col"]), "rects")

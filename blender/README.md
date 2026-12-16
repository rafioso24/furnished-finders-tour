# Blender pipeline (Phase 0)

1 Blender unit = 1 foot. Tour (x, y, z) maps to Blender (x, -z, y). The glTF export maps it back.

Rebuild and export (from the repo root):

1. `blender -b --python blender/export.py` writes `tour/house.glb`, `tour/collision.json` and `blender/house.blend`.
2. `npx @gltf-transform/cli optimize tour/house.glb tour/house.min.glb --compress meshopt --texture-compress false`
3. Serve `tour/` and open `phase0.html` (add `?file=house.min.glb` for the compressed file).

Files:

- `shell.json`: rooms, 14 walls with openings, SUNK, and 88 collision rects, recorded from `tour/main.js`. Input to `build.py`.
- `build.py`: walls, floors, ceilings, sunken entry and stairs, as flat-colour boxes.
- `export.py`: build, save, export, write collision.
- `reference.glb`: 52 MB export of the old code-built scene (git-ignored). A tracing layer only.
- `inspect_reference.py`: prints mesh count and bounds of `reference.glb`.

Not done yet: windows and door leaves, roof, furniture, yard, lightmap UVs, collision computed from Blender.

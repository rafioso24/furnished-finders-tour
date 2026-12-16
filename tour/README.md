# Run the tour

1. Open a terminal in this folder.
2. Run `python3 -m http.server 8765`.
3. Open http://127.0.0.1:8765/index.html

No build step. Three.js r180 is in `vendor/`. The house is built in code in `main.js`. Units are feet.

## Pool & Clubhouse (Blender)

The clubhouse, pools, tennis courts, game room, and the lake terrain between the house and the clubhouse come from `community.glb`. Spots, collision boxes, and hotspots come from `community.json`. Both files are built by `blender/build_community.py`. To rebuild, run this from the project root:

`/Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --python blender/build_community.py -- tour`

The clubhouse sits about 1,240 ft north-northeast of the house, placed from the owner's map. The Rooms menu entry "Pool & Clubhouse ✈" flies over the lake and lands at the pool gate. Any click or key press skips the flight.

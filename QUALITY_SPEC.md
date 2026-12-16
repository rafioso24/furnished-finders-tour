# Tour Quality Upgrade

## Goal

Make the tour look as real as the two reference cabins (Catskill and Desert). Move the house out of code and into Blender, so it gets baked light, real models and real textures. Fix the controls and labels so a guest can find their way on a phone.

## What we learned

Three agents compared the cabins to our tour. The cabins: 28 Catskill frames and 46 Desert frames. Our tour: 14 renders in golden hour (`screenshots/our-tour/`), 14 in day (`screenshots/our-tour-day/`), and 5 UI shots (`screenshots/our-tour-ui/`).

1. **The gap is light, not polygons.** The Desert cabin is as low-poly as ours. It wins on tone mapping, light pools, contact shadows, sky and plant density.
2. **The Catskill cabin also wins on surfaces.** It uses photo-scanned textures, leaf-card trees, grass blades and real gloss.
3. **Our strengths are worth keeping.** Wood ceilings, fence grain, the hutch, sun shadows through windows and the louvered doors read well. Match them in Blender.
4. **Day mode shows the gaps more.** Rooms wash to near white. Furniture floats. Trees and lawn look like toys.

## Measured causes

| Gap | Cause in our code |
|---|---|
| Clipped whites, pink wash | No tone mapping (`tour/main.js:8-11`) |
| Flat rooms | Ambient 0.9 + hemisphere 0.95 fill (`main.js:16`). Golden hour cuts it to 0.5 + 0.6 (`main.js:1495-1497`) |
| No contact shadows | No AO pass, no `aoMap` (0 in file) |
| No gloss or reflection | 60 Lambert, 30 Basic, 0 Standard materials. `mat()` at `main.js:160` |
| Dark fixtures | About 4 real lamp lights. Pendants, sconces, drums are glow meshes only (`main.js:366, 1129, 1259`) |
| Plain sky | 4x256 gradient on a sphere (`main.js:452-454`). No fog |
| Toy plants | Bougainvillea is 108 icosahedra (`main.js:474-478`). Lawn is flat with 26 patches (`main.js:327`) |
| Pixelated tile | Canvas textures 64 to 512 px, anisotropy 4 (`main.js:24-29`) |

## How it will work

1. **Blender builds the house.** Python scripts in `blender/` build the whole scene. Claude runs them headless with `blender -b --python`. The scripts are the source of truth, not a hand-edited `.blend` file. Every change is a script change that can be re-run and reviewed.
2. **One unit is one foot.** This matches `main.js` today, so the spots, collision and regions keep their numbers.
3. **Blender exports `tour/house.glb`.** It holds the geometry, PBR materials and a second UV set for lightmaps. `gltf-transform` (Node is installed) compresses it with meshopt and KTX2.
4. **Light is baked per mood.** Cycles bakes the full light (sun, sky, lamps, bounce and contact shadow) into lightmaps. There is one set for golden hour and one for day. The viewer swaps them when the mood changes, and crossfades between them.
5. **The viewer keeps the logic.** `main.js` keeps the controls, collision, spots, regions, hotspots, menu, gallery and mood toggle. It stops building geometry. The house, yard and furniture code (most of the 1,553 lines) is removed.
6. **Collision comes from Blender.** Blender exports walls and furniture footprints as `tour/collision.json`. This replaces the hand-written `COL` table, so walls and blockers always match.

## What we build

Six phases. Each ends with a re-render of all 14 spots in both moods, compared against the cabin frames and the previous phase. Day counts are estimates.

### Phase 0. Pipeline (about 2 to 3 days)

1. Export the current scene from the browser with `GLTFExporter` to `blender/reference.glb`. It is a tracing layer for sizes and positions only.
2. Write `blender/build.py`. It clears the scene, runs one module per part (shell, rooms, yard, props, lights), and saves `house.blend`.
3. Write `blender/export.py`. It exports `house.glb` and `collision.json`, then runs `gltf-transform`.
4. Change `main.js` to load `house.glb` with `GLTFLoader`, `KTX2Loader` and `MeshoptDecoder`. Read `collision.json` in place of `COL`.
5. Add a render script: open the tour headless, teleport to each spot, and save the 14 renders. Use the receiver pattern from this session on a free port.
6. Check: the walls-only Blender house loads, walking and stairs work, and every spot lands in the right room.

### Phase 1. Shell and surfaces (about 4 to 6 days)

1. Build walls with real thickness, door and window openings, frames, sills, baseboards, crown trim and the stairs. Bevel every exposed edge (about 0.02 ft).
2. Apply CC0 PBR texture sets from ambientCG and Poly Haven at 1K to 2K. Each has colour, normal and roughness maps. Cover these surfaces: floor tile, wall plaster, bath tile, mosaic strip, wood ceilings and beams, stucco, brick walk, fence, roof, road and sidewalk.
3. Unwrap UVs at real-world scale so textures never stretch. Add a lightmap UV set on every static mesh.
4. Make glass and mirrors real: glass with transmission, mirrors fully reflective.
5. Fix these known glitches in the rebuild:
   - the floating door handle on the landing
   - the louver mesh holes
   - the "Dining" label at the Kitchen spot (`main.js:1276-1293`)

### Phase 2. Furniture, props and outdoors (about 4 to 6 days)

1. Use CC0 models from Poly Haven, Kenney and Quaternius for the sofa, beds, chairs, tables, lamps, plants and kitchen items. Keep a model only if a side-by-side render beats ours and it matches the listing photos.
2. Model what no library has, matched to the listing photos: the hutch, the chandelier, the vanity, the closet shelves and the louvered doors.
3. Make soft goods with cloth: bedding, pillows, curtains and the throw. Use Blender's cloth simulation, then apply it as a mesh.
4. Use the listing photo crops for art and rugs at the highest resolution we have.
5. Build the yard: leaf-card palms and bougainvillea, a lawn with grass blades scattered by geometry nodes, ground cover, leaf litter, and the lake.
6. Add a distant ring of trees and rooftops so the horizon is never a hard line.

### Phase 3. Light and bake (about 3 to 4 days)

1. **Sky:** use Blender's sky texture or a CC0 HDRI, set per mood. Golden hour gets a low, warm sun. Day gets a high, neutral sun.
2. **Lamps:** add an area or point light at every pendant, sconce, ceiling drum and lamp. Golden hour turns them on. Day turns them off or low.
3. **Bake:** run Cycles on the Metal GPU, denoised, into lightmap atlases. Target 1K to 2K per room for each mood.
4. **Glow:** keep emissive surfaces (bulbs, lamp shades) as emissive in the export, so the viewer can bloom them.
5. **Viewer:**
   - Turn on `ACESFilmicToneMapping` or `AgX`, with a per-mood exposure.
   - Remove the ambient and hemisphere fill.
   - Set a reflection environment from the same sky.
   - Add `UnrealBloomPass` with a high threshold.
   - Swap lightmaps on the mood toggle.
6. Check: no clipping to pure white, contact shadows under every piece of furniture, and warm pools of light under every fixture in golden hour.

### Phase 4. Controls and labels (about 3 to 4 days)

1. Fix the 390 px phone layout:
   - Wrap the title, and shrink Book to an icon.
   - Move Rooms and Photos into one bottom row.
   - Move the help hint below the room pill.
   - Hide the footnote behind an "i" button.
2. Replace the floor ovals with 56 px ring-and-dot hotspots. Show a label pill on hover or within 6 ft.
3. Add a "?" button. It opens a help card with the 4 gestures: drag, W A S D or pad, tap a ring, Escape. The card shows once on first load.
4. Add info cards for 8 to 10 spots: a 90 px thumbnail, a title, 1 to 2 lines, one button and a close X.
5. Add icon buttons: rooms and photos at bottom left, overview at bottom center, reset and fullscreen at bottom right. Show the D-pad on touch devices only (`pointer: coarse`), with buttons at 44 px or more.
6. Make the room pill 14 px with 0.85 alpha. Show the level, as in "Upstairs · Master bedroom".
7. Highlight the active room in the menu and scroll to it.
8. Accessibility:
   - `aria-label` on all 14 buttons
   - `role="dialog"` and `aria-expanded` on the menu and gallery
   - Escape closes the menu
   - `:focus-visible` outlines
   - honour `prefers-reduced-motion`
9. Optional: add a 120 px floor-plan minimap with a position dot and tap to teleport. It reuses `REGIONS` and `SPOTS`.

### Phase 5. Accuracy pass from the new photos (about 3 to 4 days, last)

The 11 new interior photos are in `photos/interior-2/`. Use them to correct the model against the real house after the look is settled. Check every item against the photo named in brackets.

1. **Paintings.** Replace the blurry art crops with sharp textures from the three painting photos. Correct the perspective in Blender or with a script so each canvas is flat and square-on. Keep the real frames:
   - [01] white pitcher with red hibiscus: black beaded frame, white mat, thin green inner mat
   - [02] white pitcher with fruit and yellow curtains, signed "01": same frame style
   - [03] large still life with calla lilies, fish, grapes and bread basket, signed "02": thin black frame, no mat
2. **Stairs.** [04, 06, 07] Treads are honey pine with visible knots. Risers are white. The handrail is honey wood with black square balusters. A black net covers the rail and is optional. The landing floor is glossy knotty pine boards. The upper hall floor is dark glossy plank.
3. **Walls.** [04 to 11] Walls have a heavy knockdown stucco texture, white to warm gray. Re-check the plaster set against these photos. Baseboards are plain white, about 4 in. Door casings are white and flat.
4. **Ceilings and beams.** [04, 05, 10, 11] The cedar ceiling has narrow tongue-and-groove planks with knots and a honey to amber tone. Beams are white, rough-sawn or stucco-faced, and thick. The ceiling over the high living room slopes. Check beam sizes and spacing against these photos before baking.
5. **Loft storefront.** [04, 10] Four black-framed panels with sheer white curtains behind. Confirm the frame is thin and the panels are equal.
6. **Hall fixtures.** [04, 11] The wall sconce is a black rectangular backplate with a clear glass bar. Add it with a real light. Add the light switch next to it.
7. **Doors.** [04, 11] The two doors to the loft hall are white French doors with frosted glass and black round knobs.
8. **Louvered closets.** [08, 09] Bifold louvered doors with round white knobs. Each pair is two leaves. The row steps in and out. A Nest thermostat and a switch sit on the wall between two door groups.
9. **High living room.** [05, 10] An 8-blade ceiling fan with dark blades and a brushed-nickel rod and motor. Roller shades cover the tall windows. The hutch is stained wood with shaker doors. The floor is light tile. Check these against the model.
10. **Report.** Write a short list of every difference found and fixed, and every one left, with the photo number.

## Requirements

1. 30 fps or better on a recent phone. Baked light should make this easier than today. Measure after Phase 0 and Phase 3.
2. `house.glb` plus both lightmap sets under 40 MB. This is an estimate. Load the house first and the second mood's lightmaps in the background.
3. Loads in under 5 seconds on 4G to a first walkable view (from SPEC.md, still to be measured).
4. All assets are CC0 or owned by me.
5. No visible clipping to pure white in any of the 28 renders.
6. Every piece of furniture touching the floor shows a contact shadow.
7. Room sizes stay as they are in `main.js` today, unless I correct them.

## Acceptance check

1. Claude re-renders the 14 spots in both moods after each phase. Save them to `screenshots/phase-N/`.
2. An agent compares them side by side with the cabin frames and the previous phase. It lists what improved and what did not.
3. I review the renders and the phone layout on my own phone.

## Out of scope

1. Night mode.
2. Season toggle.
3. Animated fire, steam and smoke.
4. Video record button.

## Decisions (made 2026-12-16)

1. Golden hour stays the default mood. Day stays as the toggle.
2. Download free CC0 PBR textures.
3. Import CC0 furniture models where they look better than ours.
4. Blender 5.3.1 is installed (2026-12-16) at `/Applications/Blender.app`, with `blender` on the PATH. It runs headless, and Cycles can use the Metal GPU.
5. The house moves fully into Blender. The code-built house is retired after Phase 0 passes.

## Risks

1. **Rebuild time.** About 19 to 27 days in total, with Phase 5, as an estimate. The current tour stays live until the Blender version beats it in side-by-side renders.
2. **Script-only modeling.** It is slow for curved, soft shapes. CC0 models and cloth simulation cover most of these.
3. **Lightmaps.** Seams and leaks show if lightmap UVs overlap. Bake at a padding of 4 px or more and check every room.
4. **The front door moves.** Its baked shadow will be wrong while it is open. Keep it as a live-lit object.
5. **Two lightmap sets double texture memory.** If phones struggle, drop day lightmaps to half resolution.
6. **Bake time.** Expect minutes per room on the GPU. A full rebuild and bake may take 30 to 60 minutes, as an estimate.

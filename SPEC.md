# 3D Walkthrough for the Furnished Finder Listing

## Goal

A guest opens one link and walks through my house in 3D. They see the layout before they book. No Astra. We build it here.

## Reference

The model for this is [Desert Villa, Joshua Tree](https://apriljp.github.io/joshua-tree-3d-tour/), a tour built from an Airbnb listing. It is someone else's work. We copy the pattern, not the code, model, or images.

Facts from the page source (downloaded and read):

1. It is a static site. No backend. It loads from GitHub Pages.
2. `index.html` is 20 KB. It holds the page text, CSS, and the buttons.
3. `tour.js` is 618 KB. It is Three.js (r180) bundled with the tour code.
4. `scene.bin` is 7.2 MB, gzip-compressed. It is a custom scene file, not a standard glTF. The room geometry is baked into it.
5. The model is an independent Blender build "based on a rental listing". The page says layout and sizes are approximate.
6. Controls: drag to look. W A S D, arrow keys, or an on-screen pad to walk. Room markers in the scene. A room menu with thumbnails at lower left. A gallery of Blender renders. A button that records a square MP4 of the tour.
7. It has a loading screen with a progress bar and a link back to the Airbnb listing.

## What we build

Same shape, my house:

1. **Model.** One 3D model of the house, built in Blender from the listing photos, floor plan, and my own measurements. Exported as a compressed glTF (`house.glb`).
2. **Viewer.** A static page using Three.js. Walk with keys or an on-screen pad. Drag to look. Room markers. Room menu with thumbnails.
3. **Gallery.** Blender renders of each room.
4. **Link out.** A "Book on Furnished Finder" button to the listing.
5. **Hosting.** GitHub Pages or any static host. One URL.

## Inputs I must supply

1. Furnished Finder listing URL.
2. All listing photos (or I give permission to pull them).
3. Floor plan or room sizes. A tape-measure sketch is enough.
4. Extra photos of any room the listing hides (closets, hallways, yard).

## Build steps

1. Claude pulls the photos and tags them by room.
2. Claude drafts a floor plan from photos and my sizes. I correct it.
3. Claude builds the shell in Blender: walls, floors, doors, windows. Checks it against the plan.
4. Claude adds furniture and finishes from the photos. Room by room.
5. Claude exports `house.glb`, compressed with Draco or meshopt. Target under 10 MB.
6. Claude writes the viewer: scene load, walk controls, markers, room menu, loading bar, phone pad.
7. Claude bakes lighting so phones run it smoothly. Target 30 fps or better on a recent phone (to measure).
8. I review every room against the real house. I list what is wrong.
9. Claude fixes it and publishes a private link. I choose who gets it.

## Requirements

1. Loads in under 5 seconds on a phone on 4G (target, to be measured).
2. No login for the guest.
3. Every room in the listing is in the tour.
4. Room labels show while walking.
5. A visible note: "3D model based on the listing. Layout and sizes are approximate."

## Risks

1. Listing photos show 10 to 30 views. Hidden spaces get guessed. I must review each room.
2. Wrong sizes can mislead a guest. Use my real measurements where I have them.
3. Blender tools may not be installed here. Check first. If missing, build the model in code with Three.js primitives instead.
4. Furnished Finder may block embeds. Host the tour on my own page and link from the listing.
5. I need to own or have rights to the photos I use as texture.

## Out of scope

1. Video record button. Not wanted.

## Decisions for me

1. Do I have a floor plan or room sizes?
2. Is Blender installed on this Mac? Claude can check.

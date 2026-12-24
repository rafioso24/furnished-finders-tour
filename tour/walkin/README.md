# Living room walk-in

A scroll-driven walk from the street, through the front door, into the living room.
Scrolling plays `assets/walk.mp4` frame by frame, forward and back.

The scroll engine comes from [Motionsites-AI/gym-flythrough](https://github.com/Motionsites-AI/gym-flythrough) (MIT).
The film is rendered from our own 3D tour (`../main.js`), so it shows the real layout.

## Run it

From `tour/`: `python3 -m http.server 8765`, then open http://localhost:8765/walkin/.
It needs a server because a worker fetches the film.

## Rebuild the film

1. Serve `tour/` on port 8765.
2. `npm i playwright-core` somewhere, then `node render.mjs <frames-dir>` (uses installed Google Chrome, 151 frames at 1920x1080).
3. `ffmpeg -framerate 25 -i <frames-dir>/f%04d.jpg -c:v libx264 -pix_fmt yuv420p -crf 20 -preset slow -an -movflags +faststart assets/walk.mp4`
4. Rename the one `colr` box to `free` (mp4box.js 0.5.2 warns on it): `python3 -c "p='assets/walk.mp4';d=open(p,'rb').read();open(p,'wb').write(d.replace(b'colr',b'free',1))"`
5. Copy frame 0 to `assets/poster.jpg`.

The camera path is the `K` keyframe list in `render.mjs`. If the film length changes, retune `KEYS` in `index.html`.

## Photoreal version later

Use 4 frames from this film as start and end stills (street, door, entry, living room) in an image-to-video model with start and end frames, then replace `assets/walk.mp4` and `assets/poster.jpg`.

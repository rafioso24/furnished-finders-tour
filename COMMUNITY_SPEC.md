# Community Center in the 3D Tour

## Goal

A guest walks out of the house, crosses the street, and tours the community center. They see the pool, tennis courts, and game room before they book. The listing sells "Pool & Gym", so this area matters.

## Source photos

The owner has rights to all of these. They carry an "SEFMLS" watermark.

| Photo | Shows |
|---|---|
| 19 | Aerial of the pool. L-shaped pool, round kids' pool, 2 thatched tiki huts, white loungers, teal umbrellas, black lamp posts, clubhouse behind |
| 20 | Straight-down aerial. Pool, round kids' pool, small round spa, tiki huts, 4 tennis courts to the left, playground, parking to the right |
| 21 | Aerial from the side. Courts, clubhouse, pool, parking lot, lake behind |
| 22 | Aerial of the clubhouse. Flat grey roof with AC units, dark shingle mansard, cream stucco, brown band, gate to the lawn |
| 23 | Tennis courts at ground level. Blue courts, green apron, tall grey light poles, dark windscreen fence, white benches, palms |
| 25 | Billiards room. 3 pool tables, blue-grey walls, white wainscot, box pendant lights, tropical-print sofas, dark wood double doors |
| 26 | Game room. Ping pong table, air hockey, foosball, white stone wall, diagonal cedar wall, slate tile floor, white beams, recessed lights, exercise bike |
| 27 | Pool at ground level. Tan tile coping, lane lines, lane rope, steps with steel rails, "5 FT" marker, tiki hut with tables |

Photo 24 (lake at sunset) is not part of this work.

## Where it goes in the tour

The clubhouse is 0.25 miles from the townhome. Guests do not walk there. They teleport from the Rooms menu.

The model sits about 650 ft from the house in model space, inside the sky dome (radius 900 ft). A true 1,320 ft gap would push it outside the sky. Guests never see the gap, because they teleport. The on-screen note says layout and sizes are approximate.

## Layout

Sizes are estimates from the aerial photos, using a 6 ft lounge chair and a 78 ft tennis court as rulers.

1. **Entry.** Lawn, a short concrete path, and a sign "Pool & Clubhouse" over the pool gate.
2. **Pool deck.** Tan pavers, about 90 x 100 ft. Black metal fence with a gate.
3. **Main pool.** L-shaped. Long arm about 60 x 24 ft. Short arm about 26 x 24 ft. Tan coping, blue lane lines on the floor, one lane rope, steps with 2 steel rails, a "5 FT" marker.
4. **Kids' pool.** Round, about 12 ft across, tan coping.
5. **Spa.** Round, about 7 ft across, by the far tiki hut.
6. **Tiki huts.** 2 round thatched roofs on wood posts, about 16 ft across. Tables and chairs under the far one.
7. **Deck dressing.** About 24 white loungers, 8 teal umbrellas (mostly closed), 4 black lamp posts, palms, a green hedge on the parking side.
8. **Tennis courts.** 4 courts in a 2 x 2 block, left of the pool. Each court is 36 x 78 ft, blue with white lines, on a green apron. Nets, 8 grey light poles, dark windscreen fence about 10 ft tall, 2 white benches.
9. **Clubhouse.** Behind the pool, about 80 x 30 ft, 2 floors, about 20 ft tall. Cream stucco, brown band at the roofline, dark shingle mansard on the corners, dark teal windows, flat grey roof with 3 AC units.
10. **Billiards room** (inside, left half). 3 pool tables, blue-grey walls, white wainscot and crown molding, 5 white box pendants, grey carpet, 2 tropical-print sofas, dark wood double doors, a framed photo and a wall clock.
11. **Game room** (inside, right half). Ping pong table, air hockey table, foosball table, exercise bike. White stone wall on the far side, diagonal cedar boards on the side wall, dark slate tile floor with a brown carpet patch, white ceiling beams with recessed lights.

Not in scope: the gym (no photo), the parking lot detail, the playground (seen only from the air), the second floor of the clubhouse.

## How guests get there

1. **Rooms menu.** New group "Pool & Clubhouse" with 4 entries: Pool, Tennis courts, Billiards room, Game room. Each uses its photo as the thumbnail.
2. **Photos button.** Shows the matching photos for each spot.
3. **Where label.** Shows "Pool", "Tennis courts", "Billiards room", or "Game room".
4. **Walk.** W A S D and the pad work everywhere on the deck, courts, and clubhouse floor. Guests cannot walk into the pools, through fences, or through walls.
5. **Hotspots.** White circles link the gate, pool deck, tennis courts, clubhouse door, billiards room, and game room. No hotspot links the house to the clubhouse.

## Code plan (as built)

1. `blender/build_community.py` builds the community center and the lake terrain in Blender. It writes `tour/community.glb` and `tour/community.json` (collision boxes, hotspots, spots, palms, flight path).
2. `tour/main.js` loads both files, converts the materials, adds the menu entries, and runs the flight.
3. Tennis courts sit east of the pool and the clubhouse south of it, as on the owner's map.
4. Photos 19 to 23 and 25 to 27 are in `tour/photos/` for the Photos button.

## Performance

I have not measured the current frame rate. I will measure it before and after, on desktop, at the street and at the pool. Target: no more than a 10% drop. Thatch, palms, and fences are the likely cost.

## Done means

1. `node --check` passes on both files. No console errors.
2. Each of the 4 menu entries lands in the right place, and the photos button shows the right photos.
3. A guest can walk from the front door to the game room with keys and with hotspots.
4. Guests cannot walk into either pool or through any wall or fence.
5. The house tour still works. The existing route check passes with no new blocked edges.
6. A screenshot of each area sits next to its photo, and they match in shape, color, and layout.

## Decisions made

0. Build in Blender (owner request). Fly over the lake from the "Pool & Clubhouse" menu entry (owner request, from the map).

1. Teleport to the clubhouse. It is 0.25 miles away.
2. The menu group is named "Pool & Clubhouse".
3. No playground.

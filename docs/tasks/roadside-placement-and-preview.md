# roadside-placement-and-preview

## Goal (user's list, 2026-12-12 evening)

1. Buildings must touch the concrete under them (no flying).
2. A building placed next to a road faces that road.
3. Otherwise prefer facing towards the nearest road.
4. Never lay 2-wide road strips (no accidental car parks).
5. Car park becomes a real buildable asset.
6. "Build a city" wording goes; `build town hall` founds.
7. Boat preview: green on water, red on land.
8. Preview red on overlap / too close (plazas, roads, buildings).
9. Preview shows the plaza + road tiles a build would claim in dark green.
   Preview validity must use the exact same rules as the final click.

## Result

- **Flying fix**: `expandBuildings` seated buildings on the highest of 9
  samples taken at footprint edges — those fall outside the half-open flat
  patches and read raw sloped noise. Now samples each footprint TILE CENTRE
  (strictly inside the cuts); flat-clamp bounds made inclusive in BOTH
  terrain laws (`TerrainField.heightAt` + WGSL `flatClamp`) so the drawn
  ground stays flat to the footprint edge.
- **Facing**: `chooseFacing(kind, anchorFor)` scores the four rots by
  Chebyshev distance from the front plaza to the nearest road (adjacent
  wins), deterministic jitter tie-break, only rots whose footprint+plaza
  fit. Applied in `placeClicked` and `placeAtCoords` unless the user said
  "facing X" (pending.rot = -1 marks auto).
- **Roads**: strip is ONE tile deep beyond the plaza (`roadStripTiles`).
- **Car park**: `car_park` kind — 300 credits, 1/day, 2×2 asphalt pad with
  painted stall lines and a pay booth; gets plaza + road like the rest.
- **Wording**: founding triggers on "town hall" / "city hall" / "found a
  town"; `build town hall at 5,5` founds on the default window at the world
  origin. Random command is now `build a random town`; replies, welcome
  text, suggestions and the agent-bridge doc all say "town".
- **Preview**: `God.previewPlacement(kind, rot, i, j)` returns
  `{ ok, plaza, road }` using `spotInvalid` — the SAME validator the final
  click uses (boats wholly on free water; dock needs water within reach;
  overlap/too-close on buildings, plazas, roads). `HighlightClump` gained a
  third colour (dark green, mode 2) and shows the plaza+road claim tiles.
  `WorldView.beginPlacement` takes a preview callback; page.tsx wires it to
  the God (auto facing re-picked per hover via `facingFor`, so preview and
  placement agree). Founding keeps the renderer's own check (the claim
  still follows the camera).

## Verification

- tsc + next build clean; headless WebGPU screenshot clean (no WGSL errors).
- Rule tests: boat ok on water / blocked on land; dock ok on coast /
  blocked inland; overlap + too-close rejected by preview AND click alike;
  house next to a hand-laid road faces it (rot 2); no 2×2 road blocks after
  placements; car park builds, is concrete, has template.

## Amendment (2026-12-13): level roads

Roads are now cut into the terrain like buildings: every painted road tile
gets its own 1×1 FlatPatch at the tile's lowest corner height — the surface
never leans sideways, while tile-to-tile the road may still climb along its
axis; junction/bend tiles are flat like every tile. A road tile touching a
building's concrete is cut to that terrace's level, so road and building
meet flush. The flats uniform was enlarged from 32 to 512 patches
(`FLATS_CAPACITY` in terrain.ts, shared into the WGSL law and
WorldView.setFlats); heightAt clamps the tile and its recorded elevation
follows the cut. Cuts are applied in `layRoad` (deduped, capacity-guarded,
skipping already-cut tiles).

## Amendment (2026-12-13): road-cost facing

Facing is no longer straight-line distance: `chooseFacing` scores the four
rotations by how many valid new-road squares the connection would take —
exactly the tile list `planRoad` paints for that facing (strip + Dijkstra
path over paintable ground, 2×2-car-park rule included). A facing that
cannot connect at all scores worst; ties break with the deterministic
jitter. `planRoad` now returns `{ tiles, connected }` and no longer
double-counts the strip tile where the path meets it. Facing decisions are
cached per (kind, rot, spot) and invalidated whenever a command runs, a
building is added or roads are laid, so hover previews stay cheap.

## Amendment (2026-12-13, later): road-cost facing REVERTED — straight-line facing + L-split connection

The user found road-cost facing too slow and asked to revert it. What
stands now:

- **Facing** is back to the cheap straight-line rule: `chooseFacing` scores
  the four rotations by Chebyshev distance (`roadDist`) from the front
  plaza tiles to the nearest road, with the deterministic jitter tie-break.
  The facing cache is gone.
- **Road connection** uses the user's recursive L-split algorithm instead
  of Dijkstra. `connectRoad(x1,y1,x2,y2)`: if aligned NS or WE, walk the
  straight line — if it reaches any existing ROAD tile it is connected;
  stop there. On an obstacle, split *before* it at `(px,py) = (cx-dx,cy-dy)`
  and try the two L routes `connectRoadL(px,py,px,y2,x2,y2)` and
  `connectRoadL(px,py,x2,py,x2,y2)`, keeping the shorter (or less
  obstructed) one; each leg recurses the same way. Depth limit 6.
  `connectRoadL` walks the shared straight leg to the corner, then recurses
  on the two remaining aligned legs.
- `planRoad` returns `Array<[number,number]>` again (the
  `{ tiles, connected }` object was part of the reverted scoring). The
  2×2-car-park rule lives in the path-painting loop itself: a tile is only
  pushed if `!makesWide(x,y)`.

Verified: facing picks the straight-line closest road; a road routes
through a gap in a hand-built water wall; 40 placements complete well
under 3s; the 30-seed regression invariants still hold (flats count,
no 2×2 road blocks, boat dockIds).

## Amendment (2026-12-13, later still): compute once, long way around

The user noticed the placement machinery kept running after a building
was placed, and asked that everything be computed once and only once.
Three fixes:

- **Placement ends at the click.** `onPointerEnd` in world-view.ts never
  cleared `this.placing`, so after placing one building the hover preview
  (with its road planning) kept running on every mouse move forever.
  Now the click clears the placement session, the highlight and the
  hover state.
- **Preview computes once per square.** `previewAt` remembers the anchor
  tile it last computed for and returns immediately when the cursor is
  still over the same square. The cache is reset on new placement,
  cancel, drag start, pointer leave and after a completed placement.
- **The L-split gets a fallback.** When the depth-limited L detours find
  no route (an obstacle wrapping too far around), `bfsRoad` runs a plain
  breadth-first walk over paintable ground to the nearest road tile —
  it takes the long way around, however winding. Verified: a house
  sealed inside a three-sided water wall with a single gap gets a
  36-tile route out through the gap; straight and L routes unchanged;
  40 placement attempts in 29ms.

Test-infra note: `new God(n)` does NOT take a seed — the constructor
takes `Partial<EconomyState>`, so `new God({ seed: n })` is required for
deterministic tests.

## Amendment (2026-12-13, evening): the bitmaps

After ~9 houses + the Town Hall the framerate collapsed. No timer was
running — the cost was the terrain shader: `flatClamp` looped over every
flat patch (one per road tile, hundreds in a real town) for every vertex
and every pixel, every frame. Per the user's direction the cuts now live
in BITMAPS, computed once per terrain change and read in O(1):

- Four sources compose the height — the procedural terrain (water vs
  land, computed in the shader) plus three 48×48 base-elevation bitmaps:
  BUILDINGS, ROADS and BOATS (boats ride the sea plane today; the layer
  is reserved). `FlatPatch` gained a `layer` tag; `layPlaza` stamps
  `building`, `layRoad` stamps `road`.
- The uniform buffer carries the plot origin plus 3 layers × 576 vec4s
  (four tiles per vec4). `WorldView.setFlats(flats, oI, oJ)` bakes the
  bitmaps once per tilesChanged; an all-1e6 fill is the "no cut"
  sentinel (its first version filled only every 4th float — three of
  four tiles read a 0 cut and the whole plot rendered as water; fixed
  to fill every float).
- The shader reads the tile under the point and takes
  min(terrain, buildings, roads, boats) — a handful of lookups; the
  per-patch loop is gone. Exact-corner points (the mesh lattice) also
  take the cuts of the tiles behind them, keeping the closed-cut law.

Placement also stopped iterating game objects, per the user's rule
"once placed, add to game objects but update bitmaps":
- `God` keeps two per-tile bitmaps — occupancy (footprints of every
  building and boat) and plaza concrete — stamped when a thing is
  placed (`stampFootprint`), never scanned from the lists. The preview
  stamps and unstamps its candidate.
- `spotInvalid`, `planRoad`, `findSpot` and `layPlaza` read the bitmaps
  (`occ[idx]`, `plazaBits[idx]`, `terrain.tiles[idx]`) —
  `occupiedTiles` is deleted.
- Verified: bitmaps equal a brute-force recomputation from the object
  lists over 11,520 tiles across 5 seeds; a 16-building town with roads
  builds in 23ms.
- Found and fixed while verifying: the demo founding could race GPU
  start-up — the sync effects ran while the view was still being
  created and never re-ran, leaving buildings at the wrong origin
  (floating outside the plot), roads unrendered and the claim following
  the camera. The view now bumps a `viewReady` counter when created and
  every sync effect re-applies.

---

© 2026 Sadhbh Code, Imperfect Protocol, and contributors.

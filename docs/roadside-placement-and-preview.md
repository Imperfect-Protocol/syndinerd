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

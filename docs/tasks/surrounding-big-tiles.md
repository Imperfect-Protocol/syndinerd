# surrounding-big-tiles

## Goal

The original request was to draw the eight 48×48 "big tiles" surrounding the
playable one (continuous terrain, no green grid, 50% brightness) so the world
did not float in an empty background.

While working, the goal changed materially and the final requirement superseded
the fixed 3×3 field: the terrain must be **simply infinite** in every
direction, drawn as the smooth SkyNERD height field with **low relief** rather
than square tiles, with the **48×48 grid drawn on top** and a bright claim
window at screen centre. This document records what was actually delivered.

## Delivered behaviour

- **Endless ground.** One continuous height field sampled over unbounded global
  tile coordinates. Panning or zooming out never reaches an edge, a chunk
  border, or a refill; there is no island frame baked into the field.
- **Low relief, not flat.** Land rises gently out of a flat sea plane
  (`RELIEF = 8` tiles at full height; procedural features are also scaled
  2× wide via `FEATURE_SCALE`, so hills/lakes span ~2× more tiles than
  houses — random founding falls back to any dry ground when the starting
  window holds no shore). Water stays at `z = 0`; sand, grass and
  gravel are painted per pixel and shaded by the scene's one sun using the
  field's normal.
- **Claim window.** The 48×48 plot at screen centre is drawn full brightness
  with an antialiased green hairline grid; everything outside it is multiplied
  by 0.5 and has no grid. Before founding it follows the camera
  (`round(focus) - 24`); after founding it locks to the city plot.
- **Navigation.** Drag pans (the world slides under the fixed eye), wheel
  zooms, and the navbar **⌖ CENTRE** button returns to the origin.
- **Founding by pointing.** `build town hall` (or any work) enters placement:
  the cursor becomes a crosshair, hovering previews the rotated footprint in
  green (valid) or red (invalid), and clicking founds/raises it at that spot.
  `build town hall facing north` (north/east/south/west) chooses the template
  orientation; the canonical front is +Y, so north = rot 2, east = 3, south =
  0, west = 1. `build a random town` still auto-founds, so `?demo=1` needs no
  click.

## Design

- `app/src/lib/world/terrain.ts` — `TerrainField` is the unbounded law
  (`heightAt`, `isWater`, `region`); `Terrain` keeps the economy's local 48×48
  `tiles`/`heights` plus `originI`/`originJ` mapping local → global.
  `elevationOf(height)` is the shared low-relief remap.
- `app/src/render/terrain-wgsl.ts` — the GPU twin: `fieldHeight` uses the same
  lattice hash and octave weights as the CPU, seeded by one u32 texel in the
  biome texture; `surfaceZ` and `groundNormal` define the drawn relief.
  `flatClamp` composes the building/road/boat elevation bitmaps (binding 5,
  added by `heightmap-cuts`) so cuts under works match the CPU exactly.
- `app/src/render/ground-clump.ts` — a static tessellated mesh
  (`GROUND_RADIUS = 208` tiles) whose integer window origin snaps to whole
  tiles and rides `frame.params.xw`, so it follows the camera without swimming.
  Three draws share the clump: the ground palette, the city's concrete/road
  tiles draped on the surface, and the claim grid draped at the claim origin
  (`frame.params.yz`) with screen-space antialiasing (`fwidth`).
- `app/src/render/world-view.ts` — `claim()` chooses the plot origin, picking
  uses `IsoCamera.unproject`, placement owns hover/click and reports the found
  spot; buildings are lifted onto the field with `elevationOf`.
- `app/src/render/templates.ts` — `expandBuildings(buildings, originI,
  originJ, liftAt)` seats each rotated building on the highest ground under its
  footprint.
- `app/src/render/highlight-clump.ts` — draped footprint preview quads.
- `app/src/lib/economy/god.ts` — `beginFound` returns an `effects.select`
  placement request, `foundAt` regenerates the plot at the clicked origin and
  validates dry land; the facing parser lives here.
- `app/src/app/page.tsx`, `app/src/components/city-view.tsx` — connect the
  selection effect to `WorldView.beginPlacement` and the reported spot back to
  `god.foundAt`.

The old fixed 3×3 instanced tile renderer (`tile-clump.ts`) was removed; the
continuous ground replaced both it and the per-tile square look.

## Verification

- `tsc --noEmit` clean in `app`.
- Dev server on `:3100`: `?demo=1` loads with a 2000×1400 WebGPU canvas and no
  console/WebGPU errors. The demo founds a town (1 Town Hall, 1 Private House,
  8,452 credits left of 10,000; the works stand as construction sites).
- Frame pixel check: the claim centre reads brighter than the margin
  (mean luminance 79 vs 57), the green grid/land band is present
  (~34% green pixels), and water occupies ~9%.
- Earlier pass verified interactively: drag pans and the claim follows, hover
  highlights the footprint, click founds and the credits deduct, after which
  the claim locks. FPS numbers are unreliable in the in-app WebKit browser
  (rAF is throttled for this host regardless of canvas contents), so
  correctness was checked from frame contents instead.

## Follow-ups

- `heightmap-cuts` — buildings/roads cut the terrain to a terrace.
- `click-and-coordinate-placement` — every work uses the same pointer flow, and
  `at a,b` gives an exact spot.
- `elevation-bitmaps` — the cut/plaza data is baked into three 48×48 bitmaps.

---

© 2026 Sadhbh Code, Imperfect Protocol, and contributors.

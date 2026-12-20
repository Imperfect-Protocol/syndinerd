# show-debug-maps

## Goal

Console debug commands starting with `/show` render exactly ONE map on screen:

- `/show indexmap` — colour encodes the **object (building) id**: like
  buildingsmap but each building gets its own colour, roads dark grey,
  everything else 50% grey.
- `/show watermap` — blue for water, dark grey for everything else.
- `/show buildingsmap` — bright grey for buildings, dark grey for other.
- `/show roadsmap` — dark grey for roads, bright grey for other.
- `/show heightmap` — hipsometric ramp: dark blue, azure, green, yellow, red, dark red.
- `/show shadowmap` — the traced shadow grid itself: lit white, shadow black,
  outside the 48×48 plot mid-grey (added with shadow mapping; see
  `feature-commands-shadowmap.md`).
- `/show <any other name>` — some deterministic colour coding.
- `/show composite` — back to normal rendering.

## Current behaviour (starting point)

A partial implementation exists: `frame.extras.w` carries a debug index
(0 = composite, 1 = indexmap, 2 = watermap) written by `WorldView.setDebugMap`
via `FrameRecord.setDebugMap`; `page.tsx` intercepts `/show <name>` and calls
`CityViewHandle.setDebugMap`. Only indexmap/watermap shaders exist; buildings,
roads and height maps are missing, unknown names fall back to composite, and
the city/grid/buildings/highlight draws still render on top of debug maps.

## Expected result

- All five named maps plus a deterministic generic colour for any other name.
- In any `/show` mode other than composite, only the ground debug map is
  drawn: no sky, no buildings, no city overlay, no claim grid, no highlight.
- `/show composite` restores the exact normal rendering.
- No WebGPU errors; `tsc --noEmit` clean; verified in-browser per map.

## Constraints / notes

- The index rides `frame.extras.w` (set after `setExtras`, which zeroes it).
- Building-road sources: the flats bitmaps (binding 5) carry buildings (layer
  0), roads (layer 1), boats (layer 2) base elevations, 1e6 = no cut.
- Keep the WGSL simple and incremental: a previous full version failed to
  compile (black canvas) — add one map at a time and verify.
- No npm without approval except the already-approved dev-server pattern;
  verify with `tsc --noEmit` and the running server on :3100.

## Delivered implementation

- `page.tsx` — `/show` intercepted before the economy/LLM; case-insensitive;
  bare `/show` lists maps; unknown names show a generated colour map.
- `world-view.ts` — `DEBUG_MAPS` + `debugIndexFor(name)` (known 0–5, unknown
  `100 + hash % 9000`); `setDebugMap` toggles visibility: sky, boxes, wedges
  and highlight clumps hidden, ground overlays off, in any debug mode.
- `ground-clump.ts` — `groundFs` branches (early returns, no helper-function
  indirection): indexmap (grey ground: roads flats layer dark, else 50%
  grey; buildings are draped footprint quads coloured by object id via
  `GroundClump.setObjects`, fed from `WorldView.setBuildings`), watermap, buildingsmap
  (flats layer 0, footprint + plaza strip), roadsmap (flats layer 1),
  heightmap (hipsometric mixes), unknown (>= 6: name-hash colour × per-tile
  shade), else the normal composite path untouched.
- `imperfect-graphics` — `FrameRecord.setDebugMap` (extras.w, written after
  `setExtras`) and `RenderClump.visible` honoured by `Scene.generate`/`draw`.

## Verification

- `tsc --noEmit` clean in `syndinerd/app` and `imperfect-graphics`.
- Fresh tab on :3100 (`?demo=1`): base composite normal; `/show indexmap`
  vibrant tiles only; `/show watermap` blue lakes on dark grey;
  `/show buildingsmap` bright footprint diamond on dark grey;
  `/show roadsmap` dark road strip on bright grey; `/show heightmap`
  dark-blue/azure/green/yellow/red ramp; `/show banana` generated orange
  with tile shade; bare `/show` lists maps; `/show composite` restores the
  normal scene. Zero WebGPU errors/warnings throughout.
- Built incrementally (heightmap, then buildings/roads) after the previous
  attempt's shader failed to compile and blacked the canvas; each step
  verified in a fresh tab (stale tabs keep the old bundle's pipelines).

## Correction: indexmap definition (2026-12-13)

The first delivered indexmap (per-tile hashed colours, then per-coordinate
hues) did not match the request: indexmap encodes the **object id**. It now
renders like buildingsmap — each building a distinct id-derived colour,
roads dark grey, everything else 50% grey — verified with the console folded
on the demo town (green town hall footprint, yellow house footprint, dark
road strip, mid-grey elsewhere), zero WebGPU warnings.

---

© 2026 Sadhbh Code, Imperfect Protocol, and contributors.

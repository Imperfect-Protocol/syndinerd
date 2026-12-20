# indexmap-hover-picking

## Goal

In normal (composite) rendering, hovering the mouse over a building shows
that building's balloon, detected **by checking the index map** — the
object-id data behind `/show indexmap` — instead of the current fuzzy
ground-tile neighbourhood probe.

## Current behaviour

`WorldView.onPointerMove` unprojects the cursor to the z=0 ground tile and
calls `onInspect(tile)`. `God.inspectAt` looks the tile up in the per-tile
building-id bitmap, probing a ±2 neighbourhood because the cursor usually
rests on a roof, whose ground-plane tile is offset from the footprint.

## Expected result

- Hover resolves an **object id** from the index data (building id +
  rotated footprint + height), so roofs and walls count, not just footprint
  ground tiles.
- The balloon shows exactly that building's numbers (`God.inspectById`).
- No building under the cursor → no balloon (no neighbourhood false hits).
- Placement, dragging, and `/show` modes unchanged.

## Design notes

- The iso camera is orthographic: every cursor ray shares direction
  `-fwd`. Intersecting the ray with each building's footprint box
  (x/y footprint, z from ground lift to lift + template height) in
  `WorldView` gives the nearest hit object id — the CPU twin of the
  indexmap quads.
- `templates.ts` gains `templateHeight(kind)` (max part top).
- `CityView`'s inspect callback changes from tile-based to id-based;
  `page.tsx` wires it to `God.inspectById`.

## Delivered implementation

- `world-view.ts` — `pickObject(clientX, clientY)`: ground point from
  `unproject`, ray direction `-fwd` (constant for the iso ortho camera);
  per building, axis-interval intersection against footprint
  [origin+b.i, +rw] x [origin+b.j, +rh] x [lift, lift+height], lift sampled
  as in `expandBuildings`, height from `templateHeight` (scaled down for
  construction sites); nearest entry wins; 0 = no object.
- `onPointerMove` (not placing/dragging) now calls
  `onInspect(pickObject(...), x, y)`; drag/leave hide with id 0.
- `templates.ts` — `templateHeight(kind)` added.
- `city-view.tsx` — inspect prop is now id-based; `page.tsx` wires
  `god.inspectById`.
- `god.ts` — `inspectById(id)` (shared body with the tile probe, which is
  kept but no longer drives hover).

## Verification

- `tsc --noEmit` clean in `syndinerd/app`.
- Fresh `?demo=1` tab: synthetic pointermove scan over the canvas resolves
  the Town Hall balloon ("building — 6 day(s) left, upkeep 5, houses 0/4")
  and the Private House balloon ("1 day(s) left, upkeep 2, houses 0/8");
  parking the cursor on empty ground shows no balloon. No WebGPU warnings.

## Follow-up: hover cursor (2026-12-13)

While a building is under the cursor the canvas carries `.hover-object`
(`cursor: pointer` in `globals.css`, toggled by the same `pickObject`
result in `onPointerMove`; removed on drag, leave, and placement start).
Verified in-browser: computed cursor is `pointer` over the Town Hall and
`grab` on empty ground.

---

© 2026 Sadhbh Code, Imperfect Protocol, and contributors.

# WORK

## multi-tile-rotated-templates

- **Who:** ASI:One (ASI:Work session, 2026-12-12)
- **Started:** 2026-12-12
- **Status:** Done
- **Completed:** 2026-12-12
- **Details:** [docs/multi-tile-rotated-templates.md](docs/multi-tile-rotated-templates.md)

One canonical template per building kind (house 3×2, town hall 7×3, church 5×5, market 9×9, yard 2×2, dock/fishboat 1×1), rotated 90/180/270° on the GPU via `rot2()` quarter-turns in the vertex shader. Gable-roof wedge primitive added. Economy claims every tile of the rotated footprint and stores the facing.

## surrounding-big-tiles

- **Who:** Big Pickle (opencode)
- **Started:** 2026-12-12
- **Status:** In progress
- **Details:** [docs/surrounding-big-tiles.md](docs/surrounding-big-tiles.md)



## ground-shader-black-screen-fix

- **Who:** ASI:One (ASI:Work session, 2026-12-12)
- **Started:** 2026-12-12
- **Status:** Done
- **Completed:** 2026-12-12
- **Details:** [docs/ground-shader-black-screen-fix.md](docs/ground-shader-black-screen-fix.md)

Black screen after the smooth-terrain refactor: the ground shader called `terrainColour` with 3 arguments while it takes 2, so the WGSL module failed to parse and every pipeline/command buffer was invalid. Dropped the unused argument; world renders again.

## heightmap-cuts

- **Who:** ASI:One (ASI:Work session, 2026-12-12)
- **Started:** 2026-12-12
- **Status:** Done
- **Completed:** 2026-12-12
- **Details:** [docs/heightmap-cuts.md](docs/heightmap-cuts.md)

Buildings cut the terrain to fit: footprint + 1-tile front plaza clamp the field to the lowest footprint height (CPU `TerrainField.flats` + WGSL binding 5 kept bit-identical). Plaza/road rules enforced (roads never cross buildings or plazas); `findSpot` validates footprint and plaza tiles. Also fixed a WGSL param-assignment parse error in `flatClamp`.

## click-and-coordinate-placement

- **Who:** ASI:One (ASI:Work session, 2026-12-12)
- **Started:** 2026-12-12
- **Status:** Done
- **Completed:** 2026-12-12
- **Details:** [docs/click-and-coordinate-placement.md](docs/click-and-coordinate-placement.md)

Every `build <building>` now places by pointing: plain command → click the map (founding flow, for all buildings); `build <building> at a,b` → exact spot with (1,1) at the plot's north-east corner (first number counts west from the east edge, second south from the north edge). Flavour locations ("at the coast") keep auto-find; shared `spotInvalid` validator added.

## agent-bridge

- **Who:** ASI:One (ASI:Work session, 2026-12-12)
- **Started:** 2026-12-12
- **Status:** In progress (waiting on placement-rules task to land)
- **Details:** [docs/agent-bridge.md](docs/agent-bridge.md)

Server-authoritative God singleton (`src/lib/economy/god-server.ts`) plus the
Fetch.ai agent bridge: `GET /api/god/state` (ledger + terrain) and
`POST /api/god/agent` (run a God command in the player's name; optional
`AGENT_TOKEN`; CORS open). Wasmer + Cloudflare domain deployment documented
in the same file. Phase 2 moves the player's chat onto the shared server city.

## roadside-placement-and-preview

- **Who:** ASI:One (ASI:Work session, 2026-12-12)
- **Started:** 2026-12-12
- **Status:** Done
- **Completed:** 2026-12-12
- **Details:** [docs/roadside-placement-and-preview.md](docs/roadside-placement-and-preview.md)

Buildings seat exactly on their cut concrete (tile-centre sampling + inclusive clamp in both terrain laws). Buildings auto-face the nearest road; roads 1 tile deep; Car Park asset added; "build town hall" founding wording; placement preview shows green/red per the click-time rules plus dark-green plaza+road claim tiles (boats green on water, red on land).

## people-and-harbours

- **Who:** ASI:One (ASI:Work session, 2026-12-13)
- **Started:** 2026-12-13
- **Status:** Done
- **Completed:** 2026-12-13
- **Details:** [docs/people-and-harbours.md](docs/people-and-harbours.md)

Population economy (hall 4 / house 8 provided; boat 4, church 8, market 12, yard 2, dock 2, car park 1 required; caps 1-per-36/120/12). Docks face away from water (dry road side enforced). Boats moor on their dock's water body within 5 tiles, max 4 per dock (`dockId`). Road preview shows the whole planned connection (`planRoad` shared by layRoad + preview), and the planner refuses any tile completing a 2x2 road block.

## agent-bridge-autoplacement

- **Who:** ASI:One (ASI:Work session, 2026-12-13)
- **Started:** 2026-12-13
- **Status:** Done
- **Completed:** 2026-12-13
- **Details:** [docs/agent-bridge-autoplacement.md](docs/agent-bridge-autoplacement.md)

The Fetch.ai bridge (/api/god/agent) now auto-resolves pending placements deterministically (agents can't click the map) under the full placement rules, and reports the correct population. Verified offline and live against the prod server.

## employment-display

- **Who:** ASI:One (ASI:Work session, 2026-12-13)
- **Started:** 2026-12-13
- **Status:** Done
- **Completed:** 2026-12-13
- **Details:** [docs/people-and-harbours.md](docs/people-and-harbours.md)

Population display is now "employed / total" (e.g. Pop 5 / 12). Every work employs its people cost (dock 2, market 12, church 8, yard 2, car park 1, boat 4); employment can never exceed the population, so a fully-staffed town must grow houses before hiring more works. People-cap rules unchanged (requirement gates the first, per-N the rest).

## level-roads

- **Who:** ASI:One (ASI:Work session, 2026-12-13)
- **Started:** 2026-12-13
- **Status:** Done
- **Completed:** 2026-12-13
- **Details:** [docs/roadside-placement-and-preview.md](docs/roadside-placement-and-preview.md)

Roads are cut flat per tile (no sideways lean), may still climb along their axis, junction tiles are flat, and road tiles touching a building's concrete are cut to the terrace level. Flats uniform enlarged 32 → 512 patches.

## road-cost-facing

- **Who:** ASI:One (ASI:Work session, 2026-12-13)
- **Started:** 2026-12-13
- **Status:** Done
- **Completed:** 2026-12-13
- **Details:** [docs/roadside-placement-and-preview.md](docs/roadside-placement-and-preview.md)

Buildings face the direction whose road connection costs the fewest valid new-road squares (per-rotation planRoad scoring, unconnectable facings last, cached + invalidated on change).

## lpath-revert

- **Who:** ASI:One (ASI:Work session, 2026-12-13)
- **Started:** 2026-12-13
- **Status:** Done
- **Completed:** 2026-12-13
- **Details:** [docs/roadside-placement-and-preview.md](docs/roadside-placement-and-preview.md)

The road-cost facing from the previous task was too slow (per-rotation planRoad scoring on every hover) and the user asked to revert it. Facing is back to the cheap straight-line rule (Chebyshev distance to nearest road, jitter tie-break). Road *connection* now uses the user's recursive L-split algorithm: try the straight line if aligned and unobstructed, otherwise split before the first obstacle and take the shorter of the two L detours, recursing per leg (depth 6). Dijkstra is gone; planRoad returns `Array<[number,number]>` again and the 2×2-car-park rule lives in the path-painting loop. Verified with a routing test (road through a gap in a water wall), a 40-placement perf test (<3s) and the 30-seed regression invariants; prod server on :3100 rebuilt and headless WebGPU screenshot clean.

## compute-once-and-long-way-around

- **Who:** ASI:One (ASI:Work session, 2026-12-13)
- **Started:** 2026-12-13
- **Status:** Done
- **Completed:** 2026-12-13
- **Details:** [docs/roadside-placement-and-preview.md](docs/roadside-placement-and-preview.md)

The user reported the placement algorithm kept running in the background after a building was placed, and asked that everything be computed once and only once — hover recomputes only when the cursor enters a different square. Three fixes: (1) the placement click now ends the placement session (world-view never cleared `placing`, so the road/terrain preview kept running on every mouse move forever); (2) the hover preview memoises its anchor tile and recomputes only on a new square, resetting on placement start/cancel/drag/leave; (3) when the L-split's depth-limited detours find no route, a BFS fallback walks the long way around to the nearest road. Verified with a sealed-pocket water-wall test (36-tile route through the single gap), straight/L routing regressions, a 29ms/40-placement perf check, `tsc` clean, rebuild + restart on :3100 and a clean headless WebGPU screenshot.

## elevation-bitmaps

- **Who:** ASI:One (ASI:Work session, 2026-12-13)
- **Started:** 2026-12-13
- **Status:** Done
- **Completed:** 2026-12-13
- **Details:** [docs/roadside-placement-and-preview.md](docs/roadside-placement-and-preview.md)

The framerate collapsed after ~9 houses + town hall. Root cause: not a timer — the terrain shader looped over every flat patch (one per road tile) per vertex and per pixel each frame. Rebuilt per the user's design: FOUR composed sources — procedural terrain (water vs land) plus three 48×48 base-elevation bitmaps (buildings, roads, boats; boats' layer reserved), baked once per terrain change in setFlats, read in O(1) by the shader as min(terrain, buildings, roads, boats). Placement likewise no longer iterates game objects: God stamps per-tile occupancy and plaza bitmaps when a thing is placed, and spotInvalid/planRoad/findSpot/layPlaza read bitmaps only (occupiedTiles deleted). Verified bitmap-vs-object-list equality over 11,520 tiles on 5 seeds, a 16-building town in 23ms, and clean headless WebGPU renders (after fixing a sentinel fill that rendered the plot as water, and a demo-founding race against GPU start-up that left buildings at the wrong origin).

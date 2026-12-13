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

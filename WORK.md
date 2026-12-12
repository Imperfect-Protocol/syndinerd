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

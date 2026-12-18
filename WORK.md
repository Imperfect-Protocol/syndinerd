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
- **Status:** Done
- **Completed:** 2026-12-13
- **Details:** [docs/surrounding-big-tiles.md](docs/surrounding-big-tiles.md)

The fixed 3×3 big-tile field was superseded mid-task: the world is now one endless smooth height field with low relief, drawn as continuous ground (not tiles), with a bright 48×48 claim window and antialiased green grid at screen centre that follows panning until founding and then locks. City founding places the hall by hover/click with the orientation read from the command.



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

## building-time-and-ledger

- **Who:** ASI:One (ASI:Work session, 2026-12-13)
- **Started:** 2026-12-13
- **Status:** Done
- **Completed:** 2026-12-13
- **Details:** [docs/building-time-and-ledger.md](docs/building-time-and-ledger.md)

Time dependency of everything: each work takes its build days (hall 7, church 20, house 2, dock 1, boat 3, yard 5, market 14; car park assumed 2) and renders as a building site of small concrete boxes until done — housing nobody, employing nobody, selling nothing. A per-person ledger records home, job and road commute; the daily tick charges road maintenance (1/square), haulage (1/square dock→market and yard→market) and commutes (2/square/worker). Fish economy: boats land 24/day, settlers demand one fish per 2 days at 1 credit, markets sell up to 12/day, surplus waits in yards (50 each) or rots; markets claim the nearest free dock and yard — an unsupplied market has no sales, only upkeep. Hover balloon shows a building's numbers via an O(1) per-tile building-id bitmap. Scenario-tested end to end; server rebuilt on :3100.

## show-debug-maps

- **Who:** Muse Ember (opencode)
- **Started:** 2026-12-13
- **Status:** Done
- **Completed:** 2026-12-13
- **Details:** [docs/show-debug-maps.md](docs/show-debug-maps.md)

`/show <map>` console commands in `page.tsx` (intercepted before God/LLM; bare `/show` lists maps) switch the ground shader via `frame.extras.w` (`FrameRecord.setDebugMap`, `WorldView.debugIndexFor`): indexmap = vibrant hashed tile colours, watermap = blue water / dark grey land, buildingsmap = bright grey on the buildings flats layer, roadsmap = dark grey on the roads flats layer / bright grey elsewhere, heightmap = hipsometric ramp, any other name = generated colour from its name hash (100 + hash % 9000) with per-tile shade. In any non-composite mode only the ground draws — sky, buildings, highlight hidden via new `RenderClump.visible` in imperfect-graphics Scene, city/grid overlays via `GroundClump.overlaysVisible`. `/show composite` restores normal rendering. Verified per map in-browser on :3100 with zero WebGPU warnings; `tsc --noEmit` clean in app and library.

## indexmap-hover-picking

- **Who:** Muse Ember (opencode)
- **Started:** 2026-12-13
- **Status:** Done
- **Completed:** 2026-12-13
- **Details:** [docs/indexmap-hover-picking.md](docs/indexmap-hover-picking.md)

Composite-mode hover now detects buildings by checking the index map: `WorldView.pickObject` ray-tests the orthographic view ray against each building's index footprint box (rotated footprint extruded by `templateHeight`, seated on its ground lift) and resolves the nearest object id; `CityView`/`page.tsx` pass that id to the new `God.inspectById` for the balloon. The old ±2 ground-tile neighbourhood probe in `inspectAt` is no longer used for hover. Verified in-browser: scanning the cursor over the demo town resolves Town Hall and Private House balloons with correct numbers, empty ground shows none; `tsc --noEmit` clean.

## feature-commands-shadowmap

- **Who:** Muse Ember (opencode)
- **Started:** 2026-12-13
- **Status:** Done
- **Completed:** 2026-12-13
- **Details:** [docs/feature-commands-shadowmap.md](docs/feature-commands-shadowmap.md)

`/show caps` lists feature toggles; `/enable`/`/disable relief mapping|shadow mapping` (aliases accepted) switch them live via `WorldView.featureState` (seeded from library DEFAULT_FEATURES; relief reseats buildings + retraces). Relief off zeroes `surfaceZ` (frame.features.y gate) and CPU lifts. Shadow mapping: CPU raytrace from each of the 49x49 tile-square vertices toward an isometric sun (pitch 60deg, bearing 225deg/from SW) against building boxes, only inside the 48x48 plot, signature-cached so it retraces once per building change; uploaded to binding 6 (49x49 r32float, 256B-aligned rows), ground shader bilinearly samples and multiplies shadowed colour by 0.5 when features.z is on. Verified in-browser: caps lists/toggles, shadow on/off pixel-differs (1152 px around the demo buildings), relief off renders flat and restores; `tsc --noEmit` clean.

## economy-rebalance

- **Who:** Big Pickle (opencode)
- **Started:** 2026-12-13
- **Status:** Done
- **Completed:** 2026-12-13
- **Details:** [docs/economy-rebalance.md](docs/economy-rebalance.md)

Rebalanced the town economy for a 40-square average commute: fish now sell at 4 credits with demand = population, a market sells 40/day and builds in 5 days, transport is priced per N squares (roads 1/10, haulage 1/5, commutes 1/20 beyond a free 20), starting credits are 12,000 and the hall costs its quoted 1,000. The settlement is one pure function (`lib/economy/ledger.ts` → `settleDay`) used by `advanceDay`, `status` and the new `scripts/economy-check.mts` harness, so the quoted net is the treasury delta. Reference town now nets +69/day at a 38.9-square mean commute; build-out low point is above 2,000; failure modes still lose 60+/day. 28 harness checks pass, `tsc --noEmit` clean.

## balloon-chat-theme

- **Who:** Big Pickle (opencode)
- **Started:** 2026-12-13
- **Status:** Done
- **Completed:** 2026-12-13
- **Details:** [docs/balloon-chat-theme.md](docs/balloon-chat-theme.md)

The building hover balloon now uses the chat console's glass theme: `var(--glass)` background (`rgba(14,18,24,0.72)`), `var(--glass-border)` edge, `var(--text)` white text, `backdrop-filter: blur(14px)` and a 10px radius; its numerals are wrapped by `BalloonNumbers` in `city-view.tsx` and coloured `var(--gold)`, the console's `<strong>` accent. Its old green-black palette and the app's only light-mode override are gone; `tsc --noEmit` and `next build` are clean.

## hover-balloon-after-drag

- **Who:** Big Pickle (opencode)
- **Started:** 2026-12-13
- **Status:** Done
- **Completed:** 2026-12-13
- **Details:** [docs/hover-balloon-after-drag.md](docs/hover-balloon-after-drag.md)

`WorldView.onPointerEnd` now clears `dragMoved`, so hover picking (pointer cursor + balloon) resumes on the first pointer move after a map drag instead of waiting for another click to reset the flag. Verified in-browser after a synthetic drag; `tsc --noEmit` clean.

## terrain-noise-salt-sync## terrain-noise-salt-sync

- **Who:** Big Pickle (opencode)
- **Started:** 2026-12-13
- **Status:** Done
- **Completed:** 2026-12-13
- **Details:** [docs/terrain-noise-salt-sync.md](docs/terrain-noise-salt-sync.md)

The reseeded CPU terrain (`seed * mul + add`) and its WGSL twin are back in sync: `NOISE_LAYERS` in `lib/world/terrain.ts` is now the single salt schedule, and `terrain-wgsl.ts` (low/mid/fine) plus `ground-clump.ts` (ore) interpolate it instead of the stale `s + 101/202/303/404` literals. Placement, the drawn ground and `/show` maps agree again. Verified in-browser (grass tile places a house, water tile refuses) and `tsc --noEmit` is clean.

## convex-migration

- **Who:** ASI:One (ASI:Work session, 2026-12-14)
- **Started:** 2026-12-14
- **Status:** Done (backend activation pending the user's `npx convex login`)
- **Completed:** 2026-12-14
- **Details:** [docs/convex-migration.md](docs/convex-migration.md)

SyndiNERD became a Convex app: the Artificial God and the Source of Truth run server-side in Convex mutations (players, cities, senders tables; ensurePlayer/getCity/command/place; HTTP /pair, /command, /state for the Fetch.ai agent with sender-address identity and 6-char pairing codes). The browser keeps a deterministic mirror God for previews and hover balloons only. Falls back to the local in-browser God until NEXT_PUBLIC_CONVEX_URL is set (written by `npx convex dev` after the one-time `npx convex login`). Verified: ledger JSON round-trip through a document preserves pending placements and all invariants; tsc clean; build clean; demo renders and plays in local mode.

## player-seed-code-identity

- **Who:** ASI:One (ASI:Work session, 2026-12-14)
- **Started:** 2026-12-14
- **Status:** Done
- **Completed:** 2026-12-14
- **Details:** [docs/player-seed-code-identity.md](docs/player-seed-code-identity.md)

The Code (keccak256 of player\0seed\0passphrase, 0x + 16 hex) is now the
only key to a town — computed in the browser, stored in Convex with the
player name and seed, shared with the agent. New login dialog (create/login
views, player + seed autocompletes from Convex, passphrase never stored,
recent codes in the browser newest-first), navbar shows Player / Seed /
abbreviated Code chip that copies on click. Worlds table `{seed, day}` keeps
the world clock (max day reached); each player's own day counter starts at
1 independently — my day 10 can be your day 1. Verified in headless Chrome:
create flow, live hash, navbar chips, reload-to-login prefill.

## graphics-textures-lightmaps

- **Who:** Nexus Auto (opencode)
- **Started:** 2026-12-18
- **Status:** Done
- **Completed:** 2026-12-18
- **Details:** [docs/graphics-textures-lightmaps.md](docs/graphics-textures-lightmaps.md)

Implements the four chapters of `/Users/sadhbh/.opencode/plan/IMPERFECT_GRAPHICS_MASTER.md`: imperfect-graphics foundations (extended WebGPU types, Texture/Material/TextureCache, UV geometry channel, off-screen bake queue), SVG building textures sampled through an app rasterizer seam, GPU UV-space direct light map with raytraced OBB + terrain occlusion, and a lower-res Jacobi ping-pong radiosity bounce map; Syndinerd wires atlas textures, light maps, `/show lightmap|radiosity` and `/enable|/disable lightmap|radiosity`, retiring the old CPU shadow path. Verified: both library tsconfigs + app `tsc --noEmit` clean, `next build` clean, economy-check 28/28, headless Chrome WebGPU screenshots show textured buildings, directional shadows and radiosity fill with zero WebGPU errors.

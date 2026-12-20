# WORK

## agent-apikey-endpoint (syndinerd)

- **Who:** Big Pickle (opencode)
- **Started:** 2026-12-14
- **Status:** Done
- **Completed:** 2026-12-14
- **Details:** [docs/tasks/agent-apikey-endpoint.md](agent-apikey-endpoint.md)

Added/verified the Convex code-direct agent door for the Fetch.ai agent (@ArtificialGod): `POST /agent` `{code, command}` and `GET /agent/state?code=...`, both guarded by `SYNDINERD_API_KEY` (`Authorization: Bearer` or `x-api-key`, fail-closed when unset). Reuses `city.byCode` → `city.command` / `city.getCity`; existing sender-bound `/pair`, `/command`, `/state` routes unchanged. Implementation is in `app/convex/http.ts` with CORS/OPTIONS preflights.

## agent-apikey-endpoint (syndinerd) — follow-up

- Renamed Convex env/agent key to a single name: `SYNDINERD_API_KEY` (was `ARTIFICIALGOD_APIKEY`). Update Convex env: `npx convex env set SYNDINERD_API_KEY '<secret>'`.
- Code: `app/convex/http.ts` reads `process.env.SYNDINERD_API_KEY` (Bearer/x-api-key, fail-closed).
- Docs updated: `docs/tasks/agent-apikey-endpoint.md`, `INSTRUCTIONS.md` (and ENDPOINT.md/FETCHAI.md as needed).

## url-code-entry (syndinerd)

- **Who:** Big Pickle (opencode)
- **Started:** 2026-12-16
- **Status:** Done
- **Completed:** 2026-12-16
- **Details:** [docs/tasks/url-code-entry.md](url-code-entry.md)

Allow opening a town directly via `/?code=0x...`: resolve the code client-side and auto-enter in Convex mode; fall back to login (prefilled + error) for unknown/invalid code. Local mode (no `NEXT_PUBLIC_CONVEX_URL`) ignores the param and keeps existing local auto-entry behavior (no Convex resolver).

- Follow-up: centre the map on initial load (`WorldView.centre()` once after GPU view creation) so the town/claim is in view.
- Follow-up 2: fixed initial-centre race (default unfounded state could win) by centering on the first synced terrain and re-centering once when a founded city arrives. Changed Centre button to show current map location (`x, y`) and poll camera focus; new map shows `(0,0)` when at origin.
- Follow-up 3: restored immediate centre on view creation (so first paint is centred) while keeping the terrain-sync recentre when founded state arrives.
- Follow-up 4: when a command enters map-pick mode (`effects.select`), temporarily hide chat console; on map pick restore console only if it was open before picking. Canceling/sending a new command while picking also restores prior open state.
- Follow-up 5: added map-pick cancel via `cancel` command and `Escape` key (restores chat if it was open before pick, clears placement preview). Removed "Artificial God" from navbar brand.
- Follow-up 6: made navbar buttons/chips a consistent fixed height; centre button shows location and has hover/focus balloon "Click to centre the map". Added `centre/center` and `goto x y` (also `go to`, comma/space) local commands to move camera.

## url-player-slug-entry (syndinerd)

- **Who:** Big Pickle (opencode)
- **Started:** 2026-12-17
- **Status:** Done
- **Completed:** 2026-12-17
- **Details:** [docs/tasks/url-player-slug-entry.md](url-player-slug-entry.md)

`/<player_name>` (e.g. `/merry_shipmas`) slug entry: parse/capitalise slug, generate random seed + random passphrase client-side, derive code via existing `makeCode`, and auto-enter (Convex `ensurePlayer` flow) with no login dialog. Adds one-time console greeting: `@syndinerd join <code>`. `/` and `/?code=` unchanged. Local mode (no Convex) falls back to normal local app (no slug auto-create; safe/non-breaking). Ref-guard prevents Fast Refresh double-create; hard reload creates a fresh game. `npm`/typecheck: `tsc --noEmit` passed (run unsandboxed if full build needed).

## multi-tile-rotated-templates

- **Who:** ASI:One (ASI:Work session, 2026-12-12)
- **Started:** 2026-12-12
- **Status:** Done
- **Completed:** 2026-12-12
- **Details:** [docs/tasks/multi-tile-rotated-templates.md](multi-tile-rotated-templates.md)

One canonical template per building kind (house 3×2, town hall 7×3, church 5×5, market 9×9, yard 2×2, dock/fishboat 1×1), rotated 90/180/270° on the GPU via `rot2()` quarter-turns in the vertex shader. Gable-roof wedge primitive added. Economy claims every tile of the rotated footprint and stores the facing.

## surrounding-big-tiles

- **Who:** Big Pickle (opencode)
- **Started:** 2026-12-12
- **Status:** Done
- **Completed:** 2026-12-13
- **Details:** [docs/tasks/surrounding-big-tiles.md](surrounding-big-tiles.md)

The fixed 3×3 big-tile field was superseded mid-task: the world is now one endless smooth height field with low relief, drawn as continuous ground (not tiles), with a bright 48×48 claim window and antialiased green grid at screen centre that follows panning until founding and then locks. City founding places the hall by hover/click with the orientation read from the command.



## ground-shader-black-screen-fix

- **Who:** ASI:One (ASI:Work session, 2026-12-12)
- **Started:** 2026-12-12
- **Status:** Done
- **Completed:** 2026-12-12
- **Details:** [docs/tasks/ground-shader-black-screen-fix.md](ground-shader-black-screen-fix.md)

Black screen after the smooth-terrain refactor: the ground shader called `terrainColour` with 3 arguments while it takes 2, so the WGSL module failed to parse and every pipeline/command buffer was invalid. Dropped the unused argument; world renders again.

## heightmap-cuts

- **Who:** ASI:One (ASI:Work session, 2026-12-12)
- **Started:** 2026-12-12
- **Status:** Done
- **Completed:** 2026-12-12
- **Details:** [docs/tasks/heightmap-cuts.md](heightmap-cuts.md)

Buildings cut the terrain to fit: footprint + 1-tile front plaza clamp the field to the lowest footprint height (CPU `TerrainField.flats` + WGSL binding 5 kept bit-identical). Plaza/road rules enforced (roads never cross buildings or plazas); `findSpot` validates footprint and plaza tiles. Also fixed a WGSL param-assignment parse error in `flatClamp`.

## click-and-coordinate-placement

- **Who:** ASI:One (ASI:Work session, 2026-12-12)
- **Started:** 2026-12-12
- **Status:** Done
- **Completed:** 2026-12-12
- **Details:** [docs/tasks/click-and-coordinate-placement.md](click-and-coordinate-placement.md)

Every `build <building>` now places by pointing: plain command → click the map (founding flow, for all buildings); `build <building> at a,b` → exact spot with (1,1) at the plot's north-east corner (first number counts west from the east edge, second south from the north edge). Flavour locations ("at the coast") keep auto-find; shared `spotInvalid` validator added.

## agent-bridge

- **Who:** ASI:One (ASI:Work session, 2026-12-12)
- **Started:** 2026-12-12
- **Status:** In progress (waiting on placement-rules task to land)
- **Details:** [docs/tasks/agent-bridge.md](agent-bridge.md)

Server-authoritative God singleton (`src/lib/economy/god-server.ts`) plus the
Fetch.ai agent bridge: `GET /api/god/state` (ledger + terrain) and
`POST /api/god/agent` (run a God command in the player's name; optional
`AGENT_TOKEN`; CORS open). Wasmer + Cloudflare domain deployment documented
in the same file. Phase 2 moves the player's chat onto the shared server city.

## url-player-slug-entry

- **Who:** (syndinerd app coding session)
- **Started:** 2026-12-17
- **Status:** Planned
- **Details:** [docs/tasks/url-player-slug-entry.md](url-player-slug-entry.md)

Open a fresh game via player-name slug: `/<player_name>` (e.g. `/merry_shipmas`) derives player name "Merry Shipmas" (`_`/`-` -> space, capitalise words), generates a random seed + random passphrase, derives code via existing `makeCode`, and auto-enters (ensurePlayer) with no login dialog. `/` unchanged; existing `/?code=` unchanged. On entry show a one-time console greeting with the pairing instruction: `@syndinerd join 0x...` (code from this town). No planner/scheduling logic in app; God/Convex unchanged.

### Tasks (syndinerd app session)
1. **Workflow:** create `docs/tasks/url-player-slug-entry.md` and keep this chapter updated before/during coding (branch/worktree; repo has uncommitted changes).
2. **Slug route:** add `app/src/app/[player]/page.tsx` (or equivalent) that parses slug -> player name; rejects empty/invalid safely. Keep `/` and `/?code=` behaviour intact.
3. **New-game auto-entry:** generate random seed (uint32, `crypto.getRandomValues`) + random passphrase (crypto-random, not stored/shown), compute `code = makeCode(name, seed, passphrase)`, persist via `rememberCode`, auto-enter with `GameEntry {code, playerName, seed}` (reuse existing ensurePlayer/backend flow). Guard against dev Fast Refresh double-create (ref). Hard reload creating a fresh game is acceptable.
4. **Console greeting:** on this slug-created entry prepend a one-time God console message telling the player to pair the agent: `Tell @syndinerd on ASI:One: \`@syndinerd join 0x...\`` (include the real code). Do not log the code.
5. **Coexistence/local mode:** no conflict with existing routes/assets; local mode (no `NEXT_PUBLIC_CONVEX_URL`) follows current safe local behaviour (document choice). No schema/economy/Convex changes, no planner logic.
6. **Verify:** manual - `/merry_shipmas` lands in new town named "Merry Shipmas" with random seed + join greeting; `/` unchanged; `/?code=0x...` still resolves; typecheck/build clean (npm unsandboxed with approval per AGENTS).

## agent-pairing-greeting (syndinerd)

- **Who:** (syndinerd app coding session)
- **Started:** 2026-12-17
- **Status:** Planned
- **Depends on:** url-player-slug-entry

Ensure the pairing handoff matches agent contract (`join 0x<code>` / `@syndinerd join 0x<code>`). Greeting text must show the exact command and the town code. No other pairing logic in app (binding lives in fetch-ai agent; God unchanged).

## roadside-placement-and-preview

- **Who:** ASI:One (ASI:Work session, 2026-12-12)
- **Started:** 2026-12-12
- **Status:** Done
- **Completed:** 2026-12-12
- **Details:** [docs/tasks/roadside-placement-and-preview.md](roadside-placement-and-preview.md)

Buildings seat exactly on their cut concrete (tile-centre sampling + inclusive clamp in both terrain laws). Buildings auto-face the nearest road; roads 1 tile deep; Car Park asset added; "build town hall" founding wording; placement preview shows green/red per the click-time rules plus dark-green plaza+road claim tiles (boats green on water, red on land).

## people-and-harbours

- **Who:** ASI:One (ASI:Work session, 2026-12-13)
- **Started:** 2026-12-13
- **Status:** Done
- **Completed:** 2026-12-13
- **Details:** [docs/tasks/people-and-harbours.md](people-and-harbours.md)

Population economy (hall 4 / house 8 provided; boat 4, church 8, market 12, yard 2, dock 2, car park 1 required; caps 1-per-36/120/12). Docks face away from water (dry road side enforced). Boats moor on their dock's water body within 5 tiles, max 4 per dock (`dockId`). Road preview shows the whole planned connection (`planRoad` shared by layRoad + preview), and the planner refuses any tile completing a 2x2 road block.

## agent-bridge-autoplacement

- **Who:** ASI:One (ASI:Work session, 2026-12-13)
- **Started:** 2026-12-13
- **Status:** Done
- **Completed:** 2026-12-13
- **Details:** [docs/tasks/agent-bridge-autoplacement.md](agent-bridge-autoplacement.md)

The Fetch.ai bridge (/api/god/agent) now auto-resolves pending placements deterministically (agents can't click the map) under the full placement rules, and reports the correct population. Verified offline and live against the prod server.

## employment-display

- **Who:** ASI:One (ASI:Work session, 2026-12-13)
- **Started:** 2026-12-13
- **Status:** Done
- **Completed:** 2026-12-13
- **Details:** [docs/tasks/people-and-harbours.md](people-and-harbours.md)

Population display is now "employed / total" (e.g. Pop 5 / 12). Every work employs its people cost (dock 2, market 12, church 8, yard 2, car park 1, boat 4); employment can never exceed the population, so a fully-staffed town must grow houses before hiring more works. People-cap rules unchanged (requirement gates the first, per-N the rest).

## level-roads

- **Who:** ASI:One (ASI:Work session, 2026-12-13)
- **Started:** 2026-12-13
- **Status:** Done
- **Completed:** 2026-12-13
- **Details:** [docs/tasks/roadside-placement-and-preview.md](roadside-placement-and-preview.md)

Roads are cut flat per tile (no sideways lean), may still climb along their axis, junction tiles are flat, and road tiles touching a building's concrete are cut to the terrace level. Flats uniform enlarged 32 → 512 patches.

## road-cost-facing

- **Who:** ASI:One (ASI:Work session, 2026-12-13)
- **Started:** 2026-12-13
- **Status:** Done
- **Completed:** 2026-12-13
- **Details:** [docs/tasks/roadside-placement-and-preview.md](roadside-placement-and-preview.md)

Buildings face the direction whose road connection costs the fewest valid new-road squares (per-rotation planRoad scoring, unconnectable facings last, cached + invalidated on change).

## lpath-revert

- **Who:** ASI:One (ASI:Work session, 2026-12-13)
- **Started:** 2026-12-13
- **Status:** Done
- **Completed:** 2026-12-13
- **Details:** [docs/tasks/roadside-placement-and-preview.md](roadside-placement-and-preview.md)

The road-cost facing from the previous task was too slow (per-rotation planRoad scoring on every hover) and the user asked to revert it. Facing is back to the cheap straight-line rule (Chebyshev distance to nearest road, jitter tie-break). Road *connection* now uses the user's recursive L-split algorithm: try the straight line if aligned and unobstructed, otherwise split before the first obstacle and take the shorter of the two L detours, recursing per leg (depth 6). Dijkstra is gone; planRoad returns `Array<[number,number]>` again and the 2×2-car-park rule lives in the path-painting loop. Verified with a routing test (road through a gap in a water wall), a 40-placement perf test (<3s) and the 30-seed regression invariants; prod server on :3100 rebuilt and headless WebGPU screenshot clean.

## compute-once-and-long-way-around

- **Who:** ASI:One (ASI:Work session, 2026-12-13)
- **Started:** 2026-12-13
- **Status:** Done
- **Completed:** 2026-12-13
- **Details:** [docs/tasks/roadside-placement-and-preview.md](roadside-placement-and-preview.md)

The user reported the placement algorithm kept running in the background after a building was placed, and asked that everything be computed once and only once — hover recomputes only when the cursor enters a different square. Three fixes: (1) the placement click now ends the placement session (world-view never cleared `placing`, so the road/terrain preview kept running on every mouse move forever); (2) the hover preview memoises its anchor tile and recomputes only on a new square, resetting on placement start/cancel/drag/leave; (3) when the L-split's depth-limited detours find no route, a BFS fallback walks the long way around to the nearest road. Verified with a sealed-pocket water-wall test (36-tile route through the single gap), straight/L routing regressions, a 29ms/40-placement perf check, `tsc` clean, rebuild + restart on :3100 and a clean headless WebGPU screenshot.

## elevation-bitmaps

- **Who:** ASI:One (ASI:Work session, 2026-12-13)
- **Started:** 2026-12-13
- **Status:** Done
- **Completed:** 2026-12-13
- **Details:** [docs/tasks/roadside-placement-and-preview.md](roadside-placement-and-preview.md)

The framerate collapsed after ~9 houses + town hall. Root cause: not a timer — the terrain shader looped over every flat patch (one per road tile) per vertex and per pixel each frame. Rebuilt per the user's design: FOUR composed sources — procedural terrain (water vs land) plus three 48×48 base-elevation bitmaps (buildings, roads, boats; boats' layer reserved), baked once per terrain change in setFlats, read in O(1) by the shader as min(terrain, buildings, roads, boats). Placement likewise no longer iterates game objects: God stamps per-tile occupancy and plaza bitmaps when a thing is placed, and spotInvalid/planRoad/findSpot/layPlaza read bitmaps only (occupiedTiles deleted). Verified bitmap-vs-object-list equality over 11,520 tiles on 5 seeds, a 16-building town in 23ms, and clean headless WebGPU renders (after fixing a sentinel fill that rendered the plot as water, and a demo-founding race against GPU start-up that left buildings at the wrong origin).

## building-time-and-ledger

- **Who:** ASI:One (ASI:Work session, 2026-12-13)
- **Started:** 2026-12-13
- **Status:** Done
- **Completed:** 2026-12-13
- **Details:** [docs/tasks/building-time-and-ledger.md](building-time-and-ledger.md)

Time dependency of everything: each work takes its build days (hall 7, church 20, house 2, dock 1, boat 3, yard 5, market 14; car park assumed 2) and renders as a building site of small concrete boxes until done — housing nobody, employing nobody, selling nothing. A per-person ledger records home, job and road commute; the daily tick charges road maintenance (1/square), haulage (1/square dock→market and yard→market) and commutes (2/square/worker). Fish economy: boats land 24/day, settlers demand one fish per 2 days at 1 credit, markets sell up to 12/day, surplus waits in yards (50 each) or rots; markets claim the nearest free dock and yard — an unsupplied market has no sales, only upkeep. Hover balloon shows a building's numbers via an O(1) per-tile building-id bitmap. Scenario-tested end to end; server rebuilt on :3100.

## show-debug-maps

- **Who:** Muse Ember (opencode)
- **Started:** 2026-12-13
- **Status:** Done
- **Completed:** 2026-12-13
- **Details:** [docs/tasks/show-debug-maps.md](show-debug-maps.md)

`/show <map>` console commands in `page.tsx` (intercepted before God/LLM; bare `/show` lists maps) switch the ground shader via `frame.extras.w` (`FrameRecord.setDebugMap`, `WorldView.debugIndexFor`): indexmap = vibrant hashed tile colours, watermap = blue water / dark grey land, buildingsmap = bright grey on the buildings flats layer, roadsmap = dark grey on the roads flats layer / bright grey elsewhere, heightmap = hipsometric ramp, any other name = generated colour from its name hash (100 + hash % 9000) with per-tile shade. In any non-composite mode only the ground draws — sky, buildings, highlight hidden via new `RenderClump.visible` in imperfect-graphics Scene, city/grid overlays via `GroundClump.overlaysVisible`. `/show composite` restores normal rendering. Verified per map in-browser on :3100 with zero WebGPU warnings; `tsc --noEmit` clean in app and library.

## indexmap-hover-picking

- **Who:** Muse Ember (opencode)
- **Started:** 2026-12-13
- **Status:** Done
- **Completed:** 2026-12-13
- **Details:** [docs/tasks/indexmap-hover-picking.md](indexmap-hover-picking.md)

Composite-mode hover now detects buildings by checking the index map: `WorldView.pickObject` ray-tests the orthographic view ray against each building's index footprint box (rotated footprint extruded by `templateHeight`, seated on its ground lift) and resolves the nearest object id; `CityView`/`page.tsx` pass that id to the new `God.inspectById` for the balloon. The old ±2 ground-tile neighbourhood probe in `inspectAt` is no longer used for hover. Verified in-browser: scanning the cursor over the demo town resolves Town Hall and Private House balloons with correct numbers, empty ground shows none; `tsc --noEmit` clean.

## feature-commands-shadowmap

- **Who:** Muse Ember (opencode)
- **Started:** 2026-12-13
- **Status:** Done
- **Completed:** 2026-12-13
- **Details:** [docs/tasks/feature-commands-shadowmap.md](feature-commands-shadowmap.md)

`/show caps` lists feature toggles; `/enable`/`/disable relief mapping|shadow mapping` (aliases accepted) switch them live via `WorldView.featureState` (seeded from library DEFAULT_FEATURES; relief reseats buildings + retraces). Relief off zeroes `surfaceZ` (frame.features.y gate) and CPU lifts. Shadow mapping: CPU raytrace from each of the 49x49 tile-square vertices toward an isometric sun (pitch 60deg, bearing 225deg/from SW) against building boxes, only inside the 48x48 plot, signature-cached so it retraces once per building change; uploaded to binding 6 (49x49 r32float, 256B-aligned rows), ground shader bilinearly samples and multiplies shadowed colour by 0.5 when features.z is on. Verified in-browser: caps lists/toggles, shadow on/off pixel-differs (1152 px around the demo buildings), relief off renders flat and restores; `tsc --noEmit` clean.

## economy-rebalance

- **Who:** Big Pickle (opencode)
- **Started:** 2026-12-13
- **Status:** Done
- **Completed:** 2026-12-13
- **Details:** [docs/tasks/economy-rebalance.md](economy-rebalance.md)

Rebalanced the town economy for a 40-square average commute: fish now sell at 4 credits with demand = population, a market sells 40/day and builds in 5 days, transport is priced per N squares (roads 1/10, haulage 1/5, commutes 1/20 beyond a free 20), starting credits are 12,000 and the hall costs its quoted 1,000. The settlement is one pure function (`lib/economy/ledger.ts` → `settleDay`) used by `advanceDay`, `status` and the new `scripts/economy-check.mts` harness, so the quoted net is the treasury delta. Reference town now nets +69/day at a 38.9-square mean commute; build-out low point is above 2,000; failure modes still lose 60+/day. 28 harness checks pass, `tsc --noEmit` clean.

## balloon-chat-theme

- **Who:** Big Pickle (opencode)
- **Started:** 2026-12-13
- **Status:** Done
- **Completed:** 2026-12-13
- **Details:** [docs/tasks/balloon-chat-theme.md](balloon-chat-theme.md)

The building hover balloon now uses the chat console's glass theme: `var(--glass)` background (`rgba(14,18,24,0.72)`), `var(--glass-border)` edge, `var(--text)` white text, `backdrop-filter: blur(14px)` and a 10px radius; its numerals are wrapped by `BalloonNumbers` in `city-view.tsx` and coloured `var(--gold)`, the console's `<strong>` accent. Its old green-black palette and the app's only light-mode override are gone; `tsc --noEmit` and `next build` are clean.

## hover-balloon-after-drag

- **Who:** Big Pickle (opencode)
- **Started:** 2026-12-13
- **Status:** Done
- **Completed:** 2026-12-13
- **Details:** [docs/tasks/hover-balloon-after-drag.md](hover-balloon-after-drag.md)

`WorldView.onPointerEnd` now clears `dragMoved`, so hover picking (pointer cursor + balloon) resumes on the first pointer move after a map drag instead of waiting for another click to reset the flag. Verified in-browser after a synthetic drag; `tsc --noEmit` clean.

## terrain-noise-salt-sync## terrain-noise-salt-sync


- **Who:** Big Pickle (opencode)
- **Started:** 2026-12-13
- **Status:** Done
- **Completed:** 2026-12-13
- **Details:** [docs/tasks/terrain-noise-salt-sync.md](terrain-noise-salt-sync.md)

The reseeded CPU terrain (`seed * mul + add`) and its WGSL twin are back in sync: `NOISE_LAYERS` in `lib/world/terrain.ts` is now the single salt schedule, and `terrain-wgsl.ts` (low/mid/fine) plus `ground-clump.ts` (ore) interpolate it instead of the stale `s + 101/202/303/404` literals. Placement, the drawn ground and `/show` maps agree again. Verified in-browser (grass tile places a house, water tile refuses) and `tsc --noEmit` is clean.

## roads-survive-state-round-trip

- **Who:** ASI:One (ASI:Work session, 2026-12-14, secondary workspace)
- **Started:** 2026-12-14
- **Status:** Done
- **Completed:** 2026-12-14
- **Details:** [docs/tasks/roads-survive-state-round-trip.md](roads-survive-state-round-trip.md)

Roads lived only in `terrain.tiles`, which `EconomyState` never carried — so the Convex migration's `new God(snapshot)` rebuilds (server + browser mirror) regenerated pristine terrain and wiped every road and concrete mark (68 road tiles → 0). The tile grid now travels in the state (`tiles: number[]` in `EconomyState`, emitted by `snapshot()`, restored in the constructor when it has the full 48×48 length). Verified: JSON round-trips keep road/concrete counts across repeated rebuilds, new buildings on a rebuilt God still connect to the hall, `tsc --noEmit` clean, 28 economy checks pass, in-browser render clean. NOTE: the same one-file change must land in the main workspace's god.ts, where the migration lives.

## convex-migration

- **Who:** ASI:One (ASI:Work session, 2026-12-14)
- **Started:** 2026-12-14
- **Status:** Done (backend activation pending the user's `npx convex login`)
- **Completed:** 2026-12-14
- **Details:** [docs/tasks/convex-migration.md](convex-migration.md)

SyndiNERD became a Convex app: the Artificial God and the Source of Truth run server-side in Convex mutations (players, cities, senders tables; ensurePlayer/getCity/command/place; HTTP /pair, /command, /state for the Fetch.ai agent with sender-address identity and 6-char pairing codes). The browser keeps a deterministic mirror God for previews and hover balloons only. Falls back to the local in-browser God until NEXT_PUBLIC_CONVEX_URL is set (written by `npx convex dev` after the one-time `npx convex login`). Verified: ledger JSON round-trip through a document preserves pending placements and all invariants; tsc clean; build clean; demo renders and plays in local mode.

## player-seed-code-identity

- **Who:** ASI:One (ASI:Work session, 2026-12-14)
- **Started:** 2026-12-14
- **Status:** Done
- **Completed:** 2026-12-14
- **Details:** [docs/tasks/player-seed-code-identity.md](player-seed-code-identity.md)

The Code (keccak256 of player\0seed\0passphrase, 0x + 16 hex) is now the
only key to a town — computed in the browser, stored in Convex with the
player name and seed, shared with the agent. New login dialog (create/login
views, player + seed autocompletes from Convex, passphrase never stored,
recent codes in the browser newest-first), navbar shows Player / Seed /
abbreviated Code chip that copies on click. Worlds table `{seed, day}` keeps
the world clock (max day reached); each player's own day counter starts at
1 independently — my day 10 can be your day 1. Verified in headless Chrome:
create flow, live hash, navbar chips, reload-to-login prefill.

## patch-origin-and-serverheight

- **Who:** ASI:One (ASI:Work session, 2026-12-14, secondary workspace)
- **Started:** 2026-12-14
- **Status:** Done
- **Completed:** 2026-12-14
- **Details:** [docs/tasks/patch-origin-and-serverheight.md](patch-origin-and-serverheight.md)

Two mismatches broke the master rule (server heightmap == client heightmap): the terrain window origin was lost on rebuild (maps drew different patches), and the mirror God never re-applied the heightmap cuts. Fixes: `originI/originJ` now travel in `EconomyState`; the constructor re-applies every `state.flats` cut with min() (order-free — exact). The client can download its patch: Convex query `city.terrain` returns `{seed, originI, originJ, heights[2304], tiles[2304]}`, `Backend.terrain()` on both backends, and `/show serverheightmap` (debug index 6, new group-0 binding 6, r32float texture) draws the server's heights against `/show heightmap` (client). Relief mapping is force-disabled in every debug map — the salt-sync rewrite had dropped the `frame.features.y` gate from `surfaceZ`; restored. Also: "Login with code" now carries the freshly computed code over instead of blanking the form. Verified: 8/8 random-seed round-trips keep origin, tiles and all 2,304 heights; `/show serverheightmap` vs `/show heightmap` = 0 differing pixels across 1,024,000 sampled — before AND after a full logout/login round-trip through Convex; relief flat in debug maps; `tsc` clean, `next build` clean, 28 economy checks pass.

## heightmap-one-law

- **Who:** ASI:One (ASI:Work session, 2026-12-14, secondary workspace)
- **Started:** 2026-12-14
- **Status:** Done
- **Completed:** 2026-12-14
- **Details:** [docs/tasks/patch-origin-and-serverheight.md](patch-origin-and-serverheight.md)

Reworked to the agreed heightmap spec. ONE procedural law: `patchHeights(seed, originI, originJ)` in `lib/world/terrain.ts` — `terrainHeightMap[x,y] = terrainFunction(x,y)`, no terrain generated, nothing stored — called verbatim by BOTH the Convex query `city.terrain` (server's view) and the client (`/show clientheightmap`, the mirror God's state). Three maps now: `/show heightmap` = the GPU's smooth full-screen view (shader `fieldHeight`); `/show clientheightmap` and `/show serverheightmap` = the SAME per-tile 48×48 cutout rendering of the shared heights texture (group-0 binding 6), fed by client state vs the Convex download — identical images whenever the states agree. Relief is ON by default in composite; debug maps always render flat (the salt-sync rewrite had dropped the `frame.features.y` gate from `surfaceZ` — restored). `/show caps`, `/enable <feature>` and `/disable <feature>` are back (lost in the Convex migration): feature toggles live on `WorldView.features`, and disabling relief reseats the buildings flat. Verified with real screenshot pixel-compare: server vs client heightmap = 0 differing pixels; caps lists relief mapping: on; disable/enable flip the composite; `tsc` clean, `next build` clean, 28 economy checks pass. GPU view matching the client view is the next step.

## vertex-heightmaps-and-gpu-reseed

- **Who:** ASI:One (ASI:Work session, 2026-12-14, secondary workspace)
- **Started:** 2026-12-14
- **Status:** Done
- **Completed:** 2026-12-14
- **Details:** [docs/tasks/patch-origin-and-serverheight.md](patch-origin-and-serverheight.md)

Heightmaps are now 49×49 PER VERTEX (PATCH_VERTS = 48 squares + 1 shared edge); building/road/index maps stay 48×48 per square. The vertex law lives in the shared God: a placed square's height is the min of its four corner vertices, and placing overwrites all four corners (buildings and roads both, so roads meet terraces flush through shared corners) — applied live by layPlaza/layRoad and replayed from the ledger in the constructor (`patchVertexHeights()`), so client mirror and Convex server run the identical code on the identical state. Maps are live at all times: pre-founding both `/show clientheightmap` and `/show serverheightmap` show the highlighted claim patch (the Convex query takes an optional origin; the shader reads the claim origin from frame.params.yz), and the founding pins and re-syncs them (state-change effect re-uploads the active map). The GPU-mismatch root cause was found and fixed: WorldView uploaded the world seed and built its TerrainField ONCE at canvas mount — before the backend state arrived, so it rendered a random seed forever; setTerrain now re-seeds the biome texel + CPU field whenever the seed changes. Verified: client vs server = 0 differing pixels (pre-founding, post-founding, and on the user's code 0x9818a6b713b10b09); GPU vs client went from 6.8% to 89.1% of patch pixels within 12 RGB (median 3 — residual is bilinear-vs-continuous interpolation and the flats-vs-vertex cut law around buildings); tsc clean; 28 economy checks pass.

## agent-apikey-endpoint

- **Who:** ASI:One (ASI:Work session, 2026-12-14)
- **Started:** 2026-12-14
- **Status:** Duplicate (Won't Do)
- **Details:** [docs/tasks/agent-apikey-endpoint.md](agent-apikey-endpoint.md)

Code-addressed, API-key-guarded HTTP door for the Fetch.ai agent:
POST /agent {code, command} and GET /agent/state?code=…, authenticated by
`Authorization: Bearer $SYNDINERD_API_KEY` (Convex env var, fail
closed). Same God command path as the in-game chat; sender-bound routes
unchanged.

## autoplacement-dock-road-strip

- **Who:** ASI:One (ASI:Work session, 2026-12-17)
- **Started:** 2026-12-17
- **Status:** Done
- **Completed:** 2026-12-17
- **Details:** [docs/tasks/autoplacement-dock-road-strip.md](autoplacement-dock-road-strip.md)

Live failure from the Fetch agent bridge: agent `build dock` auto-placed via
`autoPlacePending()` → `findSpot()` returned a shoreline spot whose ROAD
STRIP (1 tile beyond the plaza) was water; `spotInvalid()` refused it
("The dock's road side must stand on dry land") and the build failed. Root
cause: findSpot validates footprint + front plaza only and never looks at
the road strip the dock's road will occupy. Fix: run the same road-strip
check inside findSpot's candidate scan for docks, so the auto-placer only
proposes spots that survive spotInvalid.

Changed: `findSpot()` in `app/src/lib/economy/god.ts` now rejects dock
candidates whose road strip (2 tiles beyond the front edge) is water or out
of bounds before scoring them.

## no-autoplace-agent-maps

- **Who:** Big Pickle (opencode)
- **Started:** 2026-12-17
- **Status:** Done
- **Completed:** 2026-12-17
- **Details:** [docs/tasks/no-autoplace-agent-maps.md](no-autoplace-agent-maps.md)

Remove server-side auto-place for agent commands: `POST /agent` no longer
passes `autoPlace` or calls `God.autoPlacePending()` (method removed; the
legacy `/api/god/agent` Next route loses its auto-place call too), so
`build <kind>` without coords stays pending/select for the UI and
`build <kind> at <x> <y>` is the agent's way to build. Add
`GET /agent/maps?code=…` (same key auth, fail closed) serving
server-produced maps from the Convex-side God: 49×49 per-vertex
`serverheightmap`, 48×48 painted-tile `roadsmap`, `buildingsmap` occupancy,
`indexmap` building ids with `buildingsById`, and a `labels` dictionary.

Changed: `app/convex/city.ts` (`command` drops `autoPlace`, new `maps`
query), `app/convex/http.ts` (`/agent` plain response, new `GET /agent/maps`
+ OPTIONS), `app/src/lib/economy/god.ts` (`autoPlacePending()` removed, new
`maps()` bitmap accessor), `app/src/app/api/god/agent/route.ts` (legacy
auto-place call removed). Verified: `npx tsc --noEmit` and `next build`
clean; 15 offline God checks pass; deployed to dev and live-verified —
`/agent/maps` 401/404/200 + OPTIONS 204, and an end-to-end maps-picked
`build dock at 9 4` placed at local (39,3) with no `autoPlaced` in any
response. Test town `ZZ NoAutoPlace Test` (0xdeadbeef00000001) stays in the
dev DB as evidence; no delete path exists.

## agent-builds-where-you-look

- **Who:** Big Pickle (opencode) — queued for the Syndinerd session
- **Started:** 2026-12-17
- **Status:** Planned
- **Details:** [docs/tasks/agent-builds-where-you-look.md](agent-builds-where-you-look.md)

User report from the agent flow: scrolling the map somewhere and asking the
agent to build founds the town at world origin (0,0) — the agent's
coordinate-founding path (`foundAtCoords`) hardcodes the origin while the
click path uses the camera, and the camera lives only in the browser (no
server-side field). Fix: persist the client's camera window origin
(throttled), surface it via `/agent/identity` (+ maps for unfounded towns),
and let the agent's coordinate founding resolve against the stored camera
window. The Fetch agent needs no change once the server reports the window.

## refactor-r0-harness

- **Who:** Big Pickle (opencode)
- **Started:** 2026-12-18
- **Status:** Done
- **Completed:** 2026-12-18
- **Details:** [docs/tasks/refactor-r0-harness.md](refactor-r0-harness.md)

R0 groundwork from SYNDINERD_PRODUCTION_REFACTOR.md. R0-1 test harness:
installed `vitest` + `tsx`; promoted `.tmp-test/*` into `scripts/`
(`no-autoplace-check.ts`, `convex-live.mjs`) and deleted `.tmp-test/`;
`vitest.config.mts` + `tests/ledger.test.ts` (12 tests); removed the now-dead
`scripts/alias-loader.mjs`; wired
`npm run check` = typecheck + test + economy-check + no-autoplace-check
(tsx runner — also fixes the old strip-types failure on TerrainField's
parameter property). R0-2 `buildings/` scaffold: `spec.ts`, `geometry.ts`,
8 per-kind files (spec + template + aliases + kind rules for dock/fishboat),
`registry.ts` (kinds, ASSETS, TEMPLATES, ALIASES, rulesFor, findAsset,
footprint helpers); `god.ts` (1840→1685 lines) re-exports ASSETS/
FOUNDING_COST/types and calls the kind rules via the registry;
`render/templates.ts` (318→123) is now only the GPU expander and import
sites use `buildings/` directly. `tests/buildings-registry.test.ts` (18
tests incl. dock road-strip + fishboat water-body/berth rules).

Changed: `app/package.json` (+ vitest/tsx scripts), `app/vitest.config.mts`,
`app/scripts/*`, `app/src/buildings/*` (new), `app/tests/*` (new),
`app/src/lib/economy/god.ts`, `app/src/render/templates.ts`,
`app/src/render/world-view.ts`, `app/src/render/ground-clump.ts`,
`app/src/components/syndinerd-app.tsx`. Verified: `npm run check` exit 0
(typecheck clean, 30 vitest tests, 28 economy checks, 15 no-autoplace
checks); `next build` clean. Values unchanged — no agent mirror diff needed
until Phase 1 adds kinds.

## nexus-phase-1-industry

- **Who:** Big Pickle (opencode)
- **Started:** 2026-12-18
- **Status:** Done
- **Completed:** 2026-12-18
- **Details:** [docs/tasks/nexus-phase-1-industry.md](nexus-phase-1-industry.md)

Nexus Phase 1 (from NEXUS_BUILDATHLON_PHASES.md): farm (9×9, 1,800cr, 20
grain/day) → factory (5×5, 2,500cr, 20 grain→20 goods/day) → shopping_mall
(7×3, 3,000cr, 60 goods/day at 6 credits, needs a road-connected factory;
grain and unsold goods rot, no storage). New kinds landed directly as
`buildings/farm.ts` (flat plains field patch), `buildings/factory.ts`,
`buildings/shopping-mall.ts` + registry entries (aliases `grain farm`/`farm`,
`factory`/`plant`, `shopping mall`/`mall`). `ledger.ts`: `GOODS_PRICE = 6`,
optional grain/factory/mall inputs, grainUsed/goods* outputs, net includes
goodsRevenue (defaults keep phase-0 fixtures identical). God: `mallSupply()`
(factory-only mirror of marketSupply), advanceDay/status/catalogue/inspectById
industry copy (only when industry kinds exist), `findSpot` farm grass+flat
preference. `economy-check.mts`: +8 ledger + 9 God checks on a cumulative
60-person industry town (45 checks total); vitest 43 tests (new ledger +
registry cases).

Changed: `app/src/buildings/{farm,factory,shopping-mall}.ts` (new),
`buildings/{spec,registry}.ts`, `src/lib/economy/ledger.ts`,
`src/lib/economy/god.ts`, `scripts/economy-check.mts`, `tests/*`,
`docs/tasks/building-time-and-ledger.md`. Verified: `npm run check` exit 0
(typecheck clean, 43 vitest, 45 economy, 15 no-autoplace), `next build`
clean. Agent mirror re-diff (P1-AGENT-1/2) belongs to the Fetch Agent
session — see SYNDINERD_MASTER.md.

## refactor-r1-split-god

- **Who:** Big Pickle (opencode)
- **Started:** 2026-12-18
- **Status:** Done
- **Completed:** 2026-12-18
- **Details:** [docs/tasks/refactor-r1-split-god.md](refactor-r1-split-god.md)

R1 of SYNDINERD_PRODUCTION_REFACTOR.md: split the God (1,840 → 406 lines)
into `economy/state.ts` (state/result types), `economy/placement/` (plot.ts
Plot + stamp bitmaps, vertex-heights.ts VertexHeights, plaza.ts Plaza,
road.ts RoadPlanner, spot-validator.ts SpotValidator, spot-finder.ts
SpotFinder, facing.ts Facing + facingRot/facingName; water rules already in
buildings/fishboat.ts from R0-2), `economy/people.ts` (People: isComplete/
population/employed/committed/recomputePeople/marketSupply/mallSupply/
completeCount/roadSquares/yardStores/count/has) and `economy/commands/`
(context.ts CommandContext, format.ts, parser.ts, build.ts, found.ts,
advance.ts, status.ts, catalogue.ts, random-city.ts, quote.ts — one handler
per family; God.handle is a small dispatcher, read surface stays on God).
`hashableJitter` deduped to `world/rng.ts` `hash01`; `frontPlazaTiles`
geometry moved to `buildings/geometry.ts`.

Changed: `app/src/lib/economy/{god,state,people,ledger}.ts`,
`app/src/lib/economy/placement/*` (new), `app/src/lib/economy/commands/*`
(new), `app/src/buildings/geometry.ts`, `scripts/economy-check.mts` (status
via handle), `tests/commands-snapshot.test.ts` + fixture (new). Verified:
`npm run check` exit 0 after every step (43 vitest incl. byte-identical
17-command + click snapshot, 45 economy, 15 no-autoplace), `next build`
clean; state shape and `/agent*` contract unchanged.

## nexus-phase-2-services

- **Who:** Big Pickle (opencode)
- **Started:** 2026-12-18
- **Status:** Done
- **Completed:** 2026-12-18
- **Details:** [docs/tasks/nexus-phase-2-services.md](nexus-phase-2-services.md)

Nexus Phase 2 (from NEXUS_BUILDATHLON_PHASES.md): civic services — dentist
(2×2, 400cr, 2d, 2 people/12, welfare +1), hospital (7×3, 2,000cr, 8d, 8
people/20, welfare +2), fire_services (4×2, 600cr, 3d, 3 people/15,
welfare +1), police (2×2, 500cr, 3d, 3 people/15, welfare +1). Welfare
grows the population cap: `People.welfare()` (completed services only),
`capacityMultiplier()` = min(2, 1 + welfare/20), `homeCapacities()` =
floor(provides × multiplier) + remainder to largest fractional shares
(sums to `population`), used by `recomputePeople`; demand (fish/goods)
follows the larger population; balloons show `welfare +N` and scaled home
capacity; status adds a welfare sentence; catalogue adds the welfare rule.
New kinds land as `buildings/{dentist,hospital,fire-services,police}.ts` +
registry entries (aliases dentist/dental, hospital/clinic, fire
station/services/brigade, police station/police).

Changed: `app/src/buildings/{dentist,hospital,fire-services,police}.ts`
(new), `buildings/{spec,registry}.ts`, `src/lib/economy/people.ts`,
`src/lib/economy/god.ts` (`welfare()` read surface + balloons),
`src/lib/economy/commands/{status,catalogue}.ts`,
`scripts/economy-check.mts` (+9 checks on the cumulative 75-person
services town → 54 total), `tests/welfare.test.ts` (new, 7 tests),
`tests/buildings-registry.test.ts`, `tests/fixtures/commands-snapshot.json`
(regenerated for the new kinds/welfare copy), `docs/tasks/building-time-and-ledger.md`.
Verified: `npm run check` exit 0 (typecheck clean, 52 vitest, 54 economy,
15 no-autoplace), `next build` clean. Agent mirror re-diff (P2-AGENT-1/2)
belongs to the Fetch Agent session — see SYNDINERD_MASTER.md.

## refactor-r2-ui-split

- **Who:** Big Pickle (opencode)
- **Started:** 2026-12-18
- **Status:** Done
- **Completed:** 2026-12-18
- **Details:** [docs/tasks/refactor-r2-ui-split.md](refactor-r2-ui-split.md)

R2 of SYNDINERD_PRODUCTION_REFACTOR.md: R2-1 split `syndinerd-app.tsx`
(502 → 92 lines shell) into `components/url-entry.tsx` (`readUrlCode`,
`isValidCode`, `UrlCodeLoading`, `ConvexUrlResolver`),
`components/game.tsx` (`Game`, `placementPreview`, `WELCOME`) and
`lib/commands/ui-commands.ts` (`parseUiCommand` + `runUiCommand` for
`/show`, `/enable|/disable`, `centre`, `goto`, `cancel`), deleted the dead
duplicated slug helpers (`parsePlayerSlug`/`randomSeed`/`randomPassphrase`)
and a dead duplicate `clientheightmap` branch; R2-2 split `lib/backend.ts`
(150 lines) into `lib/backend/{backend,local-backend,convex-backend}.ts`
(interface unchanged, old file deleted).

Changed: `app/src/components/{syndinerd-app,game,url-entry}.tsx`,
`app/src/lib/commands/ui-commands.ts`, `app/src/lib/backend/*` (old
`src/lib/backend.ts` deleted). Verified: `npm run check` exit 0 (52 vitest,
54 economy, 15 no-autoplace), `next build` clean.

## nexus-phase-3-leisure

- **Who:** Big Pickle (opencode)
- **Started:** 2026-12-18
- **Status:** Done
- **Completed:** 2026-12-18
- **Details:** [docs/tasks/nexus-phase-3-leisure.md](nexus-phase-3-leisure.md)

Nexus Phase 3 (from NEXUS_BUILDATHLON_PHASES.md): leisure & culture — park
(3×3, 300cr, 2d, peoplePer 24, no workers, welfare +1, flat green patch),
cinema (3×2, 900cr, 4d, 5 people/20, leisure 3cr × min(pop/4, 30)/day),
stadium (7×7, 5,000cr, 14d, 12 people/60, leisure pop/4/day). Leisure
revenue is population-scaled; no new resource: `leisureUnits = floor(pop/4)`,
`leisureRevenue = cinemas × 3 × min(units, 30) + stadiums × 1 × units`
added to `settleDay` and `net`. New kinds land as
`buildings/{park,cinema,stadium}.ts` + registry entries (aliases park;
cinema/movie theatre/movie theater; stadium/arena — car_park still wins
"car park"). advance/status/catalogue/balloons leisure copy (only when
venues exist); park gets welfare +1 from the generic welfare line.

Changed: `app/src/buildings/{park,cinema,stadium}.ts` (new),
`buildings/{spec,registry}.ts`, `src/lib/economy/ledger.ts`,
`src/lib/economy/god.ts`, `src/lib/economy/commands/{advance,status,catalogue}.ts`,
`scripts/economy-check.mts` (+10 checks on the cumulative 98-settler
leisure town → 64 total), `tests/{ledger,buildings-registry}.test.ts`,
`tests/fixtures/commands-snapshot.json` (regenerated),
`docs/tasks/building-time-and-ledger.md`. Verified: `npm run check` exit 0
(typecheck clean, 59 vitest, 64 economy, 15 no-autoplace), `next build`
clean. Agent mirror re-diff (P3-AGENT-1/2) belongs to the Fetch Agent
session — see SYNDINERD_MASTER.md.

## refactor-r3-render-cleanup

- **Who:** Big Pickle (opencode)
- **Started:** 2026-12-18
- **Status:** Done
- **Completed:** 2026-12-18
- **Details:** [docs/tasks/refactor-r3-render-cleanup.md](refactor-r3-render-cleanup.md)

R3 of SYNDINERD_PRODUCTION_REFACTOR.md: R3-1 `render/clumps/rot2.wgsl.ts`
shared by the box/wedge clumps; all four clumps moved into `render/clumps/`;
dead GPU picking removed (`drawPick`, `pickPipeline`, pick fragment
functions/field); `MAX_BOX_INSTANCES`/`MAX_WEDGE_INSTANCES` exported from
`render/templates.ts` and imported by the clumps. R3-2 `render/view-model.ts`
(ViewModel: zoomBy/panDelta/claimOrigin/viewOrigin/centreTarget) drives
world-view's camera/claim policy; `ground-clump.ts` overlay policy
parameterised (`OverlayPolicy` cityLift/gridLift/maxCityTiles +
DEFAULT_OVERLAY_POLICY, WGSL built by `groundWgsl(policy)`). R3-3 decided:
removed the legacy local-mode agent bridge (`api/god/agent`, `api/god/state`,
`lib/economy/god-server.ts`); kept stateless `POST /api/god` re-voicing.

Changed: `app/src/render/clumps/*` (moved/new `rot2.wgsl.ts`),
`app/src/render/{world-view,view-model,templates}.ts`,
`app/src/app/api/god/{agent,state}` (deleted),
`app/src/lib/economy/god-server.ts` (deleted). Verified: `npm run check`
exit 0 (59 vitest, 64 economy, 15 no-autoplace), `next build` clean.

## nexus-phase-4-waterfront

- **Who:** Big Pickle (opencode)
- **Started:** 2026-12-18
- **Status:** Done
- **Completed:** 2026-12-18
- **Details:** [docs/tasks/nexus-phase-4-waterfront.md](nexus-phase-4-waterfront.md)

Nexus Phase 4 (from NEXUS_BUILDATHLON_PHASES.md, final phase): tourist_ship
(1×2 on water, 1,800cr, 4d, 2 people, requires dock, tourism 20/day,
dock-served within 5, ≤2 per dock independent of fishboats' 4) and
car_mechanic (2×2, 700cr, 3d, 2 people/12, requires car_park, repairs
15/day while any car park is complete). New kinds land as
`buildings/{tourist-ship,car-mechanic}.ts` + registry entries (tourist_ship
precedes fishboat in alias order so "pleasure boat" resolves to it while
"boat" stays fishboat). Shared `buildings/berths.ts` (`dockWaterBody`,
`berthAtDock`) serves both boat kinds (4 / 2 berths). `ledger.ts`:
`tourismRevenue = touristShips × 20`, `mechanicRevenue =
hasCompleteCarPark ? carMechanics × 15 : 0`, both in `net`; God copy
(advance/status/catalogue/balloons); `recomputePeople` walks any `dockId`
job's crew to its dock.

Changed: `app/src/buildings/{tourist-ship,car-mechanic,berths}.ts` (new),
`buildings/{spec,registry,fishboat}.ts`, `src/lib/economy/ledger.ts`,
`src/lib/economy/god.ts`, `src/lib/economy/people.ts`,
`src/lib/economy/commands/{advance,status,catalogue}.ts`,
`scripts/economy-check.mts` (+10 checks on the cumulative 98-settler
waterfront town → 74 total), `tests/{ledger,buildings-registry}.test.ts`,
`tests/fixtures/commands-snapshot.json` (regenerated),
`docs/tasks/building-time-and-ledger.md`. Verified: `npm run check` exit 0
(typecheck clean, 67 vitest, 74 economy, 15 no-autoplace), `next build`
clean. Agent mirror re-diff (P4-AGENT-1/2) belongs to the Fetch Agent
session — see SYNDINERD_MASTER.md.

## refactor-r4-server-polish

- **Who:** Big Pickle (opencode)
- **Started:** 2026-12-18
- **Status:** Done
- **Completed:** 2026-12-18
- **Details:** [docs/tasks/refactor-r4-server-polish.md](refactor-r4-server-polish.md)

R4 of SYNDINERD_PRODUCTION_REFACTOR.md: R4-1 typed Convex — `convex/city.ts`
helpers on `QueryCtx`/`MutationCtx`, handlers inferred from validators, no
`: any`/`as any` left; `convex/http.ts` typed `httpAction`/`Request`,
`httpRouter()` un-cast, `agentIdentity` typed state, `agentMaps` null guard;
`/agent*` errors now `{ok:false, error, message}` via `fail(...)` with the
same `error` strings the Fetch agent matches (success shapes unchanged).
R4-2 `app/README.md` rewritten to the new tree (buildings/, economy/ split,
render/clumps + view-model, backend/, commands/, tests/scripts, ledger
phases, checks); `app/AGENTS.md` gained the "new building = one file in
`src/buildings/` + registry entry" note + economy/checks notes.

Changed: `app/convex/{city,http}.ts`, `app/README.md`, `app/AGENTS.md`.
Verified: `npm run check` exit 0 (67 vitest, 74 economy, 15 no-autoplace),
`next build` clean.

## graphics-textures-lightmaps

- **Who:** Nexus Auto (opencode)
- **Started:** 2026-12-18
- **Status:** Done
- **Completed:** 2026-12-18
- **Details:** [docs/tasks/graphics-textures-lightmaps.md](graphics-textures-lightmaps.md)

Implements the four chapters of `/Users/sadhbh/.opencode/plan/IMPERFECT_GRAPHICS_MASTER.md`: imperfect-graphics foundations (extended WebGPU types, Texture/Material/TextureCache, UV geometry channel, off-screen bake queue), SVG building textures sampled through an app rasterizer seam, GPU UV-space direct light map with raytraced OBB + terrain occlusion, and a lower-res Jacobi ping-pong radiosity bounce map; Syndinerd wires atlas textures, light maps, `/show lightmap|radiosity` and `/enable|/disable lightmap|radiosity`, retiring the old CPU shadow path. Merged `origin/syndinerd-convex` (including the clump/overlay refactor and 20 building kinds), then replaced the old SVG atlas with 10 SVG-authored PBR materials (albedo + normal + roughness) rasterized once at page load to 48×48 into GPU texture arrays; Town Hall uses smooth concrete + dark metal roof, House uses dark red brick + dark metal roof, with sensible material assignments for the other kinds. Verified: both library tsconfigs + app `tsc --noEmit` clean, vitest 67/67, economy-check 74/74, no-autoplace-check, `next build` clean, headless Chrome WebGPU screenshots show PBR-textured buildings, directional shadows and radiosity fill with zero WebGPU errors.



## graphics-pipeline-variants

- **Who:** Nexus Auto (opencode)
- **Started:** 2026-12-19
- **Status:** Done
- **Completed:** 2026-12-19
- **Details:** [docs/tasks/graphics-pipeline-variants.md](graphics-pipeline-variants.md)

Replaced runtime shader effect flags with compile-time pipeline/shader variants and staged render passes in Syndinerd: `RenderConfig` (`app/src/render/render-config.ts`), generated `wgslMaterial(config)` (omits disabled stages, unrolls 1×1/3×3/5×5 convolution kernels with only non-zero taps), relief/flat `terrainWgsl(relief)`, plain/PBR base variants, and separate base → light-map multiply → radiosity additive → haze alpha stages plus the specular glare convolution pass. Added settings-panel checkbox + slider controls for kernel size (1×1/3×3/5×5) and light-effect resolution (1×1/2×2/4×4), with a reduced-resolution depth prepass so glare stays depth-aware and WebGPU-valid at half/quarter resolution. Material textures remain deterministic 48×48 SVG-authored PBR maps rasterized once at page load and reused across all pipeline rebuilds; `LightMapController` caches by deterministic state key and re-bakes only on state/resolution changes. Verified: library web+Node tsconfigs and app `tsc --noEmit` clean, vitest 70/70, economy-check 74/74, no-autoplace-check, `next build` clean, headless Chrome WebGPU settings/slider sweep with zero console or WebGPU errors.

## graphics-culling-mipmaps

- **Who:** Nexus Auto (opencode)
- **Started:** 2026-12-19
- **Status:** Done
- **Completed:** 2026-12-19
- **Details:** [docs/tasks/graphics-pipeline-variants.md](graphics-pipeline-variants.md)

Added view-frustum culling and 3-level mipmaps: building box/wedge instances are culled per frame on CPU with per-part bounding spheres (all render stages and glare draw only visible instances), the ground mesh is chunked (32×32 tiles) and only frustum-intersecting chunks draw, and city/grid overlays skip when the 48×48 plot is outside the frustum. PBR material texture arrays generate 3 mip levels at load and sample with distance LOD; direct light maps and radiosity maps bake 3-level mip chains and sample trilinearly via unfilterable `textureLoad`. Also set defaults to kernel 3×3, light resolution 2×2, Shadow 30% ambient (slider 40) and Light 40%. Verified library/app typechecks, vitest 70/70, `next build`, and headless Chrome WebGPU with zero console or GPU validation errors.

## graphics-self-shadows

- **Who:** Nexus Auto (opencode)
- **Started:** 2026-12-19
- **Status:** Done
- **Completed:** 2026-12-19
- **Details:** [docs/tasks/graphics-pipeline-variants.md](graphics-pipeline-variants.md)

Added building self-shadows via a 1024² orthographic sun-depth `ShadowMap` baked on demand (when buildings, relief or sun change) over all box/wedge parts, with `materialSelfShadow` sampling using unrolled 3×3 PCF and surface bias in building base/glare shaders. Verified library/app typechecks, vitest 70/70, `next build`, and headless Chrome WebGPU against `?code=0x09cc50d1889de701` with zero console or GPU validation errors.

## graphics-soft-self-shadows

- **Who:** Nexus Auto (opencode)
- **Started:** 2026-12-19
- **Status:** Done
- **Completed:** 2026-12-19
- **Details:** [docs/tasks/graphics-pipeline-variants.md](graphics-pipeline-variants.md)

Upgraded the sun self-shadow map to 5 depth layers rendered from sun directions jittered by 0.5° in the sun tangent plane; building shaders accumulate light across the 5 directions and apply a 3×3 smoothing kernel [1 2 1; 2 4 2; 1 2 1]/16. Verified library/app typechecks, vitest 70/70, `next build`, and headless Chrome WebGPU with `?code=0x09cc50d1889de701` — zero GPU errors.

## graphics-lightmap-soft-shadows

- **Who:** Nexus Auto (opencode)
- **Started:** 2026-12-19
- **Status:** Done
- **Completed:** 2026-12-19
- **Details:** [docs/tasks/graphics-pipeline-variants.md](graphics-pipeline-variants.md)

Moved 5-light soft-shadow accumulation into `LightMapBaker` bake time (5 sun directions offset 4° for direct + radiosity maps) and added a 7×7 log-normal ring-kernel smoothing pass at bake time, followed by the 3-level mip chain. Runtime self-shadowing uses a single main-direction shadow map with 3×3 smoothing. Verified library/app typechecks, vitest 70/70, `next build`, and headless Chrome WebGPU with `?code=0x09cc50d1889de701` — zero GPU errors.

## graphics-feature-map

- **Who:** Nexus Auto (opencode)
- **Started:** 2026-12-19
- **Status:** Done
- **Completed:** 2026-12-19
- **Details:** [docs/tasks/graphics-pipeline-variants.md](graphics-pipeline-variants.md)

Added per-material feature maps (windows on brick/concrete walls with a new window-glass PBR material) and a camera-space feature-map screen prepass that resolves material layer per pixel into an offscreen `rgba8unorm` texture; base PBR/radiosity/glare shaders read the screen feature map instead of resampling feature maps. Added Feature Map settings checkbox and compile-time variant. Verified library/app typechecks, vitest 70/70, `next build`, and headless Chrome WebGPU with `?code=0x09cc50d1889de701` — zero GPU errors.

## graphics-wood-doors

- **Who:** Nexus Auto (opencode)
- **Started:** 2026-12-19
- **Status:** Done
- **Completed:** 2026-12-19
- **Details:** [docs/tasks/graphics-pipeline-variants.md](graphics-pipeline-variants.md)

Shifted the wood material from brick-red to warm brown timber and expanded feature maps to 48×96 side/front layouts so every wall material gets windows plus an entrance door (wooden, glazed, roller, gold-framed etc.) on the building's front face. Verified typecheck, vitest 70/70, `next build`, and headless Chrome WebGPU with `?code=0x09cc50d1889de701` — zero GPU errors.

## graphics-stains

- **Who:** Nexus Auto (opencode)
- **Started:** 2026-12-19
- **Status:** Done
- **Completed:** 2026-12-19
- **Details:** [docs/tasks/graphics-pipeline-variants.md](graphics-pipeline-variants.md)

Added a weathered stain/grime/moss/rust PBR material (index 31) and scattered crisp stain patches across building wall/roof/boat feature maps, plus noise-driven stain patches on grass and roads in the camera-space feature-map prepass. Verified typecheck, vitest 70/70, `next build`, and headless Chrome WebGPU with `?code=0x09cc50d1889de701` — zero GPU errors.

## graphics-bloom

- **Who:** Nexus Auto (opencode)
- **Started:** 2026-12-19
- **Status:** Done
- **Completed:** 2026-12-19
- **Details:** [docs/tasks/graphics-pipeline-variants.md](graphics-pipeline-variants.md)

Added final-stage bloom filter: scene renders into an off-screen texture, bright areas extract at half resolution, separable 9-tap Gaussian blur passes, and composite back onto the canvas. Added "Bloom Filter" settings checkbox and `/enable|/disable bloom` aliases. Verified typecheck, vitest 70/70, `next build`, and headless Chrome WebGPU with `?code=0x09cc50d1889de701` — zero GPU errors.

## graphics-animation-on-demand

- **Who:** Nexus Auto (opencode)
- **Started:** 2026-12-19
- **Status:** Done
- **Completed:** 2026-12-19
- **Details:** [docs/tasks/graphics-pipeline-variants.md](graphics-pipeline-variants.md)

Added Animation checkbox and compile-time static grass/water shader variant; with animation off WorldView renders only on demand and reuses a retained scene/bloom still via PresentPass, drawing placement highlight as an overlay pass over the frozen image. Fixed settings polling causing repeated scene rebuilds by memoizing the God snapshot and skipping unchanged graphics state updates. Verified typecheck, vitest 70/70, `next build`, and headless Chrome WebGPU idle FPS 0 with animation off — zero GPU errors.

## graphics-animation-rate-steps

- **Who:** Nexus Auto (opencode)
- **Started:** 2026-12-19
- **Status:** Done
- **Completed:** 2026-12-19
- **Details:** [docs/tasks/graphics-pipeline-variants.md](graphics-pipeline-variants.md)

Changed animation framerate slider steps to 0, 1/32, 1/16, 1/8, 1/4, 1/2, 1 (0%, 3.125%, 6.25%, 12.5%, 25%, 50%, 100%) with frame-stride skipping in WorldView. Verified typecheck, vitest 70/70, `next build`, and headless Chrome WebGPU — zero errors.

## graphics-placement-celebration

- **Who:** Nexus Auto (opencode)
- **Started:** 2026-12-19
- **Status:** Done
- **Completed:** 2026-12-19
- **Details:** [docs/tasks/graphics-pipeline-variants.md](graphics-pipeline-variants.md)

Added placement celebration animations: a floating cost balloon ($cost) rises above the construction site for 3 seconds, and the selected footprint/plaza/road tiles briefly glow via HighlightClump flash intensity (works over the retained still even with Animation off). Backend.place now returns the placed building so click placements can trigger the celebration. Verified typecheck, vitest 70/70, `next build`, and headless Chrome WebGPU (cost float appears and clears after 3s, zero GPU errors).

## papers-and-readme

- **Who:** Nexus Auto (opencode)
- **Started:** 2026-12-20
- **Status:** Done
- **Completed:** 2026-12-20
- **Details:** [docs/tasks/papers-and-readme.md](papers-and-readme.md)

Moved the research papers (ArtificialGod, Architecture, Consciousness, UniversalMarkets in md/odt/pdf) and the old README.md into docs/papers/, fixed the moved README's relative links, and wrote a new root README.md covering SyndiNERD: the Artificial God city game, economy, WebGPU/Convex architecture, repository layout, submodules, local run/checks, deployment, and links to the papers.

## docs-tasks-reorg

- **Who:** Nexus Auto (opencode)
- **Started:** 2026-12-20
- **Status:** Done
- **Completed:** 2026-12-20
- **Details:** [docs/tasks/docs-tasks-reorg.md](docs-tasks-reorg.md)

Moved all task documents (and the convex diagram assets) from `docs/` into `docs/tasks/`, moved `WORK.md` to `docs/tasks/WORK.md`, updated task links in WORK.md, AGENTS.md and README.md, and left `docs/` containing only `tasks/` and `papers/`.

## ai-escaped-lab-paper

- **Who:** Nexus Auto (opencode)
- **Started:** 2026-12-20
- **Status:** Done
- **Completed:** 2026-12-20
- **Details:** [docs/tasks/ai-escaped-lab-paper.md](ai-escaped-lab-paper.md)

Moved AI_Escaped_Lab_full.md/.odt/.pdf into docs/papers/ with the other papers and updated links in README.md and docs/papers/README.md.

## agents-engineering-guidelines

- **Who:** Nexus Auto (opencode)
- **Started:** 2026-12-20
- **Status:** Done
- **Completed:** 2026-12-20
- **Details:** [docs/tasks/agents-engineering-guidelines.md](agents-engineering-guidelines.md)

Rewrote AGENTS.md with the project's engineering philosophy and design standards: SOLID, Gang of Four, one class per file, functional/layered directory structure, clean and simple code, ~11-line functions with justification for long ones, aesthetic code review, and clarifying ambiguity before acting, while preserving the docs/tasks bookkeeping workflow.

## overhaul-refactor

- **Who:** Nexus Auto (opencode)
- **Started:** 2026-12-20
- **Status:** Done
- **Completed:** 2026-12-20
- **Details:** [docs/tasks/overhaul-refactor.md](overhaul-refactor.md)

Overhaul refactoring of the SyndiNERD main app and its submodules (`app/imperfect-graphics`, `syndinerd-fetchai`) on branch `future` to align with the AGENTS.md engineering guidelines: split the economy, commands, placement, render passes, components, Convex handlers, graphics library and Python agent into focused single-responsibility classes/modules while preserving public APIs and keeping checks/tests/build green.

## pbr-materials-split

- **Who:** Nexus Auto (opencode)
- **Started:** 2026-12-20
- **Status:** Done
- **Completed:** 2026-12-20
- **Details:** [docs/tasks/pbr-materials-split.md](pbr-materials-split.md)

Split `app/src/render/textures/pbr/material-maps.ts` into one file per PBR material under `app/src/render/textures/pbr/materials/` (all albedo/normal/roughness maps of a material together), moved shared generators to `material-helpers.ts`, and kept `material-maps.ts` as the aggregate `PBR_MATERIALS` table with byte-identical outputs.

## local-login-url-entry

- **Who:** Nexus Auto (opencode)
- **Started:** 2026-12-20
- **Status:** Done
- **Completed:** 2026-12-20
- **Details:** [docs/tasks/local-login-url-entry.md](local-login-url-entry.md)

Split LoginDialog into a shared form with Convex and local wrappers, made local mode show the login screen and support `?code=` (recent local codes) and `/<player>` slug entry, and exposed player/seed/code through the local backend.

## next-bundle-dev-dependency

- **Who:** Nexus Auto (opencode)
- **Started:** 2026-12-20
- **Status:** Done
- **Completed:** 2026-12-20
- **Details:** [docs/tasks/next-bundle-dev-dependency.md](next-bundle-dev-dependency.md)

Added `next-bundle@^1.0.0` as a devDependency and switched the `bundle` script from `npx next-bundle` to the local `next-bundle` binary, removing the per-run install prompt; verified `npm run bundle-wasmer` builds `.next-bundle`.

## convex-module-paths

- **Who:** Nexus Auto (opencode)
- **Started:** 2026-12-20
- **Status:** Done
- **Completed:** 2026-12-20
- **Details:** [docs/tasks/convex-module-paths.md](convex-module-paths.md)

Renamed `convex/lib/*` modules from kebab-case to snake_case, updated imports and regenerated `convex/_generated/api.d.ts`; verified `npx convex dev --once` pushes successfully.

## app-readme-clean-setup

- **Who:** Nexus Auto (opencode)
- **Started:** 2026-12-20
- **Status:** Done
- **Completed:** 2026-12-20
- **Details:** [docs/tasks/app-readme-clean-setup.md](app-readme-clean-setup.md)

Added a clean-checkout setup section to `app/README.md` covering submodules, dependencies, optional Nebius config, local vs own-Convex deployment setup, browser vs Convex storage, URL entry flows, Convex module naming rules, and checks/bundling.

## remove-local-login

- **Who:** Nexus Auto (opencode)
- **Started:** 2026-12-20
- **Status:** Done
- **Completed:** 2026-12-20
- **Details:** [docs/tasks/remove-local-login.md](remove-local-login.md)

Removed the local login dialog and local code/slug entry gate; the app uses Convex for login/code/slug flows and skips login to the local game when `NEXT_PUBLIC_CONVEX_URL` is absent.

## architecture-doc

- **Who:** Nexus Auto (opencode)
- **Started:** 2026-12-20
- **Status:** Done
- **Completed:** 2026-12-20
- **Details:** [docs/tasks/architecture-doc.md](architecture-doc.md)

Added `ARCHITECTURE.md` with the architecture diagram and concise explanations of the SyndiNERD app, Fetch.ai agent collaboration and Agentverse discovery, and the Convex authoritative reactive backend; linked it from the top-level README.

## hide-lightmap-until-founded

- **Who:** Nexus Auto (opencode)
- **Started:** 2026-12-20
- **Status:** Done
- **Completed:** 2026-12-20
- **Details:** [docs/tasks/hide-lightmap-until-founded.md](hide-lightmap-until-founded.md)

Stopped `WorldView` from baking or rendering the light map until the city is founded: `requestLightMapBake()` now clears maps while `cityOrigin` is null, `syncMaterials()` only pins the plot once founded, and the light/radiosity draw passes are skipped when no light map exists (haze still draws). `LightMapController.clear()` drops maps and pending bakes.

## hide-claim-highlight-with-lightmap

- **Who:** Nexus Auto (opencode)
- **Started:** 2026-12-20
- **Status:** Done
- **Completed:** 2026-12-20
- **Details:** [docs/tasks/hide-claim-highlight-with-lightmap.md](hide-claim-highlight-with-lightmap.md)

Added a `claimHighlight` flag in the material uniform (`extra.x`, via `MaterialResources.setClaimHighlight`); `groundFs` now disables the claim-area brightness dim while `config.lightmap` is on and a baked light map exists, keeping the grid drawn and restoring the highlight when the light map is off or unfounded.

## keep-outside-dark-with-lightmap

- **Who:** Nexus Auto (opencode)
- **Started:** 2026-12-20
- **Status:** Done
- **Completed:** 2026-12-20
- **Details:** [docs/tasks/keep-outside-dark-with-lightmap.md](keep-outside-dark-with-lightmap.md)

Changed `groundFs` claim dimming so with the light map on `dim = 0.5` everywhere: the surrounding world stays darkened and the 48×48 claim gets no extra highlight (zero claim-brightness delta), while without the light map the old inside-1.0 / outside-0.5 highlight remains.

## chat-fold-state-after-placement

- **Who:** Nexus Auto (opencode)
- **Started:** 2026-12-20
- **Status:** Done
- **Completed:** 2026-12-20
- **Details:** [docs/tasks/chat-fold-state-after-placement.md](chat-fold-state-after-placement.md)

Added `open` to the `send` callback dependencies in `game.tsx` so `chatWasOpenBeforePick` records the actual console fold state at pick time instead of the stale initial `open = true`, restoring the pre-pick folded/open state after placement.

## default-shadow-light-max

- **Who:** Nexus Auto (opencode)
- **Started:** 2026-12-20
- **Status:** Done
- **Completed:** 2026-12-20
- **Details:** [docs/tasks/default-shadow-light-max.md](default-shadow-light-max.md)

Set default shadow to 100 (0% ambient) and light/radiosity power to 80 (slider max) in `WorldView`, `MaterialResources` initial fields, and the initial settings state in `game.tsx` / `city-view.tsx`.

## dim-grid-after-founding

- **Who:** Nexus Auto (opencode)
- **Started:** 2026-12-20
- **Status:** Done
- **Completed:** 2026-12-20
- **Details:** [docs/tasks/dim-grid-after-founding.md](dim-grid-after-founding.md)

Added a `gridFade` multiplier in the material uniform (`extra.y`, via `MaterialResources.setGridFade`); `WorldView.syncMaterials` sets it to `0.5` once `cityOrigin` is set and `1` before founding, and `gridFs` multiplies grid line alpha by it in both color-grid and plain modes.

## demo-flyby

- **Who:** Nexus Auto (opencode)
- **Started:** 2026-12-20
- **Status:** Done
- **Completed:** 2026-12-20
- **Details:** [docs/tasks/demo-flyby.md](demo-flyby.md)

Added `/demo flyby` UI command and pure `FlybyPath` (72 s slow full 360° orbit always looking at the claim centre, zoom/elevation tracing a two-lobed figure-eight — high/far on lobes, close/low at the waist — with smooth blend in/out to the saved camera). `WorldView` drives it every frame (even with animation off), cancels on drag/scroll/centre/goto/placement, and restores the saved pose at the end; added `flyby-path` tests.

## demo-stop-and-hide-grid

- **Who:** Nexus Auto (opencode)
- **Started:** 2026-12-20
- **Status:** Done
- **Completed:** 2026-12-20
- **Details:** [docs/tasks/demo-stop-and-hide-grid.md](demo-stop-and-hide-grid.md)

Added `/demo stop` (`WorldView.stopFlyby()`) restoring the saved pre-flyby camera pose and returning to normal building mode; hid the claim grid during flyby by setting `gridFade` to `0` while `flyby` is active.

## mall-side-wall-zfight

- **Who:** Nexus Auto (opencode)
- **Started:** 2026-12-20
- **Status:** Done
- **Completed:** 2026-12-20
- **Details:** [docs/tasks/mall-side-wall-zfight.md](mall-side-wall-zfight.md)

Inset the shopping mall's wide hall horizontally from `x=0..7` to `x=0.15..6.85` so its shorter side walls sit inside the flanking towers instead of being coplanar with their outer walls and z-fighting.

## park-mud-trees

- **Who:** Nexus Auto (opencode)
- **Started:** 2026-12-20
- **Status:** Done
- **Completed:** 2026-12-20
- **Details:** [docs/tasks/park-mud-trees.md](park-mud-trees.md)

Added `park` to the ground overlay mud set, raised the park lawn pad top to `0.07` above the `0.03` city overlay to stop floor z-fighting, added four stylised trees (trunk + canopy) and repositioned bushes, and mapped park trunks to `dark_timber` / foliage to `dark_green_grass` / lawn to `park_lawn`; updated the registry test for the taller park template.

## time-render-command

- **Who:** Nexus Auto (opencode)
- **Started:** 2026-12-20
- **Status:** Done
- **Completed:** 2026-12-20
- **Details:** [docs/tasks/time-render-command.md](time-render-command.md)

Added `/time render` (`TimeCommand`), making `runUiCommand` async; `WorldView.timeFullRender()` sets `renderDirty`, runs a full scene render, awaits `queue.onSubmittedWorkDone()` when available, and returns elapsed ms, replied as `Full re-render: 0.000 ms.`.

## time-render-rebake-frames

- **Who:** Nexus Auto (opencode)
- **Started:** 2026-12-20
- **Status:** Done
- **Completed:** 2026-12-20
- **Details:** [docs/tasks/time-render-rebake-frames.md](time-render-rebake-frames.md)

Changed `/time render` to report one full re-render (fresh light/shadow bake + forced full frame) and 20 normal full frames (cached maps), both GPU-completed via `onSubmittedWorkDone` and formatted to three decimals with average ms/frame.

## time-render-50-frames

- **Who:** Nexus Auto (opencode)
- **Started:** 2026-12-20
- **Status:** Done
- **Completed:** 2026-12-20
- **Details:** [docs/tasks/time-render-50-frames.md](time-render-50-frames.md)

Changed `WorldView.timeFullRender()` default `frameCount` from 20 to 50; `/time render` now reports 50 frames and average ms/frame.

## time-render-percentiles

- **Who:** Nexus Auto (opencode)
- **Started:** 2026-12-20
- **Status:** Done
- **Completed:** 2026-12-20
- **Details:** [docs/tasks/time-render-percentiles.md](time-render-percentiles.md)

Timed each of the 50 normal frames individually with GPU completion and added a pure `percentile()` helper; `/time render` now also prints per-frame 5%, 25%, 50%, 75% and 95% percentiles to three decimals, with `frame-stats` tests.

## time-flyby-command

- **Who:** Nexus Auto (opencode)
- **Started:** 2026-12-20
- **Status:** Done
- **Completed:** 2026-12-20
- **Details:** [docs/tasks/time-flyby-command.md](time-flyby-command.md)

Added `/time flyby`: `WorldView.timeFlyby()` samples 50 poses along `FlybyPath`, renders each as a full frame with GPU completion timing and grid hidden, restores the saved camera, and replies with total/average and 5/25/50/75/95% per-frame percentiles in the same format as `/time render`.

## time-flyby-live-collection

- **Who:** Nexus Auto (opencode)
- **Started:** 2026-12-20
- **Status:** Done
- **Completed:** 2026-12-20
- **Details:** [docs/tasks/time-flyby-live-collection.md](time-flyby-live-collection.md)

Reworked `/time flyby` to start the real `startFlyby()` animation and collect per-frame GPU-completed render timings during active flyby frames; flyby end, stop, or cancel resolves the stats in the same format as `/time render`.

## flyby-console-state

- **Who:** Nexus Auto (opencode)
- **Started:** 2026-12-20
- **Status:** Done
- **Completed:** 2026-12-20
- **Details:** [docs/tasks/flyby-console-state.md](flyby-console-state.md)

Added `consoleBeforeFlyby` memory in `Game`: `/demo flyby` and `/time flyby` fold the console while flying; `/time flyby` completion and `/demo stop` restore the pre-flyby folded/open state.

## wasmer-npm-script

- **Who:** Nexus Auto (opencode)
- **Started:** 2026-12-20
- **Status:** Done
- **Completed:** 2026-12-20
- **Details:** [docs/tasks/wasmer-npm-script.md](wasmer-npm-script.md)

Added `"wasmer": "npm run bundle-wasmer && cd .next-bundle && wasmer run --net ."` to `app/package.json` and updated the README Wasmer instructions to use `npm run wasmer`.

---

© 2026 Sadhbh Code, Imperfect Protocol, and contributors.

# No auto-place — the agent picks coordinates from server maps

## Goal

The agent must never rely on the server choosing a building site. Every
agent build states its coordinates (`build <kind> at <x> <y>`), and the
coordinates are picked deterministically by the Fetch agent from
authoritative maps the Convex backend produces. The server keeps being the
only authority for validity — the agent's picker only proposes.

Related plan: `/Users/sadhbh/.opencode/plan/NO_AUTOPLACE_TASKS.md`
(APP tasks here; AGENT tasks live in `shipmas-starter/fetch-agent`).

## Current behaviour

- `POST /agent` (app/convex/http.ts) runs the command through
  `api.city.command` with `autoPlace: true`; when the God leaves a pending
  placement, `autoPlacePending()` resolves it server-side with `findSpot`
  and the response carries `autoPlaced: true`.
- The legacy Next route `POST /api/god/agent` (src/app/api/god/agent/route.ts)
  does the same for the old local-mode bridge.
- `God.autoPlacePending()` (src/lib/economy/god.ts) picks a spot with
  `findSpot` and builds there.
- The failure that triggered this task (docs/tasks/autoplacement-dock-road-strip.md):
  `build dock` auto-placed into a spot whose road strip was water; the
  placement decision was hidden from the agent and the build failed.

## Expected result

### APP-1 — no server-side auto-place for agent commands

- `POST /agent { code, command }` runs the command exactly like the chat
  box: `api.city.command { playerId, text }` — no `autoPlace` argument.
- The mutation drops the `autoPlace` argument and the `autoPlacePending()`
  call; the response is `{ ok, reply, effects }` (no `autoPlaced`).
- `build <kind>` with no coords still sets a pending proposal and returns
  the `select` effect — the player's UI enters map-pick mode and the click
  flows through the unchanged `place` mutation. `handle()` clears any
  leftover pending on the next command, so an agent sending a coords-less
  build cannot wedge the town.
- `build <kind> at <x> <y>` / `at x,y` keeps working through the existing
  God parsing (`placeAtCoords`, `foundAtCoords` for founding).
- `God.autoPlacePending()` is removed (dead code). The legacy Next route
  loses its auto-place call, so no agent command path auto-places anywhere.

### APP-2 — `GET /agent/maps?code=0x…`

Same door style as `POST /agent`: `Authorization: Bearer $SYNDINERD_API_KEY`
or `x-api-key`, fail closed; same CORS/OPTIONS pattern; unknown code → 404,
missing/wrong key → 401.

The maps are produced server-side in Convex by constructing the same God
the client mirrors (identical code, identical state) — no client, no GPU.
Response JSON:

```jsonc
{
  "ok": true,
  "code": "0x…",
  "seed": 123456789,
  "originI": -24,            // global tile of the window's local (0,0)
  "originJ": -24,
  "founded": true,
  "day": 1,
  "serverheightmap": { "width": 49, "height": 49, "format": "float32-row-major", "values": [2401 numbers] },
  "roadsmap":        { "width": 48, "height": 48, "format": "u8-row-major",     "values": [2304 tile ids] },
  "buildingsmap":    { "width": 48, "height": 48, "format": "u8-row-major",     "values": [2304 0/1] },
  "indexmap":        { "width": 48, "height": 48, "format": "i16-row-major",    "values": [2304 ids] },
  "labels": { … },
  "buildingsById": { "1": { "kind": "town_hall", "i": 23, "j": 4, "rot": 0 } }
}
```

- `serverheightmap` — 49×49 per-vertex heights from `God.patchVertexHeights()`
  (the same source the client's `city.terrain` download uses): the procedural
  field cut by the vertex law (building/plaza/road squares overwrite their
  four corners). Row-major `values[j * 49 + i]`.
- `roadsmap` — the painted 48×48 tile grid from the God's tile bitmap
  (`state.tiles` law): values are tile ids, `TILE.ROAD = 6`. This is the
  whole surface in one map — the agent reads water/land, roads and plaza
  concrete directly instead of re-deriving tile classification from vertex
  heights (which would duplicate the God's classification law and risk drift).
- `buildingsmap` — 1 where a building's (or boat's) footprint stands, 0
  otherwise; stamped from rotated footprints by the God's own occupancy
  bitmap, so it matches what `spotInvalid` sees.
- `indexmap` — building id per tile (0 = none), keyed to `buildingsById`.
- `buildingsById` — id → `{ kind, i, j, rot, dockId? }` from the ledger.
- `labels` — the dictionary explaining the maps:

```jsonc
{
  "tiles": "roadsmap values are painted tile ids: 0 water, 1 sand, 2 coast, 3 grass, 4 gravel, 5 concrete, 6 road",
  "roadsmap": "the painted 48×48 tile grid; road squares are 6, water squares are 0",
  "buildingsmap": "1 where a building's or boat's footprint stands, else 0",
  "indexmap": "building id per tile, 0 when empty; ids are the keys of buildingsById",
  "serverheightmap": "49×49 per-vertex heights, values[j*49+i]; the ground the client draws",
  "buildingsById": "ledger records: kind, local tile i/j, rot 0..3, and dockId for boats",
  "coords": "God coords are 1-based: (1,1) is the plot's north-east corner; local tile = { i: 48 - x - footprintW + 1, j: y - 1 }; map index = j*48 + i with (0,0) at the window's north-west corner",
  "rules": "buildable land = tile != water(0); taken = buildingsmap 1, or front-plaza concrete (roadsmap 5 with buildingsmap 0), or road (6), or water; docks need water within reach and their road strip (2 tiles beyond the front edge) on dry land; boats float on free water within 5 tiles of a dock on the same water body, max 4 boats per dock",
  "founding": "before founding, only `build town hall at x y` is valid and it always pins the plot at world origin (0,0); the maps above describe the window at originI/originJ — found first, then re-fetch the maps"
}
```

- Deterministic: same state in, same maps out. The God construction
  (`new God(city.state)`) replays the ledger — no randomness, no clock.

## Constraints

- Server-side only (Convex query + HTTP action). No client code changes for
  the maps; the UI's `/show` debug overlays are untouched.
- `God.maps()` returns copies of the God's private bitmaps (occupancy and
  building-id stamps) — the stamping law stays in one place; the Convex
  layer only reshapes and labels.
- Optimize for clarity; no speculative helpers. No new tables, no schema
  change. Convex `_generated` is refreshed with `convex codegen`.

## Files

- `app/convex/city.ts` — `command` mutation (drop auto-place), new `maps` query.
- `app/convex/http.ts` — `/agent` response (no `autoPlaced`), new `/agent/maps` GET + OPTIONS.
- `app/src/lib/economy/god.ts` — remove `autoPlacePending()`, add `maps()`.
- `app/src/app/api/god/agent/route.ts` — drop the legacy auto-place call.

## Notes

- The in-progress chapter `autoplacement-dock-road-strip` fixed `findSpot`
  for the player-facing paths that still use it (`build … at the coast`).
  With agent auto-place removed, that failure mode moves to the agent's own
  picker (AGENT-2), which must mirror `spotInvalid` — including the dock
  road-strip rule — using these maps.
- Pre-founding towns have no pinned window: the maps describe the stored
  default window (`originI/originJ` in the response). Coordinate founding
  always pins the plot at world (0,0) — documented in `labels.founding`.

## Verification

- `tsc --noEmit` clean; `next build` clean (ran unsandboxed with approval).
- Offline God checks (esbuild bundle, `app/.tmp-test/no-autoplace.ts`): 15/15 —
  founding by coords; coords-less `build dock` does NOT place (pending + select
  effect); next command abandons the pending; `build dock at <valid coords>`
  places with no auto-place flavour; out-of-bounds coords refused; maps are
  48×48 ×3 with a 49×49 heightmap and buildingsmap ↔ indexmap agree.
- Live on dev (`ceaseless-caterpillar-556`): `/agent/maps` no/wrong key → 401,
  unknown code → 404, valid → 200 with sizes 2401/2304/2304/2304, tile values
  0..6, `buildingsmap` ↔ `indexmap` consistent, 9 `labels` keys, OPTIONS → 204.
- Live end-to-end: fresh test town → maps-picked dock spot (local (39,3)) →
  `build dock at 9 4` placed at local (39,3) rot 3; responses carry no
  `autoPlaced` field anywhere.

## Verification result (2026-12-17)

- `npx tsc --noEmit` clean — no errors in the whole app (in-sandbox run).
- Static checks: no `autoPlace`/`autoPlaced` references remain anywhere in
  `app/` (grep clean); `placeAtCoords`/`foundAtCoords` parsing still in
  `god.ts`, so `build <kind> at <x> <y>` keeps working; the `place`
  mutation and UI map-pick flow (`effects.select`, console hide/restore,
  cancel/Escape) are untouched.
- `GET /agent/maps` response assembled in `http.ts` exactly as specced:
  sizes 49/48/48/48, `format` strings, `labels`, `buildingsById` with
  `dockId` on boats; auth fail-closed with Bearer/x-api-key; 404 unknown
  code; OPTIONS preflight present.
- **Live (Convex dev deployed 2026-12-17), against the real town
  (day 93, 597 credits):**
  - `POST /agent {"command":"build car park"}` (no coords) → reply
    "Point at the ground for the **Car Park**…" with
    `effects.select {kind:"car_park", rot:0, autoFacing:true}` — pending
    only, nothing placed; response carries no `autoPlaced` key (new build
    confirmed deployed).
  - `POST /agent {"command":"build dock"}` / `{"command":"build dock at
    10 20"}` → clean affordability refusal ("A Dock costs **800 credits**;
    the treasury holds only 597"), no placement either way.
  - Next `status` command cleared the leftover pending as designed.
  - `POST /agent {"command":"build car park at 5 6"}` → **placed**:
    `effects.placed {id:24, kind:"car_park", i:42, j:5, rot:0}`,
    300 credits spent (297 left), `tilesChanged`/`creditsChanged` true.
  - `GET /agent/maps` no key → 401; wrong key → 401; unknown code → 404
    `{"error":"unknown code"}`; valid → 200 with
    `serverheightmap 49×49 float32-row-major (2401)`,
    `roadsmap/buildingsmap/indexmap 48×48 (2304 each)`, `labels` with all
    9 keys, `buildingsById` covering all 23 ledger buildings.
- UI browser click-through of map-pick mode not re-run this session (the
  flow's code path is unchanged; the API side is verified above).

---

© 2026 Sadhbh Code, Imperfect Protocol, and contributors.

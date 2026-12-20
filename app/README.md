# SyndiNERD — the Artificial God's city

A flat isometric 48×48 world rendered with **WebGPU**, where an **Artificial God**
(a Fetch.ai agent voice backed by **Nebius Token Factory** models) founds cities,
raises buildings, keeps the credit ledger, and must make the settlement profitable.

Simplified from the SyndiNERD vision (`../syndinerd`): chat is the interface,
buildings are economic objects, the world materialises from dialogue.

## Setting up after a clean checkout

### 1. Clone with submodules and install

The graphics library lives in the `app/imperfect-graphics` submodule, so make
sure submodules are present:

```bash
git clone --recurse-submodules <syndinerd-repo-url>
cd syndinerd/app
npm install
```

If you already cloned without submodules:

```bash
git submodule update --init --recursive
```

`npm install` installs the local tooling, including `next-bundle` (used by
`npm run bundle-wasmer`), so it does not need to be fetched via `npx` at
runtime.

### 2. Optional: configure the LLM voice

```bash
cp .env.example .env
```

Set `NEBIUS_API_KEY` and `NEBIUS_MODEL_ID` if you want the God's replies
re-phrased by Nebius Token Factory. Without keys the game is fully playable
offline with the deterministic God voice — **credits, placement and the daily
ledger are always decided by `src/lib/economy/god.ts`, never by the LLM.**

### 3. Choose local or Convex mode

The app runs in one of two modes, selected by whether
`NEXT_PUBLIC_CONVEX_URL` is set in `.env.local`.

#### Local mode (no Convex setup)

Just run `npm run dev` and open <http://localhost:3100>. No server or account
is required.

- The login dialog is shown, and towns can be created or opened by code.
- Player/seed/code details are remembered only in this browser's
  `localStorage` under `syndinerd.codes` (the 20 most recent codes).
- `localStorage` is scoped **per origin** (`scheme + host + port`), so
  `http://localhost:3100`, `http://127.0.0.1:3100` and any deployed site have
  separate code lists.
- There is no server-side code registry. A code created on another origin or
  in a Convex deployment cannot be resolved in local mode, because the code is
  a one-way `keccak256(player, seed, passphrase)` hash and the passphrase is
  never stored.
- Town state lives in the in-browser God and is not persisted across reloads.
- `?code=` resolves codes remembered in the current browser; unknown codes
  show the login dialog with an error. `/<player>` creates a local town for
  that slug. `?demo=1` creates a throwaway demo identity.

#### Convex mode (your own deployment)

Use Convex for authoritative multiplayer towns and code lookup across
browsers/devices. You need your own Convex project — nothing in this repo
points at a shared deployment.

```bash
npx convex dev
```

The first run walks you through logging in and creating a Convex project and
deployment, then writes `.env.local` (gitignored) with `CONVEX_DEPLOYMENT` and
`NEXT_PUBLIC_CONVEX_URL`. Keep that file local; never commit it.

To push functions/schema once without keeping a watcher running:

```bash
npx convex dev --once
```

In Convex mode:

- Convex stores the source of truth: `players` (`code`, `playerName`, `seed`),
  `cities` (the authoritative `EconomyState`), `worlds` (seed/day clock) and
  `senders` (Fetch.ai agent sender ↔ player binding).
- The browser's `localStorage` (`syndinerd.codes`) only keeps recent codes for
  autocomplete — it is not the registry.
- Entering a code queries `api.city.byCodeFull`, so any code created against
  your deployment resolves; `/` shows the login dialog, `/?code=0x...` opens a
  town directly, `/<player>` creates a fresh town for that slug, and `?demo=1`
  skips the front door.
- **Convex module naming rule:** every file under `convex/` must use only
  alphanumeric characters, underscores or periods in its path components.
  Hyphenated filenames (for example `agent-door.ts`) fail deployment with
  `InvalidConfig: Invalid module path`. Use snake_case for new Convex modules
  (`agent_door.ts`, `city_queries.ts`, …).
- Warnings about free-plan limits or a newer Convex CLI version are billing /
  tooling notices and are unrelated to local development.

### 4. Run, check and bundle

```bash
npm run dev            # http://localhost:3100
npm run check          # typecheck + vitest + economy-check + no-autoplace-check
npm run build          # next build
npm run bundle-wasmer  # next-bundle + copy wasmer.toml/app.yaml into .next-bundle/
```

`bundle-wasmer` writes the deployable bundle to `.next-bundle/` and uses the
local `next-bundle` binary installed by `npm install` — no interactive `npx`
install prompt.

## What you'll see

- **Navbar** — population, day, and the credit treasury in the upper-right corner.
- **Isometric flat world** — 48×48 coherent tiles (grass, concrete, gravel, sand,
  water, and coastline water+sand seams), generated with seeded value noise, an
  ocean pushed to the east coast. Mouse wheel zooms.
- **Green grid overlay** — additive-blend glow on every tile edge.
- **Chatbox + folding chat console** — history with the God's quotes and ledger
  reports; the console folds down to a slim prompt bar.
- **Buildings rise as shaded cubes** — Town Hall, Private House, Dock, Fishing
  Boat, Market, Church, Yard — each with cost, upkeep, and economic role.

## Talking to the God

```text
build a city at the east coast        → God quotes 1,000 credits
build                                 → the founding is approved, plaza + Town Hall rise
build yard at the coast               → quote, then approve with `build`
how much for a market?                → quote
advance day                           → boats fish, markets sell, upkeep bites
status                                → ledger, population, next goal
what can I build?                     → full catalogue
```

Start: **12,000 credits**. Founding a city: **1,000**.

## The ledger

Every work takes time to raise and renders as a building site of small
concrete boxes until complete. Build days: Town Hall 7, Church 12,
Market 5, Yard 5, Fishing Boat 3, Tourist Ship 4, House 2, Car Park 2,
Car Mechanic 3, Dock 1, Farm 6, Factory 8, Shopping Mall 10, Dentist 2,
Hospital 8, Fire Services 3, Police 3, Park 2, Cinema 4, Stadium 14.

Each day the settlement moves (`settleDay()` in
`src/lib/economy/ledger.ts` — one pure function, integer credits):

- **upkeep** per work (unchanged);
- **road maintenance** — 1 credit per 10 road squares;
- **haulage** — 1 credit per 5 squares of each supplied market's
  dock→market and yard→market route;
- **commutes** — the first 20 squares are walked free, then 1 credit per
  further 20 squares per worker per day; the God keeps a per-person
  ledger (home, job, commute in road squares);
- **fish** — a boat lands 24 fish a day; each settler buys one fish a
  day at 4 credits; a supplied market sells up to 40 fish a day; the
  surplus waits in the yards (50 fish each) or rots;
- **industry** — farms grow 20 grain/day; factories turn up to 20
  grain/day into 20 goods; a road-connected factory supplies a shopping
  mall selling up to 60 goods/day at 6 credits; surplus grain and unsold
  goods rot;
- **welfare** — completed civic services (dentist +1, hospital +2, fire
  services +1, police +1, park +1) scale every home's capacity by 5% per
  point, capped at double;
- **leisure** — `floor(population/4)` units: a cinema earns 3 credits
  per unit (capped at 30 units), a stadium 1 credit per unit;
- **waterfront** — a tourist ship earns 20 credits/day in tourism; a car
  mechanic earns 15 credits/day while a complete car park stands.

Each market claims the nearest free dock and yard by road distance, and
each shopping mall the nearest unused factory; a market/mall without its
connection has no sales, only upkeep. Tourist ships moor within 5 tiles of
a dock (2 per dock, independent of the fishboats' 4). Hover a building for
its numbers.

## Architecture

```
src/buildings/               ONE FILE PER BUILDING KIND: spec + template + aliases + kind rules
  spec.ts                    AssetSpec / BuildingKind / Building / template + placement types
  geometry.ts                frontOffset / rotatedDims / roadStripTiles / frontPlazaTiles
  berths.ts                  dockWaterBody + berthAtDock (fishboat 4, tourist ship 2)
  town-hall.ts house.ts dock.ts fishboat.ts tourist-ship.ts market.ts church.ts yard.ts
  car-park.ts farm.ts factory.ts shopping-mall.ts dentist.ts hospital.ts fire-services.ts
  police.ts park.ts cinema.ts stadium.ts car-mechanic.ts
  registry.ts                kinds (alias-priority order), ASSETS, TEMPLATES, ALIASES, findAsset,
                             rulesFor, footprint helpers
src/lib/world/terrain.ts     terrain law (CPU twin of terrain-wgsl.ts): value noise, tile ids,
                             FlatPatch cuts, heightAt
src/lib/world/rng.ts         mulberry32 + value noise + hash01
src/lib/economy/state.ts     EconomyState / snapshot / supply / GodResult types
src/lib/economy/god.ts       thin God orchestrator: owns the plot + modules, handle() dispatcher,
                             read surface (snapshot, maps, inspect, preview, patchVertexHeights)
src/lib/economy/ledger.ts    the daily settlement as one pure function (prices, transport,
                             industry, welfare, leisure, tourism/repairs)
src/lib/economy/people.ts    People: isComplete/population/employed/committed/recomputePeople/
                             marketSupply/mallSupply/welfare/homeCapacities/counts
src/lib/economy/placement/   plot (bitmaps) + vertex-heights + plaza + road + spot-validator +
                             spot-finder + facing
src/lib/economy/commands/    context + format + parser + build + found + advance + status +
                             catalogue + random-city + quote
src/render/clumps/           box/wedge/ground/highlight clumps + shared rot2.wgsl.ts
src/render/terrain-wgsl.ts   the terrain law in WGSL + the elevation bitmaps (binding 5)
src/render/templates.ts      canonical templates → GPU instances (expandBuildings)
src/render/view-model.ts     camera + claim-window policy (zoom, pan, claimOrigin, viewOrigin)
src/render/world-view.ts     renderer conductor: bind groups, placement preview, the bitmap bake
src/components/              syndinerd-app (shell) + game + url-entry + city-view + navbar +
                             chat-console + login-dialog
src/lib/backend/             backend.ts (interface) + local-backend.ts + convex-backend.ts
src/lib/commands/ui-commands.ts  client-side /show, /enable, centre, goto, cancel
src/lib/identity.ts          code = keccak256(player, seed, passphrase) + recent codes
src/lib/slug-entry.ts        /<player_name> slug parsing + random seed/passphrase + greeting
src/app/api/god/route.ts     Nebius voice with hard 8s timeout, fails soft
convex/                      the authoritative God: city.ts (queries/mutations), http.ts (/agent*)
tests/                       vitest: ledger, welfare, buildings registry, command snapshot
scripts/                     economy-check.mts (74 checks) + no-autoplace-check.ts
```

Adding a building = **one file in `src/buildings/` + one entry in
`registry.ts`**. Design rules (Rust model, JS output): one concept, one
type; explicit state transitions (`propose → pending → confirm`); the
deterministic tool owns state, the model owns tone. Pipeline inspired by
`skynerd_genesis` (single render pass, instanced clumps), reduced to a flat
world.

## Checks

```bash
npm run check        # typecheck + vitest + economy-check + no-autoplace-check
npm run build        # next build
```

## The elevation bitmaps

The ground height composes **four sources**, read in O(1) — never a loop
over objects or patches (that was a framerate killer once roads added
hundreds of cuts):

1. **procedural terrain** — seeded value noise, computed in the shader;
   encodes water vs land (water lies flat at the sea plane);
2. **buildings bitmap** — base elevation of each building's terrace;
3. **roads bitmap** — base elevation of each road tile's bed;
4. **boats bitmap** — base elevation of each boat (reserved: boats ride
   the sea plane today, so the layer is empty).

Height at a point = `min(terrain, buildings, roads, boats)` at the tile
under the point.

### GPU format (uniform buffer, binding 5 — `flats` in `src/render/terrain-wgsl.ts`)

One buffer of `array<vec4<f32>, 1 + 3 * 576>` — 1,729 vec4f = 27,664 bytes:

| region | vec4 slots | contents |
|---|---|---|
| header | `[0]` | `(originI, originJ, 0, 0)` — the city plot's global origin (global tile of local `(0,0)`) |
| layer 0 — buildings | `[1 .. 576]` | one entry per plot tile |
| layer 1 — roads | `[577 .. 1152]` | one entry per plot tile |
| layer 2 — boats | `[1153 .. 1728]` | one entry per plot tile |

Within a layer, the 48×48 tiles are packed **four per vec4** (48 rows of
12 vec4s). Tile `(ix, iy)` in plot-local coordinates lives at

```
vec4 slot  = 1 + 576*layer + 12*iy + ix/4
component  = ix mod 4
```

The value is the tile's **base elevation** — the field height (0..1) the
ground is clamped down to — or `1e6` for "no cut" (`min` with 1e6 is a
no-op).

The shader converts a world point to local tiles via the header origin,
guards to the 48×48 plot, and reads the three layers. Points exactly on
tile corners (the mesh lattice) also take the cuts of the tiles behind
them — a cut square is closed, so its far edges clamp its corners too.

### CPU side

- `WorldView.setFlats(flats, originI, originJ)` bakes the three bitmaps
  from the God's `FlatPatch` list — **once per terrain change**, never
  per frame. `FlatPatch` is `{ x, y, w, d, z, layer }` with
  `layer ∈ "building" | "road" | "boat"`.
- `God` (`src/lib/economy/god.ts`) owns a `Plot`
  (`src/lib/economy/placement/plot.ts`) with two more 48×48 bitmaps for
  placement — `occ` (1 where a building's or boat's footprint stands) and
  `plazaBits` (1 on sacred front-plaza concrete), plus the building-id
  `bids` index. They are stamped when a thing is placed and read per tile
  by the placement modules (`spot-validator`, `spot-finder`, `plaza`,
  `road`); the game-object lists stay the record but are never scanned
  during placement or pathfinding.

## Next steps

- Sim humans walking the plazas (instanced small boxes on a tick path).
- The Fetch.ai agent talks to the authoritative God through the Convex
  `/agent*` HTTP door (`convex/http.ts`); the old Next `/api/god/agent`
  bridge is gone (R3-3). The legacy sender-bound `/pair`, `/command`,
  `/state` routes remain for compatibility.
- WebRTC multiplayer islands (SyndiNERD's Imperfect Network).

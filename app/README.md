# SyndiNERD — the Artificial God's city

A flat isometric 48×48 WebGPU world where the Artificial God runs the city economy.

## Setup

### Submodules

```bash
git submodule update --init --recursive
```

### Environment

```bash
export NEBIUS_API_KEY="<your nebius key>"
export NEBIUS_BASE_URL="https://api.tokenfactory.nebius.com/v1"
export NEBIUS_MODEL_ID="<your nebius model id>"
```

### Convex

```bash
npm install
npx convex dev --once
```

### Run

```bash
npm run dev
```

### Wasmer

```bash
npm run wasmer
```

## Features

- Isometric 48×48 seeded terrain with water, coast, grass, gravel and concrete
- 20 building kinds: Town Hall, houses, dock, boats, market, farm, factory, mall, services, leisure, waterfront
- Chat-driven God commands: build, quote, found, advance day, status, catalogue, random town
- Deterministic integer ledger: fish, grain/goods, welfare, leisure, tourism, repairs, roads, haulage, commutes
- Convex-backed players, towns, codes and `?code=` / `/<player>` entry
- WebGPU renderer: instanced clumps, PBR textures, light maps, radiosity, shadows, bloom, glare
- Fetch.ai agent bridge through Convex `/agent*` HTTP routes
- Wasmer Edge bundle via `npm run bundle-wasmer`

## Commands

```bash
npm run check          # typecheck + tests + economy + placement checks
npm run build          # Next.js build
npm run bundle-wasmer  # .next-bundle/
npm run wasmer         # bundle + run locally with Wasmer
```

## Code map

- `src/buildings/` — one file per building kind
- `src/lib/economy/` — God, ledger, people, placement, commands
- `src/lib/world/` — terrain config, field, RNG
- `src/render/` — WorldView, clumps, passes, materials, PBR materials
- `src/components/` — game shell, city view, navbar, chat, login
- `convex/` — authoritative players, cities, worlds, agent HTTP routes
- `tests/` — ledger, welfare, buildings, commands snapshot, render variants

---

© 2026 Sadhbh Code, Imperfect Protocol, and contributors.

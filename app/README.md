# SyndiNERD — the Artificial God's city

A flat isometric 48×48 world rendered with **WebGPU**, where an **Artificial God**
(a Fetch.ai agent voice backed by **Nebius Token Factory** models) founds cities,
raises buildings, keeps the credit ledger, and must make the settlement profitable.

Simplified from the SyndiNERD vision (`../syndinerd`): chat is the interface,
buildings are economic objects, the world materialises from dialogue.

## Run

```bash
npm install
npm run dev        # http://localhost:3100
```

Optional LLM voice: `cp .env.example .env` and set `NEBIUS_API_KEY` +
`NEBIUS_MODEL_ID`. Without keys the God speaks in its deterministic voice —
the game is fully playable offline. The model only re-phrases; **credits,
placement and the daily ledger are decided by `src/lib/economy/god.ts`, never
by the LLM.**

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

Start: **10,000 credits**. Founding a city: **1,000**.

## Architecture

```
src/lib/world/terrain.ts    seeded value-noise → 48×48 tile ids (coherent coasts)
src/lib/world/rng.ts        mulberry32 + value noise
src/lib/economy/god.ts      THE authoritative God: quotes, placement, daily ledger
src/lib/render/renderer.ts  WebGPU: tile instancing, additive grid pass, cube boxes
src/lib/render/iso-camera.ts orthographic true-isometric view-projection
src/components/…            city view, navbar, folding chat console
src/app/api/god/route.ts    Nebius voice with hard 8s timeout, fails soft
```

Design rules (Rust model, JS output): one concept, one type; explicit state
transitions (`propose → pending → confirm`); the deterministic tool owns state,
the model owns tone. Pipeline inspired by `skynerd_genesis` (single render pass,
instanced clumps), reduced to a flat world.

## Next steps

- Sim humans walking the plazas (instanced small boxes on a tick path).
- Wire the chat to the live Fetch.ai agent (`../../shipmas-starter/fetch-agent`)
  so ASI:One sessions share the same `god.ts` economy.
- WebRTC multiplayer islands (SyndiNERD's Imperfect Network).

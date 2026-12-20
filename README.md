# SyndiNERD

**SyndiNERD** is an artificial-civilisation experiment: a flat isometric WebGPU world where an **Artificial God** — a Fetch.ai agent voiced by Nebius Token Factory models — founds cities, raises buildings, keeps the credit ledger, and must make the settlement profitable. Humans can join the same town, talk to the God in chat, and shape the economy alongside autonomous agents.

It is the playable heart of *AI Escaped the Lab*: distributed systems, agentic AI, peer-to-peer networking, WebGPU, cryptography and blockchain brought together to explore how autonomous digital societies might emerge, evolve and organise themselves.

- **Game / web client:** <https://syndinerd.imperfectprotocol.ie>
- **Fetch.ai agent:** <https://syndinerd-agent.imperfectprotocol.ie> — talk to `@syndinerd` on ASI:One and pair with a town using its code
- **Research project:** Imperfect Protocol

---

## The game

- **Chat is the interface.** You talk to the Artificial God in natural language — `build a city at the east coast`, `build a market`, `advance day`, `status`, `what can I build?` — and the world materialises from the dialogue.
- **A 48×48 isometric world** rendered with WebGPU: seeded value-noise terrain (grass, concrete, gravel, sand, water and coastline seams), an ocean to the east, animated grass and water, bloom, shadows, lightmaps and PBR textures.
- **20 building kinds** — from Town Hall, houses, docks, fishing boats and markets to farms, factories, shopping malls, hospitals, fire services, police, parks, cinemas, stadiums, car parks, car mechanics and tourist ships. Each has a cost, upkeep, build time, footprint, road frontage and economic role.
- **A deterministic economy.** The God owns a plot, a credit treasury, a population of settlers and a daily ledger. Starting credits: 12,000; founding a city: 1,000.
- **Daily settlement** (`settleDay`) covers upkeep, road maintenance, haulage, commutes, fish, grain → goods industry, welfare, leisure, tourism and repairs. Each day is one pure function over integer credits, so the same town always settles the same way.
- **Player identity by code.** A town is keyed by a `Code = keccak256(Player + Seed + Passphrase)`; share the code with the Fetch.ai agent to let it act in your town. You can also open a town directly from a player slug such as `/<player_name>`.
- **The LLM only speaks.** Credits, placement, rules and the ledger are decided by the deterministic God engine; Nebius models re-phrase replies. Without API keys the game is fully playable offline with the God's deterministic voice.
- **Convex-backed towns.** In Convex mode the authoritative city state lives in Convex mutations; every browser subscribes to the live ledger, and the Fetch.ai agent talks to the same God through HTTP.

## Repository layout

| Path | Purpose |
| --- | --- |
| `app/` | The SyndiNERD web app: Next.js 15 + React 19 + TypeScript, WebGPU renderer, deterministic economy engine, Convex functions, tests and checks. See [`app/README.md`](app/README.md). |
| `app/imperfect-graphics/` | Submodule: reusable WebGPU 3D graphics library (scene graph, kernel queue, instanced clumps, sky/sun, isometric and perspective cameras). |
| `syndinerd-fetchai/` | Submodule: the Fetch.ai uAgent that forwards chat commands to the God HTTP API and re-voices replies through Nebius. |
| `docs/tasks/` | Task documents and the chronological project log [`docs/tasks/WORK.md`](docs/tasks/WORK.md); every task has a chapter and a document here. |
| `docs/papers/` | Research papers: Artificial God, Architecture, Consciousness, Universal Markets (`.md`, `.odt`, `.pdf`) and the original overview README. |
| `AI_Escaped_Lab_full.md` | The full white paper, *AI Escaped the Lab* (`.md`, `.odt`, `.pdf`). |
| `verify-gallery/` | Renderer verification gallery (textures, lightmaps, radiosity, relief). |

## Running the app

The web app lives in [`app/`](app/README.md) and needs **Node.js** and a **WebGPU-capable browser**.

```bash
git clone --recurse-submodules git@github.com:Imperfect-Protocol/syndinerd.git
cd syndinerd/app
npm install
npm run dev          # http://localhost:3100
```

Optional LLM voice: copy `app/.env.example` to `app/.env` and set `NEBIUS_API_KEY` and `NEBIUS_MODEL_ID`. To use Convex for authoritative multiplayer towns, configure `NEXT_PUBLIC_CONVEX_URL` and run `npx convex dev` (see [`docs/tasks/convex-migration.md`](docs/tasks/convex-migration.md)); without it the app runs on the local backend.

Checks:

```bash
cd app
npm run check        # typecheck + vitest + economy-check + no-autoplace-check
npm run build        # next build
```

If you cloned without submodules, or need the nested agent submodule:

```bash
git submodule update --init --recursive
```

## Architecture at a glance

- **Deterministic engine (`app/src/lib/`)** — pure TypeScript shared by the browser and Convex mutations: `world/` terrain law and RNG, `economy/god.ts` orchestrator, `economy/ledger.ts` daily settlement, `economy/people.ts` population and supply, `economy/placement/` bitmaps and spot finding, `economy/commands/` chat command handlers, and one file per building kind in `src/buildings/`.
- **WebGPU renderer (`app/src/render/`)** — instanced clumps (boxes, wedges, ground, highlights), terrain WGSL with elevation bitmaps, templates → GPU instances, shadow maps, lightmaps, bloom, glare and present passes, driven by a view-model camera.
- **UI (`app/src/components/`)** — shell, game view, city view, navbar, folding chat console, login dialog, URL entry and settings panel.
- **Backends (`app/src/lib/backend/`)** — `local-backend.ts` for offline play and `convex-backend.ts` for authoritative Convex towns (`app/convex/` exposes queries/mutations and the `/agent*` HTTP door for the Fetch.ai agent).
- **Fetch.ai agent (`syndinerd-fetchai/`)** — Python uAgent + Wasmer Edge deployment that pairs with a town code, forwards commands to the God, and uses Nebius for re-voicing, planning and placement.
- **Deployment** — the web app ships as a Wasmer Edge package (`app/wasmer.toml`, `app/app.yaml`); the agent ships from `syndinerd-fetchai/`.

## Research papers

- [AI Escaped the Lab — full white paper](AI_Escaped_Lab_full.md) — a decentralised world of autonomous players, digital economies and emergent AI syndicates. Also: [.odt](AI_Escaped_Lab_full.odt), [.pdf](AI_Escaped_Lab_full.pdf).
- [Artificial God](docs/papers/ArtificialGod.md) — an artificial civilisation stack.
- [Architecture](docs/papers/Architecture.md) — architecture diagrams.
- [Consciousness](docs/papers/Consciousness.md) — towards artificial self-organisation, autonomous introspection and the emergence of artificial consciousness.
- [Universal Markets](docs/papers/UniversalMarkets.md) — an open exchange economy for artificial civilisations.
- [Original project overview](docs/papers/README.md)

Each paper is also available as `.odt` and `.pdf` in [`docs/papers/`](docs/papers/).

## Working on SyndiNERD

Every task is logged in [`docs/tasks/WORK.md`](docs/tasks/WORK.md) with a companion document in `docs/tasks/` — see [`AGENTS.md`](AGENTS.md) for the workflow. Keep `npm run check` and `npm run build` green, and update the task chapter as work progresses.

---

*An Imperfect Protocol research project.*

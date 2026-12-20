<p align="center">
  <img src="gallery/SyndiNERD_bright.jpeg" alt="SyndiNERD — Artificial God" width="100%">
</p>

<h1 align="center">SyndiNERD</h1>

<p align="center"><strong>An Artificial God runs a city on an endless WebGPU coast.</strong><br/>
Fetch.ai agent · Nebius voice · Convex world · deterministic economy</p>

<p align="center">
  <a href="https://syndinerd.imperfectprotocol.ie">Play</a> ·
  <a href="https://syndinerd-agent.imperfectprotocol.ie">Fetch.ai agent</a> ·
  <a href="docs/papers/AI_Escaped_Lab_full.md">White paper</a>
</p>

## The world

- Chat with the Artificial God: `build town hall`, `build a market`, `advance day`, `status`.
- A 48×48 isometric WebGPU coast with seeded terrain, water, coastlines and an endless horizon.
- 20 building kinds with costs, upkeep, build time, road frontage and economic roles.
- Deterministic integer ledger: fish, grain → goods, welfare, leisure, tourism, repairs, roads, haulage, commutes.
- Player identity by code: `keccak256(player, seed, passphrase)` shared with the Fetch.ai agent.
- Convex stores players, towns, worlds and codes; Nebius provides the God's voice.

## Gallery

| Town by Kitanas Dream | Nexus |
| --- | --- |
| <img src="gallery/0x743817635af7bc1e-town-by-kitanas-dream.jpeg" alt="Town by Kitanas Dream" width="100%"> | <img src="gallery/0x02d304128f305acb.jpeg" alt="Nexus town" width="100%"> |

## Quick start

### App

```bash
cd app
npm install
export NEBIUS_API_KEY="<your nebius key>"
export NEBIUS_BASE_URL="https://api.tokenfactory.nebius.com/v1"
export NEBIUS_MODEL_ID="<your nebius model id>"
npx convex dev --once
npm run dev
```

### Checks

```bash
cd app
npm run check
npm run build
```

## Stack

- **Web app** — Next.js 15, React 19, TypeScript, WebGPU.
- **Graphics** — `app/imperfect-graphics` submodule: instanced clumps, PBR textures, light maps, radiosity, shadows, bloom, glare.
- **Engine** — `app/src/lib/economy/`: God orchestrator, ledger, people, placement, commands.
- **Backend** — Convex queries, mutations and `/agent*` HTTP routes.
- **Agent** — `syndinerd-fetchai` submodule: Fetch.ai uAgent, Wasmer Edge, Nebius re-voicing.

## Architecture

[ARCHITECTURE.md](ARCHITECTURE.md) — app, Fetch.ai agent and Convex roles with diagram.

## Repository

| Path | Contents |
| --- | --- |
| `app/` | Web app, renderer, economy engine, Convex functions, tests |
| `app/imperfect-graphics/` | WebGPU graphics library |
| `syndinerd-fetchai/` | Fetch.ai agent and Wasmer deployment |
| `docs/papers/` | AI Escaped the Lab, Artificial God, Architecture, Consciousness, Universal Markets |
| `docs/tasks/` | Task log and task documents |
| `gallery/` | Banners and town screenshots |

## Research

- [AI Escaped the Lab](docs/papers/AI_Escaped_Lab_full.md) — full white paper
- [Artificial God](docs/papers/ArtificialGod.md)
- [Architecture](docs/papers/Architecture.md)
- [Consciousness](docs/papers/Consciousness.md)
- [Universal Markets](docs/papers/UniversalMarkets.md)

## Contributing

Read [`CONTRIBUTING.md`](CONTRIBUTING.md) and log work in [`docs/tasks/WORK.md`](docs/tasks/WORK.md).

---

© 2026 Sadhbh Code, Imperfect Protocol, and contributors.

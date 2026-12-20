# SyndiNERD Architecture

<p align="center">
  <img src="docs/diagrams/Architecture.jpg" alt="SyndiNERD architecture diagram" width="100%">
</p>

Source: [`docs/diagrams/Architecture.drawio`](docs/diagrams/Architecture.drawio)

## Flow

```text
Browser (WebGPU) → Next.js app on Wasmer → Convex reactive database
ASI:One user → SyndiNERD Fetch.ai agent on Wasmer → Convex /agent* HTTP API → God mutations
Nebius → /api/god voice re-phrasing
```

## SyndiNERD app

- **Runtime** — Next.js 15 + React 19 + TypeScript, deployed as a Wasmer Edge package.
- **World** — WebGPU renderer in `app/src/render/` plus the `app/imperfect-graphics` submodule: instanced clumps, terrain WGSL, PBR materials, light maps, radiosity, shadows, bloom and glare.
- **Game** — deterministic TypeScript engine in `app/src/lib/economy/`: `God` orchestrator, ledger, people, placement, command handlers; one file per building kind in `app/src/buildings/`.
- **UI** — game shell, city view, navbar, chat console, login dialog, URL code and player-slug entry in `app/src/components/`.
- **Backend seam** — `app/src/lib/backend/` selects Convex or local mode; `app/convex/` holds the authoritative functions.
- **Voice** — `app/src/app/api/god/route.ts` re-phrases deterministic replies through Nebius Token Factory.

## SyndiNERD Fetch.ai agent

- **Agent** — Python uAgent in `syndinerd-fetchai/fetch-agent/`, packaged for Wasmer Edge through the `wasmer-agent` WASIX runtime.
- **Discovery** — listed in Agentverse and reachable on ASI:One as `@syndinerd` (agent address `agent1qv0n2atenmpqkpt6jdmq06thl4p9wracm0lpxzg0ymn26s0a29zp5zxf948`); the Wasmer deployment uses an Agentverse Custom connection endpoint (`/submit`).
- **Collaboration** — a player's personal Fetch.ai agent chats with `@syndinerd`; the agent pairs the sender to a town with `join 0x…` and forwards commands to the Convex God HTTP API (`/agent`, `/agent/state`, `/agent/identity`, `/agent/maps`) with Bearer auth.
- **Boundary** — the agent is a voice and planner, not an authority: Convex runs every economy rule and returns the authoritative reply; Nebius handles re-voicing and planning.
- **Legacy door** — sender-bound `/pair`, `/command`, `/state` routes remain alongside the shared-key code-direct `/agent*` routes.

## Convex backend

- **Role** — serverless reactive database + mutations/queries that own players, towns, codes, worlds and agent sender bindings.
- **Tables** — `players` (`code`, `playerName`, `seed`), `cities` (`state`, `updatedAt`), `worlds` (`seed`, `day`), `senders` (`sender`, `playerId`).
- **Authoritative engine** — `convex/city.ts` rebuilds `God` from the stored ledger inside each mutation, runs the command/placement, snapshots the new state and persists it.
- **Reactive multiplayer** — every browser subscribed to `getCity` receives the new ledger live; the Fetch.ai agent calls the same mutations through `convex/http.ts`, so agent and player share one town in real time.
- **Worlds and identity** — a town code is the capability; players sharing a seed share terrain and the `worlds` day clock, while each player keeps their own town day.
- **Agent API** — `convex/http.ts` exposes code-direct `/agent*` routes guarded by `SYNDINERD_API_KEY` plus the legacy sender-bound routes.

---

© 2026 Sadhbh Code, Imperfect Protocol, and contributors.

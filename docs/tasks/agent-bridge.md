# Agent bridge — Fetch.ai ⇄ Artificial God

The Artificial God is the deterministic economy in `src/lib/economy/god.ts`.
It stays in the app. The Fetch.ai agent never edits game state directly —
it talks to the God over HTTP, in the player's name, and reads the ledger.

## Endpoints

### `GET /api/god/state`
Full city ledger + claim terrain. Public (CORS `*`).
```json
{
  "snapshot": { "credits": 10000, "day": 1, "founded": false, "buildings": [],
                "plazas": [], "flats": [], "fish": 0, "concrete": [] },
  "terrain": { "seed": 123, "size": 48, "originI": -24, "originJ": -24,
               "tiles": [/* 2304 tile ids */], "heights": [/* 2304 floats */] }
}
```

### `POST /api/god/agent`
Body `{ "text": "<command>" }` → runs `God.handle(text)` on the
**server-authoritative** city. The agent (an LLM) is responsible for
phrasing commands the God understands:
`build a city …`, `build house`, `build a random city`, `how much for a
market?`, `advance day`, `status`, `build city hall facing north`.
Builds are immediate — there is no confirmation step.

Response: `{ reply, effects: { placed?, tilesChanged?, creditsChanged? },
snapshot: { credits, day, founded, population, fish, buildings, pending } }`.

**Auth**: set `AGENT_TOKEN` in the deployment env; agents send it as the
`x-agent-token` header. Without the env var the bridge is open.

Both routes send CORS `*` and answer `OPTIONS` preflights.

### `POST /api/god` (existing)
Player chat voice: `{ message, fact, history }` → Nebius re-voices the
deterministic fact. Numbers are NEVER the model's to decide.

## Server-side God (`src/lib/economy/god-server.ts`)

`serverGod()` hosts ONE shared city in a `globalThis` singleton; every
agent command mutates it and `persistGod()` mirrors the state to
`SYNDINERD_STATE_PATH` (JSON file) when set. On cold start the state is
reloaded from that file.

> ⚠️ On Wasmer Edge's default next-on-pages (worker/edge runtime) targets,
> per-isolate memory can reset — point `SYNDINERD_STATE_PATH` at a
> persistent volume, or swap `loadPersisted`/`persist` in `god-server.ts`
> for a KV store. Long-term: move the player's chat onto these routes so
> player and agent share one city (phase 2; the browser currently keeps
> its own God instance).

## Deploying to Wasmer (syndinerd.imperfectprotocol.ie)

1. Wasmer's Next.js path is `@cloudflare/next-on-pages` (see
   `wasmer-examples/next-wasmer-starter`): add `"edge:build":
   "npx @cloudflare/next-on-pages"`, `"edge:deploy": "npm run edge:build && wasmer deploy"`,
   an `app.yaml` with `kind: wasmer.io/App.v0` + `package: .`, and mark API
   routes `export const runtime = "edge"`. Verify the God singleton
   behaviour under the worker runtime before relying on it (see ⚠️ above).
   Alternative: Wasmer's Node.js (Edge.js) runner with
   `output: "standalone"` keeps a real Node process — better for the
   in-memory God.
2. Env vars on the deployment: `NEBIUS_API_KEY`, `NEBIUS_MODEL_ID`,
   `NEBIUS_BASE_URL` (player voice), `AGENT_TOKEN` (agent writes),
   `SYNDINERD_STATE_PATH` (state persistence).
3. Cloudflare DNS: `syndinerd.imperfectprotocol.ie` → CNAME to the
   deployment host Wasmer gives (e.g. `<app-id>.wasmer.app`); proxying
   through Cloudflare is fine, WebGPU needs only HTTPS which both provide.
4. `wasmer deploy` from the app directory; confirm
   `https://syndinerd.imperfectprotocol.ie/api/god/state` answers.

## Fetch.ai agent (the other task)

A small ASI:One/Agentverse agent:

- **Intents** → one `POST /api/god/agent` per action, reading `reply` +
  `snapshot` back so it can report "Town Hall built, 7,000 credits left".
- **Queries** → `GET /api/god/state` (credits, day, buildings, founded).
- **Chat persona**: the agent is the player's steward — it should relay the
  God's `reply` verbatim (it is already in the God's voice) and only add
  its own framing.
- **Natural language → command**: the agent's LLM maps "we need more
  money" → `advance day`, "start fresh with everything" → `build a random
  city`, etc. Keep the God's command grammar in the agent's system prompt.
- Poll `GET /api/god/state` after any mutation rather than caching.

## Testing without a deployed agent

```bash
curl -s http://localhost:3100/api/god/state | head -c 300
curl -s -X POST http://localhost:3100/api/god/agent \
  -H 'content-type: application/json' -d '{"text":"build a random city"}'
curl -s http://localhost:3100/api/god/state | jq '.snapshot.credits'
```

---

© 2026 Sadhbh Code, Imperfect Protocol, and contributors.

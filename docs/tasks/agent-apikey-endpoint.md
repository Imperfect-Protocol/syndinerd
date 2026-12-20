# Agent command endpoint (Code + API key)

## Goal

Give the Fetch.ai agent (@ArtificialGod on ASI:One) a direct door into any
town, addressed by the town's **Code** (the keccak256 `0x…` login token) and
guarded by a shared **API key** so only our agent and we can call it.

## Contract

- `POST /agent` — body `{ "code": "0x…", "command": "build a market" }`,
  API key in the `Authorization: Bearer <SYNDINERD_API_KEY>` header
  (`x-api-key` accepted as a fallback).
  Runs the same God command path as the in-game chat box; returns
  `{ ok: true, reply }`.
- `GET /agent/state?code=0x…` — same auth; returns the town's full
  authoritative ledger `{ ok: true, city }` for "how is my town doing".
- Errors: `401 {error:"unauthorized"}` (missing/wrong key), `404
  {error:"unknown code"}` (no player for that code), `400` for missing
  fields. Fail closed if the env var is unset.

## Why header auth

The key stays out of URLs, logs, history and error dumps; it is the
standard place HTTP clients already put credentials.

## Key handling

The key lives only as a Convex environment variable
(`SYNDINERD_API_KEY`, set via `npx convex env set` / dashboard). It is
never in the repo or the chat. When Fetch.ai is deployed it is configured
with the same value.

## Existing routes untouched

`/pair`, `/command`, `/state` keep working on sender-address identity —
the agent has two doors now: sender-bound (after pairing) and
code-direct (this endpoint).

## Files

- `app/convex/http.ts` — new actions + routes + OPTIONS preflights
- reuse `city.byCode` → `city.command` / `city.getCity` (no new mutations)

---

© 2026 Sadhbh Code, Imperfect Protocol, and contributors.

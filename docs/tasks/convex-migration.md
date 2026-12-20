# SyndiNERD on Convex — the migration

- **Who:** ASI:One (ASI:Work session, 2026-12-14)
- **Status:** Done (activation pending the one-time `npx convex login`)

## What moved where

The engine stays in `src/lib/` (`economy/god.ts`, `world/terrain.ts`,
`render/templates.ts`) — pure, deterministic TypeScript imported by BOTH
the Convex mutations and the Next.js view. Nothing about the rules
changed; only who is allowed to advance the ledger.

- `convex/schema.ts` — three tables:
  - `players { code, createdAt }` (index `by_code`) — the pairing code
    is the capability;
  - `cities { playerId, state, updatedAt }` (index `by_player`) — the
    authoritative ledger; **terrain is never stored**, it is derived
    from the seed;
  - `senders { sender, playerId, boundAt }` (index `by_sender`) — the
    Fetch.ai agent's ASI:One sender address binding.
- `convex/city.ts` — the engine runs INSIDE the mutations:
  - `ensurePlayer(code, seed)` — create/adopt a player + city (code and
    seed are generated client-side; Convex mutations are deterministic);
  - `getCity(playerId)` — the live ledger (every browser subscribes);
  - `command(playerId, text)` — construct `new God(storedState)`, run
    `handle(text)`, persist the new snapshot;
  - `place(playerId, claimI, claimJ, i, j)` — the map click;
  - `byCode` / `bindSender` / `senderPlayer` — the pairing machinery.
- `convex/http.ts` — the agent's HTTP door:
  - `GET /pair?sender=…&code=XXXXXX` — binds a sender to a player;
  - `POST /command { sender, text }` — runs the command in the sender's
    town; unbound senders get `{ needPairing: true }` and a prompt for
    the code;
  - `GET /state?sender=…` — the town's snapshot.

## The browser

`src/lib/backend.ts` defines two backends behind one interface:

- **Convex** (when `NEXT_PUBLIC_CONVEX_URL` is set — `npx convex dev`
  writes it to `.env.local`): commands and placements are mutations;
  the page subscribes to `getCity` and keeps a **deterministic mirror
  God** rebuilt from the last ledger for placement previews and hover
  balloons — no server round-trip per hover, and when the agent builds,
  the player's screen updates live.
- **Local** (fallback): the God runs in the browser exactly as before —
  fully playable offline.

`Page` picks the backend from the env; the pairing code shows as a chip
in the navbar.

## Activation (one-time, interactive)

```bash
npx convex login      # browser
npx convex dev        # creates the deployment, pushes functions, writes
                      # NEXT_PUBLIC_CONVEX_URL into .env.local, and
                      # regenerates convex/_generated/ (typed)
```

The checked-in `convex/_generated/` files are hand-written stubs
(`anyApi`-based) that keep `tsc` green until then; real codegen replaces
them.

## Fetch.ai agent flow (to build)

1. Player opens the app → player + city + pairing code are created; the
   code sits in the navbar.
2. Player says "build a town hall" in ASI:One chat.
3. The agent (unbound sender) asks for the pairing code; the player
   answers; the agent calls `GET /pair`.
4. Every later `POST /command` from that sender lands in that player's
   town; the reply comes back verbatim. The player's screen updates
   live via the `getCity` subscription.

## Verified

- Ledger JSON round-trip through a document (what a Convex write does)
  preserves buildings, flats, the people ledger AND pending placements;
  commands behave identically after the trip.
- `tsc` clean, `next build` clean, demo runs and plays in local mode.
- Agent plugins: neither `claude` nor `codex` is on this machine's PATH,
  so their plugin installs could not run. When available:
  `claude plugin marketplace add convex/convex-backend-skill` +
  `claude plugin install convex@convex --scope user`; `codex plugin
  marketplace add convex/convex-codex-plugin` + `codex plugin add
  convex@convex-codex-plugin`.

---

© 2026 Sadhbh Code, Imperfect Protocol, and contributors.

# Player · Seed · Code identity

## Goal

Replace the anonymous auto-created identity with an explicit login dialog.
The **Code** — a keccak256 hash of Player + Seed + Passphrase — becomes the
one true key to a town, and the thing the player shares with the Fetch.ai
agent (replacing the random 6-char pairing code).

## The spec

### Login dialog (shown on open)

Two views, toggled by the two buttons:

1. **Create new game** (default view):
   - `Player` — text input; after the first few letters, a dropdown of
     existing player names from Convex appears to select from.
   - `Seed` — numeric input; after a few characters, a dropdown of existing
     seeds from Convex appears to select from.
   - `Passphrase` — text input. **Never stored anywhere** (not browser, not
     Convex). Forget it and you can no longer re-derive the code.
   - `Code` — read-only, `0x…` keccak256 of (player, seed, passphrase),
     recomputed live as the fields change.
   - Buttons: `[Login with code]` (outline style) and `[Play]` (filled,
     primary). `Play` creates/opens the town for the code.
2. **Login with code** view:
   - `Player`, `Seed` read-only (filled from Convex once the code resolves),
   - `Code` editable, `Passphrase` hidden.
   - The toggle button becomes `[Create new game]`, which returns to view 1.
   - `[Play]` opens the town for the typed code.

### Recent codes (browser only)

- The last code used is remembered; if present the dialog opens in the
  login view with it pre-filled.
- Multiple codes are kept in a list, most recent on top.
- Clicking the Code field shows a dropdown of recent codes.

### Convex storage

`players` table rows become: `{ code, playerName, seed, createdAt }` where
`code` is the keccak256 capability. `cities` unchanged. A new `worlds` table
`{ seed, day }` tracks the world's current day (see below).

### Semantics

- **Player** distinguishes the player; **Seed** distinguishes the world —
  multiple players can share one world (same seed ⇒ same terrain, derived,
  never stored).
- **Day** starts at 1 per player. A player who joins a world that already
  has players starts their day 1 at the world's current day (the max day
  any player in that seed has reached). Every player then advances their
  own day independently — my day 10 is your day 1; one `advance day` of
  mine takes me to 11, you stay at 1 until you advance. ("For now" — a
  shared world clock may come later.)
- The navbar shows **Player**, **Seed** and a **Code** chip left of the
  centre button: abbreviated `0xfa44..6a8c`, click copies the full code.

## Implementation notes

- keccak256 in the browser via the `js-sha3` package; only client code
  imports it (Convex mutations never need to hash — the code arrives
  already computed, because mutations must stay deterministic).
- Code format: `0x` + 16 lowercase hex chars (first 16 of the keccak256
  digest) — long enough to be unique in practice, short enough to type or
  paste to an agent. The navbar chip shows `0x????..????` (first 4 + last 4).
- Autocompletes: `city:listPlayerNames(prefix)` and `city:listSeeds(prefix)`
  queries over indexed `players.playerName` / `players.seed` (distinct,
  prefix-matched, capped).
- Join-day: `ensurePlayer` looks up `worlds` by seed; a new player in an
  existing world gets `day = world.day` in their initial God state
  (`new God({ seed, day })` — the constructor already accepts `day`).
  Every `command`/`place` mutation bumps `worlds.day` to
  `max(world.day, god state day)` so the world clock tracks the leader.
- `useConvexBackend` now takes the chosen code (and its playerName/seed)
  instead of minting a random one; localStorage keys
  `syndinerd.playerId`/`syndinerd.code` are replaced by the recent-codes
  list `syndinerd.codes`.
- The navbar `Pair` chip becomes the Code chip (copy-to-clipboard).

## Files likely involved

- `app/convex/schema.ts` — players fields + indexes, worlds table
- `app/convex/city.ts` — ensurePlayer signature, list queries, world-day bump
- `app/src/lib/identity.ts` — NEW: keccak256 code, recent-codes storage
- `app/src/components/login-dialog.tsx` — NEW: the dialog
- `app/src/lib/backend.ts` — code-driven ensurePlayer, expose playerName/seed
- `app/src/app/page.tsx` — render dialog until Play
- `app/src/components/navbar.tsx` — Player / Seed / Code chip
- `app/src/app/globals.css` — dialog + code chip styles

---

© 2026 Sadhbh Code, Imperfect Protocol, and contributors.

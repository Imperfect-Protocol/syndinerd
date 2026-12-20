# autoplacement-dock-road-strip

## Goal

The agent bridge's auto-placement must never propose (or give up on) a dock
spot whose **road side** stands on water. Live failure on 2026-12-17
(fetch agent log): `build dock` from the agent → `autoPlacePending()` →
`findSpot("at the water's edge", …)` returned a shoreline spot that passed
the footprint + front-plaza checks, then `spotInvalid()` rejected it with
"The dock's road side must stand on dry land — it will face away from the
water." The bridge glued that refusal after "(Site chosen automatically.)"
and the build failed. On shoreline towns this repeats: the scorer prefers
water-adjacent spots (+40) and never looks at the road strip, so the
best-scored spot is frequently invalid for a dock.

## Current behaviour

- `findSpot()` (app/src/lib/economy/god.ts) validates candidate spots over
  footprint tiles + the 1-tile-deep front plaza: dry, unoccupied, not road,
  buildable, water within reach for `needsWater` assets. It does NOT look at
  the road strip.
- The road strip (what `layRoad` paints and `roadStripTiles` names) is ONE
  tile beyond the front plaza — 2 tiles beyond the front edge.
- `spotInvalid()` checks the road strip only for `kind === "dock"` and
  refuses when any strip tile is water or out of bounds.
- `autoPlacePending()` and `placeAuto()` take findSpot's single best spot
  and hand it to spotInvalid; on refusal they stop — no retry with the
  next-best spot.

## Expected result

- `findSpot()` never returns a dock spot whose road strip is water or out
  of bounds — the strip check runs inside the candidate scan (same rule
  spotInvalid enforces), so the auto-placer either proposes a fully valid
  spot or correctly reports "no free ground".
- Every auto-placement path (agent bridge `autoPlacePending`, legacy
  `placeAuto`) benefits; `spotInvalid` remains the final authority.

## Constraints

- Deterministic (no RNG beyond the existing `hashableJitter` tie-break).
- Same rules for agent auto-place and player clicks — no special casing
  beyond what findSpot already receives (`opts.kind`).
- Keep the change surgical: one check inside findSpot's candidate loop.

## Files

- `app/src/lib/economy/god.ts` — `findSpot()` (only change).
- `convex/city.ts` reply-gluing of a failed auto-place is out of scope
  (cosmetic; the refusal text is correct once findSpot proposes valid
  spots only).

## Verification

- `npx tsc --noEmit` clean (needs unsandboxed npm per project rules).
- Offline check with tsx (as in agent-bridge-autoplacement): founding a
  coastal town, then agent `build dock` must place a dock (or say "No free
  ground left"), never the dry-land refusal while any valid spot exists.

## Verification result (2026-12-17)

- `npx tsc --noEmit` clean across the app (in-sandbox run).
- The strip check is inside `findSpot`'s candidate scan, mirroring
  `spotInvalid`'s dock road-strip rule (out of bounds or water ⇒
  `fits = false`), so findSpot only proposes spots that survive
  `spotInvalid`.
- Note: while this chapter was in flight, the `no-autoplace-agent-maps`
  task removed the agent-side auto-place callers (`autoPlacePending`, the
  legacy bridge call). The fix now benefits the player-facing findSpot
  paths (`build … at the coast`) and is the rule the Fetch agent's own
  picker must mirror (AGENT-2, fetch-agent repo).
- Live dock placement check on a coastal town still to run after the next
  Convex deploy.

## Live check (2026-12-17, Convex dev deployed)

- The dock could not be live-placed this session: the verification town
  holds 597 credits and a Dock costs 800 — both `build dock` and
  `build dock at 10 20` were refused for affordability (clean God
  validation, no placement). The road-strip rule itself remains a static
  check in `findSpot` until a funded coastal town runs a dock build.

---

© 2026 Sadhbh Code, Imperfect Protocol, and contributors.

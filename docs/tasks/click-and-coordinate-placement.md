# click-and-coordinate-placement

## Goal

Every `build <building>` command places by pointing, not by auto-search:

- `build <building> at <a>,<b>` — exact spot. Coordinates are 1-based on the
  48×48 plot with **(1,1) at the north-east corner**: the first number counts
  tiles westward from the east edge, the second southward from the north
  edge. The building's north-east footprint corner sits on the named tile.
- `build <building>` — the player clicks the map (same flow as founding).
- `build <building> at the coast` (words, no digits) keeps the legacy
  auto-find behaviour. `build a random city` unchanged.

## Current behaviour

Only founding uses the pending + click flow (`foundAt`); every other
building is auto-placed by `findSpot`.

## Expected result

- `PendingProposal` gains `kind: "place"` with the asset kind.
- `foundAt` becomes `placeAt`, dispatching on the pending kind.
- Shared `spotInvalid` validation (bounds, water, occupied, plazas, roads,
  water-needs) used by coordinate placement, click placement (and reusable
  later by the Fetch.ai bridge).
- Cost/prerequisite checks happen BEFORE the player is asked to point.

## Files

- `src/lib/economy/god.ts`
- `src/app/page.tsx` (rename call site, welcome text)

## Result (2026-12-12)

- `PendingProposal` is now a tagged union: `{ kind: "found" } | { kind: "place", asset }`.
- `buildFromText`: cost/prereq checks first, then — digits after `at` →
  `placeAtCoords`; other `at …` words → legacy `placeAuto` (findSpot);
  otherwise click mode (`pending = { kind: "place" }` + `effects.select`).
- Coordinate scheme: 1-based, (1,1) = plot's north-east corner; first number
  counts westward from the east edge, second southward from the north edge;
  the building's north-east footprint corner sits on the named tile
  (`i = size − a − rw + 1`, `j = b − 1`).
- `foundAt` → `placeAt` (dispatches on pending kind); founding body moved to
  `foundCity`, building clicks handled by `placeClicked` (invalid click keeps
  the pending so the player can point again).
- New shared validator `spotInvalid` (bounds, water, buildings, plazas,
  roads, water-needs; boats must float wholly on free water).
- `page.tsx` calls `god.placeAt`; welcome text documents both forms.
- Verified: tsc + build clean, headless WebGPU screenshot clean, and an
  interaction test over 20 seeds (coordinate mapping to the NE corner,
  occupied/out-of-range rejection without cost, dock+boat on shore, click
  placement of a market, plain build → click mode, flavour auto-place) plus
  the 30-seed invariant suite all pass.

---

© 2026 Sadhbh Code, Imperfect Protocol, and contributors.

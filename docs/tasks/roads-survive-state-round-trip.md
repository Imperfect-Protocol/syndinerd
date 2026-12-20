# roads-survive-state-round-trip

**Date:** 2026-12-14 · **Who:** ASI:One (ASI:Work, secondary workspace)

## Symptom

The user reported "roads stopped working". Roads still laid and drew fine in
the committed single-God app (verified in-browser and across 40 seeds), so the
break is in the state round-trip the Convex migration introduced in the main
workspace: every command now rebuilds the God from the persisted snapshot
(`new God(city.state)` on the server, a mirror `new God(backend.state)` in the
browser).

## Root cause

Roads live in `terrain.tiles` as `TILE.ROAD` marks (concrete as
`TILE.CONCRETE`), but `EconomyState` never carried the tile grid — it has
seed/buildings/concrete-index-list/plazas/flats only. `new God(state)` calls
`generateTerrain(seed)`, which regenerates the pristine terrain: every painted
road and concrete mark vanishes. Reproduced headlessly:

```
before round-trip: { roads: 68, concrete: 37 }
after round-trip:  { roads: 0,  concrete: 0 }
```

The renderer drapes road quads from `terrain.tiles`, `planRoad`/`makesWide`
and the commute BFS all read road marks from `tiles`, so after a round-trip
roads are gone: not drawn, not connected, not accounted.

## Fix

Persist the tile grid with the state:

- `EconomyState` gains `tiles: number[]` (48×48 tile ids, row-major).
- `snapshot()` includes `tiles: Array.from(this.terrain.tiles)`.
- The constructor restores `terrain.tiles` from `state.tiles` when it has the
  right length (otherwise the pristine generated grid stands, e.g. new towns).

This is a change to `app/src/lib/economy/god.ts` — the same file the main
workspace's migration touches (its diff there is import paths only), so the
fix ports over cleanly. The Convex document grows by one 2,304-number array.

## Verification

- Round-trip repro keeps roads: `new God(god.snapshot())` preserves road and
  concrete counts and later builds still connect (`roadDistance` finite).
- `tsc --noEmit` clean.
- Existing economy harness (`scripts/economy-check.mts`) still passes.

---

© 2026 Sadhbh Code, Imperfect Protocol, and contributors.

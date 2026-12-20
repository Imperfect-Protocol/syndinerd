# patch-origin-and-serverheight

**Date:** 2026-12-14 · **Who:** ASI:One (ASI:Work, secondary workspace)

Follow-up to `roads-survive-state-round-trip`. The user reported the rendered
map and the server-side map disagree.

## Root cause: the terrain window origin was not persisted

Founding pins the 48×48 claim window at the claim origin the click carried
(`foundCity(originI, originJ, …)` → `generateTerrain(seed, originI, originJ)`),
but `EconomyState` never stored it. Every God rebuilt from a snapshot — the
Convex mutation's server God and the browser's mirror — called
`generateTerrain(seed)` and got `DEFAULT_ORIGIN = -24`. The restored road
tiles (previous fix) were painted into a window sitting at the wrong world
position, so roads/tiles render displaced and the server's and client's maps
disagree.

## Fix 1: carry originI/originJ in the state

- `EconomyState` gains `originI: number; originJ: number`.
- The constructor generates terrain at the saved origin (default when absent).
- `snapshot()` emits `this.terrain.originI/originJ`.

## Fix 2: the client can download its patch from the server

- Convex query `city.terrain(playerId)`: derives the patch from the stored
  ledger (`generateTerrain(seed, originI, originJ)`) and returns
  `{ seed, originI, originJ, heights: number[2304], tiles: number[2304] }`.
- `Backend.terrain()` on both backends (convex: live subscription; local:
  straight from its own God).
- `/show serverheight` (debug index 6): the renderer uploads the server's
  48×48 heights as an r32float texture (new group-0 binding 6) and draws the
  same hipsometric ramp as `/show heightmap`, sampled per patch tile from the
  patch origin in `flats[0].xy`. `/show heightmap` stays the client's own
  version (the shader's field law). The two maps must look identical.

## Verification

- Headless: JSON round-trips keep seed, origin and all 2,304 heights.
- `tsc --noEmit` clean, `next build` clean.
- Browser: `/show serverheight` and `/show heightmap` pixel-identical over
  the patch.

---

© 2026 Sadhbh Code, Imperfect Protocol, and contributors.

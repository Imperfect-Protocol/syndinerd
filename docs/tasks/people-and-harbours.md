# people-and-harbours

## Goal (user's items 10-14)

10. Dock faces away from the water — the road may never run into water.
11. The road preview shows the WHOLE road (planned strip + Dijkstra
    connection), not just the two strip squares.
12. A boat needs a dock on the SAME water body, within 5 tiles of it —
    no boating on an isolated lake when the dock is at the river.
13. Max 4 boats per dock.
14. Population economy: town hall houses 4, each house 8; boat needs 4
    people; church 8 (max 1 per 36); market 12 (max 1 per 120); yard 2
    (max 1 per 12); dock 2 (max 1 per 12); car park 1 (max 1 per 12).
    CORRECTED SEMANTICS (user): the "requires" number gates the FIRST
    building; the per-N cap governs FURTHER ones — allowed =
    1 + floor(max(0, population − require) / per). A town of 28 CAN
    raise its first market (needs 12); the 2nd unlocks at 132 people.

## Result

- `AssetSpec` gained `provides` / `people` / `peoplePer`; `God.population()`
  sums provides; `God.employed()` sums the people cost of everything built
  (church 8, market 12, yard 2, dock 2, car park 1, boat 4).
  `blockedReason` enforces BOTH: employment cannot exceed population
  (employed + require ≤ population) AND the per-building caps
  (1 + floor((pop − require) / per) governs further ones).
  `EconomySnapshot` carries `population` + `employed`; the navbar shows
  "5 / 12" (employed / total); status reports the same.
- `spotInvalid`: docks also require their road strip to be dry (so
  `chooseFacing` turns them away from water automatically); boats require
  `servingDock` — same flood-filled water body as a dock, Chebyshev
  distance <= 5, and a free berth.
- `Building.dockId` records the berth; `newBuilding` assigns the nearest
  serving dock (max 4 boats each, enforced in `servingDock`).
- Road planning extracted into `planRoad(building, extraPlazas)` — pure;
  used by `layRoad` and by `previewPlacement` (which temporarily pushes the
  candidate building + its plaza). The preview now shows the whole planned
  road, and the planner refuses any tile that would complete a 2x2 road
  block (checked against existing roads AND already-planned tiles — this
  also catches parallel connections from separate buildings meeting).
- Auto-placement paths (`placeAuto`, `randomCity`) now run `spotInvalid`
  before placing, so flavour commands respect all the same rules.

## Verification

- tsc + build clean; headless WebGPU screenshot clean; navbar shows the
  new population.
- Tests (corrected rule): market refused at pop 4, ALLOWED at pop 28,
  2nd refused until 132; church 1st at 28 ok, 2nd until 44; yards at pop 28
  capped at 3; dock buildable at pop 4; boat rules (isolated lake, 4-berth
  cap, distance 5); 30-seed invariants incl. zero 2x2 road blocks; house
  faces a road; `at 1,1` = NE corner. Verified live on the bridge:
  hall → house → market all build immediately with the right people gates.

## Amendment (2026-12-13, user)

Employment semantics: every work EMPLOYS its people cost (the dock 2, the
market 12, boats 4 each…). The sum employed must never exceed the total
population, so a fully employed town must build houses before anything
else. Display is `employed / total` (e.g. "25 / 44").

---

© 2026 Sadhbh Code, Imperfect Protocol, and contributors.

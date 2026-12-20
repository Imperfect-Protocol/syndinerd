# nexus-phase-1-industry — farm → factory → shopping mall

Plan: `/Users/sadhbh/.opencode/plan/NEXUS_BUILDATHLON_PHASES.md` §Phase 1,
tracked in `SYNDINERD_MASTER.md`. Cumulative: phase 1 = all phase-0 kinds
plus the industry chain; nothing from later phases.

## Buildings

| kind | size | cost | upkeep | buildDays | requires | people | peoplePer | contribution |
|---|---|---|---|---|---|---|---|---|---|
| farm | 9×9 | 1,800 | 4 | 6 | town_hall | 4 | 24 | produces 20 grain/day (land, plains colour) |
| factory | 5×5 | 2,500 | 8 | 8 | farm | 10 | 20 | converts up to 20 grain/day into 20 goods/day |
| shopping_mall | 7×3 | 3,000 | 10 | 10 | town_hall | 16 | 48 | sells up to 60 goods/day at 6 credits (needs a road-connected factory) |

Rules (v1):
- Grain demand: only the factory consumes grain (1 grain → 1 goods);
  surplus grain rots (no storage).
- Goods demand: population × 1/day; a supplied mall sells up to 60/day at
  6 credits; unsold goods rot (no storage).
- Mall supply mirrors `marketSupply()` factory-only: each complete mall
  (placement order) claims the nearest unused complete factory by road
  distance; a mall without one is UNSUPPLIED (no sales, only upkeep).
- Farm: dry buildable land, no water adjacency; `findSpot` prefers grass
  and flat ground. Factory/mall: land, standard road frontage.
- Synonyms: farm — `grain farm`, `farm`; factory — `factory`, `plant`;
  shopping_mall — `shopping mall`, `mall`.

## Tasks

- **P1-APP-1 — templates & visuals.** New kinds land directly as
  `buildings/farm.ts`, `buildings/factory.ts`, `buildings/shopping-mall.ts`
  (one file each: spec + template + aliases) + registry entries. Farm =
  flat plains-coloured field patch (thin field pad + crop rows, no box);
  factory = industrial block + chimney; mall = wide town-hall-like block.
  Rotations honoured by the existing footprint/expand logic.
- **P1-APP-2 — ASSETS + grain/goods ledger + placement rules +
  economy-check.** `AssetSpec` gains `grain` (farm), `converts` (factory);
  `sells` now covers market fish and mall goods. `ledger.ts` adds
  `GOODS_PRICE = 6` and the grain/goods flows to `settleDay` (all new
  input fields optional → existing callers unchanged); `net` includes
  `goodsRevenue`. God: `mallSupply()`, `ledgerOf` passes grain/factory/mall
  facts, `advanceDay`/`status`/`catalogue`/`inspectById` copy for the new
  kinds, `findSpot` farm grass/flat preference. `economy-check.mts`
  extended with the phase-1 ledger table + a cumulative industry town.
- **P1-APP-3 — docs/workflow.** This doc + `WORK.md` chapter + update
  `docs/tasks/building-time-and-ledger.md` numbers (new buildDays, grain/goods
  rules, mall supply, ASSETS now in `buildings/*.ts`).

## Verification

- `npm run check` (typecheck + vitest + economy-check + no-autoplace-check)
  and `next build` green; existing phase-0 checks untouched and passing
  (defaults keep grain/goods at 0 for phase-0 fixtures).
- New vitest tests for `settleDay` grain/goods flows and the new building
  registry entries; economy-check phase-1 section (flows, rot, mall supply,
  quoted net = treasury delta, catalogue lists the new kinds).
- Manual smoke: `build farm at x y`, `build factory at x y`, `build mall at
  x y`, `what can I build?` lists the three kinds.

## Result (2026-12-18)

- **P1-APP-1** — `buildings/farm.ts` (9×9, flat field patch: thin pad + 5
  alternating crop rows, no box, `templateHeight ≤ 0.1`), `buildings/factory.ts`
  (5×5: works hall, chimney, loading door, roofs), `buildings/shopping-mall.ts`
  (7×3: wide hall, entrance tower, awning, roofs); registry entries appended
  after `car_park` (alias-priority order preserved).
- **P1-APP-2** — `AssetSpec` gains `grain` (farm 20) and `converts` (factory
  20); `sells` covers mall goods (60). `ledger.ts`: `GOODS_PRICE = 6`,
  optional inputs `grain/factories/grainPerFactory/malls/mallSells`, outputs
  `grainProduced/grainUsed/grainRotted/goodsProduced/goodsDemand/
  goodsCapacity/goodsSold/goodsRevenue/goodsRotted`, `net` includes
  `goodsRevenue`. God: `mallSupply()` (factory-only mirror of
  `marketSupply`), `ledgerOf` passes the industry facts, `advanceDay` /
  `status` / `catalogue` / `inspectById` industry copy (only when the town
  has industry kinds — pre-industry replies byte-identical), `findSpot`
  prefers grass + flat ground for farms. `economy-check.mts`: +8 ledger
  checks + 9 God checks on a cumulative `industryTown` (60 people, 58
  workers) — **45 checks passed**; vitest **43 passed**.
- **P1-APP-3** — this doc, WORK.md chapter, `docs/tasks/building-time-and-ledger.md`
  updated (buildDays table, industry tick, mall supply, balloons, ASSETS
  location).
- **Agent mirror diff (Fetch Agent session, P1-AGENT-1/2):** kinds/synonyms
  live in `buildings/farm.ts` (`grain farm`, `farm`), `buildings/factory.ts`
  (`factory`, `plant`), `buildings/shopping-mall.ts` (`shopping mall`,
  `mall`); ASSETS rows in those files; ledger rules in
  `src/lib/economy/ledger.ts`; footprints + farm grass/flat preference in
  `src/lib/economy/placement/spot-finder.ts`; mall supply in
  `src/lib/economy/people.ts`.

---

© 2026 Sadhbh Code, Imperfect Protocol, and contributors.

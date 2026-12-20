# refactor-r1-split-god — split the God (placement / people / commands)

Plan: `/Users/sadhbh/.opencode/plan/SYNDINERD_PRODUCTION_REFACTOR.md` §R1,
tracked in `SYNDINERD_MASTER.md`. Strangler pattern: behaviour must not
change; replies byte-identical; God serialization and the agent contract
stay byte-compatible. `npm run check` + `next build` green after every step
(stop-on-red).

## Goal

`God` (src/lib/economy/god.ts) is a ~1,700-line god-class holding 10
responsibilities. R1 splits it into explicit modules that operate on
explicit inputs (the plot = terrain + state + bitmaps + vertex heights),
leaving `God` a thin orchestrator that owns the instances and delegates.

## Target tree

```
src/lib/economy/
  state.ts        EconomyState / EconomySnapshot / PersonLedger / MarketSupply / MallSupply /
                  PendingProposal / GodResult (re-exported from god.ts for compat)
  god.ts          thin orchestrator: owns plot + modules, handle() dispatcher, read surface
  ledger.ts       settleDay (+ GOODS_PRICE) — already pure
  people.ts       People: isComplete/population/employed/committed/recomputePeople/
                  marketSupply/mallSupply/roadSquares/yardStores/count/has/completeCount
  commands/
    context.ts    CommandContext (explicit deps handed to handlers)
    parser.ts     normalize + findAsset (via registry)
    build.ts      buildFromText / placeAtCoords / placeAuto / placeClicked / placeAt + raiseBuilding
    found.ts      beginFound / foundAtCoords / foundCity
    advance.ts    advanceDay
    status.ts     status
    catalogue.ts  catalogue + nextGoal
    random-city.ts randomCity
    quote.ts      quoteFromText
  placement/
    plot.ts            Plot interface + stampFootprint/unstampFootprint
    vertex-heights.ts  VertexHeights (v* law, reset, replay, patch)
    plaza.ts           Plaza (frontPlazaTiles, layPlaza) + frontPlazaTilesOf
    road.ts            RoadPlanner (planRoad/connectRoad/connectRoadL/bfsRoad/layRoad/roadDist)
    spot-validator.ts  SpotValidator (spotInvalid) + placementContextFor
    spot-finder.ts     SpotFinder (findSpot/rotOrder)
    facing.ts          Facing (chooseFacing/facingFor) + facingRot/facingName/frontOffset
```

Note: the refactor doc lists `placement/water-rules.ts` (dockWaterBody /
servingDock) — R0-2 already moved those into `buildings/fishboat.ts` as
kind rules (`dockWaterBody`, `servingDock`, `rules.validate`, `rules.onPlaced`),
so no duplicate module is created.

## Steps

- **R1-1 placement/ extraction.** `placement/` modules as above; `Plot` is
  the explicit shared input (terrain, state, occ, plazaBits, bids,
  vheights). God owns `plot` + `vheights` + `plaza` + `road` + `validator`
  + `facing` + `finder`; `terrain` stays readable (`god.terrain`).
  `frontPlazaTiles` geometry joins `buildings/geometry.ts` (dims-taking,
  no registry import).
- **R1-2 people/economy extraction.** `people.ts` People class (people +
  supply maps + town counts + completeCount); `ledgerOf` stays on God as
  thin composition over `settleDay`.
- **R1-3 commands/ extraction.** `commands/` one handler per family, same
  replies verbatim (snapshot-tested: a command-script snapshot test in
  vitest pins replies before/after); `God.handle` becomes a small
  dispatcher; `inspectAt`/`inspectById`/`maps`/`snapshot` stay on God.

## Verification

- After each step: `npm run check` (typecheck + vitest + economy-check +
  no-autoplace-check) and `next build` green.
- Command replies byte-identical: add a vitest snapshot test that runs a
  scripted command list against a fixed-seed town and pins the replies
  before the commands/ extraction; it must pass unchanged after.
- Convex round-trip / agent contract untouched (no state shape change,
  no `/agent*` shape change).

## Result (2026-12-18)

`god.ts` 1,840 → 406 lines (from the pre-chapter size). Strangler steps,
each verified green (`npm run check` + `next build`):

- **R1-1 placement/** — `placement/plot.ts` (Plot interface + stamp/unstamp
  bitmaps), `placement/vertex-heights.ts` (VertexHeights: patch/minSquare/
  overwriteSquare(s)/reset/replay), `placement/plaza.ts` (Plaza +
  frontPlazaTilesOf), `placement/road.ts` (RoadPlanner: stripOf/planRoad/
  connectRoad/connectRoadL/bfsRoad/layRoad/roadDist/roadDistance),
  `placement/spot-validator.ts` (SpotValidator + placementContextFor),
  `placement/spot-finder.ts` (SpotFinder: findSpot/rotOrder),
  `placement/facing.ts` (Facing + facingRot/facingName + frontOffset
  re-export); `buildings/geometry.ts` gained `frontPlazaTiles(spot, rw, rh)`;
  `economy/state.ts` holds the state/result types (re-exported from god.ts);
  `hashableJitter` deduped to `world/rng.ts` `hash01`. No water-rules.ts —
  dockWaterBody/servingDock already live in `buildings/fishboat.ts` (R0-2).
- **R1-2 people/** — `economy/people.ts` People class: isComplete/
  population/employed/committed/recomputePeople/marketSupply/mallSupply/
  completeCount/roadSquares/yardStores/count/has. `ledgerOf` stays on God
  as thin composition; `God.population()/employed()` are thin delegates.
- **R1-3 commands/** — `commands/context.ts` (CommandContext: plot +
  modules + people + ledger), `format.ts` (say/fmt/describeSpot),
  `parser.ts` (normalize + findAsset via registry), `build.ts` (buildFromText/
  placeAtCoords/placeAuto/placeClicked + blockedReason + raiseBuilding),
  `found.ts` (beginFound/foundAtCoords/foundCity), `advance.ts`, `status.ts`
  (+ nextGoal), `catalogue.ts`, `random-city.ts`, `quote.ts`. `God.handle`
  is a small dispatcher; `God.placeAt` dispatches to foundCity/placeClicked;
  `snapshot/maps/inspectAt/inspectById/patchVertexHeights/facingFor/
  previewPlacement` stay on God.
- **Snapshot test** — `tests/commands-snapshot.test.ts` +
  `tests/fixtures/commands-snapshot.json`: a 17-command script (catalogue,
  quote, found select/coords, build coords/auto/select, advance, status,
  random town, fallback) + a click script (placeAt) run against seed 12345,
  replies byte-identical across the extraction. The economy-check's
  `status()` poke became `handle("status")` (same reply).
- Final verification: `npm run check` exit 0 (typecheck clean, 43 vitest
  tests, 45 economy checks, 15 no-autoplace checks); `next build` clean;
  no state shape change; `/agent*` shapes unchanged.

---

© 2026 Sadhbh Code, Imperfect Protocol, and contributors.

# refactor-r0-harness — R0 groundwork (test harness + buildings scaffold)

Plan: `/Users/sadhbh/.opencode/plan/SYNDINERD_PRODUCTION_REFACTOR.md` §R0,
tracked in `/Users/sadhbh/.opencode/plan/SYNDINERD_MASTER.md` chapter R0.
Hard rule: behaviour must not change; God state serialization and the agent
contract (`/agent`, `/agent/state`, `/agent/maps` + labels) stay
byte-compatible.

## Goal

1. **R0-1 — test harness.** Promote `app/.tmp-test/*` into `app/scripts/`
   (tsx/esbuild runner), delete `.tmp-test/`; add vitest for the pure modules
   (`ledger`, `buildings/registry`, and later `placement/*`); wire
   `npm run check` = tsc + vitest + economy-check. Baseline all green before
   moving anything.
2. **R0-2 — `buildings/` scaffold.** One file per building kind (spec +
   template + kind rules) under `app/src/buildings/`; move `AssetSpec` /
   `BuildingKind` / `Building` / `ASSETS` / `ALIASES` out of `god.ts` and
   `TEMPLATES` + `footprintOf` / `rotatedFootprint` / `templateHeight` out of
   `render/templates.ts` into the per-kind files. `templates.ts` becomes a
   re-export shim for one release; import sites update; the shim dies.
   Kind-specific rules (dock road-strip-on-dry-land; fishboat water body +
   berths) become small exported functions on their building files and
   `God.spotInvalid` calls them via the registry. Old import paths keep
   working via re-exports during migration.

## Current behaviour (pre-R0)

- `scripts/` holds `economy-check.mts` (run via `node --experimental-strip-types
  --loader ./scripts/alias-loader.mjs`, which fails on `TerrainField`'s
  constructor parameter property) and `alias-loader.mjs`.
- `.tmp-test/` holds `no-autoplace.ts` (offline God check, esbuild-bundled)
  and `convex-live.mjs` (headless-Chrome live smoke against localhost:3100).
- No unit-test infra; `npm run check` does not exist; vitest/tsx are not
  installed.
- `lib/economy/god.ts` (1,840 lines) owns `BuildingKind`, `AssetSpec`,
  `ASSETS`, `ALIASES`, `Building`, the economy state, and the God class.
- `render/templates.ts` (318 lines) owns `TEMPLATES` + the template types +
  `footprintOf`/`rotatedFootprint`/`templateHeight` + the GPU expander
  (`expandBuildings`).

## Expected result

### R0-1

- `scripts/no-autoplace-check.ts` (promoted from `.tmp-test/no-autoplace.ts`)
  and `scripts/convex-live.mjs` (promoted) exist; `.tmp-test/` is deleted.
- `vitest` + `tsx` devDependencies; `vitest.config.ts` resolves the `@/`
  alias; unit tests under `app/src/**/__tests__` or `app/tests/` cover
  `ledger` (`settleDay`) and `buildings/registry` (aliases/kinds/templates).
- `package.json` scripts:
  - `check` = `tsc --noEmit` + `vitest run` + `economy-check` (tsx runner).
  - `economy-check` = `tsx scripts/economy-check.mts`.
  - `no-autoplace-check` = `tsx scripts/no-autoplace-check.ts`.
- Baseline green: tsc, vitest, economy-check.

### R0-2

- `app/src/buildings/`:
  - `spec.ts` — `BuildingKind`, `AssetSpec`, `Building`, template types
    (`TemplateBox`, `TemplateWedge`, `BuildingTemplate`), placement context
    type for kind rules.
  - `town-hall.ts`, `house.ts`, `dock.ts`, `fishboat.ts`, `market.ts`,
    `church.ts`, `yard.ts`, `car-park.ts` — each exports its spec, template
    and kind-specific rules.
  - `registry.ts` — `BuildingRegistry`: kinds, `ASSETS`, `TEMPLATES`,
    `ALIASES`, `findAsset`, `footprintOf`, `rotatedFootprint`,
    `templateHeight`, `rulesFor`.
- `god.ts` re-exports `ASSETS`/`BuildingKind`/`AssetSpec`/`Building` (old
  import paths keep working); `render/templates.ts` re-exports the moved
  functions + `TEMPLATES` and keeps `expandBuildings` (render-side).
- Dock road-strip rule lives in `buildings/dock.ts` and is called by both
  `spotInvalid` and `findSpot`; fishboat water-body/berth rule lives in
  `buildings/fishboat.ts` and is called by `spotInvalid` / `newBuilding`.
- Behaviour byte-identical: tsc, next build, vitest, economy-check,
  no-autoplace-check all green; `economy-check` still 28 checks.

## Files

- `app/package.json`, `app/vitest.config.mts` (new), `app/scripts/*`,
  `app/src/buildings/*` (new), `app/src/lib/economy/god.ts`,
  `app/src/render/templates.ts`, import sites (components, convex, render,
  scripts).

## Result (2026-12-18)

- **R0-1** — `vitest` + `tsx` added to devDependencies. `.tmp-test/` deleted:
  `no-autoplace.ts` → `scripts/no-autoplace-check.ts` (tsx), `convex-live.mjs`
  → `scripts/convex-live.mjs`; `scripts/alias-loader.mjs` removed (tsx
  replaced the old `--experimental-strip-types` loader). `vitest.config.mts` aliases `@/` → `src/`,
  tests in `app/tests/*.test.ts`. `package.json`: `typecheck`, `test`,
  `economy-check` (tsx — also fixes the pre-existing
  `--experimental-strip-types` failure on `TerrainField`'s parameter
  property), `no-autoplace-check`, and `check` = typecheck + test +
  economy-check + no-autoplace-check.
  - `tests/ledger.test.ts` — 12 unit tests for `settleDay` + `commuteCostOf`.
  - `tests/buildings-registry.test.ts` — 18 tests for the registry + the
    extracted dock/fishboat kind rules (added with R0-2).
- **R0-2** — `app/src/buildings/`:
  - `spec.ts` (types `BuildingKind`/`AssetSpec`/`Building`/template types,
    `Spot`, `PlacementContext`, `KindRules`, `boxes`/`wedges` + palette),
    `geometry.ts` (`frontOffset`, `rotatedDims`, `roadStripTiles`),
    8 per-kind files (`town-hall.ts`, `house.ts`, `dock.ts`, `fishboat.ts`,
    `market.ts`, `church.ts`, `yard.ts`, `car-park.ts` — each spec + template
    + aliases, plus `rules` on dock/fishboat), `registry.ts` (`BUILDING_KINDS`,
    `ASSETS`, `TEMPLATES`, `ALIASES`, `rulesFor`, `findAsset`,
    `footprintOf`, `rotatedFootprint`, `templateHeight`).
  - `god.ts` (1840 → 1685 lines) imports from the registry and re-exports
    `ASSETS`, `FOUNDING_COST`, `AssetSpec`, `Building`, `BuildingKind` so
    old import paths keep working; `spotInvalid` calls
    `rulesFor(kind).validate` (dock road side, fishboat berths), `findSpot`
    calls the dock rule, `newBuilding` calls `rules.onPlaced` (boat dockId).
  - `render/templates.ts` (318 → 123 lines) keeps only the GPU expander
    (`expandBuildings`, `BuildingRef`, `writeInstance`); import sites
    (world-view, ground-clump, syndinerd-app) now import the moved symbols
    from `buildings/registry`/`buildings/spec`. No shim left (all import
    sites updated in the same step).
  - `god.ts` still imports no `render/` module (dependency direction kept).
- **Verification**: `npm run check` exit 0 — typecheck clean, 30 vitest
  tests, 28 economy checks, 15 no-autoplace checks; `next build` clean.
  Behaviour byte-identical (all checks green without changes).

---

© 2026 Sadhbh Code, Imperfect Protocol, and contributors.

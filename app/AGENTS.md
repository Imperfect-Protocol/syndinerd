# SyndiNERD app — agent notes

## Adding a building

**New building = one file in `src/buildings/` + one entry in `src/buildings/registry.ts`.**
Each kind file exports its `spec` (AssetSpec), `template` (BuildingTemplate),
`aliases` (command synonyms) and optional `rules` (KindRules: `onWater`,
`validate`, `onPlaced`). Never add rows to a central ASSETS/TEMPLATES table.
Registry order is alias-priority order (`findAsset` returns the first kind
whose synonym appears in the command text).

## Economy

- `src/lib/economy/god.ts` is a thin orchestrator: it owns the `Plot`
  (terrain + state + bitmaps + vertex heights), the placement modules
  (`economy/placement/`), `People` (`economy/people.ts`) and the command
  context; handlers live in `economy/commands/` (one file per family).
- `src/lib/economy/ledger.ts` (`settleDay`) is the one pure daily settlement
  (fish, grain/goods, welfare, leisure, tourism/repairs). New economy flows
  belong there, pinned by `scripts/economy-check.mts` and `tests/`.
- Command replies are pinned byte-for-byte by `tests/commands-snapshot.test.ts`
  (`tests/fixtures/commands-snapshot.json`). Regenerate the fixture only for
  intentional reply changes (new kinds/copy), never to hide a refactor diff.

## Checks

`npm run check` = typecheck + vitest + economy-check + no-autoplace-check.
`npm run build` = next build. Keep both green (stop-on-red).

<!-- BEGIN:convex-agent-rules -->

## This is NOT the Convex you know

<!-- prettier-ignore -->
This version of Convex may differ from your training data: APIs, conventions and
recommended components may all have changed. Before writing any Convex code,
read `node_modules/convex/docs/what-to-use-when.md` first, then the relevant
guide in `node_modules/convex/docs/`. They match the installed version.

`node_modules/convex/docs/index.md` lists every page.

`npx convex dev` adds this block back if it's removed, so commit it with your
work.

<!-- To turn this off, run npx convex ai-files disable. -->
<!-- END:convex-agent-rules -->

---

© 2026 Sadhbh Code, Imperfect Protocol, and contributors.

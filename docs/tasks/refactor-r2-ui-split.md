# refactor-r2-ui-split — split syndinerd-app.tsx + backend split

Plan: `/Users/sadhbh/.opencode/plan/SYNDINERD_PRODUCTION_REFACTOR.md` §R2,
tracked in `SYNDINERD_MASTER.md`. Strangler pattern: behaviour must not
change; `npm run check` + `next build` green.

## Goal

- **R2-1 split syndinerd-app.tsx** (502 lines): extract
  - `components/url-entry.tsx` — `readUrlCode`, `isValidCode`,
    `UrlCodeLoading`, `ConvexUrlResolver`.
  - `components/game.tsx` — `Game` + `placementPreview` + `WELCOME`; the
    `/show`, `/enable|/disable`, `centre`, `goto`, `cancel` interception
    moves to `lib/commands/ui-commands.ts` (`parseUiCommand` +
    `runUiCommand`, explicit world seam: city view handle + mirror god +
    terrain fetcher).
  - `components/syndinerd-app.tsx` — thin shell: `SyndinerdApp`
    (Convex vs local switch, slug greeting), `LocalGame`, `ConvexGame`
    (entry/url state).
  - Delete the duplicated dead slug helpers (`parsePlayerSlug`,
    `randomSeed`, `randomPassphrase`) from `syndinerd-app.tsx`;
    `[player]/page.tsx` uses only `lib/slug-entry.ts` (already).
- **R2-2 backend split**: `lib/backend/backend.ts` (Backend +
  PatchTerrain interfaces), `lib/backend/local-backend.ts`
  (`useLocalBackend`), `lib/backend/convex-backend.ts`
  (`useConvexBackend`); `lib/backend.ts` removed; import sites updated.
  Interface unchanged.

## Verification

- `npm run check` + `next build` green.
- Behaviour unchanged: same components/props, same UI commands and replies,
  same ?code= / demo / slug entry flows.

## Result (2026-12-18)

- **R2-1** — `components/syndinerd-app.tsx` 502 → 92 lines (thin shell:
  `SyndinerdApp`, `LocalGame`, `ConvexGame`); `components/game.tsx` (257:
  `Game`, `placementPreview`, `WELCOME`); `components/url-entry.tsx` (57:
  `readUrlCode`, `isValidCode`, `UrlCodeLoading`, `ConvexUrlResolver`);
  `lib/commands/ui-commands.ts` (96: `parseUiCommand` + `runUiCommand` for
  `/show`, `/enable|/disable`, `centre`, `goto`, `cancel`, explicit
  `UiCommandWorld` seam: city handle + mirror god + terrain fetch). Dead
  duplicated slug helpers (`parsePlayerSlug`, `randomSeed`,
  `randomPassphrase`) deleted from `syndinerd-app.tsx`; `[player]/page.tsx`
  uses only `lib/slug-entry.ts`. Dead duplicate `clientheightmap` branch in
  the heightmap re-sync effect removed.
- **R2-2** — `lib/backend.ts` (150 lines) split into `lib/backend/backend.ts`
  (Backend + PatchTerrain interfaces), `lib/backend/local-backend.ts`
  (`useLocalBackend`), `lib/backend/convex-backend.ts` (`useConvexBackend`);
  `lib/backend.ts` deleted; `Game` imports `Backend` from
  `@/lib/backend/backend`. Interface unchanged.
- Verified: `npm run check` exit 0 (typecheck clean, 52 vitest tests, 54
  economy checks, 15 no-autoplace checks); `next build` clean (all routes
  compile).

---

© 2026 Sadhbh Code, Imperfect Protocol, and contributors.

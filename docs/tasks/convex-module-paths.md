# convex-module-paths

## Goal

Fix Convex deploy rejecting hyphenated module paths under `convex/lib/`.

## Cause

Convex module path components may only contain alphanumeric characters,
underscores or periods. Files added in the overhaul
(`agent-door.ts`, `city-mutations.ts`, `city-queries.ts`, `http-support.ts`,
`maps-payload.ts`, `player-directory.ts`) contained hyphens, causing:

`InvalidConfig: Invalid module path 'lib/agent-door.js'`

## Expected result

- Rename the `convex/lib/` modules to snake_case and update imports.
- Refresh `convex/_generated/api.d.ts` via `npx convex dev --once`.
- Convex function push succeeds.

---

© 2026 Sadhbh Code, Imperfect Protocol, and contributors.

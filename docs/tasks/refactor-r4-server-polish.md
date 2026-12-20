# refactor-r4-server-polish — typed Convex + error envelope + docs

Plan: `/Users/sadhbh/.opencode/plan/SYNDINERD_PRODUCTION_REFACTOR.md` §R4,
tracked in `SYNDINERD_MASTER.md`. Behaviour must not change; the agent
contract stays compatible (the `error` strings the agent matches stay).

## Goal

- **R4-1 typed Convex + error envelope**
  - Remove `ctx: any` / `(q: any)` / `as any` casts from `convex/city.ts`
    and `convex/http.ts` — use the generated `QueryCtx` / `MutationCtx` /
    `ActionCtx` types (and inferred index builders).
  - Normalise the `/agent*` error envelope to
    `{ ok: false, error, message }` — keeping the existing `error` strings
    (`unauthorized`, `unknown code`, `code and command are required`,
    `code is required`) so the Fetch agent's matching stays byte-compatible;
    add a human `message`. Success shapes unchanged.
- **R4-2 docs + README**
  - Update `app/README.md` to the new tree (`buildings/`, `economy/` split,
    `render/clumps/`, `lib/backend/`, `lib/commands/`, `tests/`).
  - `AGENTS.md` note: "new building = one file in `buildings/` + registry
    entry" (Nexus phases follow this from Phase 1 on).

## Verification

- `npm run check` + `next build` green; `convex codegen`/deploy bundle
  compiles (Convex functions typecheck via tsc).
- `/agent*` success shapes unchanged; error responses still carry the same
  `error` strings plus `ok: false` + `message`.

## Result (2026-12-18)

- **R4-1** — `convex/city.ts`: helpers typed with `QueryCtx`/`MutationCtx`
  (`cityFor`, `bumpWorld`), all handlers un-annotated (args inferred from
  the validators), `(q: any)` index builders inferred, `ctx.db.get` typed
  (`if (player) bumpWorld(ctx, player.seed, ...)`), dead `patchHeights`
  import removed. `convex/http.ts`: `httpAction(async (ctx, req) => …)`
  typed (`ActionCtx`, `Request`), `httpRouter()` un-cast, `agentIdentity`
  reads the typed `city?.state`, `agentMaps` guards a missing ledger.
  Error envelope helper `fail(error, message, status)` →
  `{ ok: false, error, message }` on all `/agent*` errors (`unauthorized`,
  `unknown code`, `code and command are required`, `code is required` —
  the `error` strings the Fetch agent matches are unchanged); success
  shapes untouched. `/pair`, `/command`, `/state` (legacy) untouched.
- **R4-2** — `app/README.md` updated to the new tree (buildings/ per-kind
  files, economy/ placement/people/commands split, render/clumps +
  view-model, lib/backend, lib/commands, tests/scripts, ledger phases,
  checks); `app/AGENTS.md` gained the "new building = one file in
  `src/buildings/` + registry entry" note + economy/checks notes (kept the
  Convex rules block).
- Verified: `npm run check` exit 0 (typecheck clean, 67 vitest, 74 economy,
  15 no-autoplace); `next build` clean. Live `/agent*` check awaits the
  next Convex deploy.

---

© 2026 Sadhbh Code, Imperfect Protocol, and contributors.

# refactor-r3-render-cleanup — shared WGSL, view-model, overlay policy, legacy god-server

Plan: `/Users/sadhbh/.opencode/plan/SYNDINERD_PRODUCTION_REFACTOR.md` §R3,
tracked in `SYNDINERD_MASTER.md`. Behaviour must not change; `npm run check`
+ `next build` green after each step.

## Goal

- **R3-1 shared WGSL + clamps** — `render/clumps/rot2.wgsl.ts` shared by
  the box and wedge clumps (the `rot2` WGSL snippet is currently duplicated
  in both); kill the dead `drawPick`/pick pipelines in both clumps (hover
  picking is CPU-side index-map ray casting); unify the instance cap
  constants between `render/templates.ts` and the clumps. Move the four
  clumps into `render/clumps/`.
- **R3-2 decouple game policy from renderer** — extract claim-window /
  camera-command / zoom / pan policy from `world-view.ts` into
  `render/view-model.ts` (`ViewModel`); parameterise `ground-clump`'s
  overlay policy (city/grid lifts, max city tiles) instead of hardcoding.
- **R3-3 retire/decide legacy god-server** — decide the fate of
  `lib/economy/god-server.ts` + Next `/api/god/*` routes. `/api/god` is the
  Nebius LLM re-voicing route the UI calls; `/api/god/agent` and
  `/api/god/state` are the old local-mode agent bridge superseded by the
  Convex `/agent*` door. Remove the legacy agent/state routes + the
  serverGod singleton; keep `/api/god` (stateless re-voicing).

## Verification

- `npm run check` + `next build` green; UI flows unchanged (claim window,
  centre/goto, zoom/pan, debug maps, placement preview).

## Result (2026-12-18)

- **R3-1** — `render/clumps/rot2.wgsl.ts` exports `ROT2_WGSL` (the shared
  `rot2` quarter-turn), imported by `clumps/box-clump.ts` and
  `clumps/wedge-clump.ts`; all four clumps moved into `render/clumps/`
  (`box-clump`, `wedge-clump`, `ground-clump`, `highlight-clump`); dead
  GPU picking removed from box/wedge clumps (`drawPick`, `pickPipeline`,
  `boxPickFs`/`wedgePickFs`, the `pick` fragment field — hover picking is
  the CPU index-map ray test); instance caps unified: `MAX_BOX_INSTANCES` /
  `MAX_WEDGE_INSTANCES` exported from `render/templates.ts` and imported by
  the clumps.
- **R3-2** — new `render/view-model.ts` (`ViewModel`: `zoomBy`, `panDelta`,
  `claimOrigin`, `viewOrigin`, `centreTarget`, `HALF_EXTENT`/`MIN_ZOOM`/
  `MAX_ZOOM`); `world-view.ts` delegates claim-window/camera/zoom/pan policy
  to it (no `this.zoom`, no `GROUND_RADIUS` math inline); `ground-clump.ts`
  overlay policy parameterised: `OverlayPolicy` (`cityLift`, `gridLift`,
  `maxCityTiles`) + `DEFAULT_OVERLAY_POLICY`, WGSL built by `groundWgsl(policy)`,
  constructor accepts a custom policy (defaults identical: 0.03 / 0.08 /
  2304).
- **R3-3** — decided: the Convex `/agent*` door is the live agent path.
  Removed the legacy local-mode agent bridge — `app/src/app/api/god/agent/route.ts`,
  `app/src/app/api/god/state/route.ts` and `src/lib/economy/god-server.ts`
  (serverGod singleton / persistGod / agentAuthorised). Kept `POST /api/god`
  (stateless Nebius re-voicing of the deterministic fact, used by the UI).
- Verified: `npm run check` exit 0 (typecheck clean, 59 vitest, 64 economy,
  15 no-autoplace); `next build` clean — routes: `/`, `/[player]`,
  `/api/god`.

---

© 2026 Sadhbh Code, Imperfect Protocol, and contributors.

# nexus-phase-2-services — civic services & welfare population cap

Plan: `/Users/sadhbh/.opencode/plan/NEXUS_BUILDATHLON_PHASES.md` §Phase 2,
tracked in `SYNDINERD_MASTER.md`. Cumulative: phase 2 = all phase-0/1 kinds
plus the four civic services; nothing from later phases.

## Buildings

| kind | size | cost | upkeep | buildDays | requires | people | peoplePer | contribution |
|---|---|---|---|---|---|---|---|---|
| dentist | 2×2 | 400 | 2 | 2 | town_hall | 2 | 12 | welfare +1 |
| hospital | 7×3 | 2,000 | 8 | 8 | town_hall | 8 | 20 | welfare +2 |
| fire_services | 4×2 | 600 | 3 | 3 | town_hall | 3 | 15 | welfare +1 |
| police | 2×2 | 500 | 3 | 3 | town_hall | 3 | 15 | welfare +1 |

Synonyms: dentist — `dentist`, `dental`; hospital — `hospital`, `clinic`;
fire_services — `fire station`, `fire services`, `fire brigade`; police —
`police station`, `police`. All land + road frontage (no water rules).

## Welfare rule

- Each **completed** service adds its `welfare` points (`AssetSpec.welfare`).
- Population capacity multiplier = `min(2, 1 + welfare / 20)` (i.e. +5% per
  welfare point, capped at 2× base).
- Housing capacity = base `provides` (town hall 4, house 8) × multiplier:
  town total `population = floor(totalProvides × multiplier)`; per-home
  capacities (used by `recomputePeople` for the settler ledger) are
  `floor(provides × multiplier)` each plus the integer remainder given to
  the homes with the largest fractional share (ties by home id), so they
  sum to `population`.
- Demand (fish/goods) follows the larger population automatically;
  employment still ≤ population (`blockedReason` gates on `population()`).
- Welfare services are employment sinks otherwise.

## Tasks

- **P2-APP-1 — templates & visuals.** `buildings/dentist.ts` (2×2 small
  civic box, teal roof), `buildings/hospital.ts` (7×3 white block, grey
  roof, red cross accent), `buildings/fire-services.ts` (4×2 white/red
  station with red garage door), `buildings/police.ts` (2×2 box, dark blue
  roof); registry entries appended.
- **P2-APP-2 — ASSETS + welfare economy.** `AssetSpec.welfare`; `People`
  gains `welfare()`, `capacityMultiplier()`, `homeCapacities()`, scaled
  `population()` and `recomputePeople()` vacant capacities; balloons
  (`welfare +N`, homes show scaled capacity), status welfare sentence,
  catalogue line; `economy-check.mts` gains a cumulative `servicesTown`
  fixture (industry town + 4 services: 75 people, 74 workers) + welfare
  checks.
- **P2-APP-3 — docs/workflow.** This doc + WORK.md chapter + update
  `docs/tasks/building-time-and-ledger.md`.

## Verification

- `npm run check` (typecheck + vitest + economy-check + no-autoplace-check)
  + `next build` green; phase-0/1 checks untouched and passing.
- New vitest tests for the services' specs/templates + welfare math;
  economy-check phase-2 section (welfare multiplier/cap, completion gating,
  quoted net = delta, balloons, catalogue, coords builds, peoplePer gate).
- Manual smoke: `build dentist at x y` / `hospital` / `fire services` /
  `police`; `what can I build?` lists them; status shows welfare.

## Result (2026-12-18)

- **P2-APP-1** — `buildings/dentist.ts` (2×2 box, teal roof),
  `buildings/hospital.ts` (7×3 white ward block, grey roof, red cross of two
  roof boxes), `buildings/fire-services.ts` (4×2 white station, red roof +
  garage door), `buildings/police.ts` (2×2 grey box, navy roof); registry
  entries appended after `shopping_mall` (alias order preserved).
- **P2-APP-2** — `AssetSpec.welfare`; `People.welfare()` (complete services
  only), `capacityMultiplier()` (`min(2, 1 + welfare / 20)`),
  `homeCapacities()` (per-home `floor(provides × multiplier)` + remainder to
  the largest fractional shares, ties by home id — sums to
  `population = floor(totalProvides × multiplier)`), `recomputePeople` uses
  the scaled capacities; `God.welfare()` read surface; balloons show
  `welfare +N` and homes show their scaled capacity (`houses n/10 settlers`);
  status adds `Welfare +N — the homes hold X% of their base capacity.` only
  when welfare > 0; catalogue adds the welfare line + lists the 4 services.
  `economy-check.mts`: +9 checks on a cumulative `servicesTown` (industry
  town + 4 services: welfare 5 → 75 settlers, 74 workers) — **54 checks**.
  `tests/welfare.test.ts`: 7 unit tests (base, +1 floored/remainder, rising
  service, welfare 5 → 25, 2× cap, capacity-bound recompute, balloons);
  registry tests cover the 4 new kinds. Command snapshot fixture regenerated
  (catalogue + random-town replies gained the new kinds/welfare line).
- **P2-APP-3** — this doc, WORK.md chapter, `docs/tasks/building-time-and-ledger.md`
  updated (buildDays table, welfare rule).
- **Agent mirror diff (Fetch Agent session, P2-AGENT-1/2):** kinds/synonyms
  in `buildings/{dentist,hospital,fire-services,police}.ts` + registry
  ALIASES; ASSETS rows in those files (welfare 1/2/1/1); welfare rule in
  `src/lib/economy/people.ts` (`welfare`, `capacityMultiplier`,
  `homeCapacities`, `population`); placement generic (land + road frontage,
  no kind rules); footprints 2×2 / 7×3 / 4×2 / 2×2 in the templates.

---

© 2026 Sadhbh Code, Imperfect Protocol, and contributors.

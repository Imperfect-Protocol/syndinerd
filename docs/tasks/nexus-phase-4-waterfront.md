# nexus-phase-4-waterfront — waterfront & motoring

Plan: `/Users/sadhbh/.opencode/plan/NEXUS_BUILDATHLON_PHASES.md` §Phase 4,
tracked in `SYNDINERD_MASTER.md`. Final Nexus phase: cumulative — all
phase-0/1/2/3 kinds plus tourist_ship and car_mechanic.

## Buildings

| kind | size | cost | upkeep | buildDays | requires | people | peoplePer | contribution |
|---|---|---|---|---|---|---|---|---|
| tourist_ship | 1×2 | 1,800 | 6 | 4 | dock | 2 | — | tourism: 20 credits/day when complete |
| car_mechanic | 2×2 | 700 | 3 | 3 | car_park | 2 | 12 | 15 credits/day while any car park is complete |

Rules:
- `tourist_ship`: "twice as long as boat" — 1×2 footprint on water (rotation
  matters); same water-body / dock-service rules as fishboat (within 5 tiles
  of a dock on the same water body); berths: ≤2 tourist ships per dock
  (independent of fishboat's 4). Crew walks to its dock (dockId).
- `car_mechanic`: land + road frontage; requires a placed car_park; earns
  15 credits/day per complete mechanic **while any complete car park
  stands** (a rising car park pays nothing yet).
- Synonyms: tourist_ship — `tourist ship`, `small tourist ship`, `pleasure
  boat`; car_mechanic — `car mechanic`, `garage`, `mechanic`. Registry
  alias priority: `tourist_ship` precedes `fishboat` so `pleasure boat`
  resolves to the tourist ship while bare `boat` stays the fishing boat.
- Ledger: `tourismRevenue = touristShips × tourismRate` (20/day each);
  `mechanicRevenue = hasCompleteCarPark ? carMechanics × mechanicRate : 0`
  (15/day each); `net` includes both. No new resource.

## Tasks

- **P4-APP-1 — templates & visuals.** `buildings/tourist-ship.ts` (1×2 long
  boat: blue hull, white cabin, funnel, roof), `buildings/car-mechanic.ts`
  (2×2 garage box: grey walls, dark garage door, roof); registry entries.
- **P4-APP-2 — ASSETS + tourism/mechanic economy + berth rules +
  economy-check.** `AssetSpec.tourism` (20) / `repairs` (15); shared
  `buildings/berths.ts` (`dockWaterBody`, `berthAtDock(ctx, x, y, kind,
  berthsPerDock)`) used by fishboat (4) and tourist_ship (2);
  tourist-ship kind rules `onWater` + validate/onPlaced; ledger
  `tourismRevenue`/`mechanicRevenue`; God copy (advance/status/catalogue/
  balloons); `recomputePeople` walks any `dockId` job's crew to its dock;
  `economy-check.mts` extended with a cumulative `waterfrontTown` fixture
  and tourism/berth/mechanic checks.
- **P4-APP-3 — docs/workflow.** This doc + WORK.md chapter + update
  `docs/tasks/building-time-and-ledger.md`.

## Verification

- `npm run check` + `next build` green; phase-0/1/2/3 checks untouched.
- New vitest tests for the 2 kinds + berth helpers + leisure-style ledger
  checks; economy-check phase-4 section (tourism/mechanic revenue,
  car-park-complete gating, 2-per-dock berth cap, quoted net = delta,
  balloons, catalogue, coords builds).
- Manual smoke: `build tourist ship at x y` (on water by the dock),
  `build car mechanic at x y`; catalogue lists both.

## Result (2026-12-18)

- **P4-APP-1** — `buildings/tourist-ship.ts` (1×2 long boat: blue hull,
  white cabin, funnel, roof), `buildings/car-mechanic.ts` (2×2 garage:
  grey walls, dark garage door, roof); registry entries — `tourist_ship`
  placed **before** `fishboat` in alias-priority order (so `pleasure boat`
  resolves to the tourist ship while bare `boat` stays the fishing boat),
  `car_mechanic` appended last.
- **P4-APP-2** — `buildings/berths.ts` shared (`dockWaterBody`,
  `berthAtDock(ctx, x, y, kind, berthsPerDock)`); fishboat uses 4 berths,
  tourist_ship 2 (independent counters); `tourist_ship` rules: `onWater`,
  `validate` (berth message "No dock serves this water — tourist ships
  moor within 5 tiles of a dock on the same water, 2 ships to a dock."),
  `onPlaced` sets `dockId`; `car_mechanic` requires `car_park` (placed),
  generic land placement. `AssetSpec.tourism` (20) / `repairs` (15);
  `ledger.ts` adds `tourismRevenue = touristShips × tourismRate` and
  `mechanicRevenue = hasCompleteCarPark ? carMechanics × mechanicRate : 0`
  to `settleDay` + `net`; God passes the counts + car-park-complete flag;
  advance/status/catalogue/balloons copy (only when the kinds exist);
  `recomputePeople` walks any `dockId` job's crew to its dock.
  `economy-check.mts`: +1 ledger + 9 God checks on a cumulative
  `waterfrontTown` (leisure town + opened shore + 2 tourist ships + car
  park + car mechanic: 98 settlers, 98 workers, tourism 40 + repairs 15)
  → **74 checks**; vitest **67 tests** (registry specs + berth rules +
  ledger cases); snapshot fixture regenerated for the new kinds/copy.
- **P4-APP-3** — this doc, WORK.md chapter, `docs/tasks/building-time-and-ledger.md`
  updated (buildDays table, waterfront rule, balloons).
- **Agent mirror diff (Fetch Agent session, P4-AGENT-1/2):** synonyms in
  `buildings/tourist-ship.ts` (`tourist ship`, `small tourist ship`,
  `pleasure boat`) and `buildings/car-mechanic.ts` (`car mechanic`,
  `garage`, `mechanic`) + registry ALIASES (tourist_ship before fishboat);
  ASSETS rows in those files (tourist_ship 1,800/6/4d/dock/people 2/no
  peoplePer/tourism 20; car_mechanic 700/3/3d/car_park/people 2/peoplePer
  12/repairs 15); berth rule in `buildings/berths.ts` (2 per dock for
  tourist ships); revenue in `src/lib/economy/ledger.ts`; footprints 1×2
  (rotation matters) / 2×2.

---

© 2026 Sadhbh Code, Imperfect Protocol, and contributors.

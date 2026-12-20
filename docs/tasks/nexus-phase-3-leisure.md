# nexus-phase-3-leisure — leisure & culture

Plan: `/Users/sadhbh/.opencode/plan/NEXUS_BUILDATHLON_PHASES.md` §Phase 3,
tracked in `SYNDINERD_MASTER.md`. Cumulative: phase 3 = all phase-0/1/2
kinds plus park, cinema and stadium; nothing from later phases.

## Buildings

| kind | size | cost | upkeep | buildDays | requires | people | peoplePer | contribution |
|---|---|---|---|---|---|---|---|---|
| park | 3×3 | 300 | 1 | 2 | town_hall | 0 | 24 | welfare +1 (flat green patch, terrain-hugging) |
| cinema | 3×2 | 900 | 4 | 4 | town_hall | 5 | 20 | leisure: 3 credits × min(population/4, 30) per day |
| stadium | 7×7 | 5,000 | 12 | 14 | town_hall | 12 | 60 | leisure: population/4 credits/day |

- Leisure revenue is population-scaled (settlers spend on culture); no new
  resource. Units: `leisureUnits = floor(population / 4)`; a complete cinema
  earns `leisure × min(leisureUnits, leisureCap)` (3 × min(units, 30)); a
  complete stadium earns `leisure × leisureUnits` (1 × units). Park adds
  welfare only (feeds the phase-2 population cap).
- All land + road frontage (no water rules).
- Synonyms: park — `park`; cinema — `cinema`, `movie theatre`, `movie
  theater`; stadium — `stadium`, `arena`. (`car_park` precedes `park` in
  alias order so "car park" still resolves to the car park.)

## Tasks

- **P3-APP-1 — templates & visuals.** `buildings/park.ts` (3×3 flat green
  patch, terrain-hugging: thin pad + low bushes, no box),
  `buildings/cinema.ts` (3×2 hall + golden marquee + roof),
  `buildings/stadium.ts` (7×7 landmark: four stands, central pitch, roof
  slabs, floodlights); registry entries appended.
- **P3-APP-2 — ASSETS + leisure economy.** `AssetSpec.leisure` (3 / 1) +
  `leisureCap` (cinema 30); `ledger.ts` adds `leisureUnits` and
  `leisureRevenue` to `settleDay` (`net` includes it); God passes the
  complete cinema/stadium counts; advanceDay/status/catalogue/balloons
  leisure copy (only when cinema/stadium exist); `economy-check.mts`
  extended with a cumulative `leisureTown` fixture (services town + park +
  cinema + stadium) and leisure checks.
- **P3-APP-3 — docs/workflow.** This doc + WORK.md chapter + update
  `docs/tasks/building-time-and-ledger.md`.

## Verification

- `npm run check` + `next build` green; phase-0/1/2 checks untouched.
- New vitest tests for the 3 kinds + leisure ledger math; economy-check
  phase-3 section (cinema cap at 30 units, stadium units, net = delta,
  balloons, catalogue, coords builds, park welfare).
- Manual smoke: `build park at x y`, `cinema`, `stadium`; catalogue lists
  them; status shows leisure revenue.

## Result (2026-12-18)

- **P3-APP-1** — `buildings/park.ts` (3×3 flat green patch: thin lawn pad +
  low bushes, no box, `templateHeight ≤ 0.3`), `buildings/cinema.ts` (3×2
  picture house + golden marquee + roof), `buildings/stadium.ts` (7×7
  landmark: four stands, pitch, four floodlight posts, roof slabs); registry
  entries appended after `police` (alias order preserved — `car_park`
  precedes `park` so "car park" still wins).
- **P3-APP-2** — `AssetSpec.leisure` (cinema 3, stadium 1) + `leisureCap`
  (cinema 30); `ledger.ts`: `leisureUnits = floor(population/4)`,
  `leisureRevenue = cinemas × rate × min(units, cap) + stadiums × rate ×
  units`, `net` includes it. God passes the complete venue counts; advance
  reports `The cinemas and stadiums took N credits in leisure spending (U
  units of 4 settlers).` (or "No leisure spending today…" while rising);
  status adds the leisure line; catalogue adds the leisure rule + lists
  Park/Cinema/Stadium; balloons show `leisure: 3 credits/day per 4 settlers
  (cap 30 units)` / `leisure: 1 credit/day per 4 settlers`; park gets
  `welfare +1` from the generic welfare balloon line.
  `economy-check.mts`: +2 ledger + 8 God checks on a cumulative
  `leisureTown` (services town + 2 houses + stadium + cinema + park:
  welfare 6 → 98 settlers, 91 workers, 24 units → 96/day) — **64 checks**;
  vitest leisure ledger cases + registry specs → **59 tests**; snapshot
  fixture regenerated for the new kinds/leisure copy.
- **P3-APP-3** — this doc, WORK.md chapter, `docs/tasks/building-time-and-ledger.md`
  updated (buildDays table, leisure rule, balloons).
- **Agent mirror diff (Fetch Agent session, P3-AGENT-1/2):** synonyms in
  `buildings/park.ts` (`park`), `buildings/cinema.ts` (`cinema`, `movie
  theatre`, `movie theater`), `buildings/stadium.ts` (`stadium`, `arena`) +
  registry ALIASES; ASSETS rows in those files (park: 300/1/2d/peoplePer 24/
  welfare 1, no people; cinema: 900/4/4d/5 people/20/leisure 3/cap 30;
  stadium: 5,000/12/14d/12 people/60/leisure 1); leisure math in
  `src/lib/economy/ledger.ts`; placement generic (land + road frontage, no
  kind rules); footprints 3×3 / 3×2 / 7×7.

---

© 2026 Sadhbh Code, Imperfect Protocol, and contributors.

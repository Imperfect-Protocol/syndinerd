# Economy rebalance: a town that can afford to exist

- **Who:** Big Pickle (opencode)
- **Details:** implements `/Users/sadhbh/.opencode/plan/ECONOMY.md` — the
  design document that recomputes the economy around a **40-square average
  commute**, so the reference town (Town Hall, 4 private houses, a dock, a
  yard, a market, 3 fishing boats) is buildable and comfortably profitable.

## Goal

The old economy lost about **2,400 credits a day** at a 40-square mean
commute and was unprofitable at *every* population, even with zero
commutes: revenue was capped at `1 credit × floor(population / 2)` while
upkeep, roads, haulage and commutes were charged in full. Transport was
priced per square (`2 × commute` plus a credit a road square), so it grew
quadratically with town spread.

The expected result: the plan's ledger nets about **+57/day** when all 28
workers walk 40 squares (a real layout lets some commutes fall under the
40-square threshold, so the harness's fixture nets +69); the town still
profits at 70 squares, goes negative when badly laid out or badly
supplied, and survives its own build-out with the treasury above
**2,000 credits**.

## The new constants

| constant | before | now | why |
|---|---:|---:|---|
| `STARTING_CREDITS` | 10,000 | **12,000** | reference town costs 9,500 |
| `ASSETS.town_hall.cost` | 2,000 | **1,000** | matches `FOUNDING_COST` |
| `FISH_PRICE` | 1 | **4** | 4 credits per settler per day |
| `DEMAND_DAYS` | 2 | **1** | demand = population |
| `ASSETS.market.sells` | 12 | **40** | one market keeps ~40 people |
| `ASSETS.market.peoplePer` | 120 | **30** | 2nd market allowed at 44 people |
| `ASSETS.market.buildDays` | 14 | **5** | the revenue switch is not a 14-day dead zone |
| `ASSETS.church.buildDays` | 20 | **12** | same pacing argument |
| road maintenance | 1 / square | **1 per 10 squares** | `ceil(squares / 10)` |
| haulage | 1 / square | **1 per 5 squares** | `ceil((dock + yard) / 5)` |
| commutes | 2 / square | **1 per 20 squares beyond a free 20** | `floor(max(0, d − 20) / 20)` |

Upkeep, all other costs and build times, `provides`, `people`, boat
`catch` (24), yard `stores` (50), and the dock/boat/yard/church/car-park
`peoplePer` gates are unchanged, so the reference town's upkeep stays 40.

## The pure ledger

New `src/lib/economy/ledger.ts` owns the arithmetic:

```ts
commuteCostOf(commute)     // floor(max(0, d − 20) / 20)
settleDay(input): Ledger   // integer credits only
```

`settleDay` takes the population, the per-person commute ledger, road
squares, the supplied markets' dock/yard distances, the fish available,
upkeep, market capacity and yard storage, and returns demand, capacity,
sold, revenue, upkeep, road/haul/commute costs, transport, net, stored,
rotted and the fish left. `advanceDay` builds that input once, applies
`fishAfter` and `net`, and writes its reply from the same object;
`status` reads the same function. The old inline arithmetic is gone, so
"the quoted Net equals the treasury delta" is structural.

## Copy

- The WELCOME line adds the economy in one line: a settler buys a fish a
  day for 4 credits, a supplied market sells up to 40 a day.
- The catalogue adds the prices and the three transport rates.
- The hover balloon's per-building commute cost now uses
  `commuteCostOf` (it used `2 × commute`).
- `status` quotes road/haulage/commute credits and the market capacity
  from the ledger.

Numbers in the copy derive from `ASSETS` and the ledger constants rather
than repeated literals.

## Verification

`app/scripts/economy-check.mts` is a pure harness (no browser, no GPU). It
resolves the app's `@/` alias through `app/scripts/alias-loader.mjs` and
runs on Node 22's TypeScript transform:

```bash
cd imperfect-labs/syndinerd/app
node --experimental-transform-types --no-warnings \
  --loader ./scripts/alias-loader.mjs scripts/economy-check.mts
```

It checks:

1. the §6 ledger table exactly (revenue 144, transport 47, net +57);
2. the §7 sensitivity sweep (8/40/65/82-square layouts → +94/+57/+11/−29,
   within ±2);
3. the commute scale (8/20/40/60/80 → 0/0/1/2/3 credits) and that a
   70-square town still profits while a compact one nets +85 or more;
4. every §9 failure row is negative;
5. no NaN on empty inputs, and market capacity keeps up with every
   reachable population up to 132;
6. a real `God` reference town — flat fixture ground, a 90-square
   L-shaped street (the 43-square main street, a 25-square arm, a
   23-square dead-end spur), homes facing the arm and work at the street's
   west end — 30 days of `advance day`:
   - 28 workers, mean commute inside 35–45 squares, 90 road squares;
   - net +69/day (inside the harness's +45…+70 band);
   - quoted Net equals the treasury delta on every tick;
   - fish never exceeds the yard's 50;
   - the sum of the hover balloons' commute costs equals the ledger's;
   - `status` and the catalogue quote the new rates;
7. the §8 build-out replay — market placed on day 6, all other works
   earlier, treasury 2,500 — market opens day 11, treasury low point
   above 2,000, and the town pays its way afterwards;
8. the market gate — a second market refused at 36 people and accepted
   at 44.

Last run: **28 checks passed**; `tsc --noEmit` clean.

### Notes and deviations from the plan

- **Yard carry-over.** The plan's §6 table assumed a market day's fish was
  only the day's catch. In the code the yards' stock carries over, so the
  steady reference town adds 72 landed fish to a full yard: it sells 36,
  keeps 50 and rots 36. Net is unchanged; the harness asserts the yard
  cap rather than the plan's `36` stored figure.
- **Capacity vs population.** The plan's acceptance asks for
  `sells × markets(pop) ≥ population` for *every* population. Housing
  quantises population to `4 + 8k` (the hall provides 4, each house 8),
  and at those populations the 40-fish market always covers demand; the
  harness checks the reachable populations. A literal population of 41
  cannot occur.
- **The 40-square town is a fixture.** The plan sketched building the
  reference town through `handle`/`placeAt`; the harness instead seats the
  same buildings and roads on flat ground and exercises `advance day`
  end to end. Placement was untouched by this task, and the fixture makes
  the commute and road counts exact instead of terrain-dependent.

## Risks

- **Saved cities** (`SYNDINERD_STATE_PATH`, `god-server.ts`) keep their
  schema but change meaning: old credits and fish are worth the new
  prices. A saved town may be instantly richer or poorer; no migration.
- **Difficulty dial.** The single knob is `FISH_PRICE`: 3 gives about
  +21/day at the reference layout, 5 about +93/day.
- **48×48 window.** A 40-square mean commute is near the top of what the
  founding window produces; growth past ~132 people is the follow-up task
  (a larger claim window), not an economy problem.

---

© 2026 Sadhbh Code, Imperfect Protocol, and contributors.

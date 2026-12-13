# Building time, the settler ledger and the fish economy

- **Who:** ASI:One (ASI:Work session, 2026-12-13)
- **Status:** Done
- **Details:** implements the user's spec of 2026-12-13 ("time dependency of
  things", transport costs, per-person job ledger, market supply competition,
  the fish economy, and the hover balloon).

## Construction time

Every asset has `buildDays` (`ASSETS` in `src/lib/economy/god.ts`):

| work | days | | work | days |
|---|---|---|---|---|
| Town Hall | 7 | | Yard | 5 |
| Church | 12 | | Market | 5 |
| House | 2 | | Car Park | 2 (assumed — not in the user's list) |
| Dock | 1 | | Fishing Boat | 3 |

- A work functions only once complete: `isComplete(b)` is
  `day >= placedDay + buildDays`. Until then it houses nobody, employs
  nobody, sells nothing — and renders as a **building site**: a concrete
  pad and a few small boxes that grow with progress
  (`expandBuildings` in `src/render/templates.ts`, driven by
  `complete`/`progress` on the snapshot's buildings).
- Roads and the concrete plaza are laid the day the order is given.
- `population()` counts complete providers only; `employed()` counts
  complete employers only; `committed()` counts **all** employers — a
  rising church reserves its eight jobs the day it is placed, so the
  town can never drift into over-employment when it completes.
  `blockedReason` gates on `committed()`.

## The settler ledger

`state.people: PersonLedger[]` — `{ home, job, commute }` per housed
settler, rebuilt by `recomputePeople()` on every snapshot and tick.
Works fill jobs in placement order from homes in placement order;
`commute` is the **road distance** (BFS over ROAD tiles between the two
buildings' road strips — `roadDistance`), falling back to the Chebyshev
distance when the network does not connect them. A boat's crew walks to
its dock.

## Daily tick (`advanceDay`)

- completions are reported ("Finished: the Market.");
- the arithmetic is `settleDay()` in `src/lib/economy/ledger.ts` — one pure
  function that `advanceDay`, `status` and the acceptance harness all read,
  so the quoted net is the treasury delta;
- **road maintenance**: 1 credit per 10 road squares (`ceil(squares / 10)`);
- **haulage**: 1 credit per 5 squares of each supplied market's
  dock→market and yard→market route (`ceil(distances / 5)`);
- **commutes**: the first 20 squares are free, then 1 credit per further
  20 squares per worker (`floor(max(0, commute − 20) / 20)`);
- **fish**: complete boats land `catch` (24) fish each; demand is
  `floor(population / DEMAND_DAYS)` = one fish per settler a day at
  `FISH_PRICE` (4 credits); a supplied market sells up to `sells` (40)
  fish a day; the surplus waits in the yards (`stores`, 50 each) and
  what does not fit rots.

## Market supply competition

`marketSupply()`: each complete market (in placement order) claims the
nearest complete dock and the nearest complete yard by road distance;
each dock and yard serves exactly one market. A market without either
connection is **UNSUPPLIED** — no sales, only upkeep (its haulage is
also not charged).

## Hover balloon

Hovering a building shows a balloon with its numbers (`God.inspectAt`
— an O(1) hit on the per-tile building-id bitmap `bids`, stamped by
`stampFootprint`): label, days left, upkeep, housed settlers / jobs and
their commute cost, fish/day for boats, yard storage, and for markets
their supply state with route lengths.

## Verified

A scripted scenario (`tsx` scratch, since removed): hall completes on
day 8 (pop 0 before that); a second church is refused at pop 12 while
the first reserves its jobs; the ledger holds 8 people with finite
commutes; a market with no dock sells nothing; with dock+yard the town
sells exactly `min(demand, 12, fish)` and the yard fills to 50; the
treasury delta of every tick equals the "Net" figure the reply quotes;
`inspectAt` answers for a building tile and null elsewhere; the
occupancy bitmaps still match the object lists.

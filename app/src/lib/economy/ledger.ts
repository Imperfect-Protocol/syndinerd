// The town's daily settlement, as one pure function. No browser, no GPU,
// no placement: `settleDay` turns the day's facts into integer credits,
// and `advanceDay`, `status` and the simulation harness all read it, so
// the quoted net can never drift from the treasury delta.

/** Credits a settler pays for one fish. */
export const FISH_PRICE = 4;
/** Days between one settler's purchases (1 = a fish a day). */
export const DEMAND_DAYS = 1;

/** Road maintenance: one credit per this many road squares. */
export const ROAD_SQUARES_PER_CREDIT = 10;
/** Haulage: one credit per this many squares of dock→market + yard→market. */
export const HAUL_SQUARES_PER_CREDIT = 5;
/** A worker walks this many squares for free before paying. */
export const COMMUTE_FREE_SQUARES = 20;
/** …then pays one credit per this many squares beyond the free radius. */
export const COMMUTE_SQUARES_PER_CREDIT = 20;

/** What a settler's commute costs the town: the first 20 squares are
 *  walked, then one credit per further 20 squares. 8 → 0, 40 → 1, 60 → 2. */
export function commuteCostOf(commute: number): number {
  return Math.floor(Math.max(0, commute - COMMUTE_FREE_SQUARES) / COMMUTE_SQUARES_PER_CREDIT);
}

/** The one thing the ledger needs from a settler: PersonLedger satisfies it. */
export interface LedgerPerson {
  readonly commute: number;
}

/** The distances a supplied market hauls over. */
export interface SupplyLine {
  readonly dockDist: number;
  readonly yardDist: number;
}

export interface LedgerInput {
  population: number;
  people: readonly LedgerPerson[];
  roadSquares: number;
  /** Only markets with both a dock and a yard — each sells. */
  supply: readonly SupplyLine[];
  /** Fish available to sell today (after the boats have landed). */
  fish: number;
  upkeep: number;
  /** Fish one supplied market can sell per day. */
  marketSells: number;
  /** Fish the completed yards can hold. */
  stores: number;
}

export interface Ledger {
  demand: number;
  capacity: number;
  sold: number;
  revenue: number;
  upkeep: number;
  roadCost: number;
  haulCost: number;
  commuteCost: number;
  transport: number;
  net: number;
  /** Fish kept in the yards after the day's sales. */
  stored: number;
  rotted: number;
  fishAfter: number;
}

export function settleDay(input: LedgerInput): Ledger {
  const demand = Math.floor(input.population / DEMAND_DAYS);
  const capacity = input.supply.length * input.marketSells;
  const sold = Math.min(demand, capacity, input.fish);
  const revenue = sold * FISH_PRICE;

  const roadCost = Math.ceil(input.roadSquares / ROAD_SQUARES_PER_CREDIT);
  const haulCost = input.supply.reduce(
    (sum, s) => sum + Math.ceil((s.dockDist + s.yardDist) / HAUL_SQUARES_PER_CREDIT),
    0
  );
  const commuteCost = input.people.reduce((sum, p) => sum + commuteCostOf(p.commute), 0);
  const transport = roadCost + haulCost + commuteCost;

  const surplus = input.fish - sold;
  const fishAfter = Math.min(surplus, input.stores);

  return {
    demand,
    capacity,
    sold,
    revenue,
    upkeep: input.upkeep,
    roadCost,
    haulCost,
    commuteCost,
    transport,
    net: revenue - input.upkeep - transport,
    stored: fishAfter,
    rotted: surplus - fishAfter,
    fishAfter,
  };
}

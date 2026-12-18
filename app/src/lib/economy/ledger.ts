// The town's daily settlement, as one pure function. No browser, no GPU,
// no placement: `settleDay` turns the day's facts into integer credits,
// and `advanceDay`, `status` and the simulation harness all read it, so
// the quoted net can never drift from the treasury delta.

/** Credits a settler pays for one fish. */
export const FISH_PRICE = 4;
/** Days between one settler's purchases (1 = a fish a day). */
export const DEMAND_DAYS = 1;
/** Credits a settler pays for one goods. */
export const GOODS_PRICE = 6;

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
  /** Grain harvested today by the complete farms. */
  grain?: number;
  /** Complete factories — each turns up to grainPerFactory grain into goods. */
  factories?: number;
  grainPerFactory?: number;
  /** Supplied complete shopping malls (a road-connected factory each). */
  malls?: number;
  mallSells?: number;
  /** Phase 3: complete leisure venues. Cinemas earn cinemaRate per
   *  population/4 unit (capped at cinemaCap units); stadiums earn
   *  stadiumRate per unit (uncapped). */
  cinemas?: number;
  cinemaRate?: number;
  cinemaCap?: number;
  stadiums?: number;
  stadiumRate?: number;
  /** Phase 4: complete tourist ships (each earns tourismRate/day) and
   *  complete car mechanics (each earns mechanicRate/day while a complete
   *  car park stands). */
  touristShips?: number;
  tourismRate?: number;
  carMechanics?: number;
  mechanicRate?: number;
  hasCompleteCarPark?: boolean;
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
  /** Phase 1: the grain → goods → credits chain (surplus rots, no storage). */
  grainProduced: number;
  grainUsed: number;
  grainRotted: number;
  goodsProduced: number;
  goodsDemand: number;
  goodsCapacity: number;
  goodsSold: number;
  goodsRevenue: number;
  goodsRotted: number;
  /** Phase 3: leisure spending (population-scaled culture revenue). */
  leisureUnits: number;
  leisureRevenue: number;
  /** Phase 4: tourism and car repairs. */
  tourismRevenue: number;
  mechanicRevenue: number;
}

export function settleDay(input: LedgerInput): Ledger {
  const demand = Math.floor(input.population / DEMAND_DAYS);
  const capacity = input.supply.length * input.marketSells;
  const sold = Math.min(demand, capacity, input.fish);
  const revenue = sold * FISH_PRICE;

  // the industry chain: farms grow grain, factories turn it into goods
  // (1:1, up to their daily capacity), supplied malls sell goods at
  // GOODS_PRICE; any grain or goods left over rots — there is no store.
  const grainProduced = input.grain ?? 0;
  const grainUsed = Math.min(grainProduced, (input.factories ?? 0) * (input.grainPerFactory ?? 0));
  const grainRotted = grainProduced - grainUsed;
  const goodsProduced = grainUsed;
  const goodsDemand = Math.floor(input.population / DEMAND_DAYS);
  const goodsCapacity = (input.malls ?? 0) * (input.mallSells ?? 0);
  const goodsSold = Math.min(goodsDemand, goodsCapacity, goodsProduced);
  const goodsRevenue = goodsSold * GOODS_PRICE;
  const goodsRotted = goodsProduced - goodsSold;

  // leisure: settlers spend on culture — one unit per 4 settlers; a
  // cinema earns its rate per unit up to its cap, a stadium its rate per
  // unit uncapped. No new resource: credits only.
  const leisureUnits = Math.floor(input.population / 4);
  const cinemaUnits = Math.min(leisureUnits, input.cinemaCap ?? Infinity);
  const leisureRevenue =
    (input.cinemas ?? 0) * (input.cinemaRate ?? 0) * cinemaUnits +
    (input.stadiums ?? 0) * (input.stadiumRate ?? 0) * leisureUnits;

  // waterfront & motoring: each complete tourist ship earns its tourism
  // rate; each complete car mechanic earns repairs while a complete car
  // park stands.
  const tourismRevenue = (input.touristShips ?? 0) * (input.tourismRate ?? 0);
  const mechanicRevenue = input.hasCompleteCarPark
    ? (input.carMechanics ?? 0) * (input.mechanicRate ?? 0)
    : 0;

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
    net: revenue + goodsRevenue + leisureRevenue + tourismRevenue + mechanicRevenue - input.upkeep - transport,
    stored: fishAfter,
    rotted: surplus - fishAfter,
    fishAfter,
    grainProduced,
    grainUsed,
    grainRotted,
    goodsProduced,
    goodsDemand,
    goodsCapacity,
    goodsSold,
    goodsRevenue,
    goodsRotted,
    leisureUnits,
    leisureRevenue,
    tourismRevenue,
    mechanicRevenue,
  };
}

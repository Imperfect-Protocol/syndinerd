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

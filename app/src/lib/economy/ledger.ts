/** Public ledger surface: constants, types, commute policy and the one
 *  pure daily settlement. `settleDay` turns the day's facts into integer
 *  credits; `advanceDay`, `status` and the simulation harness all read it,
 *  so the quoted net can never drift from the treasury delta. */
import { CommutePolicy } from "./ledger/commute";
import { DaySettlement } from "./ledger/day-settlement";
import type { Ledger, LedgerInput } from "./ledger/types";

export {
  COMMUTE_FREE_SQUARES,
  COMMUTE_SQUARES_PER_CREDIT,
  DEMAND_DAYS,
  FISH_PRICE,
  GOODS_PRICE,
  HAUL_SQUARES_PER_CREDIT,
  ROAD_SQUARES_PER_CREDIT,
} from "./ledger/constants";
export type { Ledger, LedgerInput, LedgerPerson, SupplyLine } from "./ledger/types";

/** What a settler's commute costs the town: the first 20 squares are
 *  walked, then one credit per further 20 squares. 8 → 0, 40 → 1, 60 → 2. */
export function commuteCostOf(commute: number): number {
  return CommutePolicy.costOf(commute);
}

export function settleDay(input: LedgerInput): Ledger {
  return new DaySettlement().settle(input);
}

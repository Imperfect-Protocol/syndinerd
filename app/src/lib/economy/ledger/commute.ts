import { COMMUTE_FREE_SQUARES, COMMUTE_SQUARES_PER_CREDIT } from "./constants";

/** What a settler's commute costs the town: the first 20 squares are
 *  walked, then one credit per further 20 squares. 8 → 0, 40 → 1, 60 → 2. */
export class CommutePolicy {
  static costOf(commute: number): number {
    const billable = Math.max(0, commute - COMMUTE_FREE_SQUARES);
    return Math.floor(billable / COMMUTE_SQUARES_PER_CREDIT);
  }
}

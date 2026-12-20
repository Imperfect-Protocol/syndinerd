import { HAUL_SQUARES_PER_CREDIT, ROAD_SQUARES_PER_CREDIT } from "./constants";
import { CommutePolicy } from "./commute";
import type { LedgerInput } from "./types";

export interface TransportLedgerResult {
  roadCost: number;
  haulCost: number;
  commuteCost: number;
  transport: number;
}

/** The town's daily movement bill: road maintenance, haulage and commutes. */
export class TransportLedger {
  settle(input: LedgerInput): TransportLedgerResult {
    const roadCost = Math.ceil(input.roadSquares / ROAD_SQUARES_PER_CREDIT);
    const haulCost = this.haulCost(input);
    const commuteCost = input.people.reduce((sum, p) => sum + CommutePolicy.costOf(p.commute), 0);
    return { roadCost, haulCost, commuteCost, transport: roadCost + haulCost + commuteCost };
  }

  private haulCost(input: LedgerInput): number {
    return input.supply.reduce(
      (sum, s) => sum + Math.ceil((s.dockDist + s.yardDist) / HAUL_SQUARES_PER_CREDIT),
      0
    );
  }
}

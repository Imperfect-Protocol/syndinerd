import { DEMAND_DAYS, FISH_PRICE } from "./constants";
import type { LedgerInput } from "./types";

export interface FishMarketResult {
  demand: number;
  capacity: number;
  sold: number;
  revenue: number;
  stored: number;
  rotted: number;
  fishAfter: number;
}

/** The fish market: settlers buy one fish a day, supplied markets sell
 *  what they can, and yards store the surplus up to their capacity. */
export class FishMarket {
  settle(input: LedgerInput): FishMarketResult {
    const demand = Math.floor(input.population / DEMAND_DAYS);
    const capacity = input.supply.length * input.marketSells;
    const sold = Math.min(demand, capacity, input.fish);
    const revenue = sold * FISH_PRICE;
    const surplus = input.fish - sold;
    const fishAfter = Math.min(surplus, input.stores);
    return {
      demand,
      capacity,
      sold,
      revenue,
      stored: fishAfter,
      rotted: surplus - fishAfter,
      fishAfter,
    };
  }
}

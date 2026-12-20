import { DEMAND_DAYS, GOODS_PRICE } from "./constants";
import type { LedgerInput } from "./types";

export interface IndustryChainResult {
  grainProduced: number;
  grainUsed: number;
  grainRotted: number;
  goodsProduced: number;
  goodsDemand: number;
  goodsCapacity: number;
  goodsSold: number;
  goodsRevenue: number;
  goodsRotted: number;
}

/** Farms grow grain, factories turn it into goods (1:1, up to their
 *  daily capacity), supplied malls sell goods at GOODS_PRICE; any
 *  surplus rots because there is no storage. */
export class IndustryChain {
  settle(input: LedgerInput): IndustryChainResult {
    const grainProduced = input.grain ?? 0;
    const grainUsed = this.grainUsed(input, grainProduced);
    const goodsProduced = grainUsed;
    const goodsDemand = Math.floor(input.population / DEMAND_DAYS);
    const goodsCapacity = (input.malls ?? 0) * (input.mallSells ?? 0);
    const goodsSold = Math.min(goodsDemand, goodsCapacity, goodsProduced);
    return {
      grainProduced,
      grainUsed,
      grainRotted: grainProduced - grainUsed,
      goodsProduced,
      goodsDemand,
      goodsCapacity,
      goodsSold,
      goodsRevenue: goodsSold * GOODS_PRICE,
      goodsRotted: goodsProduced - goodsSold,
    };
  }

  private grainUsed(input: LedgerInput, grainProduced: number): number {
    const factoryCapacity = (input.factories ?? 0) * (input.grainPerFactory ?? 0);
    return Math.min(grainProduced, factoryCapacity);
  }
}

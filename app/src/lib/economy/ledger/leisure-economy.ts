import type { LedgerInput } from "./types";

export interface LeisureEconomyResult {
  leisureUnits: number;
  leisureRevenue: number;
}

/** Culture spending: one unit per four settlers; a cinema earns its
 *  rate per unit up to its cap, a stadium earns its rate uncapped. */
export class LeisureEconomy {
  settle(input: LedgerInput): LeisureEconomyResult {
    const leisureUnits = Math.floor(input.population / 4);
    const cinemaUnits = Math.min(leisureUnits, input.cinemaCap ?? Infinity);
    const cinemaRevenue = (input.cinemas ?? 0) * (input.cinemaRate ?? 0) * cinemaUnits;
    const stadiumRevenue = (input.stadiums ?? 0) * (input.stadiumRate ?? 0) * leisureUnits;
    return { leisureUnits, leisureRevenue: cinemaRevenue + stadiumRevenue };
  }
}

import type { LedgerInput } from "./types";

export interface WaterfrontEconomyResult {
  tourismRevenue: number;
  mechanicRevenue: number;
}

/** Waterfront and motoring: each complete tourist ship earns its tourism
 *  rate; each complete car mechanic earns repairs while a car park stands. */
export class WaterfrontEconomy {
  settle(input: LedgerInput): WaterfrontEconomyResult {
    const tourismRevenue = (input.touristShips ?? 0) * (input.tourismRate ?? 0);
    const mechanicRevenue = input.hasCompleteCarPark
      ? (input.carMechanics ?? 0) * (input.mechanicRate ?? 0)
      : 0;
    return { tourismRevenue, mechanicRevenue };
  }
}

import { FishMarket } from "./fish-market";
import { IndustryChain } from "./industry-chain";
import { LeisureEconomy } from "./leisure-economy";
import { TransportLedger } from "./transport-ledger";
import { WaterfrontEconomy } from "./waterfront-economy";
import type { Ledger, LedgerInput } from "./types";

/** The town's daily settlement, composed from one small ledger per
 *  functional area. Pure: no browser, no GPU, no placement. */
export class DaySettlement {
  private readonly fish = new FishMarket();
  private readonly industry = new IndustryChain();
  private readonly leisure = new LeisureEconomy();
  private readonly waterfront = new WaterfrontEconomy();
  private readonly transport = new TransportLedger();

  settle(input: LedgerInput): Ledger {
    const fish = this.fish.settle(input);
    const industry = this.industry.settle(input);
    const leisure = this.leisure.settle(input);
    const waterfront = this.waterfront.settle(input);
    const transport = this.transport.settle(input);
    const revenue = fish.revenue + industry.goodsRevenue + leisure.leisureRevenue +
      waterfront.tourismRevenue + waterfront.mechanicRevenue;
    return {
      demand: fish.demand,
      capacity: fish.capacity,
      sold: fish.sold,
      revenue: fish.revenue,
      upkeep: input.upkeep,
      roadCost: transport.roadCost,
      haulCost: transport.haulCost,
      commuteCost: transport.commuteCost,
      transport: transport.transport,
      net: revenue - input.upkeep - transport.transport,
      stored: fish.stored,
      rotted: fish.rotted,
      fishAfter: fish.fishAfter,
      ...industry,
      ...leisure,
      ...waterfront,
    };
  }
}

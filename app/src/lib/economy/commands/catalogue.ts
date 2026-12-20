/** `what can I build?` — the full catalogue plus the land's prices and
 *  the three transport rates. */
import { ASSETS } from "../../../buildings/registry";
import { FOUNDING_COST } from "../../../buildings/town-hall";
import {
  COMMUTE_FREE_SQUARES,
  COMMUTE_SQUARES_PER_CREDIT,
  DEMAND_DAYS,
  FISH_PRICE,
  GOODS_PRICE,
  HAUL_SQUARES_PER_CREDIT,
  ROAD_SQUARES_PER_CREDIT,
} from "../ledger";
import type { GodResult } from "../state";
import type { CommandContext } from "./context";
import { fmt, say } from "./format";

export function catalogue(ctx: CommandContext): GodResult {
  return new CatalogueReport().run(ctx);
}

class CatalogueReport {
  run(ctx: CommandContext): GodResult {
    return say(
      `These are the works I can raise:\n${this.lines()}\n\nThe Town Hall itself costs ${fmt(FOUNDING_COST)} credits to found. Treasury: ${fmt(ctx.plot.state.credits)}. ` +
      this.prices() +
      this.services() +
      this.transport()
    );
  }

  private lines(): string {
    return Object.values(ASSETS)
      .map((a) => {
        const people = a.provides
          ? `Houses **${a.provides} people**`
          : a.people
            ? `Needs ${a.people} people${a.peoplePer ? `, one per ${a.peoplePer}` : ""}`
            : "";
        return `- **${a.label}** — ${fmt(a.cost)} credits, ${a.upkeep}/day upkeep.${people ? ` ${people}.` : ""} ${a.description}`;
      })
      .join("\n");
  }

  private prices(): string {
    const fishDemand = DEMAND_DAYS === 1
      ? "every settler buys a fish a day"
      : `every settler buys a fish every ${DEMAND_DAYS} days`;
    return `The land's prices: ${fishDemand} for ${FISH_PRICE} credits, and a supplied market sells up to ${ASSETS.market.sells} fish a day. ` +
      `Goods sell for ${GOODS_PRICE} credits each: every settler buys one a day, and a supplied shopping mall sells up to ${ASSETS.shopping_mall.sells} goods a day. `;
  }

  private services(): string {
    return `Welfare raises every home's capacity by 5% per point (capped at double). ` +
      `Leisure: a cinema earns ${ASSETS.cinema.leisure} credits a day per 4 settlers (capped at ${ASSETS.cinema.leisureCap} units); a stadium earns ${ASSETS.stadium.leisure} credit a day per 4 settlers. ` +
      `Tourism: a tourist ship earns ${ASSETS.tourist_ship.tourism} credits a day; a car mechanic earns ${ASSETS.car_mechanic.repairs} credits a day while a car park stands complete. `;
  }

  private transport(): string {
    return `Transport costs a credit per ${ROAD_SQUARES_PER_CREDIT} road squares, a credit per ${HAUL_SQUARES_PER_CREDIT} squares of haulage, and a credit per ${COMMUTE_SQUARES_PER_CREDIT} squares a worker walks beyond the first ${COMMUTE_FREE_SQUARES}.`;
  }
}

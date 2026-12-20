/** `advance day` — one day's settlement: completions, boats, the ledger,
 *  the industry chain, and the reply quoting the exact net. */
import { ASSETS } from "../../../buildings/registry";
import type { Building } from "../../../buildings/spec";
import type { Ledger } from "../ledger";
import type { GodResult, MallSupply, MarketSupply } from "../state";
import type { CommandContext } from "./context";
import { fmt, say } from "./format";
import { nextGoal } from "./status";

export function advanceDay(ctx: CommandContext): GodResult {
  return new AdvanceDayCommand().run(ctx);
}

class AdvanceDayCommand {
  run(ctx: CommandContext): GodResult {
    const state = ctx.plot.state;
    state.day += 1;
    const finished = this.finishedWorks(ctx);
    ctx.people.recomputePeople();
    const supply = ctx.people.marketSupply();
    const mallSupply = ctx.people.mallSupply();
    const roads = ctx.people.roadSquares();
    const boats = this.completeBoats(ctx);
    const caught = this.catchFish(ctx, boats);
    const ledger = ctx.ledger(supply, roads, mallSupply);
    state.fish = ledger.fishAfter;
    state.credits += ledger.net;
    const parts = this.report(ctx, { finished, boats, caught, supply, mallSupply, roads, ledger });
    return say(
      `**Day ${state.day}.** ${parts.join(" ")} Net ${ledger.net >= 0 ? "+" : ""}${fmt(ledger.net)} credits. Treasury: **${fmt(state.credits)}**. ${nextGoal(ctx)}`
    );
  }

  private finishedWorks(ctx: CommandContext): Building[] {
    const state = ctx.plot.state;
    return state.buildings.filter((b) => b.placedDay + ASSETS[b.kind].buildDays === state.day);
  }

  private completeBoats(ctx: CommandContext): Building[] {
    return ctx.plot.state.buildings.filter((b) => b.kind === "fishboat" && ctx.people.isComplete(b));
  }

  private catchFish(ctx: CommandContext, boats: Building[]): number {
    const caught = boats.length * (ASSETS.fishboat.catch ?? 0);
    ctx.plot.state.fish += caught;
    return caught;
  }

  private report(ctx: CommandContext, facts: ReportFacts): string[] {
    const parts: string[] = [];
    this.pushFinished(ctx, facts, parts);
    this.pushFish(ctx, facts, parts);
    this.pushIndustry(ctx, facts, parts);
    this.pushLeisure(ctx, facts, parts);
    this.pushWaterfront(ctx, facts, parts);
    this.pushTransport(ctx, facts, parts);
    return parts;
  }

  private pushFinished(ctx: CommandContext, facts: ReportFacts, parts: string[]): void {
    if (!facts.finished.length) return;
    const labels = facts.finished.map((b) => `the ${ASSETS[b.kind].label}`).join(", ");
    parts.push(`Finished: ${labels}.`);
  }

  private pushFish(ctx: CommandContext, facts: ReportFacts, parts: string[]): void {
    const { boats, caught, supply, ledger } = facts;
    parts.push(boats.length ? `The boats landed ${caught} fish.` : "No boats sailed, so no fish were landed.");
    const unsuppliedWhy = this.unsuppliedMarketReasons(ctx, supply);
    if (unsuppliedWhy.length) {
      parts.push(`${unsuppliedWhy.join("; ")} — no sales there, only upkeep.`);
    }
    this.pushFishSales(ctx, facts, parts, unsuppliedWhy);
    this.pushFishStorage(facts, parts);
  }

  private unsuppliedMarketReasons(ctx: CommandContext, supply: ReadonlyMap<number, MarketSupply>): string[] {
    return [...supply.entries()]
      .filter(([, s]) => !s.dock || !s.yard)
      .map(([id, s]) => {
        const market = ctx.plot.state.buildings.find((b) => b.id === id);
        const missing = !s.dock && !s.yard ? "no dock and no yard" : !s.dock ? "no dock" : "no yard";
        return market ? `the ${ASSETS[market.kind].label} lacks ${missing} by road` : "";
      })
      .filter(Boolean);
  }

  private pushFishSales(
    ctx: CommandContext,
    facts: ReportFacts,
    parts: string[],
    unsuppliedWhy: string[]
  ): void {
    const { ledger, supply } = facts;
    const supplied = [...supply.values()].filter((s) => s.dock && s.yard).length;
    if (ledger.sold > 0) {
      parts.push(`The settlers bought ${ledger.sold} fish for ${fmt(ledger.revenue)} credits (demand ${ledger.demand}, the markets can sell ${ledger.capacity} a day).`);
    } else if (supplied === 0 && ctx.people.count("market") > 0) {
      parts.push(unsuppliedWhy.length ? `Nothing was sold: ${unsuppliedWhy.join("; ")}.` : "Nothing was sold.");
    } else if (ctx.people.count("market") > 0) {
      parts.push(`No buyers today — the settlers demand ${ledger.demand} fish a day.`);
    }
  }

  private pushFishStorage(facts: ReportFacts, parts: string[]): void {
    const { ledger } = facts;
    if (ledger.fishAfter > 0 || ledger.rotted > 0) {
      parts.push(ledger.stored > 0
        ? `The yards store ${ledger.fishAfter} fish${ledger.rotted > 0 ? `; ${ledger.rotted} rotted for lack of space` : ""}.`
        : `${ledger.rotted > 0 ? `${ledger.rotted} fish rotted` : `${ledger.fishAfter} fish spoil`} — no yard stores the surplus.`);
    }
  }

  private pushIndustry(ctx: CommandContext, facts: ReportFacts, parts: string[]): void {
    if (!ctx.people.has("farm") && !ctx.people.has("factory") && !ctx.people.has("shopping_mall")) return;
    const farms = ctx.people.completeCount("farm");
    const factories = ctx.people.completeCount("factory");
    const malls = ctx.people.count("shopping_mall");
    const suppliedMalls = [...facts.mallSupply.values()].filter((s) => s.factory).length;
    parts.push(farms > 0 ? `The farms grew ${facts.ledger.grainProduced} grain.` : "No farms were ready to harvest.");
    this.pushFactories(facts.ledger, factories, parts);
    const unsuppliedMallsWhy = this.unsuppliedMallReasons(ctx, facts.mallSupply);
    if (unsuppliedMallsWhy.length) {
      parts.push(`${unsuppliedMallsWhy.join("; ")} — no sales there, only upkeep.`);
    }
    this.pushMallSales(facts.ledger, suppliedMalls, malls, unsuppliedMallsWhy, parts);
    if (facts.ledger.grainRotted > 0) parts.push(`${facts.ledger.grainRotted} grain rotted for lack of factories.`);
    if (facts.ledger.goodsRotted > 0) parts.push(`${facts.ledger.goodsRotted} goods rotted unsold.`);
  }

  private pushFactories(ledger: Ledger, factories: number, parts: string[]): void {
    if (ledger.goodsProduced > 0) {
      parts.push(`The factories turned ${ledger.grainUsed} grain into ${ledger.goodsProduced} goods.`);
    } else if (factories > 0) {
      parts.push("The factories had no grain to turn into goods.");
    }
  }

  private unsuppliedMallReasons(ctx: CommandContext, mallSupply: ReadonlyMap<number, MallSupply>): string[] {
    return [...mallSupply.entries()]
      .filter(([, s]) => !s.factory)
      .map(([id]) => {
        const mall = ctx.plot.state.buildings.find((b) => b.id === id);
        return mall ? `the ${ASSETS[mall.kind].label} lacks a factory by road` : "";
      })
      .filter(Boolean);
  }

  private pushMallSales(
    ledger: Ledger,
    suppliedMalls: number,
    malls: number,
    unsuppliedMallsWhy: string[],
    parts: string[]
  ): void {
    if (ledger.goodsSold > 0) {
      parts.push(`The settlers bought ${ledger.goodsSold} goods for ${fmt(ledger.goodsRevenue)} credits (demand ${ledger.goodsDemand}, the malls can sell ${ledger.goodsCapacity} a day).`);
    } else if (suppliedMalls === 0 && malls > 0) {
      parts.push(unsuppliedMallsWhy.length ? `Nothing was sold: ${unsuppliedMallsWhy.join("; ")}.` : "Nothing was sold.");
    } else if (malls > 0 && ledger.goodsProduced > 0) {
      parts.push(`No buyers today — the settlers demand ${ledger.goodsDemand} goods a day.`);
    }
  }

  private pushLeisure(ctx: CommandContext, facts: ReportFacts, parts: string[]): void {
    if (!ctx.people.has("cinema") && !ctx.people.has("stadium")) return;
    if (facts.ledger.leisureRevenue > 0) {
      parts.push(`The cinemas and stadiums took ${fmt(facts.ledger.leisureRevenue)} credits in leisure spending (${facts.ledger.leisureUnits} units of 4 settlers).`);
    } else {
      parts.push("No leisure spending today — no cinema or stadium stands complete.");
    }
  }

  private pushWaterfront(ctx: CommandContext, facts: ReportFacts, parts: string[]): void {
    if (ctx.people.has("tourist_ship")) {
      parts.push(facts.ledger.tourismRevenue > 0
        ? `The tourist ships earned ${fmt(facts.ledger.tourismRevenue)} credits in tourism.`
        : "No tourist ships sailed today — none stands complete.");
    }
    if (ctx.people.has("car_mechanic")) {
      parts.push(facts.ledger.mechanicRevenue > 0
        ? `The car mechanics earned ${fmt(facts.ledger.mechanicRevenue)} credits in repairs.`
        : "No repairs were done today — a complete car mechanic and an open car park are needed.");
    }
  }

  private pushTransport(ctx: CommandContext, facts: ReportFacts, parts: string[]): void {
    const { ledger, roads } = facts;
    parts.push(
      `Upkeep claimed ${fmt(ledger.upkeep)} credits. Transport claimed ${fmt(ledger.transport)} — ${ledger.roadCost} for ${roads} road squares, ${ledger.haulCost} for haulage and ${ledger.commuteCost} in commutes.`
    );
  }
}

interface ReportFacts {
  finished: Building[];
  boats: Building[];
  caught: number;
  supply: ReadonlyMap<number, MarketSupply>;
  mallSupply: ReadonlyMap<number, MallSupply>;
  roads: number;
  ledger: Ledger;
}

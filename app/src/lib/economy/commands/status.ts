/** `status` — the town's one-glance report, and the next-goal hint the
 *  day/status replies append. */
import { ASSETS } from "../../../buildings/registry";
import type { AssetSpec } from "../../../buildings/spec";
import { FISH_PRICE, GOODS_PRICE } from "../ledger";
import type { GodResult } from "../state";
import type { CommandContext } from "./context";
import { fmt, say } from "./format";

export function nextGoal(ctx: CommandContext): string {
  if (!ctx.people.has("town_hall")) return "Build the town hall first.";
  if (!ctx.people.has("house")) return "Build houses so settlers arrive.";
  if (!ctx.people.has("dock")) return "A dock would open the sea.";
  if (!ctx.people.has("fishboat")) return "A fishing boat would give the dock purpose.";
  if (!ctx.people.has("market")) return "A market would turn fish into credits.";
  return "Advance the days and watch the ledger grow.";
}

export function status(ctx: CommandContext): GodResult {
  return new StatusReport().run(ctx);
}

class StatusReport {
  run(ctx: CommandContext): GodResult {
    const state = ctx.plot.state;
    ctx.people.recomputePeople();
    const supply = ctx.people.marketSupply();
    const mallSupply = ctx.people.mallSupply();
    const roads = ctx.people.roadSquares();
    const ledger = ctx.ledger(supply, roads, mallSupply);
    const unsupplied = [...supply.values()].filter((s) => !s.dock || !s.yard).length;
    return say(
      `**Day ${state.day}.** Treasury **${fmt(state.credits)}** credits. The town employs **${ctx.people.employed()} of ${ctx.people.population()} people**. ` +
      `The settlers demand ${ledger.demand} fish a day at ${FISH_PRICE} credits each; the markets can sell ${ledger.capacity} a day, and the yards hold ${state.fish} of ${ctx.people.yardStores()} fish.` +
      this.industryNote(ctx, mallSupply) +
      this.welfareNote(ctx) +
      this.leisureNote(ctx, ledger.leisureRevenue, ledger.leisureUnits) +
      this.waterfrontNote(ctx, ledger.tourismRevenue + ledger.mechanicRevenue) +
      ` The roads run ${roads} squares (${fmt(ledger.roadCost)} credits a day), haulage ${fmt(ledger.haulCost)} and commutes ${fmt(ledger.commuteCost)} — transport ${fmt(ledger.transport)} credits a day.` +
      (unsupplied ? ` **${unsupplied} market(s) stand unsupplied** — no sales there.` : "") +
      ` The town holds: ${this.inventory(ctx)}. ${nextGoal(ctx)}`
    );
  }

  private industryNote(
    ctx: CommandContext,
    mallSupply: ReadonlyMap<number, { factory: unknown }>
  ): string {
    if (!ctx.people.has("farm") && !ctx.people.has("factory") && !ctx.people.has("shopping_mall")) {
      return "";
    }
    const grain = ctx.people.completeCount("farm") * (ASSETS.farm.grain ?? 0);
    const grainUsed = ctx.people.completeCount("factory") * (ASSETS.factory.converts ?? 0);
    const malls = [...mallSupply.values()].filter((s) => s.factory).length;
    const goodsSold = malls * (ASSETS.shopping_mall.sells ?? 0);
    return ` The farms grow ${grain} grain a day; the factories turn up to ${grainUsed} grain into goods, and the malls can sell ${goodsSold} goods a day at ${GOODS_PRICE} credits each.`;
  }

  private welfareNote(ctx: CommandContext): string {
    const welfare = ctx.people.welfare();
    if (welfare <= 0) return "";
    return ` Welfare +${welfare} — the homes hold ${Math.round(ctx.people.capacityMultiplier() * 100)}% of their base capacity.`;
  }

  private leisureNote(ctx: CommandContext, revenue: number, units: number): string {
    if (!ctx.people.has("cinema") && !ctx.people.has("stadium")) return "";
    return ` The cinemas and stadiums earn ${fmt(revenue)} credits a day from ${units} units of 4 settlers.`;
  }

  private waterfrontNote(ctx: CommandContext, revenue: number): string {
    if (!ctx.people.has("tourist_ship") && !ctx.people.has("car_mechanic")) return "";
    return ` Tourism and repairs earn ${fmt(revenue)} credits a day.`;
  }

  private inventory(ctx: CommandContext): string {
    const counts = (Object.values(ASSETS) as AssetSpec[])
      .map((a) => ({ a, n: ctx.people.count(a.kind) }))
      .filter((c) => c.n > 0);
    if (!counts.length) return "nothing yet";
    return counts.map((c) => `${c.n} ${c.a.label}${c.n > 1 ? "s" : ""}`).join(", ");
  }
}

/** `advance day` — one day's settlement: completions, boats, the ledger,
 *  the industry chain, and the reply quoting the exact net. */
import { ASSETS } from "../../../buildings/registry";
import type { GodResult } from "../state";
import type { CommandContext } from "./context";
import { fmt, say } from "./format";
import { nextGoal } from "./status";

export function advanceDay(ctx: CommandContext): GodResult {
  const state = ctx.plot.state;
  state.day += 1;

  // works that finished overnight
  const finished = state.buildings.filter((b) => b.placedDay + ASSETS[b.kind].buildDays === state.day);
  ctx.people.recomputePeople();
  const supply = ctx.people.marketSupply();
  const mallSupply = ctx.people.mallSupply();
  const roads = ctx.people.roadSquares();

  // the catch: complete boats only
  const boats = state.buildings.filter((b) => b.kind === "fishboat" && ctx.people.isComplete(b));
  const caught = boats.length * (ASSETS.fishboat.catch ?? 0);
  state.fish += caught;

  // one settlement decides the fish kept, the credits earned, and the
  // exact net this reply quotes
  const ledger = ctx.ledger(supply, roads, mallSupply);
  state.fish = ledger.fishAfter;
  state.credits += ledger.net;

  const supplied = [...supply.values()].filter((s) => s.dock && s.yard).length;
  const parts: string[] = [];
  if (finished.length) {
    parts.push(`Finished: ${finished.map((b) => `the ${ASSETS[b.kind].label}`).join(", ")}.`);
  }
  parts.push(boats.length ? `The boats landed ${caught} fish.` : "No boats sailed, so no fish were landed.");
  const unsuppliedWhy = [...supply.entries()]
    .filter(([, s]) => !s.dock || !s.yard)
    .map(([id, s]) => {
      const m = state.buildings.find((b) => b.id === id);
      const missing = !s.dock && !s.yard ? "no dock and no yard" : !s.dock ? "no dock" : "no yard";
      return m ? `the ${ASSETS[m.kind].label} lacks ${missing} by road` : "";
    })
    .filter(Boolean);
  if (unsuppliedWhy.length) {
    parts.push(`${unsuppliedWhy.join("; ")} — no sales there, only upkeep.`);
  }
  if (ledger.sold > 0) {
    parts.push(`The settlers bought ${ledger.sold} fish for ${fmt(ledger.revenue)} credits (demand ${ledger.demand}, the markets can sell ${ledger.capacity} a day).`);
  } else if (supplied === 0 && ctx.people.count("market") > 0) {
    parts.push(unsuppliedWhy.length ? `Nothing was sold: ${unsuppliedWhy.join("; ")}.` : "Nothing was sold.");
  } else if (ctx.people.count("market") > 0) {
    parts.push(`No buyers today — the settlers demand ${ledger.demand} fish a day.`);
  }
  if (ledger.fishAfter > 0 || ledger.rotted > 0) {
    parts.push(ledger.stored > 0
      ? `The yards store ${ledger.fishAfter} fish${ledger.rotted > 0 ? `; ${ledger.rotted} rotted for lack of space` : ""}.`
      : `${ledger.rotted > 0 ? `${ledger.rotted} fish rotted` : `${ledger.fishAfter} fish spoil`} — no yard stores the surplus.`);
  }
  if (ctx.people.has("farm") || ctx.people.has("factory") || ctx.people.has("shopping_mall")) {
    const farms = ctx.people.completeCount("farm");
    const factories = ctx.people.completeCount("factory");
    const malls = ctx.people.count("shopping_mall");
    const suppliedMalls = [...mallSupply.values()].filter((s) => s.factory).length;
    parts.push(farms > 0 ? `The farms grew ${ledger.grainProduced} grain.` : "No farms were ready to harvest.");
    if (ledger.goodsProduced > 0) {
      parts.push(`The factories turned ${ledger.grainUsed} grain into ${ledger.goodsProduced} goods.`);
    } else if (factories > 0) {
      parts.push("The factories had no grain to turn into goods.");
    }
    const unsuppliedMallsWhy = [...mallSupply.entries()]
      .filter(([, s]) => !s.factory)
      .map(([id]) => {
        const m = state.buildings.find((b) => b.id === id);
        return m ? `the ${ASSETS[m.kind].label} lacks a factory by road` : "";
      })
      .filter(Boolean);
    if (unsuppliedMallsWhy.length) {
      parts.push(`${unsuppliedMallsWhy.join("; ")} — no sales there, only upkeep.`);
    }
    if (ledger.goodsSold > 0) {
      parts.push(`The settlers bought ${ledger.goodsSold} goods for ${fmt(ledger.goodsRevenue)} credits (demand ${ledger.goodsDemand}, the malls can sell ${ledger.goodsCapacity} a day).`);
    } else if (suppliedMalls === 0 && malls > 0) {
      parts.push(unsuppliedMallsWhy.length ? `Nothing was sold: ${unsuppliedMallsWhy.join("; ")}.` : "Nothing was sold.");
    } else if (malls > 0 && ledger.goodsProduced > 0) {
      parts.push(`No buyers today — the settlers demand ${ledger.goodsDemand} goods a day.`);
    }
    if (ledger.grainRotted > 0) parts.push(`${ledger.grainRotted} grain rotted for lack of factories.`);
    if (ledger.goodsRotted > 0) parts.push(`${ledger.goodsRotted} goods rotted unsold.`);
  }
  if (ctx.people.has("cinema") || ctx.people.has("stadium")) {
    if (ledger.leisureRevenue > 0) {
      parts.push(`The cinemas and stadiums took ${fmt(ledger.leisureRevenue)} credits in leisure spending (${ledger.leisureUnits} units of 4 settlers).`);
    } else {
      parts.push("No leisure spending today — no cinema or stadium stands complete.");
    }
  }
  if (ctx.people.has("tourist_ship")) {
    parts.push(ledger.tourismRevenue > 0
      ? `The tourist ships earned ${fmt(ledger.tourismRevenue)} credits in tourism.`
      : "No tourist ships sailed today — none stands complete.");
  }
  if (ctx.people.has("car_mechanic")) {
    parts.push(ledger.mechanicRevenue > 0
      ? `The car mechanics earned ${fmt(ledger.mechanicRevenue)} credits in repairs.`
      : "No repairs were done today — a complete car mechanic and an open car park are needed.");
  }
  parts.push(
    `Upkeep claimed ${fmt(ledger.upkeep)} credits. Transport claimed ${fmt(ledger.transport)} — ${ledger.roadCost} for ${roads} road squares, ${ledger.haulCost} for haulage and ${ledger.commuteCost} in commutes.`
  );
  return say(
    `**Day ${state.day}.** ${parts.join(" ")} Net ${ledger.net >= 0 ? "+" : ""}${fmt(ledger.net)} credits. Treasury: **${fmt(state.credits)}**. ${nextGoal(ctx)}`
  );
}

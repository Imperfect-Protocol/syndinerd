/** `build a random town` — found (if needed) and raise one of every
 *  affordable work in a seed-shuffled order, deterministically. */
import { ASSETS, rulesFor } from "../../../buildings/registry";
import type { Building, BuildingKind } from "../../../buildings/spec";
import { FOUNDING_COST } from "../../../buildings/town-hall";
import { hash01 } from "../../world/rng";
import type { GodResult } from "../state";
import type { CommandContext } from "./context";
import { fmt, say } from "./format";
import { blockedReason, raiseBuilding } from "./build";

export function randomCity(ctx: CommandContext): GodResult {
  const state = ctx.plot.state;
  if (state.pending) state.pending = null;
  const lines: string[] = [];
  let spent = 0;
  const effects: GodResult["effects"] = { tilesChanged: false, creditsChanged: true, placed: undefined };

  // the founding stone, unless the town already stands
  if (!state.founded) {
    if (state.credits < FOUNDING_COST)
      return say(`Even a random founding needs **${fmt(FOUNDING_COST)} credits**, and the treasury holds ${fmt(state.credits)}.`);
    const dirs = ["at the east coast", "at the west shore", "on the northern coast", "by the southern water"];
    const where = dirs[Math.floor(hash01(state.seed, state.day) * dirs.length)];
    let spot = ctx.finder.findSpot(where, { preferWater: true, preferEast: /east/.test(where), kind: "town_hall" });
    // with large terrain features the starting window may hold no shore
    // at all — fall back to any dry ground rather than founding nothing
    if (!spot) spot = ctx.finder.findSpot("", { preferWater: false, preferEast: false, kind: "town_hall" });
    if (!spot) return say("I scanned the whole coast and found no dry ground for even a random founding.");
    state.credits -= FOUNDING_COST;
    spent += FOUNDING_COST;
    state.founded = true;
    raiseBuilding(ctx, "town_hall", spot.i, spot.j, spot.rot);
    effects.tilesChanged = true;
    lines.push(`a **Town Hall** rose ${where}`);
  }

  // one of EVERY work, in a seed-shuffled order, placed straight away
  const order = (Object.keys(ASSETS) as BuildingKind[])
    .filter((k) => k !== "town_hall")
    .map((k, n) => ({ k, h: hash01(state.seed + n * 7919, state.day + 1) }))
    .sort((a, b) => a.h - b.h)
    .map((e) => e.k);
  for (const kind of order) {
    const asset = ASSETS[kind];
    if (blockedReason(ctx, asset)) continue;
    if (state.credits < asset.cost) continue;
    const where = asset.needsWater ? "at the water's edge" : "";
    const spot = ctx.finder.findSpot(where, {
      preferWater: asset.needsWater,
      preferEast: false,
      kind,
      onWater: rulesFor(kind).onWater === true,
    });
    if (!spot) continue;
    if (ctx.validator.validate(asset, spot)) continue;
    state.credits -= asset.cost;
    spent += asset.cost;
    const building: Building = raiseBuilding(ctx, kind, spot.i, spot.j, spot.rot);
    effects.tilesChanged = true;
    effects.placed = building;
    lines.push(`a **${asset.label}**`);
  }

  if (!lines.length)
    return say("The random founding found no room and no coin — nothing was raised. Advance the days and try again.");

  lines.push(`**${fmt(spent)} credits** spent in all, ${fmt(state.credits)} remain in the treasury.`);
  const rising = state.buildings.filter((b) => !ctx.people.isComplete(b)).length;
  return say(
    `So it is written — a town raised in one breath: ${lines.slice(0, -1).join(", ")}. ${lines[lines.length - 1]} ` +
    (rising ? `The works are rising — ${rising} site(s) stand under construction, and nothing employing can be hired until the Town Hall stands. ` : "") +
    `\`advance day\` and watch the ledger move.`,
    effects
  );
}

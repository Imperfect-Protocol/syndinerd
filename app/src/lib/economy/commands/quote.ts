/** `how much for …` — quote one asset's cost, upkeep and build time. */
import { ASSETS } from "../../../buildings/registry";
import type { GodResult } from "../state";
import type { CommandContext } from "./context";
import { fmt, say } from "./format";
import { findAsset } from "./parser";
import { catalogue } from "./catalogue";

export function quoteFromText(ctx: CommandContext, text: string): GodResult {
  const asset = findAsset(text);
  if (!asset) return catalogue(ctx);
  const missing = asset.requires.filter((r) => !ctx.people.has(r)).map((r) => ASSETS[r].label);
  const prereq = missing.length ? ` It requires ${missing.join(" and ")} first.` : "";
  return say(
    `A **${asset.label}** costs **${fmt(asset.cost)} credits**, with ${asset.upkeep} credits/day upkeep and ${asset.buildDays} day(s) to raise.${prereq} Treasury: ${fmt(ctx.plot.state.credits)}.`
  );
}

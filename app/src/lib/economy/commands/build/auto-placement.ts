import { rulesFor } from "../../../../buildings/registry";
import type { AssetSpec } from "../../../../buildings/spec";
import type { GodResult } from "../../state";
import type { CommandContext } from "../context";
import { describeSpot, fmt, say } from "../format";
import { BuildingRaiser } from "./building-raiser";

/** Legacy auto-find: flavour locations like "at the east coast". */
export class AutoPlacement {
  private readonly raiser = new BuildingRaiser();

  place(ctx: CommandContext, asset: AssetSpec, rot: number, text: string): GodResult {
    const spot = ctx.finder.findSpot(text, {
      preferWater: asset.needsWater,
      preferEast: /east/.test(text),
      kind: asset.kind,
      onWater: rulesFor(asset.kind).onWater === true,
    });
    if (asset.needsWater && !spot) return this.waterFailureReply(asset);
    if (!spot) return say(`There is no free ground left for a ${asset.label}. The town is full.`);
    const invalid = ctx.validator.validate(asset, spot);
    if (invalid) return say(invalid);
    ctx.plot.state.credits -= asset.cost;
    const building = this.raiser.raise(ctx, asset.kind, spot.i, spot.j, spot.rot);
    return say(
      `The **${asset.label}** rises at the ${describeSpot(spot, ctx.plot.terrain)}. ${fmt(asset.cost)} credits spent; ${fmt(ctx.plot.state.credits)} remain in the treasury. It will stand complete in ${asset.buildDays} day(s).`,
      { placed: building, tilesChanged: true, creditsChanged: true }
    );
  }

  private waterFailureReply(asset: AssetSpec): GodResult {
    return say(rulesFor(asset.kind).onWater === true
      ? "There is no open water left for the boat to float in."
      : `The ${asset.label} demands water within reach, and I find none free. Free the shoreline first.`);
  }
}

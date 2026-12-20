import type { AssetSpec } from "../../../../buildings/spec";
import type { GodResult, PendingProposal } from "../../state";
import type { CommandContext } from "../context";
import { describeSpot, fmt, say } from "../format";
import { BuildingRaiser } from "./building-raiser";

/** The clicked spot for a building that awaits its ground. An invalid
 *  click keeps the pending alive so the player may point again. */
export class ClickPlacement {
  private readonly raiser = new BuildingRaiser();

  place(
    ctx: CommandContext,
    asset: AssetSpec,
    pending: PendingProposal & { kind: "place" },
    i: number,
    j: number
  ): GodResult {
    const rot = pending.rot >= 0 ? pending.rot : ctx.facing.chooseFacing(asset.kind, () => ({ i, j }));
    const spot = { i, j, rot };
    const invalid = ctx.validator.validate(asset, spot);
    if (invalid) return say(`${invalid} Point again — the ground is still yours to choose.`);
    ctx.plot.state.credits -= pending.cost;
    ctx.plot.state.pending = null;
    const building = this.raiser.raise(ctx, asset.kind, i, j, rot);
    return say(
      `The **${asset.label}** rises at the ${describeSpot(spot, ctx.plot.terrain)}. ${fmt(asset.cost)} credits spent; ${fmt(ctx.plot.state.credits)} remain in the treasury. It will stand complete in ${asset.buildDays} day(s).`,
      { placed: building, tilesChanged: true, creditsChanged: true }
    );
  }
}

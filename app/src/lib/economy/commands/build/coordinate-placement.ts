import { WORLD_SIZE } from "../../../world/terrain";
import { rotatedFootprint } from "../../../../buildings/registry";
import type { AssetSpec } from "../../../../buildings/spec";
import type { GodResult } from "../../state";
import type { CommandContext } from "../context";
import { describeSpot, fmt, say } from "../format";
import { BuildingRaiser } from "./building-raiser";

/** Exact-coordinate placement (see BuildCommand for the scheme). */
export class CoordinatePlacement {
  private readonly raiser = new BuildingRaiser();

  place(
    ctx: CommandContext,
    asset: AssetSpec,
    rotRequest: number,
    a: number,
    b: number
  ): GodResult {
    const size = WORLD_SIZE;
    if (!Number.isFinite(a) || !Number.isFinite(b) || a < 1 || b < 1 || a > size || b > size) {
      return say(`The plot is ${size}×${size}. Coordinates run 1 to ${size}, with 1,1 at the north-east corner — try \`build ${asset.label.toLowerCase()} at 5,5\`.`);
    }
    const anchorFor = (rot: number): { i: number; j: number } => {
      const [rw] = rotatedFootprint(asset.kind, rot);
      return { i: size - a - rw + 1, j: b - 1 };
    };
    const rot = rotRequest >= 0 ? rotRequest : ctx.facing.chooseFacing(asset.kind, anchorFor);
    const spot = { ...anchorFor(rot), rot };
    const invalid = ctx.validator.validate(asset, spot);
    if (invalid) return say(invalid);
    ctx.plot.state.credits -= asset.cost;
    const building = this.raiser.raise(ctx, asset.kind, spot.i, spot.j, rot);
    return say(
      `The **${asset.label}** rises at ${a},${b} — the ${describeSpot(spot, ctx.plot.terrain)}. ${fmt(asset.cost)} credits spent; ${fmt(ctx.plot.state.credits)} remain in the treasury. It will stand complete in ${asset.buildDays} day(s).`,
      { placed: building, tilesChanged: true, creditsChanged: true }
    );
  }
}

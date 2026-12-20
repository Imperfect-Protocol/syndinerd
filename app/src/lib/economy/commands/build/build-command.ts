import { ASSETS } from "../../../../buildings/registry";
import type { AssetSpec } from "../../../../buildings/spec";
import type { GodResult } from "../../state";
import { facingName, facingRot } from "../../placement/facing";
import type { CommandContext } from "../context";
import { fmt, say } from "../format";
import { findAsset } from "../parser";
import { PrerequisiteGate } from "./prerequisite-gate";
import { CoordinatePlacement } from "./coordinate-placement";
import { AutoPlacement } from "./auto-placement";

/** Build by pointing. Two forms:
 *  - `build a house at 5,3` — exact spot on the 48×48 plot. Coordinates
 *    are 1-based with (1,1) at the plot's NORTH-EAST corner: the first
 *    number counts tiles westward from the east edge, the second
 *    southward from the north edge; the building's north-east footprint
 *    corner sits on the named tile.
 *  - `build a house` — the player clicks the ground (like founding).
 *  `build a house at the coast` (words, no digits) keeps the legacy
 *  auto-find. Cost and prerequisites are checked before pointing. */
export class BuildCommand {
  private readonly gate = new PrerequisiteGate();

  run(ctx: CommandContext, text: string): GodResult {
    const asset = findAsset(text);
    if (!asset) return this.unknownAssetReply();
    if (!ctx.plot.state.founded) return this.unfoundedReply(asset);
    const reason = this.gate.blockedReason(ctx, asset);
    if (reason) return say(reason);
    if (ctx.plot.state.credits < asset.cost) return this.insufficientCreditsReply(ctx, asset);
    const rot = /\bfacing\b/.test(text) ? facingRot(text) : -1;
    const coords = text.match(/at\s+(\d+)\s*[, ]\s*(\d+)/);
    if (coords) return new CoordinatePlacement().place(ctx, asset, rot, Number(coords[1]), Number(coords[2]));
    if (/\bat\b/.test(text)) return new AutoPlacement().place(ctx, asset, rot < 0 ? 0 : rot, text);
    return this.beginPending(ctx, asset, rot);
  }

  private unknownAssetReply(): GodResult {
    return say(
      `Name the thing you want raised. I can raise: ${Object.values(ASSETS).map((a) => a.label).join(", ")}.`
    );
  }

  private unfoundedReply(asset: AssetSpec): GodResult {
    return say(
      `No town exists yet for a ${asset.label} to belong to. Raise the Town Hall first — \`build town hall\`, then click a spot.`,
      {}
    );
  }

  private insufficientCreditsReply(ctx: CommandContext, asset: AssetSpec): GodResult {
    return say(
      `A ${asset.label} costs **${fmt(asset.cost)} credits**; the treasury holds only ${fmt(ctx.plot.state.credits)}. The settlers must earn more — \`advance day\`.`
    );
  }

  private beginPending(ctx: CommandContext, asset: AssetSpec, rot: number): GodResult {
    ctx.plot.state.pending = { kind: "place", rot, cost: asset.cost, asset: asset.kind };
    return say(
      `Point at the ground for the **${asset.label}**${rot >= 0 ? `, facing ${facingName(rot)}` : " — it will face the nearest road"}: hover to preview the footprint, then click to raise it for **${fmt(asset.cost)} credits**. For an exact spot, \`build ${asset.label.toLowerCase()} at 5,5\` (1,1 is the plot's north-east corner).`,
      { select: { kind: asset.kind, rot: rot < 0 ? 0 : rot, autoFacing: rot < 0 } }
    );
  }
}

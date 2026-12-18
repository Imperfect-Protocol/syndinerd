/** The build family: `build <kind> [at x y]` (exact coords, legacy
 *  auto-find, or a pending select for the click), the click placement,
 *  the prerequisites gate, and raising a building (id + bookkeeping +
 *  footprint + plaza + road). */
import { WORLD_SIZE } from "../../world/terrain";
import { ASSETS, rotatedFootprint, rulesFor } from "../../../buildings/registry";
import type { AssetSpec, Building, BuildingKind } from "../../../buildings/spec";
import type { GodResult, PendingProposal } from "../state";
import { placementContextFor } from "../placement/spot-validator";
import { stampFootprint } from "../placement/plot";
import { facingName, facingRot } from "../placement/facing";
import type { CommandContext } from "./context";
import { describeSpot, fmt, say } from "./format";
import { findAsset } from "./parser";

/** Raise a building: allocate its id, run the kind's onPlaced rule, push
 *  it to the ledger, stamp its footprint and lay its plaza + road. */
export function raiseBuilding(ctx: CommandContext, kind: BuildingKind, i: number, j: number, rot: number): Building {
  const state = ctx.plot.state;
  const b: Building = { id: state.nextId++, kind, i, j, rot, placedDay: state.day };
  rulesFor(kind).onPlaced?.(placementContextFor(ctx.plot), b);
  state.buildings.push(b);
  stampFootprint(ctx.plot, b);
  ctx.plaza.layPlaza(b);
  ctx.road.layRoad(b);
  return b;
}

/** Prerequisites, people and per-population caps for an asset. */
export function blockedReason(ctx: CommandContext, asset: AssetSpec): string | null {
  const missing = asset.requires.filter((r) => !ctx.people.has(r)).map((r) => ASSETS[r].label);
  if (missing.length) return `${asset.label} requires ${missing.join(" and ")} first.`;
  const need = asset.people ?? 0;
  const people = ctx.people.population();
  const working = ctx.people.committed();
  if (need > 0 && working + need > people)
    return `The ${asset.label} employs **${need} people**, but only ${people - working} of the town's ${people} are free (${working} already working or reserved). Build houses — each houses 8.`;
  const per = asset.peoplePer ?? 0;
  if (per > 0) {
    // the requirement gates the FIRST one; every further one needs
    // `per` more people ("max 1 per 120 people" = the 2nd market at
    // 132 with a 12-people requirement, not at 120)
    const allowed = 1 + Math.floor(Math.max(0, people - need) / per);
    const have = ctx.people.count(asset.kind);
    if (have >= allowed) {
      const next = need + allowed * per;
      return `The town of ${people} can support **${allowed} ${asset.label}${allowed === 1 ? "" : "s"}** — the next one at ${next} people. It already holds ${have}. Grow the town first.`;
    }
  }
  return null;
}

/** Build by pointing. Two forms:
 *  - `build a house at 5,3` — exact spot on the 48×48 plot. Coordinates
 *    are 1-based with (1,1) at the plot's NORTH-EAST corner: the first
 *    number counts tiles westward from the east edge, the second
 *    southward from the north edge; the building's north-east footprint
 *    corner sits on the named tile.
 *  - `build a house` — the player clicks the ground (like founding).
 *  `build a house at the coast` (words, no digits) keeps the legacy
 *  auto-find. Cost and prerequisites are checked before pointing. */
export function buildFromText(ctx: CommandContext, text: string): GodResult {
  const state = ctx.plot.state;
  const asset = findAsset(text);
  if (!asset)
    return say(
      `Name the thing you want raised. I can raise: ${Object.values(ASSETS).map((a) => a.label).join(", ")}.`
    );
  if (!state.founded)
    return say(
      `No town exists yet for a ${asset.label} to belong to. Raise the Town Hall first — \`build town hall\`, then click a spot.`,
      { }
    );
  const reason = blockedReason(ctx, asset);
  if (reason) return say(reason);
  if (state.credits < asset.cost)
    return say(
      `A ${asset.label} costs **${fmt(asset.cost)} credits**; the treasury holds only ${fmt(state.credits)}. The settlers must earn more — \`advance day\`.`
    );
  // an explicit "facing north/east/…" is honoured; otherwise the front
  // turns towards the nearest road
  const rot = /\bfacing\b/.test(text) ? facingRot(text) : -1;

  const coords = text.match(/at\s+(\d+)\s*[, ]\s*(\d+)/);
  if (coords) return placeAtCoords(ctx, asset, rot, Number(coords[1]), Number(coords[2]));
  if (/\bat\b/.test(text)) return placeAuto(ctx, asset, rot < 0 ? 0 : rot, text);

  state.pending = { kind: "place", rot, cost: asset.cost, asset: asset.kind };
  return say(
    `Point at the ground for the **${asset.label}**${rot >= 0 ? `, facing ${facingName(rot)}` : " — it will face the nearest road"}: hover to preview the footprint, then click to raise it for **${fmt(asset.cost)} credits**. For an exact spot, \`build ${asset.label.toLowerCase()} at 5,5\` (1,1 is the plot's north-east corner).`,
    { select: { kind: asset.kind, rot: rot < 0 ? 0 : rot, autoFacing: rot < 0 } }
  );
}

/** Exact-coordinate placement (see buildFromText for the scheme). */
export function placeAtCoords(ctx: CommandContext, asset: AssetSpec, rotRequest: number, a: number, b: number): GodResult {
  const size = WORLD_SIZE;
  if (!Number.isFinite(a) || !Number.isFinite(b) || a < 1 || b < 1 || a > size || b > size)
    return say(`The plot is ${size}×${size}. Coordinates run 1 to ${size}, with 1,1 at the north-east corner — try \`build ${asset.label.toLowerCase()} at 5,5\`.`);
  const anchorFor = (rot: number): { i: number; j: number } => {
    const [rw] = rotatedFootprint(asset.kind, rot);
    return { i: size - a - rw + 1, j: b - 1 };
  };
  const rot = rotRequest >= 0 ? rotRequest : ctx.facing.chooseFacing(asset.kind, anchorFor);
  const spot = { ...anchorFor(rot), rot };
  const invalid = ctx.validator.validate(asset, spot);
  if (invalid) return say(invalid);
  ctx.plot.state.credits -= asset.cost;
  const building: Building = raiseBuilding(ctx, asset.kind, spot.i, spot.j, rot);
  return say(
    `The **${asset.label}** rises at ${a},${b} — the ${describeSpot(spot, ctx.plot.terrain)}. ${fmt(asset.cost)} credits spent; ${fmt(ctx.plot.state.credits)} remain in the treasury. It will stand complete in ${asset.buildDays} day(s).`,
    { placed: building, tilesChanged: true, creditsChanged: true }
  );
}

/** Legacy auto-find: flavour locations like "at the east coast". */
export function placeAuto(ctx: CommandContext, asset: AssetSpec, rot: number, text: string): GodResult {
  const spot = ctx.finder.findSpot(text, {
    preferWater: asset.needsWater,
    preferEast: /east/.test(text),
    kind: asset.kind,
    onWater: rulesFor(asset.kind).onWater === true,
  });
  if (asset.needsWater && !spot)
    return say(rulesFor(asset.kind).onWater === true
      ? "There is no open water left for the boat to float in."
      : `The ${asset.label} demands water within reach, and I find none free. Free the shoreline first.`);
  if (!spot) return say(`There is no free ground left for a ${asset.label}. The town is full.`);
  const invalid = ctx.validator.validate(asset, spot);
  if (invalid) return say(invalid);
  ctx.plot.state.credits -= asset.cost;
  const building: Building = raiseBuilding(ctx, asset.kind, spot.i, spot.j, spot.rot);
  return say(
    `The **${asset.label}** rises at the ${describeSpot(spot, ctx.plot.terrain)}. ${fmt(asset.cost)} credits spent; ${fmt(ctx.plot.state.credits)} remain in the treasury. It will stand complete in ${asset.buildDays} day(s).`,
    { placed: building, tilesChanged: true, creditsChanged: true }
  );
}

/** The clicked spot for a building that awaits its ground. An invalid
 *  click keeps the pending alive so the player may point again. */
export function placeClicked(ctx: CommandContext, asset: AssetSpec, pending: PendingProposal & { kind: "place" }, i: number, j: number): GodResult {
  const rot = pending.rot >= 0 ? pending.rot : ctx.facing.chooseFacing(asset.kind, () => ({ i, j }));
  const spot = { i, j, rot };
  const invalid = ctx.validator.validate(asset, spot);
  if (invalid) return say(`${invalid} Point again — the ground is still yours to choose.`);
  ctx.plot.state.credits -= pending.cost;
  ctx.plot.state.pending = null;
  const building: Building = raiseBuilding(ctx, asset.kind, i, j, rot);
  return say(
    `The **${asset.label}** rises at the ${describeSpot(spot, ctx.plot.terrain)}. ${fmt(asset.cost)} credits spent; ${fmt(ctx.plot.state.credits)} remain in the treasury. It will stand complete in ${asset.buildDays} day(s).`,
    { placed: building, tilesChanged: true, creditsChanged: true }
  );
}

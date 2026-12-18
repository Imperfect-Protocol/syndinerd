import { TILE } from "../lib/world/terrain";
import { roadStripTiles, rotatedDims } from "./geometry";
import {
  boxes,
  BROWN,
  WOOD,
  type AssetSpec,
  type BuildingTemplate,
  type KindRules,
  type PlacementContext,
  type Spot,
} from "./spec";

export const spec: AssetSpec = {
  kind: "dock",
  label: "Dock",
  cost: 800,
  upkeep: 4,
  requires: ["town_hall"],
  needsWater: true,
  people: 2,
  peoplePer: 12,
  buildDays: 1,
  description: "Must touch the water, road side on dry land. Berths for 4 boats.",
};

export const template: BuildingTemplate = {
  w: 1,
  d: 1,
  boxes: boxes([
    [0, 0, 1, 1, 0, 0.12, WOOD],
    [0.68, 0.68, 0.26, 0.26, 0.12, 0.3, BROWN],
  ]),
  wedges: [],
};

export const aliases = ["dock", "pier", "harbour", "harbor"];

/** The dock's road side must stand on dry land — the road may never run
 *  into the water. The road strip is one tile beyond the front plaza. */
export function roadSideInvalid(ctx: PlacementContext, spot: Spot): string | null {
  const [rw, rh] = rotatedDims(template, spot.rot);
  for (const [x, y] of roadStripTiles(spot, rw, rh)) {
    if (x < 0 || y < 0 || x >= ctx.size || y >= ctx.size || ctx.tiles[y * ctx.size + x] === TILE.WATER)
      return "The dock's road side must stand on dry land — it will face away from the water.";
  }
  return null;
}

export const rules: KindRules = {
  validate: (ctx, spot) => roadSideInvalid(ctx, spot),
};

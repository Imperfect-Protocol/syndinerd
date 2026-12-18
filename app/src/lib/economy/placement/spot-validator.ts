/** Why a building cannot stand at a local spot: the generic footprint +
 *  front-plaza checks (bounds, dry, free of buildings/plazas/roads, water
 *  within reach where the asset needs it), then the kind's own rule from
 *  the building registry. */
import { TILE, isBuildable, isWater } from "../../world/terrain";
import { frontOffset } from "../../../buildings/geometry";
import { rotatedFootprint, rulesFor } from "../../../buildings/registry";
import type { AssetSpec, PlacementContext, Spot } from "../../../buildings/spec";
import type { Plot } from "./plot";

/** The town facts a kind's placement rule judges against — explicit
 *  view over the plot's bitmaps and ledger. */
export function placementContextFor(plot: Plot): PlacementContext {
  return {
    size: plot.terrain.size,
    tiles: plot.terrain.tiles,
    occ: plot.occ,
    buildings: plot.state.buildings,
    footprint: rotatedFootprint,
  };
}

export class SpotValidator {
  constructor(private readonly plot: Plot) {}

  validate(asset: AssetSpec, spot: Spot): string | null {
    const plot = this.plot;
    const rules = rulesFor(asset.kind);
    const onWater = rules.onWater === true;
    const size = plot.terrain.size;
    const [rw, rh] = rotatedFootprint(asset.kind, spot.rot);

    const tiles: Array<[number, number]> = [];
    for (let y = spot.j; y < spot.j + rh; y++) {
      for (let x = spot.i; x < spot.i + rw; x++) tiles.push([x, y]);
    }
    if (!onWater) {
      const [fx, fy] = frontOffset(spot.rot);
      const across = fx !== 0 ? rh : rw;
      for (let a = 0; a < across; a++) {
        tiles.push([
          fx > 0 ? spot.i + rw : fx < 0 ? spot.i - 1 : spot.i + a,
          fy > 0 ? spot.j + rh : fy < 0 ? spot.j - 1 : spot.j + a,
        ]);
      }
    }

    let waterNear = false;
    for (const [x, y] of tiles) {
      if (x < 0 || y < 0 || x >= size || y >= size)
        return `That spot does not fit inside the bright ${size}×${size} plot with its plaza. Choose another.`;
      const idx = y * size + x;
      const t = plot.terrain.tiles[idx];
      if (onWater) {
        if (plot.occ[idx] === 1 || t !== TILE.WATER)
          return "The boat needs free open water under every tile of it. Point at the sea.";
      } else if (plot.occ[idx] === 1 || plot.plazaBits[idx] === 1 || t === TILE.ROAD || !isBuildable(plot.terrain, x, y)) {
        return "That ground is taken — a building, a plaza or a road stands there, or it is water.";
      }
      if (
        isWater(plot.terrain, x - 1, y) || isWater(plot.terrain, x + 1, y) ||
        isWater(plot.terrain, x, y - 1) || isWater(plot.terrain, x, y + 1)
      ) waterNear = true;
    }
    if (asset.needsWater && !onWater && !waterNear)
      return `The ${asset.label} demands water within reach, and none touches that spot.`;
    const refusal = rules.validate?.(placementContextFor(plot), spot) ?? null;
    if (refusal) return refusal;
    return null;
  }
}

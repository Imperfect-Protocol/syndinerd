/** Why a building cannot stand at a local spot: the generic footprint +
 *  front-plaza checks (bounds, dry, free of buildings/plazas/roads, water
 *  within reach where the asset needs it), then the kind's own rule from
 *  the building registry. */
import { TILE, isBuildable, isWater } from "../../world/terrain";
import { rotatedFootprint, rulesFor } from "../../../buildings/registry";
import type { AssetSpec, PlacementContext, Spot } from "../../../buildings/spec";
import type { Plot } from "./plot";
import { PlacementFootprint } from "./placement-footprint";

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
    const rules = rulesFor(asset.kind);
    const onWater = rules.onWater === true;
    const tiles = onWater
      ? PlacementFootprint.footprintTiles(asset.kind, spot.rot, spot.i, spot.j)
      : PlacementFootprint.withFrontPlaza(asset.kind, spot.rot, spot.i, spot.j);
    const waterNear = this.scanTiles(tiles, onWater);
    if (typeof waterNear === "string") return waterNear;
    if (asset.needsWater && !onWater && !waterNear) {
      return `The ${asset.label} demands water within reach, and none touches that spot.`;
    }
    return rules.validate?.(placementContextFor(this.plot), spot) ?? null;
  }

  private scanTiles(tiles: Array<[number, number]>, onWater: boolean): boolean | string {
    let waterNear = false;
    for (const [x, y] of tiles) {
      const error = this.tileError(x, y, onWater);
      if (error) return error;
      if (this.waterTouches(x, y)) waterNear = true;
    }
    return waterNear;
  }

  private tileError(x: number, y: number, onWater: boolean): string | null {
    const plot = this.plot;
    const size = plot.terrain.size;
    if (x < 0 || y < 0 || x >= size || y >= size) {
      return `That spot does not fit inside the bright ${size}×${size} plot with its plaza. Choose another.`;
    }
    const idx = y * size + x;
    const tile = plot.terrain.tiles[idx];
    if (onWater) {
      if (plot.occ[idx] === 1 || tile !== TILE.WATER) {
        return "The boat needs free open water under every tile of it. Point at the sea.";
      }
      return null;
    }
    const blocked = plot.occ[idx] === 1 || plot.plazaBits[idx] === 1 ||
      tile === TILE.ROAD || !isBuildable(plot.terrain, x, y);
    return blocked ? "That ground is taken — a building, a plaza or a road stands there, or it is water." : null;
  }

  private waterTouches(x: number, y: number): boolean {
    const terrain = this.plot.terrain;
    return isWater(terrain, x - 1, y) || isWater(terrain, x + 1, y) ||
      isWater(terrain, x, y - 1) || isWater(terrain, x, y + 1);
  }
}

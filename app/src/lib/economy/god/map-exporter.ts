import { WORLD_SIZE } from "../../world/terrain";
import type { Plot } from "../placement/plot";

export interface EconomyMaps {
  tiles: Uint8Array;
  buildings: Uint8Array;
  index: Int32Array;
}

/** Exports copies of the bitmaps placements check, so the agent reasons
 *  over the same square-for-square facts as the God. */
export class MapExporter {
  constructor(private readonly plot: Plot) {}

  export(): EconomyMaps {
    const size = WORLD_SIZE;
    const tiles = new Uint8Array(size * size);
    const buildings = new Uint8Array(size * size);
    const index = new Int32Array(size * size);
    for (let idx = 0; idx < size * size; idx++) {
      tiles[idx] = this.plot.terrain.tiles[idx];
      buildings[idx] = this.plot.occ[idx];
      index[idx] = this.plot.bids[idx];
    }
    return { tiles, buildings, index };
  }
}

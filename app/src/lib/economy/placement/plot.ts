/** The explicit inputs every placement rule reads: the terrain window,
 *  the ledger state, the tile bitmaps and the vertex-height law. God owns
 *  the instance; the placement modules borrow it. */
import type { Terrain } from "../../world/terrain";
import type { BuildingKind } from "../../../buildings/spec";
import { rotatedFootprint } from "../../../buildings/registry";
import type { EconomyState } from "../state";
import type { VertexHeights } from "./vertex-heights";

export interface Plot {
  terrain: Terrain;
  state: EconomyState;
  /** Occupancy: 1 where a building's or boat's footprint stands. */
  occ: Uint8Array;
  /** Plaza concrete: 1 where a front plaza is sacred ground. */
  plazaBits: Uint8Array;
  /** Per-tile building ids for O(1) hover lookups (0 = empty). */
  bids: Int32Array;
  /** The per-vertex heightmap law (49×49). */
  vheights: VertexHeights;
}

/** Stamp a building's footprint tiles in the occupancy + id bitmaps. */
export function stampFootprint(
  plot: Plot,
  b: { id: number; kind: BuildingKind; i: number; j: number; rot: number }
): void {
  const [rw, rh] = rotatedFootprint(b.kind, b.rot);
  const size = plot.terrain.size;
  for (let y = b.j; y < b.j + rh; y++) {
    for (let x = b.i; x < b.i + rw; x++) {
      if (x < 0 || y < 0 || x >= size || y >= size) continue;
      plot.occ[y * size + x] = 1;
      if (b.id >= 1) plot.bids[y * size + x] = b.id;
    }
  }
}

/** Clear a building's footprint tiles from the occupancy + id bitmaps. */
export function unstampFootprint(
  plot: Plot,
  b: { id: number; kind: BuildingKind; i: number; j: number; rot: number }
): void {
  const [rw, rh] = rotatedFootprint(b.kind, b.rot);
  const size = plot.terrain.size;
  for (let y = b.j; y < b.j + rh; y++) {
    for (let x = b.i; x < b.i + rw; x++) {
      if (x < 0 || y < 0 || x >= size || y >= size) continue;
      plot.occ[y * size + x] = 0;
      if (plot.bids[y * size + x] === b.id) plot.bids[y * size + x] = 0;
    }
  }
}

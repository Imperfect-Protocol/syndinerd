/** The per-vertex heightmap law (49×49): the procedural field cut by the
 *  vertex law — each building/plaza/road square overwrites its four
 *  corner vertices with its terrace/level height. The client checks
 *  placements against this; a rebuilt God replays it from the ledger. */
import { TILE, patchHeights, WORLD_SIZE } from "../../world/terrain";
import type { Building } from "../../../buildings/spec";
import { rotatedFootprint, rulesFor } from "../../../buildings/registry";
import { frontPlazaTilesOf } from "./plaza";

export class VertexHeights {
  private v: Float32Array;

  constructor(seed: number, originI: number, originJ: number) {
    this.v = patchHeights(seed, originI, originJ);
  }

  /** Fresh procedural 49×49 vertex heights for a window. */
  reset(seed: number, originI: number, originJ: number): void {
    this.v = patchHeights(seed, originI, originJ);
  }

  /** The per-vertex patch heightmap (49×49, row-major). */
  patch(): Float32Array {
    return this.v;
  }

  /** min of a square's four corner vertices (its height by law). */
  minSquare(x: number, y: number): number {
    const V = WORLD_SIZE + 1;
    let z = Infinity;
    for (let dy = 0; dy < 2; dy++) {
      for (let dx = 0; dx < 2; dx++) {
        const vx = x + dx;
        const vy = y + dy;
        if (vx < 0 || vy < 0 || vx > WORLD_SIZE || vy > WORLD_SIZE) continue;
        z = Math.min(z, this.v[vy * V + vx]);
      }
    }
    return z;
  }

  /** Overwrite a square's four corner vertices with z. */
  overwriteSquare(x: number, y: number, z: number): void {
    const V = WORLD_SIZE + 1;
    for (let dy = 0; dy < 2; dy++) {
      for (let dx = 0; dx < 2; dx++) {
        const vx = x + dx;
        const vy = y + dy;
        if (vx < 0 || vy < 0 || vx > WORLD_SIZE || vy > WORLD_SIZE) continue;
        this.v[vy * V + vx] = z;
      }
    }
  }

  overwriteSquares(squares: Array<[number, number]>, z: number): void {
    for (const [x, y] of squares) this.overwriteSquare(x, y, z);
  }

  /** Replay every placement's vertex overwrites from the ledger — the
   *  same law layPlaza/layRoad apply live, in placement order (buildings
   *  by id, then the road squares row-major). */
  replay(buildings: readonly Building[], tiles: Uint8Array): void {
    for (const b of buildings) {
      if (rulesFor(b.kind).onWater === true) continue;
      const [rw, rh] = rotatedFootprint(b.kind, b.rot);
      const squares: Array<[number, number]> = [];
      for (let y = b.j; y < b.j + rh; y++) {
        for (let x = b.i; x < b.i + rw; x++) squares.push([x, y]);
      }
      for (const [x, y] of frontPlazaTilesOf(b.kind, { i: b.i, j: b.j, rot: b.rot })) squares.push([x, y]);
      // the base is the min over the footprint's vertices, as live
      let base = Infinity;
      for (let y = b.j; y < b.j + rh; y++) {
        for (let x = b.i; x < b.i + rw; x++) base = Math.min(base, this.minSquare(x, y));
      }
      base = Math.min(1, Math.max(0, base));
      this.overwriteSquares(squares, base);
    }
    const size = WORLD_SIZE;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        if (tiles[y * size + x] !== TILE.ROAD) continue;
        const z = this.minSquare(x, y);
        if (!Number.isFinite(z)) continue;
        this.overwriteSquare(x, y, z);
      }
    }
  }
}

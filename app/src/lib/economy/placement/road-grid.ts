import { TILE, WORLD_SIZE } from "../../world/terrain";
import type { Plot } from "./plot";

/** Road paintability over the plot's bitmaps, including the candidate
 *  building's not-yet-laid plaza tiles and the tiles already planned. */
export class RoadGrid {
  readonly planned = new Set<number>();
  private readonly extra: Set<number>;

  constructor(private readonly plot: Plot, extraPlazas: number[]) {
    this.extra = new Set<number>(extraPlazas);
  }

  canRoad(x: number, y: number): boolean {
    const size = WORLD_SIZE;
    if (x < 0 || y < 0 || x >= size || y >= size) return false;
    const idx = y * size + x;
    return this.plot.occ[idx] !== 1 && this.plot.plazaBits[idx] !== 1 &&
      !this.extra.has(idx) && this.plot.terrain.tiles[idx] !== TILE.WATER;
  }

  makesWide(x: number, y: number): boolean {
    for (const [ox, oy] of [[-1, 0], [0, 0], [-1, -1], [0, -1]] as Array<[number, number]>) {
      if (this.formsSquare(x + ox, y + oy, x, y)) return true;
    }
    return false;
  }

  paintable(x: number, y: number): boolean {
    return this.canRoad(x, y) && !this.makesWide(x, y);
  }

  mark(x: number, y: number): void {
    this.planned.add(y * WORLD_SIZE + x);
  }

  private formsSquare(qx: number, qy: number, x: number, y: number): boolean {
    for (let dy = 0; dy < 2; dy++) {
      for (let dx = 0; dx < 2; dx++) {
        const px = qx + dx;
        const py = qy + dy;
        if (px === x && py === y) continue;
        if (!this.isRoadOrPlanned(px, py)) return false;
      }
    }
    return true;
  }

  private isRoadOrPlanned(x: number, y: number): boolean {
    if (x < 0 || y < 0 || x >= WORLD_SIZE || y >= WORLD_SIZE) return false;
    const idx = y * WORLD_SIZE + x;
    return this.plot.terrain.tiles[idx] === TILE.ROAD || this.planned.has(idx);
  }
}

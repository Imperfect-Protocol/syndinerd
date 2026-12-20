import { TILE, WORLD_SIZE } from "../../world/terrain";
import type { Plot } from "./plot";
import type { RoadGrid } from "./road-grid";

/** Pure road pathfinding over a RoadGrid: fast L-split connection with
 *  a breadth-first fallback around obstacles. */
export class RoadPathfinder {
  constructor(
    private readonly grid: RoadGrid,
    private readonly plot: Plot
  ) {}

  /** Walk straight toward the target; when an obstacle blocks the way,
   *  split BEFORE it and try the two L detours, keeping the shorter.
   *  Reaching any road tile ends the connection. */
  connectRoad(
    x1: number, y1: number, x2: number, y2: number,
    depth: number
  ): Array<[number, number]> | null {
    if (depth < 0 || (x1 === x2 && y1 === y2)) return null;
    if (x1 !== x2 && y1 !== y2) return this.connectDiagonal(x1, y1, x2, y2, depth);
    return this.walkAligned(x1, y1, x2, y2, depth);
  }

  /** An L route: first aligned leg to the corner, then the second leg. */
  connectRoadL(
    x1: number, y1: number, cx: number, cy: number, x2: number, y2: number,
    depth: number
  ): Array<[number, number]> | null {
    if (depth < 0) return null;
    const first = this.connectRoad(x1, y1, cx, cy, depth);
    if (!first) return null;
    const second = this.connectRoad(cx, cy, x2, y2, depth);
    return second ? [...first, ...second] : null;
  }

  /** When the L-split finds no route, a plain breadth-first walk over
   *  paintable ground finds the long way around to the nearest road. */
  bfsRoad(sx: number, sy: number): Array<[number, number]> | null {
    const size = WORLD_SIZE;
    const start = sy * size + sx;
    const search = new RoadBfsSearch(this.plot, this.grid, start);
    return search.run();
  }

  private connectDiagonal(
    x1: number, y1: number, x2: number, y2: number, depth: number
  ): Array<[number, number]> | null {
    const a = this.connectRoadL(x1, y1, x1, y2, x2, y2, depth);
    const b = this.connectRoadL(x1, y1, x2, y1, x2, y2, depth);
    if (!a) return b;
    if (!b) return a;
    return a.length <= b.length ? a : b;
  }

  private walkAligned(
    x1: number, y1: number, x2: number, y2: number, depth: number
  ): Array<[number, number]> | null {
    const size = WORLD_SIZE;
    const tiles0 = this.plot.terrain.tiles;
    const dx = Math.sign(x2 - x1);
    const dy = Math.sign(y2 - y1);
    const tiles: Array<[number, number]> = [];
    let cx = x1;
    let cy = y1;
    for (;;) {
      cx += dx;
      cy += dy;
      if (cx < 0 || cy < 0 || cx >= size || cy >= size) return null;
      const idx = cy * size + cx;
      if (tiles0[idx] === TILE.ROAD) return tiles;
      if (!this.grid.paintable(cx, cy)) {
        return this.detourAround(x1, y1, cx, cy, dx, dy, x2, y2, depth, tiles);
      }
      tiles.push([cx, cy]);
      if (cx === x2 && cy === y2) return tiles;
    }
  }

  private detourAround(
    x1: number, y1: number, cx: number, cy: number, dx: number, dy: number,
    x2: number, y2: number, depth: number, prefix: Array<[number, number]>
  ): Array<[number, number]> | null {
    if (depth === 0) return null;
    const px = cx - dx;
    const py = cy - dy;
    if (px === x1 && py === y1) return null;
    const a = this.connectRoadL(px, py, px, y2, x2, y2, depth - 1);
    const b = this.connectRoadL(px, py, x2, py, x2, y2, depth - 1);
    const best = !a ? b : !b ? a : a.length <= b.length ? a : b;
    return best ? [...prefix, ...best] : null;
  }
}

/** The breadth-first fallback search; a separate class keeps the path
 *  reconstruction and frontier bookkeeping out of the L-split planner. */
class RoadBfsSearch {
  private readonly size = WORLD_SIZE;
  private readonly prev = new Map<number, number>();
  private readonly seen: Set<number>;

  constructor(
    private readonly plot: Plot,
    private readonly grid: RoadGrid,
    private readonly start: number
  ) {
    this.seen = new Set<number>([start]);
  }

  run(): Array<[number, number]> | null {
    const goal = this.search();
    if (goal < 0) return null;
    return this.reconstruct(goal);
  }

  private search(): number {
    let frontier = [this.start];
    while (frontier.length) {
      const next: number[] = [];
      for (const cur of frontier) {
        const goal = this.expand(cur, next);
        if (goal >= 0) return goal;
      }
      frontier = next;
    }
    return -1;
  }

  private expand(cur: number, next: number[]): number {
    const cx = cur % this.size;
    const cy = (cur / this.size) | 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as Array<[number, number]>) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= this.size || ny >= this.size) continue;
      const idx = ny * this.size + nx;
      if (this.seen.has(idx)) continue;
      if (this.plot.terrain.tiles[idx] === TILE.ROAD) {
        this.prev.set(idx, cur);
        return idx;
      }
      if (!this.grid.paintable(nx, ny)) continue;
      this.seen.add(idx);
      this.prev.set(idx, cur);
      next.push(idx);
    }
    return -1;
  }

  private reconstruct(goal: number): Array<[number, number]> {
    const path: Array<[number, number]> = [];
    for (let cur = this.prev.get(goal)!; cur !== this.start; cur = this.prev.get(cur)!) {
      path.push([cur % this.size, (cur / this.size) | 0]);
    }
    path.reverse();
    return path;
  }
}

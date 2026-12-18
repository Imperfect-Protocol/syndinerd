/** The road planner: the 1-deep front strip, the connection path to the
 *  road network (fast L-split first, BFS fallback), laying the road tiles
 *  with their flat cuts, and road distances (Chebyshev and BFS). */
import { TILE, FLATS_CAPACITY, WORLD_SIZE } from "../../world/terrain";
import { roadStripTiles as roadStripTilesFor } from "../../../buildings/geometry";
import { rotatedFootprint, rulesFor } from "../../../buildings/registry";
import type { Building, BuildingKind } from "../../../buildings/spec";
import type { Plot } from "./plot";

export class RoadPlanner {
  constructor(private readonly plot: Plot) {}

  /** The one-tile-deep road strip just beyond the front plaza — the
   *  same geometry layRoad paints and the placement preview shows. */
  stripOf(b: { i: number; j: number; kind: BuildingKind; rot: number }): Array<[number, number]> {
    const [rw, rh] = rotatedFootprint(b.kind, b.rot);
    return roadStripTilesFor({ i: b.i, j: b.j, rot: b.rot }, rw, rh);
  }

  /** Which tiles laying this building's road would paint: the 1-deep
   *  front strip plus, when the strip doesn't already touch the road
   *  network, a connection path planned the FAST way — the closest
   *  road in a straight line, then axis-aligned L segments that split
   *  before any obstacle (and split again, depth-limited), preferring
   *  the shorter route. When no L route exists the planner falls back
   *  to a breadth-first walk that takes the long way around. Pure —
   *  the preview calls it with the candidate
   *  building pushed into the roster and its plaza tiles passed as
   *  `extraPlazas`. */
  planRoad(building: Building, extraPlazas: number[] = []): Array<[number, number]> {
    if (rulesFor(building.kind).onWater === true) return [];
    const plot = this.plot;
    // per-tile bitmaps + the candidate's own not-yet-laid plaza tiles —
    // no scan of the object lists
    const extra = new Set<number>(extraPlazas);
    const size = WORLD_SIZE;
    const canRoad = (x: number, y: number): boolean => {
      if (x < 0 || y < 0 || x >= size || y >= size) return false;
      const idx = y * size + x;
      return plot.occ[idx] !== 1 && plot.plazaBits[idx] !== 1 && !extra.has(idx)
        && plot.terrain.tiles[idx] !== TILE.WATER;
    };

    const strip = this.stripOf(building);

    // a tile that would complete a 2x2 block of road makes a car park —
    // refuse it (existing roads plus everything already planned count)
    const planned = new Set<number>();
    const makesWide = (x: number, y: number): boolean => {
      for (const [ox, oy] of [[-1, 0], [0, 0], [-1, -1], [0, -1]] as Array<[number, number]>) {
        let all = true;
        for (let dy = 0; dy < 2 && all; dy++) {
          for (let dx = 0; dx < 2 && all; dx++) {
            const qx = x + ox + dx;
            const qy = y + oy + dy;
            if (qx === x && qy === y) continue;
            if (qx < 0 || qy < 0 || qx >= size || qy >= size) { all = false; break; }
            const idx = qy * size + qx;
            if (plot.terrain.tiles[idx] !== TILE.ROAD && !planned.has(idx)) all = false;
          }
        }
        if (all) return true;
      }
      return false;
    };
    const paintable = (x: number, y: number): boolean => !canRoad(x, y) || makesWide(x, y) ? false : true;
    const mark = (x: number, y: number): void => { planned.add(y * size + x); };

    const painted: Array<[number, number]> = [];
    for (const [x, y] of strip) {
      if (!paintable(x, y)) continue;
      mark(x, y);
      painted.push([x, y]);
    }
    if (!painted.length) return painted;

    // the network BEFORE this connection exists
    const roads: number[] = [];
    for (let idx = 0; idx < size * size; idx++) {
      if (plot.terrain.tiles[idx] === TILE.ROAD) roads.push(idx);
    }
    if (!roads.length) return painted; // the first road ever

    // does the strip already touch the network?
    for (const [x, y] of painted) {
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]] as Array<[number, number]>) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= size || ny >= size) continue;
        if (plot.terrain.tiles[ny * size + nx] === TILE.ROAD) return painted;
      }
    }

    // the closest road in a straight line (Manhattan), and the painted
    // strip tile to start from
    let bestD = Infinity;
    let tx = 0, ty = 0, sx = painted[0][0], sy = painted[0][1];
    for (const idx of roads) {
      const rx = idx % size;
      const ry = (idx / size) | 0;
      for (const [x, y] of painted) {
        const d = Math.abs(rx - x) + Math.abs(ry - y);
        if (d < bestD) {
          bestD = d;
          tx = rx;
          ty = ry;
          sx = x;
          sy = y;
        }
      }
    }
    if (bestD === 0) return painted;

    const path = this.connectRoad(sx, sy, tx, ty, paintable, planned, 6) ?? this.bfsRoad(sx, sy, paintable, planned);
    if (!path) return painted;
    for (const [x, y] of path) {
      if (planned.has(y * size + x)) continue;
      mark(x, y);
      painted.push([x, y]);
    }
    return painted;
  }

  /** Walk straight toward the target; when an obstacle blocks the way,
   *  split BEFORE it and try the two L detours, keeping the shorter.
   *  Reaching any road tile ends the connection. Pure. */
  private connectRoad(
    x1: number, y1: number, x2: number, y2: number,
    paintable: (x: number, y: number) => boolean,
    planned: Set<number>,
    depth: number
  ): Array<[number, number]> | null {
    if (depth < 0) return null;
    if (x1 === x2 && y1 === y2) return null;
    const size = WORLD_SIZE;
    const tiles0 = this.plot.terrain.tiles;
    if (x1 !== x2 && y1 !== y2) {
      // not aligned: try the two L routes and keep the shorter
      const a = this.connectRoadL(x1, y1, x1, y2, x2, y2, paintable, planned, depth);
      const b = this.connectRoadL(x1, y1, x2, y1, x2, y2, paintable, planned, depth);
      if (!a) return b;
      if (!b) return a;
      return a.length <= b.length ? a : b;
    }
    // aligned: walk the segment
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
      if (tiles0[idx] === TILE.ROAD) return tiles; // reached the network
      if (!paintable(cx, cy)) {
        // split before the obstacle and detour around it
        if (depth === 0) return null;
        const px = cx - dx;
        const py = cy - dy;
        if (px === x1 && py === y1) return null; // no progress possible
        const a = this.connectRoadL(px, py, px, y2, x2, y2, paintable, planned, depth - 1);
        const b = this.connectRoadL(px, py, x2, py, x2, y2, paintable, planned, depth - 1);
        const best = !a ? b : !b ? a : a.length <= b.length ? a : b;
        return best ? [...tiles, ...best] : null;
      }
      tiles.push([cx, cy]);
      if (cx === x2 && cy === y2) return tiles;
    }
  }

  /** An L route: first aligned leg to the corner, then the second leg. */
  private connectRoadL(
    x1: number, y1: number, cx: number, cy: number, x2: number, y2: number,
    paintable: (x: number, y: number) => boolean,
    planned: Set<number>,
    depth: number
  ): Array<[number, number]> | null {
    if (depth < 0) return null;
    const first = this.connectRoad(x1, y1, cx, cy, paintable, planned, depth);
    if (!first) return null;
    const second = this.connectRoad(cx, cy, x2, y2, paintable, planned, depth);
    if (!second) return null;
    return [...first, ...second];
  }

  /** When the L-split finds no route — the obstacle wraps too far around
   *  for the depth budget — a plain breadth-first walk over paintable
   *  ground to the nearest road tile finds the long way around, however
   *  winding. Pure. */
  private bfsRoad(
    sx: number, sy: number,
    paintable: (x: number, y: number) => boolean,
    planned: Set<number>
  ): Array<[number, number]> | null {
    const size = WORLD_SIZE;
    const tiles0 = this.plot.terrain.tiles;
    const start = sy * size + sx;
    const prev = new Map<number, number>();
    const seen = new Set<number>([start]);
    let frontier = [start];
    let goal = -1;
    while (frontier.length && goal < 0) {
      const next: number[] = [];
      for (const cur of frontier) {
        const cx = cur % size;
        const cy = (cur / size) | 0;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as Array<[number, number]>) {
          const nx = cx + dx;
          const ny = cy + dy;
          if (nx < 0 || ny < 0 || nx >= size || ny >= size) continue;
          const idx = ny * size + nx;
          if (seen.has(idx)) continue;
          if (tiles0[idx] === TILE.ROAD) {
            prev.set(idx, cur);
            goal = idx;
            break;
          }
          if (!paintable(nx, ny)) continue;
          seen.add(idx);
          prev.set(idx, cur);
          next.push(idx);
        }
        if (goal >= 0) break;
      }
      frontier = next;
    }
    if (goal < 0) return null;
    // reconstruct, excluding the start (already painted) and the goal
    // road tile itself (it is already road)
    const path: Array<[number, number]> = [];
    for (let cur = prev.get(goal)!; cur !== start; cur = prev.get(cur)!) {
      path.push([cur % size, (cur / size) | 0]);
    }
    path.reverse();
    return path;
  }

  /** Paint the planned road tiles and cut them flat (the vertex law). */
  layRoad(building: Building): void {
    if (rulesFor(building.kind).onWater === true) return;
    const plot = this.plot;
    const size = WORLD_SIZE;
    const oI = plot.terrain.originI;
    const oJ = plot.terrain.originJ;
    const cut = new Set<number>();
    for (const [x, y] of this.planRoad(building)) {
      const idx = y * size + x;
      if (cut.has(idx)) continue;
      cut.add(idx);
      const wasRoad = plot.terrain.tiles[idx] === TILE.ROAD;
      plot.terrain.tiles[idx] = TILE.ROAD;

      // a road tile is LEVEL: cut it flat at its lowest corner, so it
      // never leans sideways; tile-to-tile the road may still climb
      // along its axis, and a junction tile is flat like every tile.
      // A tile touching a building's concrete is cut to the terrace's
      // level — road and building meet flush.
      let z = Infinity;
      for (let dy = 0; dy < 2; dy++) {
        for (let dx = 0; dx < 2; dx++) {
          const cx = x + dx;
          const cy = y + dy;
          if (cx < 0 || cy < 0 || cx >= size || cy >= size) continue;
          z = Math.min(z, plot.terrain.heights[cy * size + cx]);
        }
      }
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as Array<[number, number]>) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= size || ny >= size) continue;
        const nIdx = ny * size + nx;
        if (plot.terrain.tiles[nIdx] === TILE.CONCRETE)
          z = Math.min(z, plot.terrain.heights[nIdx]);
      }
      if (!Number.isFinite(z)) continue;
      if (wasRoad) continue; // it already carries its flat cut
      if (plot.state.flats.length >= FLATS_CAPACITY) continue;
      plot.state.flats.push({ x: oI + x, y: oJ + y, w: 1, d: 1, z, layer: "road" });
      plot.terrain.heights[idx] = Math.min(plot.terrain.heights[idx], z);
      // the vertex law: the road square overwrites its four corners with
      // its level (shared corners carry it into the neighbours, so a road
      // meets a building's terrace flush automatically)
      plot.vheights.overwriteSquare(x, y, z);
    }
  }

  /** Chebyshev distance from the nearest of these tiles to the nearest
   *  road tile (Infinity when the town has no roads yet). */
  roadDist(tiles: Array<[number, number]>): number {
    const size = WORLD_SIZE;
    const tiles0 = this.plot.terrain.tiles;
    let best = Infinity;
    for (let idx = 0; idx < size * size; idx++) {
      if (tiles0[idx] !== TILE.ROAD) continue;
      const rx = idx % size;
      const ry = (idx / size) | 0;
      for (const [x, y] of tiles) {
        const d = Math.max(Math.abs(rx - x), Math.abs(ry - y));
        if (d < best) best = d;
      }
    }
    return best;
  }

  /** Road squares between two buildings' road strips — a breadth-first
   *  walk over ROAD tiles only (a tile bitmap, not the object list).
   *  Falls back to the straight Chebyshev distance when the network
   *  does not connect them. Boats travel to their dock. */
  roadDistance(a: Building, b: Building): number {
    const size = WORLD_SIZE;
    const tiles0 = this.plot.terrain.tiles;
    const start = this.stripOf(a).filter(([x, y]) =>
      x >= 0 && y >= 0 && x < size && y < size && tiles0[y * size + x] === TILE.ROAD);
    if (!start.length) return this.chebyshev(a, b);
    const goals = new Set(this.stripOf(b).map(([x, y]) => y * size + x));
    const seen = new Set<number>(start.map(([x, y]) => y * size + x));
    let frontier: Array<[number, number]> = start;
    let depth = 0;
    while (frontier.length && depth < 256) {
      const next: Array<[number, number]> = [];
      for (const [x, y] of frontier) {
        if (goals.has(y * size + x)) return depth; // the goal strip itself is road
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as Array<[number, number]>) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= size || ny >= size) continue;
          const idx = ny * size + nx;
          if (seen.has(idx)) continue;
          seen.add(idx);
          if (tiles0[idx] !== TILE.ROAD) continue;
          next.push([nx, ny]);
        }
      }
      frontier = next;
      depth += 1;
    }
    return this.chebyshev(a, b);
  }

  private chebyshev(a: Building, b: Building): number {
    return Math.max(Math.abs(a.i - b.i), Math.abs(a.j - b.j));
  }
}

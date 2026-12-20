/** The road planner: the 1-deep front strip, the connection path to the
 *  road network (fast L-split first, BFS fallback), laying the road tiles
 *  with their flat cuts, and road distances (Chebyshev and BFS). */
import { TILE, FLATS_CAPACITY, WORLD_SIZE } from "../../world/terrain";
import { roadStripTiles as roadStripTilesFor } from "../../../buildings/geometry";
import { rotatedFootprint, rulesFor } from "../../../buildings/registry";
import type { Building, BuildingKind } from "../../../buildings/spec";
import type { Plot } from "./plot";
import { RoadGrid } from "./road-grid";
import { RoadPathfinder } from "./road-pathfinder";

interface ClosestRoad {
  sx: number;
  sy: number;
  tx: number;
  ty: number;
  distance: number;
}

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
    const grid = new RoadGrid(this.plot, extraPlazas);
    const painted = this.paintStrip(building, grid);
    if (!painted.length) return painted;
    if (this.touchesRoad(painted)) return painted;
    const closest = this.closestRoad(painted);
    if (!closest || closest.distance === 0) return painted;
    return this.appendConnection(painted, closest, grid);
  }

  /** Paint the planned road tiles and cut them flat (the vertex law). */
  layRoad(building: Building): void {
    if (rulesFor(building.kind).onWater === true) return;
    const cut = new Set<number>();
    for (const [x, y] of this.planRoad(building)) this.layTile(x, y, cut);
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
    const start = this.roadStartTiles(a);
    if (!start.length) return this.chebyshev(a, b);
    const goals = new Set(this.stripOf(b).map(([x, y]) => y * WORLD_SIZE + x));
    const distance = this.bfsDistance(start, goals);
    return distance ?? this.chebyshev(a, b);
  }

  private paintStrip(building: Building, grid: RoadGrid): Array<[number, number]> {
    const painted: Array<[number, number]> = [];
    for (const [x, y] of this.stripOf(building)) {
      if (!grid.paintable(x, y)) continue;
      grid.mark(x, y);
      painted.push([x, y]);
    }
    return painted;
  }

  private touchesRoad(painted: Array<[number, number]>): boolean {
    const size = WORLD_SIZE;
    const tiles = this.plot.terrain.tiles;
    for (const [x, y] of painted) {
      for (const [dx, dy] of this.neighbourDirections()) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= size || ny >= size) continue;
        if (tiles[ny * size + nx] === TILE.ROAD) return true;
      }
    }
    return false;
  }

  private closestRoad(painted: Array<[number, number]>): ClosestRoad | null {
    const size = WORLD_SIZE;
    const tiles = this.plot.terrain.tiles;
    let best: ClosestRoad | null = null;
    for (let idx = 0; idx < size * size; idx++) {
      if (tiles[idx] !== TILE.ROAD) continue;
      const rx = idx % size;
      const ry = (idx / size) | 0;
      for (const [x, y] of painted) {
        const distance = Math.abs(rx - x) + Math.abs(ry - y);
        if (!best || distance < best.distance) {
          best = { sx: x, sy: y, tx: rx, ty: ry, distance };
        }
      }
    }
    return best;
  }

  private appendConnection(
    painted: Array<[number, number]>,
    closest: ClosestRoad,
    grid: RoadGrid
  ): Array<[number, number]> {
    const pathfinder = new RoadPathfinder(grid, this.plot);
    const path = pathfinder.connectRoad(closest.sx, closest.sy, closest.tx, closest.ty, 6) ??
      pathfinder.bfsRoad(closest.sx, closest.sy);
    if (!path) return painted;
    const size = WORLD_SIZE;
    for (const [x, y] of path) {
      if (grid.planned.has(y * size + x)) continue;
      grid.mark(x, y);
      painted.push([x, y]);
    }
    return painted;
  }

  private layTile(x: number, y: number, cut: Set<number>): void {
    const plot = this.plot;
    const size = WORLD_SIZE;
    const idx = y * size + x;
    if (cut.has(idx)) return;
    cut.add(idx);
    const wasRoad = plot.terrain.tiles[idx] === TILE.ROAD;
    plot.terrain.tiles[idx] = TILE.ROAD;
    const z = this.tileLevel(x, y);
    if (!Number.isFinite(z) || wasRoad) return;
    if (plot.state.flats.length >= FLATS_CAPACITY) return;
    plot.state.flats.push({
      x: plot.terrain.originI + x,
      y: plot.terrain.originJ + y,
      w: 1,
      d: 1,
      z,
      layer: "road",
    });
    plot.terrain.heights[idx] = Math.min(plot.terrain.heights[idx], z);
    plot.vheights.overwriteSquare(x, y, z);
  }

  private tileLevel(x: number, y: number): number {
    let z = this.lowestCorner(x, y);
    const size = WORLD_SIZE;
    const plot = this.plot;
    for (const [dx, dy] of this.cardinalDirections()) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= size || ny >= size) continue;
      const nIdx = ny * size + nx;
      if (plot.terrain.tiles[nIdx] === TILE.CONCRETE) {
        z = Math.min(z, plot.terrain.heights[nIdx]);
      }
    }
    return z;
  }

  private lowestCorner(x: number, y: number): number {
    let z = Infinity;
    const size = WORLD_SIZE;
    for (let dy = 0; dy < 2; dy++) {
      for (let dx = 0; dx < 2; dx++) {
        const cx = x + dx;
        const cy = y + dy;
        if (cx < 0 || cy < 0 || cx >= size || cy >= size) continue;
        z = Math.min(z, this.plot.terrain.heights[cy * size + cx]);
      }
    }
    return z;
  }

  private roadStartTiles(building: Building): Array<[number, number]> {
    const size = WORLD_SIZE;
    const tiles = this.plot.terrain.tiles;
    return this.stripOf(building).filter(([x, y]) =>
      x >= 0 && y >= 0 && x < size && y < size && tiles[y * size + x] === TILE.ROAD
    );
  }

  private bfsDistance(start: Array<[number, number]>, goals: Set<number>): number | null {
    const size = WORLD_SIZE;
    const tiles = this.plot.terrain.tiles;
    const seen = new Set<number>(start.map(([x, y]) => y * size + x));
    let frontier: Array<[number, number]> = start;
    let depth = 0;
    while (frontier.length && depth < 256) {
      const next: Array<[number, number]> = [];
      for (const [x, y] of frontier) {
        if (goals.has(y * size + x)) return depth;
        this.expandFrontier(x, y, next, seen, tiles);
      }
      frontier = next;
      depth += 1;
    }
    return null;
  }

  private expandFrontier(
    x: number, y: number,
    next: Array<[number, number]>,
    seen: Set<number>,
    tiles: Uint8Array
  ): void {
    const size = WORLD_SIZE;
    for (const [dx, dy] of this.cardinalDirections()) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= size || ny >= size) continue;
      const idx = ny * size + nx;
      if (seen.has(idx)) continue;
      seen.add(idx);
      if (tiles[idx] !== TILE.ROAD) continue;
      next.push([nx, ny]);
    }
  }

  private chebyshev(a: Building, b: Building): number {
    return Math.max(Math.abs(a.i - b.i), Math.abs(a.j - b.j));
  }

  private cardinalDirections(): Array<[number, number]> {
    return [[1, 0], [-1, 0], [0, 1], [0, -1]];
  }

  private neighbourDirections(): Array<[number, number]> {
    return [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
  }
}

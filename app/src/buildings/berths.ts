/** Water berths: the water body a dock opens and the dock that berths a
 *  vessel of a given kind at a tile (same water body, within 5 tiles,
 *  free berths of that kind). Shared by the fishboat (4 per dock) and the
 *  tourist ship (2 per dock, independent counter). */
import { TILE } from "../lib/world/terrain";
import type { Building, BuildingKind, PlacementContext } from "./spec";

/** The water body a dock opens (flood fill from its shore), as tile ids. */
export function dockWaterBody(ctx: PlacementContext, dock: Building): Set<number> {
  const size = ctx.size;
  const [rw, rh] = ctx.footprint(dock.kind, dock.rot);
  const seen = new Set<number>();
  const stack: Array<[number, number]> = [];
  for (let y = dock.j - 1; y <= dock.j + rh; y++) {
    for (let x = dock.i - 1; x <= dock.i + rw; x++) {
      if (x < 0 || y < 0 || x >= size || y >= size) continue;
      if (x >= dock.i && x < dock.i + rw && y >= dock.j && y < dock.j + rh) continue;
      if (ctx.tiles[y * size + x] !== TILE.WATER) continue;
      const idx = y * size + x;
      if (!seen.has(idx)) {
        seen.add(idx);
        stack.push([x, y]);
      }
    }
  }
  while (stack.length) {
    const [x, y] = stack.pop()!;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as Array<[number, number]>) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= size || ny >= size) continue;
      const idx = ny * size + nx;
      if (seen.has(idx) || ctx.tiles[idx] !== TILE.WATER) continue;
      seen.add(idx);
      stack.push([nx, ny]);
    }
  }
  return seen;
}

/** The dock that would berth a vessel of `kind` at this tile: on the same
 *  water body, within 5 tiles, with a free berth (max berthsPerDock
 *  vessels of this kind per dock — each kind counts its own berths). */
export function berthAtDock(
  ctx: PlacementContext,
  x: number,
  y: number,
  kind: BuildingKind,
  berthsPerDock: number
): Building | null {
  const size = ctx.size;
  let best: Building | null = null;
  let bestDist = Infinity;
  for (const dock of ctx.buildings) {
    if (dock.kind !== "dock") continue;
    const berthed = ctx.buildings.filter((b) => b.kind === kind && b.dockId === dock.id).length;
    if (berthed >= berthsPerDock) continue;
    const body = dockWaterBody(ctx, dock);
    if (!body.has(y * size + x)) continue;
    const [rw, rh] = ctx.footprint(dock.kind, dock.rot);
    let dist = Infinity;
    for (let dy = 0; dy < rh; dy++)
      for (let dx = 0; dx < rw; dx++)
        dist = Math.min(dist, Math.max(Math.abs(x - (dock.i + dx)), Math.abs(y - (dock.j + dy))));
    if (dist > 5 || dist >= bestDist) continue;
    bestDist = dist;
    best = dock;
  }
  return best;
}

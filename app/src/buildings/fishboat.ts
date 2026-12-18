import { TILE } from "../lib/world/terrain";
import {
  boxes,
  wedges,
  type AssetSpec,
  type Building,
  type BuildingTemplate,
  type KindRules,
  type PlacementContext,
} from "./spec";

export const spec: AssetSpec = {
  kind: "fishboat",
  label: "Fishing Boat",
  cost: 1_200,
  upkeep: 5,
  requires: ["dock"],
  needsWater: true,
  people: 4,
  buildDays: 3,
  catch: 24,
  description: "Lands 24 fish a day near its dock (within 5 tiles of it). Max 4 per dock.",
};

export const template: BuildingTemplate = {
  w: 1,
  d: 1,
  boxes: boxes([
    [0.05, 0.2, 0.9, 0.6, 0, 0.25, [0.55, 0.2, 0.16]], // hull, dark red
    [0.5, 0.3, 0.35, 0.4, 0.25, 0.28, [0.92, 0.9, 0.84]], // wheelhouse
    [0.28, 0.42, 0.06, 0.06, 0.25, 0.95, [0.45, 0.32, 0.2]], // mast
  ]),
  wedges: wedges([
    [0.44, 0.24, 0.48, 0.52, 0.53, 0.16, [0.3, 0.3, 0.33]], // wheelhouse roof
  ]),
};

export const aliases = ["fishing boat", "fishboat", "fish boat", "boat"];

/** Boats berthed per dock. */
const BERTHS_PER_DOCK = 4;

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

/** The dock that would berth a boat at this tile: on the same water
 *  body, within 5 tiles, and with a free berth (max 4 boats each). */
export function servingDock(ctx: PlacementContext, x: number, y: number): Building | null {
  const size = ctx.size;
  let best: Building | null = null;
  let bestDist = Infinity;
  for (const dock of ctx.buildings) {
    if (dock.kind !== "dock") continue;
    const berthed = ctx.buildings.filter((b) => b.kind === "fishboat" && b.dockId === dock.id).length;
    if (berthed >= BERTHS_PER_DOCK) continue;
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

export const rules: KindRules = {
  onWater: true,
  validate(ctx, spot) {
    // a boat moors on a dock's water body, within 5 tiles, berths free
    if (!servingDock(ctx, spot.i, spot.j))
      return "No dock serves this water — boats moor within 5 tiles of a dock on the same water, 4 boats to a dock.";
    return null;
  },
  onPlaced(ctx, building) {
    const dock = servingDock(ctx, building.i, building.j);
    if (dock) building.dockId = dock.id;
  },
};

import {
  boxes,
  wedges,
  type AssetSpec,
  type BuildingTemplate,
  type KindRules,
  type PlacementContext,
} from "./spec";
import { berthAtDock } from "./berths";

export { dockWaterBody } from "./berths";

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
    // stepped, tapered dark-red hull: broad midship narrowing to a bow
    [0.30, 0.05, 0.40, 0.22, 0, 0.18, [0.55, 0.2, 0.16]], // stern
    [0.20, 0.24, 0.60, 0.34, 0, 0.22, [0.55, 0.2, 0.16]], // midship
    [0.27, 0.56, 0.46, 0.22, 0, 0.22, [0.55, 0.2, 0.16]], // fore
    [0.37, 0.76, 0.26, 0.14, 0, 0.20, [0.55, 0.2, 0.16]], // bow
    [0.46, 0.88, 0.08, 0.08, 0, 0.18, [0.55, 0.2, 0.16]], // bow tip
    [0.27, 0.27, 0.46, 0.26, 0.22, 0.03, [0.62, 0.45, 0.3]], // deck
    [0.34, 0.28, 0.32, 0.28, 0.22, 0.26, [0.92, 0.9, 0.84]], // wheelhouse
    [0.47, 0.50, 0.06, 0.06, 0.22, 0.72, [0.45, 0.32, 0.2]], // mast
  ]),
  wedges: wedges([
    [0.30, 0.24, 0.40, 0.36, 0.48, 0.12, [0.3, 0.3, 0.33]], // wheelhouse roof
  ]),
};

export const aliases = ["fishing boat", "fishboat", "fish boat", "boat"];

/** Boats berthed per dock. */
const BERTHS_PER_DOCK = 4;

/** The dock that would berth a boat at this tile: on the same water
 *  body, within 5 tiles, and with a free berth (max 4 boats each). */
export function servingDock(ctx: PlacementContext, x: number, y: number) {
  return berthAtDock(ctx, x, y, "fishboat", BERTHS_PER_DOCK);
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

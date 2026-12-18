import {
  boxes,
  wedges,
  WHITE,
  type AssetSpec,
  type BuildingTemplate,
  type KindRules,
  type PlacementContext,
} from "./spec";
import { berthAtDock } from "./berths";

/** Tourism credits one complete ship earns a day. */
const TOURISM_PER_DAY = 20;

/** Tourist ships berthed per dock (independent of the fishboats' 4). */
const BERTHS_PER_DOCK = 2;

export const spec: AssetSpec = {
  kind: "tourist_ship",
  label: "Tourist Ship",
  cost: 1_800,
  upkeep: 6,
  requires: ["dock"],
  needsWater: true,
  people: 2,
  buildDays: 4,
  tourism: TOURISM_PER_DAY,
  description: `Twice as long as a boat. Earns ${TOURISM_PER_DAY} credits a day in tourism. Moors within 5 tiles of its dock; max ${BERTHS_PER_DOCK} per dock.`,
};

export const template: BuildingTemplate = {
  w: 1,
  d: 2,
  boxes: boxes([
    [0.05, 0.2, 0.9, 1.6, 0, 0.28, [0.2, 0.36, 0.58]], // the long blue hull
    [0.25, 0.55, 0.5, 0.7, 0.28, 0.3, WHITE], // the cabin
    [0.42, 1.35, 0.16, 0.16, 0.28, 0.55, [0.72, 0.18, 0.15]], // the funnel
  ]),
  wedges: wedges([
    [0.2, 0.5, 0.6, 0.8, 0.58, 0.12, [0.3, 0.3, 0.34]], // the cabin roof
  ]),
};

export const aliases = ["tourist ship", "small tourist ship", "pleasure boat"];

/** The dock that would berth a tourist ship at this tile: same water
 *  body, within 5 tiles, free berth (max 2 tourist ships per dock). */
export function servingDock(ctx: PlacementContext, x: number, y: number) {
  return berthAtDock(ctx, x, y, "tourist_ship", BERTHS_PER_DOCK);
}

export const rules: KindRules = {
  onWater: true,
  validate(ctx, spot) {
    if (!servingDock(ctx, spot.i, spot.j))
      return "No dock serves this water — tourist ships moor within 5 tiles of a dock on the same water, 2 ships to a dock.";
    return null;
  },
  onPlaced(ctx, building) {
    const dock = servingDock(ctx, building.i, building.j);
    if (dock) building.dockId = dock.id;
  },
};

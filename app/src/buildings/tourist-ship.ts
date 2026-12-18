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
    // stepped blue hull: full midship tapering to a pointed bow at +Y
    [0.16, 0.10, 0.68, 0.36, 0, 0.22, [0.2, 0.36, 0.58]], // stern
    [0.08, 0.44, 0.84, 0.64, 0, 0.28, [0.2, 0.36, 0.58]], // midship
    [0.16, 1.06, 0.68, 0.44, 0, 0.28, [0.2, 0.36, 0.58]], // fore
    [0.28, 1.48, 0.44, 0.30, 0, 0.26, [0.2, 0.36, 0.58]], // bow
    [0.42, 1.76, 0.16, 0.18, 0, 0.24, [0.2, 0.36, 0.58]], // bow tip
    [0.20, 0.46, 0.60, 0.58, 0.28, 0.02, [0.72, 0.62, 0.45]], // deck
    [0.26, 0.55, 0.48, 0.62, 0.28, 0.30, WHITE], // cabin
    [0.34, 1.08, 0.32, 0.22, 0.28, 0.20, WHITE], // bridge
    [0.42, 1.25, 0.16, 0.18, 0.28, 0.52, [0.72, 0.18, 0.15]], // funnel
    [0.41, 1.24, 0.18, 0.20, 0.78, 0.05, [0.25, 0.25, 0.28]], // funnel cap
  ]),
  wedges: wedges([
    [0.21, 0.50, 0.58, 0.72, 0.58, 0.12, [0.3, 0.3, 0.34]], // cabin roof
    [0.31, 1.05, 0.38, 0.28, 0.48, 0.08, [0.3, 0.3, 0.34]], // bridge roof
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

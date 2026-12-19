import { boxes, wedges, GREY_WALL, ROOF_DARK, type AssetSpec, type BuildingTemplate } from "./spec";

/** Credits to found the town (the Town Hall's cost). */
export const FOUNDING_COST = 1_000;

export const spec: AssetSpec = {
  kind: "town_hall",
  label: "Town Hall",
  cost: FOUNDING_COST,
  upkeep: 5,
  requires: [],
  needsWater: false,
  provides: 4,
  buildDays: 7,
  description: "The civic centre. Unlocks the rest of the town.",
};

export const template: BuildingTemplate = {
  w: 7,
  d: 3,
  boxes: boxes([
    // main wings inset in depth so the tower's front/back walls stand
    // proud of the facade instead of z-fighting with it
    [0, 0.15, 7, 2.7, 0, 0.95, GREY_WALL],
    [3, 0, 1, 3, 0, 1.7, GREY_WALL], // the higher element, 1-based cell (4,1)
  ]),
  wedges: wedges([
    [-0.1, 0.05, 3.6, 2.9, 0.95, 0.45, ROOF_DARK],
    [3.5, 0.05, 3.6, 2.9, 0.95, 0.45, ROOF_DARK],
    [2.9, -0.1, 1.2, 3.2, 1.7, 0.35, ROOF_DARK],
  ]),
};

export const aliases = ["town hall", "city hall", "townhall"];

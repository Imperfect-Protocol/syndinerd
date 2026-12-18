import { boxes, wedges, WHITE, DARK_RED, type AssetSpec, type BuildingTemplate } from "./spec";

export const spec: AssetSpec = {
  kind: "house",
  label: "Private House",
  cost: 500,
  upkeep: 2,
  requires: ["town_hall"],
  needsWater: false,
  provides: 8,
  buildDays: 2,
  description: "Homes for eight settlers.",
};

export const template: BuildingTemplate = {
  w: 3,
  d: 2,
  boxes: boxes([[0, 0, 3, 2, 0, 0.85, WHITE]]),
  wedges: wedges([[-0.15, -0.15, 3.3, 2.3, 0.85, 0.55, DARK_RED]]),
};

export const aliases = ["private house", "house", "home"];

import { boxes, wedges, type AssetSpec, type BuildingTemplate } from "./spec";

export const spec: AssetSpec = {
  kind: "yard",
  label: "Yard",
  cost: 600,
  upkeep: 3,
  requires: ["town_hall"],
  needsWater: false,
  people: 2,
  peoplePer: 12,
  buildDays: 5,
  stores: 50,
  description: "Stores up to 50 fish. +10% market revenue per yard.",
};

export const template: BuildingTemplate = {
  w: 2,
  d: 2,
  boxes: boxes([[0.25, 0.25, 1.5, 1.5, 0, 0.7, [0.5, 0.45, 0.4]]]),
  wedges: wedges([[0.15, 0.15, 1.7, 1.7, 0.7, 0.4, [0.35, 0.36, 0.38]]]),
};

export const aliases = ["yard"];

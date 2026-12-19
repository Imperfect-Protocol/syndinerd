import { boxes, wedges, WHITE, ROOF_RED, type AssetSpec, type BuildingTemplate } from "./spec";

export const spec: AssetSpec = {
  kind: "church",
  label: "Church",
  cost: 1_000,
  upkeep: 3,
  requires: ["town_hall"],
  needsWater: false,
  people: 8,
  peoplePer: 36,
  buildDays: 12,
  description: "Raises the settlement's appeal.",
};

export const template: BuildingTemplate = {
  w: 5,
  d: 5,
  boxes: boxes([
    // recess the main facade slightly so the tower front wall is proud
    // and does not z-fight with the nave wall
    [0, 0.18, 5, 4.82, 0, 0.9, WHITE],
    [2, 0, 1, 1, 0, 3.0, WHITE], // tall 1×1 tower at 1-based cell (3,1)
  ]),
  wedges: wedges([
    [-0.1, 0.08, 5.2, 5.02, 0.9, 0.7, ROOF_RED],
    [1.9, -0.1, 1.2, 1.2, 3.0, 0.5, ROOF_RED],
  ]),
};

export const aliases = ["church", "chapel"];

import { boxes, wedges, WHITE, GREY_WALL, type AssetSpec, type BuildingTemplate } from "./spec";

export const spec: AssetSpec = {
  kind: "car_park",
  label: "Car Park",
  cost: 300,
  upkeep: 1,
  requires: ["town_hall"],
  needsWater: false,
  people: 1,
  peoplePer: 12,
  buildDays: 2,
  description: "Paved parking by the road. The carts finally have somewhere to go.",
};

export const template: BuildingTemplate = {
  w: 2,
  d: 2,
  boxes: boxes([
    [0, 0, 2, 2, 0, 0.06, [0.34, 0.35, 0.37]], // the asphalt pad
    [0.3, 0.25, 0.08, 1.3, 0.06, 0.02, WHITE], // stall lines
    [0.8, 0.25, 0.08, 1.3, 0.06, 0.02, WHITE],
    [1.3, 0.25, 0.08, 1.3, 0.06, 0.02, WHITE],
    [1.55, 1.5, 0.4, 0.45, 0.06, 0.5, GREY_WALL], // the pay booth
  ]),
  wedges: wedges([]),
};

export const aliases = ["car park", "carpark", "parking lot", "parking"];

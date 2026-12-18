import { boxes, wedges, WHITE, GREY_WALL, type AssetSpec, type BuildingTemplate } from "./spec";

/** The red cross on the hospital roof. */
const CROSS_RED: [number, number, number] = [0.78, 0.14, 0.12];

export const spec: AssetSpec = {
  kind: "hospital",
  label: "Hospital",
  cost: 2_000,
  upkeep: 8,
  requires: ["town_hall"],
  needsWater: false,
  people: 8,
  peoplePer: 20,
  buildDays: 8,
  welfare: 2,
  description: "The town hospital. Welfare +2 — every home holds 5% more settlers per welfare point.",
};

export const template: BuildingTemplate = {
  w: 7,
  d: 3,
  boxes: boxes([
    [0, 0, 7, 3, 0, 1.1, WHITE], // the ward block
    [2.9, 1.25, 1.2, 0.5, 1.5, 0.06, CROSS_RED], // the cross, horizontal bar
    [3.25, 0.9, 0.5, 1.2, 1.5, 0.06, CROSS_RED], // the cross, vertical bar
  ]),
  wedges: wedges([[-0.1, -0.1, 7.2, 3.2, 1.1, 0.4, GREY_WALL]]),
};

export const aliases = ["hospital", "clinic"];

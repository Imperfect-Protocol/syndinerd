import { boxes, wedges, WHITE, type AssetSpec, type BuildingTemplate } from "./spec";

/** The fire engine red of the station's roof and garage door. */
const FIRE_RED: [number, number, number] = [0.72, 0.16, 0.13];

export const spec: AssetSpec = {
  kind: "fire_services",
  label: "Fire Services",
  cost: 600,
  upkeep: 3,
  requires: ["town_hall"],
  needsWater: false,
  people: 3,
  peoplePer: 15,
  buildDays: 3,
  welfare: 1,
  description: "The fire station. Welfare +1 — every home holds 5% more settlers per welfare point.",
};

export const template: BuildingTemplate = {
  w: 4,
  d: 2,
  boxes: boxes([
    [0, 0, 4, 2, 0, 0.95, WHITE], // the station house
    [1.4, 1.5, 1.2, 0.5, 0, 0.6, FIRE_RED], // the garage door
  ]),
  wedges: wedges([[-0.1, -0.1, 4.2, 2.2, 0.95, 0.35, FIRE_RED]]),
};

export const aliases = ["fire station", "fire services", "fire brigade"];

import { boxes, wedges, GREY_WALL, ROOF_DARK, type AssetSpec, type BuildingTemplate } from "./spec";

/** Repair credits one complete mechanic earns a day while a car park stands. */
const REPAIRS_PER_DAY = 15;

export const spec: AssetSpec = {
  kind: "car_mechanic",
  label: "Car Mechanic",
  cost: 700,
  upkeep: 3,
  requires: ["car_park"],
  needsWater: false,
  people: 2,
  peoplePer: 12,
  buildDays: 3,
  repairs: REPAIRS_PER_DAY,
  description: `The garage. Earns ${REPAIRS_PER_DAY} credits a day while a car park stands complete.`,
};

export const template: BuildingTemplate = {
  w: 2,
  d: 2,
  boxes: boxes([
    [0.2, 0.2, 1.6, 1.6, 0, 0.9, GREY_WALL], // the garage
    [0.5, 1.62, 1.0, 0.2, 0, 0.55, ROOF_DARK], // the garage door
  ]),
  wedges: wedges([[0.1, 0.1, 1.8, 1.8, 0.9, 0.3, ROOF_DARK]]),
};

export const aliases = ["car mechanic", "garage", "mechanic"];

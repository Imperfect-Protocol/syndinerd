import { boxes, wedges, GREY_WALL, type AssetSpec, type BuildingTemplate } from "./spec";

/** The station's navy roof. */
const NAVY: [number, number, number] = [0.2, 0.3, 0.52];

export const spec: AssetSpec = {
  kind: "police",
  label: "Police",
  cost: 500,
  upkeep: 3,
  requires: ["town_hall"],
  needsWater: false,
  people: 3,
  peoplePer: 15,
  buildDays: 3,
  welfare: 1,
  description: "The police station. Welfare +1 — every home holds 5% more settlers per welfare point.",
};

export const template: BuildingTemplate = {
  w: 2,
  d: 2,
  boxes: boxes([[0.3, 0.3, 1.4, 1.4, 0, 0.85, GREY_WALL]]),
  wedges: wedges([[0.2, 0.2, 1.6, 1.6, 0.85, 0.35, NAVY]]),
};

export const aliases = ["police station", "police"];

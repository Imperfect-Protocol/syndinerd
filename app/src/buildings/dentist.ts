import { boxes, wedges, WHITE, type AssetSpec, type BuildingTemplate } from "./spec";

/** A small civic clinic box with a teal roof. */
const TEAL: [number, number, number] = [0.25, 0.55, 0.6];

export const spec: AssetSpec = {
  kind: "dentist",
  label: "Dentist",
  cost: 400,
  upkeep: 2,
  requires: ["town_hall"],
  needsWater: false,
  people: 2,
  peoplePer: 12,
  buildDays: 2,
  welfare: 1,
  description: "A dental clinic. Welfare +1 — every home holds 5% more settlers per welfare point.",
};

export const template: BuildingTemplate = {
  w: 2,
  d: 2,
  boxes: boxes([[0.3, 0.3, 1.4, 1.4, 0, 0.85, WHITE]]),
  wedges: wedges([[0.2, 0.2, 1.6, 1.6, 0.85, 0.35, TEAL]]),
};

export const aliases = ["dentist", "dental"];

import { boxes, wedges, GREY_WALL, ROOF_DARK, BROWN, type AssetSpec, type BuildingTemplate } from "./spec";

/** Leisure credits per day per population/4 unit (uncapped). */
const LEISURE_RATE = 1;

export const spec: AssetSpec = {
  kind: "stadium",
  label: "Stadium",
  cost: 5_000,
  upkeep: 12,
  requires: ["town_hall"],
  needsWater: false,
  people: 12,
  peoplePer: 60,
  buildDays: 14,
  leisure: LEISURE_RATE,
  description: `The town stadium. Earns ${LEISURE_RATE} credit a day per 4 settlers.`,
};

export const template: BuildingTemplate = {
  w: 7,
  d: 7,
  boxes: boxes([
    [0, 0, 7, 1.4, 0, 1.1, GREY_WALL], // north stand
    [0, 5.6, 7, 1.4, 0, 1.1, GREY_WALL], // south stand
    [0, 1.4, 1.4, 4.2, 0, 0.9, GREY_WALL], // west stand
    [5.6, 1.4, 1.4, 4.2, 0, 0.9, GREY_WALL], // east stand
    [1.4, 1.4, 4.2, 4.2, 0, 0.08, [0.35, 0.62, 0.3]], // the pitch
    [0.2, 0.2, 0.5, 0.5, 0, 1.8, BROWN], // floodlight posts
    [6.3, 0.2, 0.5, 0.5, 0, 1.8, BROWN],
    [0.2, 6.3, 0.5, 0.5, 0, 1.8, BROWN],
    [6.3, 6.3, 0.5, 0.5, 0, 1.8, BROWN],
  ]),
  wedges: wedges([
    [-0.1, -0.1, 7.2, 1.6, 1.1, 0.35, ROOF_DARK],
    [-0.1, 5.5, 7.2, 1.6, 1.1, 0.35, ROOF_DARK],
  ]),
};

export const aliases = ["stadium", "arena"];

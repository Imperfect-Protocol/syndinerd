import { boxes, wedges, GREY_WALL, ROOF_DARK, BROWN, type AssetSpec, type BuildingTemplate } from "./spec";

/** Grain one complete factory turns into goods a day (1 grain → 1 goods). */
const CONVERTS_PER_DAY = 20;

export const spec: AssetSpec = {
  kind: "factory",
  label: "Factory",
  cost: 2_500,
  upkeep: 8,
  requires: ["farm"],
  needsWater: false,
  people: 10,
  peoplePer: 20,
  buildDays: 8,
  converts: CONVERTS_PER_DAY,
  description: `Turns up to ${CONVERTS_PER_DAY} grain a day into ${CONVERTS_PER_DAY} goods.`,
};

export const template: BuildingTemplate = {
  w: 5,
  d: 5,
  boxes: boxes([
    [0.4, 1.2, 4.2, 3.2, 0, 1.1, GREY_WALL], // the works hall
    [4.1, 0.4, 0.7, 0.7, 0, 2.6, BROWN], // the chimney
    [2.0, 4.2, 1.0, 0.6, 0, 0.55, ROOF_DARK], // the loading door
  ]),
  wedges: wedges([
    [0.3, 1.1, 4.4, 3.4, 1.1, 0.45, ROOF_DARK],
    [4.0, 0.3, 0.9, 0.9, 2.6, 0.25, BROWN],
  ]),
};

export const aliases = ["factory", "plant"];

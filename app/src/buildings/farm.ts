import { boxes, type AssetSpec, type BuildingTemplate } from "./spec";

/** Grain one complete farm grows a day. */
const GRAIN_PER_DAY = 20;

/** The house template's full height (box 0.85 + roof 0.55); the farm is
 *  a raised plains block one third of that — thick enough to avoid
 *  z-fighting with the terrain instead of a near-flat field patch. */
const HOUSE_HEIGHT = 0.85 + 0.55;
export const FARM_HEIGHT = HOUSE_HEIGHT / 3;

export const spec: AssetSpec = {
  kind: "farm",
  label: "Farm",
  cost: 1_800,
  upkeep: 4,
  requires: ["town_hall"],
  needsWater: false,
  people: 4,
  peoplePer: 24,
  buildDays: 6,
  grain: GRAIN_PER_DAY,
  description: `Grows ${GRAIN_PER_DAY} grain a day for the factories.`,
};

export const template: BuildingTemplate = {
  w: 9,
  d: 9,
  boxes: boxes([[0, 0, 9, 9, 0, FARM_HEIGHT, [0.56, 0.63, 0.3]]]),
  wedges: [],
};

export const aliases = ["grain farm", "farm"];

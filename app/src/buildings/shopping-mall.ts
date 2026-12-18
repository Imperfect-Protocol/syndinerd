import { boxes, wedges, WHITE, GREY_WALL, ROOF_RED, ROOF_DARK, type AssetSpec, type BuildingTemplate } from "./spec";

/** Goods one supplied mall sells a day. */
const GOODS_SELLS = 60;
/** Credits a settler pays for one goods. */
const GOODS_PRICE = 6;

export const spec: AssetSpec = {
  kind: "shopping_mall",
  label: "Shopping Mall",
  cost: 3_000,
  upkeep: 10,
  requires: ["town_hall"],
  needsWater: false,
  people: 16,
  peoplePer: 48,
  buildDays: 10,
  sells: GOODS_SELLS,
  description: `Sells up to ${GOODS_SELLS} goods a day at ${GOODS_PRICE} credits. Needs a road-connected factory, or there are no sales.`,
};

export const template: BuildingTemplate = {
  w: 7,
  d: 3,
  boxes: boxes([
    [0, 0, 7, 3, 0, 1.0, WHITE], // the wide hall
    [2.5, 0, 2, 1.2, 0, 1.5, GREY_WALL], // the entrance tower
    [1.4, 2.7, 4.2, 0.3, 0.75, 0.12, ROOF_DARK], // the awning
  ]),
  wedges: wedges([
    [-0.1, -0.1, 7.2, 3.2, 1.0, 0.4, ROOF_RED],
    [2.4, -0.1, 2.2, 1.4, 1.5, 0.3, ROOF_RED],
  ]),
};

export const aliases = ["shopping mall", "mall"];

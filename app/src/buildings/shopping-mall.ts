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
    // town-hall-like composition: wide hall inset in depth and width so its
    // shorter side walls sit inside the towers instead of z-fighting with them
    [0.15, 0.15, 6.7, 2.7, 0, 1.05, WHITE], // the wide hall
    [0, 0, 1.4, 3, 0, 1.7, WHITE], // left tower
    [5.6, 0, 1.4, 3, 0, 1.7, WHITE], // right tower
    [2.75, 0.05, 1.5, 2.95, 0, 1.3, GREY_WALL], // central glass atrium
    [2.1, 2.88, 2.8, 0.22, 0.75, 0.12, ROOF_DARK], // entrance canopy
  ]),
  wedges: wedges([
    [1.4, 0.05, 1.35, 2.9, 1.05, 0.35, ROOF_DARK], // left wing roof
    [4.25, 0.05, 1.35, 2.9, 1.05, 0.35, ROOF_DARK], // right wing roof
    [-0.05, -0.05, 1.5, 3.1, 1.7, 0.3, ROOF_DARK], // left tower roof
    [5.55, -0.05, 1.5, 3.1, 1.7, 0.3, ROOF_DARK], // right tower roof
    [2.75, -0.05, 1.5, 3.1, 1.3, 0.25, ROOF_DARK], // atrium roof
  ]),
};

export const aliases = ["shopping mall", "mall"];

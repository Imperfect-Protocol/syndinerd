import { boxes, wedges, type AssetSpec, type BuildingTemplate } from "./spec";

/** Leisure credits per day per population/4 unit, and the cap on units. */
const LEISURE_RATE = 3;
const LEISURE_CAP = 30;

export const spec: AssetSpec = {
  kind: "cinema",
  label: "Cinema",
  cost: 900,
  upkeep: 4,
  requires: ["town_hall"],
  needsWater: false,
  people: 5,
  peoplePer: 20,
  buildDays: 4,
  leisure: LEISURE_RATE,
  leisureCap: LEISURE_CAP,
  description: `Shows films. Earns ${LEISURE_RATE} credits a day per 4 settlers (capped at ${LEISURE_CAP} units).`,
};

export const template: BuildingTemplate = {
  w: 3,
  d: 2,
  boxes: boxes([
    [0.1, 0.1, 2.8, 1.8, 0, 1.0, [0.38, 0.36, 0.48]], // the picture house
    [0.8, 1.75, 1.4, 0.25, 0.5, 0.3, [0.92, 0.78, 0.32]], // the golden marquee
  ]),
  wedges: wedges([[-0.05, -0.05, 3.1, 2.1, 1.0, 0.3, [0.55, 0.25, 0.4]]]),
};

export const aliases = ["cinema", "movie theatre", "movie theater"];

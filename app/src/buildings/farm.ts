import { boxes, type AssetSpec, type BuildingTemplate, type TemplateBox } from "./spec";

/** Grain one complete farm grows a day. */
const GRAIN_PER_DAY = 20;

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

/** A field: a flat plains-coloured patch with crop rows — terrain-hugging,
 *  no building box. */
function fieldRows(): TemplateBox[] {
  const rows: TemplateBox[] = [];
  const GREEN: [number, number, number] = [0.56, 0.63, 0.3];
  const GOLD: [number, number, number] = [0.78, 0.71, 0.34];
  for (let n = 0; n < 5; n++) {
    rows.push({ x: 0.4, y: 0.5 + n * 1.7, w: 8.2, d: 0.9, zBase: 0.03, h: 0.04, color: n % 2 === 0 ? GREEN : GOLD });
  }
  return rows;
}

export const template: BuildingTemplate = {
  w: 9,
  d: 9,
  boxes: boxes([[0, 0, 9, 9, 0, 0.03, [0.72, 0.68, 0.33]]]).concat(fieldRows()),
  wedges: [],
};

export const aliases = ["grain farm", "farm"];

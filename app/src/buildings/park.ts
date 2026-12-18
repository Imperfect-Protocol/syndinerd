import { boxes, type AssetSpec, type BuildingTemplate, type TemplateBox } from "./spec";

/** A flat green park patch: a thin lawn pad and a few low bushes — no
 *  building box, terrain-hugging like the farm's field. */
function parkBushes(): TemplateBox[] {
  const GREEN: [number, number, number] = [0.3, 0.5, 0.25];
  return [
    { x: 0.4, y: 0.4, w: 0.7, d: 0.7, zBase: 0.03, h: 0.16, color: GREEN },
    { x: 1.9, y: 1.8, w: 0.7, d: 0.7, zBase: 0.03, h: 0.16, color: GREEN },
    { x: 0.5, y: 2.0, w: 0.5, d: 0.5, zBase: 0.03, h: 0.12, color: [0.35, 0.56, 0.28] },
  ];
}

export const spec: AssetSpec = {
  kind: "park",
  label: "Park",
  cost: 300,
  upkeep: 1,
  requires: ["town_hall"],
  needsWater: false,
  peoplePer: 24,
  buildDays: 2,
  welfare: 1,
  description: "A green park. Welfare +1 — every home holds 5% more settlers per welfare point.",
};

export const template: BuildingTemplate = {
  w: 3,
  d: 3,
  boxes: boxes([[0, 0, 3, 3, 0, 0.03, [0.36, 0.56, 0.3]]]).concat(parkBushes()),
  wedges: [],
};

export const aliases = ["park"];

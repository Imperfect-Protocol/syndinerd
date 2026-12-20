import { boxes, type AssetSpec, type BuildingTemplate, type TemplateBox } from "./spec";

const PAD_TOP = 0.07;
const TRUNK: [number, number, number] = [0.42, 0.28, 0.16];

function tree(
  cx: number, cy: number, trunkH: number, crownW: number, crownH: number,
  leaf: [number, number, number],
): TemplateBox[] {
  return [
    { x: cx - 0.08, y: cy - 0.08, w: 0.16, d: 0.16, zBase: PAD_TOP - 0.01, h: trunkH, color: TRUNK },
    {
      x: cx - crownW / 2, y: cy - crownW / 2, w: crownW, d: crownW,
      zBase: PAD_TOP + trunkH - 0.05, h: crownH, color: leaf,
    },
  ];
}

/** Lawn pad, low bushes and a few stylised trees. */
function parkGreenery(): TemplateBox[] {
  const GREEN: [number, number, number] = [0.3, 0.5, 0.25];
  return [
    { x: 0.4, y: 1.3, w: 0.7, d: 0.7, zBase: PAD_TOP - 0.01, h: 0.16, color: GREEN },
    { x: 1.85, y: 1.45, w: 0.55, d: 0.55, zBase: PAD_TOP - 0.01, h: 0.12, color: [0.35, 0.56, 0.28] },
    ...tree(0.75, 0.75, 0.45, 0.72, 0.6, [0.24, 0.46, 0.22]),
    ...tree(2.25, 0.8, 0.55, 0.64, 0.68, [0.3, 0.52, 0.26]),
    ...tree(0.8, 2.2, 0.5, 0.68, 0.62, [0.27, 0.49, 0.23]),
    ...tree(2.2, 2.15, 0.4, 0.58, 0.55, [0.32, 0.55, 0.27]),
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
  boxes: boxes([[0, 0, 3, 3, 0, PAD_TOP, [0.36, 0.56, 0.3]]]).concat(parkGreenery()),
  wedges: [],
};

export const aliases = ["park"];

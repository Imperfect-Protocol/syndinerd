import {
  boxes,
  wedges,
  BROWN,
  type AssetSpec,
  type BuildingTemplate,
  type TemplateBox,
  type TemplateWedge,
} from "./spec";

/** Fish one market sells a day — quoted in the catalogue and its balloon. */
const MARKET_SELLS = 40;

/** Goods colours for market stands: meat, fish, vegetable, bread, clothes, home. */
const GOODS: Array<[number, number, number]> = [
  [0.75, 0.15, 0.12],
  [0.95, 0.62, 0.7],
  [0.2, 0.6, 0.25],
  [0.9, 0.75, 0.3],
  [0.55, 0.57, 0.6],
  [0.45, 0.3, 0.18],
];

/** Market stands: 9 counters in a loose 3×3, every 3rd raised into a
 *  tall booth with an awning, crates and a central well around them. */
function marketBoxes(): TemplateBox[] {
  const parts: TemplateBox[] = [];
  const xs = [0.5, 3.5, 6.5];
  const ys = [0.5, 3.0, 5.5];
  let n = 0;
  for (const y of ys) {
    for (const x of xs) {
      const color = GOODS[n % GOODS.length];
      parts.push({ x, y, w: 2, d: 1, zBase: 0, h: 0.35, color });
      if (n % 3 === 2) {
        parts.push({ x, y, w: 2, d: 1, zBase: 0.35, h: 1.0, color });
      }
      n++;
    }
  }
  parts.push({ x: 0.7, y: 7.6, w: 0.9, d: 0.9, zBase: 0, h: 0.6, color: BROWN });
  parts.push({ x: 7.3, y: 0.7, w: 0.9, d: 0.9, zBase: 0, h: 0.6, color: BROWN });
  parts.push({ x: 7.3, y: 7.5, w: 0.9, d: 0.9, zBase: 0, h: 0.6, color: BROWN });
  parts.push({ x: 1.0, y: 4.6, w: 0.9, d: 0.9, zBase: 0, h: 0.6, color: BROWN });
  parts.push({ x: 4.2, y: 4.2, w: 0.6, d: 0.6, zBase: 0, h: 0.5, color: [0.45, 0.45, 0.47] });
  return parts;
}

function marketWedges(): TemplateWedge[] {
  const parts: TemplateWedge[] = [];
  const xs = [0.5, 3.5, 6.5];
  const ys = [0.5, 3.0, 5.5];
  let n = 0;
  for (const y of ys) {
    for (const x of xs) {
      if (n % 3 === 2) {
        parts.push({ x: x - 0.1, y: y - 0.15, w: 2.2, d: 1.3, zBase: 1.35, h: 0.25, color: [0.85, 0.82, 0.75] });
      }
      n++;
    }
  }
  return parts;
}

export const spec: AssetSpec = {
  kind: "market",
  label: "Market",
  cost: 1_500,
  upkeep: 5,
  requires: ["town_hall"],
  needsWater: false,
  people: 12,
  peoplePer: 30,
  buildDays: 5,
  sells: MARKET_SELLS,
  description: `Sells up to ${MARKET_SELLS} fish a day. Needs a dock and a yard connected by road, or there are no sales.`,
};

export const template: BuildingTemplate = {
  w: 9,
  d: 9,
  boxes: marketBoxes(),
  wedges: marketWedges(),
};

export const aliases = ["market"];

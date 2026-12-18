/**
 * Canonical building templates. Each building is defined ONCE in its
 * canonical orientation (anchor = the footprint's min corner, parts in
 * tile units, X = canonical width, Y = canonical depth) and rotated
 * 90/180/270° on the GPU: expandBuildings() flattens every part into a
 * 48-byte instance that carries the part's offset RELATIVE TO THE
 * FOOTPRINT CENTRE plus a rot count, and the vertex shader applies the
 * 90° steps over the vertical axis.
 */
import type { BuildingKind } from "../lib/economy/god";
import { BUILDING_ATLAS_INDEX } from "./textures/building-svgs";

export interface TemplateBox {
  x: number;
  y: number;
  w: number;
  d: number;
  zBase: number;
  h: number;
  color: [number, number, number];
}

export interface TemplateWedge {
  x: number;
  y: number;
  w: number;
  d: number;
  zBase: number;
  h: number;
  color: [number, number, number];
}

export interface BuildingTemplate {
  w: number;
  d: number;
  boxes: TemplateBox[];
  wedges: TemplateWedge[];
}

const WHITE: [number, number, number] = [0.93, 0.93, 0.89];
const DARK_RED: [number, number, number] = [0.48, 0.13, 0.11];
const ROOF_RED: [number, number, number] = [0.55, 0.14, 0.12];
const GREY_WALL: [number, number, number] = [0.62, 0.63, 0.66];
const ROOF_DARK: [number, number, number] = [0.3, 0.31, 0.34];
const BROWN: [number, number, number] = [0.45, 0.3, 0.18];
const WOOD: [number, number, number] = [0.55, 0.42, 0.3];

/** Goods colours for market stands: meat, fish, vegetable, bread, clothes, home. */
const GOODS: Array<[number, number, number]> = [
  [0.75, 0.15, 0.12],
  [0.95, 0.62, 0.7],
  [0.2, 0.6, 0.25],
  [0.9, 0.75, 0.3],
  [0.55, 0.57, 0.6],
  [0.45, 0.3, 0.18],
];

function boxes(list: Array<[number, number, number, number, number, number, [number, number, number]]>): TemplateBox[] {
  return list.map(([x, y, w, d, zBase, h, color]) => ({ x, y, w, d, zBase, h, color }));
}

function wedges(list: Array<[number, number, number, number, number, number, [number, number, number]]>): TemplateWedge[] {
  return list.map(([x, y, w, d, zBase, h, color]) => ({ x, y, w, d, zBase, h, color }));
}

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

export const TEMPLATES: Record<BuildingKind, BuildingTemplate> = {
  house: {
    w: 3,
    d: 2,
    boxes: boxes([[0, 0, 3, 2, 0, 0.85, WHITE]]),
    wedges: wedges([[-0.15, -0.15, 3.3, 2.3, 0.85, 0.55, DARK_RED]]),
  },
  town_hall: {
    w: 7,
    d: 3,
    boxes: boxes([
      [0, 0, 7, 3, 0, 0.95, GREY_WALL],
      [3, 0, 1, 3, 0, 1.7, GREY_WALL], // the higher element, 1-based cell (4,1)
    ]),
    wedges: wedges([
      [-0.1, -0.1, 3.6, 3.2, 0.95, 0.45, ROOF_DARK],
      [3.5, -0.1, 3.6, 3.2, 0.95, 0.45, ROOF_DARK],
      [2.9, -0.1, 1.2, 3.2, 1.7, 0.35, ROOF_DARK],
    ]),
  },
  church: {
    w: 5,
    d: 5,
    boxes: boxes([
      [0, 0, 5, 5, 0, 0.9, WHITE],
      [2, 0, 1, 1, 0, 3.0, WHITE], // tall 1×1 tower at 1-based cell (3,1)
    ]),
    wedges: wedges([
      [-0.1, -0.1, 5.2, 5.2, 0.9, 0.7, ROOF_RED],
      [1.9, -0.1, 1.2, 1.2, 3.0, 0.5, ROOF_RED],
    ]),
  },
  market: {
    w: 9,
    d: 9,
    boxes: marketBoxes(),
    wedges: marketWedges(),
  },
  yard: {
    w: 2,
    d: 2,
    boxes: boxes([[0.25, 0.25, 1.5, 1.5, 0, 0.7, [0.5, 0.45, 0.4]]]),
    wedges: wedges([[0.15, 0.15, 1.7, 1.7, 0.7, 0.4, [0.35, 0.36, 0.38]]]),
  },
  car_park: {
    w: 2,
    d: 2,
    boxes: boxes([
      [0, 0, 2, 2, 0, 0.06, [0.34, 0.35, 0.37]], // the asphalt pad
      [0.3, 0.25, 0.08, 1.3, 0.06, 0.02, WHITE], // stall lines
      [0.8, 0.25, 0.08, 1.3, 0.06, 0.02, WHITE],
      [1.3, 0.25, 0.08, 1.3, 0.06, 0.02, WHITE],
      [1.55, 1.5, 0.4, 0.45, 0.06, 0.5, GREY_WALL], // the pay booth
    ]),
    wedges: wedges([]),
  },
  dock: {
    w: 1,
    d: 1,
    boxes: boxes([
      [0, 0, 1, 1, 0, 0.12, WOOD],
      [0.68, 0.68, 0.26, 0.26, 0.12, 0.3, BROWN],
    ]),
    wedges: [],
  },
  fishboat: {
    w: 1,
    d: 1,
    boxes: boxes([
      [0.05, 0.2, 0.9, 0.6, 0, 0.25, [0.55, 0.2, 0.16]], // hull, dark red
      [0.5, 0.3, 0.35, 0.4, 0.25, 0.28, [0.92, 0.9, 0.84]], // wheelhouse
      [0.28, 0.42, 0.06, 0.06, 0.25, 0.95, [0.45, 0.32, 0.2]], // mast
    ]),
    wedges: wedges([
      [0.44, 0.24, 0.48, 0.52, 0.53, 0.16, [0.3, 0.3, 0.33]], // wheelhouse roof
    ]),
  },
};

/** Footprint [width, depth] per kind — the template's canonical W×D. */
export function footprintOf(kind: BuildingKind): [number, number] {
  const t = TEMPLATES[kind];
  return [t.w, t.d];
}

/** Rotated footprint: a 90° step swaps width and depth. */
export function rotatedFootprint(kind: BuildingKind, rot: number): [number, number] {
  const [w, d] = footprintOf(kind);
  return rot % 2 === 0 ? [w, d] : [d, w];
}

/** The template's full height (top of its highest part, in tiles above its
 *  base) — the extrusion depth the indexmap hover ray-tests against. */
export function templateHeight(kind: BuildingKind): number {
  const t = TEMPLATES[kind];
  let h = 0;
  for (const p of t.boxes) h = Math.max(h, p.zBase + p.h);
  for (const p of t.wedges) h = Math.max(h, p.zBase + p.h);
  return h;
}

export interface BuildingRef {
  id?: number;
  kind: string;
  i: number;
  j: number;
  rot: number;
  /** Derived by the God's snapshot: a work under construction is a
   *  building site of small concrete boxes until its day arrives. */
  complete?: boolean;
  progress?: number;
}

const MAX_BOX_INSTANCES = 2048;
const MAX_WEDGE_INSTANCES = 1024;

/** Instance: v0=(centerX, centerY, rot, zBase) v1=(relX, relY, sizeX, sizeY)
 *  v2=(height, r, g, b) v3=(buildingId, atlasIndex, -, -) — rel is the part
 *  centre relative to the footprint centre in the CANONICAL orientation.
 *  The id rides every instance so the GPU picking pass can name the
 *  building; atlasIndex selects the kind's cell in the material atlas. */
function writeInstance(
  data: Float32Array, n: number,
  cx: number, cy: number, rot: number, zBase: number,
  relX: number, relY: number, sx: number, sy: number,
  h: number, color: [number, number, number], id = 0, atlasIndex = 0
): void {
  const o = n * 16;
  data[o] = cx;
  data[o + 1] = cy;
  data[o + 2] = rot;
  data[o + 3] = zBase;
  data[o + 4] = relX;
  data[o + 5] = relY;
  data[o + 6] = sx;
  data[o + 7] = sy;
  data[o + 8] = h;
  data[o + 9] = color[0];
  data[o + 10] = color[1];
  data[o + 11] = color[2];
  data[o + 12] = id;
  data[o + 13] = atlasIndex;
}

/** Flatten every building's canonical parts into rotated GPU instances.
 *  Buildings are stored in the economy's window-local tiles; `origin` is
 *  the global tile of that window's (0, 0). `liftAt` returns the ground
 *  elevation (z) at a world tile, so buildings sit on the relief instead
 *  of floating in the sea plane. */
export function expandBuildings(
  buildings: BuildingRef[],
  originI = 0,
  originJ = 0,
  liftAt?: (x: number, y: number) => number
): {
  boxData: Float32Array;
  boxCount: number;
  wedgeData: Float32Array;
  wedgeCount: number;
} {
  const boxData = new Float32Array(MAX_BOX_INSTANCES * 16);
  const wedgeData = new Float32Array(MAX_WEDGE_INSTANCES * 16);
  let boxCount = 0;
  let wedgeCount = 0;
  for (const b of buildings) {
    const t = TEMPLATES[b.kind as BuildingKind];
    if (!t) continue;
    const rot = ((((b.rot | 0) % 4) + 4) % 4);
    const rw = rot % 2 === 0 ? t.w : t.d;
    const rh = rot % 2 === 0 ? t.d : t.w;
    // tile (i,j) sits in [i, i+1] of world tile space, so a footprint of
    // rw tiles anchored at i is centred at i + rw/2
    const cx = originI + b.i + rw / 2;
    const cy = originJ + b.j + rh / 2;
    // seat the whole building on the ground its footprint covers —
    // sampled at TILE CENTRES, which always lie strictly inside the
    // heightmap cuts, so a cut building seats exactly on its concrete
    let lift = 0;
    if (liftAt) {
      const x0 = originI + b.i;
      const y0 = originJ + b.j;
      for (let tj = 0; tj < rh; tj++) {
        for (let ti = 0; ti < rw; ti++) {
          lift = Math.max(lift, liftAt(x0 + ti + 0.5, y0 + tj + 0.5));
        }
      }
    }
    const atlasIndex = BUILDING_ATLAS_INDEX[b.kind as BuildingKind] ?? 0;
    if (b.complete === false) {
      // a building site: a concrete pad and a few small boxes, taller as
      // the work advances, until the real thing rises
      const p = Math.max(0, Math.min(1, b.progress ?? 0));
      writeInstance(boxData, boxCount++, cx, cy, rot, lift, 0, 0, rw * 0.86, rh * 0.86, 0.06, [0.72, 0.73, 0.75], b.id ?? 0, atlasIndex);
      writeInstance(boxData, boxCount++, cx, cy, rot, lift, -rw * 0.22, -rh * 0.22, 0.5, 0.5, 0.12 + 0.55 * p, [0.66, 0.67, 0.70], b.id ?? 0, atlasIndex);
      writeInstance(boxData, boxCount++, cx, cy, rot, lift, rw * 0.24, rh * 0.20, 0.4, 0.4, 0.10 + 0.40 * p, [0.76, 0.77, 0.79], b.id ?? 0, atlasIndex);
      if (p > 0.33) {
        writeInstance(boxData, boxCount++, cx, cy, rot, lift, rw * 0.22, -rh * 0.24, 0.34, 0.34, 0.10 + 0.30 * p, [0.70, 0.71, 0.73], b.id ?? 0, atlasIndex);
      }
      if (p > 0.66) {
        writeInstance(boxData, boxCount++, cx, cy, rot, lift, -rw * 0.24, rh * 0.24, 0.30, 0.30, 0.08 + 0.28 * p, [0.80, 0.81, 0.83], b.id ?? 0, atlasIndex);
      }
      continue;
    }
    for (const p of t.boxes) {
      if (boxCount >= MAX_BOX_INSTANCES) break;
      writeInstance(boxData, boxCount++, cx, cy, rot, p.zBase + lift,
        p.x + p.w / 2 - t.w / 2, p.y + p.d / 2 - t.d / 2, p.w, p.d, p.h, p.color, b.id ?? 0, atlasIndex);
    }
    for (const p of t.wedges) {
      if (wedgeCount >= MAX_WEDGE_INSTANCES) break;
      writeInstance(wedgeData, wedgeCount++, cx, cy, rot, p.zBase + lift,
        p.x + p.w / 2 - t.w / 2, p.y + p.d / 2 - t.d / 2, p.w, p.d, p.h, p.color, b.id ?? 0, atlasIndex);
    }
  }
  return { boxData, boxCount, wedgeData, wedgeCount };
}

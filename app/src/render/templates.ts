/**
 * GPU expansion of building templates. The canonical templates live with
 * their buildings (buildings/<kind>.ts, assembled in buildings/registry.ts);
 * this module flattens every building's parts into a 48-byte instance that
 * carries the part's offset RELATIVE TO THE FOOTPRINT CENTRE plus a rot
 * count, and the vertex shader applies the 90° steps over the vertical
 * axis.
 */
import type { BuildingKind } from "../buildings/spec";
import { TEMPLATES } from "../buildings/registry";
import { materialForPart, materialForSite } from "./building-materials";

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

/** Instance caps shared with the GPU clumps (BoxClump / WedgeClump). */
export const MAX_BOX_INSTANCES = 2048;
export const MAX_WEDGE_INSTANCES = 1024;

/** Instance: v0=(centerX, centerY, rot, zBase) v1=(relX, relY, sizeX, sizeY)
 *  v2=(height, r, g, b) v3=(buildingId, materialIndex, -, -) — rel is the
 *  part centre relative to the footprint centre in the CANONICAL orientation.
 *  The id rides every instance as building metadata (hover picking is the
 *  CPU index-map ray test, not a GPU pass); materialIndex selects the PBR
 *  material layer (albedo/normal/roughness arrays). */
function writeInstance(
  data: Float32Array, n: number,
  cx: number, cy: number, rot: number, zBase: number,
  relX: number, relY: number, sx: number, sy: number,
  h: number, color: [number, number, number], id = 0, materialIndex = 0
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
  data[o + 13] = materialIndex;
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
    const siteMaterial = materialForSite(b.kind);
    if (b.complete === false) {
      // a building site: a concrete pad and a few small boxes, taller as
      // the work advances, until the real thing rises
      const p = Math.max(0, Math.min(1, b.progress ?? 0));
      writeInstance(boxData, boxCount++, cx, cy, rot, lift, 0, 0, rw * 0.86, rh * 0.86, 0.06, [0.72, 0.73, 0.75], b.id ?? 0, siteMaterial);
      writeInstance(boxData, boxCount++, cx, cy, rot, lift, -rw * 0.22, -rh * 0.22, 0.5, 0.5, 0.12 + 0.55 * p, [0.66, 0.67, 0.70], b.id ?? 0, siteMaterial);
      writeInstance(boxData, boxCount++, cx, cy, rot, lift, rw * 0.24, rh * 0.20, 0.4, 0.4, 0.10 + 0.40 * p, [0.76, 0.77, 0.79], b.id ?? 0, siteMaterial);
      if (p > 0.33) {
        writeInstance(boxData, boxCount++, cx, cy, rot, lift, rw * 0.22, -rh * 0.24, 0.34, 0.34, 0.10 + 0.30 * p, [0.70, 0.71, 0.73], b.id ?? 0, siteMaterial);
      }
      if (p > 0.66) {
        writeInstance(boxData, boxCount++, cx, cy, rot, lift, -rw * 0.24, rh * 0.24, 0.30, 0.30, 0.08 + 0.28 * p, [0.80, 0.81, 0.83], b.id ?? 0, siteMaterial);
      }
      continue;
    }
    for (const p of t.boxes) {
      if (boxCount >= MAX_BOX_INSTANCES) break;
      const mat = materialForPart(b.kind, p, false);
      writeInstance(boxData, boxCount++, cx, cy, rot, p.zBase + lift,
        p.x + p.w / 2 - t.w / 2, p.y + p.d / 2 - t.d / 2, p.w, p.d, p.h, p.color, b.id ?? 0, mat);
    }
    for (const p of t.wedges) {
      if (wedgeCount >= MAX_WEDGE_INSTANCES) break;
      const mat = materialForPart(b.kind, p, true);
      writeInstance(wedgeData, wedgeCount++, cx, cy, rot, p.zBase + lift,
        p.x + p.w / 2 - t.w / 2, p.y + p.d / 2 - t.d / 2, p.w, p.d, p.h, p.color, b.id ?? 0, mat);
    }
  }
  return { boxData, boxCount, wedgeData, wedgeCount };
}

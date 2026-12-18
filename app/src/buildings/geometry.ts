/**
 * Pure placement geometry over a building template + spot: the canonical
 * front (+Y edge) turned by rot, rotated dims, and the one-tile-deep road
 * strip just beyond the front plaza. No registry imports — callers pass
 * the template dims they already own.
 */
import type { BuildingTemplate, Spot } from "./spec";

/** The canonical front is the +Y edge; rot turns it exactly like the
 *  GPU's rot2() quarter-turns turn the template. */
export function frontOffset(rot: number): [number, number] {
  switch (rot % 4) {
    case 1: return [-1, 0];
    case 2: return [0, -1];
    case 3: return [1, 0];
    default: return [0, 1];
  }
}

/** A template's footprint dims after a 90° step swaps width and depth. */
export function rotatedDims(t: BuildingTemplate, rot: number): [number, number] {
  return rot % 2 === 0 ? [t.w, t.d] : [t.d, t.w];
}

/** The one-tile-deep road strip just beyond the front plaza — the same
 *  geometry layRoad paints and the placement preview shows. */
export function roadStripTiles(spot: Spot, rw: number, rh: number): Array<[number, number]> {
  const [fx, fy] = frontOffset(spot.rot);
  const across = fx !== 0 ? rh : rw;
  const strip: Array<[number, number]> = [];
  for (let a = 0; a < across; a++) {
    strip.push([
      fx > 0 ? spot.i + rw + 1 : fx < 0 ? spot.i - 2 : spot.i + a,
      fy > 0 ? spot.j + rh + 1 : fy < 0 ? spot.j - 2 : spot.j + a,
    ]);
  }
  return strip;
}

/** The front plaza's tiles: exactly 1 tile deep, exactly the front
 *  side's width (no overhang). The canonical front is the +Y edge;
 *  frontOffset(rot) turns it. */
export function frontPlazaTiles(spot: Spot, rw: number, rh: number): Array<[number, number]> {
  const [fx, fy] = frontOffset(spot.rot);
  const across = fx !== 0 ? rh : rw;
  const tiles: Array<[number, number]> = [];
  for (let a = 0; a < across; a++) {
    tiles.push([
      fx > 0 ? spot.i + rw : fx < 0 ? spot.i - 1 : spot.i + a,
      fy > 0 ? spot.j + rh : fy < 0 ? spot.j - 1 : spot.j + a,
    ]);
  }
  return tiles;
}

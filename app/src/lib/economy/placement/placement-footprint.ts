import { frontOffset } from "../../../buildings/geometry";
import { rotatedFootprint } from "../../../buildings/registry";
import type { BuildingKind } from "../../../buildings/spec";

/** Shared geometry for placement rules: the rotated footprint tiles and
 *  the one-tile-deep front plaza strip. */
export class PlacementFootprint {
  static footprintTiles(kind: BuildingKind, rot: number, i: number, j: number): Array<[number, number]> {
    const [rw, rh] = rotatedFootprint(kind, rot);
    const tiles: Array<[number, number]> = [];
    for (let y = j; y < j + rh; y++) {
      for (let x = i; x < i + rw; x++) tiles.push([x, y]);
    }
    return tiles;
  }

  static withFrontPlaza(kind: BuildingKind, rot: number, i: number, j: number): Array<[number, number]> {
    const [rw, rh] = rotatedFootprint(kind, rot);
    const tiles = this.footprintTiles(kind, rot, i, j);
    const [fx, fy] = frontOffset(rot);
    const across = fx !== 0 ? rh : rw;
    for (let a = 0; a < across; a++) {
      tiles.push([
        fx > 0 ? i + rw : fx < 0 ? i - 1 : i + a,
        fy > 0 ? j + rh : fy < 0 ? j - 1 : j + a,
      ]);
    }
    return tiles;
  }
}

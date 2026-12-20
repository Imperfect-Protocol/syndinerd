/** The concrete plazas: the building footprint pad + the 1-tile front
 *  plaza, paved and cut into the terrain, plus the plaza bitmap. */
import { TILE } from "../../world/terrain";
import { frontOffset, frontPlazaTiles } from "../../../buildings/geometry";
import { rotatedFootprint, rulesFor } from "../../../buildings/registry";
import type { Building, BuildingKind, Spot } from "../../../buildings/spec";
import type { Plot } from "./plot";

/** The front plaza's tiles for a kind at a spot (dims via the registry). */
export function frontPlazaTilesOf(kind: BuildingKind, spot: Spot): Array<[number, number]> {
  const [rw, rh] = rotatedFootprint(kind, spot.rot);
  return frontPlazaTiles(spot, rw, rh);
}

export class Plaza {
  constructor(private readonly plot: Plot) {}

  /** The front plaza's tiles: exactly 1 tile deep, exactly the front
   *  side's width (no overhang). The canonical front is the +Y edge;
   *  frontOffset(rot) turns it. */
  frontPlazaTiles(b: { kind: BuildingKind; i: number; j: number; rot: number }): Array<[number, number]> {
    return frontPlazaTilesOf(b.kind, { i: b.i, j: b.j, rot: b.rot });
  }

  /** Concrete UNDER the building and a plaza IN FRONT of it (the
   *  canonical front is the +Y edge; rot turns it exactly like the
   *  GPU's rot2() quarter-turns turn the template). Boats float — no
   *  concrete at all. */
  layPlaza(building: Building): void {
    if (rulesFor(building.kind).onWater === true) return;
    const footprint = this.footprintTiles(building);
    const plaza = this.frontPlazaTiles(building);
    const base = this.terraceHeight(footprint);
    this.applyVertexLaw(footprint, plaza, base);
    this.pushFlatCuts(building, base);
    this.lowerHeights(footprint, plaza, base);
    this.pave(footprint, plaza);
    this.markSacred(plaza);
  }

  private footprintTiles(building: Building): Array<[number, number]> {
    const [rw, rh] = rotatedFootprint(building.kind, building.rot);
    const tiles: Array<[number, number]> = [];
    for (let y = building.j; y < building.j + rh; y++) {
      for (let x = building.i; x < building.i + rw; x++) tiles.push([x, y]);
    }
    return tiles;
  }

  private terraceHeight(footprint: Array<[number, number]>): number {
    let base = Infinity;
    for (const [x, y] of footprint) {
      base = Math.min(base, this.plot.terrain.heights[this.localIndex(x, y)]);
    }
    return Math.min(1, Math.max(0, base));
  }

  private applyVertexLaw(footprint: Array<[number, number]>, plaza: Array<[number, number]>, base: number): void {
    this.plot.vheights.overwriteSquares(footprint, base);
    this.plot.vheights.overwriteSquares(plaza, base);
  }

  private pushFlatCuts(building: Building, base: number): void {
    const plot = this.plot;
    const [rw, rh] = rotatedFootprint(building.kind, building.rot);
    const [fx, fy] = frontOffset(building.rot);
    const oI = plot.terrain.originI;
    const oJ = plot.terrain.originJ;
    plot.state.flats.push({
      x: oI + building.i,
      y: oJ + building.j,
      w: rw,
      d: rh,
      z: base,
      layer: "building",
    });
    if (fx !== 0) {
      plot.state.flats.push({
        x: oI + (fx > 0 ? building.i + rw : building.i - 1),
        y: oJ + building.j,
        w: 1,
        d: rh,
        z: base,
        layer: "building",
      });
    } else {
      plot.state.flats.push({
        x: oI + building.i,
        y: oJ + (fy > 0 ? building.j + rh : building.j - 1),
        w: rw,
        d: 1,
        z: base,
        layer: "building",
      });
    }
  }

  private lowerHeights(
    footprint: Array<[number, number]>,
    plaza: Array<[number, number]>,
    base: number
  ): void {
    for (const [x, y] of [...footprint, ...plaza]) {
      if (!this.inBounds(x, y)) continue;
      const idx = this.localIndex(x, y);
      this.plot.terrain.heights[idx] = Math.min(this.plot.terrain.heights[idx], base);
    }
  }

  private pave(footprint: Array<[number, number]>, plaza: Array<[number, number]>): void {
    const own = new Set<number>(footprint.map(([x, y]) => this.localIndex(x, y)));
    for (const [x, y] of footprint) this.paveTile(x, y, own);
    for (const [x, y] of plaza) this.paveTile(x, y, own);
  }

  private paveTile(x: number, y: number, own: Set<number>): void {
    if (!this.inBounds(x, y)) return;
    const plot = this.plot;
    const idx = this.localIndex(x, y);
    if (plot.terrain.tiles[idx] === TILE.WATER) return;
    if (plot.occ[idx] === 1 && !own.has(idx)) return;
    plot.terrain.tiles[idx] = TILE.CONCRETE;
    if (!plot.state.concrete.includes(idx)) plot.state.concrete.push(idx);
  }

  private markSacred(plaza: Array<[number, number]>): void {
    for (const [x, y] of plaza) {
      if (!this.inBounds(x, y)) continue;
      const idx = this.localIndex(x, y);
      if (this.plot.plazaBits[idx] !== 1) {
        this.plot.plazaBits[idx] = 1;
        this.plot.state.plazas.push(idx);
      }
    }
  }

  private inBounds(x: number, y: number): boolean {
    const size = this.plot.terrain.size;
    return x >= 0 && y >= 0 && x < size && y < size;
  }

  private localIndex(x: number, y: number): number {
    return y * this.plot.terrain.size + x;
  }
}

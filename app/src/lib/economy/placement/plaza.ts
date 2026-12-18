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
    const plot = this.plot;
    const [rw, rh] = rotatedFootprint(building.kind, building.rot);
    const [fx, fy] = frontOffset(building.rot);
    const size = plot.terrain.size;
    const inBounds = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < size && y < size;
    const local = (x: number, y: number): number => y * size + x;

    const footprint: Array<[number, number]> = [];
    for (let y = building.j; y < building.j + rh; y++) {
      for (let x = building.i; x < building.i + rw; x++) footprint.push([x, y]);
    }
    const plaza = this.frontPlazaTiles(building);
    const own = new Set<number>(footprint.map(([x, y]) => local(x, y)));

    // the terrace sits at the LOWEST height of the terrain fragment
    let base = Infinity;
    for (const [x, y] of footprint) base = Math.min(base, plot.terrain.heights[local(x, y)]);
    base = Math.min(1, Math.max(0, base));

    // the vertex law: the building's squares overwrite their four corner
    // vertices with the terrace height (a square's height is the min of
    // its four vertices; shared corners propagate to the neighbours)
    plot.vheights.overwriteSquares(footprint, base);
    plot.vheights.overwriteSquares(plaza, base);

    // heightmap cuts in GLOBAL coords: the footprint and the plaza strip
    const oI = plot.terrain.originI;
    const oJ = plot.terrain.originJ;
    plot.state.flats.push({ x: oI + building.i, y: oJ + building.j, w: rw, d: rh, z: base, layer: "building" });
    if (fx !== 0) {
      plot.state.flats.push({
        x: oI + (fx > 0 ? building.i + rw : building.i - 1),
        y: oJ + building.j, w: 1, d: rh, z: base, layer: "building",
      });
    } else {
      plot.state.flats.push({
        x: oI + building.i,
        y: oJ + (fy > 0 ? building.j + rh : building.j - 1), w: rw, d: 1, z: base, layer: "building",
      });
    }

    // the window remembers the clamped elevations too
    for (const [x, y] of [...footprint, ...plaza]) {
      if (!inBounds(x, y)) continue;
      const idx = local(x, y);
      plot.terrain.heights[idx] = Math.min(plot.terrain.heights[idx], base);
    }

    const pave = (x: number, y: number): void => {
      if (!inBounds(x, y)) return;
      const idx = local(x, y);
      if (plot.terrain.tiles[idx] === TILE.WATER) return;
      if (plot.occ[idx] === 1 && !own.has(idx)) return; // another's footprint
      plot.terrain.tiles[idx] = TILE.CONCRETE;
      if (!plot.state.concrete.includes(idx)) plot.state.concrete.push(idx);
    };
    for (const [x, y] of footprint) pave(x, y);
    for (const [x, y] of plaza) pave(x, y);

    // the plaza tiles are sacred ground — no road, no building crosses them
    for (const [x, y] of plaza) {
      if (!inBounds(x, y)) continue;
      const idx = local(x, y);
      if (plot.plazaBits[idx] !== 1) {
        plot.plazaBits[idx] = 1;
        plot.state.plazas.push(idx);
      }
    }
  }
}

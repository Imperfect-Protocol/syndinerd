/** The auto-finder: scans the plot row-major for a free buildable spot
 *  whose whole rotated footprint (plus front plaza) fits, scoring
 *  deterministically for the flavour words ("at the east coast"), with
 *  the facing chosen deterministically among the ones that fit. */
import { TILE, isBuildable, isWater } from "../../world/terrain";
import { frontOffset } from "../../../buildings/geometry";
import { rotatedFootprint, rulesFor } from "../../../buildings/registry";
import type { BuildingKind } from "../../../buildings/spec";
import { hash01 } from "../../world/rng";
import { placementContextFor } from "./spot-validator";
import type { Plot } from "./plot";

export class SpotFinder {
  constructor(private readonly plot: Plot) {}

  findSpot(
    text: string,
    opts: { preferWater: boolean; preferEast: boolean; kind: BuildingKind; onWater?: boolean }
  ): { i: number; j: number; rot: number } | null {
    const plot = this.plot;
    const terrain = plot.terrain;
    const wantsWater = opts.preferWater || /coast|shore|sea|water|harbour|harbor|beach/.test(text);
    const east = opts.preferEast || /east/.test(text);
    const west = /west/.test(text);
    const north = /north/.test(text);
    const south = /south/.test(text);
    const center = /center|centre|middle/.test(text);
    const avoidWater = /avoid water/.test(text);
    const size = terrain.size;

    let best: { i: number; j: number; rot: number; score: number } | null = null;
    for (let j = 0; j < size; j++) {
      for (let i = 0; i < size; i++) {
        for (const rot of this.rotOrder(i, j)) {
          const [rw, rh] = rotatedFootprint(opts.kind, rot);
          if (i + rw > size || j + rh > size) continue;

          // the footprint's tiles plus the front plaza's tiles (1 tile
          // deep, exactly the front's width) must ALL be valid
          const candidates: Array<[number, number]> = [];
          for (let y = j; y < j + rh; y++) {
            for (let x = i; x < i + rw; x++) candidates.push([x, y]);
          }
          if (!opts.onWater) {
            const [fx, fy] = frontOffset(rot);
            const across = fx !== 0 ? rh : rw;
            for (let a = 0; a < across; a++) {
              candidates.push([
                fx > 0 ? i + rw : fx < 0 ? i - 1 : i + a,
                fy > 0 ? j + rh : fy < 0 ? j - 1 : j + a,
              ]);
            }
          }

          let fits = true;
          let waterNear = false;
          let concreteTiles = 0;
          let shoreTouch = false; // boat only: water next to land
          for (const [x, y] of candidates) {
            if (x < 0 || y < 0 || x >= size || y >= size) {
              fits = false;
              break;
            }
            const idx = y * size + x;
            const t = terrain.tiles[idx];
            if (opts.onWater) {
              // a boat floats ON the water: every tile must be free sea
              if (plot.occ[idx] === 1 || t !== TILE.WATER) {
                fits = false;
                break;
              }
              if (
                (x > 0 && terrain.tiles[y * size + x - 1] !== TILE.WATER) ||
                (x < size - 1 && terrain.tiles[y * size + x + 1] !== TILE.WATER) ||
                (y > 0 && terrain.tiles[(y - 1) * size + x] !== TILE.WATER) ||
                (y < size - 1 && terrain.tiles[(y + 1) * size + x] !== TILE.WATER)
              ) shoreTouch = true;
            } else {
              // footprint or plaza: dry, unoccupied, off the plazas,
              // never sitting on a road
              if (
                plot.occ[idx] === 1 || plot.plazaBits[idx] === 1 || t === TILE.ROAD ||
                !isBuildable(terrain, x, y)
              ) {
                fits = false;
                break;
              }
              if (t === TILE.CONCRETE) concreteTiles++;
              if (
                isWater(terrain, x - 1, y) || isWater(terrain, x + 1, y) ||
                isWater(terrain, x, y - 1) || isWater(terrain, x, y + 1)
              ) waterNear = true;
            }
          }
          if (!fits) continue;
          if (opts.onWater) waterNear = true; // it IS the water
          if (wantsWater && !waterNear) continue;
          if (!wantsWater && waterNear && avoidWater) continue;
          // a dock's ROAD side must stand on dry land — its road strip
          // (one tile beyond the front plaza) may never be water or leave
          // the plot. The dock's own rule owns the check; spotInvalid
          // enforces the same rule, so the finder must only propose spots
          // that survive it.
          if (opts.kind === "dock" && rulesFor(opts.kind).validate?.(placementContextFor(plot), { i, j, rot }))
            continue;

          const ci = i + rw / 2;
          const cj = j + rh / 2;
          let score = 0;
          if (east) score += ci * 3;
          if (west) score += (size - ci) * 3;
          if (north) score += cj * 3;
          if (south) score += (size - cj) * 3;
          if (center) score -= Math.abs(ci - 24) + Math.abs(cj - 24);
          if (wantsWater) score += 40; // strongly prefer true shoreline
          score += concreteTiles * 50; // paved ground — the market above all wants concrete
          if (opts.onWater) score += shoreTouch ? 30 : 0; // moor near the shore
          const t = terrain.tiles[j * size + i];
          if (t === TILE.SAND || t === TILE.COAST) score += wantsWater ? 4 : 1;
          if (opts.kind === "farm") {
            if (t === TILE.GRASS) score += 6; // plains crop ground
            let lo = Infinity;
            let hi = -Infinity;
            for (let yy = j; yy < j + rh; yy++) {
              for (let xx = i; xx < i + rw; xx++) {
                const h = terrain.heights[yy * size + xx];
                if (h < lo) lo = h;
                if (h > hi) hi = h;
              }
            }
            score -= (hi - lo) * 20; // flat ground suits a field
          }
          score += hash01(i, j) * 2; // deterministic tie-break variety
          if (!best || score > best.score) best = { i, j, rot, score };
        }
      }
    }
    return best ? { i: best.i, j: best.j, rot: best.rot } : null;
  }

  /** Deterministic 90°-step facing order for an anchor tile. */
  private rotOrder(i: number, j: number): number[] {
    const start = Math.floor(hash01(i, j) * 4);
    return [0, 1, 2, 3].map((k) => (start + k) % 4);
  }
}

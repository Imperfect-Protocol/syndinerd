import { hash01, tileNoise2D } from "./rng";
import {
  BEACH, FEATURE_SCALE, FlatPatch, NOISE_LAYERS, Region, SEA, TILE,
} from "./terrain-config";

/**
 * The infinite terrain: pure functions of a global tile coordinate.
 * The field is a sum of unbounded value noises; classification is the
 * classic lowland/beach/rock split, with waterline seams added from the
 * sampled heights so a coast reads the same wherever the window sits.
 */
export class TerrainField {
  private readonly low: (x: number, y: number) => number;
  private readonly mid: (x: number, y: number) => number;
  private readonly fine: (x: number, y: number) => number;
  private readonly ore: (x: number, y: number) => number;
  /** Building cuts, clamped in heightAt (see FlatPatch). */
  flats: FlatPatch[] = [];

  constructor(readonly seed: number) {
    this.low = tileNoise2D(
      seed * NOISE_LAYERS.low.mul + NOISE_LAYERS.low.add, NOISE_LAYERS.low.cells);
    this.mid = tileNoise2D(
      seed * NOISE_LAYERS.mid.mul + NOISE_LAYERS.mid.add, NOISE_LAYERS.mid.cells);
    this.fine = tileNoise2D(
      seed * NOISE_LAYERS.fine.mul + NOISE_LAYERS.fine.add, NOISE_LAYERS.fine.cells);
    this.ore = tileNoise2D(
      seed * NOISE_LAYERS.ore.mul + NOISE_LAYERS.ore.add, NOISE_LAYERS.ore.cells);
  }

  /** The continuous height, 0..1, at a global tile coordinate. */
  heightAt(x: number, y: number): number {
    let h = 0.55 * this.low(x, y) + 0.3 * this.mid(x, y) + 0.15 * this.fine(x, y);
    for (const f of this.flats) {
      if (x >= f.x && x <= f.x + f.w && y >= f.y && y <= f.y + f.d) {
        h = Math.min(h, f.z);
      }
    }
    return h;
  }

  isWater(x: number, y: number): boolean {
    return this.heightAt(x, y) < SEA;
  }

  /** Sample a size×size window starting at (originX, originY). One padded
   *  ring is sampled around it so the waterline seams see their neighbours. */
  region(originX: number, originY: number, size: number): Region {
    const pad = size + 2;
    const hs = new Float32Array(pad * pad);
    for (let j = 0; j < pad; j++) {
      for (let i = 0; i < pad; i++) {
        hs[j * pad + i] = this.heightAt(originX + i - 1, originY + j - 1);
      }
    }

    const tiles = new Uint8Array(size * size);
    const heights = new Float32Array(size * size);
    for (let j = 0; j < size; j++) {
      for (let i = 0; i < size; i++) {
        const p = (j + 1) * pad + (i + 1);
        const h = hs[p];
        const gx = originX + i;
        const gy = originY + j;
        const idx = j * size + i;
        heights[idx] = h;

        let tile: number;
        if (h < SEA) {
          tile = TILE.WATER;
        } else if (h < BEACH) {
          tile = TILE.SAND;
        } else if (this.ore(gx, gy) > 0.74) {
          tile = TILE.GRAVEL;
        } else {
          tile = TILE.GRASS;
        }

        // The waterline seam: sand beside water is coast; an occasional
        // grass bank beside water becomes coast too.
        if (tile === TILE.SAND || tile === TILE.GRASS) {
          const wet =
            hs[p - 1] < SEA || hs[p + 1] < SEA ||
            hs[p - pad] < SEA || hs[p + pad] < SEA;
          if (wet && (tile === TILE.SAND || hash01(gx * 7 + this.seed, gy * 13) > 0.5)) {
            tile = TILE.COAST;
          }
        }
        tiles[idx] = tile;
      }
    }
    return { tiles, heights };
  }
}

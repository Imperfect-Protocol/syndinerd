// 48x48 flat tile world. Tiles are coherent: water only appears from a height
// field, sand rings the water, coast marks the water+sand seam, gravel patches
// into grass. East edge is pushed below sea level so a coast always exists.

import { hash01, mulberry32, valueNoise2D } from "./rng";

export const WORLD_SIZE = 48;

export const TILE = {
  WATER: 0,
  SAND: 1,
  COAST: 2,
  GRASS: 3,
  GRAVEL: 4,
  CONCRETE: 5,
} as const;
export type TileId = (typeof TILE)[keyof typeof TILE];

export interface Terrain {
  size: number;
  /** Row-major size*size tile ids. */
  tiles: Uint8Array;
}

const SEA = 0.34;
const BEACH = 0.43;

export function generateTerrain(seed: number): Terrain {
  const rand = mulberry32(seed ^ 0x5f3759df);
  const low = valueNoise2D(seed + 101, 5);
  const mid = valueNoise2D(seed + 202, 11);
  const fine = valueNoise2D(seed + 303, 23);
  const ore = valueNoise2D(seed + 404, 9);

  const size = WORLD_SIZE;
  const tiles = new Uint8Array(size * size);

  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      const u = i / (size - 1);
      const v = j / (size - 1);
      let h = 0.55 * low(u, v) + 0.3 * mid(u, v) + 0.15 * fine(u, v);

      // Guaranteed east coast: push the eastern strip below sea level.
      const fromEast = size - 1 - i;
      if (fromEast < 7) h -= (7 - fromEast) / 7 * 0.5;

      // Soft island falloff at the remaining borders so water frames the map.
      const border = Math.min(i, j, fromEast, size - 1 - j);
      if (border < 4) h -= (4 - border) / 4 * 0.28;

      const idx = j * size + i;
      if (h < SEA) {
        tiles[idx] = TILE.WATER;
      } else if (h < BEACH) {
        tiles[idx] = TILE.SAND;
      } else if (ore(u, v) > 0.74) {
        tiles[idx] = TILE.GRAVEL;
      } else {
        tiles[idx] = TILE.GRASS;
      }
    }
  }

  // Coastline: sand touching water becomes the water+sand seam tile.
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      const idx = j * size + i;
      if (tiles[idx] !== TILE.SAND) continue;
      const touchesWater =
        (i > 0 && tiles[idx - 1] === TILE.WATER) ||
        (i < size - 1 && tiles[idx + 1] === TILE.WATER) ||
        (j > 0 && tiles[idx - size] === TILE.WATER) ||
        (j < size - 1 && tiles[idx + size] === TILE.WATER);
      if (touchesWater) tiles[idx] = TILE.COAST;
    }
  }

  // A few inland ponds get sandy rims too (any non-water beside water → sand seam).
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      const idx = j * size + i;
      if (tiles[idx] !== TILE.GRASS) continue;
      const touchesWater =
        (i > 0 && tiles[idx - 1] === TILE.WATER) ||
        (i < size - 1 && tiles[idx + 1] === TILE.WATER) ||
        (j > 0 && tiles[idx - size] === TILE.WATER) ||
        (j < size - 1 && tiles[idx + size] === TILE.WATER);
      if (touchesWater && hash01(i * 7 + seed, j * 13) > 0.5) tiles[idx] = TILE.COAST;
    }
  }

  void rand; // reserved for future scatter detail
  return { size, tiles };
}

export function isWater(terrain: Terrain, i: number, j: number): boolean {
  if (i < 0 || j < 0 || i >= terrain.size || j >= terrain.size) return false;
  return terrain.tiles[j * terrain.size + i] === TILE.WATER;
}

export function isBuildable(terrain: Terrain, i: number, j: number): boolean {
  if (i < 0 || j < 0 || i >= terrain.size || j >= terrain.size) return false;
  const t = terrain.tiles[j * terrain.size + i];
  return t !== TILE.WATER;
}

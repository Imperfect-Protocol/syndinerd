// One continuous terrain field sampled over global tile coordinates, in the
// same spirit as SkyNERD's single `heightAt`: the world has no edges, only a
// small tile that happens to be visible. A city is a 48×48 window onto it —
// the economy works in window-local indices, the field itself is unbounded.
// Water, sand, coast, grass and gravel all come from the height field, so
// adjacent windows always meet on the same land and sea.

import { hash01, tileNoise2D } from "./rng";

export const WORLD_SIZE = 48;

/** World scale: one tile = 10 m; visibility fades out at a 2 km radius. */
export const TILE_METRES = 10;
export const VISIBILITY_RANGE_M = 2000;
export const VISIBILITY_RADIUS_TILES = VISIBILITY_RANGE_M / TILE_METRES;
/** Haze begins at 500 m and reaches full fog at 2 km. */
export const HAZE_START_TILES = 50;

/** The economy's working window default: centred on the world origin. */
export const DEFAULT_ORIGIN = -WORLD_SIZE / 2;

export const SEA = 0.34;
export const BEACH = 0.43;

/** How many flat patches (building terraces + road tiles) the GPU
 *  uniform can hold. The WGSL law sizes its array from this. */
export const FLATS_CAPACITY = 512;

/** How many tiles the highest land rises above the waterline. Tall relief:
 *  with features scaled 4× wide, the amplitude keeps hills reading as
 *  hills in the isometric view. Building/road flats still cut terraces. */
export const RELIEF = 4.0;

/** Spatial scale of the procedural features (hills, lakes, ore pockets)
 *  relative to one tile: 2 makes every hill/lake span ~2× more tiles, so
 *  landforms read larger compared to houses. Applied to every noise cell
 *  in TerrainField and its WGSL twin alike. */
export const FEATURE_SCALE = 1;

/** The one salt schedule for the field's four noises, shared verbatim with
 *  the WGSL twin: layer salt = seed * mul + add, sampled with `cells`
 *  lattice cells. Keeping it here means reseeding moves the economy's CPU
 *  field and the drawn ground together, so placement and `/show` agree. */
export const NOISE_LAYERS = {
  low: { mul: 3, add: 5, cells: (WORLD_SIZE / 5) * FEATURE_SCALE },
  mid: { mul: 7, add: 11, cells: (WORLD_SIZE / 11) * FEATURE_SCALE },
  fine: { mul: 11, add: 3, cells: (WORLD_SIZE / 23) * FEATURE_SCALE },
  ore: { mul: 5, add: 7, cells: (WORLD_SIZE / 9) * FEATURE_SCALE },
} as const;

/** The render elevation (tiles, z) of a field height: water stays at the
 *  plane, land rises gently from the shoreline. */
export function elevationOf(height: number): number {
  return Math.max(0, height - SEA) * RELIEF;
}

export const TILE = {
  WATER: 0,
  SAND: 1,
  COAST: 2,
  GRASS: 3,
  GRAVEL: 4,
  CONCRETE: 5,
  ROAD: 6,
} as const;
export type TileId = (typeof TILE)[keyof typeof TILE];

export interface Terrain {
  size: number;
  /** The world seed; the whole infinite field derives from it. */
  seed: number;
  /** Global tile of local (0, 0). */
  originI: number;
  originJ: number;
  /** Row-major size*size tile ids for the economy's window. */
  tiles: Uint8Array;
  /** Row-major elevation, metres — kept flat-rendered but remembered. */
  heights: Float32Array;
}

/** A window of the field: tile ids plus the elevations they came from. */
export interface Region {
  tiles: Uint8Array;
  heights: Float32Array;
}

/** A heightmap cut: inside the patch rectangle the field height is
 *  min(procedural noise, z). Buildings and their plazas cut the terrain
 *  this way; roads just drape on whatever surface is there. */
export interface FlatPatch {
  x: number;
  y: number;
  w: number;
  d: number;
  /** The field height (0..1) everything in the patch is clamped down to. */
  z: number;
  /** Which base-elevation bitmap the cut belongs to (default building). */
  layer?: "building" | "road" | "boat";
}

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

/** The economy's 48×48 window at a global tile origin. */
export function generateTerrain(
  seed: number,
  originI: number = DEFAULT_ORIGIN,
  originJ: number = DEFAULT_ORIGIN
): Terrain {
  const region = new TerrainField(seed).region(originI, originJ, WORLD_SIZE);
  return { size: WORLD_SIZE, seed, originI, originJ, tiles: region.tiles, heights: region.heights };
}

/** The patch heightmap: the ONE procedural height law, shared verbatim by
 *  Convex server and browser client. terrainHeightMap is PER VERTEX: the
 *  patch is 48×48 squares, the map is 49×49 corner heights (the GPU
 *  evaluates the field at exactly these lattice points), h[j*49+i] =
 *  field(originI+i, originJ+j). Pure procedural — no cuts, nothing
 *  generated or stored. Server and client call this same function with
 *  the same (seed, origin), so their heightmaps are the same array. */
export const PATCH_VERTS = WORLD_SIZE + 1;

export function patchHeights(
  seed: number,
  originI: number,
  originJ: number
): Float32Array {
  const field = new TerrainField(seed);
  const h = new Float32Array(PATCH_VERTS * PATCH_VERTS);
  for (let j = 0; j < PATCH_VERTS; j++) {
    for (let i = 0; i < PATCH_VERTS; i++) {
      h[j * PATCH_VERTS + i] = field.heightAt(originI + i, originJ + j);
    }
  }
  return h;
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

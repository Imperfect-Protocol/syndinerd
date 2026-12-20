/** Terrain constants, tile ids and data types shared by the CPU field and GPU twin. */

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

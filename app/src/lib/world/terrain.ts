// One continuous terrain field sampled over global tile coordinates, in the
// same spirit as SkyNERD's single `heightAt`: the world has no edges, only a
// small tile that happens to be visible. A city is a 48×48 window onto it —
// the economy works in window-local indices, the field itself is unbounded.
// Water, sand, coast, grass and gravel all come from the height field, so
// adjacent windows always meet on the same land and sea.

import { DEFAULT_ORIGIN, TILE, WORLD_SIZE, type Terrain } from "./terrain-config";
import { TerrainField } from "./terrain-field";

export {
  BEACH,
  DEFAULT_ORIGIN,
  FEATURE_SCALE,
  FLATS_CAPACITY,
  HAZE_START_TILES,
  NOISE_LAYERS,
  RELIEF,
  SEA,
  TILE,
  TILE_METRES,
  VISIBILITY_RADIUS_TILES,
  VISIBILITY_RANGE_M,
  WORLD_SIZE,
  elevationOf,
  type FlatPatch,
  type Region,
  type Terrain,
  type TileId,
} from "./terrain-config";
export { TerrainField } from "./terrain-field";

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

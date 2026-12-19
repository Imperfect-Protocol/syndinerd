/**
 * The terrain law in WGSL — the GPU twin of `lib/world/terrain.ts`.
 *
 * `fieldHeight` is the same sum of unbounded value noises, with the same
 * lattice hash (`hash01(ix + salt, iy - salt)`) and the same smoothstep
 * weights, so the drawn ground and the economy's water/buildability tests
 * agree. The world seed rides the biome texture's single u32 texel
 * (binding 2), which keeps every lattice index exact.
 *
 * Rendering uses LOW relief: `surfaceZ` lifts land out of the sea plane by
 * `RELIEF` tiles at full height and leaves water flat. The surface is still
 * sampled over an unbounded plane — panning never reaches an edge.
 */
import { BEACH, NOISE_LAYERS, RELIEF, SEA, WORLD_SIZE } from "@/lib/world/terrain";
export function terrainWgsl(relief: boolean): string {
  return /* wgsl */ `
const SEA   : f32 = ${SEA};
const BEACH : f32 = ${BEACH};
const RELIEF: f32 = ${RELIEF};

// hash01(ix, iy): u32 arithmetic wraps exactly like Math.imul, and
// negative lattice indices are the same two's-complement words.
fn hash01(ix : i32, iy : i32) -> f32 {
  var h = u32(ix) * 374761393u + u32(iy) * 668265263u;
  h = (h ^ (h >> 13u)) * 1274126177u;
  h = h ^ (h >> 16u);
  return f32(h) / 4294967296.0;
}

// value noise on the unbounded lattice: hash01(ix + salt, iy - salt)
fn value2(p : vec2<f32>, cell : f32, salt : i32) -> f32 {
  let g = p / cell;
  let i = floor(g);
  let s = g - i;
  let fx = s.x * s.x * (3.0 - 2.0 * s.x);
  let fy = s.y * s.y * (3.0 - 2.0 * s.y);
  let x0 = i32(i.x);
  let y0 = i32(i.y);
  let n00 = hash01(x0 + salt, y0 - salt);
  let n10 = hash01(x0 + 1 + salt, y0 - salt);
  let n01 = hash01(x0 + salt, y0 + 1 - salt);
  let n11 = hash01(x0 + 1 + salt, y0 + 1 - salt);
  let a = n00 + (n10 - n00) * fx;
  let b = n01 + (n11 - n01) * fx;
  return a + (b - a) * fy;
}

fn worldSeed() -> i32 {
  return i32(textureLoad(biomeTex, vec2<i32>(0, 0), 0).r);
}

// The height composes FOUR sources, one lookup each:
//   1. the procedural terrain (water vs land — computed below from the
//      noise, water lying flat at the sea plane);
//   2. a BUILDINGS bitmap — base elevation of each building's terrace;
//   3. a ROADS bitmap — base elevation of each road tile's bed;
//   4. a BOATS bitmap — base elevation of each boat (reserved; boats
//      ride the sea plane today).
// The three bitmaps are 48×48, uploaded once by WorldView.setFlats
// whenever the terrain changes — never per frame. Layer L's tile (ix, iy)
// is component ix%4 of flats[1 + 576*L + 12*iy + ix/4]; element 0 is the
// city plot's global origin; 1e6 means "no cut". The composed height is
// min(terrain, buildings, roads, boats) at the tile under the point —
// the same law TerrainField.heightAt computes on the CPU, in O(1).
@group(0) @binding(5) var<uniform> flats : array<vec4<f32>, ${1 + 3 * 12 * WORLD_SIZE}>;
// binding 6 — the SERVER's 48×48 patch heights (r32float), uploaded by
// WorldView.setServerHeights for the /show serverheight debug map. One
// texel per patch square, texel (0,0) = the patch's global origin.
@group(0) @binding(6) var serverHeights : texture_2d<f32>;

fn flatClamp(hIn : f32, p : vec2<f32>) -> f32 {
  var h = hIn;
  let o = flats[0].xy;
  let lx = p.x - o.x;
  let ly = p.y - o.y;
  if (lx >= 0.0 && ly >= 0.0 && lx < ${WORLD_SIZE}.0 && ly < ${WORLD_SIZE}.0) {
    let ix = i32(lx);
    let iy = i32(ly);
    // the mesh lattice sits on exact tile corners, and a cut square is
    // closed — such a point also takes the cuts of the tiles behind it
    for (var dy = 0; dy < 2; dy++) {
      for (var dx = 0; dx < 2; dx++) {
        if (dx == 1 && (fract(lx) != 0.0 || ix == 0)) { continue; }
        if (dy == 1 && (fract(ly) != 0.0 || iy == 0)) { continue; }
        let nx = ix - dx;
        let ny = iy - dy;
        let q = 1 + 12 * ny + nx / 4;
        let c = nx % 4;
        let cut = min(flats[q][c], min(flats[q + 576][c], flats[q + 1152][c]));
        h = min(h, cut);
      }
    }
  }
  return h;
}

// the shared salt schedule (NOISE_LAYERS in lib/world/terrain.ts)
fn layerSalt(s : i32, mul : i32, add : i32) -> i32 {
  return s * mul + add;
}

// the continuous field height, 0..1 (below SEA is water); named apart
// from WGSL_COMMON's texture-reading heightAt.
fn fieldHeight(p : vec2<f32>) -> f32 {
  let s = worldSeed();
  return flatClamp(0.55 * value2(p, ${NOISE_LAYERS.low.cells}, layerSalt(s, ${NOISE_LAYERS.low.mul}, ${NOISE_LAYERS.low.add}))
       + 0.30 * value2(p, ${NOISE_LAYERS.mid.cells}, layerSalt(s, ${NOISE_LAYERS.mid.mul}, ${NOISE_LAYERS.mid.add}))
       + 0.15 * value2(p, ${NOISE_LAYERS.fine.cells}, layerSalt(s, ${NOISE_LAYERS.fine.mul}, ${NOISE_LAYERS.fine.add})), p);
}

// the drawn elevation in tiles: water is the z=0 plane, land rises gently.
// This vertex variant is compiled with relief either on or flat.
fn surfaceZ(p : vec2<f32>) -> f32 {
${relief ? "  return max(fieldHeight(p) - SEA, 0.0) * RELIEF;" : "  return 0.0;"}
}

// the surface normal by central differences (SkyNERD's relief law)
fn groundNormal(p : vec2<f32>) -> vec3<f32> {
  let e = 0.75;
  let dx = (surfaceZ(p + vec2<f32>(e, 0.0)) - surfaceZ(p - vec2<f32>(e, 0.0))) / (2.0 * e);
  let dy = (surfaceZ(p + vec2<f32>(0.0, e)) - surfaceZ(p - vec2<f32>(0.0, e))) / (2.0 * e);
  return normalize(vec3<f32>(-dx, -dy, 1.0));
}
`;
}

export const TERRAIN_WGSL = terrainWgsl(true);

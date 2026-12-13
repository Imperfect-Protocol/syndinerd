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
import { BEACH, FLATS_CAPACITY, RELIEF, SEA } from "@/lib/world/terrain";
export const TERRAIN_WGSL = /* wgsl */ `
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

// Building cuts, uploaded by WorldView.setFlats: element 0 counts the
// patches; patch i is flats[1+2i] = (x, y, w, d) and flats[2+2i] = (z,...).
// Inside a patch the field is min(noise, z) — the terrain is cut to fit
// the buildings, exactly like TerrainField.heightAt on the CPU.
@group(0) @binding(5) var<uniform> flats : array<vec4<f32>, ${1 + 2 * FLATS_CAPACITY}>;

fn flatClamp(hIn : f32, p : vec2<f32>) -> f32 {
  var h = hIn;
  let count = i32(flats[0].x);
  for (var i = 0; i < count; i++) {
    let a = flats[1 + 2 * i];
    let b = flats[2 + 2 * i];
    if (p.x >= a.x && p.x <= a.x + a.z && p.y >= a.y && p.y <= a.y + a.w) {
      h = min(h, b.x);
    }
  }
  return h;
}

// the continuous field height, 0..1 (below SEA is water); named apart
// from WGSL_COMMON's texture-reading heightAt.
fn fieldHeight(p : vec2<f32>) -> f32 {
  let s = worldSeed();
  return flatClamp(0.55 * value2(p, 9.6, s + 101)
       + 0.30 * value2(p, 4.3636363, s + 202)
       + 0.15 * value2(p, 2.0869565, s + 303), p);
}

// the drawn elevation in tiles: water is the z=0 plane, land rises gently
fn surfaceZ(p : vec2<f32>) -> f32 {
  return max(fieldHeight(p) - SEA, 0.0) * RELIEF;
}

// the surface normal by central differences (SkyNERD's relief law)
fn groundNormal(p : vec2<f32>) -> vec3<f32> {
  let e = 0.75;
  let dx = (surfaceZ(p + vec2<f32>(e, 0.0)) - surfaceZ(p - vec2<f32>(e, 0.0))) / (2.0 * e);
  let dy = (surfaceZ(p + vec2<f32>(0.0, e)) - surfaceZ(p - vec2<f32>(0.0, e))) / (2.0 * e);
  return normalize(vec3<f32>(-dx, -dy, 1.0));
}
`;

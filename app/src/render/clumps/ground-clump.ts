/**
 * GroundClump — the infinite world drawn the SkyNERD way.
 *
 * The terrain is a CONTINUOUS height field sampled over unbounded global
 * tile coordinates (the GPU twin of `TerrainField`, in terrain-wgsl.ts).
 * A static tessellated mesh follows the camera by shifting its integer
 * window origin, so panning never runs out of land and never shows a seam.
 * The relief is deliberately LOW (RELIEF tiles at full height): the
 * isometric view reads as gentle country, not mountains, and water is the
 * flat z = 0 sea plane. Normals come from the field, so the one sun shades
 * the slopes exactly as SkyNERD shades its land.
 *
 * Three draws share this clump:
 *   - the ground mesh: per-pixel palette (deep water -> shoal -> sand ->
 *     grass), relief-shaded, dimmed to half light outside the claim;
 *   - the economy's edits: one draped quad per concrete/road tile;
 *   - the claim grid: a draped 48×48 mesh with antialiased green hairlines.
 *
 * The claim origin rides the Frame record's spare `params` row (y, z); the
 * view window's integer origin rides params.x/params.w; the world seed
 * rides the biome texture's single u32 texel (binding 2). Only syndinerd
 * reads any of these.
 */
import { BUF, GpuBuffer, RenderClump, WGSL_COMMON, WGSL_MATERIAL } from "imperfect-graphics";
import type { GpuDevice } from "imperfect-graphics";
import type {
  WgpuBindGroup, WgpuBindGroupLayout,
  WgpuRenderPassEncoder, WgpuRenderPipeline,
} from "imperfect-graphics";
import {
  HAZE_START_TILES, NOISE_LAYERS, TILE, VISIBILITY_RADIUS_TILES, WORLD_SIZE,
} from "@/lib/world/terrain";
import { TERRAIN_WGSL } from "../terrain-wgsl";
import type { BuildingRef } from "../templates";
import { rotatedFootprint } from "@/buildings/registry";
import { frontPlazaTiles } from "@/buildings/geometry";
import type { BuildingKind } from "@/buildings/spec";
import type { MaterialResources } from "../materials";

/** Half the ground mesh, in tiles — covers the view at maximum zoom. */
export const GROUND_RADIUS = 208;
const GROUND_CELLS = GROUND_RADIUS * 2;
/** Overlay policy: how the ground clump draws the economy's overlays
 *  (the city's edited tiles and the 48×48 claim grid). Pass a custom
 *  policy to the constructor to change the lifts or the tile cap. */
export interface OverlayPolicy {
  /** Vertical offset of the city (concrete/road) quads above the ground. */
  cityLift: number;
  /** Vertical offset of the claim-grid hairlines above the ground. */
  gridLift: number;
  /** The most edited tiles a city plot can overlay (48×48). */
  maxCityTiles: number;
}

export const DEFAULT_OVERLAY_POLICY: OverlayPolicy = {
  cityLift: 0.03,
  gridLift: 0.08,
  maxCityTiles: WORLD_SIZE * WORLD_SIZE,
};

function groundWgsl(policy: OverlayPolicy): string {
  return /* wgsl */ `
struct VOut {
  @builtin(position) clip : vec4<f32>,
  @location(0) world : vec2<f32>,
  @location(1) normal : vec3<f32>,
};

struct CityOut {
  @builtin(position) clip : vec4<f32>,
  @location(0) @interpolate(flat) kind : f32,
  @location(1) world : vec2<f32>,
  @location(2) local : vec2<f32>,
  @location(3) @interpolate(flat) mask : f32,
};

// params.xw is the integer origin of the ground mesh's local lattice
@vertex
fn groundVs(@builtin(vertex_index) vi : u32,
            @location(0) local : vec2<f32>) -> VOut {
  let world = frame.params.xw + local;
  var out : VOut;
  out.clip = frame.viewProj * vec4<f32>(world, surfaceZ(world), 1.0);
  out.world = world;
  out.normal = groundNormal(world);
  return out;
}

fn terrainColour(p : vec2<f32>, h : f32) -> vec3<f32> {
  let s = worldSeed();

  let deep  = vec3<f32>(0.07, 0.21, 0.42);
  let shoal = vec3<f32>(0.20, 0.44, 0.62);
  let water = mix(deep, shoal, smoothstep(0.16, SEA, h));

  let sand  = vec3<f32>(0.80, 0.73, 0.53);
  let grass = mix(vec3<f32>(0.30, 0.52, 0.26),
                  vec3<f32>(0.42, 0.61, 0.28),
                  smoothstep(BEACH, 0.64, h));

  // the waterline gets a narrow, soft band of wet sand
  var c = mix(water, sand, smoothstep(SEA - 0.006, SEA + 0.010, h));
  c = mix(c, grass, smoothstep(BEACH - 0.02, BEACH + 0.06, h));

  // scree pockets on the high land, blended by the ore field
  let ore = value2(p, ${NOISE_LAYERS.ore.cells}, layerSalt(s, ${NOISE_LAYERS.ore.mul}, ${NOISE_LAYERS.ore.add}));
  let land = smoothstep(BEACH, BEACH + 0.05, h);
  c = mix(c, vec3<f32>(0.50, 0.48, 0.45), smoothstep(0.70, 0.80, ore) * land);

  // a slow mottle so the plains are not a flat wash
  c *= 0.96 + 0.08 * value2(p, 1.7, s + 909);

  // the shallows read slightly lighter than open water
  let wet = 1.0 - smoothstep(SEA - 0.14, SEA, h);
  c = mix(c, c + vec3<f32>(0.01, 0.02, 0.03), wet);
  return c;
}

fn inClaim(p : vec2<f32>) -> bool {
  let o = frame.params.yz;
  return p.x >= o.x && p.x < o.x + ${WORLD_SIZE}.0
      && p.y >= o.y && p.y < o.y + ${WORLD_SIZE}.0;
}

// --- debug maps (/show <map>) ------------------------------------------

// the debug-map index from frame.extras.w: 0 = composite (normal)
fn debugIdx() -> f32 {
  return frame.extras.w;
}

fn terrainAlbedoAt(p : vec2<f32>, h : f32) -> vec3<f32> {
  var albedo = terrainColour(p, h);
  if (material.flags.z > 0.5) {
    let seed = worldSeed();
    let waterMix = 1.0 - smoothstep(SEA - 0.006, SEA + 0.010, h);
    let grassMix = smoothstep(BEACH - 0.02, BEACH + 0.06, h);
    if (waterMix > 0.0) {
      let waterUV = p * 0.5 + vec2<f32>(frame.camPos.x * 0.012, frame.camPos.x * 0.008);
      let wp = materialSamplePbr(waterUV, 9);
      let depthT = smoothstep(0.16, SEA, h);
      let waveN = wp.normal * 2.0 - vec3<f32>(1.0);
      let wave = 0.92 + 0.16 * waveN.x;
      let waterCol = wp.albedo * mix(0.72, 1.18, depthT) * wave;
      albedo = mix(albedo, waterCol, waterMix);
    }
    if (grassMix > 0.0) {
      let gp = materialSamplePbr(p, 8);
      let ore = value2(p, ${NOISE_LAYERS.ore.cells}, layerSalt(seed, ${NOISE_LAYERS.ore.mul}, ${NOISE_LAYERS.ore.add}));
      let rockMix = smoothstep(0.70, 0.80, ore) * smoothstep(BEACH, BEACH + 0.05, h);
      let mottle = 0.92 + 0.16 * value2(p, 1.7, seed + 909);
      albedo = mix(albedo, gp.albedo * mottle, grassMix * (1.0 - rockMix));
    }
  }
  return albedo;
}

fn terrainLitAt(p : vec2<f32>, h : f32, normal : vec3<f32>) -> vec3<f32> {
  let albedo = terrainAlbedoAt(p, h);
  let sun = normalize(frame.sunDir.xyz);
  if (material.flags.x > 0.5 && materialInPlot(p)) {
    return albedo * materialGroundLight(p);
  }
  let lit = SHADE_AMBIENT + SHADE_SUN * max(dot(normalize(normal), sun), 0.0);
  let flat = SHADE_AMBIENT + SHADE_SUN * max(sun.z, 0.0);
  return albedo * (lit / max(flat, 1e-4));
}

// --- the debug fragment: one map only, no shading, no claim dim --------
@fragment
fn groundFs(in : VOut) -> @location(0) vec4<f32> {
  let h = fieldHeight(in.world);
  let idx = debugIdx();

  // indexmap: buildingsmap by object id — roads dark grey, everything
  // else 50% grey; the buildings are the draped id quads drawn by indexFs
  if (idx == 1.0) {
    let o = flats[0].xy;
    let lx = in.world.x - o.x;
    let ly = in.world.y - o.y;
    var isRoad = false;
    if (lx >= 0.0 && ly >= 0.0 && lx < ${WORLD_SIZE}.0 && ly < ${WORLD_SIZE}.0) {
      let ix = i32(lx);
      let iy = i32(ly);
      let q = 1 + 576 + 12 * iy + ix / 4;
      let c = ix % 4;
      isRoad = flats[q][c] < 100000.0;
    }
    let col = select(vec3<f32>(0.5, 0.5, 0.5), vec3<f32>(0.18, 0.18, 0.18), isRoad);
    return vec4<f32>(col, 1.0);
  }

  // watermap: blue for water, dark grey for land
  if (idx == 2.0) {
    let c = select(vec3<f32>(0.22, 0.22, 0.22), vec3<f32>(0.30, 0.60, 0.95), h < SEA);
    return vec4<f32>(c, 1.0);
  }

  // buildingsmap: bright grey where the buildings flats layer (0) is cut
  // (footprints + front plaza strips), dark grey elsewhere
  if (idx == 3.0) {
    let o = flats[0].xy;
    let lx = in.world.x - o.x;
    let ly = in.world.y - o.y;
    var built = false;
    if (lx >= 0.0 && ly >= 0.0 && lx < ${WORLD_SIZE}.0 && ly < ${WORLD_SIZE}.0) {
      let ix = i32(lx);
      let iy = i32(ly);
      let q = 1 + 12 * iy + ix / 4;
      let c = ix % 4;
      built = flats[q][c] < 1e5;
    }
    let col = select(vec3<f32>(0.22, 0.22, 0.22), vec3<f32>(0.88, 0.88, 0.88), built);
    return vec4<f32>(col, 1.0);
  }

  // roadsmap: dark grey where the roads flats layer (1) is cut, bright grey elsewhere
  if (idx == 4.0) {
    let o = flats[0].xy;
    let lx = in.world.x - o.x;
    let ly = in.world.y - o.y;
    var isRoad = false;
    if (lx >= 0.0 && ly >= 0.0 && lx < ${WORLD_SIZE}.0 && ly < ${WORLD_SIZE}.0) {
      let ix = i32(lx);
      let iy = i32(ly);
      let q = 1 + 576 + 12 * iy + ix / 4;
      let c = ix % 4;
      isRoad = flats[q][c] < 1e5;
    }
    let col = select(vec3<f32>(0.78, 0.78, 0.78), vec3<f32>(0.18, 0.18, 0.18), isRoad);
    return vec4<f32>(col, 1.0);
  }

  // heightmap (5): the GPU view of terrainHeightMap — the smooth,
  // continuously-evaluated field law, full screen (the shader's own
  // fieldHeight, the GPU twin of lib/world/terrain.ts).
  if (idx == 5.0) {
    let t = clamp((h - 0.05) / 0.65, 0.0, 1.0);
    var c = mix(vec3<f32>(0.05, 0.08, 0.25), vec3<f32>(0.15, 0.45, 0.85), smoothstep(0.0, 0.25, t));
    c = mix(c, vec3<f32>(0.20, 0.55, 0.25), smoothstep(0.25, 0.45, t));
    c = mix(c, vec3<f32>(0.90, 0.78, 0.25), smoothstep(0.45, 0.65, t));
    c = mix(c, vec3<f32>(0.75, 0.20, 0.15), smoothstep(0.65, 0.85, t));
    c = mix(c, vec3<f32>(0.45, 0.08, 0.10), smoothstep(0.85, 1.0, t));
    return vec4<f32>(c, 1.0);
  }

  // lightmap: the baked direct term (V · N·L), white lit / black shadowed
  if (idx == 8.0) {
    let ld = materialDirectAt(in.world);
    let v = clamp(ld * material.flags.w, 0.0, 1.0);
    return vec4<f32>(vec3<f32>(v), 1.0);
  }

  // radiosity: lower-res direct shadow map + bounce fill (2× for contrast)
  if (idx == 9.0) {
    let lb = materialRadioAt(in.world);
    let v = clamp(lb * 2.0, 0.0, 1.0);
    return vec4<f32>(vec3<f32>(v), 1.0);
  }

  // serverheightmap (6) and clientheightmap (7): the SAME rendering of the
  // 49×49 per-vertex heights texture (binding 6) — the patch alone, dark
  // grey outside, bilinearly interpolated between corners exactly like the
  // GPU mesh interpolates between the same vertices. 6 is fed by the
  // server's download (the same patchHeights law evaluated on Convex), 7
  // by the client's own game-state version of the same law. The patch
  // origin is the claim window (frame.params.yz): it follows the view
  // before founding and sits at the city plot after.
  if (idx == 6.0 || idx == 7.0) {
    let o = frame.params.yz;
    let lx = in.world.x - o.x;
    let ly = in.world.y - o.y;
    if (lx < 0.0 || ly < 0.0 || lx > ${WORLD_SIZE}.0 || ly > ${WORLD_SIZE}.0) {
      return vec4<f32>(vec3<f32>(0.10, 0.10, 0.12), 1.0);
    }
    let ix = min(i32(floor(lx)), ${WORLD_SIZE} - 1);
    let iy = min(i32(floor(ly)), ${WORLD_SIZE} - 1);
    let fx = lx - floor(lx);
    let fy = ly - floor(ly);
    let h00 = textureLoad(serverHeights, vec2<i32>(ix, iy), 0).r;
    let h10 = textureLoad(serverHeights, vec2<i32>(ix + 1, iy), 0).r;
    let h01 = textureLoad(serverHeights, vec2<i32>(ix, iy + 1), 0).r;
    let h11 = textureLoad(serverHeights, vec2<i32>(ix + 1, iy + 1), 0).r;
    let sh = mix(mix(h00, h10, fx), mix(h01, h11, fx), fy);
    let t = clamp((sh - 0.05) / 0.65, 0.0, 1.0);
    var c = mix(vec3<f32>(0.05, 0.08, 0.25), vec3<f32>(0.15, 0.45, 0.85), smoothstep(0.0, 0.25, t));
    c = mix(c, vec3<f32>(0.20, 0.55, 0.25), smoothstep(0.25, 0.45, t));
    c = mix(c, vec3<f32>(0.90, 0.78, 0.25), smoothstep(0.45, 0.65, t));
    c = mix(c, vec3<f32>(0.75, 0.20, 0.15), smoothstep(0.65, 0.85, t));
    c = mix(c, vec3<f32>(0.45, 0.08, 0.10), smoothstep(0.85, 1.0, t));
    return vec4<f32>(c, 1.0);
  }

  // any other /show name (encoded >= 100 by WorldView): a generated colour
  // from the name's hash, with a per-tile shade wobble so tiles read apart
  if (idx >= 100.0) {
    let seed = i32(idx);
    let base = vec3<f32>(
      0.25 + 0.65 * hash01(seed, 101),
      0.25 + 0.65 * hash01(seed, 202),
      0.25 + 0.65 * hash01(seed, 303));
    let ix = i32(floor(in.world.x));
    let iy = i32(floor(in.world.y));
    let shade = 0.82 + 0.36 * hash01(ix + seed, iy - seed);
    return vec4<f32>(base * shade, 1.0);
  }

  // composite: normal rendering
  let n = terrainLitAt(in.world, h, in.normal);
  let dim = select(0.5, 1.0, inClaim(in.world));
  var col = n * dim;
  // Circular 2 km visibility around the camera focus, fading into haze.
  let focus = frame.camPos.yz;
  let dist = distance(in.world, focus);
  if (dist > ${VISIBILITY_RADIUS_TILES}.0) {
    discard;
  }
  if (frame.features.x > 0.5) {
    let haze = smoothstep(${HAZE_START_TILES}.0, ${VISIBILITY_RADIUS_TILES}.0, dist);
    col = mix(col, frame.fog.xyz / 255.0, haze);
  }
  return vec4<f32>(col, 1.0);
}

// --- the city's edits, one draped quad per concrete/road tile ----------
@vertex
fn cityVs(@builtin(vertex_index) vi : u32,
          @location(0) inst : vec4<f32>) -> CityOut {
  var quad = array<vec2<f32>, 6>(
    vec2<f32>(0.0, 0.0), vec2<f32>(1.0, 0.0), vec2<f32>(1.0, 1.0),
    vec2<f32>(0.0, 0.0), vec2<f32>(1.0, 1.0), vec2<f32>(0.0, 1.0)
  );
  let world = inst.xy + quad[vi];
  var out : CityOut;
  out.clip = frame.viewProj * vec4<f32>(world, surfaceZ(world) + ${policy.cityLift}, 1.0);
  out.kind = inst.z;
  out.world = world;
  out.local = quad[vi];
  out.mask = inst.w;
  return out;
}

fn sdBox2(p : vec2<f32>, b : vec2<f32>) -> f32 {
  let q = abs(p) - b;
  return length(max(q, vec2<f32>(0.0))) + min(max(q.x, q.y), 0.0);
}

fn sdRoundBox2(p : vec2<f32>, b : vec2<f32>, r : f32) -> f32 {
  let q = abs(p) - b + vec2<f32>(r);
  return length(max(q, vec2<f32>(0.0))) + min(max(q.x, q.y), 0.0) - r;
}

fn sdSegment2(p : vec2<f32>, a : vec2<f32>, b : vec2<f32>) -> f32 {
  let pa = p - a;
  let ba = b - a;
  let h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-6), 0.0, 1.0);
  return length(pa - ba * h);
}

// Road tarmac mask: 80% of the tile width, rounded outer corners via the
// central rounded square, arms reaching connected neighbours.
fn roadMask(local : vec2<f32>, mask : i32) -> f32 {
  let p = local - vec2<f32>(0.5, 0.5);
  var d = sdRoundBox2(p, vec2<f32>(0.4, 0.4), 0.24);
  if ((mask & 1) != 0) { d = min(d, sdBox2(local - vec2<f32>(0.5, 0.25), vec2<f32>(0.4, 0.25))); }
  if ((mask & 2) != 0) { d = min(d, sdBox2(local - vec2<f32>(0.75, 0.5), vec2<f32>(0.25, 0.4))); }
  if ((mask & 4) != 0) { d = min(d, sdBox2(local - vec2<f32>(0.5, 0.75), vec2<f32>(0.4, 0.25))); }
  if ((mask & 8) != 0) { d = min(d, sdBox2(local - vec2<f32>(0.25, 0.5), vec2<f32>(0.25, 0.4))); }
  let aa = 0.018;
  return 1.0 - smoothstep(-aa, aa, d);
}

// White centre line along the connected arms.
fn roadCenterLine(local : vec2<f32>, mask : i32) -> f32 {
  let c = vec2<f32>(0.5, 0.5);
  var d = 1e9;
  if ((mask & 1) != 0) { d = min(d, sdSegment2(local, c, vec2<f32>(0.5, 0.0))); }
  if ((mask & 2) != 0) { d = min(d, sdSegment2(local, c, vec2<f32>(1.0, 0.5))); }
  if ((mask & 4) != 0) { d = min(d, sdSegment2(local, c, vec2<f32>(0.5, 1.0))); }
  if ((mask & 8) != 0) { d = min(d, sdSegment2(local, c, vec2<f32>(0.0, 0.5))); }
  return 1.0 - smoothstep(0.016, 0.028, d);
}

@fragment
fn cityFs(in : CityOut) -> @location(0) vec4<f32> {
  let concrete = vec3<f32>(0.82, 0.84, 0.88);
  let road = vec3<f32>(0.30, 0.31, 0.34);
  if (in.kind < 0.5) {
    let mask = i32(in.mask + 0.5);
    let m = roadMask(in.local, mask);
    if (m < 0.01) {
      discard;
    }
    let pbr = materialSamplePbr(in.world, 6);
    var c = select(road, pbr.albedo, material.flags.z > 0.5);
    let line = roadCenterLine(in.local, mask);
    c = mix(c, vec3<f32>(0.92, 0.92, 0.88), line * 0.9);
    if (material.flags.x > 0.5 && materialInPlot(in.world)) {
      c *= materialGroundLight(in.world);
    }
    return vec4<f32>(c, m);
  }
  var c : vec3<f32>;
  if (in.kind > 1.5) {
    // mud pad under market / farm / dock (PBR dark brown mud layer 7)
    let pbr = materialSamplePbr(in.world * 0.75, 7);
    c = select(vec3<f32>(0.36, 0.27, 0.19), pbr.albedo, material.flags.z > 0.5);
  } else {
    c = concrete;
  }
  if (material.flags.x > 0.5 && materialInPlot(in.world)) {
    c *= materialGroundLight(in.world);
  }
  return vec4<f32>(c, 1.0);
}

// --- indexmap: one draped quad per object tile, coloured by object id --
// (same vertex layout as the city overlay, inst.z = the building's id;
// spectra repeat only after very many ids, which is fine for a debug map)
@fragment
fn indexFs(in : CityOut) -> @location(0) vec4<f32> {
  let id = i32(in.kind + 0.5);
  let hue = hash01(id, 777);
  let c = 0.62 + 0.48 * cos(6.2831853 * (hue + vec3<f32>(0.0, 0.33, 0.67)));
  return vec4<f32>(c, 1.0);
}

// --- the 48x48 claim grid, draped and antialiased in screen space ------
@vertex
fn gridVs(@builtin(vertex_index) vi : u32,
          @location(0) local : vec2<f32>) -> VOut {
  let world = frame.params.yz + local;
  var z = surfaceZ(world);
  if (material.extra.w < 0.5) {
    // unsmoothed grid: piecewise-linear between tile-corner heights
    let cell = floor(world);
    let f = fract(world);
    let z00 = surfaceZ(cell);
    let z10 = surfaceZ(cell + vec2<f32>(1.0, 0.0));
    let z01 = surfaceZ(cell + vec2<f32>(0.0, 1.0));
    let z11 = surfaceZ(cell + vec2<f32>(1.0, 1.0));
    z = mix(mix(z00, z10, f.x), mix(z01, z11, f.x), f.y);
  }
  var out : VOut;
  out.clip = frame.viewProj * vec4<f32>(world, z + ${policy.gridLift}, 1.0);
  out.world = world;
  out.normal = vec3<f32>(0.0, 0.0, 1.0);
  return out;
}

@fragment
fn gridFs(in : VOut) -> @location(0) vec4<f32> {
  // distance to the nearest seam, measured in screen pixels
  let fx = abs(fract(in.world.x + 0.5) - 0.5);
  let fy = abs(fract(in.world.y + 0.5) - 0.5);
  let fw = fwidth(in.world);
  let px = min(fx / max(fw.x, 1e-6), fy / max(fw.y, 1e-6));
  let line = 1.0 - smoothstep(0.6, 1.6, px);
  if (material.extra.x > 0.5) {
    // colour grid: terrain colour brightened
    let h = fieldHeight(in.world);
    let terrain = terrainLitAt(in.world, h, groundNormal(in.world));
    let bright = min(terrain * 1.5 + vec3<f32>(0.06), vec3<f32>(1.0));
    return vec4<f32>(bright, line * 0.45);
  }
  // old dark green grid
  return vec4<f32>(vec3<f32>(0.18, 0.85, 0.42), line * 0.17);
}
`;
}

/** A regular triangle grid of local tile coordinates, diagonal (i,j)->(i+1,j+1)
 *  to match the city and highlight quads exactly. `step` is the local
 *  spacing of one cell (the claim grid uses 1/3-tile cells so its lines
 *  follow the terrain smoothly). */
function gridMesh(cells: number, step = 1): { verts: Float32Array; indices: Uint32Array } {
  const verts = new Float32Array((cells + 1) * (cells + 1) * 2);
  let v = 0;
  for (let j = 0; j <= cells; j++) {
    for (let i = 0; i <= cells; i++) {
      verts[v++] = i * step;
      verts[v++] = j * step;
    }
  }
  const indices = new Uint32Array(cells * cells * 6);
  let n = 0;
  for (let j = 0; j < cells; j++) {
    for (let i = 0; i < cells; i++) {
      const a = j * (cells + 1) + i;
      const b = a + 1;
      const c = a + cells + 1;
      const d = c + 1;
      indices[n++] = a; indices[n++] = b; indices[n++] = d;
      indices[n++] = a; indices[n++] = d; indices[n++] = c;
    }
  }
  return { verts, indices };
}

/** Claim-grid tessellation: 3 subsegments per tile edge (two extra points
 *  between grid corners) so the draped lines follow the relief smoothly. */
const GRID_SUBDIV = 3;
const GRID_CELLS = WORLD_SIZE * GRID_SUBDIV;

const QUAD = new Float32Array([
  0, 0, 1, 0, 1, 1,
  0, 0, 1, 1, 0, 1,
]);

export class GroundClump extends RenderClump {
  private readonly groundPipeline: WgpuRenderPipeline;
  private readonly cityPipeline: WgpuRenderPipeline;
  private readonly indexPipeline: WgpuRenderPipeline;
  private readonly gridPipeline: WgpuRenderPipeline;
  private readonly groundVerts: GpuBuffer;
  private readonly groundIndices: GpuBuffer;
  private readonly gridVerts: GpuBuffer;
  private readonly gridIndices: GpuBuffer;
  private readonly cityVerts: GpuBuffer;
  private readonly cityData: Float32Array;
  private cityCount = 0;
  private cityTiles: Uint8Array | null = null;
  private cityOrigin = { i: 0, j: 0 };
  /** City/grid overlays draw only in composite mode; a /show debug map
   *  renders the ground alone. */
  overlaysVisible = true;
  /** The active /show debug index (frame.extras.w): 1 = indexmap draws the
   *  object-id quads instead of the city/grid overlays. */
  private debugIndex = 0;
  private readonly indexVerts: GpuBuffer;
  private readonly indexData: Float32Array;
  private indexCount = 0;
  private buildingRefs: BuildingRef[] = [];

  constructor(
    private readonly gpu: GpuDevice,
    canvasFormat: string,
    private readonly group0: WgpuBindGroup,
    group0Layout: WgpuBindGroupLayout,
    private readonly materials: MaterialResources,
    private readonly policy: OverlayPolicy = DEFAULT_OVERLAY_POLICY
  ) {
    super("ground");
    const dev = gpu.device;
    this.cityData = new Float32Array(policy.maxCityTiles * 4);
    this.indexData = new Float32Array(policy.maxCityTiles * 4);
    const module = dev.createShaderModule({
      code: WGSL_COMMON + TERRAIN_WGSL + WGSL_MATERIAL + groundWgsl(policy),
    });
    const layout = dev.createPipelineLayout({
      bindGroupLayouts: [group0Layout, materials.layout],
    });
    const base = {
      layout,
      primitive: { topology: "triangle-list", cullMode: "none" },
    } as const;
    const depth = { format: "depth24plus", depthWriteEnabled: true, depthCompare: "less" } as const;
    const posBuffer = {
      arrayStride: 8, stepMode: "vertex" as const,
      attributes: [{ shaderLocation: 0, offset: 0, format: "float32x2" as const }],
    };

    this.groundPipeline = dev.createRenderPipeline({
      ...base,
      vertex: { module, entryPoint: "groundVs", buffers: [posBuffer] },
      fragment: { module, entryPoint: "groundFs", targets: [{ format: canvasFormat }] },
      depthStencil: depth,
    });
    this.cityPipeline = dev.createRenderPipeline({
      ...base,
      vertex: {
        module, entryPoint: "cityVs",
        buffers: [{ arrayStride: 16, stepMode: "instance", attributes: [{ shaderLocation: 0, offset: 0, format: "float32x4" }] }],
      },
      fragment: {
        module, entryPoint: "cityFs",
        targets: [{
          format: canvasFormat,
          blend: {
            color: { srcFactor: "src-alpha", dstFactor: "one-minus-src-alpha", operation: "add" },
            alpha: { srcFactor: "one", dstFactor: "one-minus-src-alpha", operation: "add" },
          },
        }],
      },
      depthStencil: depth,
    });
    this.indexPipeline = dev.createRenderPipeline({
      ...base,
      vertex: {
        module, entryPoint: "cityVs",
        buffers: [{ arrayStride: 16, stepMode: "instance", attributes: [{ shaderLocation: 0, offset: 0, format: "float32x4" }] }],
      },
      fragment: { module, entryPoint: "indexFs", targets: [{ format: canvasFormat }] },
      depthStencil: depth,
    });
    this.gridPipeline = dev.createRenderPipeline({
      ...base,
      vertex: { module, entryPoint: "gridVs", buffers: [posBuffer] },
      fragment: {
        module, entryPoint: "gridFs",
        targets: [{
          format: canvasFormat,
          blend: {
            color: { srcFactor: "src-alpha", dstFactor: "one-minus-src-alpha", operation: "add" },
            alpha: { srcFactor: "one", dstFactor: "one-minus-src-alpha", operation: "add" },
          },
        }],
      },
      depthStencil: { ...depth, depthWriteEnabled: false, depthCompare: "less-equal" },
    });

    const ground = gridMesh(GROUND_CELLS);
    this.groundVerts = GpuBuffer.seeded(gpu, ground.verts, BUF.VERTEX);
    this.groundIndices = GpuBuffer.seeded(gpu, ground.indices, BUF.INDEX);
    const grid = gridMesh(GRID_CELLS, 1 / GRID_SUBDIV);
    this.gridVerts = GpuBuffer.seeded(gpu, grid.verts, BUF.VERTEX);
    this.gridIndices = GpuBuffer.seeded(gpu, grid.indices, BUF.INDEX);
    this.cityVerts = GpuBuffer.create(gpu, policy.maxCityTiles * 16, BUF.VERTEX | BUF.COPY_DST);
    this.indexVerts = GpuBuffer.create(gpu, policy.maxCityTiles * 16, BUF.VERTEX | BUF.COPY_DST);
  }

  /** The active /show debug index; 1 (indexmap) swaps the city/grid
   *  overlays for the object-id quads. */
  setDebugIndex(index: number): void {
    this.debugIndex = index;
  }

  /** The objects for the indexmap: one quad per footprint tile of every
   *  building, inst.z = its object id. Rebuilt whenever buildings change. */
  setObjects(buildings: BuildingRef[], originI: number, originJ: number): void {
    this.buildingRefs = buildings;
    let n = 0;
    for (const b of buildings) {
      const id = b.id ?? 0;
      if (id < 1) continue;
      const [rw, rh] = rotatedFootprint(b.kind as BuildingKind, b.rot);
      for (let y = 0; y < rh; y++) {
        for (let x = 0; x < rw; x++) {
          if (n >= this.policy.maxCityTiles) break;
          const o = n * 4;
          this.indexData[o] = originI + b.i + x;
          this.indexData[o + 1] = originJ + b.j + y;
          this.indexData[o + 2] = id;
          this.indexData[o + 3] = 0;
          n++;
        }
      }
    }
    this.indexCount = n;
    if (n > 0) {
      this.gpu.queue.writeBuffer(this.indexVerts.raw, 0, this.indexData.subarray(0, n * 4));
    }
    if (this.cityTiles) this.rebuildCity();
  }

  /** The founded plot: its edited tiles become flat overlays. */
  setCity(i: number, j: number, tiles: Uint8Array): void {
    this.cityOrigin = { i, j };
    this.cityTiles = tiles;
    this.rebuildCity();
  }

  /** The economy changed tiles in place (plaza, roads). */
  updateCity(tiles: Uint8Array): void {
    if (!this.cityTiles) return;
    this.cityTiles = tiles;
    this.rebuildCity();
  }

  private rebuildCity(): void {
    const tiles = this.cityTiles;
    if (!tiles) {
      this.cityCount = 0;
      return;
    }
    const baseI = this.cityOrigin.i;
    const baseJ = this.cityOrigin.j;
    // Market / Farm / Dock pads are mud instead of concrete (footprint +
    // front plaza); other buildings keep their concrete.
    const mud = new Set<number>();
    const mark = (localX: number, localY: number): void => {
      if (localX >= 0 && localY >= 0 && localX < WORLD_SIZE && localY < WORLD_SIZE) {
        mud.add(localY * WORLD_SIZE + localX);
      }
    };
    for (const b of this.buildingRefs) {
      if (b.kind !== "market" && b.kind !== "farm" && b.kind !== "dock") continue;
      const kind = b.kind as BuildingKind;
      const [rw, rh] = rotatedFootprint(kind, b.rot);
      for (let y = 0; y < rh; y++) {
        for (let x = 0; x < rw; x++) mark(b.i + x, b.j + y);
      }
      for (const [px, py] of frontPlazaTiles({ i: b.i, j: b.j, rot: b.rot }, rw, rh)) {
        mark(px, py);
      }
    }
    const isRoad = (x: number, y: number): boolean =>
      x >= 0 && y >= 0 && x < WORLD_SIZE && y < WORLD_SIZE
      && tiles[y * WORLD_SIZE + x] === TILE.ROAD;
    let n = 0;
    for (let j = 0; j < WORLD_SIZE; j++) {
      for (let i = 0; i < WORLD_SIZE; i++) {
        const t = tiles[j * WORLD_SIZE + i];
        if (t !== TILE.CONCRETE && t !== TILE.ROAD) continue;
        const o = n * 4;
        this.cityData[o] = baseI + i;
        this.cityData[o + 1] = baseJ + j;
        this.cityData[o + 2] = t === TILE.ROAD ? 0 : (mud.has(j * WORLD_SIZE + i) ? 2 : 1);
        // N=1, E=2, S=4, W=8 road-connection mask for rounded corners/arms
        this.cityData[o + 3] = t === TILE.ROAD
          ? (isRoad(i, j - 1) ? 1 : 0)
            | (isRoad(i + 1, j) ? 2 : 0)
            | (isRoad(i, j + 1) ? 4 : 0)
            | (isRoad(i - 1, j) ? 8 : 0)
          : 0;
        n++;
      }
    }
    this.cityCount = n;
    if (n > 0) {
      this.gpu.queue.writeBuffer(this.cityVerts.raw, 0, this.cityData.subarray(0, n * 4));
    }
  }

  override enqueueKernels(): void {
    // static world — a pure draw, no generation kernels
  }

  override drawPass(pass: WgpuRenderPassEncoder): void {
    pass.setBindGroup(0, this.group0);
    pass.setBindGroup(1, this.materials.bindGroup);

    pass.setVertexBuffer(0, this.groundVerts.raw);
    pass.setIndexBuffer(this.groundIndices.raw, "uint32");
    pass.setPipeline(this.groundPipeline);
    pass.drawIndexed(GROUND_CELLS * GROUND_CELLS * 6);

    // indexmap: object-id quads over the grey ground, nothing else
    if (this.debugIndex === 1) {
      if (this.indexCount > 0) {
        pass.setVertexBuffer(0, this.indexVerts.raw);
        pass.setPipeline(this.indexPipeline);
        pass.draw(6, this.indexCount);
      }
      return;
    }

    if (!this.overlaysVisible) return;
    if (this.cityCount > 0) {
      pass.setVertexBuffer(0, this.cityVerts.raw);
      pass.setPipeline(this.cityPipeline);
      pass.draw(6, this.cityCount);
    }

    pass.setVertexBuffer(0, this.gridVerts.raw);
    pass.setIndexBuffer(this.gridIndices.raw, "uint32");
    pass.setPipeline(this.gridPipeline);
    pass.drawIndexed(GRID_CELLS * GRID_CELLS * 6);
  }
}

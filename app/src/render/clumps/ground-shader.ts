import { NOISE_LAYERS, WORLD_SIZE } from "@/lib/world/terrain";
import type { GroundShaderConfig } from "../render-config";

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

export function groundWgsl(policy: OverlayPolicy, config: GroundShaderConfig): string {
  const pbrOn = config.textures;
  const lightmap = config.lightmap;
  const radiosity = config.lightmap && config.radiosity;
  const haze = config.haze;
  const animT = config.animation ? "frame.camPos.x" : "0.0";
  const albedoBody = pbrOn ? /* wgsl */ `
  var albedo = terrainColour(p, h);
  let seed = worldSeed();
  let animT = ${animT};
  let waterMix = 1.0 - smoothstep(SEA - 0.006, SEA + 0.010, h);
  let grassMix = smoothstep(BEACH - 0.02, BEACH + 0.06, h);
  if (waterMix > 0.0) {
    let waterUV = p * 0.75 + vec2<f32>(animT * 0.018, animT * 0.011);
    let wp = materialSamplePbr(waterUV, screenPos, 9, p);
    let depthT = smoothstep(0.16, SEA, h);
    let waveN = wp.normal * 2.0 - vec3<f32>(1.0);
    let tip = clamp(length(waveN.xy) * 1.45, 0.0, 1.0);
    let twinkle = 0.55 + 0.45 * sin(animT * 5.0 + p.x * 8.7 + p.y * 6.3);
    let spark = pow(tip, 3.0) * twinkle * (0.75 + 0.45 * wp.roughness);
    var waterCol = wp.albedo * mix(0.72, 1.18, depthT) * (0.94 + 0.12 * waveN.x);
    waterCol += vec3<f32>(0.60, 0.82, 0.98) * spark * 0.85;
    albedo = mix(albedo, waterCol, waterMix);
  }
  if (grassMix > 0.0) {
    let t = animT;
    let sway = sin(t * 1.8 + p.x * 1.3 + p.y * 0.7);
    let gust = sin(t * 0.9 + p.x * 0.35 - p.y * 0.45);
    let windUV = vec2<f32>(sway * 0.03 + gust * 0.02, cos(t * 1.5 + p.x * 0.8) * 0.02);
    let gp = materialSamplePbr(p + windUV, screenPos, 8, p);
    let gn = gp.normal * 2.0 - vec3<f32>(1.0);
    let ore = value2(p, ${NOISE_LAYERS.ore.cells}, layerSalt(seed, ${NOISE_LAYERS.ore.mul}, ${NOISE_LAYERS.ore.add}));
    let rockMix = smoothstep(0.70, 0.80, ore) * smoothstep(BEACH, BEACH + 0.05, h);
    let mottle = 0.92 + 0.16 * value2(p, 1.7, seed + 909);
    let shimmer = 0.5 + 0.5 * sin(t * 3.0 + p.x * 2.1 + p.y * 1.7 + gn.x * 2.0);
    let tone = 0.90 + 0.12 * sway + 0.10 * shimmer * clamp(gn.x * 0.8 + 0.5, 0.0, 1.0);
    albedo = mix(albedo, gp.albedo * mottle * tone, grassMix * (1.0 - rockMix));
  }
  return albedo;` : /* wgsl */ `
  return terrainColour(p, h);`;

  const debugLight = lightmap
    ? `    let ld = materialDirectAt(in.world);
    let v = clamp(ld * material.light.x, 0.0, 1.0);
    return vec4<f32>(vec3<f32>(v), 1.0);`
    : `    return vec4<f32>(vec3<f32>(0.0), 1.0);`;
  const debugRadio = radiosity
    ? `    let lb = materialRadioAt(in.world);
    let v = clamp(lb * 2.0, 0.0, 1.0);
    return vec4<f32>(vec3<f32>(v), 1.0);`
    : `    return vec4<f32>(vec3<f32>(0.0), 1.0);`;

  const lightStage = lightmap ? /* wgsl */ `
@fragment
fn groundLightFs(in : VOut) -> @location(0) vec4<f32> {
  if (distance(in.world, frame.camPos.yz) > material.range.x) { discard; }
  if (!materialInPlot(in.world)) { discard; }
  let L = clamp(materialDirectAt(in.world) * material.light.x + material.light.y, 0.0, 1.0);
  return vec4<f32>(L, L, L, 1.0);
}

@fragment
fn cityLightFs(in : CityOut) -> @location(0) vec4<f32> {
  if (distance(in.world, frame.camPos.yz) > material.range.x) { discard; }
  if (!materialInPlot(in.world)) { discard; }
  if (in.kind < 0.5) {
    let m = roadMask(in.local, i32(in.mask + 0.5));
    if (m < 0.01) { discard; }
  }
  let L = clamp(materialDirectAt(in.world) * material.light.x + material.light.y, 0.0, 1.0);
  return vec4<f32>(L, L, L, 1.0);
}
` : "";

  const radioStage = radiosity ? /* wgsl */ `
@fragment
fn groundRadioFs(in : VOut) -> @location(0) vec4<f32> {
  if (distance(in.world, frame.camPos.yz) > material.range.x) { discard; }
  if (!materialInPlot(in.world)) { discard; }
  let h = fieldHeight(in.world);
  let albedo = terrainAlbedoAt(in.world, h, in.clip.xy / vec2f(frame.up.w, frame.fwd.w));
  let lb = materialRadioAt(in.world) * material.light.x * material.light.z;
  return vec4<f32>(albedo * lb, 1.0);
}

@fragment
fn cityRadioFs(in : CityOut) -> @location(0) vec4<f32> {
  if (distance(in.world, frame.camPos.yz) > material.range.x) { discard; }
  if (!materialInPlot(in.world)) { discard; }
  if (in.kind < 0.5) {
    let m = roadMask(in.local, i32(in.mask + 0.5));
    if (m < 0.01) { discard; }
  }
  let albedo = cityAlbedo(in.world, in.kind, in.clip.xy / vec2f(frame.up.w, frame.fwd.w));
  let lb = materialRadioAt(in.world) * material.light.x * material.light.z;
  return vec4<f32>(albedo * lb, 1.0);
}
` : "";

  const hazeStage = haze ? /* wgsl */ `
@fragment
fn groundHazeFs(in : VOut) -> @location(0) vec4<f32> {
  let dist = distance(in.world, frame.camPos.yz);
  if (dist > material.range.x) { discard; }
  let alpha = smoothstep(material.range.y, material.range.x, dist);
  if (alpha <= 0.0) { discard; }
  return vec4<f32>(frame.fog.xyz / 255.0, alpha);
}

@fragment
fn cityHazeFs(in : CityOut) -> @location(0) vec4<f32> {
  let dist = distance(in.world, frame.camPos.yz);
  if (dist > material.range.x) { discard; }
  if (in.kind < 0.5) {
    let m = roadMask(in.local, i32(in.mask + 0.5));
    if (m < 0.01) { discard; }
  }
  let alpha = smoothstep(material.range.y, material.range.x, dist);
  if (alpha <= 0.0) { discard; }
  return vec4<f32>(frame.fog.xyz / 255.0, alpha);
}
` : "";

  const cityAlbedo = pbrOn ? /* wgsl */ `
fn cityAlbedo(p : vec2f, kind : f32, screenPos : vec2f) -> vec3f {
  let concrete = vec3<f32>(0.82, 0.84, 0.88);
  let road = vec3<f32>(0.30, 0.31, 0.34);
  if (kind > 1.5) {
    return materialSamplePbr(p * 0.75, screenPos, 7, p).albedo;
  }
  if (kind > 0.5) { return concrete; }
  return materialSamplePbr(p, screenPos, 6, p).albedo;
}
` : /* wgsl */ `
fn cityAlbedo(p : vec2f, kind : f32, screenPos : vec2f) -> vec3f {
  let concrete = vec3<f32>(0.82, 0.84, 0.88);
  let road = vec3<f32>(0.30, 0.31, 0.34);
  if (kind > 1.5) { return vec3<f32>(0.36, 0.27, 0.19); }
  if (kind > 0.5) { return concrete; }
  return road;
}
`;

  const gridZ = config.smoothGrid
    ? `  let z = surfaceZ(world);`
    : `  let cell = floor(world);
  let f = fract(world);
  let z00 = surfaceZ(cell);
  let z10 = surfaceZ(cell + vec2<f32>(1.0, 0.0));
  let z01 = surfaceZ(cell + vec2<f32>(0.0, 1.0));
  let z11 = surfaceZ(cell + vec2<f32>(1.0, 1.0));
  let z = mix(mix(z00, z10, f.x), mix(z01, z11, f.x), f.y);`;

  const gridColour = config.colorGrid ? /* wgsl */ `
  let h = fieldHeight(in.world);
  let terrain = terrainBaseAt(in.world, h, groundNormal(in.world), in.clip.xy / vec2f(frame.up.w, frame.fwd.w));
  let bright = min(terrain * 1.5 + vec3<f32>(0.06), vec3<f32>(1.0));
  return vec4<f32>(bright, line * 0.45 * material.extra.y);` : /* wgsl */ `
  return vec4<f32>(vec3<f32>(0.18, 0.85, 0.42), line * 0.17 * material.extra.y);`;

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
  var c = mix(water, sand, smoothstep(SEA - 0.006, SEA + 0.010, h));
  c = mix(c, grass, smoothstep(BEACH - 0.02, BEACH + 0.06, h));
  let ore = value2(p, ${NOISE_LAYERS.ore.cells}, layerSalt(s, ${NOISE_LAYERS.ore.mul}, ${NOISE_LAYERS.ore.add}));
  let land = smoothstep(BEACH, BEACH + 0.05, h);
  c = mix(c, vec3<f32>(0.50, 0.48, 0.45), smoothstep(0.70, 0.80, ore) * land);
  c *= 0.96 + 0.08 * value2(p, 1.7, s + 909);
  let wet = 1.0 - smoothstep(SEA - 0.14, SEA, h);
  c = mix(c, c + vec3<f32>(0.01, 0.02, 0.03), wet);
  return c;
}

fn inClaim(p : vec2<f32>) -> bool {
  let o = frame.params.yz;
  return p.x >= o.x && p.x < o.x + ${WORLD_SIZE}.0
      && p.y >= o.y && p.y < o.y + ${WORLD_SIZE}.0;
}

fn debugIdx() -> f32 {
  return frame.extras.w;
}

fn terrainAlbedoAt(p : vec2<f32>, h : f32, screenPos : vec2f) -> vec3<f32> {${albedoBody}
}

fn terrainBaseAt(p : vec2<f32>, h : f32, normal : vec3<f32>, screenPos : vec2f) -> vec3<f32> {
  let albedo = terrainAlbedoAt(p, h, screenPos);
  let sun = normalize(frame.sunDir.xyz);
  let lit = SHADE_AMBIENT + SHADE_SUN * max(dot(normalize(normal), sun), 0.0);
  let flat = SHADE_AMBIENT + SHADE_SUN * max(sun.z, 0.0);
  return albedo * (lit / max(flat, 1e-4));
}

@fragment
fn groundFs(in : VOut) -> @location(0) vec4<f32> {
  let h = fieldHeight(in.world);
  let idx = debugIdx();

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
  if (idx == 2.0) {
    let c = select(vec3<f32>(0.22, 0.22, 0.22), vec3<f32>(0.30, 0.60, 0.95), h < SEA);
    return vec4<f32>(c, 1.0);
  }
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
  if (idx == 5.0) {
    let t = clamp((h - 0.05) / 0.65, 0.0, 1.0);
    var c = mix(vec3<f32>(0.05, 0.08, 0.25), vec3<f32>(0.15, 0.45, 0.85), smoothstep(0.0, 0.25, t));
    c = mix(c, vec3<f32>(0.20, 0.55, 0.25), smoothstep(0.25, 0.45, t));
    c = mix(c, vec3<f32>(0.90, 0.78, 0.25), smoothstep(0.45, 0.65, t));
    c = mix(c, vec3<f32>(0.75, 0.20, 0.15), smoothstep(0.65, 0.85, t));
    c = mix(c, vec3<f32>(0.45, 0.08, 0.10), smoothstep(0.85, 1.0, t));
    return vec4<f32>(c, 1.0);
  }
  if (idx == 8.0) {
${debugLight}
  }
  if (idx == 9.0) {
${debugRadio}
  }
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

  // base composite: albedo + simple relief shading (stages apply on top)
  var col = terrainBaseAt(in.world, h, in.normal, in.clip.xy / vec2f(frame.up.w, frame.fwd.w));
  let highlight = material.extra.x > 0.5;
  let dim = select(0.5, select(0.5, 1.0, inClaim(in.world)), highlight);
  col *= dim;
  if (distance(in.world, frame.camPos.yz) > material.range.x) {
    discard;
  }
  return vec4<f32>(col, 1.0);
}
${lightStage}
${radioStage}
${hazeStage}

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
fn roadCenterLine(local : vec2<f32>, mask : i32) -> f32 {
  let c = vec2<f32>(0.5, 0.5);
  var d = 1e9;
  if ((mask & 1) != 0) { d = min(d, sdSegment2(local, c, vec2<f32>(0.5, 0.0))); }
  if ((mask & 2) != 0) { d = min(d, sdSegment2(local, c, vec2<f32>(1.0, 0.5))); }
  if ((mask & 4) != 0) { d = min(d, sdSegment2(local, c, vec2<f32>(0.5, 1.0))); }
  if ((mask & 8) != 0) { d = min(d, sdSegment2(local, c, vec2<f32>(0.0, 0.5))); }
  return 1.0 - smoothstep(0.016, 0.028, d);
}
${cityAlbedo}
@fragment
fn cityBaseFs(in : CityOut) -> @location(0) vec4<f32> {
  if (distance(in.world, frame.camPos.yz) > material.range.x) { discard; }
  if (in.kind < 0.5) {
    let mask = i32(in.mask + 0.5);
    let m = roadMask(in.local, mask);
    if (m < 0.01) { discard; }
    var c = cityAlbedo(in.world, 0.0, in.clip.xy / vec2f(frame.up.w, frame.fwd.w));
    let line = roadCenterLine(in.local, mask);
    c = mix(c, vec3<f32>(0.92, 0.92, 0.88), line * 0.9);
    return vec4<f32>(c, m);
  }
  return vec4<f32>(cityAlbedo(in.world, in.kind, in.clip.xy / vec2f(frame.up.w, frame.fwd.w)), 1.0);
}

@fragment
fn groundFeatureFs(in : VOut) -> @location(0) vec4<f32> {
  let h = fieldHeight(in.world);
  let waterMix = 1.0 - smoothstep(SEA - 0.006, SEA + 0.010, h);
  let grassMix = smoothstep(BEACH - 0.02, BEACH + 0.06, h);
  var id = 255.0;
  if (waterMix > 0.0) { id = 9.0; }
  else if (grassMix > 0.0) {
    id = select(8.0, 31.0, value2(in.world, 0.85, 733) > 0.68);
  }
  return vec4<f32>(id / 255.0, 0.0, 0.0, 1.0);
}

@fragment
fn cityFeatureFs(in : CityOut) -> @location(0) vec4<f32> {
  if (in.kind < 0.5) {
    let mask = i32(in.mask + 0.5);
    let m = roadMask(in.local, mask);
    if (m < 0.01) { discard; }
    let road = select(6.0, 31.0, value2(in.world, 1.1, 811) > 0.72);
    return vec4<f32>(road / 255.0, 0.0, 0.0, 1.0);
  }
  if (in.kind > 1.5) { return vec4<f32>(7.0 / 255.0, 0.0, 0.0, 1.0); }
  return vec4<f32>(1.0, 0.0, 0.0, 1.0);
}

@fragment
fn indexFs(in : CityOut) -> @location(0) vec4<f32> {
  let id = i32(in.kind + 0.5);
  let hue = hash01(id, 777);
  let c = 0.62 + 0.48 * cos(6.2831853 * (hue + vec3<f32>(0.0, 0.33, 0.67)));
  return vec4<f32>(c, 1.0);
}

@vertex
fn gridVs(@builtin(vertex_index) vi : u32,
          @location(0) local : vec2<f32>) -> VOut {
  let world = frame.params.yz + local;
${gridZ}
  var out : VOut;
  out.clip = frame.viewProj * vec4<f32>(world, z + ${policy.gridLift}, 1.0);
  out.world = world;
  out.normal = vec3<f32>(0.0, 0.0, 1.0);
  return out;
}

@fragment
fn gridFs(in : VOut) -> @location(0) vec4<f32> {
  let fx = abs(fract(in.world.x + 0.5) - 0.5);
  let fy = abs(fract(in.world.y + 0.5) - 0.5);
  let fw = fwidth(in.world);
  let px = min(fx / max(fw.x, 1e-6), fy / max(fw.y, 1e-6));
  let line = 1.0 - smoothstep(0.6, 1.6, px);
${gridColour}
}
`;
}

import type { MaterialShaderConfig } from "../render-config";
import { ROT2_WGSL } from "./rot2.wgsl";

export function boxWgsl(config: MaterialShaderConfig): string {
  const pbr = config.textures;
  const featureOn = config.featureMap !== false;
  const materialCount = Math.max(1, config.materialCount ?? 10);
  const pbrSetup = pbr ? /* wgsl */ `
  let pbr = materialSamplePbr(uv, out.screenUV, i32(out.mat + 0.5), out.world);
  let col = pbr.albedo;
  let geomN = normalize(out.normal);
  let n = materialTangentNormal(out.worldPos, uv, geomN, pbr.normal);
  let roughness = pbr.roughness;
  let matLayer = pbr.layer;` : /* wgsl */ `
  let col = out.color;
  let geomN = normalize(out.normal);
  let n = geomN;
  let roughness = 0.65;
  let matLayer = clamp(i32(out.mat + 0.5), 0, ${materialCount - 1});`;
  const pbrAlbedo = pbr
    ? `  let albedo = materialSamplePbr(uv, out.screenUV, i32(out.mat + 0.5), out.world).albedo;`
    : `  let albedo = out.color;`;
  const lightFs = config.lightmap ? /* wgsl */ `
@fragment
fn boxLightFs(out : BOut) -> @location(0) vec4<f32> {
  if (distance(out.world, frame.camPos.yz) > material.range.x) { discard; }
  if (!materialInPlot(out.world)) { discard; }
  let geomN = normalize(out.normal);
  let sun = normalize(frame.sunDir.xyz);
  let vis = materialSelfShadow(out.worldPos, geomN);
  let direct = vis * max(dot(geomN, sun), 0.0) * material.light.x;
  let L = clamp(direct + material.light.y, 0.0, 1.0);
  return vec4<f32>(L, L, L, 1.0);
}
` : "";
  const radioFs = config.lightmap && config.radiosity ? /* wgsl */ `
@fragment
fn boxRadioFs(out : BOut) -> @location(0) vec4<f32> {
  if (distance(out.world, frame.camPos.yz) > material.range.x) { discard; }
  if (!materialInPlot(out.world)) { discard; }
  let uv = out.uv * 2.0;
${pbrAlbedo}
  let lb = materialRadioAt(out.world) * material.light.x * material.light.z;
  return vec4<f32>(albedo * lb, 1.0);
}
` : "";
  const visCode = /* wgsl */ `
  let vis = materialSelfShadow(out.worldPos, geomN);`;

  return /* wgsl */ `
struct BOut {
  @builtin(position) clip : vec4<f32>,
  @location(0) normal : vec3<f32>,
  @location(1) @interpolate(flat) color : vec3<f32>,
  @location(2) uv : vec2<f32>,
  @location(3) world : vec2<f32>,
  @location(4) @interpolate(flat) mat : f32,
  @location(5) worldPos : vec3<f32>,
  @location(6) @interpolate(flat) front : f32,
  @location(7) @interpolate(linear) screenUV : vec2<f32>,
};

${ROT2_WGSL}

@vertex
fn boxVs(@builtin(vertex_index) vi : u32,
         @location(0) v0 : vec4<f32>,
         @location(1) v1 : vec4<f32>,
         @location(2) v2 : vec4<f32>,
         @location(3) v3 : vec4<f32>) -> BOut {
  var cubeP = array<vec3<f32>, 36>(
    vec3<f32>(0.5, -0.5, -0.5), vec3<f32>(0.5, 0.5, -0.5), vec3<f32>(0.5, 0.5, 0.5),
    vec3<f32>(0.5, -0.5, -0.5), vec3<f32>(0.5, 0.5, 0.5), vec3<f32>(0.5, -0.5, 0.5),
    vec3<f32>(-0.5, -0.5, 0.5), vec3<f32>(-0.5, 0.5, 0.5), vec3<f32>(-0.5, 0.5, -0.5),
    vec3<f32>(-0.5, -0.5, 0.5), vec3<f32>(-0.5, 0.5, -0.5), vec3<f32>(-0.5, -0.5, -0.5),
    vec3<f32>(-0.5, 0.5, -0.5), vec3<f32>(-0.5, 0.5, 0.5), vec3<f32>(0.5, 0.5, 0.5),
    vec3<f32>(-0.5, 0.5, -0.5), vec3<f32>(0.5, 0.5, 0.5), vec3<f32>(0.5, 0.5, -0.5),
    vec3<f32>(-0.5, -0.5, -0.5), vec3<f32>(0.5, -0.5, -0.5), vec3<f32>(0.5, -0.5, 0.5),
    vec3<f32>(-0.5, -0.5, -0.5), vec3<f32>(0.5, -0.5, 0.5), vec3<f32>(-0.5, -0.5, 0.5),
    vec3<f32>(-0.5, -0.5, 0.5), vec3<f32>(0.5, -0.5, 0.5), vec3<f32>(0.5, 0.5, 0.5),
    vec3<f32>(-0.5, -0.5, 0.5), vec3<f32>(0.5, 0.5, 0.5), vec3<f32>(-0.5, 0.5, 0.5),
    vec3<f32>(0.5, -0.5, -0.5), vec3<f32>(-0.5, -0.5, -0.5), vec3<f32>(-0.5, 0.5, -0.5),
    vec3<f32>(0.5, -0.5, -0.5), vec3<f32>(-0.5, 0.5, -0.5), vec3<f32>(0.5, 0.5, -0.5)
  );
  var cubeN = array<vec3<f32>, 36>(
    vec3<f32>(1.0, 0.0, 0.0), vec3<f32>(1.0, 0.0, 0.0), vec3<f32>(1.0, 0.0, 0.0),
    vec3<f32>(1.0, 0.0, 0.0), vec3<f32>(1.0, 0.0, 0.0), vec3<f32>(1.0, 0.0, 0.0),
    vec3<f32>(-1.0, 0.0, 0.0), vec3<f32>(-1.0, 0.0, 0.0), vec3<f32>(-1.0, 0.0, 0.0),
    vec3<f32>(-1.0, 0.0, 0.0), vec3<f32>(-1.0, 0.0, 0.0), vec3<f32>(-1.0, 0.0, 0.0),
    vec3<f32>(0.0, 1.0, 0.0), vec3<f32>(0.0, 1.0, 0.0), vec3<f32>(0.0, 1.0, 0.0),
    vec3<f32>(0.0, 1.0, 0.0), vec3<f32>(0.0, 1.0, 0.0), vec3<f32>(0.0, 1.0, 0.0),
    vec3<f32>(0.0, -1.0, 0.0), vec3<f32>(0.0, -1.0, 0.0), vec3<f32>(0.0, -1.0, 0.0),
    vec3<f32>(0.0, -1.0, 0.0), vec3<f32>(0.0, -1.0, 0.0), vec3<f32>(0.0, -1.0, 0.0),
    vec3<f32>(0.0, 0.0, 1.0), vec3<f32>(0.0, 0.0, 1.0), vec3<f32>(0.0, 0.0, 1.0),
    vec3<f32>(0.0, 0.0, 1.0), vec3<f32>(0.0, 0.0, 1.0), vec3<f32>(0.0, 0.0, 1.0),
    vec3<f32>(0.0, 0.0, -1.0), vec3<f32>(0.0, 0.0, -1.0), vec3<f32>(0.0, 0.0, -1.0),
    vec3<f32>(0.0, 0.0, -1.0), vec3<f32>(0.0, 0.0, -1.0), vec3<f32>(0.0, 0.0, -1.0)
  );
  let p = cubeP[vi];
  let rot = u32(v0.z + 0.5);
  let rel = vec2<f32>(v1.x + p.x * v1.z, v1.y + p.y * v1.w);
  let r = rot2(rel, rot);
  let world = vec3<f32>(v0.x + r.x, v0.y + r.y, v0.w + (p.z + 0.5) * v2.x);
  let n = cubeN[vi];
  let nr = rot2(vec2<f32>(n.x, n.y), rot);
  let jitter = fract(sin(v0.x * 12.9898 + v0.y * 78.233) * 43758.5453);
  var out : BOut;
  out.clip = frame.viewProj * vec4<f32>(world, 1.0);
  out.normal = vec3<f32>(nr.x, nr.y, n.z);
  out.color = v2.yzw * (1.0 + (jitter - 0.5) * 0.12);
  let an = abs(n);
  if (an.x > 0.5) {
    out.uv = vec2<f32>(p.y + 0.5, p.z + 0.5);
  } else if (an.y > 0.5) {
    out.uv = vec2<f32>(p.x + 0.5, p.z + 0.5);
  } else {
    out.uv = vec2<f32>(p.x + 0.5, p.y + 0.5);
  }
  out.world = world.xy;
  out.mat = v3.y;
  out.worldPos = world;
  // Doors only on the ground-level front (+Y) wall, never on towers/upper parts.
  out.front = select(0.0, 1.0, n.y > 0.5 && v0.w <= 0.05 && v2.x <= 1.25);
  let ndc = out.clip.xyz / max(out.clip.w, 1e-5);
  out.screenUV = vec2<f32>(ndc.x * 0.5 + 0.5, 0.5 - ndc.y * 0.5);
  return out;
}

@fragment
fn boxFeatureFs(out : BOut) -> @location(0) vec4<f32> {
  let base = clamp(i32(out.mat + 0.5), 0, ${materialCount - 1});
  ${featureOn ? `let fy = 1.0 - out.uv.y;
  let faceV = select(fy * 0.5, 0.5 + fy * 0.5, out.front > 0.5);
  let fuv = vec2<f32>(out.uv.x, faceV);
  let f = i32(round(textureSampleLevel(featureArray, featureSamp, fuv, base, 0.0).r * 255.0 / 8.0));
  let idx = clamp(f, 0, ${materialCount - 1});` : `let idx = base;`}
  return vec4<f32>(f32(idx) / 255.0, 0.0, 0.0, 1.0);
}

@fragment
fn boxBaseFs(out : BOut) -> @location(0) vec4<f32> {
  let uv = out.uv * 2.0;
${pbrSetup}
  let sun = normalize(frame.sunDir.xyz);
  let ndl = max(dot(n, sun), 0.0);
  let flat = 0.78 + 0.22 * frame.sunDir.z;
  let shade = (0.78 + 0.22 * ndl) / flat;
  if (distance(out.world, frame.camPos.yz) > material.range.x) { discard; }
  return vec4<f32>(col * shade, 1.0);
}
${lightFs}
${radioFs}
@fragment
fn boxGlareFs(out : BOut) -> @location(0) vec4<f32> {
  let uv = out.uv * 2.0;
${pbrSetup}
${visCode}
  let specMask = materialSpecularMask(matLayer);
  if (specMask <= 0.001) { discard; }
  if (distance(out.world, frame.camPos.yz) > material.range.x) { discard; }
  return vec4<f32>(materialSpecularGlare(n, vis, out.world, uv, roughness) * specMask, 1.0);
}
`;
}

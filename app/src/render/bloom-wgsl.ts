/** Bloom shader and constants. */
export const BLOOM_THRESHOLD = 0.72;
export const BLOOM_STRENGTH = 0.85;

export const BLOOM_WGSL = /* wgsl */ `
struct VOut {
  @builtin(position) pos : vec4f,
  @location(0) uv : vec2f,
};

@vertex
fn fullVs(@builtin(vertex_index) vi : u32) -> VOut {
  var corners = array<vec2f, 3>(
    vec2f(-1.0, -1.0),
    vec2f(3.0, -1.0),
    vec2f(-1.0, 3.0)
  );
  let p = corners[vi];
  var out : VOut;
  out.pos = vec4f(p, 0.0, 1.0);
  out.uv = vec2f(p.x * 0.5 + 0.5, 0.5 - p.y * 0.5);
  return out;
}

@group(0) @binding(0) var srcTex : texture_2d<f32>;
@group(0) @binding(1) var srcSamp : sampler;

@fragment
fn extractFs(in : VOut) -> @location(0) vec4f {
  let c = textureSample(srcTex, srcSamp, in.uv).rgb;
  let brightness = max(c.r, max(c.g, c.b));
  let t = max(brightness - ${BLOOM_THRESHOLD.toFixed(3)}, 0.0) / max(brightness, 1e-4);
  return vec4f(c * t, 1.0);
}

fn blurTap(uv : vec2f, offset : vec2f, texel : vec2f) -> vec3f {
  return textureSample(srcTex, srcSamp, uv + offset * texel).rgb;
}

fn blur9(uv : vec2f, direction : vec2f) -> vec3f {
  let dims = vec2f(f32(textureDimensions(srcTex).x), f32(textureDimensions(srcTex).y));
  let texel = direction / max(dims, vec2f(1.0));
  var sum = blurTap(uv, vec2f(0.0), texel) * 0.227027;
  sum += (blurTap(uv, vec2f(1.0), texel) + blurTap(uv, vec2f(-1.0), texel)) * 0.1945946;
  sum += (blurTap(uv, vec2f(2.0), texel) + blurTap(uv, vec2f(-2.0), texel)) * 0.1216216;
  sum += (blurTap(uv, vec2f(3.0), texel) + blurTap(uv, vec2f(-3.0), texel)) * 0.054054;
  sum += (blurTap(uv, vec2f(4.0), texel) + blurTap(uv, vec2f(-4.0), texel)) * 0.016216;
  return sum;
}

@fragment
fn blurHFs(in : VOut) -> @location(0) vec4f {
  return vec4f(blur9(in.uv, vec2f(1.0, 0.0)), 1.0);
}

@fragment
fn blurVFs(in : VOut) -> @location(0) vec4f {
  return vec4f(blur9(in.uv, vec2f(0.0, 1.0)), 1.0);
}

@group(0) @binding(0) var sceneTex : texture_2d<f32>;
@group(0) @binding(1) var bloomTex : texture_2d<f32>;
@group(0) @binding(2) var compSamp : sampler;

@fragment
fn compositeFs(in : VOut) -> @location(0) vec4f {
  let scene = textureSample(sceneTex, compSamp, in.uv);
  let bloom = textureSample(bloomTex, compSamp, in.uv).rgb;
  return vec4f(scene.rgb + bloom * ${BLOOM_STRENGTH.toFixed(3)}, scene.a);
}
`;

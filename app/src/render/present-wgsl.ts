/** Present shader. */
export const PRESENT_WGSL = /* wgsl */ `
struct VOut {
  @builtin(position) pos : vec4f,
  @location(0) uv : vec2f,
};

@vertex
fn presentVs(@builtin(vertex_index) vi : u32) -> VOut {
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
fn presentFs(in : VOut) -> @location(0) vec4f {
  return textureSample(srcTex, srcSamp, in.uv);
}
`;

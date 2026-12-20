/** Glare shader, kernel taps and constants. */
export const GLARE_STRENGTH = 2.5;

export function kernelTaps(size: 1 | 3 | 5): Array<[number, number, number]> {
  if (size === 1) return [[0, 0, 1]];
  const taps: Array<[number, number, number]> = [];
  const r = size === 3 ? 1 : 2;
  for (let dy = -r; dy <= r; dy++) {
    for (let dx = -r; dx <= r; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
      taps.push([dx, dy, 1]);
    }
  }
  return taps;
}

export function glareWgsl(size: 1 | 3 | 5): string {
  const taps = kernelTaps(size);
  const sum = taps.reduce((n, [, , w]) => n + w, 0);
  const lines = taps.map(([dx, dy, w]) =>
    `    sum = sum + ${w.toFixed(1)} * textureLoad(glareTex, clamp(c + vec2i(${dx}, ${dy}), vec2i(0), dims - vec2i(1)), 0).rgb;`,
  ).join("\n");
  return /* wgsl */ `
struct GlareUniforms {
  scale : vec4f,
};
@group(0) @binding(0) var glareTex : texture_2d<f32>;
@group(0) @binding(1) var<uniform> gu : GlareUniforms;

@vertex
fn glareVs(@builtin(vertex_index) vi : u32) -> @builtin(position) vec4<f32> {
  var corners = array<vec2<f32>, 3>(
    vec2<f32>(-1.0, -1.0),
    vec2<f32>(3.0, -1.0),
    vec2<f32>(-1.0, 3.0)
  );
  return vec4<f32>(corners[vi], 0.0, 1.0);
}

@fragment
fn glareFs(@builtin(position) frag : vec4<f32>) -> @location(0) vec4<f32> {
  let dims = vec2i(textureDimensions(glareTex));
  let c = vec2i(floor(frag.xy * gu.scale.xy));
  var sum = vec3<f32>(0.0);
${lines}
  return vec4<f32>(sum / ${sum.toFixed(1)} * ${GLARE_STRENGTH.toFixed(3)}, 1.0);
}
`;
}

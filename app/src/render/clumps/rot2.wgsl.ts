/** Shared WGSL quarter-turn helper for the box and wedge clumps: rotates
 *  a vec2 by k 90° steps around the vertical axis (k = 0..3), matching
 *  the CPU's rotatedFootprint / frontOffset convention. */
export const ROT2_WGSL = /* wgsl */ `
fn rot2(v : vec2<f32>, k : u32) -> vec2<f32> {
  if (k == 1u) { return vec2<f32>(-v.y, v.x); }
  if (k == 2u) { return vec2<f32>(-v.x, -v.y); }
  if (k == 3u) { return vec2<f32>(v.y, -v.x); }
  return v;
}
`;

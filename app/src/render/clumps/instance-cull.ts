/**
 * CPU frustum culling for instanced building parts. Instance layout is
 * shared by BoxClump and WedgeClump (16 floats: v0 centre/rot/zBase,
 * v1 relative offset/size, v2 height/colour, v3 metadata).
 */
import { sphereCulled } from "imperfect-graphics";

export type FrustumPlanes = readonly (readonly number[])[];

export function planesEqual(a: FrustumPlanes, b: FrustumPlanes): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    for (let k = 0; k < 4; k++) {
      if (a[i][k] !== b[i][k]) return false;
    }
  }
  return true;
}

export function cullInstances(
  planes: FrustumPlanes,
  source: Float32Array,
  count: number,
  out: Float32Array,
): number {
  let n = 0;
  for (let i = 0; i < count; i++) {
    const o = i * 16;
    const rot = (((Math.round(source[o + 2]) % 4) + 4) % 4);
    const relX = source[o + 4];
    const relY = source[o + 5];
    let rx = relX;
    let ry = relY;
    if (rot === 1) { rx = -relY; ry = relX; }
    else if (rot === 2) { rx = -relX; ry = -relY; }
    else if (rot === 3) { rx = relY; ry = -relX; }
    const cx = source[o] + rx;
    const cy = source[o + 1] + ry;
    const h = source[o + 8];
    const cz = source[o + 3] + h * 0.5;
    const radius = 0.5 * Math.hypot(source[o + 6], source[o + 7], h) + 0.05;
    if (sphereCulled(planes, cx, cy, cz, radius)) continue;
    out.set(source.subarray(o, o + 16), n * 16);
    n++;
  }
  return n;
}

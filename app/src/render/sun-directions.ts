/** Jittered sun directions for soft light-map baking. Five directions:
 *  centre plus four offsets in the sun's tangent plane. */
export const SUN_DIRECTION_ANGLE_RAD = (4.0 * Math.PI) / 180;

function normalize3(x: number, y: number, z: number): [number, number, number] {
  const len = Math.hypot(x, y, z) || 1;
  return [x / len, y / len, z / len];
}

export function jitteredSunDirs(
  sunDir: readonly [number, number, number],
): Array<[number, number, number]> {
  const [lx, ly, lz] = normalize3(sunDir[0], sunDir[1], sunDir[2]);
  const up: [number, number, number] = Math.abs(lz) > 0.95 ? [0, 1, 0] : [0, 0, 1];
  const [ux, uy, uz] = normalize3(
    ly * up[2] - lz * up[1],
    lz * up[0] - lx * up[2],
    lx * up[1] - ly * up[0],
  );
  const [vx, vy, vz] = normalize3(
    ly * uz - lz * uy,
    lz * ux - lx * uz,
    lx * uy - ly * ux,
  );
  const a = SUN_DIRECTION_ANGLE_RAD;
  return [
    [lx, ly, lz],
    normalize3(lx + ux * a, ly + uy * a, lz + uz * a),
    normalize3(lx - ux * a, ly - uy * a, lz - uz * a),
    normalize3(lx + vx * a, ly + vy * a, lz + vz * a),
    normalize3(lx - vx * a, ly - vy * a, lz - vz * a),
  ];
}

/** Pure figure-eight camera trajectory for the `/demo flyby` command:
 *  the camera always looks at the claim centre while orbiting one slow
 *  full turn; its distance/height trace a two-lobed figure-eight (far and
 *  high on the lobes, close and low at the waist). */

export interface CameraPose {
  focusX: number;
  focusY: number;
  zoom: number;
  yaw: number;
  elevation: number;
}

export interface FlybyOrigin {
  centerX: number;
  centerY: number;
  start: CameraPose;
}

const DURATION_MS = 72_000;
const CLOSE_ZOOM = 0.62;
const FAR_ZOOM = 1.65;
const LOW_ELEVATION = (18 * Math.PI) / 180;
const HIGH_ELEVATION = (42 * Math.PI) / 180;
const BLEND_FRACTION = 0.05;

const TAU = Math.PI * 2;

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function blend(a: CameraPose, b: CameraPose, t: number): CameraPose {
  return {
    focusX: lerp(a.focusX, b.focusX, t),
    focusY: lerp(a.focusY, b.focusY, t),
    zoom: lerp(a.zoom, b.zoom, t),
    yaw: lerp(a.yaw, b.yaw, t),
    elevation: lerp(a.elevation, b.elevation, t),
  };
}

export class FlybyPath {
  static readonly durationMs = DURATION_MS;

  constructor(private readonly origin: FlybyOrigin) {}

  /** Pose at an elapsed time, or null once the loop has finished. */
  poseAt(elapsedMs: number): CameraPose | null {
    if (elapsedMs < 0) return this.origin.start;
    if (elapsedMs >= DURATION_MS) return null;
    return this.sample(elapsedMs / DURATION_MS);
  }

  /** Pose for a normalised loop progress in [0, 1]. */
  sample(progress: number): CameraPose {
    const p = Math.min(1, Math.max(0, progress));
    const path = this.pathPose(p);
    const start = this.origin.start;
    if (p < 0.5) {
      return blend(start, path, smoothstep(0, BLEND_FRACTION, p));
    }
    const end: CameraPose = { ...start, yaw: start.yaw + TAU };
    return blend(path, end, smoothstep(1 - BLEND_FRACTION, 1, p));
  }

  private pathPose(p: number): CameraPose {
    const theta = this.origin.start.yaw + TAU * p;
    const lobe = Math.cos(theta - this.origin.start.yaw) ** 2;
    return {
      focusX: this.origin.centerX,
      focusY: this.origin.centerY,
      zoom: lerp(CLOSE_ZOOM, FAR_ZOOM, lobe),
      yaw: theta,
      elevation: lerp(LOW_ELEVATION, HIGH_ELEVATION, lobe),
    };
  }
}

/** The WorldView's camera and claim-window policy: where the 48×48 claim
 *  plot sits for a given camera focus, the ground-mesh window origin, the
 *  zoom clamp and the pan scale. Pure policy — WorldView owns the camera
 *  and the GPU and asks this for the answers. */
import { VISIBILITY_RADIUS_TILES, WORLD_SIZE } from "@/lib/world/terrain";
import { GROUND_RADIUS } from "./clumps/ground-clump";

/** Ortho camera half-extent in world units at zoom 1. */
export const HALF_EXTENT = 36;
export const MIN_ZOOM = 0.55;
export const MAX_ZOOM = 2.4;
/** Camera tilt limits for Ctrl/Cmd vertical drag. */
export const MIN_ELEVATION = (10 * Math.PI) / 180;
export const MAX_ELEVATION = (80 * Math.PI) / 180;
/** Default camera pitch above the ground plane. */
export const DEFAULT_ELEVATION = (40 * Math.PI) / 180;
/** Perspective camera cone: 1 radian full horizontal field of view. */
export const CAMERA_CONE_RADIANS = 1.0;

/** Closest visibility: just enough circle to cover a 48×48 tile square. */
export const MIN_VISIBILITY_RADIUS = (WORLD_SIZE / 2) * Math.SQRT2;
const CONE_TAN = Math.tan(CAMERA_CONE_RADIANS * 0.5);
/** Camera eye heights above ground at the closest/farthest camera limits. */
const MIN_CAMERA_HEIGHT = (HALF_EXTENT * MIN_ZOOM / CONE_TAN) * Math.sin(MIN_ELEVATION);
const MAX_CAMERA_HEIGHT = (HALF_EXTENT * MAX_ZOOM / CONE_TAN) * Math.sin(MAX_ELEVATION);

export interface CityOrigin {
  i: number;
  j: number;
}

export class ViewModel {
  /** Camera zoom (multiplies the half extent). */
  zoom = 1.0;

  /** Camera yaw around the vertical axis (default true-isometric -45°). */
  yaw = -Math.PI / 4;

  /** Camera elevation above the ground plane (default 40° pitch). */
  elevation = DEFAULT_ELEVATION;

  /** Orbit the camera by a horizontal drag delta in CSS pixels. */
  rotateBy(deltaPx: number): void {
    this.yaw = (this.yaw - deltaPx * 0.008) % (Math.PI * 2);
  }

  /** Tilt the camera by a vertical drag delta, clamped to 10°..80°. */
  tiltBy(deltaPx: number): void {
    this.elevation = Math.min(
      MAX_ELEVATION,
      Math.max(MIN_ELEVATION, this.elevation + deltaPx * 0.006),
    );
  }

  /** Zoom by a wheel delta (exponential, clamped to [MIN_ZOOM, MAX_ZOOM]). */
  zoomBy(deltaY: number): void {
    this.zoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, this.zoom * Math.exp(deltaY * 0.0012)));
  }

  /** Camera eye height above the ground plane in tiles. */
  cameraHeight(): number {
    const dist = (HALF_EXTENT * this.zoom) / CONE_TAN;
    return dist * Math.sin(this.elevation);
  }

  /** Visibility radius in tiles: closer to the ground → smaller range;
   *  at the closest camera limit it covers just the next 48×48 square,
   *  at the farthest it reaches the 2 km maximum. */
  visibilityRadius(): number {
    const t = Math.min(1, Math.max(0,
      (this.cameraHeight() - MIN_CAMERA_HEIGHT) / (MAX_CAMERA_HEIGHT - MIN_CAMERA_HEIGHT)));
    const s = t * t * (3 - 2 * t);
    return MIN_VISIBILITY_RADIUS + (VISIBILITY_RADIUS_TILES - MIN_VISIBILITY_RADIUS) * s;
  }

  /** Haze begins at 35% of the visibility radius. */
  hazeStart(): number {
    return this.visibilityRadius() * 0.35;
  }

  /** Ortho pan: CSS pixels → world units. One CSS pixel is
   *  2·HALF_EXTENT·zoom / width metres on both axes; the world follows the
   *  cursor, so the focus moves the other way. */
  panDelta(dx: number, dy: number, canvasWidth: number): [number, number] {
    const worldPerPx = (2 * HALF_EXTENT * this.zoom) / Math.max(1, canvasWidth);
    return [-dx * worldPerPx, dy * worldPerPx];
  }

  /** The claim window's global origin: the view centre while unclaimed,
   *  then the city plot once founded. */
  claimOrigin(focus: readonly number[], cityOrigin: CityOrigin | null): [number, number] {
    if (cityOrigin) return [cityOrigin.i, cityOrigin.j];
    const half = WORLD_SIZE / 2;
    return [Math.round(focus[0]) - half, Math.round(focus[1]) - half];
  }

  /** The ground mesh's integer window origin for a camera focus (the mesh
   *  lattice snaps to whole tiles so the field never slides). */
  viewOrigin(focus: readonly number[]): [number, number] {
    return [Math.round(focus[0]) - GROUND_RADIUS, Math.round(focus[1]) - GROUND_RADIUS];
  }

  /** Where the centre command puts the camera: the city plot's centre
   *  when founded, else null (the camera's own origin). */
  centreTarget(cityOrigin: CityOrigin | null): [number, number] | null {
    return cityOrigin ? [cityOrigin.i + WORLD_SIZE / 2, cityOrigin.j + WORLD_SIZE / 2] : null;
  }
}

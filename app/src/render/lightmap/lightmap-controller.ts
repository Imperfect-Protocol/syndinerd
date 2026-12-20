import { LightMapBaker, LightMapTexture } from "imperfect-graphics";
import type { GpuDevice } from "imperfect-graphics";
import { jitteredSunDirs } from "../sun-directions";
import { GroundMeshBuilder } from "./ground-mesh-builder";
import { OccluderBuilder } from "./occluder-builder";
import type { LightMapRequest } from "./types";

/** App-side wiring for the library's LightMapBaker: on-demand direct
 *  light map and radiosity bakes, coalesced and keyed by scene state. */
export class LightMapController {
  private readonly baker: LightMapBaker;
  private pending: LightMapRequest | null = null;
  private dirty = false;
  private direct: LightMapTexture | null = null;
  private radiosity: LightMapTexture | null = null;
  private retired: LightMapTexture[] = [];
  private lastKey: string | null = null;
  private resolutionDivisor: 1 | 2 | 4 = 2;
  readonly baseDirectResolution = 480;
  readonly baseRadiosityResolution = 48;
  directResolution = 240;
  radiosityResolution = 24;
  radiosityPasses = 3;
  reflectance = 0.35;
  sourceAlbedo = 0.7;
  scale = 12;

  constructor(gpu: GpuDevice) {
    this.baker = new LightMapBaker(gpu);
  }

  /** Change light-map render resolution (1 full, 2 half, 4 quarter). */
  setResolutionDivisor(divisor: 1 | 2 | 4): void {
    if (divisor === this.resolutionDivisor) return;
    this.resolutionDivisor = divisor;
    this.directResolution = Math.max(1, Math.round(this.baseDirectResolution / divisor));
    this.radiosityResolution = Math.max(1, Math.round(this.baseRadiosityResolution / divisor));
    if (this.pending) this.request(this.pending);
  }

  /** Mark the maps stale for the given scene state (coalesced). */
  request(req: LightMapRequest): void {
    this.pending = req;
    if (this.keyFor(req) === this.lastKey && this.direct !== null && this.radiosity !== null) {
      this.dirty = false;
      return;
    }
    this.dirty = true;
  }

  get stale(): boolean {
    return this.dirty;
  }

  /** Perform the on-demand bake if requested; returns the fresh maps. */
  bakeIfNeeded(): { direct: LightMapTexture; radiosity: LightMapTexture } | null {
    if (!this.dirty || this.pending === null) return null;
    this.dirty = false;
    const req = this.pending;
    this.lastKey = this.keyFor(req);
    const maps = this.bake(req);
    this.retirePrevious();
    this.direct = maps.direct;
    this.radiosity = maps.radiosity;
    return maps;
  }

  get directMap(): LightMapTexture | null {
    return this.direct;
  }

  get radiosityMap(): LightMapTexture | null {
    return this.radiosity;
  }

  /** Drop the current maps and pending bake (e.g. while the plot origin is
   *  not confirmed yet). The next request bakes fresh maps. */
  clear(): void {
    this.dispose();
    this.pending = null;
    this.dirty = false;
    this.lastKey = null;
  }

  dispose(): void {
    for (const old of this.retired) old.dispose();
    this.retired = [];
    this.direct?.dispose();
    this.radiosity?.dispose();
    this.direct = null;
    this.radiosity = null;
  }

  private bake(req: LightMapRequest): { direct: LightMapTexture; radiosity: LightMapTexture } {
    const mesh = GroundMeshBuilder.build(req.field, req.originI, req.originJ);
    const occluders = OccluderBuilder.build(req.buildings, req.originI, req.originJ, req.field);
    const sunDirs = jitteredSunDirs(req.sunDir);
    const direct = this.baker.bakeDirect({
      mesh, occluders, sunDir: req.sunDir, sunDirs,
      resolution: this.directResolution,
    });
    const radiosity = this.baker.bakeRadiosity({
      mesh, occluders, sunDir: req.sunDir, sunDirs,
      resolution: this.radiosityResolution,
      passes: this.radiosityPasses,
      reflectance: this.reflectance,
      sourceAlbedo: this.sourceAlbedo,
      scale: this.scale,
      direct,
    });
    return { direct, radiosity };
  }

  private retirePrevious(): void {
    for (const old of this.retired) old.dispose();
    this.retired = [];
    if (this.direct) this.retired.push(this.direct);
    if (this.radiosity) this.retired.push(this.radiosity);
  }

  private keyFor(req: LightMapRequest): string {
    const buildings = req.buildings.map((b) =>
      `${b.id ?? 0}:${b.kind}:${b.i},${b.j},${b.rot}:${b.complete === false ? 0 : 1}:${b.progress ?? 0}`,
    ).join(";");
    const flats = req.field.flats.map((f) =>
      `${f.x},${f.y},${f.w},${f.d},${f.z},${f.layer ?? "building"}`,
    ).join(";");
    const sun = req.sunDir.map((v) => v.toFixed(6)).join(",");
    return `${req.field.seed}|${req.originI},${req.originJ}|${sun}|${buildings}|${flats}|${this.directResolution}x${this.radiosityResolution}|${this.radiosityPasses}`;
  }
}

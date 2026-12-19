/**
 * LightMapController — app-side wiring for the library's LightMapBaker.
 *
 * Builds the 48×48 ground patch mesh (CPU twin of the terrain law,
 * including the terrain cuts) and building OBB occluders from the
 * canonical templates, then bakes the direct light map (480×480) and
 * the lower-res radiosity map (48×48, Jacobi passes) on request only:
 * building/flat/sun changes set a dirty flag and the next render frame
 * performs one on-demand bake. Never per frame.
 */
import {
  LightMapBaker, LightMapTexture,
} from "imperfect-graphics";
import type {
  GpuDevice, LightMapMesh, LightMapObb,
} from "imperfect-graphics";
import type { TerrainField } from "@/lib/world/terrain";
import { WORLD_SIZE, elevationOf } from "@/lib/world/terrain";
import type { BuildingRef } from "./templates";
import { TEMPLATES } from "@/buildings/registry";
import type { BuildingKind } from "@/buildings/spec";
import { jitteredSunDirs } from "./sun-directions";

export interface LightMapRequest {
  field: TerrainField;
  originI: number;
  originJ: number;
  buildings: BuildingRef[];
  sunDir: readonly [number, number, number];
}

function triangleArea(a: [number, number, number], b: [number, number, number],
                      c: [number, number, number]): number {
  const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
  const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
  const cx = uy * vz - uz * vy;
  const cy = uz * vx - ux * vz;
  const cz = ux * vy - uy * vx;
  return 0.5 * Math.hypot(cx, cy, cz);
}

/** Build the UV-grid mesh of the 48×48 claim window from the CPU field
 *  (matches the GPU terrain law: same noise, cuts and relief). */
export function buildGroundMesh(field: TerrainField, originI: number, originJ: number): LightMapMesh {
  const cells = WORLD_SIZE;
  const n = cells + 1;
  const vertices = new Float32Array(n * n * 6);
  const surface = (x: number, y: number): number => elevationOf(field.heightAt(x, y));
  const normalAt = (x: number, y: number): [number, number, number] => {
    const e = 0.75;
    const dx = (surface(x + e, y) - surface(x - e, y)) / (2 * e);
    const dy = (surface(x, y + e) - surface(x, y - e)) / (2 * e);
    const l = Math.hypot(-dx, -dy, 1);
    return [-dx / l, -dy / l, 1 / l];
  };
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const x = originI + i;
      const y = originJ + j;
      const z = surface(x, y);
      const nrm = normalAt(x, y);
      const o = (j * n + i) * 6;
      vertices[o] = x;
      vertices[o + 1] = y;
      vertices[o + 2] = z;
      vertices[o + 3] = nrm[0];
      vertices[o + 4] = nrm[1];
      vertices[o + 5] = nrm[2];
    }
  }
  let area = 0;
  for (let j = 0; j < cells; j++) {
    for (let i = 0; i < cells; i++) {
      const x = originI + i;
      const y = originJ + j;
      const z00 = surface(x, y);
      const z10 = surface(x + 1, y);
      const z01 = surface(x, y + 1);
      const z11 = surface(x + 1, y + 1);
      area += triangleArea([x, y, z00], [x + 1, y, z10], [x + 1, y + 1, z11]);
      area += triangleArea([x, y, z00], [x + 1, y + 1, z11], [x, y + 1, z01]);
    }
  }
  return {
    cols: cells, rows: cells, vertices,
    originX: originI, originY: originJ, sizeX: cells, sizeY: cells, area,
  };
}

/** Transform the canonical template parts into axis-aligned world OBBs
 *  (quarter-turn rotations keep every part axis-aligned). */
export function buildOccluders(buildings: BuildingRef[], originI: number, originJ: number,
                               field: TerrainField): LightMapObb[] {
  const obbs: LightMapObb[] = [];
  for (const b of buildings) {
    if (b.complete === false) continue;
    const t = TEMPLATES[b.kind as BuildingKind];
    if (!t) continue;
    const rot = ((((b.rot | 0) % 4) + 4) % 4);
    const rw = rot % 2 === 0 ? t.w : t.d;
    const rh = rot % 2 === 0 ? t.d : t.w;
    const cx = originI + b.i + rw / 2;
    const cy = originJ + b.j + rh / 2;
    const x0 = originI + b.i;
    const y0 = originJ + b.j;
    // footprint margin covers roof/wedge overhang so a building never
    // self-shadows its own walls when sampling the ground map
    const footprint: [number, number, number, number] = [
      x0 - 0.2, y0 - 0.2, x0 + rw + 0.2, y0 + rh + 0.2,
    ];
    let lift = 0;
    for (let tj = 0; tj < rh; tj++) {
      for (let ti = 0; ti < rw; ti++) {
        lift = Math.max(lift, elevationOf(field.heightAt(x0 + ti + 0.5, y0 + tj + 0.5)));
      }
    }
    const parts = [...t.boxes, ...t.wedges];
    for (const p of parts) {
      const rx = p.x + p.w / 2 - t.w / 2;
      const ry = p.y + p.d / 2 - t.d / 2;
      let wx: number;
      let wy: number;
      if (rot === 1) { wx = -ry; wy = rx; }
      else if (rot === 2) { wx = -rx; wy = -ry; }
      else if (rot === 3) { wx = ry; wy = -rx; }
      else { wx = rx; wy = ry; }
      const sx = rot % 2 === 0 ? p.w : p.d;
      const sy = rot % 2 === 0 ? p.d : p.w;
      const zBase = p.zBase + lift;
      obbs.push({
        center: [cx + wx, cy + wy, zBase + p.h / 2],
        half: [sx / 2, sy / 2, p.h / 2],
        footprint,
      });
    }
  }
  return obbs;
}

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

  /** Change light-map render resolution (1 full, 2 half, 4 quarter).
   *  Re-bakes deterministically once if the pending state changed. */
  setResolutionDivisor(divisor: 1 | 2 | 4): void {
    if (divisor === this.resolutionDivisor) return;
    this.resolutionDivisor = divisor;
    this.directResolution = Math.max(1, Math.round(this.baseDirectResolution / divisor));
    this.radiosityResolution = Math.max(1, Math.round(this.baseRadiosityResolution / divisor));
    if (this.pending) this.request(this.pending);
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

  /** Mark the maps stale for the given scene state (coalesced). A
   *  deterministic state key means identical requests bake ONCE only. */
  request(req: LightMapRequest): void {
    this.pending = req;
    const key = this.keyFor(req);
    if (key === this.lastKey && this.direct !== null && this.radiosity !== null) {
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
    const mesh = buildGroundMesh(req.field, req.originI, req.originJ);
    const occluders = buildOccluders(req.buildings, req.originI, req.originJ, req.field);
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
    for (const old of this.retired) old.dispose();
    this.retired = [];
    if (this.direct) this.retired.push(this.direct);
    if (this.radiosity) this.retired.push(this.radiosity);
    this.direct = direct;
    this.radiosity = radiosity;
    return { direct, radiosity };
  }

  get directMap(): LightMapTexture | null {
    return this.direct;
  }

  get radiosityMap(): LightMapTexture | null {
    return this.radiosity;
  }

  dispose(): void {
    for (const old of this.retired) old.dispose();
    this.retired = [];
    this.direct?.dispose();
    this.radiosity?.dispose();
    this.direct = null;
    this.radiosity = null;
  }
}

import type { LightMapObb } from "imperfect-graphics";
import type { TerrainField } from "@/lib/world/terrain";
import { elevationOf } from "@/lib/world/terrain";
import type { BuildingRef } from "../templates";
import { TEMPLATES } from "@/buildings/registry";
import type { BuildingKind } from "@/buildings/spec";

/** Transforms canonical building template parts into axis-aligned world
 *  OBB occluders for the light-map bake. */
export class OccluderBuilder {
  static build(
    buildings: BuildingRef[],
    originI: number,
    originJ: number,
    field: TerrainField
  ): LightMapObb[] {
    const obbs: LightMapObb[] = [];
    for (const building of buildings) {
      if (building.complete === false) continue;
      const template = TEMPLATES[building.kind as BuildingKind];
      if (!template) continue;
      OccluderBuilder.appendBuilding(obbs, building, template, originI, originJ, field);
    }
    return obbs;
  }

  private static appendBuilding(
    obbs: LightMapObb[],
    building: BuildingRef,
    template: (typeof TEMPLATES)[BuildingKind],
    originI: number,
    originJ: number,
    field: TerrainField
  ): void {
    const rot = ((((building.rot | 0) % 4) + 4) % 4);
    const rw = rot % 2 === 0 ? template.w : template.d;
    const rh = rot % 2 === 0 ? template.d : template.w;
    const x0 = originI + building.i;
    const y0 = originJ + building.j;
    const cx = x0 + rw / 2;
    const cy = y0 + rh / 2;
    const footprint = OccluderBuilder.footprint(x0, y0, rw, rh);
    const lift = OccluderBuilder.lift(field, x0, y0, rw, rh);
    for (const part of [...template.boxes, ...template.wedges]) {
      obbs.push(OccluderBuilder.partObb(part, template, rot, cx, cy, lift, footprint));
    }
  }

  private static footprint(
    x0: number,
    y0: number,
    rw: number,
    rh: number
  ): [number, number, number, number] {
    return [x0 - 0.2, y0 - 0.2, x0 + rw + 0.2, y0 + rh + 0.2];
  }

  private static lift(field: TerrainField, x0: number, y0: number, rw: number, rh: number): number {
    let lift = 0;
    for (let tj = 0; tj < rh; tj++) {
      for (let ti = 0; ti < rw; ti++) {
        lift = Math.max(lift, elevationOf(field.heightAt(x0 + ti + 0.5, y0 + tj + 0.5)));
      }
    }
    return lift;
  }

  private static partObb(
    part: { x: number; y: number; w: number; d: number; zBase: number; h: number },
    template: (typeof TEMPLATES)[BuildingKind],
    rot: number,
    cx: number,
    cy: number,
    lift: number,
    footprint: [number, number, number, number]
  ): LightMapObb {
    const rx = part.x + part.w / 2 - template.w / 2;
    const ry = part.y + part.d / 2 - template.d / 2;
    const [wx, wy] = OccluderBuilder.rotate(rx, ry, rot);
    const sx = rot % 2 === 0 ? part.w : part.d;
    const sy = rot % 2 === 0 ? part.d : part.w;
    return {
      center: [cx + wx, cy + wy, part.zBase + lift + part.h / 2],
      half: [sx / 2, sy / 2, part.h / 2],
      footprint,
    };
  }

  private static rotate(rx: number, ry: number, rot: number): [number, number] {
    if (rot === 1) return [-ry, rx];
    if (rot === 2) return [-rx, -ry];
    if (rot === 3) return [ry, -rx];
    return [rx, ry];
  }
}

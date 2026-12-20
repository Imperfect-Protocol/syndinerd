/** Public light-map surface: controller plus the ground-mesh and
 *  occluder builders. */
import type { TerrainField } from "@/lib/world/terrain";
import type { BuildingRef } from "./templates";
import type { LightMapObb } from "imperfect-graphics";
import { GroundMeshBuilder } from "./lightmap/ground-mesh-builder";
import { OccluderBuilder } from "./lightmap/occluder-builder";

export { LightMapController } from "./lightmap/lightmap-controller";
export type { LightMapRequest } from "./lightmap/types";

export function buildGroundMesh(field: TerrainField, originI: number, originJ: number) {
  return GroundMeshBuilder.build(field, originI, originJ);
}

export function buildOccluders(
  buildings: BuildingRef[],
  originI: number,
  originJ: number,
  field: TerrainField
): LightMapObb[] {
  return OccluderBuilder.build(buildings, originI, originJ, field);
}

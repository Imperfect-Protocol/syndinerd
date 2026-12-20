import type { TerrainField } from "@/lib/world/terrain";
import type { BuildingRef } from "../templates";

export interface LightMapRequest {
  field: TerrainField;
  originI: number;
  originJ: number;
  buildings: BuildingRef[];
  sunDir: readonly [number, number, number];
}

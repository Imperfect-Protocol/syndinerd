import { ASSETS, rulesFor } from "../../../buildings/registry";
import type { Building, BuildingKind } from "../../../buildings/spec";
import { WORLD_SIZE } from "../../world/terrain";
import type { Plaza } from "../placement/plaza";
import { stampFootprint, unstampFootprint, type Plot } from "../placement/plot";
import type { RoadPlanner } from "../placement/road";
import type { SpotValidator } from "../placement/spot-validator";

export interface PlacementPreview {
  ok: boolean;
  plaza: Array<[number, number]>;
  road: Array<[number, number]>;
}

/** Computes what a placement would claim — validity plus the plaza and
 *  road tiles it would take (empty for boats). */
export class PlacementPreviewer {
  constructor(
    private readonly plot: Plot,
    private readonly validator: SpotValidator,
    private readonly plaza: Plaza,
    private readonly road: RoadPlanner
  ) {}

  preview(kind: BuildingKind, rot: number, i: number, j: number): PlacementPreview {
    const onWater = rulesFor(kind).onWater === true;
    const spot = { i, j, rot };
    const ok = this.validator.validate(ASSETS[kind], spot) === null;
    if (onWater || !ok) return { ok, plaza: [], road: [] };
    return this.previewWithFootprint(kind, rot, i, j, ok);
  }

  private previewWithFootprint(
    kind: BuildingKind,
    rot: number,
    i: number,
    j: number,
    ok: boolean
  ): PlacementPreview {
    const candidate: Building = { id: -1, kind, i, j, rot, placedDay: 0 };
    this.plot.state.buildings.push(candidate);
    stampFootprint(this.plot, candidate);
    const plaza = this.plaza.frontPlazaTiles(candidate);
    const road = this.road.planRoad(candidate, this.plazaIndices(plaza));
    unstampFootprint(this.plot, candidate);
    this.plot.state.buildings.pop();
    return { ok, plaza, road };
  }

  private plazaIndices(plaza: Array<[number, number]>): number[] {
    const size = WORLD_SIZE;
    return plaza
      .filter(([x, y]) => x >= 0 && y >= 0 && x < size && y < size)
      .map(([x, y]) => y * size + x);
  }
}

import { rulesFor } from "../../../../buildings/registry";
import type { Building, BuildingKind } from "../../../../buildings/spec";
import { placementContextFor } from "../../placement/spot-validator";
import { stampFootprint } from "../../placement/plot";
import type { CommandContext } from "../context";

/** Raises a building: allocates its id, runs the kind's onPlaced rule,
 *  pushes it to the ledger, stamps its footprint and lays its plaza + road. */
export class BuildingRaiser {
  raise(ctx: CommandContext, kind: BuildingKind, i: number, j: number, rot: number): Building {
    const state = ctx.plot.state;
    const building: Building = { id: state.nextId++, kind, i, j, rot, placedDay: state.day };
    rulesFor(kind).onPlaced?.(placementContextFor(ctx.plot), building);
    state.buildings.push(building);
    stampFootprint(ctx.plot, building);
    ctx.plaza.layPlaza(building);
    ctx.road.layRoad(building);
    return building;
  }
}

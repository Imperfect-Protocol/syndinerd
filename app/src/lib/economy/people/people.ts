import { ASSETS } from "../../../buildings/registry";
import type { Building, BuildingKind } from "../../../buildings/spec";
import { TILE, WORLD_SIZE } from "../../world/terrain";
import type { ConstructionClock } from "../construction-clock";
import type { Plot } from "../placement/plot";
import type { RoadPlanner } from "../placement/road";
import type { MallSupply, MarketSupply, PersonLedger } from "../state";
import type { HomeCapacities } from "./home-capacities";
import type { MallSupplyPlanner } from "./mall-supply";
import type { MarketSupplyPlanner } from "./market-supply";
import type { SettlerPlanner } from "./settler-planner";
import type { WelfareLedger } from "./welfare-ledger";

/** The town's people and counts: who is housed and employed, the settler
 *  ledger with its commutes, the supply maps (markets ↔ docks/yards,
 *  malls ↔ factories), and the per-kind counts the economy reads. */
export class People {
  constructor(
    private readonly plot: Plot,
    private readonly clock: ConstructionClock,
    private readonly welfareLedger: WelfareLedger,
    private readonly homes: HomeCapacities,
    private readonly settlers: SettlerPlanner,
    private readonly markets: MarketSupplyPlanner,
    private readonly malls: MallSupplyPlanner,
    private readonly roads: RoadPlanner
  ) {}

  isComplete(b: Building): boolean {
    return this.clock.isComplete(b);
  }

  welfare(): number {
    return this.welfareLedger.points();
  }

  capacityMultiplier(): number {
    return this.welfareLedger.capacityMultiplier();
  }

  homeCapacities(): Map<number, number> {
    return this.homes.of();
  }

  population(): number {
    return this.homes.population();
  }

  employed(): number {
    return this.plot.state.buildings.reduce(
      (sum, b) => sum + (this.clock.isComplete(b) ? ASSETS[b.kind].people ?? 0 : 0),
      0
    );
  }

  committed(): number {
    return this.plot.state.buildings.reduce((sum, b) => sum + (ASSETS[b.kind].people ?? 0), 0);
  }

  recomputePeople(): void {
    this.plot.state.people = this.settlers.recompute();
  }

  marketSupply(): Map<number, MarketSupply> {
    return this.markets.plan();
  }

  mallSupply(): Map<number, MallSupply> {
    return this.malls.plan();
  }

  completeCount(kind: BuildingKind): number {
    return this.plot.state.buildings.filter((b) => b.kind === kind && this.clock.isComplete(b)).length;
  }

  roadSquares(): number {
    let squares = 0;
    for (let idx = 0; idx < WORLD_SIZE * WORLD_SIZE; idx++) {
      if (this.plot.terrain.tiles[idx] === TILE.ROAD) squares += 1;
    }
    return squares;
  }

  yardStores(): number {
    return this.completeCount("yard") * (ASSETS.yard.stores ?? 0);
  }

  has(kind: BuildingKind): boolean {
    return this.count(kind) > 0;
  }

  count(kind: BuildingKind): number {
    return this.plot.state.buildings.filter((b) => b.kind === kind).length;
  }

  /** Road distance from a home to a workplace (kept for callers that
   *  resolve commutes outside the settler planner). */
  roadDistance(a: Building, b: Building): number {
    return this.roads.roadDistance(a, b);
  }

  /** The settler ledger's commute cost helper is exposed through People
   *  for legacy callers that inspect a single building's workforce. */
  peopleAtJob(jobId: number): PersonLedger[] {
    return this.plot.state.people.filter((p) => p.job === jobId);
  }
}

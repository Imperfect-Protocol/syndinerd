import type { Building } from "../../../buildings/spec";
import type { ConstructionClock } from "../construction-clock";
import type { Plot } from "../placement/plot";
import type { RoadPlanner } from "../placement/road";
import type { MarketSupply } from "../state";

interface Nearest<T> {
  building: T | null;
  distance: number;
}

/** Each complete market claims the nearest complete dock and yard by
 *  road distance; each dock and yard serves one market only. */
export class MarketSupplyPlanner {
  constructor(
    private readonly plot: Plot,
    private readonly clock: ConstructionClock,
    private readonly roads: RoadPlanner
  ) {}

  plan(): Map<number, MarketSupply> {
    const supply = new Map<number, MarketSupply>();
    const docks = this.completeOfKind("dock");
    const yards = this.completeOfKind("yard");
    const usedDocks = new Set<number>();
    const usedYards = new Set<number>();
    for (const market of this.completeOfKind("market")) {
      const dock = this.nearest(market, docks, usedDocks);
      const yard = this.nearest(market, yards, usedYards);
      if (dock.building) usedDocks.add(dock.building.id);
      if (yard.building) usedYards.add(yard.building.id);
      supply.set(market.id, {
        dock: dock.building,
        yard: yard.building,
        dockDist: dock.distance,
        yardDist: yard.distance,
      });
    }
    return supply;
  }

  private nearest(market: Building, candidates: Building[], used: Set<number>): Nearest<Building> {
    let best: Nearest<Building> = { building: null, distance: Infinity };
    for (const candidate of candidates) {
      if (used.has(candidate.id)) continue;
      const distance = this.roads.roadDistance(market, candidate);
      if (distance < best.distance) best = { building: candidate, distance };
    }
    return best;
  }

  private completeOfKind(kind: Building["kind"]): Building[] {
    return this.plot.state.buildings
      .filter((b) => b.kind === kind && this.clock.isComplete(b))
      .sort((x, y) => x.id - y.id);
  }
}

import type { Building } from "../../../buildings/spec";
import type { ConstructionClock } from "../construction-clock";
import type { Plot } from "../placement/plot";
import type { RoadPlanner } from "../placement/road";
import type { MallSupply } from "../state";

interface NearestFactory {
  factory: Building | null;
  distance: number;
}

/** Each complete shopping mall claims the nearest complete factory by
 *  road distance; each factory serves one mall only. */
export class MallSupplyPlanner {
  constructor(
    private readonly plot: Plot,
    private readonly clock: ConstructionClock,
    private readonly roads: RoadPlanner
  ) {}

  plan(): Map<number, MallSupply> {
    const supply = new Map<number, MallSupply>();
    const factories = this.completeOfKind("factory");
    const usedFactories = new Set<number>();
    for (const mall of this.completeOfKind("shopping_mall")) {
      const nearest = this.nearest(mall, factories, usedFactories);
      if (nearest.factory) usedFactories.add(nearest.factory.id);
      supply.set(mall.id, { factory: nearest.factory, dist: nearest.distance });
    }
    return supply;
  }

  private nearest(mall: Building, factories: Building[], used: Set<number>): NearestFactory {
    let best: NearestFactory = { factory: null, distance: Infinity };
    for (const factory of factories) {
      if (used.has(factory.id)) continue;
      const distance = this.roads.roadDistance(mall, factory);
      if (distance < best.distance) best = { factory, distance };
    }
    return best;
  }

  private completeOfKind(kind: Building["kind"]): Building[] {
    return this.plot.state.buildings
      .filter((b) => b.kind === kind && this.clock.isComplete(b))
      .sort((x, y) => x.id - y.id);
  }
}

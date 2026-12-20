import { ASSETS } from "../../../buildings/registry";
import type { Building } from "../../../buildings/spec";
import type { ConstructionClock } from "../construction-clock";
import type { Plot } from "../placement/plot";
import type { WelfareLedger } from "./welfare-ledger";

interface ExactCapacity {
  id: number;
  exact: number;
}

/** Per-home capacities (home id → settlers) for complete homes. The
 *  integer remainder goes to homes with the largest fractional share
 *  (ties by home id). */
export class HomeCapacities {
  constructor(
    private readonly plot: Plot,
    private readonly clock: ConstructionClock,
    private readonly welfare: WelfareLedger
  ) {}

  of(): Map<number, number> {
    const exact = this.exactCapacities();
    const total = Math.floor(exact.reduce((sum, e) => sum + e.exact, 0));
    const caps = this.baseCapacities(exact);
    this.distributeRemainder(caps, exact, total);
    return caps;
  }

  population(): number {
    return [...this.of().values()].reduce((sum, n) => sum + n, 0);
  }

  private exactCapacities(): ExactCapacity[] {
    const multiplier = this.welfare.capacityMultiplier();
    return this.completeHomes().map((home) => ({
      id: home.id,
      exact: (ASSETS[home.kind].provides ?? 0) * multiplier,
    }));
  }

  private completeHomes(): Building[] {
    return this.plot.state.buildings
      .filter((b) => this.clock.isComplete(b) && (ASSETS[b.kind].provides ?? 0) > 0)
      .sort((x, y) => x.id - y.id);
  }

  private baseCapacities(exact: ExactCapacity[]): Map<number, number> {
    const caps = new Map<number, number>();
    for (const e of exact) caps.set(e.id, Math.floor(e.exact));
    return caps;
  }

  private distributeRemainder(caps: Map<number, number>, exact: ExactCapacity[], total: number): void {
    const assigned = [...caps.values()].reduce((sum, n) => sum + n, 0);
    const order = [...exact].sort((a, b) => this.fraction(b) - this.fraction(a) || a.id - b.id);
    for (let k = 0; k < total - assigned && k < order.length; k++) {
      caps.set(order[k].id, (caps.get(order[k].id) ?? 0) + 1);
    }
  }

  private fraction(entry: ExactCapacity): number {
    return entry.exact - Math.floor(entry.exact);
  }
}

import { ASSETS } from "../../../buildings/registry";
import type { ConstructionClock } from "../construction-clock";
import type { Plot } from "../placement/plot";

/** Welfare points from completed civic services. Each point raises every
 *  home's capacity by 5%, capped at double. */
export class WelfareLedger {
  constructor(
    private readonly plot: Plot,
    private readonly clock: ConstructionClock
  ) {}

  points(): number {
    return this.plot.state.buildings.reduce(
      (sum, b) => sum + (this.clock.isComplete(b) ? ASSETS[b.kind].welfare ?? 0 : 0),
      0
    );
  }

  capacityMultiplier(): number {
    return Math.min(2, 1 + this.points() / 20);
  }
}

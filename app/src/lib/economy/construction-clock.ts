import { ASSETS } from "../../buildings/registry";
import type { Building } from "../../buildings/spec";
import type { EconomyState } from "./state";

/** The one rule for work progress: a work completes once the town day
 *  reaches placedDay + buildDays. */
export class ConstructionClock {
  constructor(private readonly state: EconomyState) {}

  isComplete(building: Building): boolean {
    return this.state.day >= building.placedDay + ASSETS[building.kind].buildDays;
  }

  progress(building: Building): number {
    const elapsed = this.state.day - building.placedDay;
    return Math.max(0, Math.min(1, elapsed / ASSETS[building.kind].buildDays));
  }

  daysLeft(building: Building): number {
    return building.placedDay + ASSETS[building.kind].buildDays - this.state.day;
  }
}

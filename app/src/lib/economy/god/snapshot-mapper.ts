import type { ConstructionClock } from "../construction-clock";
import type { People } from "../people";
import type { Plot } from "../placement/plot";
import type { EconomySnapshot } from "../state";

/** Maps the live plot into the public EconomySnapshot shape. */
export class SnapshotMapper {
  constructor(
    private readonly plot: Plot,
    private readonly people: People,
    private readonly clock: ConstructionClock
  ) {}

  snapshot(): EconomySnapshot {
    this.people.recomputePeople();
    const state = this.plot.state;
    const terrain = this.plot.terrain;
    return {
      ...state,
      population: this.people.population(),
      employed: this.people.employed(),
      buildings: state.buildings.map((b) => ({
        ...b,
        complete: this.people.isComplete(b),
        progress: this.clock.progress(b),
      })),
      concrete: [...state.concrete],
      plazas: [...state.plazas],
      tiles: Array.from(terrain.tiles),
      originI: terrain.originI,
      originJ: terrain.originJ,
      flats: state.flats.map((f) => ({ ...f })),
    };
  }
}

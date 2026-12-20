import { ASSETS } from "../../../buildings/registry";
import type { Building } from "../../../buildings/spec";
import type { ConstructionClock } from "../construction-clock";
import type { RoadPlanner } from "../placement/road";
import type { Plot } from "../placement/plot";
import type { PersonLedger } from "../state";
import type { HomeCapacities } from "./home-capacities";

/** Rebuilds the settler ledger: every housed settler gets a job (works
 *  in placement order, jobs filled first-come) and a commute measured in
 *  road squares. */
export class SettlerPlanner {
  constructor(
    private readonly plot: Plot,
    private readonly clock: ConstructionClock,
    private readonly homes: HomeCapacities,
    private readonly roads: RoadPlanner
  ) {}

  recompute(): PersonLedger[] {
    const people: PersonLedger[] = [];
    const vacant = new Map<number, number>(this.homes.of());
    const homes = this.sortedHomes();
    for (const job of this.sortedJobs()) {
      this.fillJobs(job, homes, vacant, people);
    }
    return people;
  }

  private fillJobs(
    job: Building,
    homes: Building[],
    vacant: Map<number, number>,
    people: PersonLedger[]
  ): void {
    const workplace = this.workplaceOf(job);
    const slots = ASSETS[job.kind].people ?? 0;
    for (let k = 0; k < slots; k++) {
      const home = homes.find((h) => (vacant.get(h.id) ?? 0) > 0);
      if (!home) return;
      vacant.set(home.id, (vacant.get(home.id) ?? 0) - 1);
      people.push({ home: home.id, job: job.id, commute: this.roads.roadDistance(home, workplace) });
    }
  }

  private workplaceOf(job: Building): Building {
    if (job.dockId === undefined) return job;
    return this.plot.state.buildings.find((d) => d.id === job.dockId) ?? job;
  }

  private sortedHomes(): Building[] {
    return this.completeBuildings()
      .filter((b) => (ASSETS[b.kind].provides ?? 0) > 0)
      .sort((x, y) => x.id - y.id);
  }

  private sortedJobs(): Building[] {
    return this.completeBuildings()
      .filter((b) => (ASSETS[b.kind].people ?? 0) > 0)
      .sort((x, y) => x.id - y.id);
  }

  private completeBuildings(): Building[] {
    return this.plot.state.buildings.filter((b) => this.clock.isComplete(b));
  }
}

/** The town's people and counts: who is housed and employed, the settler
 *  ledger with its commutes, the supply maps (markets ↔ docks/yards,
 *  malls ↔ factories), and the per-kind counts the economy reads. */
import { TILE, WORLD_SIZE } from "../world/terrain";
import { ASSETS } from "../../buildings/registry";
import type { Building, BuildingKind } from "../../buildings/spec";
import type { MallSupply, MarketSupply, PersonLedger } from "./state";
import type { Plot } from "./placement/plot";
import type { RoadPlanner } from "./placement/road";

export class People {
  constructor(
    private readonly plot: Plot,
    private readonly roads: RoadPlanner
  ) {}

  /** A work under construction houses nobody and employs nobody yet —
   *  it completes once day placedDay + buildDays is reached. */
  isComplete(b: Building): boolean {
    return this.plot.state.day >= b.placedDay + ASSETS[b.kind].buildDays;
  }

  /** Welfare points from completed services (each completed service adds
   *  its welfare; works under construction add nothing). */
  welfare(): number {
    return this.plot.state.buildings.reduce(
      (sum, b) => sum + (this.isComplete(b) ? ASSETS[b.kind].welfare ?? 0 : 0),
      0
    );
  }

  /** Housing capacity multiplier: +5% per welfare point, capped at 2× base. */
  capacityMultiplier(): number {
    return Math.min(2, 1 + this.welfare() / 20);
  }

  /** Per-home capacities (home id → settlers) for the complete homes,
   *  summing to population(): base provides × the welfare multiplier; the
   *  integer remainder goes to the homes with the largest fractional share
   *  (ties by home id). */
  homeCapacities(): Map<number, number> {
    const homes = this.plot.state.buildings
      .filter((b) => this.isComplete(b) && (ASSETS[b.kind].provides ?? 0) > 0)
      .sort((x, y) => x.id - y.id);
    const multiplier = this.capacityMultiplier();
    const exact = homes.map((h) => ({ id: h.id, exact: (ASSETS[h.kind].provides ?? 0) * multiplier }));
    const total = Math.floor(exact.reduce((sum, e) => sum + e.exact, 0));
    const caps = new Map<number, number>();
    let assigned = 0;
    for (const e of exact) {
      const base = Math.floor(e.exact);
      caps.set(e.id, base);
      assigned += base;
    }
    const order = [...exact].sort(
      (a, b) => (b.exact - Math.floor(b.exact)) - (a.exact - Math.floor(a.exact)) || a.id - b.id
    );
    for (let k = 0; k < total - assigned && k < order.length; k++) {
      caps.set(order[k].id, (caps.get(order[k].id) ?? 0) + 1);
    }
    return caps;
  }

  /** Settlers the town houses: only COMPLETE works house people, and
   *  completed services' welfare scales every home's capacity
   *  (min(2, 1 + 0.05 × welfare)). */
  population(): number {
    let total = 0;
    for (const n of this.homeCapacities().values()) total += n;
    return total;
  }

  /** People currently employed by the town's COMPLETE works: church 8,
   *  market 12, yard 2, dock 2, car park 1, each boat 4. Never above
   *  population — placement refuses to over-employ. */
  employed(): number {
    return this.plot.state.buildings.reduce((sum, b) => sum + (this.isComplete(b) ? ASSETS[b.kind].people ?? 0 : 0), 0);
  }

  /** Jobs already claimed, including works still under construction —
   *  a rising church reserves its eight jobs on the day it is placed,
   *  so the town can never drift into over-employment at completion. */
  committed(): number {
    return this.plot.state.buildings.reduce((sum, b) => sum + (ASSETS[b.kind].people ?? 0), 0);
  }

  /** Rebuild the settler ledger: every housed settler gets a job (works
   *  in placement order, jobs filled first-come) and a commute measured
   *  in road squares. Called whenever the town changes. */
  recomputePeople(): void {
    const buildings = this.plot.state.buildings;
    const people: PersonLedger[] = [];
    const homes = buildings
      .filter((b) => this.isComplete(b) && (ASSETS[b.kind].provides ?? 0) > 0)
      .sort((x, y) => x.id - y.id);
    const jobs = buildings
      .filter((b) => this.isComplete(b) && (ASSETS[b.kind].people ?? 0) > 0)
      .sort((x, y) => x.id - y.id);
    const vacant = new Map<number, number>(this.homeCapacities());
    for (const job of jobs) {
      const workplace = job.dockId !== undefined
        ? buildings.find((d) => d.id === job.dockId) ?? job
        : job;
      for (let k = 0; k < (ASSETS[job.kind].people ?? 0); k++) {
        const home = homes.find((h) => (vacant.get(h.id) ?? 0) > 0);
        if (!home) break; // more jobs than homes — the rest stay unhoused
        vacant.set(home.id, (vacant.get(home.id) ?? 0) - 1);
        people.push({ home: home.id, job: job.id, commute: this.roads.roadDistance(home, workplace) });
      }
    }
    this.plot.state.people = people;
  }

  /** Which markets are supplied: each complete market (in placement
   *  order) claims the nearest complete dock and the nearest complete
   *  yard by road distance — each dock and yard serves one market only.
   *  A market without either connection has no sales, only upkeep. */
  marketSupply(): Map<number, MarketSupply> {
    const buildings = this.plot.state.buildings;
    const supply = new Map<number, MarketSupply>();
    const markets = buildings.filter((b) => b.kind === "market" && this.isComplete(b)).sort((x, y) => x.id - y.id);
    const docks = buildings.filter((b) => b.kind === "dock" && this.isComplete(b)).sort((x, y) => x.id - y.id);
    const yards = buildings.filter((b) => b.kind === "yard" && this.isComplete(b)).sort((x, y) => x.id - y.id);
    const usedDocks = new Set<number>();
    const usedYards = new Set<number>();
    for (const m of markets) {
      let dock: Building | null = null;
      let dockDist = Infinity;
      let yard: Building | null = null;
      let yardDist = Infinity;
      for (const d of docks) {
        if (usedDocks.has(d.id)) continue;
        const dist = this.roads.roadDistance(m, d);
        if (dist < dockDist) { dockDist = dist; dock = d; }
      }
      for (const y of yards) {
        if (usedYards.has(y.id)) continue;
        const dist = this.roads.roadDistance(m, y);
        if (dist < yardDist) { yardDist = dist; yard = y; }
      }
      if (dock) usedDocks.add(dock.id);
      if (yard) usedYards.add(yard.id);
      supply.set(m.id, { dock, yard, dockDist, yardDist });
    }
    return supply;
  }

  /** Which malls are supplied: each complete mall (in placement order)
   *  claims the nearest complete factory by road distance — each factory
   *  serves one mall only. A mall without one has no sales, only upkeep. */
  mallSupply(): Map<number, MallSupply> {
    const buildings = this.plot.state.buildings;
    const supply = new Map<number, MallSupply>();
    const malls = buildings.filter((b) => b.kind === "shopping_mall" && this.isComplete(b)).sort((x, y) => x.id - y.id);
    const factories = buildings.filter((b) => b.kind === "factory" && this.isComplete(b)).sort((x, y) => x.id - y.id);
    const usedFactories = new Set<number>();
    for (const m of malls) {
      let factory: Building | null = null;
      let dist = Infinity;
      for (const f of factories) {
        if (usedFactories.has(f.id)) continue;
        const d = this.roads.roadDistance(m, f);
        if (d < dist) { dist = d; factory = f; }
      }
      if (factory) usedFactories.add(factory.id);
      supply.set(m.id, { factory, dist });
    }
    return supply;
  }

  /** Complete works of one kind (the ones that function). */
  completeCount(kind: BuildingKind): number {
    return this.plot.state.buildings.filter((b) => b.kind === kind && this.isComplete(b)).length;
  }

  /** Road tiles laid across the plot, counted from the tile bitmap. */
  roadSquares(): number {
    let squares = 0;
    for (let idx = 0; idx < WORLD_SIZE * WORLD_SIZE; idx++) {
      if (this.plot.terrain.tiles[idx] === TILE.ROAD) squares += 1;
    }
    return squares;
  }

  /** Fish the complete yards can hold. */
  yardStores(): number {
    return this.completeCount("yard") * (ASSETS.yard.stores ?? 0);
  }

  has(kind: BuildingKind): boolean {
    return this.count(kind) > 0;
  }

  count(kind: BuildingKind): number {
    return this.plot.state.buildings.filter((b) => b.kind === kind).length;
  }
}

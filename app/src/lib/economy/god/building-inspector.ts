import { ASSETS } from "../../../buildings/registry";
import type { AssetSpec, Building } from "../../../buildings/spec";
import { FISH_PRICE, GOODS_PRICE, commuteCostOf } from "../ledger";
import type { ConstructionClock } from "../construction-clock";
import type { Plot } from "../placement/plot";
import type { People } from "../people";
import { WORLD_SIZE } from "../../world/terrain";

/** Composes the hover-balloon lines for the building under a tile or
 *  resolved by object id. */
export class BuildingInspector {
  constructor(
    private readonly plot: Plot,
    private readonly people: People,
    private readonly clock: ConstructionClock
  ) {}

  inspectAt(gI: number, gJ: number): string | null {
    const id = this.nearestBuildingId(gI, gJ);
    return id ? this.inspectById(id) : null;
  }

  inspectById(id: number): string | null {
    const building = this.plot.state.buildings.find((b) => b.id === id);
    if (!building) return null;
    const asset = ASSETS[building.kind];
    const complete = this.people.isComplete(building);
    const lines: string[] = [asset.label];
    this.describeCommon(lines, building, asset, complete);
    this.describeKind(lines, building, asset, complete);
    return lines.join("\n");
  }

  private nearestBuildingId(gI: number, gJ: number): number {
    const size = WORLD_SIZE;
    const oI = this.plot.terrain.originI;
    const oJ = this.plot.terrain.originJ;
    let id = 0;
    let bestD = Infinity;
    for (let dy = -2; dy <= 2; dy++) {
      for (let dx = -2; dx <= 2; dx++) {
        const x = gI - oI + dx;
        const y = gJ - oJ + dy;
        if (x < 0 || y < 0 || x >= size || y >= size) continue;
        const hit = this.plot.bids[y * size + x];
        if (!hit) continue;
        const d = dx * dx + dy * dy;
        if (d < bestD) { bestD = d; id = hit; }
      }
    }
    return id;
  }

  private describeCommon(
    lines: string[],
    building: Building,
    asset: AssetSpec,
    complete: boolean
  ): void {
    this.describeStatus(lines, building, asset, complete);
    if (asset.welfare) lines.push(`welfare +${asset.welfare}`);
    if (asset.provides) this.describeHousing(lines, building, asset);
    if (asset.people) this.describeEmployment(lines, building, asset, complete);
  }

  private describeStatus(
    lines: string[],
    building: Building,
    asset: AssetSpec,
    complete: boolean
  ): void {
    if (!complete) {
      const daysLeft = this.clock.daysLeft(building);
      lines.push(`building — ${daysLeft} day(s) left`);
    }
    lines.push(`upkeep ${asset.upkeep} credits/day`);
  }

  private describeHousing(lines: string[], building: Building, asset: AssetSpec): void {
    const residents = this.plot.state.people.filter((p) => p.home === building.id).length;
    const capacity = this.people.homeCapacities().get(building.id) ?? asset.provides ?? 0;
    lines.push(`houses ${residents}/${capacity} settlers`);
  }

  private describeEmployment(
    lines: string[],
    building: Building,
    asset: AssetSpec,
    complete: boolean
  ): void {
    const workers = this.plot.state.people.filter((p) => p.job === building.id).length;
    lines.push(complete ? `${workers}/${asset.people} at work` : `${asset.people} jobs when done`);
    if (complete) {
      const commutes = this.plot.state.people.filter((p) => p.job === building.id);
      const cost = commutes.reduce((sum, p) => sum + commuteCostOf(p.commute), 0);
      lines.push(`commutes ${cost} credits/day`);
    }
  }

  private describeKind(
    lines: string[],
    building: Building,
    asset: AssetSpec,
    complete: boolean
  ): void {
    if (building.kind === "fishboat") lines.push(`lands ${asset.catch} fish/day`);
    if (building.kind === "yard") {
      lines.push(`stores up to ${this.people.yardStores()} fish (town holds ${this.plot.state.fish})`);
    }
    if (building.kind === "market") this.describeMarket(lines, building, asset, complete);
    if (building.kind === "farm") lines.push(`grows ${asset.grain} grain/day`);
    if (building.kind === "factory") lines.push(`turns up to ${asset.converts} grain/day into goods`);
    if (asset.leisure) this.describeLeisure(lines, asset);
    if (asset.tourism) lines.push(`tourism: ${asset.tourism} credits/day`);
    if (asset.repairs) lines.push(`repairs: ${asset.repairs} credits/day while a car park stands`);
    if (building.kind === "shopping_mall") this.describeMall(lines, building, asset, complete);
  }

  private describeMarket(
    lines: string[],
    building: Building,
    asset: AssetSpec,
    complete: boolean
  ): void {
    if (!complete) {
      lines.push(`sells ${asset.sells} fish/day when done`);
      return;
    }
    const supply = this.people.marketSupply().get(building.id);
    if (supply?.dock && supply.yard) {
      lines.push(`supplied — dock ${supply.dockDist} squares, yard ${supply.yardDist} squares`);
      lines.push(`sells up to ${asset.sells} fish/day at ${FISH_PRICE} credits each`);
    } else {
      lines.push("UNSUPPLIED — no dock or no yard by road: no sales, only upkeep");
    }
  }

  private describeLeisure(lines: string[], asset: AssetSpec): void {
    const cap = asset.leisureCap ? ` (cap ${asset.leisureCap} units)` : "";
    lines.push(`leisure: ${asset.leisure} credit${asset.leisure === 1 ? "" : "s"}/day per 4 settlers${cap}`);
  }

  private describeMall(
    lines: string[],
    building: Building,
    asset: AssetSpec,
    complete: boolean
  ): void {
    if (!complete) {
      lines.push(`sells ${asset.sells} goods/day when done`);
      return;
    }
    const supply = this.people.mallSupply().get(building.id);
    if (supply?.factory) {
      lines.push(`supplied — factory ${supply.dist} squares`);
      lines.push(`sells up to ${asset.sells} goods/day at ${GOODS_PRICE} credits each`);
    } else {
      lines.push("UNSUPPLIED — no factory by road: no sales, only upkeep");
    }
  }
}

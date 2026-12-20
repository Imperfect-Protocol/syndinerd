// The Artificial God's authoritative economy. Deterministic: the LLM (Nebius)
// may phrase replies, but credits, placement and daily ledger are decided HERE,
// never by the model. Runs identically in the browser mirror and in Convex.
//
// God is the thin orchestrator: it owns the plot (terrain + ledger + tile
// bitmaps + vertex-height law), the placement modules (validator, finder,
// facing, plaza, road), the people ledger and the command context, and
// delegates every responsibility to a small focused collaborator.

import { ASSETS } from "../../buildings/registry";
import type { BuildingKind } from "../../buildings/spec";
import type { Terrain } from "../world/terrain";
import { ConstructionClock } from "./construction-clock";
import { Facing } from "./placement/facing";
import { Plaza } from "./placement/plaza";
import type { Plot } from "./placement/plot";
import { RoadPlanner } from "./placement/road";
import { SpotFinder } from "./placement/spot-finder";
import { SpotValidator } from "./placement/spot-validator";
import { createPeople, type People } from "./people";
import type { CommandContext } from "./commands/context";
import { placeClicked } from "./commands/build";
import { foundCity } from "./commands/found";
import { BuildingInspector } from "./god/building-inspector";
import { CommandRouter } from "./god/command-router";
import { LedgerComposer } from "./god/ledger-composer";
import { MapExporter } from "./god/map-exporter";
import { PlacementPreviewer } from "./god/placement-previewer";
import { PlotFactory } from "./god/plot-factory";
import { SnapshotMapper } from "./god/snapshot-mapper";
import type { EconomySnapshot, EconomyState, GodResult } from "./state";

export { DEMAND_DAYS, FISH_PRICE } from "./ledger";
export { ASSETS } from "../../buildings/registry";
export { FOUNDING_COST } from "../../buildings/town-hall";
export { STARTING_CREDITS } from "./god/constants";
export type { AssetSpec, Building, BuildingKind } from "../../buildings/spec";
export type {
  EconomySnapshot,
  EconomyState,
  GodResult,
  MallSupply,
  MarketSupply,
  PendingProposal,
  PersonLedger,
} from "./state";

/** The Artificial God: orchestrates the deterministic town state. */
export class God {
  state: EconomyState;
  private readonly plot: Plot;
  private readonly clock: ConstructionClock;
  private readonly validator: SpotValidator;
  private readonly facing: Facing;
  private readonly people: People;
  private readonly ctx: CommandContext;
  private readonly router: CommandRouter;
  private readonly inspector: BuildingInspector;
  private readonly snapshots: SnapshotMapper;
  private readonly mapExporter: MapExporter;
  private readonly previews: PlacementPreviewer;

  get terrain(): Terrain {
    return this.plot.terrain;
  }

  set terrain(terrain: Terrain) {
    this.plot.terrain = terrain;
  }

  constructor(state?: Partial<EconomyState>) {
    const built = new PlotFactory().build(state);
    this.state = built.state;
    this.plot = built.plot;
    this.clock = new ConstructionClock(this.state);
    this.validator = new SpotValidator(this.plot);
    const plaza = new Plaza(this.plot);
    const road = new RoadPlanner(this.plot);
    this.facing = new Facing(this.validator, road);
    const finder = new SpotFinder(this.plot);
    this.people = createPeople(this.plot, road);
    const ledger = new LedgerComposer(this.people);
    this.ctx = {
      plot: this.plot,
      validator: this.validator,
      plaza,
      road,
      facing: this.facing,
      finder,
      people: this.people,
      ledger: (supply, roadSquares, mallSupply) =>
        ledger.compose(this.state, supply, roadSquares, mallSupply),
    };
    this.router = new CommandRouter(this.ctx);
    this.inspector = new BuildingInspector(this.plot, this.people, this.clock);
    this.snapshots = new SnapshotMapper(this.plot, this.people, this.clock);
    this.mapExporter = new MapExporter(this.plot);
    this.previews = new PlacementPreviewer(this.plot, this.validator, plaza, road);
  }

  population(): number {
    return this.people.population();
  }

  employed(): number {
    return this.people.employed();
  }

  welfare(): number {
    return this.people.welfare();
  }

  /** One chat command through the God — a dispatcher over command routes. */
  handle(rawText: string): GodResult {
    return this.router.dispatch(rawText);
  }

  /** The player picked a spot on the map (a founding or a building that
   *  is awaiting its ground). */
  placeAt(originI: number, originJ: number, i: number, j: number): GodResult {
    const pending = this.state.pending;
    if (!pending) {
      return { reply: "Nothing awaits its ground. Say `build town hall` or `build a house` and choose a spot.", effects: {} };
    }
    if (pending.kind === "found") return foundCity(this.ctx, originI, originJ, i, j, pending);
    return placeClicked(this.ctx, ASSETS[pending.asset!], pending, i, j);
  }

  snapshot(): EconomySnapshot {
    return this.snapshots.snapshot();
  }

  maps(): ReturnType<MapExporter["export"]> {
    return this.mapExporter.export();
  }

  inspectAt(gI: number, gJ: number): string | null {
    return this.inspector.inspectAt(gI, gJ);
  }

  inspectById(id: number): string | null {
    return this.inspector.inspectById(id);
  }

  patchVertexHeights(): Float32Array {
    return this.plot.vheights.patch();
  }

  facingFor(kind: BuildingKind, i: number, j: number, fallback = 0): number {
    return this.facing.chooseFacing(kind, () => ({ i, j }), fallback);
  }

  previewPlacement(kind: BuildingKind, rot: number, i: number, j: number) {
    return this.previews.preview(kind, rot, i, j);
  }
}

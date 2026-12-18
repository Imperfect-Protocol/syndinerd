// The Artificial God's authoritative economy. Deterministic: the LLM (Nebius)
// may phrase replies, but credits, placement and daily ledger are decided HERE,
// never by the model. Runs identically in the browser mirror and in Convex.
//
// God is the thin orchestrator: it owns the plot (terrain + ledger + tile
// bitmaps + vertex-height law), the placement modules (validator, finder,
// facing, plaza, road), the people ledger and the command context, and
// delegates every command to economy/commands/. The read surface (snapshot,
// maps, inspect, preview, patchVertexHeights) stays here.

import { WORLD_SIZE, DEFAULT_ORIGIN, generateTerrain, type Terrain } from "../world/terrain";
import { ASSETS, rulesFor } from "../../buildings/registry";
import type { Building, BuildingKind } from "../../buildings/spec";
import { FISH_PRICE, GOODS_PRICE, commuteCostOf, settleDay, type Ledger, type SupplyLine } from "./ledger";
import { Facing } from "./placement/facing";
import { Plaza } from "./placement/plaza";
import { stampFootprint, unstampFootprint, type Plot } from "./placement/plot";
import { RoadPlanner } from "./placement/road";
import { SpotFinder } from "./placement/spot-finder";
import { SpotValidator } from "./placement/spot-validator";
import { VertexHeights } from "./placement/vertex-heights";
import { People } from "./people";
import type { CommandContext } from "./commands/context";
import { advanceDay } from "./commands/advance";
import { buildFromText, placeClicked } from "./commands/build";
import { catalogue } from "./commands/catalogue";
import { foundCity, beginFound } from "./commands/found";
import { normalize } from "./commands/parser";
import { quoteFromText } from "./commands/quote";
import { randomCity } from "./commands/random-city";
import { status } from "./commands/status";
import type {
  EconomySnapshot,
  EconomyState,
  GodResult,
  MallSupply,
  MarketSupply,
} from "./state";

export { DEMAND_DAYS, FISH_PRICE } from "./ledger";
export { ASSETS } from "../../buildings/registry";
export { FOUNDING_COST } from "../../buildings/town-hall";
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

export const STARTING_CREDITS = 12_000;

export class God {
  state: EconomyState;
  /** The explicit placement inputs: terrain window, ledger, tile bitmaps
   *  and the vertex-height law. God owns the plot; the placement modules
   *  borrow it. */
  private readonly plot: Plot;
  private readonly vertexHeights: VertexHeights;
  private readonly validator: SpotValidator;
  private readonly facing: Facing;
  private readonly ctx: CommandContext;

  get terrain(): Terrain {
    return this.plot.terrain;
  }

  set terrain(t: Terrain) {
    this.plot.terrain = t;
  }

  constructor(state?: Partial<EconomyState>) {
    const seed = state?.seed ?? (Math.floor(Math.random() * 0x7fffffff) | 1);
    // The terrain window stands where the town founded — carried in the
    // state so a rebuilt God regenerates the very same patch.
    const terrain = generateTerrain(
      seed,
      state?.originI ?? DEFAULT_ORIGIN,
      state?.originJ ?? DEFAULT_ORIGIN
    );
    const stateObj: EconomyState = {
      seed,
      credits: state?.credits ?? STARTING_CREDITS,
      day: state?.day ?? 1,
      founded: state?.founded ?? false,
      fish: state?.fish ?? 0,
      nextId: state?.nextId ?? 1,
      buildings: state?.buildings ?? [],
      tiles: state?.tiles ?? [],
      originI: terrain.originI,
      originJ: terrain.originJ,
      concrete: state?.concrete ?? [],
      plazas: state?.plazas ?? [],
      flats: state?.flats ?? [],
      pending: state?.pending ?? null,
      people: state?.people ?? [],
    };
    this.state = stateObj;
    const vertexHeights = new VertexHeights(seed, terrain.originI, terrain.originJ);
    // The tile bitmaps: per-tile facts stamped when a thing is placed,
    // read per tile by placement — the object lists stay the record but
    // are never scanned during placement or pathfinding.
    this.plot = {
      terrain,
      state: stateObj,
      occ: new Uint8Array(WORLD_SIZE * WORLD_SIZE),
      plazaBits: new Uint8Array(WORLD_SIZE * WORLD_SIZE),
      bids: new Int32Array(WORLD_SIZE * WORLD_SIZE),
      vheights: vertexHeights,
    };
    this.vertexHeights = vertexHeights;
    const plaza = new Plaza(this.plot);
    const road = new RoadPlanner(this.plot);
    const validator = new SpotValidator(this.plot);
    const facing = new Facing(validator, road);
    const finder = new SpotFinder(this.plot);
    const people = new People(this.plot, road);
    this.validator = validator;
    this.facing = facing;
    this.ctx = {
      plot: this.plot,
      validator,
      plaza,
      road,
      facing,
      finder,
      people,
      ledger: (supply, roadSquares, mallSupply) => this.ledgerOf(supply, roadSquares, mallSupply),
    };
    for (const idx of this.state.plazas) this.plot.plazaBits[idx] = 1;
    for (const b of this.state.buildings) stampFootprint(this.plot, b);
    // The painted tile grid travels with the state: roads and concrete are
    // TILE marks in terrain.tiles, so a God rebuilt from a snapshot keeps
    // them (a fresh God generates the pristine grid).
    if (state?.tiles && state.tiles.length === WORLD_SIZE * WORLD_SIZE) {
      terrain.tiles.set(state.tiles);
    }
    // The heightmap cuts travel with the state too: every cut the town
    // ever made is a FlatPatch in state.flats, and re-applying them with
    // min() (order-free) reproduces the cut heights exactly — the MASTER
    // RULE: a rebuilt God's heightmap is the original's, square for
    // square, so server and client always agree.
    for (const f of this.state.flats) {
      const x0 = Math.max(0, f.x - terrain.originI);
      const y0 = Math.max(0, f.y - terrain.originJ);
      const x1 = Math.min(WORLD_SIZE - 1, f.x - terrain.originI + f.w - 1);
      const y1 = Math.min(WORLD_SIZE - 1, f.y - terrain.originJ + f.d - 1);
      for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) {
          const idx = y * WORLD_SIZE + x;
          terrain.heights[idx] = Math.min(terrain.heights[idx], f.z);
        }
      }
    }
    // the per-vertex heightmap: procedural field, then every placement's
    // vertex overwrites replayed from the ledger (the same law the live
    // layPlaza/layRoad apply — server and client agree square for square)
    vertexHeights.replay(this.state.buildings, terrain.tiles);
  }

  /** Settlers the town houses (the people ledger). */
  population(): number {
    return this.ctx.people.population();
  }

  /** People currently employed by the town's works (the people ledger). */
  employed(): number {
    return this.ctx.people.employed();
  }

  /** Welfare points from completed civic services (each point raises every
   *  home's capacity by 5%, capped at double). */
  welfare(): number {
    return this.ctx.people.welfare();
  }

  /** The day's settlement from the town's facts — the one arithmetic the
   *  reply, the status report and the simulation all quote. */
  private ledgerOf(
    supply: ReadonlyMap<number, MarketSupply>,
    roadSquares: number,
    mallSupply: ReadonlyMap<number, MallSupply> = new Map()
  ): Ledger {
    const lines: SupplyLine[] = [...supply.values()]
      .filter((s) => s.dock && s.yard)
      .map((s) => ({ dockDist: s.dockDist, yardDist: s.yardDist }));
    const suppliedMalls = [...mallSupply.values()].filter((s) => s.factory).length;
    return settleDay({
      population: this.ctx.people.population(),
      people: this.state.people,
      roadSquares,
      supply: lines,
      fish: this.state.fish,
      upkeep: this.state.buildings.reduce((sum, b) => sum + ASSETS[b.kind].upkeep, 0),
      marketSells: ASSETS.market.sells ?? 0,
      stores: this.ctx.people.yardStores(),
      grain: this.ctx.people.completeCount("farm") * (ASSETS.farm.grain ?? 0),
      factories: this.ctx.people.completeCount("factory"),
      grainPerFactory: ASSETS.factory.converts ?? 0,
      malls: suppliedMalls,
      mallSells: ASSETS.shopping_mall.sells ?? 0,
      cinemas: this.ctx.people.completeCount("cinema"),
      cinemaRate: ASSETS.cinema.leisure ?? 0,
      cinemaCap: ASSETS.cinema.leisureCap ?? 0,
      stadiums: this.ctx.people.completeCount("stadium"),
      stadiumRate: ASSETS.stadium.leisure ?? 0,
      touristShips: this.ctx.people.completeCount("tourist_ship"),
      tourismRate: ASSETS.tourist_ship.tourism ?? 0,
      carMechanics: this.ctx.people.completeCount("car_mechanic"),
      mechanicRate: ASSETS.car_mechanic.repairs ?? 0,
      hasCompleteCarPark: this.ctx.people.completeCount("car_park") > 0,
    });
  }

  /** One chat command through the God — a small dispatcher over the
   *  command handlers in economy/commands/. */
  handle(rawText: string): GodResult {
    const text = normalize(rawText);
    if (!text) return this.say("Speak, and I shall answer. Ask `what can I build?` to begin.");

    // any new command abandons a placement that was waiting for a click
    this.state.pending = null;

    if (/(what|list).*(build|assets)|help|options/.test(text)) return catalogue(this.ctx);
    if (/random|surprise/.test(text) && /(town|settlement|build|found|start|create|make)/.test(text))
      return randomCity(this.ctx);
    if (/(build|construct|place|erect|raise|found|create|make).*(town ?hall|city ?hall)|\bfound\b.*\btown\b/.test(text))
      return beginFound(this.ctx, text);
    if (/(how much|cost|price|quote)/.test(text)) return quoteFromText(this.ctx, text);
    if (/^(build|confirm|yes|do it|approved?)[.!?]*$/.test(text))
      return this.say("Name the thing and it rises — `build a house`, or `build a random town`. Ask `how much for …` first if you like.");
    if (/(build|construct|place|erect|raise)/.test(text)) return buildFromText(this.ctx, text);
    if (/(advance|next day|new day|run day|end day)/.test(text)) return advanceDay(this.ctx);
    if (/(status|report|ledger|how.*(town|economy)|population)/.test(text)) return status(this.ctx);
    return this.say(
      "I am the Artificial God of this coast. I quote, I build, I keep the ledger. Try `build town hall`, then click a spot on the map."
    );
  }

  /** The player picked a spot on the map (a founding or a building that
   *  is awaiting its ground). */
  placeAt(originI: number, originJ: number, i: number, j: number): GodResult {
    const pending = this.state.pending;
    if (!pending)
      return this.say("Nothing awaits its ground. Say `build town hall` or `build a house` and choose a spot.");
    if (pending.kind === "found") return foundCity(this.ctx, originI, originJ, i, j, pending);
    return placeClicked(this.ctx, ASSETS[pending.asset!], pending, i, j);
  }

  // --- read surface --------------------------------------------------------

  snapshot(): EconomySnapshot {
    this.ctx.people.recomputePeople();
    return {
      ...this.state,
      population: this.ctx.people.population(),
      employed: this.ctx.people.employed(),
      buildings: this.state.buildings.map((b) => ({
        ...b,
        complete: this.ctx.people.isComplete(b),
        progress: Math.max(0, Math.min(1, (this.state.day - b.placedDay) / ASSETS[b.kind].buildDays)),
      })),
      concrete: [...this.state.concrete],
      plazas: [...this.state.plazas],
      tiles: Array.from(this.terrain.tiles),
      originI: this.terrain.originI,
      originJ: this.terrain.originJ,
      flats: this.state.flats.map((f) => ({ ...f })),
    };
  }

  /** The server-produced maps the agent reasons over: the painted tile
   *  grid, the occupancy bitmap and the building-id index over the
   *  48×48 plot — copies of the very bitmaps placements check, so the
   *  agent's reasoning and the God's verdicts agree square for square. */
  maps(): { tiles: Uint8Array; buildings: Uint8Array; index: Int32Array } {
    const size = WORLD_SIZE;
    const tiles = new Uint8Array(size * size);
    const buildings = new Uint8Array(size * size);
    const index = new Int32Array(size * size);
    for (let idx = 0; idx < size * size; idx++) {
      tiles[idx] = this.terrain.tiles[idx];
      buildings[idx] = this.plot.occ[idx];
      index[idx] = this.plot.bids[idx];
    }
    return { tiles, buildings, index };
  }

  /** The numbers a hover balloon shows for the building under a global
   *  tile — O(1) bitmap hit, then composed from the one building. The
   *  cursor usually rests on a roof, so the exact tile misses: a small
   *  neighbourhood is probed and the nearest building wins. */
  inspectAt(gI: number, gJ: number): string | null {
    const size = WORLD_SIZE;
    const oI = this.terrain.originI;
    const oJ = this.terrain.originJ;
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
    if (!id) return null;
    return this.inspectById(id);
  }

  /** The hover balloon's numbers for one object id — what the indexmap
   *  hover picking resolves before asking. */
  inspectById(id: number): string | null {
    const b = this.state.buildings.find((q) => q.id === id);
    if (!b) return null;
    const a = ASSETS[b.kind];
    const complete = this.ctx.people.isComplete(b);
    const lines: string[] = [a.label];
    if (!complete) {
      lines.push(`building — ${b.placedDay + a.buildDays - this.state.day} day(s) left`);
    }
    lines.push(`upkeep ${a.upkeep} credits/day`);
    if (a.welfare) lines.push(`welfare +${a.welfare}`);
    if (a.provides) {
      const residents = this.state.people.filter((p) => p.home === b.id).length;
      const capacity = this.ctx.people.homeCapacities().get(b.id) ?? a.provides;
      lines.push(`houses ${residents}/${capacity} settlers`);
    }
    if (a.people) {
      const workers = this.state.people.filter((p) => p.job === b.id).length;
      lines.push(complete ? `${workers}/${a.people} at work` : `${a.people} jobs when done`);
      if (complete) {
        const commutes = this.state.people.filter((p) => p.job === b.id);
        const cost = commutes.reduce((sum, p) => sum + commuteCostOf(p.commute), 0);
        lines.push(`commutes ${cost} credits/day`);
      }
    }
    if (b.kind === "fishboat") lines.push(`lands ${a.catch} fish/day`);
    if (b.kind === "yard") {
      lines.push(`stores up to ${this.ctx.people.yardStores()} fish (town holds ${this.state.fish})`);
    }
    if (b.kind === "market") {
      if (!complete) {
        lines.push(`sells ${a.sells} fish/day when done`);
      } else {
        const s = this.ctx.people.marketSupply().get(b.id);
        if (s?.dock && s.yard) {
          lines.push(`supplied — dock ${s.dockDist} squares, yard ${s.yardDist} squares`);
          lines.push(`sells up to ${a.sells} fish/day at ${FISH_PRICE} credits each`);
        } else {
          lines.push("UNSUPPLIED — no dock or no yard by road: no sales, only upkeep");
        }
      }
    }
    if (b.kind === "farm") lines.push(`grows ${a.grain} grain/day`);
    if (b.kind === "factory") lines.push(`turns up to ${a.converts} grain/day into goods`);
    if (a.leisure) {
      const cap = a.leisureCap ? ` (cap ${a.leisureCap} units)` : "";
      lines.push(`leisure: ${a.leisure} credit${a.leisure === 1 ? "" : "s"}/day per 4 settlers${cap}`);
    }
    if (a.tourism) lines.push(`tourism: ${a.tourism} credits/day`);
    if (a.repairs) lines.push(`repairs: ${a.repairs} credits/day while a car park stands`);
    if (b.kind === "shopping_mall") {
      if (!complete) {
        lines.push(`sells ${a.sells} goods/day when done`);
      } else {
        const s = this.ctx.people.mallSupply().get(b.id);
        if (s?.factory) {
          lines.push(`supplied — factory ${s.dist} squares`);
          lines.push(`sells up to ${a.sells} goods/day at ${GOODS_PRICE} credits each`);
        } else {
          lines.push("UNSUPPLIED — no factory by road: no sales, only upkeep");
        }
      }
    }
    return lines.join("\n");
  }

  /** The patch heightmap per VERTEX (49×49): terrainHeightMap cut by the
   *  vertex law — each building/concrete square overwrites its four
   *  corners with the terrace height, each road square with its level.
   *  THE clientheightmap data (the client also uses these heights to
   *  seat buildings). Rebuilt from the ledger by replay, so a rebuilt
   *  God and the live one agree square for square. */
  patchVertexHeights(): Float32Array {
    return this.vertexHeights.patch();
  }

  facingFor(kind: BuildingKind, i: number, j: number, fallback = 0): number {
    return this.facing.chooseFacing(kind, () => ({ i, j }), fallback);
  }

  /** What a placement would claim: validity plus the plaza and road
   *  tiles it would take (empty for boats). Drives the preview colours. */
  previewPlacement(
    kind: BuildingKind,
    rot: number,
    i: number,
    j: number
  ): { ok: boolean; plaza: Array<[number, number]>; road: Array<[number, number]> } {
    const onWater = rulesFor(kind).onWater === true;
    const spot = { i, j, rot };
    const ok = this.validator.validate(ASSETS[kind], spot) === null;
    if (onWater || !ok) return { ok, plaza: [], road: [] };
    // plan the road as if the building stood: push it (and its plaza)
    // temporarily, then let planRoad do the exact same maths as layRoad
    const b: Building = { id: -1, kind, i, j, rot, placedDay: 0 };
    this.state.buildings.push(b);
    stampFootprint(this.plot, b);
    const plaza = this.ctx.plaza.frontPlazaTiles(b);
    const size = WORLD_SIZE;
    const extraPlazas = plaza
      .filter(([x, y]) => x >= 0 && y >= 0 && x < size && y < size)
      .map(([x, y]) => y * size + x);
    const road = this.ctx.road.planRoad(b, extraPlazas);
    unstampFootprint(this.plot, b);
    this.state.buildings.pop();
    return { ok, plaza, road };
  }

  private say(reply: string, effects: GodResult["effects"] = {}): GodResult {
    return { reply, effects };
  }
}

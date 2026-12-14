// The Artificial God's authoritative economy. Deterministic: the LLM (Nebius)
// may phrase replies, but credits, placement and daily ledger are decided HERE,
// never by the model. Runs identically in the browser and in the /api/god route.

import { TILE, generateTerrain, isBuildable, isWater, WORLD_SIZE, FLATS_CAPACITY, DEFAULT_ORIGIN, patchHeights, type Terrain, type FlatPatch } from "../world/terrain";
import { rotatedFootprint } from "../../render/templates";
import {
  COMMUTE_FREE_SQUARES,
  COMMUTE_SQUARES_PER_CREDIT,
  DEMAND_DAYS,
  FISH_PRICE,
  HAUL_SQUARES_PER_CREDIT,
  ROAD_SQUARES_PER_CREDIT,
  commuteCostOf,
  settleDay,
  type Ledger,
  type SupplyLine,
} from "./ledger";

export { DEMAND_DAYS, FISH_PRICE } from "./ledger";

export const STARTING_CREDITS = 12_000;
export const FOUNDING_COST = 1_000;

export type BuildingKind =
  | "town_hall"
  | "house"
  | "dock"
  | "fishboat"
  | "market"
  | "church"
  | "yard"
  | "car_park";
export interface AssetSpec {
  kind: BuildingKind;
  label: string;
  cost: number;
  upkeep: number;
  requires: BuildingKind[];
  needsWater: boolean;
  description: string;
  /** People this building houses (the Town Hall 4, each house 8). */
  provides?: number;
  /** People required before this may be built. */
  people?: number;
  /** The town may hold one of these per this many people. */
  peoplePer?: number;
  /** Days of construction before the work functions. */
  buildDays: number;
  /** Fish a completed boat lands per day. */
  catch?: number;
  /** Fish a completed market can sell per day. */
  sells?: number;
  /** Fish a completed yard stores. */
  stores?: number;
}

/** Fish one market sells a day — quoted in the catalogue and its balloon. */
const MARKET_SELLS = 40;

export const ASSETS: Record<BuildingKind, AssetSpec> = {
  town_hall: { kind: "town_hall", label: "Town Hall", cost: FOUNDING_COST, upkeep: 5, requires: [], needsWater: false, provides: 4, buildDays: 7, description: "The civic centre. Unlocks the rest of the town." },
  house: { kind: "house", label: "Private House", cost: 500, upkeep: 2, requires: ["town_hall"], needsWater: false, provides: 8, buildDays: 2, description: "Homes for eight settlers." },
  dock: { kind: "dock", label: "Dock", cost: 800, upkeep: 4, requires: ["town_hall"], needsWater: true, people: 2, peoplePer: 12, buildDays: 1, description: "Must touch the water, road side on dry land. Berths for 4 boats." },
  fishboat: { kind: "fishboat", label: "Fishing Boat", cost: 1_200, upkeep: 5, requires: ["dock"], needsWater: true, people: 4, buildDays: 3, catch: 24, description: "Lands 24 fish a day near its dock (within 5 tiles of it). Max 4 per dock." },
  market: { kind: "market", label: "Market", cost: 1_500, upkeep: 5, requires: ["town_hall"], needsWater: false, people: 12, peoplePer: 30, buildDays: 5, sells: MARKET_SELLS, description: `Sells up to ${MARKET_SELLS} fish a day. Needs a dock and a yard connected by road, or there are no sales.` },
  church: { kind: "church", label: "Church", cost: 1_000, upkeep: 3, requires: ["town_hall"], needsWater: false, people: 8, peoplePer: 36, buildDays: 12, description: "Raises the settlement's appeal." },
  yard: { kind: "yard", label: "Yard", cost: 600, upkeep: 3, requires: ["town_hall"], needsWater: false, people: 2, peoplePer: 12, buildDays: 5, stores: 50, description: "Stores up to 50 fish. +10% market revenue per yard." },
  car_park: { kind: "car_park", label: "Car Park", cost: 300, upkeep: 1, requires: ["town_hall"], needsWater: false, people: 1, peoplePer: 12, buildDays: 2, description: "Paved parking by the road. The carts finally have somewhere to go." },
};

/** The fish price and demand cadence live with the ledger's arithmetic:
 *  see `FISH_PRICE` and `DEMAND_DAYS` re-exported above. */

export interface Building {
  id: number;
  kind: BuildingKind;
  i: number;
  j: number;
  /** Canonical orientation: 0..3 quarter-turns over the vertical axis. */
  rot: number;
  placedDay: number;
  /** For boats: the dock this boat is berthed at. */
  dockId?: number;
}

export type PendingProposal =
  | { kind: "found"; rot: number; cost: number }
  | { kind: "place"; rot: number; cost: number; asset: BuildingKind };

export interface EconomySnapshot extends EconomyState {
  /** Derived: the Town Hall houses 4, each house 8. */
  population: number;
  /** Derived: people employed by the town's works (≤ population). */
  employed: number;
}

export interface EconomyState {
  seed: number;  credits: number;
  day: number;
  founded: boolean;
  fish: number;
  nextId: number;
  buildings: Building[];
  /** The painted tile grid (TILE ids, row-major 48×48). Laying roads and
   *  concrete paints TILE.ROAD / TILE.CONCRETE here; carried in the state
   *  so a God rebuilt from a snapshot (server round-trip, mirror) keeps
   *  its roads. */
  tiles: number[];
  /** Global tile of the terrain window's local (0,0) — founding pins the
   *  48×48 patch wherever the claim stood, and a rebuilt God must
   *  regenerate the very same window or the maps disagree. */
  originI: number;
  originJ: number;
  /** Tile indices converted to concrete plazas by founding/roads. */
  concrete: number[];
  /** Concrete front plazas — no other building or plaza may overlap them,
   *  and roads must never cross them. */
  plazas: number[];
  /** Heightmap cuts: inside a patch the terrain is min(noise, z). */
  flats: FlatPatch[];
  pending: PendingProposal | null;
  /** The settler ledger: each person's home, job and road commute, in
   *  squares. Recomputed by recomputePeople() whenever the town changes. */
  people: PersonLedger[];
}

/** One settler's tie to the town: home building id, job building id and
 *  the road squares between home and workplace. */
export interface PersonLedger {
  home: number;
  job: number;
  commute: number;
}

/** One market's road link to the dock that lands its fish and the yard
 *  that stores them; a market missing either has no sales. */
export interface MarketSupply {
  dock: Building | null;
  yard: Building | null;
  dockDist: number;
  yardDist: number;
}

export interface GodResult {
  reply: string;
  effects: {
    placed?: Building;
    tilesChanged?: boolean;
    creditsChanged?: boolean;
    /** The player must click a spot to place this building. */
    select?: { kind: BuildingKind; rot: number; autoFacing?: boolean };
  };
}

const ALIASES: Array<[BuildingKind, string[]]> = [
  ["town_hall", ["town hall", "city hall", "townhall"]],
  ["house", ["private house", "house", "home"]],
  ["dock", ["dock", "pier", "harbour", "harbor"]],
  ["fishboat", ["fishing boat", "fishboat", "fish boat", "boat"]],
  ["market", ["market"]],
  ["church", ["church", "chapel"]],
  ["yard", ["yard"]],
  ["car_park", ["car park", "carpark", "parking lot", "parking"]],
];

function normalize(text: string): string {
  return (text ?? "").toLowerCase().replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();
}

export class God {
  terrain: Terrain;
  state: EconomyState;
  /** Per-tile occupancy: 1 where a building's or boat's footprint stands. */
  private readonly occ: Uint8Array;
  /** Per-tile plaza concrete: 1 where a front plaza is sacred ground. */
  private readonly plazaBits: Uint8Array;
  /** Per-tile building ids for O(1) hover lookups (0 = empty). */
  private readonly bids: Int32Array;
  /** The patch heightmap per VERTEX (49×49): the procedural field cut by
   *  the vertex law (buildings/roads overwrite their squares' corners).
   *  The client checks placements against this; the server re-derives it
   *  from the same ledger. */
  private vheights: Float32Array = new Float32Array(0);

  constructor(state?: Partial<EconomyState>) {
    const seed = state?.seed ?? (Math.floor(Math.random() * 0x7fffffff) | 1);
    // The terrain window stands where the town founded — carried in the
    // state so a rebuilt God regenerates the very same patch.
    this.terrain = generateTerrain(
      seed,
      state?.originI ?? DEFAULT_ORIGIN,
      state?.originJ ?? DEFAULT_ORIGIN
    );
    this.state = {
      seed,
      credits: state?.credits ?? STARTING_CREDITS,
      day: state?.day ?? 1,
      founded: state?.founded ?? false,
      fish: state?.fish ?? 0,
      nextId: state?.nextId ?? 1,
      buildings: state?.buildings ?? [],
      tiles: state?.tiles ?? [],
      originI: this.terrain.originI,
      originJ: this.terrain.originJ,
      concrete: state?.concrete ?? [],
      plazas: state?.plazas ?? [],
      flats: state?.flats ?? [],
      pending: state?.pending ?? null,
      people: state?.people ?? [],
    };
    // The tile bitmaps: per-tile facts stamped when a thing is placed,
    // read per tile by placement — the object lists stay the record but
    // are never scanned during placement or pathfinding.
    this.occ = new Uint8Array(WORLD_SIZE * WORLD_SIZE);
    this.plazaBits = new Uint8Array(WORLD_SIZE * WORLD_SIZE);
    this.bids = new Int32Array(WORLD_SIZE * WORLD_SIZE);
    for (const idx of this.state.plazas) this.plazaBits[idx] = 1;
    for (const b of this.state.buildings) this.stampFootprint(b);
    // The painted tile grid travels with the state: roads and concrete are
    // TILE marks in terrain.tiles, so a God rebuilt from a snapshot keeps
    // them (a fresh God generates the pristine grid).
    if (state?.tiles && state.tiles.length === WORLD_SIZE * WORLD_SIZE) {
      this.terrain.tiles.set(state.tiles);
    }
    // The heightmap cuts travel with the state too: every cut the town
    // ever made is a FlatPatch in state.flats, and re-applying them with
    // min() (order-free) reproduces the cut heights exactly — the MASTER
    // RULE: a rebuilt God's heightmap is the original's, square for
    // square, so server and client always agree.
    for (const f of this.state.flats) {
      const x0 = Math.max(0, f.x - this.terrain.originI);
      const y0 = Math.max(0, f.y - this.terrain.originJ);
      const x1 = Math.min(WORLD_SIZE - 1, f.x - this.terrain.originI + f.w - 1);
      const y1 = Math.min(WORLD_SIZE - 1, f.y - this.terrain.originJ + f.d - 1);
      for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) {
          const idx = y * WORLD_SIZE + x;
          this.terrain.heights[idx] = Math.min(this.terrain.heights[idx], f.z);
        }
      }
    }
    // the per-vertex heightmap: procedural field, then every placement's
    // vertex overwrites replayed from the ledger (the same law the live
    // layPlaza/layRoad apply — server and client agree square for square)
    this.resetVertexHeights();
    this.replayVertexHeights();
  }

  /** Stamp (or clear) a building's footprint tiles in the occupancy
   *  bitmap. */
  private stampFootprint(b: { id: number; kind: BuildingKind; i: number; j: number; rot: number }): void {
    const [rw, rh] = rotatedFootprint(b.kind, b.rot);
    const size = WORLD_SIZE;
    for (let y = b.j; y < b.j + rh; y++) {
      for (let x = b.i; x < b.i + rw; x++) {
        if (x < 0 || y < 0 || x >= size || y >= size) continue;
        this.occ[y * size + x] = 1;
        if (b.id >= 1) this.bids[y * size + x] = b.id;
      }
    }
  }

  private unstampFootprint(b: { id: number; kind: BuildingKind; i: number; j: number; rot: number }): void {
    const [rw, rh] = rotatedFootprint(b.kind, b.rot);
    const size = WORLD_SIZE;
    for (let y = b.j; y < b.j + rh; y++) {
      for (let x = b.i; x < b.i + rw; x++) {
        if (x < 0 || y < 0 || x >= size || y >= size) continue;
        this.occ[y * size + x] = 0;
        if (this.bids[y * size + x] === b.id) this.bids[y * size + x] = 0;
      }
    }
  }

  /** Settlers the town houses: only COMPLETE works house people — a
   *  house under construction is bones and concrete, not homes. */
  population(): number {
    return this.state.buildings.reduce((sum, b) => sum + (this.isComplete(b) ? ASSETS[b.kind].provides ?? 0 : 0), 0);
  }

  /** People currently employed by the town's COMPLETE works: church 8,
   *  market 12, yard 2, dock 2, car park 1, each boat 4. Never above
   *  population — placement refuses to over-employ. */
  employed(): number {
    return this.state.buildings.reduce((sum, b) => sum + (this.isComplete(b) ? ASSETS[b.kind].people ?? 0 : 0), 0);
  }

  /** A work under construction houses nobody and employs nobody yet —
   *  it completes once day placedDay + buildDays is reached. */
  private isComplete(b: Building): boolean {
    return this.state.day >= b.placedDay + ASSETS[b.kind].buildDays;
  }

  /** Jobs already claimed, including works still under construction —
   *  a rising church reserves its eight jobs on the day it is placed,
   *  so the town can never drift into over-employment at completion. */
  private committed(): number {
    return this.state.buildings.reduce((sum, b) => sum + (ASSETS[b.kind].people ?? 0), 0);
  }

  /** Road squares between two buildings' road strips — a breadth-first
   *  walk over ROAD tiles only (a tile bitmap, not the object list).
   *  Falls back to the straight Chebyshev distance when the network
   *  does not connect them. Boats travel to their dock. */
  private roadDistance(a: Building, b: Building): number {
    const size = WORLD_SIZE;
    const start = this.roadStripTiles(a).filter(([x, y]) =>
      x >= 0 && y >= 0 && x < size && y < size && this.terrain.tiles[y * size + x] === TILE.ROAD);
    if (!start.length) return this.chebyshev(a, b);
    const goals = new Set(this.roadStripTiles(b).map(([x, y]) => y * size + x));
    const seen = new Set<number>(start.map(([x, y]) => y * size + x));
    let frontier: Array<[number, number]> = start;
    let depth = 0;
    while (frontier.length && depth < 256) {
      const next: Array<[number, number]> = [];
      for (const [x, y] of frontier) {
        if (goals.has(y * size + x)) return depth; // the goal strip itself is road
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as Array<[number, number]>) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= size || ny >= size) continue;
          const idx = ny * size + nx;
          if (seen.has(idx)) continue;
          seen.add(idx);
          if (this.terrain.tiles[idx] !== TILE.ROAD) continue;
          next.push([nx, ny]);
        }
      }
      frontier = next;
      depth += 1;
    }
    return this.chebyshev(a, b);
  }

  private chebyshev(a: Building, b: Building): number {
    return Math.max(Math.abs(a.i - b.i), Math.abs(a.j - b.j));
  }

  /** Rebuild the settler ledger: every housed settler gets a job (works
   *  in placement order, jobs filled first-come) and a commute measured
   *  in road squares. Called whenever the town changes. */
  private recomputePeople(): void {
    const people: PersonLedger[] = [];
    const homes = this.state.buildings
      .filter((b) => this.isComplete(b) && (ASSETS[b.kind].provides ?? 0) > 0)
      .sort((x, y) => x.id - y.id);
    const jobs = this.state.buildings
      .filter((b) => this.isComplete(b) && (ASSETS[b.kind].people ?? 0) > 0)
      .sort((x, y) => x.id - y.id);
    const vacant = new Map<number, number>(homes.map((h) => [h.id, ASSETS[h.kind].provides ?? 0]));
    for (const job of jobs) {
      const workplace = job.kind === "fishboat"
        ? this.state.buildings.find((d) => d.id === job.dockId) ?? job
        : job;
      for (let k = 0; k < (ASSETS[job.kind].people ?? 0); k++) {
        const home = homes.find((h) => (vacant.get(h.id) ?? 0) > 0);
        if (!home) break; // more jobs than homes — the rest stay unhoused
        vacant.set(home.id, (vacant.get(home.id) ?? 0) - 1);
        people.push({ home: home.id, job: job.id, commute: this.roadDistance(home, workplace) });
      }
    }
    this.state.people = people;
  }

  snapshot(): EconomySnapshot {
    this.recomputePeople();
    return {
      ...this.state,
      population: this.population(),
      employed: this.employed(),
      buildings: this.state.buildings.map((b) => ({
        ...b,
        complete: this.isComplete(b),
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
        const hit = this.bids[y * size + x];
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
    const lines: string[] = [a.label];
    if (!this.isComplete(b)) {
      lines.push(`building — ${b.placedDay + a.buildDays - this.state.day} day(s) left`);
    }
    lines.push(`upkeep ${a.upkeep} credits/day`);
    if (a.provides) {
      const residents = this.state.people.filter((p) => p.home === b.id).length;
      lines.push(`houses ${residents}/${a.provides} settlers`);
    }
    if (a.people) {
      const workers = this.state.people.filter((p) => p.job === b.id).length;
      lines.push(this.isComplete(b) ? `${workers}/${a.people} at work` : `${a.people} jobs when done`);
      if (this.isComplete(b)) {
        const commutes = this.state.people.filter((p) => p.job === b.id);
        const cost = commutes.reduce((sum, p) => sum + commuteCostOf(p.commute), 0);
        lines.push(`commutes ${cost} credits/day`);
      }
    }
    if (b.kind === "fishboat") lines.push(`lands ${a.catch} fish/day`);
    if (b.kind === "yard") {
      lines.push(`stores up to ${this.yardStores()} fish (town holds ${this.state.fish})`);
    }
    if (b.kind === "market") {
      if (!this.isComplete(b)) {
        lines.push(`sells ${a.sells} fish/day when done`);
      } else {
        const s = this.marketSupply().get(b.id);
        if (s?.dock && s.yard) {
          lines.push(`supplied — dock ${s.dockDist} squares, yard ${s.yardDist} squares`);
          lines.push(`sells up to ${a.sells} fish/day at ${FISH_PRICE} credits each`);
        } else {
          lines.push("UNSUPPLIED — no dock or no yard by road: no sales, only upkeep");
        }
      }
    }
    return lines.join("\n");
  }

  handle(rawText: string): GodResult {
    const text = normalize(rawText);
    if (!text) return this.say("Speak, and I shall answer. Ask `what can I build?` to begin.");

    // any new command abandons a placement that was waiting for a click
    this.state.pending = null;

    if (/(what|list).*(build|assets)|help|options/.test(text)) return this.catalogue();
    if (/random|surprise/.test(text) && /(town|settlement|build|found|start|create|make)/.test(text))
      return this.randomCity();
    if (/(build|construct|place|erect|raise|found|create|make).*(town ?hall|city ?hall)|\bfound\b.*\btown\b/.test(text))
      return this.beginFound(text);
    if (/(how much|cost|price|quote)/.test(text)) return this.quoteFromText(text);
    if (/^(build|confirm|yes|do it|approved?)[.!?]*$/.test(text))
      return this.say("Name the thing and it rises — `build a house`, or `build a random town`. Ask `how much for …` first if you like.");
    if (/(build|construct|place|erect|raise)/.test(text)) return this.buildFromText(text);
    if (/(advance|next day|new day|run day|end day)/.test(text)) return this.advanceDay();
    if (/(status|report|ledger|how.*(town|economy)|population)/.test(text)) return this.status();
    return this.say(
      "I am the Artificial God of this coast. I quote, I build, I keep the ledger. Try `build town hall`, then click a spot on the map."
    );
  }

  // --- intents -------------------------------------------------------------

  /** Founding starts a placement: the player picks the ground with the
   *  mouse, and `foundAt` raises the hall there. */
  private beginFound(text: string): GodResult {
    if (this.state.founded)
      return this.say(`The Town Hall already stands. Its ledger holds ${fmt(this.state.credits)} credits. Build upon it.`);
    if (this.state.credits < FOUNDING_COST)
      return this.say(
        `Raising the Town Hall costs **${fmt(FOUNDING_COST)} credits**; the treasury holds only ${fmt(this.state.credits)}. The settlers must earn more — \`advance day\`.`
      );
    const rot = facingRot(text);
    const coords = text.match(/at\s+(\d+)\s*[, ]\s*(\d+)/);
    if (coords) return this.foundAtCoords(rot, Number(coords[1]), Number(coords[2]));
    this.state.pending = { kind: "found", rot, cost: FOUNDING_COST };
    return this.say(
      `Point at the ground for the Town Hall, facing **${facingName(rot)}**. The bright 48×48 plot follows your view — hover to preview the footprint, then click to found the town for **${fmt(FOUNDING_COST)} credits**.`,
      { select: { kind: "town_hall", rot } }
    );
  }

  /** Founding at exact plot coordinates: the town rises on the default
   *  window at the world's origin (there is no camera to pin the plot
   *  to before the hall stands). */
  private foundAtCoords(rot: number, a: number, b: number): GodResult {
    const size = WORLD_SIZE;
    if (a < 1 || b < 1 || a > size || b > size)
      return this.say(`The plot is ${size}×${size}. Coordinates run 1 to ${size}, with 1,1 at the north-east corner — try \`build town hall at 5,5\`.`);
    const [rw, rh] = rotatedFootprint("town_hall", rot);
    const originI = 0;
    const originJ = 0;
    const i = size - a - rw + 1;
    const j = b - 1;
    if (i < 0 || j < 0 || i + rw > size || j + rh > size)
      return this.say("The Town Hall with its footprint does not fit at that corner. Choose a spot a little further in.");
    const terrain = generateTerrain(this.state.seed, originI, originJ);
    for (let y = j; y < j + rh; y++) {
      for (let x = i; x < i + rw; x++) {
        if (!isBuildable(terrain, x, y))
          return this.say("The Town Hall cannot rise on water. Choose dry ground.");
      }
    }
    this.state.credits -= FOUNDING_COST;
    this.state.founded = true;
    this.terrain = terrain;
    this.state.originI = terrain.originI;
    this.state.originJ = terrain.originJ;
    // a fresh window: the vertex heightmap restarts procedural here
    this.resetVertexHeights();
    const hall: Building = { id: this.state.nextId++, kind: "town_hall", i, j, rot, placedDay: this.state.day };
    this.state.buildings.push(hall);
    this.stampFootprint(hall);
    this.layPlaza(hall);
    this.layRoad(hall);
    return this.say(
      `So it is written. The town is founded at ${a},${b} — the ${describeSpot({ i, j }, terrain)}: a Town Hall stands facing ${facingName(rot)}. **${fmt(FOUNDING_COST)} credits** spent, ${fmt(this.state.credits)} remain. Houses will bring settlers; boats will bring fish; the market will turn fish into credits. Advance the days and make this town profitable.`,
      { placed: hall, tilesChanged: true, creditsChanged: true }
    );
  }

  /** The player picked a spot on the map (a founding or a building that
   *  is awaiting its ground). */
  placeAt(originI: number, originJ: number, i: number, j: number): GodResult {
    const pending = this.state.pending;
    if (!pending)
      return this.say("Nothing awaits its ground. Say `build town hall` or `build a house` and choose a spot.");
    if (pending.kind === "found") return this.foundCity(originI, originJ, i, j, pending);
    return this.placeClicked(ASSETS[pending.asset!], pending, i, j);
  }

  /** Place the Town Hall on the picked local tile of the claim window. */
  private foundCity(
    originI: number, originJ: number, i: number, j: number, pending: PendingProposal & { kind: "found" }
  ): GodResult {
    const rot = pending.rot;
    const [rw, rh] = rotatedFootprint("town_hall", rot);
    if (i < 0 || j < 0 || i + rw > WORLD_SIZE || j + rh > WORLD_SIZE)
      return this.say("The Town Hall must stand wholly inside the bright plot. Point again.");

    const terrain = generateTerrain(this.state.seed, originI, originJ);
    for (let y = j; y < j + rh; y++) {
      for (let x = i; x < i + rw; x++) {
        if (!isBuildable(terrain, x, y)) {
          return this.say("The Town Hall cannot rise on water. Point at dry ground.");
        }
      }
    }

    this.state.credits -= FOUNDING_COST;
    this.state.pending = null;
    this.state.founded = true;
    this.terrain = terrain;
    this.state.originI = terrain.originI;
    this.state.originJ = terrain.originJ;
    // a fresh window: the vertex heightmap restarts procedural here
    this.resetVertexHeights();
    const hall: Building = this.newBuilding("town_hall", i, j, rot);
    this.state.buildings.push(hall);
    this.stampFootprint(hall);
    this.layPlaza(hall);
    this.layRoad(hall);
    return this.say(
      `So it is written. The town is founded at the ${describeSpot({ i, j }, terrain)}: a Town Hall stands facing ${facingName(rot)}, and a plaza of pale concrete surrounds it. **${fmt(FOUNDING_COST)} credits** spent, ${fmt(this.state.credits)} remain. Houses will bring settlers; boats will bring fish; the market will turn fish into credits. Advance the days and make this town profitable.`,
      { placed: hall, tilesChanged: true, creditsChanged: true }
    );
  }

  /** Build by pointing. Two forms:
   *  - `build a house at 5,3` — exact spot on the 48×48 plot. Coordinates
   *    are 1-based with (1,1) at the plot's NORTH-EAST corner: the first
   *    number counts tiles westward from the east edge, the second
   *    southward from the north edge; the building's north-east footprint
   *    corner sits on the named tile.
   *  - `build a house` — the player clicks the ground (like founding).
   *  `build a house at the coast` (words, no digits) keeps the legacy
   *  auto-find. Cost and prerequisites are checked before pointing. */
  private buildFromText(text: string): GodResult {
    const asset = this.findAsset(text);
    if (!asset)
      return this.say(
        `Name the thing you want raised. I can raise: ${Object.values(ASSETS).map((a) => a.label).join(", ")}.`
      );
    if (!this.state.founded)
      return this.say(
        `No town exists yet for a ${asset.label} to belong to. Raise the Town Hall first — \`build town hall\`, then click a spot.`,
        { }
      );
    const reason = this.blockedReason(asset);
    if (reason) return this.say(reason);
    if (this.state.credits < asset.cost)
      return this.say(
        `A ${asset.label} costs **${fmt(asset.cost)} credits**; the treasury holds only ${fmt(this.state.credits)}. The settlers must earn more — \`advance day\`.`
      );
    // an explicit "facing north/east/…" is honoured; otherwise the front
    // turns towards the nearest road
    const rot = /\bfacing\b/.test(text) ? facingRot(text) : -1;

    const coords = text.match(/at\s+(\d+)\s*[, ]\s*(\d+)/);
    if (coords) return this.placeAtCoords(asset, rot, Number(coords[1]), Number(coords[2]));
    if (/\bat\b/.test(text)) return this.placeAuto(asset, rot < 0 ? 0 : rot, text);

    this.state.pending = { kind: "place", rot, cost: asset.cost, asset: asset.kind };
    return this.say(
      `Point at the ground for the **${asset.label}**${rot >= 0 ? `, facing ${facingName(rot)}` : " — it will face the nearest road"}: hover to preview the footprint, then click to raise it for **${fmt(asset.cost)} credits**. For an exact spot, \`build ${asset.label.toLowerCase()} at 5,5\` (1,1 is the plot's north-east corner).`,
      { select: { kind: asset.kind, rot: rot < 0 ? 0 : rot, autoFacing: rot < 0 } }
    );
  }

  /** Exact-coordinate placement (see buildFromText for the scheme). */
  private placeAtCoords(asset: AssetSpec, rotRequest: number, a: number, b: number): GodResult {
    const size = WORLD_SIZE;
    if (!Number.isFinite(a) || !Number.isFinite(b) || a < 1 || b < 1 || a > size || b > size)
      return this.say(`The plot is ${size}×${size}. Coordinates run 1 to ${size}, with 1,1 at the north-east corner — try \`build ${asset.label.toLowerCase()} at 5,5\`.`);
    const anchorFor = (rot: number): { i: number; j: number } => {
      const [rw] = rotatedFootprint(asset.kind, rot);
      return { i: size - a - rw + 1, j: b - 1 };
    };
    const rot = rotRequest >= 0 ? rotRequest : this.chooseFacing(asset.kind, anchorFor);
    const spot = { ...anchorFor(rot), rot };
    const invalid = this.spotInvalid(asset, spot);
    if (invalid) return this.say(invalid);
    this.state.credits -= asset.cost;
    const building: Building = this.newBuilding(asset.kind, spot.i, spot.j, rot);
    this.state.buildings.push(building);
      this.stampFootprint(building);
    this.layPlaza(building);
    this.layRoad(building);
    return this.say(
      `The **${asset.label}** rises at ${a},${b} — the ${describeSpot(spot, this.terrain)}. ${fmt(asset.cost)} credits spent; ${fmt(this.state.credits)} remain in the treasury. It will stand complete in ${asset.buildDays} day(s).`,
      { placed: building, tilesChanged: true, creditsChanged: true }
    );
  }

  /** Legacy auto-find: flavour locations like "at the east coast". */
  private placeAuto(asset: AssetSpec, rot: number, text: string): GodResult {
    const spot = this.findSpot(text, {
      preferWater: asset.needsWater,
      preferEast: /east/.test(text),
      kind: asset.kind,
      onWater: asset.kind === "fishboat",
    });
    if (asset.needsWater && !spot)
      return this.say(asset.kind === "fishboat"
        ? "There is no open water left for the boat to float in."
        : `The ${asset.label} demands water within reach, and I find none free. Free the shoreline first.`);
    if (!spot) return this.say(`There is no free ground left for a ${asset.label}. The town is full.`);
    const invalid = this.spotInvalid(asset, spot);
    if (invalid) return this.say(invalid);
    this.state.credits -= asset.cost;
    const building: Building = this.newBuilding(asset.kind, spot.i, spot.j, spot.rot);
    this.state.buildings.push(building);
      this.stampFootprint(building);
    this.layPlaza(building);
    this.layRoad(building);
    return this.say(
      `The **${asset.label}** rises at the ${describeSpot(spot, this.terrain)}. ${fmt(asset.cost)} credits spent; ${fmt(this.state.credits)} remain in the treasury. It will stand complete in ${asset.buildDays} day(s).`,
      { placed: building, tilesChanged: true, creditsChanged: true }
    );
  }

  /** The clicked spot for a building that awaits its ground. An invalid
   *  click keeps the pending alive so the player may point again. */
  private placeClicked(asset: AssetSpec, pending: PendingProposal & { kind: "place" }, i: number, j: number): GodResult {
    const rot = pending.rot >= 0 ? pending.rot : this.chooseFacing(asset.kind, () => ({ i, j }));
    const spot = { i, j, rot };
    const invalid = this.spotInvalid(asset, spot);
    if (invalid) return this.say(`${invalid} Point again — the ground is still yours to choose.`);
    this.state.credits -= pending.cost;
    this.state.pending = null;
    const building: Building = this.newBuilding(asset.kind, i, j, rot);
    this.state.buildings.push(building);
      this.stampFootprint(building);
    this.layPlaza(building);
    this.layRoad(building);
    return this.say(
      `The **${asset.label}** rises at the ${describeSpot(spot, this.terrain)}. ${fmt(asset.cost)} credits spent; ${fmt(this.state.credits)} remain in the treasury. It will stand complete in ${asset.buildDays} day(s).`,
      { placed: building, tilesChanged: true, creditsChanged: true }
    );
  }

  /** Why a building cannot stand at this local spot — null if it can.
   *  Checks the footprint AND its front plaza: in bounds, dry, free of
   *  buildings/plazas/roads, with water within reach where the asset
   *  needs it. Boats must float wholly on free water. */
  private spotInvalid(asset: AssetSpec, spot: { i: number; j: number; rot: number }): string | null {
    const onWater = asset.kind === "fishboat";
    const size = this.terrain.size;
    const [rw, rh] = rotatedFootprint(asset.kind, spot.rot);

    const tiles: Array<[number, number]> = [];
    for (let y = spot.j; y < spot.j + rh; y++) {
      for (let x = spot.i; x < spot.i + rw; x++) tiles.push([x, y]);
    }
    if (!onWater) {
      const [fx, fy] = frontOffset(spot.rot);
      const across = fx !== 0 ? rh : rw;
      for (let a = 0; a < across; a++) {
        tiles.push([
          fx > 0 ? spot.i + rw : fx < 0 ? spot.i - 1 : spot.i + a,
          fy > 0 ? spot.j + rh : fy < 0 ? spot.j - 1 : spot.j + a,
        ]);
      }
    }

    let waterNear = false;
    for (const [x, y] of tiles) {
      if (x < 0 || y < 0 || x >= size || y >= size)
        return `That spot does not fit inside the bright ${size}×${size} plot with its plaza. Choose another.`;
      const idx = y * size + x;
      const t = this.terrain.tiles[idx];
      if (onWater) {
        if (this.occ[idx] === 1 || t !== TILE.WATER)
          return "The boat needs free open water under every tile of it. Point at the sea.";
      } else if (this.occ[idx] === 1 || this.plazaBits[idx] === 1 || t === TILE.ROAD || !isBuildable(this.terrain, x, y)) {
        return "That ground is taken — a building, a plaza or a road stands there, or it is water.";
      }
      if (
        isWater(this.terrain, x - 1, y) || isWater(this.terrain, x + 1, y) ||
        isWater(this.terrain, x, y - 1) || isWater(this.terrain, x, y + 1)
      ) waterNear = true;
    }
    if (asset.needsWater && !onWater && !waterNear)
      return `The ${asset.label} demands water within reach, and none touches that spot.`;
    if (asset.kind === "dock") {
      // the road side must be dry — the road may never run into the water
      for (const [x, y] of this.roadStripTiles({ kind: asset.kind, i: spot.i, j: spot.j, rot: spot.rot })) {
        if (x < 0 || y < 0 || x >= size || y >= size || this.terrain.tiles[y * size + x] === TILE.WATER)
          return "The dock's road side must stand on dry land — it will face away from the water.";
      }
    }
    if (onWater) {
      // a boat moors on a dock's water body, within 5 tiles, berths free
      if (!this.servingDock(spot.i, spot.j))
        return "No dock serves this water — boats moor within 5 tiles of a dock on the same water, 4 boats to a dock.";
    }
    return null;
  }

  private quoteFromText(text: string): GodResult {
    const asset = this.findAsset(text);
    if (!asset) return this.catalogue();
    const missing = asset.requires.filter((r) => !this.has(r)).map((r) => ASSETS[r].label);
    const prereq = missing.length ? ` It requires ${missing.join(" and ")} first.` : "";
    return this.say(
      `A **${asset.label}** costs **${fmt(asset.cost)} credits**, with ${asset.upkeep} credits/day upkeep and ${asset.buildDays} day(s) to raise.${prereq} Treasury: ${fmt(this.state.credits)}.`
    );
  }

  private randomCity(): GodResult {
    if (this.state.pending) this.state.pending = null;
    const lines: string[] = [];
    let spent = 0;
    let placedAnything = false;
    const effects: GodResult["effects"] = { tilesChanged: false, creditsChanged: true, placed: undefined };

    // the founding stone, unless the town already stands
    if (!this.state.founded) {
      if (this.state.credits < FOUNDING_COST)
        return this.say(`Even a random founding needs **${fmt(FOUNDING_COST)} credits**, and the treasury holds ${fmt(this.state.credits)}.`);
      const dirs = ["at the east coast", "at the west shore", "on the northern coast", "by the southern water"];
      const where = dirs[Math.floor(hashableJitter(this.state.seed, this.state.day) * dirs.length)];
      let spot = this.findSpot(where, { preferWater: true, preferEast: /east/.test(where), kind: "town_hall" });
      // with large terrain features the starting window may hold no shore
      // at all — fall back to any dry ground rather than founding nothing
      if (!spot) spot = this.findSpot("", { preferWater: false, preferEast: false, kind: "town_hall" });
      if (!spot) return this.say("I scanned the whole coast and found no dry ground for even a random founding.");
      this.state.credits -= FOUNDING_COST;
      spent += FOUNDING_COST;
      this.state.founded = true;
      const hall: Building = this.newBuilding("town_hall", spot.i, spot.j, spot.rot);
      this.state.buildings.push(hall);
    this.stampFootprint(hall);
      this.layPlaza(hall);
      this.layRoad(hall);
      effects.tilesChanged = true;
      lines.push(`a **Town Hall** rose ${where}`);
    }

    // one of EVERY work, in a seed-shuffled order, placed straight away
    const order = (Object.keys(ASSETS) as BuildingKind[])
      .filter((k) => k !== "town_hall")
      .map((k, n) => ({ k, h: hashableJitter(this.state.seed + n * 7919, this.state.day + 1) }))
      .sort((a, b) => a.h - b.h)
      .map((e) => e.k);
    for (const kind of order) {
      const asset = ASSETS[kind];
      if (this.blockedReason(asset)) continue;
      if (this.state.credits < asset.cost) continue;
      const where = asset.needsWater ? "at the water's edge" : "";
      const spot = this.findSpot(where, {
        preferWater: asset.needsWater,
        preferEast: false,
        kind,
        onWater: kind === "fishboat",
      });
      if (!spot) continue;
      if (this.spotInvalid(asset, spot)) continue;
      this.state.credits -= asset.cost;
      spent += asset.cost;
      const building: Building = this.newBuilding(kind, spot.i, spot.j, spot.rot);
      this.state.buildings.push(building);
      this.stampFootprint(building);
      this.layPlaza(building);
      this.layRoad(building);
      effects.tilesChanged = true;
      effects.placed = building;
      lines.push(`a **${asset.label}**`);
    }

    if (!lines.length)
      return this.say("The random founding found no room and no coin — nothing was raised. Advance the days and try again.");

    lines.push(`**${fmt(spent)} credits** spent in all, ${fmt(this.state.credits)} remain in the treasury.`);
    const rising = this.state.buildings.filter((b) => !this.isComplete(b)).length;
    return this.say(
      `So it is written — a town raised in one breath: ${lines.slice(0, -1).join(", ")}. ${lines[lines.length - 1]} ` +
      (rising ? `The works are rising — ${rising} site(s) stand under construction, and nothing employing can be hired until the Town Hall stands. ` : "") +
      `\`advance day\` and watch the ledger move.`,
      effects
    );
  }

  /** Which markets are supplied: each complete market (in placement
   *  order) claims the nearest complete dock and the nearest complete
   *  yard by road distance — each dock and yard serves one market only.
   *  A market without either connection has no sales, only upkeep. */
  private marketSupply(): Map<number, MarketSupply> {
    const supply = new Map<number, MarketSupply>();
    const markets = this.state.buildings.filter((b) => b.kind === "market" && this.isComplete(b)).sort((x, y) => x.id - y.id);
    const docks = this.state.buildings.filter((b) => b.kind === "dock" && this.isComplete(b)).sort((x, y) => x.id - y.id);
    const yards = this.state.buildings.filter((b) => b.kind === "yard" && this.isComplete(b)).sort((x, y) => x.id - y.id);
    const usedDocks = new Set<number>();
    const usedYards = new Set<number>();
    for (const m of markets) {
      let dock: Building | null = null;
      let dockDist = Infinity;
      let yard: Building | null = null;
      let yardDist = Infinity;
      for (const d of docks) {
        if (usedDocks.has(d.id)) continue;
        const dist = this.roadDistance(m, d);
        if (dist < dockDist) { dockDist = dist; dock = d; }
      }
      for (const y of yards) {
        if (usedYards.has(y.id)) continue;
        const dist = this.roadDistance(m, y);
        if (dist < yardDist) { yardDist = dist; yard = y; }
      }
      if (dock) usedDocks.add(dock.id);
      if (yard) usedYards.add(yard.id);
      supply.set(m.id, { dock, yard, dockDist, yardDist });
    }
    return supply;
  }

  /** The day's settlement from the town's facts — the one arithmetic the
   *  reply, the status report and the simulation all quote. */
  private ledgerOf(supply: ReadonlyMap<number, MarketSupply>, roadSquares: number): Ledger {
    const lines: SupplyLine[] = [...supply.values()]
      .filter((s) => s.dock && s.yard)
      .map((s) => ({ dockDist: s.dockDist, yardDist: s.yardDist }));
    return settleDay({
      population: this.population(),
      people: this.state.people,
      roadSquares,
      supply: lines,
      fish: this.state.fish,
      upkeep: this.state.buildings.reduce((sum, b) => sum + ASSETS[b.kind].upkeep, 0),
      marketSells: ASSETS.market.sells ?? 0,
      stores: this.yardStores(),
    });
  }

  /** Road tiles laid across the plot, counted from the tile bitmap. */
  private roadSquares(): number {
    let squares = 0;
    for (let idx = 0; idx < WORLD_SIZE * WORLD_SIZE; idx++) {
      if (this.terrain.tiles[idx] === TILE.ROAD) squares += 1;
    }
    return squares;
  }

  /** Fish the complete yards can hold. */
  private yardStores(): number {
    return this.state.buildings.filter((b) => b.kind === "yard" && this.isComplete(b)).length
      * (ASSETS.yard.stores ?? 0);
  }

  private advanceDay(): GodResult {
    this.state.day += 1;

    // works that finished overnight
    const finished = this.state.buildings.filter((b) => b.placedDay + ASSETS[b.kind].buildDays === this.state.day);
    this.recomputePeople();
    const supply = this.marketSupply();
    const roads = this.roadSquares();

    // the catch: complete boats only
    const boats = this.state.buildings.filter((b) => b.kind === "fishboat" && this.isComplete(b));
    const caught = boats.length * (ASSETS.fishboat.catch ?? 0);
    this.state.fish += caught;

    // one settlement decides the fish kept, the credits earned, and the
    // exact net this reply quotes
    const ledger = this.ledgerOf(supply, roads);
    this.state.fish = ledger.fishAfter;
    this.state.credits += ledger.net;

    const supplied = [...supply.values()].filter((s) => s.dock && s.yard).length;
    const parts: string[] = [];
    if (finished.length) {
      parts.push(`Finished: ${finished.map((b) => `the ${ASSETS[b.kind].label}`).join(", ")}.`);
    }
    parts.push(boats.length ? `The boats landed ${caught} fish.` : "No boats sailed, so no fish were landed.");
    const unsuppliedWhy = [...supply.entries()]
      .filter(([, s]) => !s.dock || !s.yard)
      .map(([id, s]) => {
        const m = this.state.buildings.find((b) => b.id === id);
        const missing = !s.dock && !s.yard ? "no dock and no yard" : !s.dock ? "no dock" : "no yard";
        return m ? `the ${ASSETS[m.kind].label} lacks ${missing} by road` : "";
      })
      .filter(Boolean);
    if (unsuppliedWhy.length) {
      parts.push(`${unsuppliedWhy.join("; ")} — no sales there, only upkeep.`);
    }
    if (ledger.sold > 0) {
      parts.push(`The settlers bought ${ledger.sold} fish for ${fmt(ledger.revenue)} credits (demand ${ledger.demand}, the markets can sell ${ledger.capacity} a day).`);
    } else if (supplied === 0 && this.count("market") > 0) {
      parts.push(unsuppliedWhy.length ? `Nothing was sold: ${unsuppliedWhy.join("; ")}.` : "Nothing was sold.");
    } else if (this.count("market") > 0) {
      parts.push(`No buyers today — the settlers demand ${ledger.demand} fish a day.`);
    }
    if (ledger.fishAfter > 0 || ledger.rotted > 0) {
      parts.push(ledger.stored > 0
        ? `The yards store ${ledger.fishAfter} fish${ledger.rotted > 0 ? `; ${ledger.rotted} rotted for lack of space` : ""}.`
        : `${ledger.rotted > 0 ? `${ledger.rotted} fish rotted` : `${ledger.fishAfter} fish spoil`} — no yard stores the surplus.`);
    }
    parts.push(
      `Upkeep claimed ${fmt(ledger.upkeep)} credits. Transport claimed ${fmt(ledger.transport)} — ${ledger.roadCost} for ${roads} road squares, ${ledger.haulCost} for haulage and ${ledger.commuteCost} in commutes.`
    );
    return this.say(
      `**Day ${this.state.day}.** ${parts.join(" ")} Net ${ledger.net >= 0 ? "+" : ""}${fmt(ledger.net)} credits. Treasury: **${fmt(this.state.credits)}**. ${this.nextGoal()}`
    );
  }
  private status(): GodResult {
    const counts = Object.values(ASSETS)
      .map((a) => ({ a, n: this.count(a.kind) }))
      .filter((c) => c.n > 0);
    const inventory = counts.length
      ? counts.map((c) => `${c.n} ${c.a.label}${c.n > 1 ? "s" : ""}`).join(", ")
      : "nothing yet";
    this.recomputePeople();
    const supply = this.marketSupply();
    const roads = this.roadSquares();
    const ledger = this.ledgerOf(supply, roads);
    const unsupplied = [...supply.values()].filter((s) => !s.dock || !s.yard).length;
    return this.say(
      `**Day ${this.state.day}.** Treasury **${fmt(this.state.credits)}** credits. The town employs **${this.employed()} of ${this.population()} people**. ` +
      `The settlers demand ${ledger.demand} fish a day at ${FISH_PRICE} credits each; the markets can sell ${ledger.capacity} a day, and the yards hold ${this.state.fish} of ${this.yardStores()} fish. ` +
      `The roads run ${roads} squares (${fmt(ledger.roadCost)} credits a day), haulage ${fmt(ledger.haulCost)} and commutes ${fmt(ledger.commuteCost)} — transport ${fmt(ledger.transport)} credits a day.` +
      (unsupplied ? ` **${unsupplied} market(s) stand unsupplied** — no sales there.` : "") +
      ` The town holds: ${inventory}. ${this.nextGoal()}`
    );
  }

  private catalogue(): GodResult {
    const lines = Object.values(ASSETS)
      .map((a) => {
        const people = a.provides
          ? `Houses **${a.provides} people**`
          : a.people
            ? `Needs ${a.people} people${a.peoplePer ? `, one per ${a.peoplePer}` : ""}`
            : "";
        return `- **${a.label}** — ${fmt(a.cost)} credits, ${a.upkeep}/day upkeep.${people ? ` ${people}.` : ""} ${a.description}`;
      })
      .join("\n");
    return this.say(
      `These are the works I can raise:\n${lines}\n\nThe Town Hall itself costs ${fmt(FOUNDING_COST)} credits to found. Treasury: ${fmt(this.state.credits)}. ` +
      `The land's prices: ${DEMAND_DAYS === 1 ? "every settler buys a fish a day" : `every settler buys a fish every ${DEMAND_DAYS} days`} for ${FISH_PRICE} credits, and a supplied market sells up to ${ASSETS.market.sells} fish a day. ` +
      `Transport costs a credit per ${ROAD_SQUARES_PER_CREDIT} road squares, a credit per ${HAUL_SQUARES_PER_CREDIT} squares of haulage, and a credit per ${COMMUTE_SQUARES_PER_CREDIT} squares a worker walks beyond the first ${COMMUTE_FREE_SQUARES}.`
    );
  }

  // --- helpers -------------------------------------------------------------

  private nextGoal(): string {
    if (!this.has("town_hall")) return "Build the town hall first.";
    if (!this.has("house")) return "Build houses so settlers arrive.";
    if (!this.has("dock")) return "A dock would open the sea.";
    if (!this.has("fishboat")) return "A fishing boat would give the dock purpose.";
    if (!this.has("market")) return "A market would turn fish into credits.";
    return "Advance the days and watch the ledger grow.";
  }

  /** The water body a dock opens (flood fill from its shore), as tile ids. */
  private dockWaterBody(dock: Building): Set<number> {
    const size = WORLD_SIZE;
    const [rw, rh] = rotatedFootprint(dock.kind, dock.rot);
    const seen = new Set<number>();
    const stack: Array<[number, number]> = [];
    for (let y = dock.j - 1; y <= dock.j + rh; y++) {
      for (let x = dock.i - 1; x <= dock.i + rw; x++) {
        if (x < 0 || y < 0 || x >= size || y >= size) continue;
        if (x >= dock.i && x < dock.i + rw && y >= dock.j && y < dock.j + rh) continue;
        if (this.terrain.tiles[y * size + x] !== TILE.WATER) continue;
        const idx = y * size + x;
        if (!seen.has(idx)) {
          seen.add(idx);
          stack.push([x, y]);
        }
      }
    }
    while (stack.length) {
      const [x, y] = stack.pop()!;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as Array<[number, number]>) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= size || ny >= size) continue;
        const idx = ny * size + nx;
        if (seen.has(idx) || this.terrain.tiles[idx] !== TILE.WATER) continue;
        seen.add(idx);
        stack.push([nx, ny]);
      }
    }
    return seen;
  }

  /** The dock that would berth a boat at this tile: on the same water
   *  body, within 5 tiles, and with a free berth (max 4 boats each). */
  private servingDock(x: number, y: number): Building | null {
    const size = WORLD_SIZE;
    let best: Building | null = null;
    let bestDist = Infinity;
    for (const dock of this.state.buildings) {
      if (dock.kind !== "dock") continue;
      const berthed = this.state.buildings.filter((b) => b.kind === "fishboat" && b.dockId === dock.id).length;
      if (berthed >= 4) continue;
      const body = this.dockWaterBody(dock);
      if (!body.has(y * size + x)) continue;
      const [rw, rh] = rotatedFootprint(dock.kind, dock.rot);
      let dist = Infinity;
      for (let dy = 0; dy < rh; dy++)
        for (let dx = 0; dx < rw; dx++)
          dist = Math.min(dist, Math.max(Math.abs(x - (dock.i + dx)), Math.abs(y - (dock.j + dy))));
      if (dist > 5 || dist >= bestDist) continue;
      bestDist = dist;
      best = dock;
    }
    return best;
  }

  /** A new building; boats remember the dock they berth at. */
  private newBuilding(kind: BuildingKind, i: number, j: number, rot: number): Building {
    const b: Building = { id: this.state.nextId++, kind, i, j, rot, placedDay: this.state.day };
    if (kind === "fishboat") {
      const dock = this.servingDock(i, j);
      if (dock) b.dockId = dock.id;
    }
    return b;
  }

  /** The agent bridge can't click the map: resolve a waiting placement
   *  the deterministic way — find the best free spot and build there,
   *  under exactly the same rules. Returns null when nothing pends. */
  autoPlacePending(): GodResult | null {
    const pending = this.state.pending;
    if (!pending) return null;
    if (pending.kind === "found") {
      // prefer the shore, but any dry ground will do
      const spot =
        this.findSpot("at the water's edge", { preferWater: true, preferEast: false, kind: "town_hall" }) ??
        this.findSpot("", { preferWater: false, preferEast: false, kind: "town_hall" });
      if (!spot) {
        this.state.pending = null;
        return this.say("No dry ground remains for a founding.");
      }
      // the agent doesn't mind a facing — use the one that fits the spot
      return this.foundCity(this.terrain.originI, this.terrain.originJ, spot.i, spot.j, { ...pending, rot: spot.rot });
    }
    const asset = ASSETS[pending.asset];
    const spot = this.findSpot(asset.needsWater ? "at the water's edge" : "", {
      preferWater: asset.needsWater,
      preferEast: false,
      kind: asset.kind,
      onWater: asset.kind === "fishboat",
    });
    this.state.pending = null;
    if (!spot) return this.say(`No free ground left for a ${asset.label}.`);
    const invalid = this.spotInvalid(asset, spot);
    if (invalid) return this.say(invalid);
    this.state.credits -= pending.cost;
    const building: Building = this.newBuilding(asset.kind, spot.i, spot.j, spot.rot);
    this.state.buildings.push(building);
      this.stampFootprint(building);
    this.layPlaza(building);
    this.layRoad(building);
    return this.say(
      `The **${asset.label}** rises at the ${describeSpot(spot, this.terrain)}. ${fmt(asset.cost)} credits spent; ${fmt(this.state.credits)} remain in the treasury. It will stand complete in ${asset.buildDays} day(s).`,
      { placed: building, tilesChanged: true, creditsChanged: true }
    );
  }

  /** Prerequisites, people and per-population caps for an asset. */  private blockedReason(asset: AssetSpec): string | null {
    const missing = asset.requires.filter((r) => !this.has(r)).map((r) => ASSETS[r].label);
    if (missing.length) return `${asset.label} requires ${missing.join(" and ")} first.`;
    const need = asset.people ?? 0;
    const people = this.population();
    const working = this.committed();
    if (need > 0 && working + need > people)
      return `The ${asset.label} employs **${need} people**, but only ${people - working} of the town's ${people} are free (${working} already working or reserved). Build houses — each houses 8.`;
    const per = asset.peoplePer ?? 0;
    if (per > 0) {
      // the requirement gates the FIRST one; every further one needs
      // `per` more people ("max 1 per 120 people" = the 2nd market at
      // 132 with a 12-people requirement, not at 120)
      const allowed = 1 + Math.floor(Math.max(0, people - need) / per);
      const have = this.count(asset.kind);
      if (have >= allowed) {
        const next = need + allowed * per;
        return `The town of ${people} can support **${allowed} ${asset.label}${allowed === 1 ? "" : "s"}** — the next one at ${next} people. It already holds ${have}. Grow the town first.`;
      }
    }
    return null;
  }

  private has(kind: BuildingKind): boolean {
    return this.count(kind) > 0;
  }

  private count(kind: BuildingKind): number {
    return this.state.buildings.filter((b) => b.kind === kind).length;
  }

  /** Concrete UNDER the building and a plaza IN FRONT of it (the
   *  canonical front is the +Y edge; rot turns it exactly like the
   *  GPU's rot2() quarter-turns turn the template). Boats float — no
   *  concrete at all. */
  /** The patch heightmap per VERTEX (49×49): terrainHeightMap cut by the
   *  vertex law — each building/concrete square overwrites its four
   *  corners with the terrace height, each road square with its level.
   *  THE clientheightmap data (the client also uses these heights to
   *  seat buildings). Rebuilt from the ledger by replay, so a rebuilt
   *  God and the live one agree square for square. */
  patchVertexHeights(): Float32Array {
    return this.vheights;
  }

  /** min of a square's four corner vertices (its height by law). */
  private vMinSquare(x: number, y: number): number {
    const V = WORLD_SIZE + 1;
    let z = Infinity;
    for (let dy = 0; dy < 2; dy++) {
      for (let dx = 0; dx < 2; dx++) {
        const vx = x + dx;
        const vy = y + dy;
        if (vx < 0 || vy < 0 || vx > WORLD_SIZE || vy > WORLD_SIZE) continue;
        z = Math.min(z, this.vheights[vy * V + vx]);
      }
    }
    return z;
  }

  /** Overwrite a square's four corner vertices with z. */
  private vOverwriteSquare(x: number, y: number, z: number): void {
    const V = WORLD_SIZE + 1;
    for (let dy = 0; dy < 2; dy++) {
      for (let dx = 0; dx < 2; dx++) {
        const vx = x + dx;
        const vy = y + dy;
        if (vx < 0 || vy < 0 || vx > WORLD_SIZE || vy > WORLD_SIZE) continue;
        this.vheights[vy * V + vx] = z;
      }
    }
  }

  private vOverwriteSquares(squares: Array<[number, number]>, z: number): void {
    for (const [x, y] of squares) this.vOverwriteSquare(x, y, z);
  }

  /** Fresh procedural 49×49 vertex heights for the current window. */
  private resetVertexHeights(): void {
    this.vheights = patchHeights(this.state.seed, this.terrain.originI, this.terrain.originJ);
  }

  /** Replay every placement's vertex overwrites from the ledger — the
   *  same law layPlaza/layRoad apply live, in placement order (buildings
   *  by id, then the road squares row-major). */
  private replayVertexHeights(): void {
    for (const b of this.state.buildings) {
      if (b.kind === "fishboat") continue;
      const [rw, rh] = rotatedFootprint(b.kind, b.rot);
      const squares: Array<[number, number]> = [];
      for (let y = b.j; y < b.j + rh; y++) {
        for (let x = b.i; x < b.i + rw; x++) squares.push([x, y]);
      }
      for (const [x, y] of this.frontPlazaTiles(b)) squares.push([x, y]);
      // the base is the min over the footprint's vertices, as live
      let base = Infinity;
      for (let y = b.j; y < b.j + rh; y++) {
        for (let x = b.i; x < b.i + rw; x++) base = Math.min(base, this.vMinSquare(x, y));
      }
      base = Math.min(1, Math.max(0, base));
      this.vOverwriteSquares(squares, base);
    }
    const size = WORLD_SIZE;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        if (this.terrain.tiles[y * size + x] !== TILE.ROAD) continue;
        const z = this.vMinSquare(x, y);
        if (!Number.isFinite(z)) continue;
        this.vOverwriteSquare(x, y, z);
      }
    }
  }

  private layPlaza(building: Building): void {
    if (building.kind === "fishboat") return;
    const [rw, rh] = rotatedFootprint(building.kind, building.rot);
    const [fx, fy] = frontOffset(building.rot);
    const size = WORLD_SIZE;
    const inBounds = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < size && y < size;
    const local = (x: number, y: number): number => y * size + x;

    const footprint: Array<[number, number]> = [];
    for (let y = building.j; y < building.j + rh; y++) {
      for (let x = building.i; x < building.i + rw; x++) footprint.push([x, y]);
    }
    const plaza = this.frontPlazaTiles(building);
    const own = new Set<number>(footprint.map(([x, y]) => local(x, y)));

    // the terrace sits at the LOWEST height of the terrain fragment
    let base = Infinity;
    for (const [x, y] of footprint) base = Math.min(base, this.terrain.heights[local(x, y)]);
    base = Math.min(1, Math.max(0, base));

    // the vertex law: the building's squares overwrite their four corner
    // vertices with the terrace height (a square's height is the min of
    // its four vertices; shared corners propagate to the neighbours)
    this.vOverwriteSquares(footprint, base);
    this.vOverwriteSquares(plaza, base);

    // heightmap cuts in GLOBAL coords: the footprint and the plaza strip
    const oI = this.terrain.originI;
    const oJ = this.terrain.originJ;
    this.state.flats.push({ x: oI + building.i, y: oJ + building.j, w: rw, d: rh, z: base, layer: "building" });
    if (fx !== 0) {
      this.state.flats.push({
        x: oI + (fx > 0 ? building.i + rw : building.i - 1),
        y: oJ + building.j, w: 1, d: rh, z: base, layer: "building",
      });
    } else {
      this.state.flats.push({
        x: oI + building.i,
        y: oJ + (fy > 0 ? building.j + rh : building.j - 1), w: rw, d: 1, z: base, layer: "building",
      });
    }

    // the window remembers the clamped elevations too
    for (const [x, y] of [...footprint, ...plaza]) {
      if (!inBounds(x, y)) continue;
      const idx = local(x, y);
      this.terrain.heights[idx] = Math.min(this.terrain.heights[idx], base);
    }

    const pave = (x: number, y: number): void => {
      if (!inBounds(x, y)) return;
      const idx = local(x, y);
      if (this.terrain.tiles[idx] === TILE.WATER) return;
      if (this.occ[idx] === 1 && !own.has(idx)) return; // another's footprint
      this.terrain.tiles[idx] = TILE.CONCRETE;
      if (!this.state.concrete.includes(idx)) this.state.concrete.push(idx);
    };
    for (const [x, y] of footprint) pave(x, y);
    for (const [x, y] of plaza) pave(x, y);

    // the plaza tiles are sacred ground — no road, no building crosses them
    for (const [x, y] of plaza) {
      if (!inBounds(x, y)) continue;
      const idx = local(x, y);
      if (this.plazaBits[idx] !== 1) {
        this.plazaBits[idx] = 1;
        this.state.plazas.push(idx);
      }
    }
  }

  /** A road strip IN FRONT of the building (just beyond the plaza),
   *  connected to the road network: if the strip already touches a
   *  road, done — otherwise a path is carved to the nearest road over
   *  open land, preferring grass over sand and rock, never water. */
  /** Which tiles laying this building's road would paint: the 1-deep
   *  front strip plus, when the strip doesn't already touch the road
   *  network, a connection path planned the FAST way — the closest
   *  road in a straight line, then axis-aligned L segments that split
   *  before any obstacle (and split again, depth-limited), preferring
   *  the shorter route. When no L route exists the planner falls back
   *  to a breadth-first walk that takes the long way around. Pure —
   *  the preview calls it with the candidate
   *  building pushed into the roster and its plaza tiles passed as
   *  `extraPlazas`. */
  private planRoad(building: Building, extraPlazas: number[] = []): Array<[number, number]> {
    if (building.kind === "fishboat") return [];
    // per-tile bitmaps + the candidate's own not-yet-laid plaza tiles —
    // no scan of the object lists
    const extra = new Set<number>(extraPlazas);
    const size = WORLD_SIZE;
    const canRoad = (x: number, y: number): boolean => {
      if (x < 0 || y < 0 || x >= size || y >= size) return false;
      const idx = y * size + x;
      return this.occ[idx] !== 1 && this.plazaBits[idx] !== 1 && !extra.has(idx)
        && this.terrain.tiles[idx] !== TILE.WATER;
    };

    const strip = this.roadStripTiles(building);

    // a tile that would complete a 2x2 block of road makes a car park —
    // refuse it (existing roads plus everything already planned count)
    const planned = new Set<number>();
    const makesWide = (x: number, y: number): boolean => {
      for (const [ox, oy] of [[-1, 0], [0, 0], [-1, -1], [0, -1]] as Array<[number, number]>) {
        let all = true;
        for (let dy = 0; dy < 2 && all; dy++) {
          for (let dx = 0; dx < 2 && all; dx++) {
            const qx = x + ox + dx;
            const qy = y + oy + dy;
            if (qx === x && qy === y) continue;
            if (qx < 0 || qy < 0 || qx >= size || qy >= size) { all = false; break; }
            const idx = qy * size + qx;
            if (this.terrain.tiles[idx] !== TILE.ROAD && !planned.has(idx)) all = false;
          }
        }
        if (all) return true;
      }
      return false;
    };
    const paintable = (x: number, y: number): boolean => !canRoad(x, y) || makesWide(x, y) ? false : true;
    const mark = (x: number, y: number): void => { planned.add(y * size + x); };

    const painted: Array<[number, number]> = [];
    for (const [x, y] of strip) {
      if (!paintable(x, y)) continue;
      mark(x, y);
      painted.push([x, y]);
    }
    if (!painted.length) return painted;

    // the network BEFORE this connection exists
    const roads: number[] = [];
    for (let idx = 0; idx < size * size; idx++) {
      if (this.terrain.tiles[idx] === TILE.ROAD) roads.push(idx);
    }
    if (!roads.length) return painted; // the first road ever

    // does the strip already touch the network?
    for (const [x, y] of painted) {
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]] as Array<[number, number]>) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= size || ny >= size) continue;
        if (this.terrain.tiles[ny * size + nx] === TILE.ROAD) return painted;
      }
    }

    // the closest road in a straight line (Manhattan), and the painted
    // strip tile to start from
    let bestD = Infinity;
    let tx = 0, ty = 0, sx = painted[0][0], sy = painted[0][1];
    for (const idx of roads) {
      const rx = idx % size;
      const ry = (idx / size) | 0;
      for (const [x, y] of painted) {
        const d = Math.abs(rx - x) + Math.abs(ry - y);
        if (d < bestD) {
          bestD = d;
          tx = rx;
          ty = ry;
          sx = x;
          sy = y;
        }
      }
    }
    if (bestD === 0) return painted;

    const path = this.connectRoad(sx, sy, tx, ty, paintable, planned, 6) ?? this.bfsRoad(sx, sy, paintable, planned);
    if (!path) return painted;
    for (const [x, y] of path) {
      if (planned.has(y * size + x)) continue;
      mark(x, y);
      painted.push([x, y]);
    }
    return painted;
  }

  /** Walk straight toward the target; when an obstacle blocks the way,
   *  split BEFORE it and try the two L detours, keeping the shorter.
   *  Reaching any road tile ends the connection. Pure. */
  private connectRoad(
    x1: number, y1: number, x2: number, y2: number,
    paintable: (x: number, y: number) => boolean,
    planned: Set<number>,
    depth: number
  ): Array<[number, number]> | null {
    if (depth < 0) return null;
    if (x1 === x2 && y1 === y2) return null;
    const size = WORLD_SIZE;
    if (x1 !== x2 && y1 !== y2) {
      // not aligned: try the two L routes and keep the shorter
      const a = this.connectRoadL(x1, y1, x1, y2, x2, y2, paintable, planned, depth);
      const b = this.connectRoadL(x1, y1, x2, y1, x2, y2, paintable, planned, depth);
      if (!a) return b;
      if (!b) return a;
      return a.length <= b.length ? a : b;
    }
    // aligned: walk the segment
    const dx = Math.sign(x2 - x1);
    const dy = Math.sign(y2 - y1);
    const tiles: Array<[number, number]> = [];
    let cx = x1;
    let cy = y1;
    for (;;) {
      cx += dx;
      cy += dy;
      if (cx < 0 || cy < 0 || cx >= size || cy >= size) return null;
      const idx = cy * size + cx;
      if (this.terrain.tiles[idx] === TILE.ROAD) return tiles; // reached the network
      if (!paintable(cx, cy)) {
        // split before the obstacle and detour around it
        if (depth === 0) return null;
        const px = cx - dx;
        const py = cy - dy;
        if (px === x1 && py === y1) return null; // no progress possible
        const a = this.connectRoadL(px, py, px, y2, x2, y2, paintable, planned, depth - 1);
        const b = this.connectRoadL(px, py, x2, py, x2, y2, paintable, planned, depth - 1);
        const best = !a ? b : !b ? a : a.length <= b.length ? a : b;
        return best ? [...tiles, ...best] : null;
      }
      tiles.push([cx, cy]);
      if (cx === x2 && cy === y2) return tiles;
    }
  }

  /** An L route: first aligned leg to the corner, then the second leg. */
  private connectRoadL(
    x1: number, y1: number, cx: number, cy: number, x2: number, y2: number,
    paintable: (x: number, y: number) => boolean,
    planned: Set<number>,
    depth: number
  ): Array<[number, number]> | null {
    if (depth < 0) return null;
    const first = this.connectRoad(x1, y1, cx, cy, paintable, planned, depth);
    if (!first) return null;
    const second = this.connectRoad(cx, cy, x2, y2, paintable, planned, depth);
    if (!second) return null;
    return [...first, ...second];
  }

  /** When the L-split finds no route — the obstacle wraps too far around
   *  for the depth budget — a plain breadth-first walk over paintable
   *  ground to the nearest road tile finds the long way around, however
   *  winding. Pure. */
  private bfsRoad(
    sx: number, sy: number,
    paintable: (x: number, y: number) => boolean,
    planned: Set<number>
  ): Array<[number, number]> | null {
    const size = WORLD_SIZE;
    const start = sy * size + sx;
    const prev = new Map<number, number>();
    const seen = new Set<number>([start]);
    let frontier = [start];
    let goal = -1;
    while (frontier.length && goal < 0) {
      const next: number[] = [];
      for (const cur of frontier) {
        const cx = cur % size;
        const cy = (cur / size) | 0;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as Array<[number, number]>) {
          const nx = cx + dx;
          const ny = cy + dy;
          if (nx < 0 || ny < 0 || nx >= size || ny >= size) continue;
          const idx = ny * size + nx;
          if (seen.has(idx)) continue;
          if (this.terrain.tiles[idx] === TILE.ROAD) {
            prev.set(idx, cur);
            goal = idx;
            break;
          }
          if (!paintable(nx, ny)) continue;
          seen.add(idx);
          prev.set(idx, cur);
          next.push(idx);
        }
        if (goal >= 0) break;
      }
      frontier = next;
    }
    if (goal < 0) return null;
    // reconstruct, excluding the start (already painted) and the goal
    // road tile itself (it is already road)
    const path: Array<[number, number]> = [];
    for (let cur = prev.get(goal)!; cur !== start; cur = prev.get(cur)!) {
      path.push([cur % size, (cur / size) | 0]);
    }
    path.reverse();
    return path;
  }

  private layRoad(building: Building): void {
    if (building.kind === "fishboat") return;
    const size = WORLD_SIZE;
    const oI = this.terrain.originI;
    const oJ = this.terrain.originJ;
    const cut = new Set<number>();
    for (const [x, y] of this.planRoad(building)) {      const idx = y * size + x;
      if (cut.has(idx)) continue;
      cut.add(idx);
      const wasRoad = this.terrain.tiles[idx] === TILE.ROAD;
      this.terrain.tiles[idx] = TILE.ROAD;

      // a road tile is LEVEL: cut it flat at its lowest corner, so it
      // never leans sideways; tile-to-tile the road may still climb
      // along its axis, and a junction tile is flat like every tile.
      // A tile touching a building's concrete is cut to the terrace's
      // level — road and building meet flush.
      let z = Infinity;
      for (let dy = 0; dy < 2; dy++) {
        for (let dx = 0; dx < 2; dx++) {
          const cx = x + dx;
          const cy = y + dy;
          if (cx < 0 || cy < 0 || cx >= size || cy >= size) continue;
          z = Math.min(z, this.terrain.heights[cy * size + cx]);
        }
      }
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as Array<[number, number]>) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= size || ny >= size) continue;
        const nIdx = ny * size + nx;
        if (this.terrain.tiles[nIdx] === TILE.CONCRETE)
          z = Math.min(z, this.terrain.heights[nIdx]);
      }
      if (!Number.isFinite(z)) continue;
      if (wasRoad) continue; // it already carries its flat cut
      if (this.state.flats.length >= FLATS_CAPACITY) continue;
      this.state.flats.push({ x: oI + x, y: oJ + y, w: 1, d: 1, z, layer: "road" });
      this.terrain.heights[idx] = Math.min(this.terrain.heights[idx], z);
      // the vertex law: the road square overwrites its four corners with
      // its level (shared corners carry it into the neighbours, so a road
      // meets a building's terrace flush automatically)
      this.vOverwriteSquare(x, y, z);
    }
  }

  /** The one-tile-deep road strip just beyond the front plaza — the
   *  same geometry layRoad paints and the placement preview shows. */
  private roadStripTiles(b: { i: number; j: number; kind: BuildingKind; rot: number }): Array<[number, number]> {
    const [rw, rh] = rotatedFootprint(b.kind, b.rot);
    const [fx, fy] = frontOffset(b.rot);
    const across = fx !== 0 ? rh : rw;
    const strip: Array<[number, number]> = [];
    for (let a = 0; a < across; a++) {
      strip.push([
        fx > 0 ? b.i + rw + 1 : fx < 0 ? b.i - 2 : b.i + a,
        fy > 0 ? b.j + rh + 1 : fy < 0 ? b.j - 2 : b.j + a,
      ]);
    }
    return strip;
  }

  /** Chebyshev distance from the nearest of these tiles to the nearest
   *  road tile (Infinity when the town has no roads yet). */
  private roadDist(tiles: Array<[number, number]>): number {
    const size = WORLD_SIZE;
    let best = Infinity;
    for (let idx = 0; idx < size * size; idx++) {
      if (this.terrain.tiles[idx] !== TILE.ROAD) continue;
      const rx = idx % size;
      const ry = (idx / size) | 0;
      for (const [x, y] of tiles) {
        const d = Math.max(Math.abs(rx - x), Math.abs(ry - y));
        if (d < best) best = d;
      }
    }
    return best;
  }

  /** The rot whose front faces the CLOSEST road in a straight line
   *  (Chebyshev); deterministic jitter breaks ties. Only rots whose
   *  footprint AND plaza fit at the anchor are considered. */
  private chooseFacing(
    kind: BuildingKind,
    anchorFor: (rot: number) => { i: number; j: number },
    fallback = 0
  ): number {
    if (kind === "fishboat") return fallback;
    let best = fallback;
    let bestScore = -Infinity;
    for (const rot of [0, 1, 2, 3]) {
      const { i, j } = anchorFor(rot);
      if (this.spotInvalid(ASSETS[kind], { i, j, rot })) continue;
      const plaza = this.frontPlazaTiles({ id: 0, kind, i, j, rot, placedDay: 0 });
      const score = -this.roadDist(plaza) + hashableJitter(i * 4 + rot, j) * 0.05;
      if (score > bestScore) {
        bestScore = score;
        best = rot;
      }
    }
    return best;
  }

  /** Deterministic facing decision for a spot — the same rule the click
   *  and coordinate placements use, exposed for the preview UI. */
  facingFor(kind: BuildingKind, i: number, j: number, fallback = 0): number {
    return this.chooseFacing(kind, () => ({ i, j }), fallback);
  }

  /** What a placement would claim: validity plus the plaza and road
   *  tiles it would take (empty for boats). Drives the preview colours. */
  previewPlacement(
    kind: BuildingKind,
    rot: number,
    i: number,
    j: number
  ): { ok: boolean; plaza: Array<[number, number]>; road: Array<[number, number]> } {
    const onWater = kind === "fishboat";
    const spot = { i, j, rot };
    const ok = this.spotInvalid(ASSETS[kind], spot) === null;
    if (onWater || !ok) return { ok, plaza: [], road: [] };
    // plan the road as if the building stood: push it (and its plaza)
    // temporarily, then let planRoad do the exact same maths as layRoad
    const b: Building = { id: -1, kind, i, j, rot, placedDay: 0 };
    this.state.buildings.push(b);
    this.stampFootprint(b);
    const plaza = this.frontPlazaTiles(b);
    const size = WORLD_SIZE;
    const extraPlazas = plaza
      .filter(([x, y]) => x >= 0 && y >= 0 && x < size && y < size)
      .map(([x, y]) => y * size + x);
    const road = this.planRoad(b, extraPlazas);
    this.unstampFootprint(b);
    this.state.buildings.pop();
    return { ok, plaza, road };
  }

  /** The front plaza's tiles: exactly 1 tile deep, exactly the front
   *  side's width (no overhang). The canonical front is the +Y edge;
   *  frontOffset(rot) turns it. */
  private frontPlazaTiles(b: Building): Array<[number, number]> {
    const [rw, rh] = rotatedFootprint(b.kind, b.rot);
    const [fx, fy] = frontOffset(b.rot);
    const across = fx !== 0 ? rh : rw;
    const tiles: Array<[number, number]> = [];
    for (let a = 0; a < across; a++) {
      tiles.push([
        fx > 0 ? b.i + rw : fx < 0 ? b.i - 1 : b.i + a,
        fy > 0 ? b.j + rh : fy < 0 ? b.j - 1 : b.j + a,
      ]);
    }
    return tiles;
  }

  /** Find a free buildable spot whose whole rotated footprint fits,
   *  with the facing chosen deterministically among the ones that fit. */
  private findSpot(
    text: string,
    opts: { preferWater: boolean; preferEast: boolean; kind: BuildingKind; onWater?: boolean }
  ): { i: number; j: number; rot: number } | null {
    const wantsWater = opts.preferWater || /coast|shore|sea|water|harbour|harbor|beach/.test(text);
    const east = opts.preferEast || /east/.test(text);
    const west = /west/.test(text);
    const north = /north/.test(text);
    const south = /south/.test(text);
    const center = /center|centre|middle/.test(text);
    const avoidWater = /avoid water/.test(text);
    const size = this.terrain.size;

    let best: { i: number; j: number; rot: number; score: number } | null = null;
    for (let j = 0; j < size; j++) {
      for (let i = 0; i < size; i++) {
        for (const rot of this.rotOrder(i, j)) {
          const [rw, rh] = rotatedFootprint(opts.kind, rot);
          if (i + rw > size || j + rh > size) continue;

          // the footprint's tiles plus the front plaza's tiles (1 tile
          // deep, exactly the front's width) must ALL be valid
          const candidates: Array<[number, number]> = [];
          for (let y = j; y < j + rh; y++) {
            for (let x = i; x < i + rw; x++) candidates.push([x, y]);
          }
          if (!opts.onWater) {
            const [fx, fy] = frontOffset(rot);
            const across = fx !== 0 ? rh : rw;
            for (let a = 0; a < across; a++) {
              candidates.push([
                fx > 0 ? i + rw : fx < 0 ? i - 1 : i + a,
                fy > 0 ? j + rh : fy < 0 ? j - 1 : j + a,
              ]);
            }
          }

          let fits = true;
          let waterNear = false;
          let concreteTiles = 0;
          let shoreTouch = false; // boat only: water next to land
          for (const [x, y] of candidates) {
            if (x < 0 || y < 0 || x >= size || y >= size) {
              fits = false;
              break;
            }
            const idx = y * size + x;
            const t = this.terrain.tiles[idx];
            if (opts.onWater) {
              // a boat floats ON the water: every tile must be free sea
              if (this.occ[idx] === 1 || t !== TILE.WATER) {
                fits = false;
                break;
              }
              if (
                (x > 0 && this.terrain.tiles[y * size + x - 1] !== TILE.WATER) ||
                (x < size - 1 && this.terrain.tiles[y * size + x + 1] !== TILE.WATER) ||
                (y > 0 && this.terrain.tiles[(y - 1) * size + x] !== TILE.WATER) ||
                (y < size - 1 && this.terrain.tiles[(y + 1) * size + x] !== TILE.WATER)
              ) shoreTouch = true;
            } else {
              // footprint or plaza: dry, unoccupied, off the plazas,
              // never sitting on a road
              if (
                this.occ[idx] === 1 || this.plazaBits[idx] === 1 || t === TILE.ROAD ||
                !isBuildable(this.terrain, x, y)
              ) {
                fits = false;
                break;
              }
              if (t === TILE.CONCRETE) concreteTiles++;
              if (
                isWater(this.terrain, x - 1, y) || isWater(this.terrain, x + 1, y) ||
                isWater(this.terrain, x, y - 1) || isWater(this.terrain, x, y + 1)
              ) waterNear = true;
            }
          }
          if (!fits) continue;
          if (opts.onWater) waterNear = true; // it IS the water
          if (wantsWater && !waterNear) continue;
          if (!wantsWater && waterNear && avoidWater) continue;

          const ci = i + rw / 2;
          const cj = j + rh / 2;
          let score = 0;
          if (east) score += ci * 3;
          if (west) score += (size - ci) * 3;
          if (north) score += cj * 3;
          if (south) score += (size - cj) * 3;
          if (center) score -= Math.abs(ci - 24) + Math.abs(cj - 24);
          if (wantsWater) score += 40; // strongly prefer true shoreline
          score += concreteTiles * 50; // paved ground — the market above all wants concrete
          if (opts.onWater) score += shoreTouch ? 30 : 0; // moor near the shore
          const t = this.terrain.tiles[j * size + i];
          if (t === TILE.SAND || t === TILE.COAST) score += wantsWater ? 4 : 1;
          score += hashableJitter(i, j) * 2; // deterministic tie-break variety
          if (!best || score > best.score) best = { i, j, rot, score };
        }
      }
    }
    return best ? { i: best.i, j: best.j, rot: best.rot } : null;
  }

  /** Deterministic 90°-step facing order for an anchor tile. */
  private rotOrder(i: number, j: number): number[] {
    const start = Math.floor(hashableJitter(i, j) * 4);
    return [0, 1, 2, 3].map((k) => (start + k) % 4);
  }

  private findAsset(text: string): AssetSpec | null {
    for (const [kind, names] of ALIASES)
      if (names.some((n) => text.includes(n))) return ASSETS[kind];
    return null;
  }

  private say(reply: string, effects: GodResult["effects"] = {}): GodResult {
    return { reply, effects };
  }
}

/** Canonical front is the +Y edge; rot turns it exactly like the GPU's
 *  rot2() quarter-turns turn the template (rot2((0,1), 1) = (−1, 0)). */
function frontOffset(rot: number): [number, number] {
  switch (rot % 4) {
    case 1: return [-1, 0];
    case 2: return [0, -1];
    case 3: return [1, 0];
    default: return [0, 1];
  }
}

/** "facing north/east/south/west" → the matching quarter-turn. +j is
 *  south, so north is rot 2. */
function facingRot(text: string): number {
  if (/\bnorth\b/.test(text)) return 2;
  if (/\bsouth\b/.test(text)) return 0;
  if (/\bwest\b/.test(text)) return 1;
  if (/\beast\b/.test(text)) return 3;
  return 0;
}

function facingName(rot: number): string {
  switch (rot % 4) {
    case 1: return "west";
    case 2: return "north";
    case 3: return "east";
    default: return "south";
  }
}

function hashableJitter(i: number, j: number): number {  let h = Math.imul(i, 374761393) + Math.imul(j, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function fmt(n: number): string {
  return n.toLocaleString("en-US");
}

function describeSpot(spot: { i: number; j: number }, terrain: Terrain): string {
  const size = terrain.size;
  const vertical = spot.j < size / 3 ? "northern" : spot.j > (2 * size) / 3 ? "southern" : "";
  const horizontal = spot.i < size / 3 ? "western" : spot.i > (2 * size) / 3 ? "eastern" : "central";
  const nearWater =
    isWater(terrain, spot.i - 1, spot.j) || isWater(terrain, spot.i + 1, spot.j) ||
    isWater(terrain, spot.i, spot.j - 1) || isWater(terrain, spot.i, spot.j + 1);
  const edge = nearWater ? "water's edge" : "ground";
  return [vertical, horizontal === "central" && vertical ? "" : horizontal, edge]
    .filter(Boolean)
    .join(" ");
}

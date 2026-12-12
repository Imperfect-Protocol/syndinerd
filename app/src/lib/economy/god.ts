// The Artificial God's authoritative economy. Deterministic: the LLM (Nebius)
// may phrase replies, but credits, placement and daily ledger are decided HERE,
// never by the model. Runs identically in the browser and in the /api/god route.

import { TILE, Terrain, generateTerrain, isBuildable, isWater, WORLD_SIZE } from "@/lib/world/terrain";
import { rotatedFootprint } from "@/render/templates";

export const STARTING_CREDITS = 10_000;
export const FOUNDING_COST = 1_000;

export type BuildingKind =
  | "town_hall"
  | "house"
  | "dock"
  | "fishboat"
  | "market"
  | "church"
  | "yard";

export interface AssetSpec {
  kind: BuildingKind;
  label: string;
  cost: number;
  upkeep: number;
  requires: BuildingKind[];
  needsWater: boolean;
  description: string;
}

export const ASSETS: Record<BuildingKind, AssetSpec> = {
  town_hall: { kind: "town_hall", label: "Town Hall", cost: 2_000, upkeep: 5, requires: [], needsWater: false, description: "The civic centre. Unlocks the rest of the city." },
  house: { kind: "house", label: "Private House", cost: 500, upkeep: 2, requires: ["town_hall"], needsWater: false, description: "Homes for four settlers." },
  dock: { kind: "dock", label: "Dock", cost: 800, upkeep: 4, requires: ["town_hall"], needsWater: true, description: "Must touch the water. Berths for boats." },
  fishboat: { kind: "fishboat", label: "Fishing Boat", cost: 1_200, upkeep: 5, requires: ["dock"], needsWater: true, description: "Fishes the coastal waters when docked." },
  market: { kind: "market", label: "Market", cost: 1_500, upkeep: 5, requires: ["town_hall"], needsWater: false, description: "Sells the catch to settlers and traders." },
  church: { kind: "church", label: "Church", cost: 1_000, upkeep: 3, requires: ["town_hall"], needsWater: false, description: "Raises the settlement's appeal." },
  yard: { kind: "yard", label: "Yard", cost: 600, upkeep: 3, requires: ["town_hall"], needsWater: false, description: "Storage yard. +10% market revenue per yard." },
};

export interface Building {
  id: number;
  kind: BuildingKind;
  i: number;
  j: number;
  /** Canonical orientation: 0..3 quarter-turns over the vertical axis. */
  rot: number;
  placedDay: number;
}

export interface PendingProposal {
  kind: "found";
  rot: number;
  cost: number;
}

export interface EconomyState {
  seed: number;
  credits: number;
  day: number;
  founded: boolean;
  fish: number;
  nextId: number;
  buildings: Building[];
  /** Tile indices converted to concrete plazas by founding/roads. */
  concrete: number[];
  pending: PendingProposal | null;
}

export interface GodResult {
  reply: string;
  effects: {
    placed?: Building;
    tilesChanged?: boolean;
    creditsChanged?: boolean;
    /** The player must click a spot to place this building. */
    select?: { kind: BuildingKind; rot: number };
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
];

function normalize(text: string): string {
  return (text ?? "").toLowerCase().replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();
}

export class God {
  terrain: Terrain;
  state: EconomyState;

  constructor(state?: Partial<EconomyState>) {
    const seed = state?.seed ?? (Math.floor(Math.random() * 0x7fffffff) | 1);
    this.terrain = generateTerrain(seed);
    this.state = {
      seed,
      credits: state?.credits ?? STARTING_CREDITS,
      day: state?.day ?? 1,
      founded: state?.founded ?? false,
      fish: state?.fish ?? 0,
      nextId: state?.nextId ?? 1,
      buildings: state?.buildings ?? [],
      concrete: state?.concrete ?? [],
      pending: state?.pending ?? null,
    };
  }

  /** Deep-enough copy for React state: new arrays, new building objects. */
  snapshot(): EconomyState {
    return {
      ...this.state,
      buildings: this.state.buildings.map((b) => ({ ...b })),
      concrete: [...this.state.concrete],
    };
  }

  handle(rawText: string): GodResult {
    const text = normalize(rawText);
    if (!text) return this.say("Speak, and I shall answer. Ask `what can I build?` to begin.");

    // any new command abandons a placement that was waiting for a click
    this.state.pending = null;

    if (/(what|list).*(build|assets)|help|options/.test(text)) return this.catalogue();
    if (/random|surprise/.test(text) && /(city|town|settlement|build|found|start|create|make)/.test(text))
      return this.randomCity();
    if (/(build|create|found|start|make).*(city|town|settlement|civilisation|civilization)/.test(text))
      return this.beginFound(text);
    if (/(how much|cost|price|quote)/.test(text)) return this.quoteFromText(text);
    if (/^(build|confirm|yes|do it|approved?)[.!?]*$/.test(text))
      return this.say("Name the thing and it rises — `build a house`, or `build a random city`. Ask `how much for …` first if you like.");
    if (/(build|construct|place|erect|raise)/.test(text)) return this.buildFromText(text);
    if (/(advance|next day|new day|run day|end day)/.test(text)) return this.advanceDay();
    if (/(status|report|ledger|how.*(city|economy)|population)/.test(text)) return this.status();
    return this.say(
      "I am the Artificial God of this coast. I quote, I build, I keep the ledger. Try `build a city`, then click a spot on the map."
    );
  }

  // --- intents -------------------------------------------------------------

  /** Founding starts a placement: the player picks the ground with the
   *  mouse, and `foundAt` raises the hall there. */
  private beginFound(text: string): GodResult {
    if (this.state.founded)
      return this.say(`A city already stands. Its ledger holds ${fmt(this.state.credits)} credits. Build upon it.`);
    if (this.state.credits < FOUNDING_COST)
      return this.say(
        `Founding a city costs **${fmt(FOUNDING_COST)} credits**; the treasury holds only ${fmt(this.state.credits)}. The settlers must earn more — \`advance day\`.`
      );
    const rot = facingRot(text);
    this.state.pending = { kind: "found", rot, cost: FOUNDING_COST };
    return this.say(
      `Point at the ground for the Town Hall, facing **${facingName(rot)}**. The bright 48×48 plot follows your view — hover to preview the footprint, then click to found the city for **${fmt(FOUNDING_COST)} credits**.`,
      { select: { kind: "town_hall", rot } }
    );
  }

  /** Place the Town Hall on the picked local tile of the claim window. */
  foundAt(originI: number, originJ: number, i: number, j: number): GodResult {
    const pending = this.state.pending;
    if (!pending || pending.kind !== "found")
      return this.say("No city is awaiting its ground. Say `build a city` and choose a spot.");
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
    const hall: Building = {
      id: this.state.nextId++, kind: "town_hall", i, j, rot, placedDay: this.state.day,
    };
    this.state.buildings.push(hall);
    this.layPlaza(hall);
    this.layRoad(hall);
    return this.say(
      `So it is written. The city is founded at the ${describeSpot({ i, j }, terrain)}: a Town Hall stands facing ${facingName(rot)}, and a plaza of pale concrete surrounds it. **${fmt(FOUNDING_COST)} credits** spent, ${fmt(this.state.credits)} remain. Houses will bring settlers; boats will bring fish; the market will turn fish into credits. Advance the days and make this city profitable.`,
      { placed: hall, tilesChanged: true, creditsChanged: true }
    );
  }

  /** Build straight away — pricing is on request (`how much for …`). */
  private buildFromText(text: string): GodResult {
    const asset = this.findAsset(text);
    if (!asset)
      return this.say(
        `Name the thing you want raised. I can raise: ${Object.values(ASSETS).map((a) => a.label).join(", ")}.`
      );
    if (!this.state.founded)
      return this.say(
        `No city exists yet for a ${asset.label} to belong to. Found one first — \`build a city\`, then click a spot.`,
        { }
      );
    const reason = this.blockedReason(asset);
    if (reason) return this.say(reason);
    if (this.state.credits < asset.cost)
      return this.say(
        `A ${asset.label} costs **${fmt(asset.cost)} credits**; the treasury holds only ${fmt(this.state.credits)}. The settlers must earn more — \`advance day\`.`
      );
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
    if (!spot) return this.say(`There is no free ground left for a ${asset.label}. The city is full.`);
    this.state.credits -= asset.cost;
    const building: Building = { id: this.state.nextId++, kind: asset.kind, i: spot.i, j: spot.j, rot: spot.rot, placedDay: this.state.day };
    this.state.buildings.push(building);
    this.layPlaza(building);
    this.layRoad(building);
    return this.say(
      `The **${asset.label}** rises at the ${describeSpot(spot, this.terrain)}. ${fmt(asset.cost)} credits spent; ${fmt(this.state.credits)} remain in the treasury.`,
      { placed: building, tilesChanged: true, creditsChanged: true }
    );
  }

  private quoteFromText(text: string): GodResult {
    const asset = this.findAsset(text);
    if (!asset) return this.catalogue();
    const missing = asset.requires.filter((r) => !this.has(r)).map((r) => ASSETS[r].label);
    const prereq = missing.length ? ` It requires ${missing.join(" and ")} first.` : "";
    return this.say(
      `A **${asset.label}** costs **${fmt(asset.cost)} credits**, with ${asset.upkeep} credits/day upkeep.${prereq} Treasury: ${fmt(this.state.credits)}.`
    );
  }

  private randomCity(): GodResult {
    if (this.state.pending) this.state.pending = null;
    const lines: string[] = [];
    let spent = 0;
    let placedAnything = false;
    const effects: GodResult["effects"] = { tilesChanged: false, creditsChanged: true, placed: undefined };

    // the founding stone, unless the city already stands
    if (!this.state.founded) {
      if (this.state.credits < FOUNDING_COST)
        return this.say(`Even a random founding needs **${fmt(FOUNDING_COST)} credits**, and the treasury holds ${fmt(this.state.credits)}.`);
      const dirs = ["at the east coast", "at the west shore", "on the northern coast", "by the southern water"];
      const where = dirs[Math.floor(hashableJitter(this.state.seed, this.state.day) * dirs.length)];
      const spot = this.findSpot(where, { preferWater: true, preferEast: /east/.test(where), kind: "town_hall" });
      if (!spot) return this.say("I scanned the whole coast and found no dry ground for even a random founding.");
      this.state.credits -= FOUNDING_COST;
      spent += FOUNDING_COST;
      this.state.founded = true;
      const hall: Building = { id: this.state.nextId++, kind: "town_hall", i: spot.i, j: spot.j, rot: spot.rot, placedDay: this.state.day };
      this.state.buildings.push(hall);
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
      this.state.credits -= asset.cost;
      spent += asset.cost;
      const building: Building = { id: this.state.nextId++, kind, i: spot.i, j: spot.j, rot: spot.rot, placedDay: this.state.day };
      this.state.buildings.push(building);
      this.layPlaza(building);
      this.layRoad(building);
      effects.tilesChanged = true;
      effects.placed = building;
      lines.push(`a **${asset.label}**`);
    }

    if (!lines.length)
      return this.say("The random founding found no room and no coin — nothing was raised. Advance the days and try again.");

    lines.push(`**${fmt(spent)} credits** spent in all, ${fmt(this.state.credits)} remain in the treasury.`);
    return this.say(
      `So it is written — a city raised in one breath: ${lines.slice(0, -1).join(", ")}. ${lines[lines.length - 1]} \`advance day\` and watch the ledger move.`,
      effects
    );
  }

  private advanceDay(): GodResult {
    this.state.day += 1;
    const boats = this.count("fishboat");
    const caught = boats * 24;
    this.state.fish += caught;
    const yards = this.count("yard");
    const marketBonus = 1 + 0.1 * yards;
    const sold = this.has("market") ? this.state.fish : 0;
    this.state.fish -= sold;
    const revenue = Math.round(sold * 8 * marketBonus);
    const upkeep = this.state.buildings.reduce((sum, b) => sum + ASSETS[b.kind].upkeep, 0);
    this.state.credits += revenue - upkeep;
    const parts: string[] = [];
    parts.push(boats ? `The boats landed ${caught} fish.` : "No boats sailed, so no fish were landed.");
    if (sold) parts.push(`The market sold ${sold} fish for ${fmt(revenue)} credits${yards ? ` (yards +${Math.round((marketBonus - 1) * 100)}%)` : ""}.`);
    else if (caught) parts.push("The catch rots in storage until a market exists.");
    parts.push(`Upkeep claimed ${fmt(upkeep)} credits.`);
    const net = revenue - upkeep;
    return this.say(
      `**Day ${this.state.day}.** ${parts.join(" ")} Net ${net >= 0 ? "+" : ""}${fmt(net)} credits. Treasury: **${fmt(this.state.credits)}**. ${this.nextGoal()}`
    );
  }

  private status(): GodResult {
    const counts = Object.values(ASSETS)
      .map((a) => ({ a, n: this.count(a.kind) }))
      .filter((c) => c.n > 0);
    const inventory = counts.length
      ? counts.map((c) => `${c.n} ${c.a.label}${c.n > 1 ? "s" : ""}`).join(", ")
      : "nothing yet";
    return this.say(
      `**Day ${this.state.day}.** Treasury **${fmt(this.state.credits)}** credits. Fish in storage: ${this.state.fish}. The city holds: ${inventory}. ${this.nextGoal()}`
    );
  }

  private catalogue(): GodResult {
    const lines = Object.values(ASSETS)
      .map((a) => `- **${a.label}** — ${fmt(a.cost)} credits, ${a.upkeep}/day upkeep. ${a.description}`)
      .join("\n");
    return this.say(
      `These are the works I can raise:\n${lines}\n\nA city itself costs ${fmt(FOUNDING_COST)} credits to found. Treasury: ${fmt(this.state.credits)}.`
    );
  }

  // --- helpers -------------------------------------------------------------

  private nextGoal(): string {
    if (!this.has("town_hall")) return "Found the city first.";
    if (!this.has("house")) return "Build houses so settlers arrive.";
    if (!this.has("dock")) return "A dock would open the sea.";
    if (!this.has("fishboat")) return "A fishing boat would give the dock purpose.";
    if (!this.has("market")) return "A market would turn fish into credits.";
    return "Advance the days and watch the ledger grow.";
  }

  private blockedReason(asset: AssetSpec): string | null {
    const missing = asset.requires.filter((r) => !this.has(r)).map((r) => ASSETS[r].label);
    if (missing.length) return `${asset.label} requires ${missing.join(" and ")} first.`;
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
  private layPlaza(building: Building): void {
    if (building.kind === "fishboat") return;
    const [rw, rh] = rotatedFootprint(building.kind, building.rot);
    const [fx, fy] = frontOffset(building.rot);
    const occupied = this.occupiedTiles(this.state.buildings);
    const pave = (x: number, y: number): void => {
      if (x < 0 || y < 0 || x >= WORLD_SIZE || y >= WORLD_SIZE) return;
      const idx = y * WORLD_SIZE + x;
      if (this.terrain.tiles[idx] === TILE.WATER || occupied.has(idx)) return;
      this.terrain.tiles[idx] = TILE.CONCRETE;
      if (!this.state.concrete.includes(idx)) this.state.concrete.push(idx);
    };
    // under the footprint
    for (let y = building.j; y < building.j + rh; y++) {
      for (let x = building.i; x < building.i + rw; x++) {
        pave(x, y);
      }
    }
    // plaza in front: 2 tiles deep, spanning the front width (+1 each side)
    const across = fx !== 0 ? rh : rw;
    for (let d = 1; d <= 2; d++) {
      for (let a = -1; a <= across; a++) {
        pave(
          fx > 0 ? building.i + rw - 1 + d : fx < 0 ? building.i - d : building.i + a,
          fy > 0 ? building.j + rh - 1 + d : fy < 0 ? building.j - d : building.j + a
        );
      }
    }
  }

  /** A road strip IN FRONT of the building (just beyond the plaza),
   *  connected to the road network: if the strip already touches a
   *  road, done — otherwise a path is carved to the nearest road over
   *  open land, preferring grass over sand and rock, never water. */
  private layRoad(building: Building): void {
    if (building.kind === "fishboat") return;
    const [rw, rh] = rotatedFootprint(building.kind, building.rot);
    const [fx, fy] = frontOffset(building.rot);
    const occupied = this.occupiedTiles(this.state.buildings);
    const size = WORLD_SIZE;
    const canRoad = (x: number, y: number): boolean => {
      if (x < 0 || y < 0 || x >= size || y >= size) return false;
      const idx = y * size + x;
      return !occupied.has(idx) && this.terrain.tiles[idx] !== TILE.WATER;
    };
    const paint = (x: number, y: number): void => {
      if (!canRoad(x, y)) return;
      this.terrain.tiles[y * size + x] = TILE.ROAD;
    };

    const across = fx !== 0 ? rh : rw;
    const strip: Array<[number, number]> = [];
    for (let a = -1; a <= across; a++) {
      for (const d of [3, 4]) {
        strip.push([
          fx > 0 ? building.i + rw + d : fx < 0 ? building.i - 1 - d : building.i + a,
          fy > 0 ? building.j + rh + d : fy < 0 ? building.j - 1 - d : building.j + a,
        ]);
      }
    }

    // the network BEFORE this building's strip exists
    const sources: number[] = [];
    for (let idx = 0; idx < size * size; idx++) {
      if (this.terrain.tiles[idx] === TILE.ROAD) sources.push(idx);
    }
    let touchesNetwork = false;
    if (sources.length) {
      for (const [x, y] of strip) {
        for (let dy = -1; dy <= 1 && !touchesNetwork; dy++) {
          for (let dx = -1; dx <= 1 && !touchesNetwork; dx++) {
            const nx = x + dx;
            const ny = y + dy;
            if (nx < 0 || ny < 0 || nx >= size || ny >= size) continue;
            if (this.terrain.tiles[ny * size + nx] === TILE.ROAD) touchesNetwork = true;
          }
        }
      }
    }

    for (const [x, y] of strip) paint(x, y);
    if (!sources.length || touchesNetwork) return; // first road ever, or already joined

    // carve a connecting path: Dijkstra from the whole road network,
    // entering grass/concrete at cost 1, sand/coast 3, rock 4, roads 0.5
    const total = size * size;
    const dist = new Float64Array(total).fill(Infinity);
    const prev = new Int32Array(total).fill(-1);
    const visited = new Uint8Array(total);
    const enterCost = (x: number, y: number): number => {
      if (!canRoad(x, y)) return Infinity;
      switch (this.terrain.tiles[y * size + x]) {
        case TILE.ROAD: return 0.5;
        case TILE.CONCRETE: return 1;
        case TILE.GRASS: return 1;
        case TILE.SAND: return 3;
        case TILE.COAST: return 3;
        case TILE.GRAVEL: return 4;
        default: return 2;
      }
    };
    for (const idx of sources) dist[idx] = 0;
    for (;;) {
      let u = -1;
      let du = Infinity;
      for (let idx = 0; idx < total; idx++) {
        if (!visited[idx] && dist[idx] < du) {
          du = dist[idx];
          u = idx;
        }
      }
      if (u === -1) break;
      visited[u] = 1;
      const ux = u % size;
      const uy = (u / size) | 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as Array<[number, number]>) {
        const nx = ux + dx;
        const ny = uy + dy;
        if (nx < 0 || ny < 0 || nx >= size || ny >= size) continue;
        const c = enterCost(nx, ny);
        if (c === Infinity) continue;
        const v = ny * size + nx;
        if (du + c < dist[v]) {
          dist[v] = du + c;
          prev[v] = u;
        }
      }
    }
    let target = -1;
    let td = Infinity;
    for (const [x, y] of strip) {
      if (!canRoad(x, y)) continue;
      const idx = y * size + x;
      if (dist[idx] < td) {
        td = dist[idx];
        target = idx;
      }
    }
    if (target === -1) return;
    for (let cur = target; cur !== -1; cur = prev[cur]) {
      const x = cur % size;
      const y = (cur / size) | 0;
      if (this.terrain.tiles[cur] !== TILE.ROAD) paint(x, y);
    }
  }

  /** Every tile claimed by a building's rotated footprint. */
  private occupiedTiles(buildings: Building[]): Set<number> {
    const tiles = new Set<number>();
    for (const b of buildings) {
      const [rw, rh] = rotatedFootprint(b.kind, b.rot);
      for (let y = b.j; y < b.j + rh; y++) {
        for (let x = b.i; x < b.i + rw; x++) {
          tiles.add(y * WORLD_SIZE + x);
        }
      }
    }
    return tiles;
  }

  /** Find a free buildable spot whose whole rotated footprint fits,
   *  with the facing chosen deterministically among the ones that fit. */
  private findSpot(
    text: string,
    opts: { preferWater: boolean; preferEast: boolean; kind: BuildingKind; onWater?: boolean }
  ): { i: number; j: number; rot: number } | null {
    const occupied = this.occupiedTiles(this.state.buildings);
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

          let fits = true;
          let waterNear = false;
          let concreteTiles = 0;
          let shoreTouch = false; // boat only: water next to land
          for (let y = j; y < j + rh && fits; y++) {
            for (let x = i; x < i + rw; x++) {
              const t = this.terrain.tiles[y * size + x];
              if (opts.onWater) {
                // a boat floats ON the water: every tile must be free sea
                if (occupied.has(y * size + x) || t !== TILE.WATER) {
                  fits = false;
                  break;
                }
                if (
                  (x > 0 && this.terrain.tiles[y * size + x - 1] !== TILE.WATER) ||
                  (x < size - 1 && this.terrain.tiles[y * size + x + 1] !== TILE.WATER) ||
                  (y > 0 && this.terrain.tiles[(y - 1) * size + x] !== TILE.WATER) ||
                  (y < size - 1 && this.terrain.tiles[(y + 1) * size + x] !== TILE.WATER)
                ) shoreTouch = true;
              } else if (occupied.has(y * size + x) || !isBuildable(this.terrain, x, y)) {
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

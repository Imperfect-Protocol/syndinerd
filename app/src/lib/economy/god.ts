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
  kind: "found" | "build";
  asset?: BuildingKind;
  i?: number;
  j?: number;
  rot?: number;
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
  effects: { placed?: Building; tilesChanged?: boolean; creditsChanged?: boolean };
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
  readonly terrain: Terrain;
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

    if (/(what|list).*(build|assets)|help|options/.test(text)) return this.catalogue();
    if (/random|surprise/.test(text) && /(city|town|settlement|build|found|start|create|make)/.test(text))
      return this.randomCity();
    if (/(build|create|found|start|make).*(city|town|settlement|civilisation|civilization)/.test(text))
      return this.proposeFound(text);
    if (/(how much|cost|price|quote)/.test(text)) return this.quoteFromText(text);
    if (/^(build|confirm|yes|do it|approved?)[.!?]*$/.test(text))
      return this.say("Name the thing and it rises — `build a house`, or `build a random city`. Ask `how much for …` first if you like.");
    if (/(build|construct|place|erect|raise)/.test(text)) return this.buildFromText(text);
    if (/(advance|next day|new day|run day|end day)/.test(text)) return this.advanceDay();
    if (/\bweek\b|\b7 days\b|\bseven days\b/.test(text)) return this.advanceWeek();
    if (/(status|report|ledger|how.*(city|economy)|population)/.test(text)) return this.status();
    return this.say(
      "I am the Artificial God of this coast. I quote, I build, I keep the ledger. Try `build a city at the east coast`, `how much for a market?`, or `advance day`."
    );
  }

  // --- intents -------------------------------------------------------------

  /** Found the city on the spot — no quote-then-confirm step. */
  private proposeFound(text: string): GodResult {
    if (this.state.founded)
      return this.say(`A city already stands. Its ledger holds ${fmt(this.state.credits)} credits. Build upon it.`);
    if (this.state.credits < FOUNDING_COST)
      return this.say(
        `Founding a city costs **${fmt(FOUNDING_COST)} credits**; the treasury holds only ${fmt(this.state.credits)}. The settlers must earn more — \`advance day\`.`
      );
    const spot = this.findSpot(text, { preferWater: true, preferEast: /east/.test(text), kind: "town_hall" });
    if (!spot) return this.say("I cannot find dry ground for a founding stone. A gentler coast, perhaps?");
    this.state.credits -= FOUNDING_COST;
    this.state.founded = true;
    const hall: Building = { id: this.state.nextId++, kind: "town_hall", i: spot.i, j: spot.j, rot: spot.rot, placedDay: this.state.day };
    this.state.buildings.push(hall);
    this.layPlaza(hall);
    return this.say(
      `So it is written. The city is founded at the ${describeSpot(spot, this.terrain)}: a Town Hall rises and a plaza of pale concrete surrounds it. **${fmt(FOUNDING_COST)} credits** spent, ${fmt(this.state.credits)} remain. Houses will bring settlers; boats will bring fish; the market will turn fish into credits. Advance the days and make this city profitable.`,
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
        `No city exists yet for a ${asset.label} to belong to. Found one first — \`build a city at the east coast\`.`,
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
    });
    if (asset.needsWater && !spot)
      return this.say(`The ${asset.label} demands water within reach, and I find none free. Free the shoreline first.`);
    if (!spot) return this.say(`There is no free ground left for a ${asset.label}. The city is full.`);
    this.state.credits -= asset.cost;
    const building: Building = { id: this.state.nextId++, kind: asset.kind, i: spot.i, j: spot.j, rot: spot.rot, placedDay: this.state.day };
    this.state.buildings.push(building);
    this.layPlaza(building);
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

  private confirmPending(): GodResult {
    const pending = this.state.pending;
    if (!pending) {
      if (!this.state.founded)
        return this.say("Build what, exactly? Say `build a city at the east coast` and I will quote you.");
      return this.say("There is nothing awaiting approval. Ask for a quote first.");
    }
    if (this.state.credits < pending.cost) {
      this.state.pending = null;
      return this.say(`The treasury cannot cover ${fmt(pending.cost)} credits. The plan is shelved.`);
    }
    this.state.credits -= pending.cost;
    this.state.pending = null;
    if (pending.kind === "found") {
      this.state.founded = true;
      const hall: Building = { id: this.state.nextId++, kind: "town_hall", i: pending.i!, j: pending.j!, rot: pending.rot ?? 0, placedDay: this.state.day };
      this.state.buildings.push(hall);
      this.layPlaza(hall);
      return this.say(
        `So it is written. The city is founded at the ${describeSpot({ i: hall.i, j: hall.j }, this.terrain)}: a Town Hall rises and a plaza of pale concrete surrounds it. **${fmt(pending.cost)} credits** spent, ${fmt(this.state.credits)} remain. Houses will bring settlers; boats will bring fish; the market will turn fish into credits. Advance the days and make this city profitable.`,
        { placed: hall, tilesChanged: true, creditsChanged: true }
      );
    }
    const asset = ASSETS[pending.asset!];
    const building: Building = { id: this.state.nextId++, kind: asset.kind, i: pending.i!, j: pending.j!, rot: pending.rot ?? 0, placedDay: this.state.day };
    this.state.buildings.push(building);
    this.layPlaza(building);
    return this.say(
      `The **${asset.label}** rises at the ${describeSpot({ i: building.i, j: building.j }, this.terrain)}. ${fmt(asset.cost)} credits spent; ${fmt(this.state.credits)} remain in the treasury.`,
      { placed: building, tilesChanged: true, creditsChanged: true }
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
      const spot = this.findSpot(where, { preferWater: asset.needsWater, preferEast: false, kind });
      if (!spot) continue;
      this.state.credits -= asset.cost;
      spent += asset.cost;
      const building: Building = { id: this.state.nextId++, kind, i: spot.i, j: spot.j, rot: spot.rot, placedDay: this.state.day };
      this.state.buildings.push(building);
      this.layPlaza(building);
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

  /** Concrete plaza under and around a building's rotated footprint,
   *  with a paved front yard on the building's facing side. The
   *  canonical front is the +Y edge; rot turns it exactly like the GPU's
   *  rot2() quarter-turns turn the template. */
  private layPlaza(building: Building): void {
    const [rw, rh] = rotatedFootprint(building.kind, building.rot);
    const [fx, fy] = frontOffset(building.rot);
    const occupied = this.occupiedTiles(this.state.buildings);
    const x0 = building.i - 1 - (fx < 0 ? 2 : 0);
    const x1 = building.i + rw + 1 + (fx > 0 ? 2 : 0);
    const y0 = building.j - 1 - (fy < 0 ? 2 : 0);
    const y1 = building.j + rh + 1 + (fy > 0 ? 2 : 0);
    for (let y = y0; y < y1; y++) {
      for (let x = x0; x < x1; x++) {
        if (x < 0 || y < 0 || x >= WORLD_SIZE || y >= WORLD_SIZE) continue;
        const idx = y * WORLD_SIZE + x;
        if (this.terrain.tiles[idx] === TILE.WATER || occupied.has(idx)) continue;
        this.terrain.tiles[idx] = TILE.CONCRETE;
        if (!this.state.concrete.includes(idx)) this.state.concrete.push(idx);
      }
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
    opts: { preferWater: boolean; preferEast: boolean; kind: BuildingKind }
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
          for (let y = j; y < j + rh && fits; y++) {
            for (let x = i; x < i + rw; x++) {
              if (occupied.has(y * size + x) || !isBuildable(this.terrain, x, y)) {
                fits = false;
                break;
              }
              if (this.terrain.tiles[y * size + x] === TILE.CONCRETE) concreteTiles++;
              if (
                isWater(this.terrain, x - 1, y) || isWater(this.terrain, x + 1, y) ||
                isWater(this.terrain, x, y - 1) || isWater(this.terrain, x, y + 1)
              ) waterNear = true;
            }
          }
          if (!fits) continue;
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

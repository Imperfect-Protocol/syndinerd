/** The economy's state types: the ledger, its derived snapshot, the
 *  supply links and the result of a command. Shared by God, the placement
 *  modules and the Convex/UI callers (re-exported from god.ts). */
import type { FlatPatch } from "../world/terrain";
import type { AssetSpec, Building, BuildingKind } from "../../buildings/spec";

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

/** One shopping mall's road link to the factory that supplies its goods;
 *  a mall without one has no sales. */
export interface MallSupply {
  factory: Building | null;
  dist: number;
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

/** Re-exported for callers that name the asset type alongside the state. */
export type { AssetSpec, Building, BuildingKind };

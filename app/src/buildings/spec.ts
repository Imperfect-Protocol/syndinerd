/**
 * Building specification + geometry types shared by the economy and the
 * renderer. Pure data and small constructors — no imports from economy/
 * or render/ (buildings/ is the bottom layer of the dependency graph).
 */

export type BuildingKind =
  | "town_hall"
  | "house"
  | "dock"
  | "fishboat"
  | "market"
  | "church"
  | "yard"
  | "car_park"
  | "farm"
  | "factory"
  | "shopping_mall"
  | "dentist"
  | "hospital"
  | "fire_services"
  | "police"
  | "park"
  | "cinema"
  | "stadium"
  | "tourist_ship"
  | "car_mechanic";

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
  /** Units a completed shop can sell per day (market: fish, mall: goods). */
  sells?: number;
  /** Fish a completed yard stores. */
  stores?: number;
  /** Grain a completed farm produces per day. */
  grain?: number;
  /** Grain a completed factory converts into goods per day (1 grain → 1 goods). */
  converts?: number;
  /** Welfare points a completed civic service adds (raises the population cap). */
  welfare?: number;
  /** Leisure credits per day per population/4 unit when complete (cinema 3, stadium 1). */
  leisure?: number;
  /** Cap on population/4 units for the leisure revenue (cinema 30). */
  leisureCap?: number;
  /** Tourism credits a completed tourist ship earns per day. */
  tourism?: number;
  /** Repair credits a completed car mechanic earns per day while a complete car park stands. */
  repairs?: number;
}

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

export interface TemplateBox {
  x: number;
  y: number;
  w: number;
  d: number;
  zBase: number;
  h: number;
  color: [number, number, number];
}

export interface TemplateWedge {
  x: number;
  y: number;
  w: number;
  d: number;
  zBase: number;
  h: number;
  color: [number, number, number];
}

/** Canonical building template: anchor = the footprint's min corner, parts
 *  in tile units, X = canonical width, Y = canonical depth. The GPU
 *  rotates 90/180/270° steps over the vertical axis. */
export interface BuildingTemplate {
  w: number;
  d: number;
  boxes: TemplateBox[];
  wedges: TemplateWedge[];
}

/** A placement anchor: footprint min corner + rotation (0..3 quarter-turns). */
export interface Spot {
  i: number;
  j: number;
  rot: number;
}

/** What a kind's placement rule can see of the town. The generic checks
 *  (bounds, dry land, free tiles, water within reach) stay in the God's
 *  validator; the kind hooks add only what the kind itself knows. */
export interface PlacementContext {
  size: number;
  /** The painted tile grid (TILE ids, row-major size×size). */
  tiles: Uint8Array;
  /** Occupancy: 1 where a building's or boat's footprint stands. */
  occ: Uint8Array;
  /** The ledger (docks, berthed boats). */
  buildings: readonly Building[];
  /** Rotated footprint dims for any kind. */
  footprint(kind: BuildingKind, rot: number): [number, number];
}

/** Kind-specific placement rules. */
export interface KindRules {
  /** Floats on water: footprint only (no plaza strip), free water under
   *  every tile of it. */
  onWater?: boolean;
  /** Extra refusal after the generic checks pass; null = valid. */
  validate?(ctx: PlacementContext, spot: Spot): string | null;
  /** Bookkeeping when a new building of this kind is created (e.g. a
   *  boat remembers the dock it berths at). */
  onPlaced?(ctx: PlacementContext, building: Building): void;
}

// --- template constructors + shared palette (used by the per-kind files) ---

export const WHITE: [number, number, number] = [0.93, 0.93, 0.89];
export const DARK_RED: [number, number, number] = [0.48, 0.13, 0.11];
export const ROOF_RED: [number, number, number] = [0.55, 0.14, 0.12];
export const GREY_WALL: [number, number, number] = [0.62, 0.63, 0.66];
export const ROOF_DARK: [number, number, number] = [0.3, 0.31, 0.34];
export const BROWN: [number, number, number] = [0.45, 0.3, 0.18];
export const WOOD: [number, number, number] = [0.55, 0.42, 0.3];

export function boxes(
  list: Array<[number, number, number, number, number, number, [number, number, number]]>
): TemplateBox[] {
  return list.map(([x, y, w, d, zBase, h, color]) => ({ x, y, w, d, zBase, h, color }));
}

export function wedges(
  list: Array<[number, number, number, number, number, number, [number, number, number]]>
): TemplateWedge[] {
  return list.map(([x, y, w, d, zBase, h, color]) => ({ x, y, w, d, zBase, h, color }));
}

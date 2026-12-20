/**
 * Realistic PBR material assignment per building/boat part. Geometry stays
 * low-poly; the material palette and per-material feature maps carry the
 * architectural detail (windows, doors, roof tiles, hull stripes, etc.).
 */
import { PBR_MATERIAL_INDEX, type PbrMaterialId } from "./textures/pbr-materials";

export interface MaterialPart {
  color: readonly [number, number, number];
  x: number;
  y: number;
  w: number;
  d: number;
  zBase: number;
  h: number;
}

interface WallRoof {
  wall: PbrMaterialId;
  roof: PbrMaterialId;
}

const DEFAULT: WallRoof = {
  wall: "white_grey_concrete_rough",
  roof: "dark_grey_metal_roof",
};

const BY_KIND: Record<string, WallRoof> = {
  town_hall: { wall: "pale_stone_masonry", roof: "slate_roof" },
  house: { wall: "dark_red_brick", roof: "red_clay_tiles" },
  church: { wall: "pale_stone_masonry", roof: "slate_roof" },
  market: { wall: "dark_red_wood", roof: "canvas_awning" },
  yard: { wall: "cream_stucco", roof: "corrugated_metal" },
  car_park: { wall: "dark_grey_tarmac", roof: "dark_grey_tarmac" },
  dock: { wall: "dark_timber", roof: "dark_timber" },
  fishboat: { wall: "boat_hull_red", roof: "dark_grey_metal_roof" },
  farm: { wall: "farm_crops", roof: "farm_crops" },
  factory: { wall: "white_grey_concrete_rough", roof: "corrugated_metal" },
  shopping_mall: { wall: "white_plaster", roof: "dark_grey_metal_roof" },
  dentist: { wall: "white_plaster", roof: "teal_painted_metal" },
  hospital: { wall: "white_plaster", roof: "dark_grey_metal_roof" },
  fire_services: { wall: "dark_red_brick", roof: "red_painted_metal" },
  police: { wall: "pale_stone_masonry", roof: "navy_painted_metal" },
  park: { wall: "park_lawn", roof: "park_lawn" },
  cinema: { wall: "charcoal_plaster", roof: "dark_grey_metal_roof" },
  stadium: { wall: "white_grey_concrete_rough", roof: "dark_grey_metal_roof" },
  tourist_ship: { wall: "marine_white", roof: "dark_grey_metal_roof" },
  car_mechanic: { wall: "white_grey_concrete_rough", roof: "corrugated_metal" },
};

const mat = (id: PbrMaterialId): number => PBR_MATERIAL_INDEX[id];
const isRed = (c: readonly [number, number, number]): boolean => c[0] > 0.6 && c[1] < 0.25;
const isWhite = (c: readonly [number, number, number]): boolean => c[0] > 0.8 && c[1] > 0.8 && c[2] > 0.78;
const isGreen = (c: readonly [number, number, number]): boolean => c[1] > c[0] * 1.05 && c[1] > c[2] * 1.05;
const isDark = (c: readonly [number, number, number]): boolean => c[0] < 0.4 && c[1] < 0.4 && c[2] < 0.42;

/** The material layer index for one canonical template part. */
export function materialForPart(kind: string, part: MaterialPart, isRoof: boolean): number {
  const c = part.color;

  if (kind === "farm") return mat("farm_crops");
  if (kind === "park") {
    if (part.h <= 0.1) return mat("park_lawn");
    if (!isGreen(c)) return mat("dark_timber");
    return mat("dark_green_grass");
  }

  if (kind === "car_park") {
    if (isWhite(c)) return mat("white_paint");
    if (part.h > 0.3) return mat("white_plaster");
    return mat("dark_grey_tarmac");
  }

  if (kind === "market") {
    if (isRoof) return mat("canvas_awning");
    if (part.w <= 0.65 && part.d <= 0.65) return mat("pale_stone_masonry");
    if (part.w <= 1.0 && part.d <= 1.0 && part.h >= 0.5) return mat("dark_timber");
    return mat("dark_red_wood");
  }

  if (kind === "factory") {
    if (isRoof) return part.zBase > 2.0 ? mat("dark_grey_metal_roof") : mat("corrugated_metal");
    if (part.h > 2.0) return mat("dark_red_brick");
    if (isDark(c)) return mat("corrugated_metal");
    return mat("white_grey_concrete_rough");
  }

  if (kind === "shopping_mall") {
    if (isRoof) return mat("dark_grey_metal_roof");
    // flanking towers are plaster with windows; central atrium is glass
    if (part.w < 2.0 && part.h > 1.5) return mat("white_plaster");
    if (part.h > 1.2) return mat("window_glass");
    if (isDark(c)) return mat("dark_grey_metal_roof");
    return mat("white_plaster");
  }

  if (kind === "hospital") {
    if (isRed(c)) return mat("red_painted_metal");
    return isRoof ? mat("dark_grey_metal_roof") : mat("white_plaster");
  }

  if (kind === "fire_services") {
    if (isRoof || isRed(c)) return mat("red_painted_metal");
    return mat("dark_red_brick");
  }

  if (kind === "cinema") {
    if (isRoof) return mat("dark_grey_metal_roof");
    if (c[0] > 0.8 && c[1] > 0.65 && c[2] < 0.5) return mat("gold_trim");
    return mat("charcoal_plaster");
  }

  if (kind === "stadium") {
    if (isRoof) return mat("dark_grey_metal_roof");
    if (isGreen(c)) return mat("stadium_pitch");
    if (part.w <= 0.6 && part.h > 1.5) return mat("corrugated_metal");
    return mat("white_grey_concrete_rough");
  }

  if (kind === "dock") return mat("dark_timber");

  if (kind === "fishboat") {
    if (isRoof) return mat("dark_grey_metal_roof");
    if (isWhite(c)) return mat("marine_white");
    if (c[0] > 0.5 && c[1] < 0.28) return mat("boat_hull_red");
    return mat("dark_timber");
  }

  if (kind === "tourist_ship") {
    if (isRoof) return mat("dark_grey_metal_roof");
    if (isWhite(c)) return mat("marine_white");
    if (c[2] > c[0] * 1.4) return mat("boat_hull_blue");
    if (isRed(c)) return mat("red_painted_metal");
    if (isDark(c)) return mat("dark_grey_metal_roof");
    return mat("dark_timber");
  }

  if (kind === "car_mechanic") {
    if (isRoof || isDark(c)) return mat("corrugated_metal");
    return mat("white_grey_concrete_rough");
  }

  const pair = BY_KIND[kind] ?? DEFAULT;
  return mat(isRoof ? pair.roof : pair.wall);
}

/** Fallback material for a building-site pad before the real work rises. */
export function materialForSite(_kind: string): number {
  return mat("white_grey_concrete_rough");
}

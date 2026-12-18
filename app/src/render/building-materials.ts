/**
 * Which PBR material each building part uses.
 *
 * Town Hall: white-grey smooth concrete walls + dark metal roof.
 * House: dark red brick walls + dark metal roof.
 * Other kinds get a sensible default from the same material palette; a
 * few ground-cover parts (farm soil/crops, park lawn, stadium pitch,
 * car-park tarmac) override the wall material.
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
  wall: "white_grey_concrete_smooth",
  roof: "dark_grey_metal_roof",
};

const BY_KIND: Record<string, WallRoof> = {
  town_hall: { wall: "white_grey_concrete_smooth", roof: "dark_grey_metal_roof" },
  house: { wall: "dark_red_brick", roof: "dark_grey_metal_roof" },
  church: { wall: "white_grey_concrete_smooth", roof: "dark_grey_metal_roof" },
  market: { wall: "dark_red_wood", roof: "dark_grey_metal_roof" },
  yard: { wall: "dark_red_wood", roof: "dark_grey_metal_roof" },
  car_park: { wall: "dark_grey_tarmac", roof: "dark_grey_tarmac" },
  dock: { wall: "dark_red_wood", roof: "dark_red_wood" },
  fishboat: { wall: "dark_red_wood", roof: "dark_grey_metal_roof" },
  farm: { wall: "plains_grains", roof: "plains_grains" },
  factory: { wall: "white_grey_concrete_rough", roof: "dark_grey_metal_roof" },
  shopping_mall: { wall: "white_grey_concrete_smooth", roof: "dark_grey_metal_roof" },
  dentist: { wall: "white_grey_concrete_smooth", roof: "dark_grey_metal_roof" },
  hospital: { wall: "white_grey_concrete_smooth", roof: "dark_grey_metal_roof" },
  fire_services: { wall: "white_grey_concrete_rough", roof: "dark_grey_metal_roof" },
  police: { wall: "white_grey_concrete_rough", roof: "dark_grey_metal_roof" },
  park: { wall: "dark_green_grass", roof: "dark_green_grass" },
  cinema: { wall: "white_grey_concrete_rough", roof: "dark_grey_metal_roof" },
  stadium: { wall: "white_grey_concrete_rough", roof: "dark_grey_metal_roof" },
  tourist_ship: { wall: "dark_red_wood", roof: "dark_grey_metal_roof" },
  car_mechanic: { wall: "white_grey_concrete_rough", roof: "dark_grey_metal_roof" },
};

/** The material layer index for one canonical template part. */
export function materialForPart(kind: string, part: MaterialPart, isRoof: boolean): number {
  // Ground-cover overrides: farm = plains/grains; stadium pitch/bushes =
  // grass; car parks = tarmac.
  if (kind === "farm") {
    return PBR_MATERIAL_INDEX.plains_grains;
  }
  if (kind === "park") {
    return PBR_MATERIAL_INDEX.dark_green_grass;
  }
  if (kind === "stadium") {
    const [r, g, b] = part.color;
    if (g > r * 1.05 && g > b * 1.05) return PBR_MATERIAL_INDEX.dark_green_grass;
  }
  if (kind === "fishboat" || kind === "tourist_ship") {
    const [r, g, b] = part.color;
    if (r > 0.75 && g > 0.75 && b > 0.75) return PBR_MATERIAL_INDEX.white_grey_concrete_smooth;
  }
  const pair = BY_KIND[kind] ?? DEFAULT;
  return PBR_MATERIAL_INDEX[isRoof ? pair.roof : pair.wall];
}

/** Fallback material for a building-site pad before the real work rises. */
export function materialForSite(kind: string): number {
  const pair = BY_KIND[kind] ?? DEFAULT;
  return PBR_MATERIAL_INDEX[pair.wall];
}

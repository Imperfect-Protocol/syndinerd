export type PbrMaterialId =
  | "dark_red_brick"
  | "dark_grey_metal_roof"
  | "white_grey_concrete_smooth"
  | "white_grey_concrete_rough"
  | "plains_grains"
  | "dark_red_wood"
  | "dark_grey_tarmac"
  | "dark_brown_mud"
  | "dark_green_grass"
  | "dark_blue_wavy_water"
  | "window_glass"
  | "pale_stone_masonry"
  | "red_clay_tiles"
  | "slate_roof"
  | "corrugated_metal"
  | "white_plaster"
  | "cream_stucco"
  | "dark_timber"
  | "canvas_awning"
  | "farm_crops"
  | "park_lawn"
  | "stadium_pitch"
  | "boat_hull_red"
  | "boat_hull_blue"
  | "marine_white"
  | "red_painted_metal"
  | "navy_painted_metal"
  | "gold_trim"
  | "charcoal_plaster"
  | "teal_painted_metal"
  | "white_paint"
  | "weathered_stain";

export const PBR_MATERIAL_IDS: PbrMaterialId[] = [
  "dark_red_brick",
  "dark_grey_metal_roof",
  "white_grey_concrete_smooth",
  "white_grey_concrete_rough",
  "plains_grains",
  "dark_red_wood",
  "dark_grey_tarmac",
  "dark_brown_mud",
  "dark_green_grass",
  "dark_blue_wavy_water",
  "window_glass",
  "pale_stone_masonry",
  "red_clay_tiles",
  "slate_roof",
  "corrugated_metal",
  "white_plaster",
  "cream_stucco",
  "dark_timber",
  "canvas_awning",
  "farm_crops",
  "park_lawn",
  "stadium_pitch",
  "boat_hull_red",
  "boat_hull_blue",
  "marine_white",
  "red_painted_metal",
  "navy_painted_metal",
  "gold_trim",
  "charcoal_plaster",
  "teal_painted_metal",
  "white_paint",
  "weathered_stain",
];

export const PBR_MATERIAL_INDEX: Record<PbrMaterialId, number> =
  Object.fromEntries(PBR_MATERIAL_IDS.map((id, i) => [id, i])) as Record<PbrMaterialId, number>;

export const PBR_TEXTURE_SIZE = 48;
/** Feature maps are two stacked 48×48 layouts: side walls (top) and
 *  front walls with doors (bottom). */
export const PBR_FEATURE_WIDTH = 48;
export const PBR_FEATURE_HEIGHT = 96;

export interface PbrMaterialDefinition {
  id: PbrMaterialId;
  label: string;
  albedo: string;
  normal: string;
  roughness: string;
}

import { rect, scatter } from "./primitives";
import { PBR_MATERIAL_INDEX, type PbrMaterialId } from "./types";

const featureSvg = (body: string): string =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="48" height="96" viewBox="0 0 48 96" shape-rendering="crispEdges">${body}</svg>`;
const featureColor = (id: PbrMaterialId): string => {
  const v = PBR_MATERIAL_INDEX[id] * 8;
  const h = v.toString(16).padStart(2, "0");
  return `#${h}${h}${h}`;
};
const featureConst = (id: PbrMaterialId): string =>
  featureSvg(rect(0, 0, 48, 96, featureColor(id)));
const stainPatches = (
  parts: string[], seed: number, count: number, y0: number, y1: number,
): void => {
  for (const [x, y, s] of scatter(count, seed)) {
    const px = Math.floor(x) % 47;
    const py = y0 + (Math.floor(y) % Math.max(1, y1 - y0 - 2));
    const w = 1 + (Math.floor(s * 2) % 2);
    const h = 1 + (Math.floor(s * 3) % 3);
    parts.push(rect(px, py, w, h, featureColor("weathered_stain")));
  }
};
const featureStained = (id: PbrMaterialId, seed: number, count: number): string => {
  const parts = [rect(0, 0, 48, 96, featureColor(id))];
  stainPatches(parts, seed, count, 0, 46);
  stainPatches(parts, seed + 17, count, 48, 94);
  return featureSvg(parts.join(""));
};
const featureWindow = (
  parts: string[], x: number, y: number, w: number, h: number, frame: PbrMaterialId,
): void => {
  parts.push(rect(x, y, w, h, featureColor(frame)));
  parts.push(rect(x + 1, y + 1, w - 2, h - 2, featureColor("window_glass")));
  if (w >= 10) parts.push(rect(x + Math.floor(w / 2) - 1, y + 1, 2, h - 2, featureColor(frame)));
  if (h >= 12) parts.push(rect(x + 1, y + Math.floor(h / 2) - 1, w - 2, 2, featureColor(frame)));
};
const featureWall = (
  base: PbrMaterialId,
  frame: PbrMaterialId,
  door: PbrMaterialId,
  doorFrame: PbrMaterialId,
  knob: PbrMaterialId,
  glazed = false,
): string => {
  const parts = [rect(0, 0, 48, 96, featureColor(base))];
  const seed = PBR_MATERIAL_INDEX[base] * 31 + 41;
  stainPatches(parts, seed, 18, 0, 46);
  stainPatches(parts, seed + 19, 22, 48, 94);
  // Side-wall layout (top half): two windows.
  featureWindow(parts, 7, 12, 14, 22, frame);
  featureWindow(parts, 27, 12, 14, 22, frame);
  // Front-wall layout (bottom half): windows + entrance door.
  const o = 48;
  featureWindow(parts, 3, o + 13, 10, 18, frame);
  featureWindow(parts, 35, o + 13, 10, 18, frame);
  parts.push(rect(17, o + 18, 14, 29, featureColor(doorFrame)));
  parts.push(rect(19, o + 20, 10, 27, featureColor(door)));
  parts.push(rect(23, o + 20, 2, 27, featureColor(doorFrame)));
  if (!glazed) parts.push(rect(19, o + 32, 10, 2, featureColor(doorFrame)));
  parts.push(rect(26, o + 34, 2, 2, featureColor(knob)));
  return featureSvg(parts.join(""));
};
const featurePortholes = (base: PbrMaterialId, frame: PbrMaterialId): string => {
  const parts = [rect(0, 0, 48, 96, featureColor(base))];
  stainPatches(parts, 211, 14, 0, 46);
  stainPatches(parts, 229, 16, 48, 94);
  for (const o of [0, 48]) {
    parts.push(rect(0, o + 44, 48, 4, featureColor("red_painted_metal")));
    for (const x of [6, 20, 34]) {
      parts.push(rect(x, o + 16, 9, 9, featureColor(frame)));
      parts.push(rect(x + 2, o + 18, 5, 5, featureColor("window_glass")));
    }
  }
  return featureSvg(parts.join(""));
};
const featureHull = (base: PbrMaterialId): string => {
  const parts = [rect(0, 0, 48, 96, featureColor(base))];
  stainPatches(parts, 241, 16, 0, 46);
  stainPatches(parts, 257, 18, 48, 94);
  for (const o of [0, 48]) {
    parts.push(rect(0, o + 40, 48, 8, featureColor("white_paint")));
    parts.push(rect(0, o + 39, 48, 1, featureColor("navy_painted_metal")));
    parts.push(rect(0, o + 0, 48, 3, featureColor("dark_timber")));
  }
  return featureSvg(parts.join(""));
};
const featureSkylight = (base: PbrMaterialId): string => {
  const parts = [rect(0, 0, 48, 96, featureColor(base))];
  stainPatches(parts, 271, 20, 0, 46);
  stainPatches(parts, 283, 18, 48, 94);
  parts.push(rect(18, 18, 12, 12, featureColor("dark_timber")));
  parts.push(rect(20, 20, 8, 8, featureColor("window_glass")));
  return featureSvg(parts.join(""));
};
const featurePitch = (): string => {
  const parts = [rect(0, 0, 48, 96, featureColor("stadium_pitch"))];
  stainPatches(parts, 293, 18, 0, 46);
  stainPatches(parts, 307, 18, 48, 94);
  const line = featureColor("white_paint");
  for (const o of [0, 48]) {
    parts.push(rect(2, o + 2, 44, 2, line));
    parts.push(rect(2, o + 44, 44, 2, line));
    parts.push(rect(2, o + 2, 2, 44, line));
    parts.push(rect(44, o + 2, 2, 44, line));
    parts.push(rect(23, o + 2, 2, 44, line));
    parts.push(rect(13, o + 2, 2, 9, line));
    parts.push(rect(33, o + 2, 2, 9, line));
    parts.push(rect(13, o + 11, 22, 2, line));
    parts.push(rect(13, o + 37, 2, 9, line));
    parts.push(rect(33, o + 37, 2, 9, line));
    parts.push(rect(13, o + 35, 22, 2, line));
  }
  return featureSvg(parts.join(""));
};
const featureParkPath = (): string => {
  const parts = [rect(0, 0, 48, 96, featureColor("park_lawn"))];
  stainPatches(parts, 317, 16, 0, 46);
  stainPatches(parts, 331, 16, 48, 94);
  parts.push(rect(21, 0, 6, 48, featureColor("pale_stone_masonry")));
  parts.push(rect(0, 21, 48, 6, featureColor("pale_stone_masonry")));
  return featureSvg(parts.join(""));
};

export const PBR_FEATURES: Record<PbrMaterialId, string> = {
  dark_red_brick: featureWall("dark_red_brick", "dark_timber", "dark_red_wood", "dark_timber", "gold_trim"),
  dark_grey_metal_roof: featureStained("dark_grey_metal_roof", 801, 12),
  white_grey_concrete_smooth: featureWall("white_grey_concrete_smooth", "dark_grey_metal_roof", "window_glass", "dark_grey_metal_roof", "gold_trim", true),
  white_grey_concrete_rough: featureWall("white_grey_concrete_rough", "dark_grey_metal_roof", "corrugated_metal", "dark_grey_metal_roof", "dark_grey_metal_roof"),
  plains_grains: featureStained("plains_grains", 811, 12),
  dark_red_wood: featureStained("dark_red_wood", 821, 12),
  dark_grey_tarmac: featureStained("dark_grey_tarmac", 831, 10),
  dark_brown_mud: featureStained("dark_brown_mud", 841, 12),
  dark_green_grass: featureStained("dark_green_grass", 851, 14),
  dark_blue_wavy_water: featureConst("dark_blue_wavy_water"),
  window_glass: featureConst("window_glass"),
  pale_stone_masonry: featureWall("pale_stone_masonry", "dark_timber", "dark_red_wood", "dark_timber", "gold_trim"),
  red_clay_tiles: featureSkylight("red_clay_tiles"),
  slate_roof: featureStained("slate_roof", 861, 16),
  corrugated_metal: featureStained("corrugated_metal", 871, 18),
  white_plaster: featureWall("white_plaster", "dark_grey_metal_roof", "window_glass", "dark_grey_metal_roof", "gold_trim", true),
  cream_stucco: featureWall("cream_stucco", "dark_timber", "dark_timber", "dark_timber", "dark_grey_metal_roof"),
  dark_timber: featureStained("dark_timber", 881, 16),
  canvas_awning: featureStained("canvas_awning", 891, 10),
  farm_crops: featureStained("farm_crops", 901, 12),
  park_lawn: featureParkPath(),
  stadium_pitch: featurePitch(),
  boat_hull_red: featureHull("boat_hull_red"),
  boat_hull_blue: featureHull("boat_hull_blue"),
  marine_white: featurePortholes("marine_white", "navy_painted_metal"),
  red_painted_metal: featureStained("red_painted_metal", 911, 14),
  navy_painted_metal: featureStained("navy_painted_metal", 921, 14),
  gold_trim: featureConst("gold_trim"),
  charcoal_plaster: featureWall("charcoal_plaster", "gold_trim", "window_glass", "gold_trim", "gold_trim", true),
  teal_painted_metal: featureStained("teal_painted_metal", 931, 14),
  white_paint: featureStained("white_paint", 941, 10),
  weathered_stain: featureConst("weathered_stain"),
};

/** Specular glare strength per material: 0 = matte (no glare). */
export const PBR_SPECULAR: Record<PbrMaterialId, number> = {
  dark_red_brick: 0,
  dark_grey_metal_roof: 1,
  white_grey_concrete_smooth: 0,
  white_grey_concrete_rough: 0,
  plains_grains: 0,
  dark_red_wood: 0,
  dark_grey_tarmac: 0,
  dark_brown_mud: 0,
  dark_green_grass: 0,
  dark_blue_wavy_water: 0,
  window_glass: 1,
  pale_stone_masonry: 0,
  red_clay_tiles: 0.65,
  slate_roof: 0.75,
  corrugated_metal: 0.9,
  white_plaster: 0,
  cream_stucco: 0,
  dark_timber: 0,
  canvas_awning: 0,
  farm_crops: 0,
  park_lawn: 0,
  stadium_pitch: 0,
  boat_hull_red: 0.7,
  boat_hull_blue: 0.7,
  marine_white: 0.5,
  red_painted_metal: 0.85,
  navy_painted_metal: 0.85,
  gold_trim: 1,
  charcoal_plaster: 0,
  teal_painted_metal: 0.85,
  white_paint: 0.35,
  weathered_stain: 0,
};

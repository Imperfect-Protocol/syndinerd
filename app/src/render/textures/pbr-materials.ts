/**
 * PBR material definitions, authored as SVG maps.
 *
 * Every material ships three 48×48 SVG maps:
 *   - albedo (base colour pattern)
 *   - normal (tangent-space normal map, flat = rgb(128,128,255))
 *   - roughness (grayscale: dark = smooth/shiny, light = rough/matte)
 *
 * The app rasterizes each SVG once at page load through the browser seam
 * (`rasterizeSvg`) at 48×48 and uploads them into three GPU texture
 * arrays (albedo / normal / roughness); the renderer never rasterizes
 * textures again.
 */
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

const svg = (body: string): string =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 48 48">${body}</svg>`;
const rect = (x: number, y: number, w: number, h: number, fill: string, extra = ""): string =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}" ${extra}/>`;
const line = (x1: number, y1: number, x2: number, y2: number, stroke: string, width = 1, extra = ""): string =>
  `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${stroke}" stroke-width="${width}" ${extra}/>`;
const dot = (x: number, y: number, r: number, fill: string, extra = ""): string =>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" ${extra}/>`;
const path = (d: string, stroke: string, width: number, extra = ""): string =>
  `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${width}" ${extra}/>`;

/** Deterministic scatter helper (stable across renders). */
function scatter(count: number, seed: number): Array<[number, number, number]> {
  const out: Array<[number, number, number]> = [];
  let h = seed >>> 0;
  for (let i = 0; i < count; i++) {
    h = (Math.imul(h, 1664525) + 1013904223) >>> 0;
    const x = (h % 480) / 10;
    h = (Math.imul(h, 1664525) + 1013904223) >>> 0;
    const y = (h % 480) / 10;
    h = (Math.imul(h, 1664525) + 1013904223) >>> 0;
    out.push([x, y, 0.5 + (h % 10) / 10]);
  }
  return out;
}

const N = (r: number, g: number, b = 255): string =>
  `rgb(${Math.max(0, Math.min(255, Math.round(r)))},${Math.max(0, Math.min(255, Math.round(g)))},${Math.max(0, Math.min(255, Math.round(b)))})`;
const FLAT_N = N(128, 128);

// --- dark red brick -------------------------------------------------------
const brickAlbedo = (() => {
  const parts = [rect(0, 0, 48, 48, "#3c2422")];
  const colors = ["#6f2f29", "#74342d", "#662a25", "#7a3830"];
  for (let row = 0; row < 4; row++) {
    const y = row * 12;
    const off = row % 2 === 0 ? 0 : -12;
    for (let col = 0; col < 3; col++) {
      const x = off + col * 24 + 1;
      parts.push(rect(x, y + 1, 22, 10, colors[(row + col) % colors.length]));
      parts.push(rect(x, y + 1, 22, 2, "#ffffff", `opacity="0.10"`));
      parts.push(rect(x, y + 9, 22, 2, "#000000", `opacity="0.18"`));
    }
  }
  return svg(parts.join(""));
})();

const brickNormal = (() => {
  const parts = [rect(0, 0, 48, 48, FLAT_N)];
  for (let row = 0; row < 4; row++) {
    const y = row * 12;
    parts.push(rect(0, y, 48, 1.5, N(106, 128)));
    const off = row % 2 === 0 ? 0 : 12;
    for (let x = off; x < 48; x += 24) {
      parts.push(rect(x, y, 1.5, 12, N(128, 106)));
    }
    parts.push(rect(0, y + 2, 48, 1, N(140, 130)));
  }
  return svg(parts.join(""));
})();

const brickRough = (() => {
  const parts = [rect(0, 0, 48, 48, "#b4b4b4")];
  for (let row = 0; row < 4; row++) {
    parts.push(rect(0, row * 12, 48, 1.5, "#e2e2e2"));
    const off = row % 2 === 0 ? 0 : 12;
    for (let x = off; x < 48; x += 24) parts.push(rect(x, row * 12, 1.5, 12, "#e2e2e2"));
  }
  for (const [x, y, s] of scatter(26, 7)) {
    parts.push(dot(x, y, s, s > 1.1 ? "#c4c4c4" : "#9e9e9e", `opacity="0.5"`));
  }
  return svg(parts.join(""));
})();

// --- dark grey metal roof -------------------------------------------------
const metalAlbedo = (() => {
  const parts = [rect(0, 0, 48, 48, "#3b4046")];
  for (let x = 0; x < 48; x += 8) {
    parts.push(rect(x, 0, 1.5, 48, "#2c3137"));
    parts.push(rect(x + 2, 0, 1.5, 48, "#4b525a"));
    parts.push(rect(x + 4, 0, 4, 48, "#383d43"));
  }
  for (let y = 0; y < 48; y += 12) parts.push(rect(0, y, 48, 0.8, "#2f343a"));
  for (const [x, y] of scatter(18, 19)) parts.push(line(x, y, x + 4, y + 0.5, "#6a727b", 0.6, `opacity="0.45"`));
  return svg(parts.join(""));
})();

const metalNormal = (() => {
  const parts = [rect(0, 0, 48, 48, FLAT_N)];
  for (let x = 0; x < 48; x += 8) {
    parts.push(rect(x, 0, 2, 48, N(158, 128)));
    parts.push(rect(x + 2, 0, 2, 48, N(128, 128)));
    parts.push(rect(x + 4, 0, 2, 48, N(98, 128)));
    parts.push(rect(x + 6, 0, 2, 48, N(128, 128)));
  }
  for (let y = 0; y < 48; y += 12) parts.push(rect(0, y, 48, 1, N(128, 112)));
  return svg(parts.join(""));
})();

const metalRough = (() => {
  const parts = [rect(0, 0, 48, 48, "#4a4a4a")];
  for (let x = 0; x < 48; x += 8) {
    parts.push(rect(x, 0, 1.5, 48, "#6c6c6c"));
    parts.push(rect(x + 2, 0, 2, 48, "#383838"));
  }
  for (const [x, y] of scatter(22, 31)) parts.push(line(x, y, x + 5, y + 1, "#8a8a8a", 0.6, `opacity="0.6"`));
  return svg(parts.join(""));
})();

// --- white grey concrete smooth ------------------------------------------
const smoothConcreteAlbedo = (() => {
  const parts = [rect(0, 0, 48, 48, "#cfd1d2")];
  for (const [x, y, s] of scatter(42, 41)) {
    parts.push(dot(x, y, s * 0.7, s > 1.1 ? "#d8dadb" : "#c5c7c9", `opacity="0.55"`));
  }
  parts.push(line(4, 15, 22, 14.5, "#bcbec0", 0.7, `opacity="0.5"`));
  parts.push(line(26, 36, 43, 35.5, "#bcbec0", 0.7, `opacity="0.4"`));
  return svg(parts.join(""));
})();

const smoothConcreteNormal = (() => {
  const parts = [rect(0, 0, 48, 48, FLAT_N)];
  for (const [x, y, s] of scatter(20, 43)) {
    parts.push(dot(x, y, s * 1.6, s > 1.1 ? N(134, 130) : N(122, 126), `opacity="0.6"`));
  }
  return svg(parts.join(""));
})();

const smoothConcreteRough = (() => {
  const parts = [rect(0, 0, 48, 48, "#707070")];
  for (const [x, y, s] of scatter(34, 47)) {
    parts.push(dot(x, y, s * 0.8, s > 1.1 ? "#7a7a7a" : "#666666", `opacity="0.6"`));
  }
  return svg(parts.join(""));
})();

// --- white grey concrete rough -------------------------------------------
const roughConcreteAlbedo = (() => {
  const parts = [rect(0, 0, 48, 48, "#c4c6c7")];
  for (const [x, y, s] of scatter(90, 53)) {
    parts.push(dot(x, y, s * 0.8, s > 1.15 ? "#d6d8d9" : "#aeb1b3", `opacity="0.7"`));
  }
  for (let i = 0; i < 10; i++) {
    parts.push(line(i * 5, (i * 11) % 48, i * 5 + 3, ((i * 11) % 48) + 2, "#9ea1a3", 0.7, `opacity="0.45"`));
  }
  return svg(parts.join(""));
})();

const roughConcreteNormal = (() => {
  const parts = [rect(0, 0, 48, 48, FLAT_N)];
  for (const [x, y, s] of scatter(64, 59)) {
    const dx = s > 1.1 ? 10 : -10;
    parts.push(dot(x, y, s * 1.3, N(128 + dx, 128 - dx * 0.6), `opacity="0.75"`));
  }
  return svg(parts.join(""));
})();

const roughConcreteRough = (() => {
  const parts = [rect(0, 0, 48, 48, "#d0d0d0")];
  for (const [x, y, s] of scatter(70, 61)) {
    parts.push(dot(x, y, s * 0.8, s > 1.15 ? "#e2e2e2" : "#b8b8b8", `opacity="0.7"`));
  }
  return svg(parts.join(""));
})();

// --- plains / grains ------------------------------------------------------
const grainsAlbedo = (() => {
  const parts = [rect(0, 0, 48, 48, "#7b6a3b")];
  for (let row = 0; row < 8; row++) {
    const y = row * 6;
    parts.push(rect(0, y, 48, 4, row % 2 === 0 ? "#b9a653" : "#9fa14e"));
    for (let x = 0; x < 48; x += 3) {
      const off = ((row * 7 + x) % 5) - 2;
      parts.push(line(x + 1, y + 0.5, x + 1 + off * 0.3, y + 3.5, "#e0cf78", 0.7, `opacity="0.65"`));
    }
  }
  for (let y = 0; y < 48; y += 6) parts.push(rect(0, y + 4, 48, 2, "#6a5a31"));
  return svg(parts.join(""));
})();

const grainsNormal = (() => {
  const parts = [rect(0, 0, 48, 48, FLAT_N)];
  for (let row = 0; row < 8; row++) {
    const y = row * 6;
    parts.push(rect(0, y, 48, 2, N(128, 144)));
    parts.push(rect(0, y + 4, 48, 2, N(128, 112)));
    for (let x = 0; x < 48; x += 3) parts.push(dot(x + 1, y + 2, 0.7, N(132, 128)));
  }
  return svg(parts.join(""));
})();

const grainsRough = (() => {
  const parts = [rect(0, 0, 48, 48, "#c0c0c0")];
  for (let row = 0; row < 8; row++) {
    parts.push(rect(0, row * 6, 48, 4, row % 2 === 0 ? "#b2b2b2" : "#cacaca"));
    parts.push(rect(0, row * 6 + 4, 48, 2, "#dcdcdc"));
  }
  return svg(parts.join(""));
})();

// --- warm brown wood (formerly too brick-red) -----------------------------
const woodAlbedo = (() => {
  const parts = [rect(0, 0, 48, 48, "#784532")];
  for (let row = 0; row < 6; row++) {
    const y = row * 8;
    parts.push(rect(0, y, 48, 7, row % 2 === 0 ? "#834b36" : "#6f3e2c"));
    parts.push(rect(0, y + 7, 48, 1, "#48291d"));
    for (let i = 0; i < 5; i++) {
      const yy = y + 1 + ((row * 3 + i * 2) % 6);
      parts.push(line((i * 13 + row * 7) % 48, yy, ((i * 13 + row * 7) % 48) + 12, yy + 0.4,
        i % 2 ? "#a66c4c" : "#593323", 0.8, `opacity="0.7"`));
    }
  }
  parts.push(dot(14, 20, 2.2, "#4c2c1e"));
  parts.push(dot(34, 36, 1.8, "#4c2c1e"));
  return svg(parts.join(""));
})();

const woodNormal = (() => {
  const parts = [rect(0, 0, 48, 48, FLAT_N)];
  for (let row = 0; row < 6; row++) {
    const y = row * 8;
    parts.push(rect(0, y, 48, 1.2, N(128, 108)));
    parts.push(rect(0, y + 2, 48, 1, N(128, 140)));
    for (let i = 0; i < 4; i++) {
      const yy = y + 2 + ((row + i * 2) % 5);
      parts.push(line((i * 15 + row * 5) % 48, yy, ((i * 15 + row * 5) % 48) + 10, yy, N(122, 128), 0.7, `opacity="0.6"`));
    }
  }
  return svg(parts.join(""));
})();

const woodRough = (() => {
  const parts = [rect(0, 0, 48, 48, "#a2a2a2")];
  for (let row = 0; row < 6; row++) {
    parts.push(rect(0, row * 8 + 7, 48, 1, "#cecece"));
    for (let i = 0; i < 4; i++) {
      const yy = row * 8 + 2 + ((row + i * 2) % 5);
      parts.push(line((i * 15 + row * 5) % 48, yy, ((i * 15 + row * 5) % 48) + 10, yy, i % 2 ? "#b8b8b8" : "#8c8c8c", 0.8, `opacity="0.6"`));
    }
  }
  return svg(parts.join(""));
})();

// --- dark grey tarmac / asphalt ------------------------------------------
const tarmacAlbedo = (() => {
  const parts = [rect(0, 0, 48, 48, "#2f3236")];
  for (const [x, y, s] of scatter(110, 71)) {
    const fill = s > 1.3 ? "#4b5057" : s > 1.0 ? "#3d4147" : "#23262a";
    parts.push(dot(x, y, 0.45 + s * 0.25, fill, `opacity="0.85"`));
  }
  return svg(parts.join(""));
})();

const tarmacNormal = (() => {
  const parts = [rect(0, 0, 48, 48, FLAT_N)];
  for (const [x, y, s] of scatter(70, 73)) {
    const dx = s > 1.2 ? 14 : -14;
    parts.push(dot(x, y, 0.7 + s * 0.3, N(128 + dx, 128 - dx * 0.5), `opacity="0.7"`));
  }
  return svg(parts.join(""));
})();

const tarmacRough = (() => {
  const parts = [rect(0, 0, 48, 48, "#c8c8c8")];
  for (const [x, y, s] of scatter(80, 79)) {
    parts.push(dot(x, y, 0.6 + s * 0.25, s > 1.2 ? "#e0e0e0" : "#b0b0b0", `opacity="0.75"`));
  }
  return svg(parts.join(""));
})();

// --- dark brown mud -------------------------------------------------------
const mudAlbedo = (() => {
  const parts = [rect(0, 0, 48, 48, "#4a3526")];
  for (const [x, y, s] of scatter(38, 83)) {
    parts.push(dot(x, y, 1.2 + s * 1.4, s > 1.15 ? "#5c4431" : "#3b2a1e", `opacity="0.65"`));
  }
  for (let i = 0; i < 7; i++) {
    const x = (i * 13 + 5) % 44;
    const y = (i * 17 + 3) % 42;
    parts.push(line(x, y, x + 4, y + 3, "#2c1e15", 1, `opacity="0.55"`));
  }
  return svg(parts.join(""));
})();

const mudNormal = (() => {
  const parts = [rect(0, 0, 48, 48, FLAT_N)];
  for (const [x, y, s] of scatter(44, 89)) {
    const dx = s > 1.15 ? 18 : -18;
    const dy = s > 1.3 ? 12 : -10;
    parts.push(dot(x, y, 1.4 + s * 1.2, N(128 + dx, 128 + dy), `opacity="0.75"`));
  }
  return svg(parts.join(""));
})();

const mudRough = (() => {
  const parts = [rect(0, 0, 48, 48, "#dedede")];
  for (const [x, y, s] of scatter(36, 97)) {
    parts.push(dot(x, y, 1.4 + s * 1.3, s > 1.15 ? "#eeeeee" : "#b8b8b8", `opacity="0.7"`));
  }
  return svg(parts.join(""));
})();

// --- dark green grass -----------------------------------------------------
const grassAlbedo = (() => {
  const parts = [rect(0, 0, 48, 48, "#2f4a28")];
  for (const [x, y, s] of scatter(100, 101)) {
    const h = 2 + s * 2.2;
    parts.push(line(x, y, x + (s - 1) * 1.5, y - h, s > 1.15 ? "#436638" : s > 0.9 ? "#37542d" : "#263d21", 0.8, `opacity="0.85"`));
  }
  for (const [x, y] of scatter(16, 103)) parts.push(dot(x, y, 0.8, "#557a44", `opacity="0.5"`));
  return svg(parts.join(""));
})();

const grassNormal = (() => {
  const parts = [rect(0, 0, 48, 48, FLAT_N)];
  for (const [x, y, s] of scatter(70, 107)) {
    const dx = s > 1.1 ? 18 : -18;
    parts.push(line(x, y, x + (s - 1) * 1.5, y - 3, N(128 + dx, 128 + dx * 0.4), 0.8, `opacity="0.7"`));
  }
  return svg(parts.join(""));
})();

const grassRough = (() => {
  const parts = [rect(0, 0, 48, 48, "#d8d8d8")];
  for (const [x, y, s] of scatter(60, 109)) {
    parts.push(line(x, y, x, y - 3, s > 1.1 ? "#eeeeee" : "#c0c0c0", 0.8, `opacity="0.7"`));
  }
  return svg(parts.join(""));
})();

// --- dark blue grainy sparkling water ------------------------------------
const waterAlbedo = (() => {
  const parts = [rect(0, 0, 48, 48, "#14385c")];
  // faint broad swells under the sparkle grain
  for (let i = 0; i < 5; i++) {
    const y = i * 10 + 2;
    parts.push(path(`M0 ${y} Q12 ${y - 2} 24 ${y} T48 ${y}`, "#1d4a73", 1.1, `opacity="0.55"`));
  }
  // lots of tiny grainy glints
  for (const [x, y, s] of scatter(140, 311)) {
    const bright = s > 1.12;
    const r = 0.25 + (s - 0.5) * 0.42;
    parts.push(dot(x, y, r, bright ? "#dcf4ff" : "#74b1d8", `opacity="${(0.3 + (s - 0.5) * 0.55).toFixed(2)}"`));
  }
  // sharp small wave-tip slashes
  for (const [x, y, s] of scatter(30, 317)) {
    parts.push(line(x, y, x + 1.4 + s, y - 0.8, "#c5ecff", 0.45, `opacity="0.65"`));
  }
  return svg(parts.join(""));
})();

const waterNormal = (() => {
  const parts = [rect(0, 0, 48, 48, FLAT_N)];
  // dense sharp little normal grains / wave tips
  for (const [x, y, s] of scatter(170, 421)) {
    const dx = (s - 1.0) * 145;
    const dy = (((Math.floor(x * 7 + y * 13) % 17) - 8) / 8) * 115;
    parts.push(dot(x, y, 0.4 + (s - 0.5) * 0.7, N(128 + dx, 128 + dy), `opacity="0.92"`));
  }
  for (const [x, y, s] of scatter(42, 431)) {
    const bright = s > 1.0;
    parts.push(line(x, y, x + 1.3 + s, y - 0.8,
      N(bright ? 198 : 62, bright ? 98 : 162), 0.85, `opacity="0.9"`));
  }
  return svg(parts.join(""));
})();

const waterRough = (() => {
  const parts = [rect(0, 0, 48, 48, "#181818")];
  for (const [x, y, s] of scatter(150, 441)) {
    const v = Math.max(45, Math.min(245, Math.round(105 + (s - 0.5) * 260)));
    parts.push(dot(x, y, 0.28 + (s - 0.5) * 0.42, N(v, v, v), `opacity="0.82"`));
  }
  for (const [x, y, s] of scatter(28, 451)) {
    parts.push(line(x, y, x + 1.8 + s, y - 0.7, "#d4d4d4", 0.5, `opacity="0.75"`));
  }
  return svg(parts.join(""));
})();

// --- window glass --------------------------------------------------------
const glassAlbedo = (() => {
  const parts = [rect(0, 0, 48, 48, "#17324b")];
  for (let i = -48; i < 96; i += 14) {
    parts.push(line(i, 48, i + 48, 0, "#4d7ea3", 3, `opacity="0.28"`));
    parts.push(line(i + 5, 48, i + 53, 0, "#b7dcf2", 1, `opacity="0.35"`));
  }
  parts.push(rect(0, 0, 48, 48, "#0b1a2a", `opacity="0.22"`));
  return svg(parts.join(""));
})();

const glassNormal = (() => {
  const parts = [rect(0, 0, 48, 48, FLAT_N)];
  parts.push(rect(0, 0, 48, 2, N(118, 140)));
  parts.push(rect(0, 46, 48, 2, N(138, 116)));
  return svg(parts.join(""));
})();

const glassRough = (() => {
  const parts = [rect(0, 0, 48, 48, "#222222")];
  for (let i = -48; i < 96; i += 14) {
    parts.push(line(i, 48, i + 48, 0, "#383838", 2, `opacity="0.6"`));
  }
  return svg(parts.join(""));
})();

// --- pale stone masonry ---------------------------------------------------
const stoneAlbedo = (() => {
  const parts = [rect(0, 0, 48, 48, "#9d9687")];
  const tones = ["#d2cab7", "#c9c0ad", "#d8d0be", "#c3b9a5"];
  for (let row = 0; row < 6; row++) {
    const y = row * 8;
    const off = row % 2 === 0 ? 0 : -8;
    for (let col = 0; col < 4; col++) {
      const x = off + col * 16 + 1;
      parts.push(rect(x, y + 1, 14, 6, tones[(row + col) % tones.length]));
      parts.push(rect(x, y + 1, 14, 1, "#f0eadb", `opacity="0.28"`));
      parts.push(rect(x, y + 6, 14, 1, "#8d8575", `opacity="0.4"`));
    }
  }
  for (const [x, y, s] of scatter(34, 503)) parts.push(dot(x, y, s * 0.35, "#8b8374", `opacity="0.25"`));
  return svg(parts.join(""));
})();

const stoneNormal = (() => {
  const parts = [rect(0, 0, 48, 48, FLAT_N)];
  for (let row = 0; row < 6; row++) {
    const y = row * 8;
    parts.push(rect(0, y, 48, 1, N(112, 128)));
    parts.push(rect(0, y + 1, 48, 1, N(144, 128)));
    const off = row % 2 === 0 ? 0 : 8;
    for (let x = off; x < 48; x += 16) parts.push(rect(x, y, 1, 8, N(128, 112)));
  }
  return svg(parts.join(""));
})();

const stoneRough = (() => {
  const parts = [rect(0, 0, 48, 48, "#c2c2c2")];
  for (const [x, y, s] of scatter(44, 509)) parts.push(dot(x, y, s * 0.7, s > 1.1 ? "#d4d4d4" : "#a6a6a6", `opacity="0.5"`));
  return svg(parts.join(""));
})();

// --- red clay roof tiles --------------------------------------------------
const clayTilesAlbedo = (() => {
  const parts = [rect(0, 0, 48, 48, "#4c2019")];
  for (let row = 0; row < 8; row++) {
    const y = row * 6;
    const off = row % 2 === 0 ? 0 : 4;
    for (let x = off - 8; x < 48; x += 8) {
      const tone = (row + x) % 3 === 0 ? "#763428" : (row + x) % 3 === 1 ? "#5f281f" : "#6c2f24";
      parts.push(rect(x + 1, y, 6, 5, tone));
      parts.push(rect(x + 1, y, 1.5, 5, "#9b5542", `opacity="0.3"`));
      parts.push(rect(x + 6, y, 1, 5, "#35140f", `opacity="0.65"`));
    }
    parts.push(rect(0, y + 5, 48, 1, "#32130e", `opacity="0.6"`));
  }
  return svg(parts.join(""));
})();

const clayTilesNormal = (() => {
  const parts = [rect(0, 0, 48, 48, FLAT_N)];
  for (let row = 0; row < 8; row++) {
    const y = row * 6;
    parts.push(rect(0, y, 48, 1, N(128, 106)));
    const off = row % 2 === 0 ? 0 : 4;
    for (let x = off - 8; x < 48; x += 8) {
      parts.push(rect(x + 1, y, 1.5, 5, N(106, 128)));
      parts.push(rect(x + 4, y, 1.5, 5, N(150, 128)));
    }
  }
  return svg(parts.join(""));
})();

const clayTilesRough = (() => {
  const parts = [rect(0, 0, 48, 48, "#b0b0b0")];
  for (const [x, y, s] of scatter(46, 521)) parts.push(dot(x, y, s * 0.6, s > 1.1 ? "#c8c8c8" : "#969696", `opacity="0.55"`));
  return svg(parts.join(""));
})();

// --- slate roof -----------------------------------------------------------
const slateAlbedo = (() => {
  const parts = [rect(0, 0, 48, 48, "#2f3944")];
  const tones = ["#4b5865", "#414d59", "#556371", "#3b4753"];
  for (let row = 0; row < 6; row++) {
    const y = row * 8;
    const off = row % 2 === 0 ? 0 : 6;
    for (let x = off - 12; x < 48; x += 12) {
      parts.push(rect(x + 0.8, y, 10.4, 6.6, tones[(row * 2 + Math.abs(x)) % tones.length]));
      parts.push(rect(x + 0.8, y, 10.4, 1, "#71808f", `opacity="0.28"`));
      parts.push(rect(x + 0.8, y + 6, 10.4, 0.8, "#1e2630", `opacity="0.65"`));
    }
  }
  return svg(parts.join(""));
})();

const slateNormal = (() => {
  const parts = [rect(0, 0, 48, 48, FLAT_N)];
  for (let row = 0; row < 6; row++) {
    const y = row * 8;
    parts.push(rect(0, y, 48, 1, N(128, 112)));
    parts.push(rect(0, y + 6, 48, 1, N(128, 146)));
    const off = row % 2 === 0 ? 0 : 6;
    for (let x = off; x < 48; x += 12) parts.push(rect(x, y, 1, 7, N(116, 128)));
  }
  return svg(parts.join(""));
})();

const slateRough = (() => {
  const parts = [rect(0, 0, 48, 48, "#8a8a8a")];
  for (const [x, y, s] of scatter(40, 541)) parts.push(dot(x, y, s * 0.6, s > 1.1 ? "#a2a2a2" : "#747474", `opacity="0.5"`));
  return svg(parts.join(""));
})();

// --- corrugated metal -----------------------------------------------------
const corrugatedAlbedo = (() => {
  const parts = [rect(0, 0, 48, 48, "#666d74")];
  for (let x = 0; x < 48; x += 4) {
    parts.push(rect(x, 0, 1.2, 48, "#4c535a"));
    parts.push(rect(x + 1.2, 0, 1.2, 48, "#858d95"));
    parts.push(rect(x + 2.4, 0, 1.6, 48, "#6b7279"));
  }
  for (const [x, y] of scatter(26, 557)) parts.push(line(x, y, x + 3, y + 0.5, "#8a6a4f", 0.6, `opacity="0.45"`));
  return svg(parts.join(""));
})();

const corrugatedNormal = (() => {
  const parts = [rect(0, 0, 48, 48, FLAT_N)];
  for (let x = 0; x < 48; x += 4) {
    parts.push(rect(x, 0, 1.5, 48, N(168, 128)));
    parts.push(rect(x + 1.5, 0, 1.5, 48, N(128, 128)));
    parts.push(rect(x + 3, 0, 1, 48, N(92, 128)));
  }
  return svg(parts.join(""));
})();

const corrugatedRough = (() => {
  const parts = [rect(0, 0, 48, 48, "#6e6e6e")];
  for (let x = 0; x < 48; x += 4) parts.push(rect(x, 0, 1.2, 48, "#969696"));
  for (const [x, y] of scatter(24, 563)) parts.push(dot(x, y, 0.8, "#9a9a9a", `opacity="0.5"`));
  return svg(parts.join(""));
})();

// --- white plaster / cream stucco / charcoal plaster ----------------------
const plasterAlbedo = (base: string, hi: string, lo: string, seed: number): string => {
  const parts = [rect(0, 0, 48, 48, base)];
  for (const [x, y, s] of scatter(70, seed)) {
    parts.push(dot(x, y, 0.8 + s * 0.7, s > 1.1 ? hi : lo, `opacity="0.35"`));
  }
  parts.push(line(5, 12, 17, 12.4, lo, 0.5, `opacity="0.45"`));
  parts.push(line(30, 33, 42, 32.6, lo, 0.5, `opacity="0.4"`));
  return svg(parts.join(""));
};
const plasterNormal = (seed: number): string => {
  const parts = [rect(0, 0, 48, 48, FLAT_N)];
  for (const [x, y, s] of scatter(44, seed)) {
    parts.push(dot(x, y, 0.9 + s * 0.8, s > 1.1 ? N(136, 131) : N(120, 125), `opacity="0.5"`));
  }
  return svg(parts.join(""));
};
const plasterRough = (base: string, seed: number): string => {
  const parts = [rect(0, 0, 48, 48, base)];
  for (const [x, y, s] of scatter(38, seed)) {
    parts.push(dot(x, y, 0.8 + s * 0.6, s > 1.1 ? "#d6d6d6" : "#b4b4b4", `opacity="0.45"`));
  }
  return svg(parts.join(""));
};
const whitePlasterAlbedo = plasterAlbedo("#e3e1d9", "#f2f0e9", "#c9c7bf", 571);
const whitePlasterNormal = plasterNormal(577);
const whitePlasterRough = plasterRough("#c6c6c6", 581);
const creamStuccoAlbedo = plasterAlbedo("#d8c7a5", "#e8d9ba", "#b9a784", 587);
const creamStuccoNormal = plasterNormal(593);
const creamStuccoRough = plasterRough("#c0c0c0", 599);
const charcoalPlasterAlbedo = plasterAlbedo("#3e3c46", "#55515d", "#2c2a33", 601);
const charcoalPlasterNormal = plasterNormal(607);
const charcoalPlasterRough = plasterRough("#aeaeae", 613);

// --- dark timber ----------------------------------------------------------
const timberAlbedo = (() => {
  const parts = [rect(0, 0, 48, 48, "#4b3525")];
  for (let row = 0; row < 6; row++) {
    const y = row * 8;
    parts.push(rect(0, y, 48, 7, row % 2 === 0 ? "#523a29" : "#463021"));
    parts.push(rect(0, y + 7, 48, 1, "#2b1c12"));
    for (let i = 0; i < 4; i++) {
      const yy = y + 1 + ((row * 3 + i * 2) % 6);
      parts.push(line((i * 14 + row * 5) % 48, yy, ((i * 14 + row * 5) % 48) + 12, yy + 0.4,
        i % 2 ? "#6b4c35" : "#352318", 0.7, `opacity="0.65"`));
    }
    parts.push(dot((row * 17 + 9) % 48, y + 3, 0.8, "#2f2016", `opacity="0.7"`));
  }
  return svg(parts.join(""));
})();

const timberNormal = (() => {
  const parts = [rect(0, 0, 48, 48, FLAT_N)];
  for (let row = 0; row < 6; row++) {
    const y = row * 8;
    parts.push(rect(0, y, 48, 1, N(128, 108)));
    parts.push(rect(0, y + 1.5, 48, 1, N(128, 140)));
    for (let i = 0; i < 3; i++) parts.push(line((i * 17 + row * 5) % 48, y + 3 + i, ((i * 17 + row * 5) % 48) + 9, y + 3 + i, N(122, 128), 0.6, `opacity="0.5"`));
  }
  return svg(parts.join(""));
})();

const timberRough = (() => {
  const parts = [rect(0, 0, 48, 48, "#a6a6a6")];
  for (let row = 0; row < 6; row++) parts.push(rect(0, row * 8 + 7, 48, 1, "#d0d0d0"));
  for (const [x, y, s] of scatter(34, 617)) parts.push(dot(x, y, s * 0.6, "#8c8c8c", `opacity="0.4"`));
  return svg(parts.join(""));
})();

// --- striped canvas awning ------------------------------------------------
const awningAlbedo = (() => {
  const parts = [rect(0, 0, 48, 48, "#e6ddc7")];
  for (let x = 0; x < 48; x += 12) {
    parts.push(rect(x, 0, 6, 48, "#a23b32"));
    parts.push(rect(x + 6, 0, 6, 48, "#e6ddc7"));
  }
  for (let y = 0; y < 48; y += 4) parts.push(line(0, y, 48, y, "#000000", 0.4, `opacity="0.08"`));
  return svg(parts.join(""));
})();

const awningNormal = (() => {
  const parts = [rect(0, 0, 48, 48, FLAT_N)];
  for (let y = 0; y < 48; y += 4) parts.push(rect(0, y, 48, 0.8, N(128, 136)));
  return svg(parts.join(""));
})();

const awningRough = (() => {
  const parts = [rect(0, 0, 48, 48, "#d0d0d0")];
  for (let y = 0; y < 48; y += 4) parts.push(rect(0, y, 48, 0.8, "#e0e0e0"));
  return svg(parts.join(""));
})();

// --- farm crops -----------------------------------------------------------
const cropsAlbedo = (() => {
  const parts = [rect(0, 0, 48, 48, "#5c4730")];
  for (let row = 0; row < 8; row++) {
    const y = row * 6;
    const gold = row % 2 === 0;
    parts.push(rect(0, y + 1, 48, 3.6, gold ? "#b7a34e" : "#5c8a3a"));
    for (let x = 0; x < 48; x += 3) {
      const h = 2 + ((row * 7 + x * 3) % 3);
      parts.push(line(x + 1, y + 4, x + 1 + ((x + row) % 3 - 1) * 0.4, y + 4 - h,
        gold ? "#e2d17b" : "#86b55a", 0.7, `opacity="0.75"`));
    }
    parts.push(rect(0, y + 5, 48, 1, "#47351f", `opacity="0.7"`));
  }
  return svg(parts.join(""));
})();

const cropsNormal = (() => {
  const parts = [rect(0, 0, 48, 48, FLAT_N)];
  for (let row = 0; row < 8; row++) {
    const y = row * 6;
    parts.push(rect(0, y + 1, 48, 3, N(128, 146)));
    parts.push(rect(0, y + 5, 48, 1, N(128, 108)));
    for (let x = 0; x < 48; x += 3) parts.push(dot(x + 1, y + 2, 0.7, N(132, 128)));
  }
  return svg(parts.join(""));
})();

const cropsRough = (() => {
  const parts = [rect(0, 0, 48, 48, "#c4c4c4")];
  for (let row = 0; row < 8; row++) parts.push(rect(0, row * 6 + 5, 48, 1, "#dedede"));
  return svg(parts.join(""));
})();

// --- park lawn ------------------------------------------------------------
const parkLawnAlbedo = (() => {
  const parts = [rect(0, 0, 48, 48, "#3c5d2f")];
  for (const [x, y, s] of scatter(110, 631)) {
    parts.push(line(x, y, x + (s - 1) * 1.5, y - 2 - s * 2, s > 1.15 ? "#517a41" : "#2f4b26", 0.8, `opacity="0.85"`));
  }
  for (const [x, y, s] of scatter(22, 641)) {
    parts.push(dot(x, y, 0.6 + s * 0.25, s > 1.1 ? "#e8df9e" : "#d6d0dc", `opacity="0.85"`));
  }
  return svg(parts.join(""));
})();

const parkLawnNormal = (() => {
  const parts = [rect(0, 0, 48, 48, FLAT_N)];
  for (const [x, y, s] of scatter(74, 643)) {
    const dx = s > 1.1 ? 18 : -18;
    parts.push(line(x, y, x + (s - 1) * 1.5, y - 3, N(128 + dx, 128 + dx * 0.4), 0.8, `opacity="0.65"`));
  }
  return svg(parts.join(""));
})();

const parkLawnRough = (() => {
  const parts = [rect(0, 0, 48, 48, "#d4d4d4")];
  for (const [x, y, s] of scatter(60, 647)) parts.push(dot(x, y, 0.7, s > 1.1 ? "#e6e6e6" : "#bcbcbc", `opacity="0.6"`));
  return svg(parts.join(""));
})();

// --- stadium pitch --------------------------------------------------------
const pitchAlbedo = (() => {
  const parts = [rect(0, 0, 48, 48, "#2f6a2d")];
  for (let i = 0; i < 6; i++) {
    parts.push(rect(i * 8, 0, 8, 48, i % 2 === 0 ? "#377a34" : "#2b6029"));
  }
  for (const [x, y, s] of scatter(54, 653)) {
    parts.push(dot(x, y, 0.6 + s * 0.3, s > 1.1 ? "#4f8f47" : "#285c26", `opacity="0.55"`));
  }
  return svg(parts.join(""));
})();

const pitchNormal = (() => {
  const parts = [rect(0, 0, 48, 48, FLAT_N)];
  for (let i = 0; i < 6; i++) parts.push(rect(i * 8, 0, 1, 48, N(128, 134)));
  for (const [x, y, s] of scatter(30, 659)) parts.push(dot(x, y, 0.7, N(130, 128), `opacity="0.4"`));
  return svg(parts.join(""));
})();

const pitchRough = (() => {
  const parts = [rect(0, 0, 48, 48, "#c8c8c8")];
  for (let i = 0; i < 6; i++) parts.push(rect(i * 8, 0, 8, 48, i % 2 === 0 ? "#d2d2d2" : "#bebebe"));
  return svg(parts.join(""));
})();

// --- painted boat hulls / marine white / painted metals -------------------
function paintedPanels(base: string, seam: string, hi: string, seed: number, plankRows = 6) {
  const albedoParts = [rect(0, 0, 48, 48, base)];
  const normalParts = [rect(0, 0, 48, 48, FLAT_N)];
  const roughParts = [rect(0, 0, 48, 48, "#4a4a4a")];
  const rowH = 48 / plankRows;
  for (let row = 0; row < plankRows; row++) {
    const y = row * rowH;
    albedoParts.push(rect(0, y, 48, rowH - 1, row % 2 === 0 ? base : seam, `opacity="0.18"`));
    albedoParts.push(rect(0, y + rowH - 1, 48, 1, seam, `opacity="0.55"`));
    normalParts.push(rect(0, y + rowH - 1, 48, 1, N(128, 110)));
    roughParts.push(rect(0, y + rowH - 1, 48, 1, "#787878"));
  }
  for (const [x, y, s] of scatter(28, seed)) {
    albedoParts.push(dot(x, y, 0.5 + s * 0.25, hi, `opacity="0.25"`));
    normalParts.push(dot(x, y, 0.5 + s * 0.25, N(134, 128), `opacity="0.45"`));
  }
  for (let y = 0; y < 48; y += 12) {
    for (let x = 4; x < 48; x += 10) {
      albedoParts.push(dot(x, y + 3, 0.7, hi, `opacity="0.35"`));
      normalParts.push(dot(x, y + 3, 0.7, N(150, 140), `opacity="0.6"`));
    }
  }
  return {
    albedo: svg(albedoParts.join("")),
    normal: svg(normalParts.join("")),
    rough: svg(roughParts.join("")),
  };
}

const hullRed = paintedPanels("#8e2b24", "#5d1a16", "#c46a58", 661);
const hullBlue = paintedPanels("#244a78", "#152e4e", "#6e94bd", 673);
const marine = paintedPanels("#e5e5df", "#b9b9b2", "#ffffff", 677, 4);
const redMetal = paintedPanels("#9c2b24", "#671b17", "#d16f60", 683, 4);
const navyMetal = paintedPanels("#263a5f", "#17233c", "#607aa6", 691, 4);
const tealMetal = paintedPanels("#2e7f8a", "#1c5159", "#75b8c0", 701, 4);

const goldAlbedo = (() => {
  const parts = [rect(0, 0, 48, 48, "#c9a43b")];
  for (let i = 0; i < 12; i++) {
    parts.push(line(0, i * 4 + 1, 48, i * 4 + 1.4, i % 2 ? "#e2c56b" : "#a8852b", 0.7, `opacity="0.45"`));
  }
  for (const [x, y] of scatter(16, 709)) parts.push(dot(x, y, 0.6, "#f0dd9a", `opacity="0.45"`));
  return svg(parts.join(""));
})();
const goldNormal = (() => {
  const parts = [rect(0, 0, 48, 48, FLAT_N)];
  for (let i = 0; i < 12; i++) parts.push(rect(0, i * 4, 48, 0.8, N(128, 134)));
  return svg(parts.join(""));
})();
const goldRough = (() => {
  const parts = [rect(0, 0, 48, 48, "#262626")];
  for (let i = 0; i < 12; i++) parts.push(rect(0, i * 4, 48, 0.8, "#3a3a3a"));
  return svg(parts.join(""));
})();

const whitePaintAlbedo = (() => {
  const parts = [rect(0, 0, 48, 48, "#e9e9e3")];
  for (const [x, y, s] of scatter(24, 719)) parts.push(dot(x, y, s * 0.6, "#d0d0c8", `opacity="0.35"`));
  return svg(parts.join(""));
})();
const whitePaintNormal = svg(rect(0, 0, 48, 48, FLAT_N));
const whitePaintRough = (() => {
  const parts = [rect(0, 0, 48, 48, "#b4b4b4")];
  for (const [x, y, s] of scatter(18, 727)) parts.push(dot(x, y, s * 0.6, "#c8c8c8", `opacity="0.4"`));
  return svg(parts.join(""));
})();

// --- weathered stain / grime / moss / rust --------------------------------
const stainAlbedo = (() => {
  const parts = [rect(0, 0, 48, 48, "#4e463a")];
  for (const [x, y, s] of scatter(84, 733)) {
    const fill = s > 1.22 ? "#3d4a35" : s > 1.05 ? "#5b4a38" : s > 0.85 ? "#2f3830" : "#6e4a31";
    parts.push(dot(x, y, 0.9 + s * 1.25, fill, `opacity="0.78"`));
  }
  for (let i = 0; i < 12; i++) {
    const x = (i * 13 + 5) % 44;
    parts.push(rect(x, (i * 7) % 34, 1.4, 6 + (i % 4) * 3, i % 3 === 0 ? "#3a4636" : "#332c24", `opacity="0.5"`));
  }
  return svg(parts.join(""));
})();

const stainNormal = (() => {
  const parts = [rect(0, 0, 48, 48, FLAT_N)];
  for (const [x, y, s] of scatter(54, 739)) {
    const dx = s > 1.1 ? 16 : -16;
    parts.push(dot(x, y, 1 + s, N(128 + dx, 128 - dx * 0.5), `opacity="0.65"`));
  }
  return svg(parts.join(""));
})();

const stainRough = (() => {
  const parts = [rect(0, 0, 48, 48, "#dedede")];
  for (const [x, y, s] of scatter(50, 743)) {
    parts.push(dot(x, y, 0.9 + s, s > 1.1 ? "#f0f0f0" : "#c4c4c4", `opacity="0.7"`));
  }
  return svg(parts.join(""));
})();

const def = (id: PbrMaterialId, label: string,
             albedo: string, normal: string, roughness: string): PbrMaterialDefinition =>
  ({ id, label, albedo, normal, roughness });

export const PBR_MATERIALS: Record<PbrMaterialId, PbrMaterialDefinition> = {
  dark_red_brick: def("dark_red_brick", "Dark red brick", brickAlbedo, brickNormal, brickRough),
  dark_grey_metal_roof: def("dark_grey_metal_roof", "Dark grey metal roof", metalAlbedo, metalNormal, metalRough),
  white_grey_concrete_smooth: def("white_grey_concrete_smooth", "White grey concrete smooth", smoothConcreteAlbedo, smoothConcreteNormal, smoothConcreteRough),
  white_grey_concrete_rough: def("white_grey_concrete_rough", "White grey concrete rough", roughConcreteAlbedo, roughConcreteNormal, roughConcreteRough),
  plains_grains: def("plains_grains", "Plains / grains", grainsAlbedo, grainsNormal, grainsRough),
  dark_red_wood: def("dark_red_wood", "Dark red wood", woodAlbedo, woodNormal, woodRough),
  dark_grey_tarmac: def("dark_grey_tarmac", "Dark grey tarmac / asphalt", tarmacAlbedo, tarmacNormal, tarmacRough),
  dark_brown_mud: def("dark_brown_mud", "Dark brown mud", mudAlbedo, mudNormal, mudRough),
  dark_green_grass: def("dark_green_grass", "Dark green grass", grassAlbedo, grassNormal, grassRough),
  dark_blue_wavy_water: def("dark_blue_wavy_water", "Dark blue slightly wavy water", waterAlbedo, waterNormal, waterRough),
  window_glass: def("window_glass", "Window glass", glassAlbedo, glassNormal, glassRough),
  pale_stone_masonry: def("pale_stone_masonry", "Pale stone masonry", stoneAlbedo, stoneNormal, stoneRough),
  red_clay_tiles: def("red_clay_tiles", "Red clay roof tiles", clayTilesAlbedo, clayTilesNormal, clayTilesRough),
  slate_roof: def("slate_roof", "Slate roof", slateAlbedo, slateNormal, slateRough),
  corrugated_metal: def("corrugated_metal", "Corrugated metal", corrugatedAlbedo, corrugatedNormal, corrugatedRough),
  white_plaster: def("white_plaster", "White plaster", whitePlasterAlbedo, whitePlasterNormal, whitePlasterRough),
  cream_stucco: def("cream_stucco", "Cream stucco", creamStuccoAlbedo, creamStuccoNormal, creamStuccoRough),
  dark_timber: def("dark_timber", "Dark timber", timberAlbedo, timberNormal, timberRough),
  canvas_awning: def("canvas_awning", "Striped canvas awning", awningAlbedo, awningNormal, awningRough),
  farm_crops: def("farm_crops", "Farm crops", cropsAlbedo, cropsNormal, cropsRough),
  park_lawn: def("park_lawn", "Park lawn", parkLawnAlbedo, parkLawnNormal, parkLawnRough),
  stadium_pitch: def("stadium_pitch", "Stadium pitch", pitchAlbedo, pitchNormal, pitchRough),
  boat_hull_red: def("boat_hull_red", "Red boat hull", hullRed.albedo, hullRed.normal, hullRed.rough),
  boat_hull_blue: def("boat_hull_blue", "Blue boat hull", hullBlue.albedo, hullBlue.normal, hullBlue.rough),
  marine_white: def("marine_white", "Marine white paint", marine.albedo, marine.normal, marine.rough),
  red_painted_metal: def("red_painted_metal", "Red painted metal", redMetal.albedo, redMetal.normal, redMetal.rough),
  navy_painted_metal: def("navy_painted_metal", "Navy painted metal", navyMetal.albedo, navyMetal.normal, navyMetal.rough),
  gold_trim: def("gold_trim", "Gold trim", goldAlbedo, goldNormal, goldRough),
  charcoal_plaster: def("charcoal_plaster", "Charcoal plaster", charcoalPlasterAlbedo, charcoalPlasterNormal, charcoalPlasterRough),
  teal_painted_metal: def("teal_painted_metal", "Teal painted metal", tealMetal.albedo, tealMetal.normal, tealMetal.rough),
  white_paint: def("white_paint", "White paint", whitePaintAlbedo, whitePaintNormal, whitePaintRough),
  weathered_stain: def("weathered_stain", "Weathered stain / grime", stainAlbedo, stainNormal, stainRough),
};

// --- Feature maps --------------------------------------------------------
// Each material has a 48×96 feature map deciding which material layer is
// used at each fragment: top 48×48 = side walls, bottom 48×48 = front wall
// with door. Values encode material index * 8 in the red channel so crisp,
// nearest-sampled texels survive rasterization (up to 31 layers).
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
  red_clay_tiles: 0,
  slate_roof: 0.25,
  corrugated_metal: 0.8,
  white_plaster: 0,
  cream_stucco: 0,
  dark_timber: 0,
  canvas_awning: 0,
  farm_crops: 0,
  park_lawn: 0,
  stadium_pitch: 0,
  boat_hull_red: 0.55,
  boat_hull_blue: 0.55,
  marine_white: 0.35,
  red_painted_metal: 0.45,
  navy_painted_metal: 0.45,
  gold_trim: 1,
  charcoal_plaster: 0,
  teal_painted_metal: 0.45,
  white_paint: 0.15,
  weathered_stain: 0,
};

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
  | "window_glass";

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
];

export const PBR_MATERIAL_INDEX: Record<PbrMaterialId, number> =
  Object.fromEntries(PBR_MATERIAL_IDS.map((id, i) => [id, i])) as Record<PbrMaterialId, number>;

export const PBR_TEXTURE_SIZE = 48;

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

// --- dark red wood --------------------------------------------------------
const woodAlbedo = (() => {
  const parts = [rect(0, 0, 48, 48, "#5b2521")];
  for (let row = 0; row < 6; row++) {
    const y = row * 8;
    parts.push(rect(0, y, 48, 7, row % 2 === 0 ? "#612823" : "#55211d"));
    parts.push(rect(0, y + 7, 48, 1, "#391614"));
    for (let i = 0; i < 5; i++) {
      const yy = y + 1 + ((row * 3 + i * 2) % 6);
      parts.push(line((i * 13 + row * 7) % 48, yy, ((i * 13 + row * 7) % 48) + 12, yy + 0.4, i % 2 ? "#76342d" : "#461a17", 0.8, `opacity="0.7"`));
    }
  }
  parts.push(dot(14, 20, 2.2, "#431815"));
  parts.push(dot(34, 36, 1.8, "#431815"));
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
  const parts = [rect(0, 0, 48, 48, "#9c9c9c")];
  for (let row = 0; row < 6; row++) {
    parts.push(rect(0, row * 8 + 7, 48, 1, "#c8c8c8"));
    for (let i = 0; i < 4; i++) {
      const yy = row * 8 + 2 + ((row + i * 2) % 5);
      parts.push(line((i * 15 + row * 5) % 48, yy, ((i * 15 + row * 5) % 48) + 10, yy, i % 2 ? "#b2b2b2" : "#868686", 0.8, `opacity="0.6"`));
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
};

// --- Feature maps --------------------------------------------------------
// Each material has a feature map deciding which material layer is used at
// each fragment. Values encode material index * 16 in the red channel so
// crisp, nearest-sampled texels survive rasterization.
const featureSvg = (body: string): string =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 48 48" shape-rendering="crispEdges">${body}</svg>`;
const featureColor = (id: PbrMaterialId): string => {
  const v = PBR_MATERIAL_INDEX[id] * 16;
  const h = v.toString(16).padStart(2, "0");
  return `#${h}${h}${h}`;
};
const featureConst = (id: PbrMaterialId): string =>
  featureSvg(rect(0, 0, 48, 48, featureColor(id)));
const featureWindows = (base: PbrMaterialId, frame: PbrMaterialId): string => {
  const parts = [rect(0, 0, 48, 48, featureColor(base))];
  for (const x of [7, 27]) {
    parts.push(rect(x, 12, 14, 22, featureColor(frame)));
    parts.push(rect(x + 2, 14, 10, 18, featureColor("window_glass")));
    parts.push(rect(x + 6, 14, 2, 18, featureColor(frame)));
    parts.push(rect(x + 2, 22, 10, 2, featureColor(frame)));
  }
  return featureSvg(parts.join(""));
};

export const PBR_FEATURES: Record<PbrMaterialId, string> = {
  dark_red_brick: featureWindows("dark_red_brick", "dark_red_wood"),
  dark_grey_metal_roof: featureConst("dark_grey_metal_roof"),
  white_grey_concrete_smooth: featureWindows("white_grey_concrete_smooth", "dark_grey_metal_roof"),
  white_grey_concrete_rough: featureWindows("white_grey_concrete_rough", "dark_grey_metal_roof"),
  plains_grains: featureConst("plains_grains"),
  dark_red_wood: featureConst("dark_red_wood"),
  dark_grey_tarmac: featureConst("dark_grey_tarmac"),
  dark_brown_mud: featureConst("dark_brown_mud"),
  dark_green_grass: featureConst("dark_green_grass"),
  dark_blue_wavy_water: featureConst("dark_blue_wavy_water"),
  window_glass: featureConst("window_glass"),
};

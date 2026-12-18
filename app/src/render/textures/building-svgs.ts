/**
 * Building SVG artwork for the texture atlas.
 *
 * One 256×256 cell per building kind, laid out in a 4×2 atlas. The
 * artwork is deliberately mostly grayscale detail (plaster/stone/wood
 * grain, windows, planks, parking lines) so the clumps' per-part
 * base colour still tints it when multiplied in the shader.
 *
 * Authored once at startup, rasterized through the browser seam in
 * `svg-rasterizer.ts`, uploaded to one GPU atlas texture.
 */
import type { BuildingKind } from "@/lib/economy/god";

export const ATLAS_COLS = 4;
export const ATLAS_ROWS = 2;
export const ATLAS_CELL = 256;
export const ATLAS_WIDTH = ATLAS_COLS * ATLAS_CELL;
export const ATLAS_HEIGHT = ATLAS_ROWS * ATLAS_CELL;

export const BUILDING_ATLAS_INDEX: Record<string, number> = {
  house: 0,
  town_hall: 1,
  church: 2,
  market: 3,
  yard: 4,
  car_park: 5,
  dock: 6,
  fishboat: 7,
};

const rect = (x: number, y: number, w: number, h: number, fill: string, extra = ""): string =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}" ${extra}/>`;
const line = (x1: number, y1: number, x2: number, y2: number, stroke: string, width = 2, extra = ""): string =>
  `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${stroke}" stroke-width="${width}" ${extra}/>`;

function windowsGrid(xs: number[], ys: number[], w: number, h: number): string {
  let out = "";
  for (const y of ys) {
    for (const x of xs) {
      out += rect(x - 2, y - 2, w + 4, h + 4, "#e9e4d8");
      out += rect(x, y, w, h, "#43566a");
      out += line(x + w / 2, y, x + w / 2, y + h, "#d8d4c8", 2);
      out += line(x, y + h / 2, x + w, y + h / 2, "#d8d4c8", 2);
      out += rect(x, y, w, h * 0.35, "#ffffff", `opacity="0.18"`);
    }
  }
  return out;
}

const CELL_BODIES: Record<string, string> = {
  // plaster + timber framing + windows
  house: [
    rect(0, 0, 256, 256, "#f2efe8"),
    `<path d="M0 32 H256 M0 64 H256 M0 96 H256 M0 128 H256 M0 160 H256 M0 192 H256 M0 224 H256" stroke="#d8d2c4" stroke-width="1.5" opacity="0.7"/>`,
    rect(0, 0, 18, 256, "#8a6a45"),
    rect(238, 0, 18, 256, "#8a6a45"),
    rect(0, 0, 256, 18, "#8a6a45"),
    rect(0, 238, 256, 18, "#8a6a45"),
    line(128, 18, 128, 238, "#9a7a52", 6, `opacity="0.75"`),
    windowsGrid([40, 168], [48, 150], 48, 54),
  ].join(""),

  // ashlar stone blocks + tall arched windows
  town_hall: [
    rect(0, 0, 256, 256, "#dedbd2"),
    Array.from({ length: 8 }, (_, row) => {
      const y = row * 32;
      const off = row % 2 === 0 ? 0 : 32;
      let s = line(0, y, 256, y, "#b9b5aa", 2);
      for (let x = off; x <= 256; x += 64) s += line(x, y, x, y + 32, "#b9b5aa", 2);
      return s;
    }).join(""),
    [30, 106, 182].map((x) => [
      `<path d="M${x} 190 V92 Q${x + 22} 52 ${x + 44} 92 V190 Z" fill="#e8e3d7" stroke="#8e8a80" stroke-width="2"/>`,
      `<path d="M${x + 5} 186 V94 Q${x + 22} 62 ${x + 39} 94 V186 Z" fill="#3d5067"/>`,
      line(x + 22, 70, x + 22, 186, "#d5d0c4", 2),
      line(x + 5, 128, x + 39, 128, "#d5d0c4", 2),
    ].join("")).join(""),
    rect(0, 0, 256, 16, "#c4c0b5"),
    rect(0, 240, 256, 16, "#c4c0b5"),
  ].join(""),

  // pale stone courses + stained-glass lancets
  church: [
    rect(0, 0, 256, 256, "#eeeae1"),
    Array.from({ length: 10 }, (_, row) => line(0, row * 26, 256, row * 26, "#cbc6ba", 1.5)).join(""),
    [28, 104, 180].map((x) => [
      `<path d="M${x} 200 V76 Q${x + 24} 26 ${x + 48} 76 V200 Z" fill="#d7d1c4" stroke="#99948a" stroke-width="2"/>`,
      `<path d="M${x + 6} 194 V80 Q${x + 24} 42 ${x + 42} 80 V194 Z" fill="#5b4d82"/>`,
      `<path d="M${x + 6} 194 V80 Q${x + 24} 42 ${x + 42} 80 V194 Z" fill="url(#churchGlass)" opacity="0.7"/>`,
      line(x + 24, 62, x + 24, 194, "#d8d2c6", 2),
    ].join("")).join(""),
    `<defs><linearGradient id="churchGlass" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#e7b34a"/><stop offset="0.5" stop-color="#b04a5a"/><stop offset="1" stop-color="#4a7fa0"/></linearGradient></defs>`,
  ].join(""),

  // market awning stripes + woven canvas + crate slats
  market: [
    rect(0, 0, 256, 256, "#f0ece2"),
    Array.from({ length: 8 }, (_, i) =>
      rect(i * 32, 0, 16, 256, i % 2 === 0 ? "#cf5b4a" : "#f4efe3")).join(""),
    Array.from({ length: 16 }, (_, i) => line(0, i * 16, 256, i * 16, "#000000", 1, `opacity="0.08"`)).join(""),
    [24, 128].map((y) => [
      rect(20, y, 216, 84, "#c9b089", `opacity="0.9"`),
      line(20, y + 28, 236, y + 28, "#7c5f3d", 3),
      line(20, y + 56, 236, y + 56, "#7c5f3d", 3),
      line(74, y, 74, y + 84, "#7c5f3d", 3),
      line(128, y, 128, y + 84, "#7c5f3d", 3),
      line(182, y, 182, y + 84, "#7c5f3d", 3),
    ].join("")).join(""),
  ].join(""),

  // rough timber planks + crate diagonals
  yard: [
    rect(0, 0, 256, 256, "#c9b08b"),
    Array.from({ length: 8 }, (_, i) => [
      rect(0, i * 32, 256, 30, i % 2 === 0 ? "#d2ba96" : "#c1a780"),
      line(0, i * 32 + 31, 256, i * 32 + 31, "#8a6f4c", 2),
    ].join("")).join(""),
    Array.from({ length: 12 }, (_, i) => line(i * 22, 0, i * 22 + 40, 256, "#7d6444", 1, `opacity="0.25"`)).join(""),
    [32, 160].map((x) => [
      rect(x, 48, 96, 96, "#b38e63", `stroke="#6d5538" stroke-width="4"`),
      line(x + 8, 56, x + 88, 136, "#6d5538", 4),
      line(x + 88, 56, x + 8, 136, "#6d5538", 4),
    ].join("")).join(""),
  ].join(""),

  // asphalt speckle + white parking bays
  car_park: [
    rect(0, 0, 256, 256, "#555a60"),
    Array.from({ length: 90 }, (_, i) => {
      const x = (i * 97) % 256;
      const y = (i * 53 + 17) % 256;
      return `<circle cx="${x}" cy="${y}" r="${1 + (i % 3)}" fill="${i % 2 === 0 ? "#7b8087" : "#3c4045"}" opacity="0.5"/>`;
    }).join(""),
    rect(0, 0, 256, 10, "#d9d9d4"),
    rect(0, 246, 256, 10, "#d9d9d4"),
    [32, 96, 160, 224].map((x) => rect(x - 4, 10, 8, 236, "#e8e8e2")).join(""),
  ].join(""),

  // weathered dock planks with seams + nail heads
  dock: [
    rect(0, 0, 256, 256, "#c6a777"),
    Array.from({ length: 8 }, (_, i) => [
      rect(0, i * 32, 256, 30, i % 2 === 0 ? "#cdb083" : "#b9996a"),
      line(0, i * 32 + 31, 256, i * 32 + 31, "#755b39", 3),
    ].join("")).join(""),
    Array.from({ length: 12 }, (_, i) => line(i * 22, 0, i * 22 + 18, 256, "#8c7048", 1, `opacity="0.35"`)).join(""),
    Array.from({ length: 8 }, (_, i) => [
      `<circle cx="14" cy="${i * 32 + 15}" r="3" fill="#4c3a25"/>`,
      `<circle cx="242" cy="${i * 32 + 15}" r="3" fill="#4c3a25"/>`,
    ].join("")).join(""),
  ].join(""),

  // painted hull planks + portholes + net lines
  fishboat: [
    rect(0, 0, 256, 256, "#d8d4ca"),
    Array.from({ length: 6 }, (_, i) => [
      rect(0, i * 42, 256, 40, i % 2 === 0 ? "#e2ded4" : "#cfcabf"),
      line(0, i * 42 + 41, 256, i * 42 + 41, "#6f6a60", 3),
    ].join("")).join(""),
    [48, 128, 208].map((x) => [
      `<circle cx="${x}" cy="128" r="22" fill="#d9d4c8" stroke="#5c564c" stroke-width="3"/>`,
      `<circle cx="${x}" cy="128" r="15" fill="#35506b"/>`,
      line(x - 15, 128, x + 15, 128, "#c9c4b8", 2),
    ].join("")).join(""),
    Array.from({ length: 10 }, (_, i) => line(i * 28, 0, i * 28 + 60, 256, "#ffffff", 1, `opacity="0.12"`)).join(""),
  ].join(""),
};

/** The complete atlas as one SVG document (4×2 cells of 256px). */
export function buildingAtlasSVG(): string {
  const cells = Object.keys(BUILDING_ATLAS_INDEX)
    .sort((a, b) => BUILDING_ATLAS_INDEX[a] - BUILDING_ATLAS_INDEX[b]);
  const groups = cells.map((kind) => {
    const idx = BUILDING_ATLAS_INDEX[kind];
    const col = idx % ATLAS_COLS;
    const row = Math.floor(idx / ATLAS_COLS);
    return `<g transform="translate(${col * ATLAS_CELL} ${row * ATLAS_CELL})">${CELL_BODIES[kind]}</g>`;
  }).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${ATLAS_WIDTH}" height="${ATLAS_HEIGHT}" viewBox="0 0 ${ATLAS_WIDTH} ${ATLAS_HEIGHT}">${groups}</svg>`;
}

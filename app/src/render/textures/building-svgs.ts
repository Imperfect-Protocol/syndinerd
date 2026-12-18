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
export const ATLAS_COLS = 4;
export const ATLAS_ROWS = 5;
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
  // industry chain (Nexus Phase 1)
  farm: 8,
  factory: 9,
  shopping_mall: 10,
  // civic services (Nexus Phase 2)
  dentist: 11,
  hospital: 12,
  fire_services: 13,
  police: 14,
  // leisure & culture (Nexus Phase 3)
  park: 15,
  cinema: 16,
  stadium: 17,
  // waterfront & motoring (Nexus Phase 4)
  tourist_ship: 18,
  car_mechanic: 19,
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

  // farm field: tilled soil + alternating green/gold crop rows
  farm: [
    rect(0, 0, 256, 256, "#a88e58"),
    Array.from({ length: 16 }, (_, i) => {
      const y = i * 16;
      const crop = i % 2 === 0 ? "#7f9a48" : "#c4ad4f";
      return [
        rect(0, y, 256, 11, crop),
        line(0, y + 12, 256, y + 12, "#6f5a36", 2),
        ...Array.from({ length: 24 }, (_, k) =>
          line(k * 11 + 4, y + 1, k * 11 + 7, y + 10, "#ffffff", 1, `opacity="0.16"`)).join(""),
      ].join("");
    }).join(""),
    rect(0, 0, 10, 256, "#8c7448"),
    rect(246, 0, 10, 256, "#8c7448"),
  ].join(""),

  // factory: corrugated metal walls, brick base, industrial windows, vents
  factory: [
    rect(0, 0, 256, 256, "#d6d8da"),
    Array.from({ length: 32 }, (_, i) => line(i * 8, 0, i * 8, 256, "#b3b7bb", 1.5)).join(""),
    rect(0, 198, 256, 58, "#a98563"),
    Array.from({ length: 8 }, (_, r) => line(0, 198 + r * 8, 256, 198 + r * 8, "#7f6044", 1.5)).join(""),
    [28, 96, 164].map((x) => [
      rect(x, 48, 64, 74, "#e7e2d6"),
      rect(x + 6, 54, 52, 62, "#40566b"),
      line(x + 32, 54, x + 32, 116, "#d8d3c8", 3),
      line(x + 6, 85, x + 58, 85, "#d8d3c8", 3),
    ].join("")).join(""),
    [32, 112, 192].map((x) => rect(x, 150, 32, 42, "#6f7478")).join(""),
    line(0, 24, 256, 24, "#8b9095", 5),
  ].join(""),

  // shopping mall: glass storefront bays, tiled facade, awning stripes
  shopping_mall: [
    rect(0, 0, 256, 256, "#f0ede6"),
    Array.from({ length: 8 }, (_, r) => line(0, r * 32, 256, r * 32, "#d6d0c4", 1.5)).join(""),
    rect(0, 0, 256, 34, "#c94f43"),
    Array.from({ length: 8 }, (_, i) => rect(i * 32, 0, 16, 34, "#f4efe5")).join(""),
    [20, 96, 172].map((x) => [
      rect(x, 60, 64, 152, "#e6e1d5", `stroke="#a39d90" stroke-width="3"`),
      rect(x + 6, 68, 52, 136, "#3f5f78"),
      line(x + 32, 68, x + 32, 204, "#d8d3c8", 3),
      line(x + 6, 130, x + 58, 130, "#d8d3c8", 3),
      rect(x + 6, 68, 52, 42, "#ffffff", `opacity="0.18"`),
    ].join("")).join(""),
    rect(0, 230, 256, 26, "#b9b3a7"),
  ].join(""),

  // dentist: bright clinic tile, teal accent band, clean windows + tooth sign
  dentist: [
    rect(0, 0, 256, 256, "#f4f7f6"),
    Array.from({ length: 8 }, (_, r) => line(0, r * 32, 256, r * 32, "#dce7e4", 1.5)).join(""),
    rect(0, 0, 256, 26, "#4f9aa2"),
    [34, 148].map((x) => [
      rect(x, 62, 72, 82, "#e9efed", `stroke="#a7bdb8" stroke-width="3"`),
      rect(x + 7, 69, 58, 68, "#45687a"),
      line(x + 36, 69, x + 36, 137, "#dfe9e6", 3),
      line(x + 7, 103, x + 65, 103, "#dfe9e6", 3),
    ].join("")).join(""),
    rect(94, 166, 68, 76, "#e3ece9", `stroke="#8fa9a4" stroke-width="3"`),
    `<circle cx="128" cy="196" r="18" fill="#f7fbfa" stroke="#4f9aa2" stroke-width="4"/>`,
    line(128, 178, 128, 214, "#4f9aa2", 4),
    line(110, 196, 146, 196, "#4f9aa2", 4),
  ].join(""),

  // hospital: white ward block, red cross, clean rows of windows
  hospital: [
    rect(0, 0, 256, 256, "#f3f1ec"),
    Array.from({ length: 8 }, (_, r) => line(0, r * 32, 256, r * 32, "#dedad1", 1.5)).join(""),
    rect(0, 0, 256, 22, "#d6d1c7"),
    rect(16, 42, 60, 60, "#e8e4db", `stroke="#b9b3a8" stroke-width="3"`),
    rect(22, 48, 48, 48, "#48657c"),
    line(46, 48, 46, 96, "#e5e0d6", 3),
    line(22, 72, 70, 72, "#e5e0d6", 3),
    rect(180, 42, 60, 60, "#e8e4db", `stroke="#b9b3a8" stroke-width="3"`),
    rect(186, 48, 48, 48, "#48657c"),
    line(210, 48, 210, 96, "#e5e0d6", 3),
    line(186, 72, 234, 72, "#e5e0d6", 3),
    rect(102, 34, 52, 52, "#f7f4ee", `stroke="#c7c1b6" stroke-width="2"`),
    rect(122, 42, 12, 36, "#c62828"),
    rect(110, 54, 36, 12, "#c62828"),
    rect(28, 150, 200, 80, "#e5e0d6", `stroke="#aaa498" stroke-width="3"`),
    rect(40, 162, 176, 56, "#4a6477"),
    line(128, 162, 128, 218, "#e5e0d6", 4),
  ].join(""),

  // fire station: white apparatus bay, red roll-up door, hose/emblem detail
  fire_services: [
    rect(0, 0, 256, 256, "#f1efea"),
    Array.from({ length: 8 }, (_, r) => line(0, r * 32, 256, r * 32, "#dcd8cf", 1.5)).join(""),
    rect(0, 0, 256, 24, "#b52b24"),
    rect(44, 52, 168, 176, "#e7e2d8", `stroke="#a39d92" stroke-width="4"`),
    Array.from({ length: 11 }, (_, i) => line(44, 60 + i * 16, 212, 60 + i * 16, "#c23a32", 3)).join(""),
    line(128, 52, 128, 228, "#a39d92", 4),
    rect(24, 80, 14, 120, "#c9c4ba"),
    rect(218, 80, 14, 120, "#c9c4ba"),
    `<circle cx="128" cy="34" r="10" fill="#f7f4ee" stroke="#b52b24" stroke-width="3"/>`,
  ].join(""),

  // police station: grey civic stone, navy trim, badge + barred windows
  police: [
    rect(0, 0, 256, 256, "#dcdde0"),
    Array.from({ length: 8 }, (_, r) => line(0, r * 32, 256, r * 32, "#c2c5ca", 1.5)).join(""),
    rect(0, 0, 256, 24, "#33466b"),
    [30, 98, 166].map((x) => [
      rect(x, 50, 60, 66, "#e7e8ea", `stroke="#9aa0a8" stroke-width="3"`),
      rect(x + 6, 56, 48, 54, "#3b4f68"),
      line(x + 22, 56, x + 22, 110, "#d5d7db", 3),
      line(x + 38, 56, x + 38, 110, "#d5d7db", 3),
      line(x + 6, 83, x + 54, 83, "#d5d7db", 3),
    ].join("")).join(""),
    rect(96, 150, 64, 82, "#e9eaec", `stroke="#9aa0a8" stroke-width="3"`),
    `<polygon points="128,166 140,178 128,198 116,178" fill="#e6c04a" stroke="#8d7322" stroke-width="3"/>`,
    rect(126, 172, 4, 18, "#8d7322"),
    rect(0, 236, 256, 20, "#b7bbc2"),
  ].join(""),

  // park: lawn, winding gravel path, flower beds + bushes
  park: [
    rect(0, 0, 256, 256, "#6f9a52"),
    Array.from({ length: 32 }, (_, i) => {
      const x = (i * 53) % 256, y = (i * 97 + 13) % 256;
      return line(x, y, x + 5, y - 8, i % 2 ? "#86b363" : "#5d8744", 2, `opacity="0.6"`);
    }).join(""),
    `<path d="M0 190 Q80 160 128 128 Q176 96 256 70" fill="none" stroke="#d6c8a4" stroke-width="26"/>`,
    `<path d="M0 190 Q80 160 128 128 Q176 96 256 70" fill="none" stroke="#b8a782" stroke-width="3" stroke-dasharray="8 10"/>`,
    [46, 196].map((x, i) => [
      `<circle cx="${x}" cy="${56 + i * 140}" r="30" fill="#4b7a3d"/>`,
      `<circle cx="${x - 8}" cy="${48 + i * 140}" r="20" fill="#5d8f48"/>`,
      `<circle cx="${x + 10}" cy="${66 + i * 140}" r="16" fill="#426f36"/>`,
    ].join("")).join(""),
    [176, 100].map((x, i) => [
      `<circle cx="${x}" cy="${44 + i * 150}" r="9" fill="#d66a72"/>`,
      `<circle cx="${x + 16}" cy="${54 + i * 150}" r="8" fill="#e8c45a"/>`,
      `<circle cx="${x - 14}" cy="${58 + i * 150}" r="8" fill="#e8c45a"/>`,
    ].join("")).join(""),
  ].join(""),

  // cinema: dark plum picture house, golden marquee, film-strip lights
  cinema: [
    rect(0, 0, 256, 256, "#4c465e"),
    Array.from({ length: 16 }, (_, i) => line(0, i * 16, 256, i * 16, "#3f3a50", 1.5)).join(""),
    rect(0, 0, 256, 28, "#8a3d63"),
    Array.from({ length: 16 }, (_, i) => `<circle cx="${8 + i * 16}" cy="14" r="4" fill="#ffe9a6"/>`).join(""),
    rect(36, 56, 184, 76, "#d8aa3c", `stroke="#8e6a1c" stroke-width="4"`),
    rect(46, 66, 164, 56, "#f4e6b4"),
    Array.from({ length: 9 }, (_, i) => rect(56 + i * 17, 76, 9, 36, "#5c4a2c")).join(""),
    rect(68, 168, 120, 88, "#2e2a3c", `stroke="#8a3d63" stroke-width="4"`),
    line(128, 168, 128, 256, "#8a3d63", 4),
    `<polygon points="128,188 146,206 128,228 110,206" fill="#e7c45a" opacity="0.85"/>`,
  ].join(""),

  // stadium: grey stands, green pitch stripes, white lines, floodlights
  stadium: [
    rect(0, 0, 256, 256, "#c6c9cd"),
    Array.from({ length: 8 }, (_, i) => line(0, i * 32, 256, i * 32, "#a9adb3", 1.5)).join(""),
    rect(34, 44, 188, 168, "#4f8a42", `stroke="#e8e8e2" stroke-width="6"`),
    Array.from({ length: 8 }, (_, i) => rect(40, 50 + i * 20, 176, 10, i % 2 === 0 ? "#5a9a4b" : "#4b8440")).join(""),
    line(128, 44, 128, 212, "#e8e8e2", 4),
    `<circle cx="128" cy="128" r="28" fill="none" stroke="#e8e8e2" stroke-width="4"/>`,
    rect(28, 38, 14, 180, "#e2e2de"),
    rect(214, 38, 14, 180, "#e2e2de"),
    rect(46, 24, 164, 14, "#b0b4ba"),
    rect(46, 218, 164, 14, "#b0b4ba"),
    [58, 198].map((x) => [
      rect(x, 8, 6, 22, "#8b8f95"),
      rect(x - 8, 2, 22, 10, "#f5efc0"),
    ].join("")).join(""),
  ].join(""),

  // tourist ship: long blue hull, deck planks, portholes + cabin
  tourist_ship: [
    rect(0, 0, 256, 256, "#e2ded4"),
    Array.from({ length: 6 }, (_, i) => [
      rect(0, i * 42, 256, 40, i % 2 === 0 ? "#dbe6f0" : "#c7d6e6"),
      line(0, i * 42 + 41, 256, i * 42 + 41, "#6a7a8c", 3),
    ].join("")).join(""),
    rect(0, 0, 256, 26, "#3f6592"),
    Array.from({ length: 7 }, (_, i) => `<circle cx="${24 + i * 34}" cy="98" r="10" fill="#f2efe6" stroke="#4b5d72" stroke-width="3"/>`).join(""),
    Array.from({ length: 7 }, (_, i) => `<circle cx="${24 + i * 34}" cy="168" r="8" fill="#35506b" stroke="#d9d4c8" stroke-width="2"/>`).join(""),
    Array.from({ length: 12 }, (_, i) => line(i * 22, 200, i * 22 + 30, 256, "#ffffff", 1, `opacity="0.15"`)).join(""),
  ].join(""),

  // car mechanic: garage wall, roll-up shutter, tyre + wrench motif
  car_mechanic: [
    rect(0, 0, 256, 256, "#d8dadd"),
    Array.from({ length: 8 }, (_, i) => line(0, i * 32, 256, i * 32, "#bfc3c8", 1.5)).join(""),
    rect(0, 0, 256, 22, "#4a4f56"),
    rect(54, 54, 148, 174, "#c7cace", `stroke="#8d9197" stroke-width="4"`),
    Array.from({ length: 11 }, (_, i) => line(54, 62 + i * 15, 202, 62 + i * 15, "#9da2a8", 3)).join(""),
    line(128, 54, 128, 228, "#8d9197", 4),
    `<circle cx="34" cy="128" r="18" fill="none" stroke="#33373d" stroke-width="7"/>`,
    `<circle cx="34" cy="128" r="6" fill="#6a7078"/>`,
    line(208, 86, 232, 110, "#33373d", 7),
    line(232, 86, 208, 110, "#33373d", 7),
    rect(0, 236, 256, 20, "#b0b4b9"),
  ].join(""),
};

/** The complete atlas as one SVG document (4×2 cells of 256px). */
export function buildingAtlasSVG(): string {
  const cells = Object.keys(BUILDING_ATLAS_INDEX)
    .filter((kind) => CELL_BODIES[kind] !== undefined)
    .sort((a, b) => BUILDING_ATLAS_INDEX[a] - BUILDING_ATLAS_INDEX[b]);
  const groups = cells.map((kind) => {
    const idx = BUILDING_ATLAS_INDEX[kind];
    const col = idx % ATLAS_COLS;
    const row = Math.floor(idx / ATLAS_COLS);
    return `<g transform="translate(${col * ATLAS_CELL} ${row * ATLAS_CELL})">${CELL_BODIES[kind]}</g>`;
  }).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${ATLAS_WIDTH}" height="${ATLAS_HEIGHT}" viewBox="0 0 ${ATLAS_WIDTH} ${ATLAS_HEIGHT}">${groups}</svg>`;
}

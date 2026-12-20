import { FLAT_N, N, dot, rect, scatter, svg } from "../primitives";
import type { PbrMaterialDefinition } from "../types";

/** PBR material maps: Red clay roof tiles. */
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

export const redClayTilesMaterial: PbrMaterialDefinition = {
  id: "red_clay_tiles",
  label: "Red clay roof tiles",
  albedo: clayTilesAlbedo,
  normal: clayTilesNormal,
  roughness: clayTilesRough,
};

import { FLAT_N, N, dot, line, rect, svg } from "../primitives";
import type { PbrMaterialDefinition } from "../types";

/** PBR material maps: Plains / grains. */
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

export const plainsGrainsMaterial: PbrMaterialDefinition = {
  id: "plains_grains",
  label: "Plains / grains",
  albedo: grainsAlbedo,
  normal: grainsNormal,
  roughness: grainsRough,
};

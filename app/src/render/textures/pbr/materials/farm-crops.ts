import { FLAT_N, N, dot, line, rect, svg } from "../primitives";
import type { PbrMaterialDefinition } from "../types";

/** PBR material maps: Farm crops. */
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

export const farmCropsMaterial: PbrMaterialDefinition = {
  id: "farm_crops",
  label: "Farm crops",
  albedo: cropsAlbedo,
  normal: cropsNormal,
  roughness: cropsRough,
};

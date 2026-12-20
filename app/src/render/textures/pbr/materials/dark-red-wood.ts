import { FLAT_N, N, dot, line, rect, svg } from "../primitives";
import type { PbrMaterialDefinition } from "../types";

/** PBR material maps: Dark red wood. */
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

export const darkRedWoodMaterial: PbrMaterialDefinition = {
  id: "dark_red_wood",
  label: "Dark red wood",
  albedo: woodAlbedo,
  normal: woodNormal,
  roughness: woodRough,
};

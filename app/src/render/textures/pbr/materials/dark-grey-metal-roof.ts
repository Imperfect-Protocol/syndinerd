import { FLAT_N, N, line, rect, scatter, svg } from "../primitives";
import type { PbrMaterialDefinition } from "../types";

/** PBR material maps: Dark grey metal roof. */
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

export const darkGreyMetalRoofMaterial: PbrMaterialDefinition = {
  id: "dark_grey_metal_roof",
  label: "Dark grey metal roof",
  albedo: metalAlbedo,
  normal: metalNormal,
  roughness: metalRough,
};

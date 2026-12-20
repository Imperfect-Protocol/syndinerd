import { FLAT_N, N, dot, line, rect, scatter, svg } from "../primitives";
import type { PbrMaterialDefinition } from "../types";

/** PBR material maps: Dark green grass. */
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

export const darkGreenGrassMaterial: PbrMaterialDefinition = {
  id: "dark_green_grass",
  label: "Dark green grass",
  albedo: grassAlbedo,
  normal: grassNormal,
  roughness: grassRough,
};

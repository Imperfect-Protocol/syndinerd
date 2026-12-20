import { FLAT_N, N, dot, line, rect, scatter, svg } from "../primitives";
import type { PbrMaterialDefinition } from "../types";

/** PBR material maps: Gold trim. */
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

export const goldTrimMaterial: PbrMaterialDefinition = {
  id: "gold_trim",
  label: "Gold trim",
  albedo: goldAlbedo,
  normal: goldNormal,
  roughness: goldRough,
};

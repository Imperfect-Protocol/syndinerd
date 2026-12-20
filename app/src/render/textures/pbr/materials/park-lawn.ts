import { FLAT_N, N, dot, line, rect, scatter, svg } from "../primitives";
import type { PbrMaterialDefinition } from "../types";

/** PBR material maps: Park lawn. */
const parkLawnAlbedo = (() => {
  const parts = [rect(0, 0, 48, 48, "#3c5d2f")];
  for (const [x, y, s] of scatter(110, 631)) {
    parts.push(line(x, y, x + (s - 1) * 1.5, y - 2 - s * 2, s > 1.15 ? "#517a41" : "#2f4b26", 0.8, `opacity="0.85"`));
  }
  for (const [x, y, s] of scatter(22, 641)) {
    parts.push(dot(x, y, 0.6 + s * 0.25, s > 1.1 ? "#e8df9e" : "#d6d0dc", `opacity="0.85"`));
  }
  return svg(parts.join(""));
})();

const parkLawnNormal = (() => {
  const parts = [rect(0, 0, 48, 48, FLAT_N)];
  for (const [x, y, s] of scatter(74, 643)) {
    const dx = s > 1.1 ? 18 : -18;
    parts.push(line(x, y, x + (s - 1) * 1.5, y - 3, N(128 + dx, 128 + dx * 0.4), 0.8, `opacity="0.65"`));
  }
  return svg(parts.join(""));
})();

const parkLawnRough = (() => {
  const parts = [rect(0, 0, 48, 48, "#d4d4d4")];
  for (const [x, y, s] of scatter(60, 647)) parts.push(dot(x, y, 0.7, s > 1.1 ? "#e6e6e6" : "#bcbcbc", `opacity="0.6"`));
  return svg(parts.join(""));
})();

export const parkLawnMaterial: PbrMaterialDefinition = {
  id: "park_lawn",
  label: "Park lawn",
  albedo: parkLawnAlbedo,
  normal: parkLawnNormal,
  roughness: parkLawnRough,
};

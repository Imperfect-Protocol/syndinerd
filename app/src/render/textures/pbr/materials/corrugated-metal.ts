import { FLAT_N, N, dot, line, rect, scatter, svg } from "../primitives";
import type { PbrMaterialDefinition } from "../types";

/** PBR material maps: Corrugated metal. */
const corrugatedAlbedo = (() => {
  const parts = [rect(0, 0, 48, 48, "#666d74")];
  for (let x = 0; x < 48; x += 4) {
    parts.push(rect(x, 0, 1.2, 48, "#4c535a"));
    parts.push(rect(x + 1.2, 0, 1.2, 48, "#858d95"));
    parts.push(rect(x + 2.4, 0, 1.6, 48, "#6b7279"));
  }
  for (const [x, y] of scatter(26, 557)) parts.push(line(x, y, x + 3, y + 0.5, "#8a6a4f", 0.6, `opacity="0.45"`));
  return svg(parts.join(""));
})();

const corrugatedNormal = (() => {
  const parts = [rect(0, 0, 48, 48, FLAT_N)];
  for (let x = 0; x < 48; x += 4) {
    parts.push(rect(x, 0, 1.5, 48, N(168, 128)));
    parts.push(rect(x + 1.5, 0, 1.5, 48, N(128, 128)));
    parts.push(rect(x + 3, 0, 1, 48, N(92, 128)));
  }
  return svg(parts.join(""));
})();

const corrugatedRough = (() => {
  const parts = [rect(0, 0, 48, 48, "#6e6e6e")];
  for (let x = 0; x < 48; x += 4) parts.push(rect(x, 0, 1.2, 48, "#969696"));
  for (const [x, y] of scatter(24, 563)) parts.push(dot(x, y, 0.8, "#9a9a9a", `opacity="0.5"`));
  return svg(parts.join(""));
})();

export const corrugatedMetalMaterial: PbrMaterialDefinition = {
  id: "corrugated_metal",
  label: "Corrugated metal",
  albedo: corrugatedAlbedo,
  normal: corrugatedNormal,
  roughness: corrugatedRough,
};

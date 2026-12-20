import { FLAT_N, N, dot, rect, scatter, svg } from "../primitives";
import type { PbrMaterialDefinition } from "../types";

/** PBR material maps: Weathered stain / grime. */
const stainAlbedo = (() => {
  const parts = [rect(0, 0, 48, 48, "#4e463a")];
  for (const [x, y, s] of scatter(84, 733)) {
    const fill = s > 1.22 ? "#3d4a35" : s > 1.05 ? "#5b4a38" : s > 0.85 ? "#2f3830" : "#6e4a31";
    parts.push(dot(x, y, 0.9 + s * 1.25, fill, `opacity="0.78"`));
  }
  for (let i = 0; i < 12; i++) {
    const x = (i * 13 + 5) % 44;
    parts.push(rect(x, (i * 7) % 34, 1.4, 6 + (i % 4) * 3, i % 3 === 0 ? "#3a4636" : "#332c24", `opacity="0.5"`));
  }
  return svg(parts.join(""));
})();

const stainNormal = (() => {
  const parts = [rect(0, 0, 48, 48, FLAT_N)];
  for (const [x, y, s] of scatter(54, 739)) {
    const dx = s > 1.1 ? 16 : -16;
    parts.push(dot(x, y, 1 + s, N(128 + dx, 128 - dx * 0.5), `opacity="0.65"`));
  }
  return svg(parts.join(""));
})();

const stainRough = (() => {
  const parts = [rect(0, 0, 48, 48, "#dedede")];
  for (const [x, y, s] of scatter(50, 743)) {
    parts.push(dot(x, y, 0.9 + s, s > 1.1 ? "#f0f0f0" : "#c4c4c4", `opacity="0.7"`));
  }
  return svg(parts.join(""));
})();

export const weatheredStainMaterial: PbrMaterialDefinition = {
  id: "weathered_stain",
  label: "Weathered stain / grime",
  albedo: stainAlbedo,
  normal: stainNormal,
  roughness: stainRough,
};

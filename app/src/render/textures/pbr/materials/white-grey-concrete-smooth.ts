import { FLAT_N, N, dot, line, rect, scatter, svg } from "../primitives";
import type { PbrMaterialDefinition } from "../types";

/** PBR material maps: White grey concrete smooth. */
const smoothConcreteAlbedo = (() => {
  const parts = [rect(0, 0, 48, 48, "#cfd1d2")];
  for (const [x, y, s] of scatter(42, 41)) {
    parts.push(dot(x, y, s * 0.7, s > 1.1 ? "#d8dadb" : "#c5c7c9", `opacity="0.55"`));
  }
  parts.push(line(4, 15, 22, 14.5, "#bcbec0", 0.7, `opacity="0.5"`));
  parts.push(line(26, 36, 43, 35.5, "#bcbec0", 0.7, `opacity="0.4"`));
  return svg(parts.join(""));
})();

const smoothConcreteNormal = (() => {
  const parts = [rect(0, 0, 48, 48, FLAT_N)];
  for (const [x, y, s] of scatter(20, 43)) {
    parts.push(dot(x, y, s * 1.6, s > 1.1 ? N(134, 130) : N(122, 126), `opacity="0.6"`));
  }
  return svg(parts.join(""));
})();

const smoothConcreteRough = (() => {
  const parts = [rect(0, 0, 48, 48, "#707070")];
  for (const [x, y, s] of scatter(34, 47)) {
    parts.push(dot(x, y, s * 0.8, s > 1.1 ? "#7a7a7a" : "#666666", `opacity="0.6"`));
  }
  return svg(parts.join(""));
})();

export const whiteGreyConcreteSmoothMaterial: PbrMaterialDefinition = {
  id: "white_grey_concrete_smooth",
  label: "White grey concrete smooth",
  albedo: smoothConcreteAlbedo,
  normal: smoothConcreteNormal,
  roughness: smoothConcreteRough,
};

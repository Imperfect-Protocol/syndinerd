import { FLAT_N, N, dot, line, rect, scatter, svg } from "../primitives";
import type { PbrMaterialDefinition } from "../types";

/** PBR material maps: White grey concrete rough. */
const roughConcreteAlbedo = (() => {
  const parts = [rect(0, 0, 48, 48, "#c4c6c7")];
  for (const [x, y, s] of scatter(90, 53)) {
    parts.push(dot(x, y, s * 0.8, s > 1.15 ? "#d6d8d9" : "#aeb1b3", `opacity="0.7"`));
  }
  for (let i = 0; i < 10; i++) {
    parts.push(line(i * 5, (i * 11) % 48, i * 5 + 3, ((i * 11) % 48) + 2, "#9ea1a3", 0.7, `opacity="0.45"`));
  }
  return svg(parts.join(""));
})();

const roughConcreteNormal = (() => {
  const parts = [rect(0, 0, 48, 48, FLAT_N)];
  for (const [x, y, s] of scatter(64, 59)) {
    const dx = s > 1.1 ? 10 : -10;
    parts.push(dot(x, y, s * 1.3, N(128 + dx, 128 - dx * 0.6), `opacity="0.75"`));
  }
  return svg(parts.join(""));
})();

const roughConcreteRough = (() => {
  const parts = [rect(0, 0, 48, 48, "#d0d0d0")];
  for (const [x, y, s] of scatter(70, 61)) {
    parts.push(dot(x, y, s * 0.8, s > 1.15 ? "#e2e2e2" : "#b8b8b8", `opacity="0.7"`));
  }
  return svg(parts.join(""));
})();

export const whiteGreyConcreteRoughMaterial: PbrMaterialDefinition = {
  id: "white_grey_concrete_rough",
  label: "White grey concrete rough",
  albedo: roughConcreteAlbedo,
  normal: roughConcreteNormal,
  roughness: roughConcreteRough,
};

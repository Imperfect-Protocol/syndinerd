import { FLAT_N, dot, rect, scatter, svg } from "../primitives";
import type { PbrMaterialDefinition } from "../types";

/** PBR material maps: White paint. */
const whitePaintAlbedo = (() => {
  const parts = [rect(0, 0, 48, 48, "#e9e9e3")];
  for (const [x, y, s] of scatter(24, 719)) parts.push(dot(x, y, s * 0.6, "#d0d0c8", `opacity="0.35"`));
  return svg(parts.join(""));
})();

const whitePaintNormal = svg(rect(0, 0, 48, 48, FLAT_N));

const whitePaintRough = (() => {
  const parts = [rect(0, 0, 48, 48, "#b4b4b4")];
  for (const [x, y, s] of scatter(18, 727)) parts.push(dot(x, y, s * 0.6, "#c8c8c8", `opacity="0.4"`));
  return svg(parts.join(""));
})();

export const whitePaintMaterial: PbrMaterialDefinition = {
  id: "white_paint",
  label: "White paint",
  albedo: whitePaintAlbedo,
  normal: whitePaintNormal,
  roughness: whitePaintRough,
};

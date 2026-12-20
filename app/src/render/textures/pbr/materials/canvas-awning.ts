import { FLAT_N, N, line, rect, svg } from "../primitives";
import type { PbrMaterialDefinition } from "../types";

/** PBR material maps: Striped canvas awning. */
const awningAlbedo = (() => {
  const parts = [rect(0, 0, 48, 48, "#e6ddc7")];
  for (let x = 0; x < 48; x += 12) {
    parts.push(rect(x, 0, 6, 48, "#a23b32"));
    parts.push(rect(x + 6, 0, 6, 48, "#e6ddc7"));
  }
  for (let y = 0; y < 48; y += 4) parts.push(line(0, y, 48, y, "#000000", 0.4, `opacity="0.08"`));
  return svg(parts.join(""));
})();

const awningNormal = (() => {
  const parts = [rect(0, 0, 48, 48, FLAT_N)];
  for (let y = 0; y < 48; y += 4) parts.push(rect(0, y, 48, 0.8, N(128, 136)));
  return svg(parts.join(""));
})();

const awningRough = (() => {
  const parts = [rect(0, 0, 48, 48, "#d0d0d0")];
  for (let y = 0; y < 48; y += 4) parts.push(rect(0, y, 48, 0.8, "#e0e0e0"));
  return svg(parts.join(""));
})();

export const canvasAwningMaterial: PbrMaterialDefinition = {
  id: "canvas_awning",
  label: "Striped canvas awning",
  albedo: awningAlbedo,
  normal: awningNormal,
  roughness: awningRough,
};

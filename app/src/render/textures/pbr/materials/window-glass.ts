import { FLAT_N, N, line, rect, svg } from "../primitives";
import type { PbrMaterialDefinition } from "../types";

/** PBR material maps: Window glass. */
const glassAlbedo = (() => {
  const parts = [rect(0, 0, 48, 48, "#17324b")];
  for (let i = -48; i < 96; i += 14) {
    parts.push(line(i, 48, i + 48, 0, "#4d7ea3", 3, `opacity="0.28"`));
    parts.push(line(i + 5, 48, i + 53, 0, "#b7dcf2", 1, `opacity="0.35"`));
  }
  parts.push(rect(0, 0, 48, 48, "#0b1a2a", `opacity="0.22"`));
  return svg(parts.join(""));
})();

const glassNormal = (() => {
  const parts = [rect(0, 0, 48, 48, FLAT_N)];
  parts.push(rect(0, 0, 48, 2, N(118, 140)));
  parts.push(rect(0, 46, 48, 2, N(138, 116)));
  return svg(parts.join(""));
})();

const glassRough = (() => {
  const parts = [rect(0, 0, 48, 48, "#222222")];
  for (let i = -48; i < 96; i += 14) {
    parts.push(line(i, 48, i + 48, 0, "#383838", 2, `opacity="0.6"`));
  }
  return svg(parts.join(""));
})();

export const windowGlassMaterial: PbrMaterialDefinition = {
  id: "window_glass",
  label: "Window glass",
  albedo: glassAlbedo,
  normal: glassNormal,
  roughness: glassRough,
};

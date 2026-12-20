import { FLAT_N, N, dot, rect, scatter, svg } from "../primitives";
import type { PbrMaterialDefinition } from "../types";

/** PBR material maps: Dark grey tarmac / asphalt. */
const tarmacAlbedo = (() => {
  const parts = [rect(0, 0, 48, 48, "#2f3236")];
  for (const [x, y, s] of scatter(110, 71)) {
    const fill = s > 1.3 ? "#4b5057" : s > 1.0 ? "#3d4147" : "#23262a";
    parts.push(dot(x, y, 0.45 + s * 0.25, fill, `opacity="0.85"`));
  }
  return svg(parts.join(""));
})();

const tarmacNormal = (() => {
  const parts = [rect(0, 0, 48, 48, FLAT_N)];
  for (const [x, y, s] of scatter(70, 73)) {
    const dx = s > 1.2 ? 14 : -14;
    parts.push(dot(x, y, 0.7 + s * 0.3, N(128 + dx, 128 - dx * 0.5), `opacity="0.7"`));
  }
  return svg(parts.join(""));
})();

const tarmacRough = (() => {
  const parts = [rect(0, 0, 48, 48, "#c8c8c8")];
  for (const [x, y, s] of scatter(80, 79)) {
    parts.push(dot(x, y, 0.6 + s * 0.25, s > 1.2 ? "#e0e0e0" : "#b0b0b0", `opacity="0.75"`));
  }
  return svg(parts.join(""));
})();

export const darkGreyTarmacMaterial: PbrMaterialDefinition = {
  id: "dark_grey_tarmac",
  label: "Dark grey tarmac / asphalt",
  albedo: tarmacAlbedo,
  normal: tarmacNormal,
  roughness: tarmacRough,
};

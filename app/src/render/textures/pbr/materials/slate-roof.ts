import { FLAT_N, N, dot, rect, scatter, svg } from "../primitives";
import type { PbrMaterialDefinition } from "../types";

/** PBR material maps: Slate roof. */
const slateAlbedo = (() => {
  const parts = [rect(0, 0, 48, 48, "#2f3944")];
  const tones = ["#4b5865", "#414d59", "#556371", "#3b4753"];
  for (let row = 0; row < 6; row++) {
    const y = row * 8;
    const off = row % 2 === 0 ? 0 : 6;
    for (let x = off - 12; x < 48; x += 12) {
      parts.push(rect(x + 0.8, y, 10.4, 6.6, tones[(row * 2 + Math.abs(x)) % tones.length]));
      parts.push(rect(x + 0.8, y, 10.4, 1, "#71808f", `opacity="0.28"`));
      parts.push(rect(x + 0.8, y + 6, 10.4, 0.8, "#1e2630", `opacity="0.65"`));
    }
  }
  return svg(parts.join(""));
})();

const slateNormal = (() => {
  const parts = [rect(0, 0, 48, 48, FLAT_N)];
  for (let row = 0; row < 6; row++) {
    const y = row * 8;
    parts.push(rect(0, y, 48, 1, N(128, 112)));
    parts.push(rect(0, y + 6, 48, 1, N(128, 146)));
    const off = row % 2 === 0 ? 0 : 6;
    for (let x = off; x < 48; x += 12) parts.push(rect(x, y, 1, 7, N(116, 128)));
  }
  return svg(parts.join(""));
})();

const slateRough = (() => {
  const parts = [rect(0, 0, 48, 48, "#8a8a8a")];
  for (const [x, y, s] of scatter(40, 541)) parts.push(dot(x, y, s * 0.6, s > 1.1 ? "#a2a2a2" : "#747474", `opacity="0.5"`));
  return svg(parts.join(""));
})();

export const slateRoofMaterial: PbrMaterialDefinition = {
  id: "slate_roof",
  label: "Slate roof",
  albedo: slateAlbedo,
  normal: slateNormal,
  roughness: slateRough,
};

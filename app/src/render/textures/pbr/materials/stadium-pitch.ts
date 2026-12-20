import { FLAT_N, N, dot, rect, scatter, svg } from "../primitives";
import type { PbrMaterialDefinition } from "../types";

/** PBR material maps: Stadium pitch. */
const pitchAlbedo = (() => {
  const parts = [rect(0, 0, 48, 48, "#2f6a2d")];
  for (let i = 0; i < 6; i++) {
    parts.push(rect(i * 8, 0, 8, 48, i % 2 === 0 ? "#377a34" : "#2b6029"));
  }
  for (const [x, y, s] of scatter(54, 653)) {
    parts.push(dot(x, y, 0.6 + s * 0.3, s > 1.1 ? "#4f8f47" : "#285c26", `opacity="0.55"`));
  }
  return svg(parts.join(""));
})();

const pitchNormal = (() => {
  const parts = [rect(0, 0, 48, 48, FLAT_N)];
  for (let i = 0; i < 6; i++) parts.push(rect(i * 8, 0, 1, 48, N(128, 134)));
  for (const [x, y, s] of scatter(30, 659)) parts.push(dot(x, y, 0.7, N(130, 128), `opacity="0.4"`));
  return svg(parts.join(""));
})();

const pitchRough = (() => {
  const parts = [rect(0, 0, 48, 48, "#c8c8c8")];
  for (let i = 0; i < 6; i++) parts.push(rect(i * 8, 0, 8, 48, i % 2 === 0 ? "#d2d2d2" : "#bebebe"));
  return svg(parts.join(""));
})();

export const stadiumPitchMaterial: PbrMaterialDefinition = {
  id: "stadium_pitch",
  label: "Stadium pitch",
  albedo: pitchAlbedo,
  normal: pitchNormal,
  roughness: pitchRough,
};

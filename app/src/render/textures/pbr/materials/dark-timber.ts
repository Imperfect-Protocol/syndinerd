import { FLAT_N, N, dot, line, rect, scatter, svg } from "../primitives";
import type { PbrMaterialDefinition } from "../types";

/** PBR material maps: Dark timber. */
const timberAlbedo = (() => {
  const parts = [rect(0, 0, 48, 48, "#4b3525")];
  for (let row = 0; row < 6; row++) {
    const y = row * 8;
    parts.push(rect(0, y, 48, 7, row % 2 === 0 ? "#523a29" : "#463021"));
    parts.push(rect(0, y + 7, 48, 1, "#2b1c12"));
    for (let i = 0; i < 4; i++) {
      const yy = y + 1 + ((row * 3 + i * 2) % 6);
      parts.push(line((i * 14 + row * 5) % 48, yy, ((i * 14 + row * 5) % 48) + 12, yy + 0.4,
        i % 2 ? "#6b4c35" : "#352318", 0.7, `opacity="0.65"`));
    }
    parts.push(dot((row * 17 + 9) % 48, y + 3, 0.8, "#2f2016", `opacity="0.7"`));
  }
  return svg(parts.join(""));
})();

const timberNormal = (() => {
  const parts = [rect(0, 0, 48, 48, FLAT_N)];
  for (let row = 0; row < 6; row++) {
    const y = row * 8;
    parts.push(rect(0, y, 48, 1, N(128, 108)));
    parts.push(rect(0, y + 1.5, 48, 1, N(128, 140)));
    for (let i = 0; i < 3; i++) parts.push(line((i * 17 + row * 5) % 48, y + 3 + i, ((i * 17 + row * 5) % 48) + 9, y + 3 + i, N(122, 128), 0.6, `opacity="0.5"`));
  }
  return svg(parts.join(""));
})();

const timberRough = (() => {
  const parts = [rect(0, 0, 48, 48, "#a6a6a6")];
  for (let row = 0; row < 6; row++) parts.push(rect(0, row * 8 + 7, 48, 1, "#d0d0d0"));
  for (const [x, y, s] of scatter(34, 617)) parts.push(dot(x, y, s * 0.6, "#8c8c8c", `opacity="0.4"`));
  return svg(parts.join(""));
})();

export const darkTimberMaterial: PbrMaterialDefinition = {
  id: "dark_timber",
  label: "Dark timber",
  albedo: timberAlbedo,
  normal: timberNormal,
  roughness: timberRough,
};

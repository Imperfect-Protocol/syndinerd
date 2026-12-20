import { FLAT_N, N, dot, line, rect, scatter, svg } from "../primitives";
import type { PbrMaterialDefinition } from "../types";

/** PBR material maps: Dark brown mud. */
const mudAlbedo = (() => {
  const parts = [rect(0, 0, 48, 48, "#4a3526")];
  for (const [x, y, s] of scatter(38, 83)) {
    parts.push(dot(x, y, 1.2 + s * 1.4, s > 1.15 ? "#5c4431" : "#3b2a1e", `opacity="0.65"`));
  }
  for (let i = 0; i < 7; i++) {
    const x = (i * 13 + 5) % 44;
    const y = (i * 17 + 3) % 42;
    parts.push(line(x, y, x + 4, y + 3, "#2c1e15", 1, `opacity="0.55"`));
  }
  return svg(parts.join(""));
})();

const mudNormal = (() => {
  const parts = [rect(0, 0, 48, 48, FLAT_N)];
  for (const [x, y, s] of scatter(44, 89)) {
    const dx = s > 1.15 ? 18 : -18;
    const dy = s > 1.3 ? 12 : -10;
    parts.push(dot(x, y, 1.4 + s * 1.2, N(128 + dx, 128 + dy), `opacity="0.75"`));
  }
  return svg(parts.join(""));
})();

const mudRough = (() => {
  const parts = [rect(0, 0, 48, 48, "#dedede")];
  for (const [x, y, s] of scatter(36, 97)) {
    parts.push(dot(x, y, 1.4 + s * 1.3, s > 1.15 ? "#eeeeee" : "#b8b8b8", `opacity="0.7"`));
  }
  return svg(parts.join(""));
})();

export const darkBrownMudMaterial: PbrMaterialDefinition = {
  id: "dark_brown_mud",
  label: "Dark brown mud",
  albedo: mudAlbedo,
  normal: mudNormal,
  roughness: mudRough,
};

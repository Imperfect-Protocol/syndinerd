import { FLAT_N, N, dot, rect, scatter, svg } from "../primitives";
import type { PbrMaterialDefinition } from "../types";

/** PBR material maps: Dark red brick. */
const brickAlbedo = (() => {
  const parts = [rect(0, 0, 48, 48, "#3c2422")];
  const colors = ["#6f2f29", "#74342d", "#662a25", "#7a3830"];
  for (let row = 0; row < 4; row++) {
    const y = row * 12;
    const off = row % 2 === 0 ? 0 : -12;
    for (let col = 0; col < 3; col++) {
      const x = off + col * 24 + 1;
      parts.push(rect(x, y + 1, 22, 10, colors[(row + col) % colors.length]));
      parts.push(rect(x, y + 1, 22, 2, "#ffffff", `opacity="0.10"`));
      parts.push(rect(x, y + 9, 22, 2, "#000000", `opacity="0.18"`));
    }
  }
  return svg(parts.join(""));
})();

const brickNormal = (() => {
  const parts = [rect(0, 0, 48, 48, FLAT_N)];
  for (let row = 0; row < 4; row++) {
    const y = row * 12;
    parts.push(rect(0, y, 48, 1.5, N(106, 128)));
    const off = row % 2 === 0 ? 0 : 12;
    for (let x = off; x < 48; x += 24) {
      parts.push(rect(x, y, 1.5, 12, N(128, 106)));
    }
    parts.push(rect(0, y + 2, 48, 1, N(140, 130)));
  }
  return svg(parts.join(""));
})();

const brickRough = (() => {
  const parts = [rect(0, 0, 48, 48, "#b4b4b4")];
  for (let row = 0; row < 4; row++) {
    parts.push(rect(0, row * 12, 48, 1.5, "#e2e2e2"));
    const off = row % 2 === 0 ? 0 : 12;
    for (let x = off; x < 48; x += 24) parts.push(rect(x, row * 12, 1.5, 12, "#e2e2e2"));
  }
  for (const [x, y, s] of scatter(26, 7)) {
    parts.push(dot(x, y, s, s > 1.1 ? "#c4c4c4" : "#9e9e9e", `opacity="0.5"`));
  }
  return svg(parts.join(""));
})();

export const darkRedBrickMaterial: PbrMaterialDefinition = {
  id: "dark_red_brick",
  label: "Dark red brick",
  albedo: brickAlbedo,
  normal: brickNormal,
  roughness: brickRough,
};

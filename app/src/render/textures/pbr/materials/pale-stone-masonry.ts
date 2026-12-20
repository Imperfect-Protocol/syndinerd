import { FLAT_N, N, dot, rect, scatter, svg } from "../primitives";
import type { PbrMaterialDefinition } from "../types";

/** PBR material maps: Pale stone masonry. */
const stoneAlbedo = (() => {
  const parts = [rect(0, 0, 48, 48, "#9d9687")];
  const tones = ["#d2cab7", "#c9c0ad", "#d8d0be", "#c3b9a5"];
  for (let row = 0; row < 6; row++) {
    const y = row * 8;
    const off = row % 2 === 0 ? 0 : -8;
    for (let col = 0; col < 4; col++) {
      const x = off + col * 16 + 1;
      parts.push(rect(x, y + 1, 14, 6, tones[(row + col) % tones.length]));
      parts.push(rect(x, y + 1, 14, 1, "#f0eadb", `opacity="0.28"`));
      parts.push(rect(x, y + 6, 14, 1, "#8d8575", `opacity="0.4"`));
    }
  }
  for (const [x, y, s] of scatter(34, 503)) parts.push(dot(x, y, s * 0.35, "#8b8374", `opacity="0.25"`));
  return svg(parts.join(""));
})();

const stoneNormal = (() => {
  const parts = [rect(0, 0, 48, 48, FLAT_N)];
  for (let row = 0; row < 6; row++) {
    const y = row * 8;
    parts.push(rect(0, y, 48, 1, N(112, 128)));
    parts.push(rect(0, y + 1, 48, 1, N(144, 128)));
    const off = row % 2 === 0 ? 0 : 8;
    for (let x = off; x < 48; x += 16) parts.push(rect(x, y, 1, 8, N(128, 112)));
  }
  return svg(parts.join(""));
})();

const stoneRough = (() => {
  const parts = [rect(0, 0, 48, 48, "#c2c2c2")];
  for (const [x, y, s] of scatter(44, 509)) parts.push(dot(x, y, s * 0.7, s > 1.1 ? "#d4d4d4" : "#a6a6a6", `opacity="0.5"`));
  return svg(parts.join(""));
})();

export const paleStoneMasonryMaterial: PbrMaterialDefinition = {
  id: "pale_stone_masonry",
  label: "Pale stone masonry",
  albedo: stoneAlbedo,
  normal: stoneNormal,
  roughness: stoneRough,
};

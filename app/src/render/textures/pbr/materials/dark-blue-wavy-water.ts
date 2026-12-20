import { FLAT_N, N, dot, line, path, rect, scatter, svg } from "../primitives";
import type { PbrMaterialDefinition } from "../types";

/** PBR material maps: Dark blue slightly wavy water. */
const waterAlbedo = (() => {
  const parts = [rect(0, 0, 48, 48, "#14385c")];
  // faint broad swells under the sparkle grain
  for (let i = 0; i < 5; i++) {
    const y = i * 10 + 2;
    parts.push(path(`M0 ${y} Q12 ${y - 2} 24 ${y} T48 ${y}`, "#1d4a73", 1.1, `opacity="0.55"`));
  }
  // lots of tiny grainy glints
  for (const [x, y, s] of scatter(140, 311)) {
    const bright = s > 1.12;
    const r = 0.25 + (s - 0.5) * 0.42;
    parts.push(dot(x, y, r, bright ? "#dcf4ff" : "#74b1d8", `opacity="${(0.3 + (s - 0.5) * 0.55).toFixed(2)}"`));
  }
  // sharp small wave-tip slashes
  for (const [x, y, s] of scatter(30, 317)) {
    parts.push(line(x, y, x + 1.4 + s, y - 0.8, "#c5ecff", 0.45, `opacity="0.65"`));
  }
  return svg(parts.join(""));
})();

const waterNormal = (() => {
  const parts = [rect(0, 0, 48, 48, FLAT_N)];
  // dense sharp little normal grains / wave tips
  for (const [x, y, s] of scatter(170, 421)) {
    const dx = (s - 1.0) * 145;
    const dy = (((Math.floor(x * 7 + y * 13) % 17) - 8) / 8) * 115;
    parts.push(dot(x, y, 0.4 + (s - 0.5) * 0.7, N(128 + dx, 128 + dy), `opacity="0.92"`));
  }
  for (const [x, y, s] of scatter(42, 431)) {
    const bright = s > 1.0;
    parts.push(line(x, y, x + 1.3 + s, y - 0.8,
      N(bright ? 198 : 62, bright ? 98 : 162), 0.85, `opacity="0.9"`));
  }
  return svg(parts.join(""));
})();

const waterRough = (() => {
  const parts = [rect(0, 0, 48, 48, "#181818")];
  for (const [x, y, s] of scatter(150, 441)) {
    const v = Math.max(45, Math.min(245, Math.round(105 + (s - 0.5) * 260)));
    parts.push(dot(x, y, 0.28 + (s - 0.5) * 0.42, N(v, v, v), `opacity="0.82"`));
  }
  for (const [x, y, s] of scatter(28, 451)) {
    parts.push(line(x, y, x + 1.8 + s, y - 0.7, "#d4d4d4", 0.5, `opacity="0.75"`));
  }
  return svg(parts.join(""));
})();

export const darkBlueWavyWaterMaterial: PbrMaterialDefinition = {
  id: "dark_blue_wavy_water",
  label: "Dark blue slightly wavy water",
  albedo: waterAlbedo,
  normal: waterNormal,
  roughness: waterRough,
};

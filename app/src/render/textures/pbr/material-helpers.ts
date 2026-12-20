/** Shared generators for families of PBR material maps. */
import { FLAT_N, N, dot, line, rect, scatter, svg } from "./primitives";

export const plasterAlbedo = (base: string, hi: string, lo: string, seed: number): string => {
  const parts = [rect(0, 0, 48, 48, base)];
  for (const [x, y, s] of scatter(70, seed)) {
    parts.push(dot(x, y, 0.8 + s * 0.7, s > 1.1 ? hi : lo, `opacity="0.35"`));
  }
  parts.push(line(5, 12, 17, 12.4, lo, 0.5, `opacity="0.45"`));
  parts.push(line(30, 33, 42, 32.6, lo, 0.5, `opacity="0.4"`));
  return svg(parts.join(""));
};

export const plasterNormal = (seed: number): string => {
  const parts = [rect(0, 0, 48, 48, FLAT_N)];
  for (const [x, y, s] of scatter(44, seed)) {
    parts.push(dot(x, y, 0.9 + s * 0.8, s > 1.1 ? N(136, 131) : N(120, 125), `opacity="0.5"`));
  }
  return svg(parts.join(""));
};

export const plasterRough = (base: string, seed: number): string => {
  const parts = [rect(0, 0, 48, 48, base)];
  for (const [x, y, s] of scatter(38, seed)) {
    parts.push(dot(x, y, 0.8 + s * 0.6, s > 1.1 ? "#d6d6d6" : "#b4b4b4", `opacity="0.45"`));
  }
  return svg(parts.join(""));
};

export function paintedPanels(base: string, seam: string, hi: string, seed: number, plankRows = 6) {
  const albedoParts = [rect(0, 0, 48, 48, base)];
  const normalParts = [rect(0, 0, 48, 48, FLAT_N)];
  const roughParts = [rect(0, 0, 48, 48, "#4a4a4a")];
  const rowH = 48 / plankRows;
  for (let row = 0; row < plankRows; row++) {
    const y = row * rowH;
    albedoParts.push(rect(0, y, 48, rowH - 1, row % 2 === 0 ? base : seam, `opacity="0.18"`));
    albedoParts.push(rect(0, y + rowH - 1, 48, 1, seam, `opacity="0.55"`));
    normalParts.push(rect(0, y + rowH - 1, 48, 1, N(128, 110)));
    roughParts.push(rect(0, y + rowH - 1, 48, 1, "#787878"));
  }
  for (const [x, y, s] of scatter(28, seed)) {
    albedoParts.push(dot(x, y, 0.5 + s * 0.25, hi, `opacity="0.25"`));
    normalParts.push(dot(x, y, 0.5 + s * 0.25, N(134, 128), `opacity="0.45"`));
  }
  for (let y = 0; y < 48; y += 12) {
    for (let x = 4; x < 48; x += 10) {
      albedoParts.push(dot(x, y + 3, 0.7, hi, `opacity="0.35"`));
      normalParts.push(dot(x, y + 3, 0.7, N(150, 140), `opacity="0.6"`));
    }
  }
  return {
    albedo: svg(albedoParts.join("")),
    normal: svg(normalParts.join("")),
    rough: svg(roughParts.join("")),
  };
}

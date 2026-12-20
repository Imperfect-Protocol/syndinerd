export const svg = (body: string): string =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 48 48">${body}</svg>`;
export const rect = (x: number, y: number, w: number, h: number, fill: string, extra = ""): string =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}" ${extra}/>`;
export const line = (x1: number, y1: number, x2: number, y2: number, stroke: string, width = 1, extra = ""): string =>
  `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${stroke}" stroke-width="${width}" ${extra}/>`;
export const dot = (x: number, y: number, r: number, fill: string, extra = ""): string =>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" ${extra}/>`;
export const path = (d: string, stroke: string, width: number, extra = ""): string =>
  `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${width}" ${extra}/>`;

/** Deterministic scatter helper (stable across renders). */
export function scatter(count: number, seed: number): Array<[number, number, number]> {
  const out: Array<[number, number, number]> = [];
  let h = seed >>> 0;
  for (let i = 0; i < count; i++) {
    h = (Math.imul(h, 1664525) + 1013904223) >>> 0;
    const x = (h % 480) / 10;
    h = (Math.imul(h, 1664525) + 1013904223) >>> 0;
    const y = (h % 480) / 10;
    h = (Math.imul(h, 1664525) + 1013904223) >>> 0;
    out.push([x, y, 0.5 + (h % 10) / 10]);
  }
  return out;
}

export const N = (r: number, g: number, b = 255): string =>
  `rgb(${Math.max(0, Math.min(255, Math.round(r)))},${Math.max(0, Math.min(255, Math.round(g)))},${Math.max(0, Math.min(255, Math.round(b)))})`;
export const FLAT_N = N(128, 128);

// --- dark red brick -------------------------------------------------------

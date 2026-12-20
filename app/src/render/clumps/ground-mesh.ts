/** Ground mesh geometry: regular/chunked triangle grids for the infinite
 *  ground and the claim grid. */
import { WORLD_SIZE } from "@/lib/world/terrain";

export const GROUND_RADIUS = 208;
export const GROUND_CELLS = GROUND_RADIUS * 2;

/** A regular triangle grid of local tile coordinates, diagonal (i,j)->(i+1,j+1)
 *  to match the city and highlight quads exactly. `step` is the local
 *  spacing of one cell (the claim grid uses 1/3-tile cells so its lines
 *  follow the terrain smoothly). */
export function gridMesh(cells: number, step = 1): { verts: Float32Array; indices: Uint32Array } {
  const verts = new Float32Array((cells + 1) * (cells + 1) * 2);
  let v = 0;
  for (let j = 0; j <= cells; j++) {
    for (let i = 0; i <= cells; i++) {
      verts[v++] = i * step;
      verts[v++] = j * step;
    }
  }
  const indices = new Uint32Array(cells * cells * 6);
  let n = 0;
  for (let j = 0; j < cells; j++) {
    for (let i = 0; i < cells; i++) {
      const a = j * (cells + 1) + i;
      const b = a + 1;
      const c = a + cells + 1;
      const d = c + 1;
      indices[n++] = a; indices[n++] = b; indices[n++] = d;
      indices[n++] = a; indices[n++] = d; indices[n++] = c;
    }
  }
  return { verts, indices };
}

/** Claim-grid tessellation: 3 subsegments per tile edge (two extra points
 *  between grid corners) so the draped lines follow the relief smoothly. */
export const GRID_SUBDIV = 3;
export const GRID_CELLS = WORLD_SIZE * GRID_SUBDIV;

/** Ground mesh chunk size (tiles) for per-frustum culling. */
export const GROUND_CHUNK_CELLS = 32;

export interface GroundChunk {
  firstIndex: number;
  indexCount: number;
  cx: number;
  cy: number;
  radius: number;
}

export function chunkedGridMesh(cells: number, chunkCells: number): {
  verts: Float32Array;
  indices: Uint32Array;
  chunks: GroundChunk[];
} {
  const verts = new Float32Array((cells + 1) * (cells + 1) * 2);
  let v = 0;
  for (let j = 0; j <= cells; j++) {
    for (let i = 0; i <= cells; i++) {
      verts[v++] = i;
      verts[v++] = j;
    }
  }
  const indices = new Uint32Array(cells * cells * 6);
  const chunks: GroundChunk[] = [];
  let n = 0;
  for (let cy0 = 0; cy0 < cells; cy0 += chunkCells) {
    const cy1 = Math.min(cells, cy0 + chunkCells);
    for (let cx0 = 0; cx0 < cells; cx0 += chunkCells) {
      const cx1 = Math.min(cells, cx0 + chunkCells);
      const firstIndex = n;
      for (let j = cy0; j < cy1; j++) {
        for (let i = cx0; i < cx1; i++) {
          const a = j * (cells + 1) + i;
          const b = a + 1;
          const c = a + cells + 1;
          const d = c + 1;
          indices[n++] = a; indices[n++] = b; indices[n++] = d;
          indices[n++] = a; indices[n++] = d; indices[n++] = c;
        }
      }
      const hx = (cx1 - cx0) * 0.5;
      const hy = (cy1 - cy0) * 0.5;
      chunks.push({
        firstIndex,
        indexCount: n - firstIndex,
        cx: (cx0 + cx1) * 0.5,
        cy: (cy0 + cy1) * 0.5,
        radius: Math.hypot(hx, hy, 2.0) + 0.5,
      });
    }
  }
  return { verts, indices, chunks };
}


import type { LightMapMesh } from "imperfect-graphics";
import type { TerrainField } from "@/lib/world/terrain";
import { WORLD_SIZE, elevationOf } from "@/lib/world/terrain";

/** Builds the 48×48 UV-grid ground patch mesh for the light-map bake
 *  from the CPU terrain field (same noise, cuts and relief as the GPU). */
export class GroundMeshBuilder {
  static build(field: TerrainField, originI: number, originJ: number): LightMapMesh {
    const cells = WORLD_SIZE;
    const vertices = GroundMeshBuilder.vertices(field, originI, originJ, cells);
    const area = GroundMeshBuilder.area(field, originI, originJ, cells);
    return {
      cols: cells,
      rows: cells,
      vertices,
      originX: originI,
      originY: originJ,
      sizeX: cells,
      sizeY: cells,
      area,
    };
  }

  private static vertices(
    field: TerrainField,
    originI: number,
    originJ: number,
    cells: number
  ): Float32Array {
    const n = cells + 1;
    const vertices = new Float32Array(n * n * 6);
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        const x = originI + i;
        const y = originJ + j;
        const normal = GroundMeshBuilder.normalAt(field, x, y);
        const o = (j * n + i) * 6;
        vertices[o] = x;
        vertices[o + 1] = y;
        vertices[o + 2] = elevationOf(field.heightAt(x, y));
        vertices[o + 3] = normal[0];
        vertices[o + 4] = normal[1];
        vertices[o + 5] = normal[2];
      }
    }
    return vertices;
  }

  private static normalAt(
    field: TerrainField,
    x: number,
    y: number
  ): [number, number, number] {
    const e = 0.75;
    const surface = (px: number, py: number): number => elevationOf(field.heightAt(px, py));
    const dx = (surface(x + e, y) - surface(x - e, y)) / (2 * e);
    const dy = (surface(x, y + e) - surface(x, y - e)) / (2 * e);
    const l = Math.hypot(-dx, -dy, 1);
    return [-dx / l, -dy / l, 1 / l];
  }

  private static area(field: TerrainField, originI: number, originJ: number, cells: number): number {
    let area = 0;
    const surface = (x: number, y: number): number => elevationOf(field.heightAt(x, y));
    for (let j = 0; j < cells; j++) {
      for (let i = 0; i < cells; i++) {
        const x = originI + i;
        const y = originJ + j;
        const z00 = surface(x, y);
        const z10 = surface(x + 1, y);
        const z01 = surface(x, y + 1);
        const z11 = surface(x + 1, y + 1);
        area += GroundMeshBuilder.triangleArea([x, y, z00], [x + 1, y, z10], [x + 1, y + 1, z11]);
        area += GroundMeshBuilder.triangleArea([x, y, z00], [x + 1, y + 1, z11], [x, y + 1, z01]);
      }
    }
    return area;
  }

  private static triangleArea(
    a: [number, number, number],
    b: [number, number, number],
    c: [number, number, number]
  ): number {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    const cx = uy * vz - uz * vy;
    const cy = uz * vx - ux * vz;
    const cz = ux * vy - uy * vx;
    return 0.5 * Math.hypot(cx, cy, cz);
  }
}

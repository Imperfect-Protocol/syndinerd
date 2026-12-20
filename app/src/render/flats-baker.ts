import { WORLD_SIZE, type FlatPatch } from "@/lib/world/terrain";

/** Bakes the building/road/boat height cuts into the four-layer bitmap
 *  uploaded to the GPU: one header vec4 plus 48×48 tiles per layer,
 *  packed four tiles per vec4. */
export class FlatsBaker {
  static bake(flats: FlatPatch[], originI: number, originJ: number): Float32Array {
    const row = 12;
    const layer = row * WORLD_SIZE;
    const data = new Float32Array((1 + 3 * layer) * 4);
    for (let k = 4; k < data.length; k++) data[k] = 1e6;
    data[0] = originI;
    data[1] = originJ;
    const base = { building: 1, road: 1 + layer, boat: 1 + 2 * layer };
    for (const flat of flats) {
      this.stampFlat(data, flat, originI, originJ, base[flat.layer ?? "building"], row);
    }
    return data;
  }

  private static stampFlat(
    data: Float32Array,
    flat: FlatPatch,
    originI: number,
    originJ: number,
    offset: number,
    row: number
  ): void {
    const x0 = Math.max(0, flat.x - originI);
    const y0 = Math.max(0, flat.y - originJ);
    const x1 = Math.min(WORLD_SIZE - 1, flat.x - originI + flat.w - 1);
    const y1 = Math.min(WORLD_SIZE - 1, flat.y - originJ + flat.d - 1);
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const k = (offset + row * y + (x >> 2)) * 4 + (x & 3);
        if (flat.z < data[k]) data[k] = flat.z;
      }
    }
  }
}

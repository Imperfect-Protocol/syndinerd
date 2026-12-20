import type { God } from "@/lib/economy/god";
import type { BuildingKind } from "@/lib/economy/god";
import { rotatedFootprint } from "@/buildings/registry";

/** Hover validation + claim preview for a placement session: the
 *  footprint shows green where it fits and red where it does not, and
 *  the plaza + road tiles show in dark green. Runs against the local
 *  mirror God — deterministic, no server round-trip per hover. */
export class PlacementPreviewFactory {
  static for(
    god: God,
    kind: BuildingKind,
    rotRequest: number,
    autoFacing: boolean
  ) {
    return (tiles: Array<[number, number]>) => {
      const [gi, gj] = tiles[0];
      const oI = god.terrain.originI;
      const oJ = god.terrain.originJ;
      const i = gi - oI;
      const j = gj - oJ;
      const rot = autoFacing ? god.facingFor(kind, i, j, rotRequest) : rotRequest;
      const res = god.previewPlacement(kind, rot, i, j);
      const [rw, rh] = rotatedFootprint(kind, rot);
      const footprint = PlacementPreviewFactory.footprint(gi, gj, rw, rh);
      const globalise = (ts: Array<[number, number]>) =>
        ts.map(([x, y]) => [x + oI, y + oJ] as [number, number]);
      return { ok: res.ok, aux: [...globalise(res.plaza), ...globalise(res.road)], tiles: footprint };
    };
  }

  private static footprint(
    gi: number,
    gj: number,
    rw: number,
    rh: number
  ): Array<[number, number]> {
    const footprint: Array<[number, number]> = [];
    for (let y = 0; y < rh; y++) {
      for (let x = 0; x < rw; x++) footprint.push([gi + x, gj + y]);
    }
    return footprint;
  }
}

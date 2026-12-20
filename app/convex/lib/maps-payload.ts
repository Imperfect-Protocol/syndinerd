import { God, type EconomyState } from "../../src/lib/economy/god";

/** The agent's maps: derived deterministically from the stored ledger. */
export class MapsPayloadBuilder {
  static build(state: EconomyState) {
    const god = new God(state);
    const maps = god.maps();
    return {
      seed: state.seed,
      originI: state.originI,
      originJ: state.originJ,
      founded: state.founded,
      day: state.day,
      heightmap: Array.from(god.patchVertexHeights()),
      tiles: Array.from(maps.tiles),
      buildings: Array.from(maps.buildings),
      index: Array.from(maps.index),
      buildingsById: MapsPayloadBuilder.buildingsById(state),
      labels: MapsPayloadBuilder.labels(),
    };
  }

  private static buildingsById(state: EconomyState): Record<string, Record<string, unknown>> {
    const out: Record<string, Record<string, unknown>> = {};
    for (const b of state.buildings) {
      const record: Record<string, unknown> = { kind: b.kind, i: b.i, j: b.j, rot: b.rot };
      if (b.dockId !== undefined) record.dockId = b.dockId;
      out[String(b.id)] = record;
    }
    return out;
  }

  private static labels() {
    return {
      tiles: "roadsmap values are painted tile ids: 0 water, 1 sand, 2 coast, 3 grass, 4 gravel, 5 concrete, 6 road",
      roadsmap: "the painted 48×48 tile grid; road squares are 6 (TILE.ROAD), water squares are 0",
      buildingsmap: "1 where a building's or boat's footprint stands, else 0",
      indexmap: "building id per tile, 0 when empty; ids are the keys of buildingsById",
      serverheightmap: "49×49 per-vertex heights, values[j*49+i]; the ground the client draws",
      buildingsById: "ledger records: kind, local tile i/j, rot 0..3, and dockId for boats",
      coords: "God coords are 1-based: (1,1) is the plot's north-east corner; local tile = { i: 48 - x - footprintW + 1, j: y - 1 }; map index = j*48 + i with (0,0) at the window's north-west corner",
      rules: "buildable land = tile != water(0); taken = buildingsmap 1, or front-plaza concrete (roadsmap 5 with buildingsmap 0), or road (6), or water; docks need water within reach and their road strip (2 tiles beyond the front edge) on dry land; boats float on free water within 5 tiles of a dock on the same water body, max 4 boats per dock",
      founding: "before founding, only `build town hall at x y` is valid and it always pins the plot at world origin (0,0); the maps above describe the window at originI/originJ — found first, then re-fetch the maps",
    };
  }
}

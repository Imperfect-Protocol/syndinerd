import { describe, expect, it } from "vitest";
import {
  ASSETS,
  BUILDING_KINDS,
  TEMPLATES,
  findAsset,
  footprintOf,
  rotatedFootprint,
  rulesFor,
  templateHeight,
} from "../src/buildings/registry";
import { dockWaterBody, servingDock } from "../src/buildings/fishboat";
import { roadSideInvalid } from "../src/buildings/dock";
import { TILE } from "../src/lib/world/terrain";
import type { Building, BuildingKind, PlacementContext } from "../src/buildings/spec";

const SIZE = 48;
const idx = (x: number, y: number): number => y * SIZE + x;

/** A grass plot with the God's own footprint lookup — kind rules are pure. */
function context(overrides: Partial<PlacementContext> = {}): PlacementContext {
  return {
    size: SIZE,
    tiles: new Uint8Array(SIZE * SIZE).fill(TILE.GRASS),
    occ: new Uint8Array(SIZE * SIZE),
    buildings: [],
    footprint: rotatedFootprint,
    ...overrides,
  };
}

function building(id: number, kind: BuildingKind, i: number, j: number, rot = 0, dockId?: number): Building {
  const b: Building = { id, kind, i, j, rot, placedDay: 1 };
  if (dockId !== undefined) b.dockId = dockId;
  return b;
}

describe("building registry", () => {
  it("lists every kind in alias-priority order", () => {
    expect(BUILDING_KINDS).toEqual([
      "town_hall", "house", "dock", "fishboat", "market", "church", "yard", "car_park",
    ]);
  });

  it("has a spec and a template per kind", () => {
    for (const kind of BUILDING_KINDS) {
      expect(ASSETS[kind].kind).toBe(kind);
      expect(TEMPLATES[kind].w).toBeGreaterThan(0);
      expect(TEMPLATES[kind].d).toBeGreaterThan(0);
    }
  });

  it("pins the canonical footprints", () => {
    expect(footprintOf("town_hall")).toEqual([7, 3]);
    expect(footprintOf("house")).toEqual([3, 2]);
    expect(footprintOf("market")).toEqual([9, 9]);
    expect(footprintOf("church")).toEqual([5, 5]);
    expect(footprintOf("yard")).toEqual([2, 2]);
    expect(footprintOf("car_park")).toEqual([2, 2]);
    expect(footprintOf("dock")).toEqual([1, 1]);
    expect(footprintOf("fishboat")).toEqual([1, 1]);
  });

  it("rotates a footprint by swapping width and depth on odd steps", () => {
    expect(rotatedFootprint("house", 0)).toEqual([3, 2]);
    expect(rotatedFootprint("house", 1)).toEqual([2, 3]);
    expect(rotatedFootprint("house", 2)).toEqual([3, 2]);
    expect(rotatedFootprint("house", 3)).toEqual([2, 3]);
  });

  it("measures the template's highest part", () => {
    expect(templateHeight("house")).toBeCloseTo(1.4);
    expect(templateHeight("town_hall")).toBeCloseTo(2.05);
  });

  it("finds assets by synonym", () => {
    expect(findAsset("build a house")?.kind).toBe("house");
    expect(findAsset("private house")?.kind).toBe("house");
    expect(findAsset("townhall")?.kind).toBe("town_hall");
    expect(findAsset("city hall")?.kind).toBe("town_hall");
    expect(findAsset("pier")?.kind).toBe("dock");
    expect(findAsset("harbour")?.kind).toBe("dock");
    expect(findAsset("fishing boat")?.kind).toBe("fishboat");
    expect(findAsset("fish boat")?.kind).toBe("fishboat");
    expect(findAsset("boat")?.kind).toBe("fishboat");
    expect(findAsset("market")?.kind).toBe("market");
    expect(findAsset("chapel")?.kind).toBe("church");
    expect(findAsset("yard")?.kind).toBe("yard");
    expect(findAsset("car park")?.kind).toBe("car_park");
    expect(findAsset("parking lot")?.kind).toBe("car_park");
    expect(findAsset("something else")).toBeNull();
  });

  it("returns the first alias hit in kind order", () => {
    expect(findAsset("build house near dock")?.kind).toBe("house");
    expect(findAsset("build dock for the boat")?.kind).toBe("dock");
  });

  it("exposes kind rules only where the kind has them", () => {
    expect(rulesFor("house")).toEqual({});
    expect(rulesFor("dock").validate).toBeTypeOf("function");
    expect(rulesFor("fishboat").onWater).toBe(true);
    expect(rulesFor("fishboat").validate).toBeTypeOf("function");
    expect(rulesFor("fishboat").onPlaced).toBeTypeOf("function");
  });
});

describe("dock rule — road side on dry land", () => {
  it("accepts a dock whose road strip is dry", () => {
    // 1×1 dock at (10,10), rot 0 (front +Y): road strip tile is (10,12).
    expect(roadSideInvalid(context(), { i: 10, j: 10, rot: 0 })).toBeNull();
    expect(rulesFor("dock").validate?.(context(), { i: 10, j: 10, rot: 0 })).toBeNull();
  });

  it("refuses a dock whose road strip is water", () => {
    const tiles = new Uint8Array(SIZE * SIZE).fill(TILE.GRASS);
    tiles[idx(10, 12)] = TILE.WATER;
    expect(roadSideInvalid(context({ tiles }), { i: 10, j: 10, rot: 0 }))
      .toBe("The dock's road side must stand on dry land — it will face away from the water.");
  });

  it("follows the facing: rot 2 (front −Y) puts the strip at (10,8)", () => {
    const tiles = new Uint8Array(SIZE * SIZE).fill(TILE.GRASS);
    tiles[idx(10, 8)] = TILE.WATER;
    expect(roadSideInvalid(context({ tiles }), { i: 10, j: 10, rot: 2 })).not.toBeNull();
    expect(roadSideInvalid(context({ tiles }), { i: 10, j: 10, rot: 0 })).toBeNull();
  });

  it("refuses a dock whose road strip leaves the plot", () => {
    expect(roadSideInvalid(context(), { i: 10, j: 47, rot: 0 })).not.toBeNull();
  });
});

describe("fishboat rule — water body, reach and berths", () => {
  /** Grass plot with the east side (x >= 20) as open water. */
  function harbour(): PlacementContext {
    const tiles = new Uint8Array(SIZE * SIZE).fill(TILE.GRASS);
    for (let y = 0; y < SIZE; y++)
      for (let x = 20; x < SIZE; x++) tiles[idx(x, y)] = TILE.WATER;
    return context({ tiles, buildings: [building(1, "dock", 19, 10, 3)] });
  }

  it("the dock's water body is the connected sea beside it", () => {
    const ctx = harbour();
    const body = dockWaterBody(ctx, ctx.buildings[0]);
    expect(body.has(idx(20, 10))).toBe(true);
    expect(body.has(idx(47, 47))).toBe(true);
    expect(body.has(idx(19, 10))).toBe(false); // the dock's own land tile
  });

  it("serves a boat on the same water body within 5 tiles", () => {
    const ctx = harbour();
    expect(servingDock(ctx, 21, 10)?.id).toBe(1);
    expect(servingDock(ctx, 24, 10)?.id).toBe(1); // distance 5
    expect(rulesFor("fishboat").validate?.(ctx, { i: 21, j: 10, rot: 0 })).toBeNull();
  });

  it("refuses a boat beyond 5 tiles", () => {
    const ctx = harbour();
    expect(servingDock(ctx, 25, 10)).toBeNull();
    expect(rulesFor("fishboat").validate?.(ctx, { i: 25, j: 10, rot: 0 }))
      .toBe("No dock serves this water — boats moor within 5 tiles of a dock on the same water, 4 boats to a dock.");
  });

  it("refuses a boat on a different water body", () => {
    const ctx = harbour();
    ctx.tiles[idx(2, 2)] = TILE.WATER;
    ctx.tiles[idx(3, 2)] = TILE.WATER;
    expect(servingDock(ctx, 2, 2)).toBeNull();
  });

  it("caps berths at 4 boats per dock", () => {
    const base = harbour();
    const ctx: PlacementContext = {
      ...base,
      buildings: [
        ...base.buildings,
        building(2, "fishboat", 21, 10, 0, 1),
        building(3, "fishboat", 22, 10, 0, 1),
        building(4, "fishboat", 23, 10, 0, 1),
        building(5, "fishboat", 24, 10, 0, 1),
      ],
    };
    expect(servingDock(ctx, 21, 11)).toBeNull();
    expect(rulesFor("fishboat").validate?.(ctx, { i: 21, j: 11, rot: 0 })).not.toBeNull();
  });

  it("remembers the berthing dock when a boat is placed", () => {
    const ctx = harbour();
    const boat = building(2, "fishboat", 21, 10);
    rulesFor("fishboat").onPlaced?.(ctx, boat);
    expect(boat.dockId).toBe(1);
  });
});

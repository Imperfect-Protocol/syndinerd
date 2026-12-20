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
import { servingDock as touristDock } from "../src/buildings/tourist-ship";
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
      "town_hall", "house", "dock", "tourist_ship", "fishboat", "market", "church", "yard", "car_park",
      "farm", "factory", "shopping_mall",
      "dentist", "hospital", "fire_services", "police",
      "park", "cinema", "stadium",
      "car_mechanic",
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
    expect(footprintOf("farm")).toEqual([9, 9]);
    expect(footprintOf("factory")).toEqual([5, 5]);
    expect(footprintOf("shopping_mall")).toEqual([7, 3]);
    expect(footprintOf("dentist")).toEqual([2, 2]);
    expect(footprintOf("hospital")).toEqual([7, 3]);
    expect(footprintOf("fire_services")).toEqual([4, 2]);
    expect(footprintOf("police")).toEqual([2, 2]);
    expect(footprintOf("park")).toEqual([3, 3]);
    expect(footprintOf("cinema")).toEqual([3, 2]);
    expect(footprintOf("stadium")).toEqual([7, 7]);
    expect(footprintOf("tourist_ship")).toEqual([1, 2]);
    expect(footprintOf("car_mechanic")).toEqual([2, 2]);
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
    expect(findAsset("farm")?.kind).toBe("farm");
    expect(findAsset("grain farm")?.kind).toBe("farm");
    expect(findAsset("factory")?.kind).toBe("factory");
    expect(findAsset("plant")?.kind).toBe("factory");
    expect(findAsset("shopping mall")?.kind).toBe("shopping_mall");
    expect(findAsset("mall")?.kind).toBe("shopping_mall");
    expect(findAsset("dentist")?.kind).toBe("dentist");
    expect(findAsset("dental")?.kind).toBe("dentist");
    expect(findAsset("hospital")?.kind).toBe("hospital");
    expect(findAsset("clinic")?.kind).toBe("hospital");
    expect(findAsset("fire station")?.kind).toBe("fire_services");
    expect(findAsset("fire services")?.kind).toBe("fire_services");
    expect(findAsset("fire brigade")?.kind).toBe("fire_services");
    expect(findAsset("police station")?.kind).toBe("police");
    expect(findAsset("police")?.kind).toBe("police");
    expect(findAsset("park")?.kind).toBe("park");
    expect(findAsset("cinema")?.kind).toBe("cinema");
    expect(findAsset("movie theatre")?.kind).toBe("cinema");
    expect(findAsset("stadium")?.kind).toBe("stadium");
    expect(findAsset("arena")?.kind).toBe("stadium");
    expect(findAsset("tourist ship")?.kind).toBe("tourist_ship");
    expect(findAsset("small tourist ship")?.kind).toBe("tourist_ship");
    expect(findAsset("pleasure boat")?.kind).toBe("tourist_ship");
    expect(findAsset("boat")?.kind).toBe("fishboat");
    expect(findAsset("car mechanic")?.kind).toBe("car_mechanic");
    expect(findAsset("garage")?.kind).toBe("car_mechanic");
    expect(findAsset("mechanic")?.kind).toBe("car_mechanic");
    expect(findAsset("something else")).toBeNull();
  });

  it("car park still wins over park for 'car park'", () => {
    expect(findAsset("build a car park")?.kind).toBe("car_park");
    expect(findAsset("build a park")?.kind).toBe("park");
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

  it("pins the phase-1 industry chain's numbers", () => {
    expect(ASSETS.farm).toMatchObject({
      cost: 1_800, upkeep: 4, buildDays: 6, requires: ["town_hall"], people: 4, peoplePer: 24, grain: 20,
    });
    expect(ASSETS.factory).toMatchObject({
      cost: 2_500, upkeep: 8, buildDays: 8, requires: ["farm"], people: 10, peoplePer: 20, converts: 20,
    });
    expect(ASSETS.shopping_mall).toMatchObject({
      cost: 3_000, upkeep: 10, buildDays: 10, requires: ["town_hall"], people: 16, peoplePer: 48, sells: 60,
    });
  });

  it("gives the farm a raised plains block one third of the house height and the factory/mall visible boxes", () => {
    const farm = TEMPLATES.farm;
    expect(farm.w).toBe(9);
    expect(farm.d).toBe(9);
    expect(farm.wedges).toEqual([]);
    expect(templateHeight("farm")).toBeCloseTo(templateHeight("house") / 3, 5);
    expect(templateHeight("farm")).toBeGreaterThan(0.4);
    expect(TEMPLATES.factory.boxes.length).toBeGreaterThan(0);
    expect(TEMPLATES.shopping_mall.boxes.length).toBeGreaterThan(0);
  });

  it("pins the phase-2 civic services' numbers", () => {
    expect(ASSETS.dentist).toMatchObject({
      cost: 400, upkeep: 2, buildDays: 2, requires: ["town_hall"], people: 2, peoplePer: 12, welfare: 1,
    });
    expect(ASSETS.hospital).toMatchObject({
      cost: 2_000, upkeep: 8, buildDays: 8, requires: ["town_hall"], people: 8, peoplePer: 20, welfare: 2,
    });
    expect(ASSETS.fire_services).toMatchObject({
      cost: 600, upkeep: 3, buildDays: 3, requires: ["town_hall"], people: 3, peoplePer: 15, welfare: 1,
    });
    expect(ASSETS.police).toMatchObject({
      cost: 500, upkeep: 3, buildDays: 3, requires: ["town_hall"], people: 3, peoplePer: 15, welfare: 1,
    });
  });

  it("gives the services simple civic visuals and no special placement rules", () => {
    for (const kind of ["dentist", "hospital", "fire_services", "police"] as const) {
      expect(TEMPLATES[kind].boxes.length).toBeGreaterThan(0);
      expect(rulesFor(kind)).toEqual({});
    }
    // the hospital's cross is two accent boxes on the roof
    expect(TEMPLATES.hospital.boxes.length).toBeGreaterThanOrEqual(3);
  });

  it("pins the phase-3 leisure numbers and visuals", () => {
    expect(ASSETS.park).toMatchObject({
      cost: 300, upkeep: 1, buildDays: 2, requires: ["town_hall"], peoplePer: 24, welfare: 1,
    });
    expect(ASSETS.park.people ?? 0).toBe(0);
    expect(ASSETS.cinema).toMatchObject({
      cost: 900, upkeep: 4, buildDays: 4, requires: ["town_hall"], people: 5, peoplePer: 20, leisure: 3, leisureCap: 30,
    });
    expect(ASSETS.stadium).toMatchObject({
      cost: 5_000, upkeep: 12, buildDays: 14, requires: ["town_hall"], people: 12, peoplePer: 60, leisure: 1,
    });
    expect(ASSETS.stadium.leisureCap).toBeUndefined();
    // park is a lawn pad with trees; cinema/stadium have boxes
    expect(TEMPLATES.park.wedges).toEqual([]);
    expect(TEMPLATES.park.boxes.length).toBeGreaterThan(4);
    expect(templateHeight("park")).toBeGreaterThan(0.5);
    expect(TEMPLATES.cinema.boxes.length).toBeGreaterThan(0);
    expect(TEMPLATES.stadium.boxes.length).toBeGreaterThan(0);
    for (const kind of ["park", "cinema", "stadium"] as const) expect(rulesFor(kind)).toEqual({});
  });

  it("pins the phase-4 waterfront numbers, visuals and rules", () => {
    expect(ASSETS.tourist_ship).toMatchObject({
      cost: 1_800, upkeep: 6, buildDays: 4, requires: ["dock"], needsWater: true, people: 2, tourism: 20,
    });
    expect(ASSETS.tourist_ship.peoplePer).toBeUndefined();
    expect(ASSETS.car_mechanic).toMatchObject({
      cost: 700, upkeep: 3, buildDays: 3, requires: ["car_park"], people: 2, peoplePer: 12, repairs: 15,
    });
    expect(rulesFor("tourist_ship").onWater).toBe(true);
    expect(rulesFor("tourist_ship").validate).toBeTypeOf("function");
    expect(rulesFor("tourist_ship").onPlaced).toBeTypeOf("function");
    expect(rulesFor("car_mechanic")).toEqual({});
    expect(TEMPLATES.tourist_ship.w).toBe(1);
    expect(TEMPLATES.tourist_ship.d).toBe(2);
    expect(TEMPLATES.tourist_ship.boxes.length).toBeGreaterThan(0);
    expect(TEMPLATES.car_mechanic.boxes.length).toBeGreaterThan(0);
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

describe("tourist ship rule — 2 berths per dock, independent of fishboats", () => {
  function harbour(): PlacementContext {
    const tiles = new Uint8Array(SIZE * SIZE).fill(TILE.GRASS);
    for (let y = 0; y < SIZE; y++)
      for (let x = 20; x < SIZE; x++) tiles[idx(x, y)] = TILE.WATER;
    return context({ tiles, buildings: [building(1, "dock", 19, 10, 3)] });
  }

  it("moors on the same water body within 5 tiles of the dock", () => {
    const ctx = harbour();
    expect(touristDock(ctx, 21, 10)?.id).toBe(1);
    expect(rulesFor("tourist_ship").validate?.(ctx, { i: 21, j: 10, rot: 0 })).toBeNull();
    expect(rulesFor("tourist_ship").validate?.(ctx, { i: 26, j: 10, rot: 0 }))
      .toBe("No dock serves this water — tourist ships moor within 5 tiles of a dock on the same water, 2 ships to a dock.");
  });

  it("4 fishboats do not use up the tourist berths", () => {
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
    expect(servingDock(ctx, 21, 11)).toBeNull(); // fishboat berths full
    expect(touristDock(ctx, 21, 10)?.id).toBe(1); // tourist berths still free
  });

  it("caps tourist ships at 2 per dock", () => {
    const base = harbour();
    const ctx: PlacementContext = {
      ...base,
      buildings: [
        ...base.buildings,
        building(2, "tourist_ship", 21, 10, 0, 1),
        building(3, "tourist_ship", 22, 10, 0, 1),
      ],
    };
    expect(touristDock(ctx, 21, 11)).toBeNull();
    expect(rulesFor("tourist_ship").validate?.(ctx, { i: 21, j: 11, rot: 0 })).not.toBeNull();
  });

  it("remembers the berthing dock when a tourist ship is placed", () => {
    const ctx = harbour();
    const ship = building(2, "tourist_ship", 21, 10);
    rulesFor("tourist_ship").onPlaced?.(ctx, ship);
    expect(ship.dockId).toBe(1);
  });
});

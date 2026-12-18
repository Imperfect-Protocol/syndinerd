import { describe, expect, it } from "vitest";
import {
  COMMUTE_FREE_SQUARES,
  COMMUTE_SQUARES_PER_CREDIT,
  DEMAND_DAYS,
  FISH_PRICE,
  GOODS_PRICE,
  HAUL_SQUARES_PER_CREDIT,
  ROAD_SQUARES_PER_CREDIT,
  commuteCostOf,
  settleDay,
  type LedgerInput,
} from "../src/lib/economy/ledger";

function input(overrides: Partial<LedgerInput> = {}): LedgerInput {
  return {
    population: 10,
    people: [],
    roadSquares: 0,
    supply: [],
    fish: 0,
    upkeep: 0,
    marketSells: 40,
    stores: 0,
    ...overrides,
  };
}

describe("commuteCostOf", () => {
  it("walks the first 20 squares free", () => {
    expect(COMMUTE_FREE_SQUARES).toBe(20);
    expect(commuteCostOf(0)).toBe(0);
    expect(commuteCostOf(8)).toBe(0);
    expect(commuteCostOf(20)).toBe(0);
  });

  it("charges one credit per further 20 squares", () => {
    expect(COMMUTE_SQUARES_PER_CREDIT).toBe(20);
    expect(commuteCostOf(21)).toBe(0);
    expect(commuteCostOf(39)).toBe(0);
    expect(commuteCostOf(40)).toBe(1);
    expect(commuteCostOf(60)).toBe(2);
    expect(commuteCostOf(-5)).toBe(0);
  });
});

describe("settleDay", () => {
  it("sells min(demand, capacity, fish) at the fish price", () => {
    const r = settleDay(input({ population: 10, fish: 100, supply: [{ dockDist: 0, yardDist: 0 }] }));
    expect(DEMAND_DAYS).toBe(1);
    expect(r.demand).toBe(10);
    expect(r.capacity).toBe(40);
    expect(r.sold).toBe(10);
    expect(r.revenue).toBe(10 * FISH_PRICE);
  });

  it("is capped by market capacity", () => {
    const r = settleDay(input({ population: 100, fish: 1000, supply: [{ dockDist: 0, yardDist: 0 }] }));
    expect(r.capacity).toBe(40);
    expect(r.sold).toBe(40);
    expect(r.revenue).toBe(40 * FISH_PRICE);
  });

  it("is capped by available fish", () => {
    const r = settleDay(input({ population: 100, fish: 7, supply: [{ dockDist: 0, yardDist: 0 }] }));
    expect(r.sold).toBe(7);
    expect(r.revenue).toBe(7 * FISH_PRICE);
  });

  it("sells nothing without a supplied market", () => {
    const r = settleDay(input({ population: 50, fish: 100, supply: [] }));
    expect(r.capacity).toBe(0);
    expect(r.sold).toBe(0);
    expect(r.revenue).toBe(0);
  });

  it("charges road maintenance, haulage and commutes", () => {
    const r = settleDay(input({
      population: 10,
      fish: 100,
      supply: [{ dockDist: 3, yardDist: 2 }],
      roadSquares: 91,
      people: [{ commute: 8 }, { commute: 40 }, { commute: 60 }],
    }));
    expect(ROAD_SQUARES_PER_CREDIT).toBe(10);
    expect(r.roadCost).toBe(Math.ceil(91 / ROAD_SQUARES_PER_CREDIT));
    expect(HAUL_SQUARES_PER_CREDIT).toBe(5);
    expect(r.haulCost).toBe(Math.ceil((3 + 2) / HAUL_SQUARES_PER_CREDIT));
    expect(r.commuteCost).toBe(0 + 1 + 2);
    expect(r.transport).toBe(r.roadCost + r.haulCost + r.commuteCost);
  });

  it("adds haulage per supplied market", () => {
    const r = settleDay(input({
      supply: [{ dockDist: 5, yardDist: 5 }, { dockDist: 1, yardDist: 1 }],
    }));
    expect(r.haulCost).toBe(2 + 1);
  });

  it("net is revenue minus upkeep and transport", () => {
    const r = settleDay(input({
      population: 10,
      fish: 100,
      supply: [{ dockDist: 3, yardDist: 2 }],
      roadSquares: 40,
      people: [{ commute: 45 }],
      upkeep: 12,
    }));
    expect(r.net).toBe(r.revenue - 12 - r.transport);
  });

  it("stores surplus up to the yards' capacity and rots the rest", () => {
    const r = settleDay(input({
      population: 10,
      fish: 100,
      supply: [{ dockDist: 0, yardDist: 0 }],
      stores: 50,
    }));
    expect(r.sold).toBe(10);
    expect(r.stored).toBe(50);
    expect(r.rotted).toBe(100 - 10 - 50);
    expect(r.fishAfter).toBe(50);
  });

  it("stores the whole surplus when the yards hold it", () => {
    const r = settleDay(input({
      population: 10,
      fish: 20,
      supply: [{ dockDist: 0, yardDist: 0 }],
      stores: 100,
    }));
    expect(r.stored).toBe(10);
    expect(r.rotted).toBe(0);
    expect(r.fishAfter).toBe(10);
  });

  it("is deterministic and does not mutate its input", () => {
    const given = input({
      population: 10,
      fish: 100,
      supply: [{ dockDist: 3, yardDist: 2 }],
      roadSquares: 40,
      people: [{ commute: 45 }],
      upkeep: 12,
      stores: 10,
    });
    const snapshot = JSON.stringify(given);
    const a = settleDay(given);
    const b = settleDay(given);
    expect(a).toEqual(b);
    expect(JSON.stringify(given)).toBe(snapshot);
  });
});

describe("settleDay — phase 1 industry chain (grain → goods → credits)", () => {
  it("farms grow grain; surplus grain rots without factories", () => {
    const r = settleDay(input({ grain: 20, factories: 0, grainPerFactory: 20 }));
    expect(r.grainProduced).toBe(20);
    expect(r.grainUsed).toBe(0);
    expect(r.grainRotted).toBe(20);
    expect(r.goodsProduced).toBe(0);
    expect(r.goodsRevenue).toBe(0);
  });

  it("factories turn up to grainPerFactory grain into goods (1:1)", () => {
    const r = settleDay(input({ grain: 20, factories: 1, grainPerFactory: 20 }));
    expect(r.grainUsed).toBe(20);
    expect(r.grainRotted).toBe(0);
    expect(r.goodsProduced).toBe(20);
  });

  it("grain beyond the factories' capacity rots", () => {
    const r = settleDay(input({ grain: 50, factories: 1, grainPerFactory: 20 }));
    expect(r.grainUsed).toBe(20);
    expect(r.grainRotted).toBe(30);
    expect(r.goodsProduced).toBe(20);
  });

  it("a factory with no grain makes no goods", () => {
    const r = settleDay(input({ grain: 0, factories: 1, grainPerFactory: 20 }));
    expect(r.grainUsed).toBe(0);
    expect(r.goodsProduced).toBe(0);
    expect(r.goodsRevenue).toBe(0);
  });

  it("malls sell goods at GOODS_PRICE, capped by supply", () => {
    expect(GOODS_PRICE).toBe(6);
    const r = settleDay(input({
      population: 36, grain: 20, factories: 1, grainPerFactory: 20, malls: 1, mallSells: 60,
    }));
    expect(r.goodsDemand).toBe(36);
    expect(r.goodsCapacity).toBe(60);
    expect(r.goodsSold).toBe(20);
    expect(r.goodsRevenue).toBe(20 * GOODS_PRICE);
    expect(r.goodsRotted).toBe(0);
  });

  it("goods demand caps sales and unsold goods rot", () => {
    const r = settleDay(input({
      population: 10, grain: 20, factories: 1, grainPerFactory: 20, malls: 1, mallSells: 60,
    }));
    expect(r.goodsSold).toBe(10);
    expect(r.goodsRevenue).toBe(60);
    expect(r.goodsRotted).toBe(10);
  });

  it("goods capacity caps sales (malls × mallSells)", () => {
    const r = settleDay(input({
      population: 100, grain: 50, factories: 3, grainPerFactory: 20, malls: 1, mallSells: 60,
    }));
    expect(r.goodsProduced).toBe(50);
    expect(r.goodsCapacity).toBe(60);
    expect(r.goodsSold).toBe(50);
  });

  it("without a mall goods sell nothing and rot", () => {
    const r = settleDay(input({ population: 36, grain: 20, factories: 1, grainPerFactory: 20 }));
    expect(r.goodsSold).toBe(0);
    expect(r.goodsRotted).toBe(20);
    expect(r.goodsRevenue).toBe(0);
  });

  it("net includes goods revenue alongside fish revenue", () => {
    const r = settleDay(input({
      population: 36,
      fish: 72,
      supply: [{ dockDist: 30, yardDist: 20 }],
      roadSquares: 90,
      people: [{ commute: 40 }],
      upkeep: 40,
      grain: 20, factories: 1, grainPerFactory: 20, malls: 1, mallSells: 60,
    }));
    expect(r.revenue).toBe(36 * FISH_PRICE);
    expect(r.goodsRevenue).toBe(20 * GOODS_PRICE);
    expect(r.net).toBe(r.revenue + r.goodsRevenue - 40 - r.transport);
  });
});

describe("settleDay — phase 3 leisure (population-scaled culture revenue)", () => {
  it("leisure units are one per 4 settlers (floored)", () => {
    expect(settleDay(input({ population: 36 })).leisureUnits).toBe(9);
    expect(settleDay(input({ population: 39 })).leisureUnits).toBe(9);
    expect(settleDay(input({ population: 40 })).leisureUnits).toBe(10);
    expect(settleDay(input({ population: 3 })).leisureUnits).toBe(0);
  });

  it("a cinema earns 3 credits per unit, capped at 30 units", () => {
    const at36 = settleDay(input({ population: 36, cinemas: 1, cinemaRate: 3, cinemaCap: 30 }));
    expect(at36.leisureRevenue).toBe(3 * 9);
    const at120 = settleDay(input({ population: 120, cinemas: 1, cinemaRate: 3, cinemaCap: 30 }));
    expect(at120.leisureRevenue).toBe(3 * 30);
    const at200 = settleDay(input({ population: 200, cinemas: 1, cinemaRate: 3, cinemaCap: 30 }));
    expect(at200.leisureUnits).toBe(50);
    expect(at200.leisureRevenue).toBe(3 * 30); // capped
  });

  it("a stadium earns 1 credit per unit, uncapped", () => {
    const at36 = settleDay(input({ population: 36, stadiums: 1, stadiumRate: 1 }));
    expect(at36.leisureRevenue).toBe(9);
    const at200 = settleDay(input({ population: 200, stadiums: 1, stadiumRate: 1 }));
    expect(at200.leisureRevenue).toBe(50);
  });

  it("multiple venues multiply; no venues earn nothing", () => {
    const both = settleDay(input({
      population: 36, cinemas: 2, cinemaRate: 3, cinemaCap: 30, stadiums: 1, stadiumRate: 1,
    }));
    expect(both.leisureRevenue).toBe(2 * 27 + 9);
    expect(settleDay(input({ population: 36 })).leisureRevenue).toBe(0);
  });

  it("net includes leisure revenue", () => {
    const r = settleDay(input({
      population: 36,
      fish: 72,
      supply: [{ dockDist: 30, yardDist: 20 }],
      roadSquares: 90,
      people: [{ commute: 40 }],
      upkeep: 40,
      cinemas: 1, cinemaRate: 3, cinemaCap: 30,
    }));
    expect(r.leisureRevenue).toBe(27);
    expect(r.net).toBe(r.revenue + r.goodsRevenue + 27 - 40 - r.transport);
  });
});

describe("settleDay — phase 4 waterfront (tourism & repairs)", () => {
  it("each tourist ship earns its tourism rate per day", () => {
    const r = settleDay(input({ touristShips: 2, tourismRate: 20 }));
    expect(r.tourismRevenue).toBe(40);
    expect(settleDay(input({})).tourismRevenue).toBe(0);
  });

  it("each car mechanic earns repairs only while a complete car park stands", () => {
    const open = settleDay(input({ carMechanics: 2, mechanicRate: 15, hasCompleteCarPark: true }));
    expect(open.mechanicRevenue).toBe(30);
    const none = settleDay(input({ carMechanics: 2, mechanicRate: 15, hasCompleteCarPark: false }));
    expect(none.mechanicRevenue).toBe(0);
  });

  it("net includes tourism and repair revenue", () => {
    const r = settleDay(input({
      population: 36,
      fish: 72,
      supply: [{ dockDist: 30, yardDist: 20 }],
      roadSquares: 90,
      people: [{ commute: 40 }],
      upkeep: 40,
      touristShips: 1, tourismRate: 20,
      carMechanics: 1, mechanicRate: 15, hasCompleteCarPark: true,
    }));
    expect(r.tourismRevenue).toBe(20);
    expect(r.mechanicRevenue).toBe(15);
    expect(r.net).toBe(r.revenue + r.goodsRevenue + r.leisureRevenue + 35 - 40 - r.transport);
  });
});

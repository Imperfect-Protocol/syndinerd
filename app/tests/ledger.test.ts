import { describe, expect, it } from "vitest";
import {
  COMMUTE_FREE_SQUARES,
  COMMUTE_SQUARES_PER_CREDIT,
  DEMAND_DAYS,
  FISH_PRICE,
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

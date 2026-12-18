import { describe, expect, it } from "vitest";
import { God } from "../src/lib/economy/god";
import type { Building, BuildingKind } from "../src/buildings/spec";

/** A founded town at day 30 on flat grass: works placed on day 1 are
 *  complete unless a test overrides placedDay. */
function town(): God {
  return new God({ seed: 7, credits: 12_000, day: 30, founded: true });
}

function add(god: God, kind: BuildingKind, placedDay = 1): Building {
  const b: Building = { id: god.state.nextId++, kind, i: 0, j: 0, rot: 0, placedDay };
  god.state.buildings.push(b);
  return b;
}

/** Town Hall (4) + two houses (8 each) = base 20 settlers. */
function baseTown(): God {
  const god = town();
  add(god, "town_hall");
  add(god, "house");
  add(god, "house");
  return god;
}

describe("welfare — the population cap", () => {
  it("without services: base provides, welfare 0", () => {
    const god = baseTown();
    expect(god.welfare()).toBe(0);
    expect(god.population()).toBe(20);
    const house = god.state.buildings.find((b) => b.kind === "house")!;
    expect(god.inspectById(house.id)).toMatch(/houses 0\/8 settlers/);
  });

  it("one completed dentist (+1 welfare) scales capacity by 5% (floored, remainder distributed)", () => {
    const god = baseTown();
    add(god, "dentist");
    expect(god.welfare()).toBe(1);
    // floor(20 × 1.05) = 21: hall 4.2→4, houses 8.4→8, the 1 remainder goes
    // to the first house (largest fractional share .4, ties by home id)
    expect(god.population()).toBe(21);
    const [hall, house1, house2] = god.state.buildings;
    expect(god.inspectById(hall.id)).toMatch(/houses 0\/4 settlers/);
    expect(god.inspectById(house1.id)).toMatch(/houses 0\/9 settlers/);
    expect(god.inspectById(house2.id)).toMatch(/houses 0\/8 settlers/);
  });

  it("a service under construction adds no welfare until it completes", () => {
    const god = baseTown();
    add(god, "dentist", 30); // day 30 + buildDays 2 → completes day 32
    expect(god.welfare()).toBe(0);
    expect(god.population()).toBe(20);
    god.state.day = 32;
    expect(god.welfare()).toBe(1);
    expect(god.population()).toBe(21);
  });

  it("welfare 5 (hospital 2 + dentist 1 + fire 1 + police 1) → 25%: 20 → 25 settlers", () => {
    const god = baseTown();
    add(god, "hospital");
    add(god, "dentist");
    add(god, "fire_services");
    add(god, "police");
    expect(god.welfare()).toBe(5);
    expect(god.population()).toBe(25);
    const [, house1, house2] = god.state.buildings;
    expect(god.inspectById(house1.id)).toMatch(/houses 0\/10 settlers/);
    expect(god.inspectById(house2.id)).toMatch(/houses 0\/10 settlers/);
  });

  it("caps the multiplier at 2× base (welfare 20 and beyond)", () => {
    const god = baseTown();
    for (let n = 0; n < 10; n++) add(god, "hospital"); // welfare 20
    expect(god.welfare()).toBe(20);
    expect(god.population()).toBe(40);
    for (let n = 0; n < 5; n++) add(god, "hospital"); // welfare 30
    expect(god.welfare()).toBe(30);
    expect(god.population()).toBe(40);
  });

  it("recomputePeople fills the scaled homes with workers (capacity-bound at 2×)", () => {
    const god = baseTown();
    // 25 dentists = 50 jobs, welfare 25 → multiplier capped at 2 → 40 settlers
    for (let n = 0; n < 25; n++) add(god, "dentist");
    const snap = god.snapshot();
    expect(snap.population).toBe(40);
    expect(snap.employed).toBe(50);
    expect(snap.people.length).toBe(40); // only 40 settlers can be housed
  });

  it("the hover balloons show welfare and the scaled home capacity", () => {
    const god = baseTown();
    add(god, "hospital");
    add(god, "dentist");
    add(god, "fire_services");
    add(god, "police");
    const dentist = god.state.buildings.find((b) => b.kind === "dentist")!;
    const hospital = god.state.buildings.find((b) => b.kind === "hospital")!;
    const house = god.state.buildings.find((b) => b.kind === "house")!;
    expect(god.inspectById(dentist.id)).toMatch(/welfare \+1/);
    expect(god.inspectById(hospital.id)).toMatch(/welfare \+2/);
    expect(god.inspectById(house.id)).toMatch(/houses 0\/10 settlers/);
  });
});

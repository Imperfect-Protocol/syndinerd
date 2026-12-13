// Economy acceptance harness — pure Node, no browser, no GPU.
//
//   node --experimental-strip-types --no-warnings \
//     --loader ./scripts/alias-loader.mjs scripts/economy-check.mts
//
// It pins the ledger's arithmetic to the plan's tables (§6, §7, §9), then
// drives a real `God` town through `advance day` and asserts that the net
// each reply quotes is the treasury delta. The town is a fixture: flat
// ground, a 90-square L-shaped street, and the reference buildings seated
// on it, so the layout — not the terrain generator — decides the commutes.

import { strict as assert } from "node:assert";
import { TILE, WORLD_SIZE } from "../src/lib/world/terrain";
import { commuteCostOf, settleDay, type LedgerInput } from "../src/lib/economy/ledger";
import { ASSETS, FISH_PRICE, God, STARTING_CREDITS, type Building, type BuildingKind } from "../src/lib/economy/god";

const MARKET_SELLS = ASSETS.market.sells ?? 0;
const MARKET_NEED = ASSETS.market.people ?? 0;
const MARKET_PER = ASSETS.market.peoplePer ?? 0;

let checks = 0;
function check(name: string, body: () => void): void {
  body();
  checks += 1;
  console.log(`  ok  ${name}`);
}

/** A flat test landscape with the reference town's L-shaped main street:
 *  the 43-square east–west street, its 25-square southern arm, and a
 *  23-square dead-end spur — 90 road squares in all. The spur is a real
 *  road (it pays maintenance) that no commute needs to walk. */
const SIZE = WORLD_SIZE;
const tileIndex = (x: number, y: number): number => y * SIZE + x;

function layRoad(god: God, x1: number, y1: number, x2: number, y2: number): void {
  assert.ok(x1 === x2 || y1 === y2, "fixture roads are axis-aligned");
  const dx = Math.sign(x2 - x1);
  const dy = Math.sign(y2 - y1);
  let x = x1;
  let y = y1;
  for (;;) {
    god.terrain.tiles[tileIndex(x, y)] = TILE.ROAD;
    if (x === x2 && y === y2) break;
    x += dx;
    y += dy;
  }
}

/** The reference town's fabric. `placedDay` is looked up per kind so the
 *  same layout can be replayed as the §8 build-out (a market site that
 *  only starts earning once it completes). */
function addTownBuildings(god: God, placedDay: (kind: BuildingKind, nth: number) => number): void {
  const counts = new Map<BuildingKind, number>();
  let nextId = 1;
  const add = (kind: BuildingKind, i: number, j: number, rot: number): Building => {
    const nth = counts.get(kind) ?? 0;
    counts.set(kind, nth + 1);
    const b: Building = { id: nextId++, kind, i, j, rot, placedDay: placedDay(kind, nth) };
    god.state.buildings.push(b);
    return b;
  };
  // homes on the east side of the southern arm, facing west (rot 1)
  add("town_hall", 45, 24, 1);
  add("house", 45, 31, 1);
  add("house", 45, 34, 1);
  add("house", 45, 37, 1);
  add("house", 45, 40, 1);
  // work at the west end of the main street
  const dock = add("dock", 1, 19, 0);
  for (let n = 0; n < 3; n++) {
    const boat = add("fishboat", 1 + n, 15, 0);
    boat.dockId = dock.id;
  }
  add("yard", 8, 18, 0);
  add("market", 30, 11, 0);
}

function referenceTown(day: number, credits: number, marketPlacedDay: number): God {
  const god = new God({ seed: 7, credits, day, founded: true });
  god.terrain.tiles.fill(TILE.GRASS);
  god.terrain.heights.fill(0.9);
  for (let y = 15; y <= 17; y++) {
    for (let x = 1; x <= 3; x++) god.terrain.tiles[tileIndex(x, y)] = TILE.WATER;
  }
  layRoad(god, 1, 21, 43, 21);
  layRoad(god, 43, 22, 43, 45);
  layRoad(god, 20, 45, 42, 45);
  addTownBuildings(god, (kind, nth) => {
    if (kind === "market") return marketPlacedDay;
    if (kind === "town_hall") return 1;
    if (kind === "house") return nth + 1;
    if (kind === "dock" || kind === "fishboat") return 4;
    return 5; // yard
  });
  return god;
}

const workers = (count: number, commute: number) =>
  Array.from({ length: count }, () => ({ commute }));

function quotedNet(reply: string): number {
  const match = reply.match(/Net ([+-]?\d[\d,]*) credits/);
  assert.ok(match, `the reply quotes no net: ${reply}`);
  return Number(match[1].replace(/,/g, ""));
}

function ledger(input: Partial<LedgerInput>): ReturnType<typeof settleDay> {
  return settleDay({
    population: 0,
    people: [],
    roadSquares: 0,
    supply: [],
    fish: 0,
    upkeep: 0,
    marketSells: MARKET_SELLS,
    stores: 50,
    ...input,
  });
}

console.log("\nledger: the reference town (§6)");
const reference = ledger({
  population: 36,
  people: workers(28, 40),
  roadSquares: 90,
  supply: [{ dockDist: 30, yardDist: 20 }],
  fish: 72,
  upkeep: 40,
});
check("demand 36, capacity 40, 36 sold for 144 credits", () => {
  assert.equal(reference.demand, 36);
  assert.equal(reference.capacity, 40);
  assert.equal(reference.sold, 36);
  assert.equal(reference.revenue, 36 * FISH_PRICE);
  assert.equal(reference.revenue, 144);
});
check("upkeep 40 + transport 47 leaves +57", () => {
  assert.equal(reference.upkeep, 40);
  assert.equal(reference.roadCost, 9);
  assert.equal(reference.haulCost, 10);
  assert.equal(reference.commuteCost, 28);
  assert.equal(reference.transport, 47);
  assert.equal(reference.net, 57);
});
check("the surplus is stored, not lost", () => {
  assert.equal(reference.stored, 36);
  assert.equal(reference.rotted, 0);
  assert.equal(reference.fishAfter, 36);
});

console.log("\nledger: layout sensitivity (§7)");
const layouts = [
  { commute: 8, roadSquares: 55, haul: 18, roads: 6, haulage: 4, commutes: 0, net: 94 },
  { commute: 40, roadSquares: 90, haul: 50, roads: 9, haulage: 10, commutes: 28, net: 57 },
  { commute: 65, roadSquares: 160, haul: 105, roads: 16, haulage: 21, commutes: 56, net: 11 },
  { commute: 82, roadSquares: 210, haul: 140, roads: 21, haulage: 28, commutes: 84, net: -29 },
];
for (const row of layouts) {
  check(`mean commute ${row.commute} → ${row.net >= 0 ? "+" : ""}${row.net}/day`, () => {
    const day = ledger({
      population: 36,
      people: workers(28, row.commute),
      roadSquares: row.roadSquares,
      supply: [{ dockDist: row.haul - 8, yardDist: 8 }],
      fish: 72,
      upkeep: 40,
    });
    assert.equal(day.roadCost, row.roads);
    assert.equal(day.haulCost, row.haulage);
    assert.equal(day.commuteCost, row.commutes);
    assert.ok(Math.abs(day.net - row.net) <= 2, `net ${day.net} vs ${row.net}`);
  });
}

console.log("\nledger: the commute is free for the first 20 squares");
check("8/20/40/60/80 squares → 0/0/1/2/3 credits", () => {
  assert.deepEqual([8, 20, 40, 60, 80].map(commuteCostOf), [0, 0, 1, 2, 3]);
});
check("break-even sits beyond 70 squares", () => {
  const day = (commute: number) =>
    ledger({ population: 36, people: workers(28, commute), roadSquares: 90, supply: [{ dockDist: 30, yardDist: 20 }], fish: 72, upkeep: 40 });
  assert.ok(day(70).net > 0, `70-square town nets ${day(70).net}`);
  assert.ok(day(70).net < day(40).net);
  assert.ok(day(82).net < day(70).net);
});
check("a compact town nets more than +85", () => {
  const day = ledger({ population: 36, people: workers(28, 8), roadSquares: 55, supply: [{ dockDist: 10, yardDist: 8 }], fish: 72, upkeep: 40 });
  assert.ok(day.net >= 85, `net ${day.net}`);
});

console.log("\nledger: mistakes still hurt (§9)");
const failures: Array<[string, Partial<LedgerInput>, number]> = [
  ["no market", { population: 36, people: workers(28, 40), roadSquares: 90, fish: 72, upkeep: 40 }, -77],
  ["market unsupplied (no yard)", { population: 36, people: workers(28, 40), roadSquares: 90, fish: 72, upkeep: 40 }, -77],
  ["no boats (no fish)", { population: 36, people: workers(28, 40), roadSquares: 90, supply: [{ dockDist: 30, yardDist: 20 }], upkeep: 40 }, -87],
  ["hall + houses only", { population: 36, roadSquares: 30, upkeep: 13 }, -16],
  [
    "over-built (2 markets, 3 docks, 8 boats)",
    { population: 36, people: workers(28, 82), roadSquares: 150, supply: [{ dockDist: 30, yardDist: 20 }, { dockDist: 30, yardDist: 20 }], fish: 500, upkeep: 100 },
    -75,
  ],
];
for (const [name, input, expected] of failures) {
  check(`${name} → ${expected}/day`, () => {
    const day = ledger(input);
    assert.equal(day.net, expected);
    assert.ok(day.net < 0);
  });
}

console.log("\nledger: degenerate inputs never produce NaN");
check("an empty town settles to zeros", () => {
  const day = ledger({});
  for (const value of Object.values(day)) assert.ok(Number.isFinite(value), `not finite: ${value}`);
  assert.equal(day.net, 0);
  assert.equal(day.roadCost, 0);
  assert.equal(day.haulCost, 0);
  assert.equal(day.commuteCost, 0);
});

console.log("\nledger: market capacity keeps up with every town that can exist");
check("sells × markets(population) ≥ population up to 132", () => {
  // Housing and the hall quantise population to 4 + 8k; the gate is the
  // same rule blockedReason() applies: the need gates the first market,
  // every further one costs peoplePer more.
  for (let houses = 0; houses * 8 + 4 <= 132; houses++) {
    const population = houses * 8 + 4;
    const allowed = 1 + Math.floor(Math.max(0, population - MARKET_NEED) / MARKET_PER);
    const capacity = allowed * MARKET_SELLS;
    assert.ok(capacity >= population, `${capacity} fish for ${population} people`);
  }
});
check("two markets track population × price up to capacity 80", () => {
  const day = (population: number) =>
    ledger({ population, supply: [{ dockDist: 30, yardDist: 20 }, { dockDist: 30, yardDist: 20 }], fish: 500 });
  assert.equal(day(44).revenue, 44 * FISH_PRICE);
  assert.equal(day(80).revenue, 80 * FISH_PRICE);
  assert.equal(day(80).capacity, 80);
});

console.log("\nGod: the reference town, end to end");
const steady = referenceTown(30, STARTING_CREDITS - 9_500, 1);
let steadyMinTreasury = steady.state.credits;
let steadyFishPeak = 0;
const steadyNets: number[] = [];
for (let day = 0; day < 30; day++) {
  const before = steady.state.credits;
  const result = steady.handle("advance day");
  const delta = steady.state.credits - before;
  assert.equal(quotedNet(result.reply), delta, "the quoted net must be the treasury delta");
  steadyMinTreasury = Math.min(steadyMinTreasury, steady.state.credits);
  steadyFishPeak = Math.max(steadyFishPeak, steady.state.fish);
  steadyNets.push(delta);
}
const meanCommute = steady.state.people.reduce((sum, p) => sum + p.commute, 0) / steady.state.people.length;
const roadSquares = steady.terrain.tiles.reduce((n, t) => n + (t === TILE.ROAD ? 1 : 0), 0);
check("the layout really is a ~40-square town on ~90 road squares", () => {
  assert.equal(steady.state.people.length, 28);
  assert.ok(meanCommute >= 35 && meanCommute <= 45, `mean commute ${meanCommute}`);
  assert.ok(roadSquares >= 70 && roadSquares <= 120, `road squares ${roadSquares}`);
});
check("steady state nets +45 to +70 a day", () => {
  for (const net of steadyNets) assert.ok(net >= 45 && net <= 70, `net ${net}`);
});
check("fish never outgrow the yard after the market opens", () => {
  assert.ok(steadyFishPeak <= (ASSETS.yard.stores ?? 0), `fish peak ${steadyFishPeak}`);
  assert.equal(steady.state.fish, ASSETS.yard.stores);
});
check("the hover balloons sum to the ledger's commute cost", () => {
  let balloons = 0;
  for (const building of steady.state.buildings) {
    const text = steady.inspectById(building.id) ?? "";
    const match = text.match(/commutes (\d+) credits\/day/);
    if (match) balloons += Number(match[1]);
  }
  const ledgerCommutes = steady.state.people.reduce((sum, p) => sum + commuteCostOf(p.commute), 0);
  assert.equal(balloons, ledgerCommutes);
});
check("the status report quotes the same three transport lines", () => {
  const reply = (steady as unknown as { status: () => { reply: string } }).status().reply;
  assert.match(reply, /roads run 90 squares \(9 credits a day\)/);
  assert.match(reply, /haulage 10 and commutes 16/);
  assert.match(reply, /transport 35 credits a day/);
});
check("the catalogue quotes the new prices and rates", () => {
  const reply = steady.handle("what can I build?").reply;
  assert.match(reply, new RegExp(`a supplied market sells up to ${MARKET_SELLS} fish a day`));
  assert.match(reply, new RegExp(`a credit per ${10} road squares`));
  assert.match(reply, new RegExp(`for ${FISH_PRICE} credits`));
});

console.log("\nGod: the build-out never sells the family silver (§8)");
const building = referenceTown(6, STARTING_CREDITS - 9_500, 6);
let buildMinTreasury = building.state.credits;
let marketOpenedDay = 0;
for (let day = 0; day < 30; day++) {
  const before = building.state.credits;
  const result = building.handle("advance day");
  assert.equal(quotedNet(result.reply), building.state.credits - before);
  if (!marketOpenedDay && building.state.buildings.find((b) => b.kind === "market")!.placedDay + (ASSETS.market.buildDays ?? 0) <= building.state.day) {
    marketOpenedDay = building.state.day;
  }
  buildMinTreasury = Math.min(buildMinTreasury, building.state.credits);
}
check("the market opens on day 11 and the treasury never dips below 2,000", () => {
  assert.equal(marketOpenedDay, 11);
  assert.ok(buildMinTreasury >= 2_000, `low point ${buildMinTreasury}`);
  assert.ok(steadyMinTreasury >= 2_000);
});
check("after the market opens the town pays its way", () => {
  const before = building.state.credits;
  const result = building.handle("advance day");
  const delta = building.state.credits - before;
  assert.equal(quotedNet(result.reply), delta);
  assert.ok(delta >= 45 && delta <= 70, `net ${delta}`);
});

console.log("\nGod: growth needs people, not optimism");
check("a second market is refused at 36 people and allowed at 44", () => {
  const at36 = referenceTown(30, STARTING_CREDITS, 1);
  assert.match(at36.handle("build a market").reply, /only 8 of the town's 36 are free/);
  const at44 = referenceTown(30, STARTING_CREDITS, 1);
  at44.state.buildings.push({ id: 99, kind: "house", i: 38, j: 10, rot: 0, placedDay: 1 });
  assert.equal(at44.population(), 44);
  assert.match(at44.handle("build a market").reply, /Point at the ground for the \*\*Market\*\*/);
});

console.log("\nGod: a random town survives its first day");
check("?demo=1 random founding is not instantly bankrupt", () => {
  const god = new God({ seed: 3 });
  god.handle("build a random town");
  assert.ok(god.state.founded);
  const before = god.state.credits;
  const result = god.handle("advance day");
  assert.equal(quotedNet(result.reply), god.state.credits - before);
  assert.ok(god.state.credits > 0, `treasury ${god.state.credits}`);
  assert.ok(Number.isFinite(god.state.credits));
});

console.log(`\n${checks} checks passed.\n`);

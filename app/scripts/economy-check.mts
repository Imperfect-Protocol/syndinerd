// Economy acceptance harness — pure Node, no browser, no GPU.
//
//   npm run economy-check   (tsx scripts/economy-check.mts)
//
// It pins the ledger's arithmetic to the plan's tables (§6, §7, §9), then
// drives a real `God` town through `advance day` and asserts that the net
// each reply quotes is the treasury delta. The town is a fixture: flat
// ground, a 90-square L-shaped street, and the reference buildings seated
// on it, so the layout — not the terrain generator — decides the commutes.

import { strict as assert } from "node:assert";
import { TILE, WORLD_SIZE } from "../src/lib/world/terrain";
import { commuteCostOf, settleDay, GOODS_PRICE, type LedgerInput } from "../src/lib/economy/ledger";
import { ASSETS, FISH_PRICE, God, STARTING_CREDITS, type Building, type BuildingKind } from "../src/lib/economy/god";

const MARKET_SELLS = ASSETS.market.sells ?? 0;
const MARKET_NEED = ASSETS.market.people ?? 0;
const MARKET_PER = ASSETS.market.peoplePer ?? 0;
const FARM_GRAIN = ASSETS.farm.grain ?? 0;
const FACTORY_CONVERTS = ASSETS.factory.converts ?? 0;
const MALL_SELLS = ASSETS.shopping_mall.sells ?? 0;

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
    grain: 0,
    factories: 0,
    grainPerFactory: FACTORY_CONVERTS,
    malls: 0,
    mallSells: MALL_SELLS,
    cinemas: 0,
    cinemaRate: ASSETS.cinema.leisure ?? 0,
    cinemaCap: ASSETS.cinema.leisureCap ?? 0,
    stadiums: 0,
    stadiumRate: ASSETS.stadium.leisure ?? 0,
    touristShips: 0,
    tourismRate: ASSETS.tourist_ship.tourism ?? 0,
    carMechanics: 0,
    mechanicRate: ASSETS.car_mechanic.repairs ?? 0,
    hasCompleteCarPark: false,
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
  const reply = steady.handle("status").reply;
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

console.log("\nledger: the industry chain (phase 1: grain → goods → credits)");
check("a farm grows 20 grain; without factories it all rots", () => {
  const day = ledger({ grain: FARM_GRAIN });
  assert.equal(day.grainProduced, 20);
  assert.equal(day.grainUsed, 0);
  assert.equal(day.grainRotted, 20);
  assert.equal(day.goodsProduced, 0);
  assert.equal(day.goodsRevenue, 0);
});
check("a factory turns up to 20 grain into 20 goods", () => {
  const day = ledger({ grain: FARM_GRAIN, factories: 1, grainPerFactory: FACTORY_CONVERTS });
  assert.equal(day.grainUsed, 20);
  assert.equal(day.grainRotted, 0);
  assert.equal(day.goodsProduced, 20);
});
check("grain beyond the factories' capacity rots", () => {
  const day = ledger({ grain: 50, factories: 1, grainPerFactory: FACTORY_CONVERTS });
  assert.equal(day.grainUsed, 20);
  assert.equal(day.grainRotted, 30);
  assert.equal(day.goodsProduced, 20);
});
check("a factory with no grain makes no goods", () => {
  const day = ledger({ grain: 0, factories: 1, grainPerFactory: FACTORY_CONVERTS });
  assert.equal(day.grainUsed, 0);
  assert.equal(day.goodsProduced, 0);
  assert.equal(day.goodsRevenue, 0);
});
check("a supplied mall sells goods at 6 credits, capped by supply", () => {
  const day = ledger({
    population: 36, grain: FARM_GRAIN, factories: 1, grainPerFactory: FACTORY_CONVERTS, malls: 1, mallSells: MALL_SELLS,
  });
  assert.equal(GOODS_PRICE, 6);
  assert.equal(day.goodsDemand, 36);
  assert.equal(day.goodsCapacity, 60);
  assert.equal(day.goodsSold, 20);
  assert.equal(day.goodsRevenue, 20 * GOODS_PRICE);
  assert.equal(day.goodsRotted, 0);
});
check("goods demand caps sales and unsold goods rot", () => {
  const day = ledger({
    population: 10, grain: FARM_GRAIN, factories: 1, grainPerFactory: FACTORY_CONVERTS, malls: 1, mallSells: MALL_SELLS,
  });
  assert.equal(day.goodsSold, 10);
  assert.equal(day.goodsRevenue, 10 * GOODS_PRICE);
  assert.equal(day.goodsRotted, 10);
});
check("no mall means no goods sales — the goods rot", () => {
  const day = ledger({ population: 36, grain: FARM_GRAIN, factories: 1, grainPerFactory: FACTORY_CONVERTS });
  assert.equal(day.goodsSold, 0);
  assert.equal(day.goodsRotted, 20);
  assert.equal(day.goodsRevenue, 0);
});
check("net includes goods revenue alongside fish revenue", () => {
  const day = ledger({
    population: 36,
    people: workers(28, 40),
    roadSquares: 90,
    supply: [{ dockDist: 30, yardDist: 20 }],
    fish: 72,
    upkeep: 40,
    grain: FARM_GRAIN, factories: 1, grainPerFactory: FACTORY_CONVERTS, malls: 1, mallSells: MALL_SELLS,
  });
  assert.equal(day.revenue, 36 * FISH_PRICE);
  assert.equal(day.goodsRevenue, 20 * GOODS_PRICE);
  assert.equal(day.net, 57 + 20 * GOODS_PRICE);
});

/** Phase 1's cumulative reference town: the phase-0 town plus the
 *  industry chain — 60 people (hall + 7 houses), 58 workers (dock 2,
 *  3 boats 12, yard 2, market 12, farm 4, factory 10, mall 16). The
 *  farm's, factory's and mall's road strips sit on the main street. */
function industryTown(day: number, credits: number): God {
  const god = new God({ seed: 7, credits, day, founded: true });
  god.terrain.tiles.fill(TILE.GRASS);
  god.terrain.heights.fill(0.9);
  for (let y = 15; y <= 17; y++) {
    for (let x = 1; x <= 3; x++) god.terrain.tiles[tileIndex(x, y)] = TILE.WATER;
  }
  layRoad(god, 1, 21, 43, 21);
  layRoad(god, 43, 22, 43, 45);
  layRoad(god, 20, 45, 42, 45);
  let nextId = 1;
  const add = (kind: BuildingKind, i: number, j: number, rot: number): Building => {
    const b: Building = { id: nextId++, kind, i, j, rot, placedDay: 1 };
    god.state.buildings.push(b);
    return b;
  };
  add("town_hall", 45, 24, 1);
  for (const [i, j, rot] of [[45, 31, 1], [45, 34, 1], [45, 37, 1], [45, 40, 1], [45, 28, 1], [45, 43, 1], [39, 18, 0]] as const) {
    add("house", i, j, rot);
  }
  const dock = add("dock", 1, 19, 0);
  for (let n = 0; n < 3; n++) {
    const boat = add("fishboat", 1 + n, 15, 0);
    boat.dockId = dock.id;
  }
  add("yard", 8, 18, 0);
  add("market", 30, 11, 0);
  add("farm", 10, 11, 0);
  add("factory", 14, 23, 2);
  add("shopping_mall", 22, 23, 2);
  return god;
}

console.log("\nGod: the industry town, end to end");
const industrial = industryTown(30, STARTING_CREDITS - 9_500);
const industrialNets: number[] = [];
let lastDayReply = "";
for (let day = 0; day < 30; day++) {
  const before = industrial.state.credits;
  const result = industrial.handle("advance day");
  const delta = industrial.state.credits - before;
  assert.equal(quotedNet(result.reply), delta, "the quoted net must be the treasury delta");
  industrialNets.push(delta);
  lastDayReply = result.reply;
}
check("the industry town has 60 people and 58 workers", () => {
  assert.equal(industrial.population(), 60);
  assert.equal(industrial.employed(), 58);
  assert.equal(industrial.state.people.length, 58);
});
check("a day reports grain, goods and the mall's sales", () => {
  assert.match(lastDayReply, /The farms grew 20 grain\./);
  assert.match(lastDayReply, /The factories turned 20 grain into 20 goods\./);
  assert.match(lastDayReply, new RegExp(`The settlers bought 20 goods for ${20 * GOODS_PRICE} credits`));
  assert.match(lastDayReply, /\(demand 60, the malls can sell 60 a day\)/);
});
check("the industry town pays its way every day", () => {
  for (const net of industrialNets) assert.ok(net > 0, `net ${net}`);
});
check("the farm, factory and mall balloons quote their numbers", () => {
  const farm = industrial.state.buildings.find((b) => b.kind === "farm")!;
  assert.match(industrial.inspectById(farm.id) ?? "", /grows 20 grain\/day/);
  const factory = industrial.state.buildings.find((b) => b.kind === "factory")!;
  assert.match(industrial.inspectById(factory.id) ?? "", /turns up to 20 grain\/day into goods/);
  const mall = industrial.state.buildings.find((b) => b.kind === "shopping_mall")!;
  assert.match(industrial.inspectById(mall.id) ?? "", /supplied — factory \d+ squares/);
  assert.match(industrial.inspectById(mall.id) ?? "", /sells up to 60 goods\/day at 6 credits each/);
});
check("the status report quotes the industry", () => {
  const reply = industrial.handle("status").reply;
  assert.match(reply, /The farms grow 20 grain a day; the factories turn up to 20 grain into goods, and the malls can sell 60 goods a day at 6 credits each\./);
});
check("the catalogue lists the three industry works and the goods price", () => {
  const reply = industrial.handle("what can I build?").reply;
  assert.match(reply, /\*\*Farm\*\*/);
  assert.match(reply, /\*\*Factory\*\*/);
  assert.match(reply, /\*\*Shopping Mall\*\*/);
  assert.match(reply, /Goods sell for 6 credits each/);
});
check("an unsupplied mall sells nothing and says why", () => {
  const lonely = industryTown(30, STARTING_CREDITS);
  lonely.state.buildings = lonely.state.buildings.filter((b) => b.kind !== "factory");
  const before = lonely.state.credits;
  const result = lonely.handle("advance day");
  assert.equal(quotedNet(result.reply), lonely.state.credits - before);
  assert.match(result.reply, /the Shopping Mall lacks a factory by road — no sales there, only upkeep\./);
  assert.match(result.reply, /20 grain rotted for lack of factories\./);
});
check("farm, factory and mall build by coordinates", () => {
  const town = referenceTown(30, STARTING_CREDITS, 1);
  for (let n = 0; n < 3; n++) {
    town.state.buildings.push({ id: 100 + n, kind: "house", i: 30 + n * 3, j: 30, rot: 0, placedDay: 1 });
  }
  assert.equal(town.population(), 60);
  assert.equal(town.handle("build farm at 10 1").effects.placed?.kind, "farm");
  assert.equal(town.handle("build factory at 1 1").effects.placed?.kind, "factory");
  assert.equal(town.handle("build shopping mall at 1 12").effects.placed?.kind, "shopping_mall");
});
check("the shopping mall is gated by people (1 at 60, the next at 64)", () => {
  const mallTown = (houses: number): God => {
    const god = new God({ seed: 7, credits: STARTING_CREDITS, day: 30, founded: true });
    god.terrain.tiles.fill(TILE.GRASS);
    let id = 1;
    const add = (kind: BuildingKind, i: number, j: number) =>
      god.state.buildings.push({ id: id++, kind, i, j, rot: 0, placedDay: 1 });
    add("town_hall", 20, 20);
    for (let n = 0; n < houses; n++) add("house", 10 + n * 3, 30);
    add("shopping_mall", 20, 10);
    return god;
  };
  const at60 = mallTown(7);
  assert.equal(at60.population(), 60);
  assert.match(at60.handle("build shopping mall").reply, /The town of 60 can support \*\*1 Shopping Mall\*\* — the next one at 64 people\. It already holds 1\./);
  const at68 = mallTown(8);
  assert.equal(at68.population(), 68);
  assert.match(at68.handle("build shopping mall").reply, /Point at the ground for the \*\*Shopping Mall\*\*/);
});

console.log("\nGod: the services town (phase 2 — welfare population cap)");

/** Phase 2's cumulative reference town: the phase-1 industry town plus the
 *  four civic services — welfare 5 (hospital 2 + dentist + fire + police) →
 *  multiplier 1.25 → 75 people (hall 5 + 7 houses × 10), 74 workers
 *  (58 + dentist 2 + hospital 8 + fire 3 + police 3). */
function servicesTown(day: number, credits: number): God {
  const god = industryTown(day, credits);
  let nextId = Math.max(...god.state.buildings.map((b) => b.id)) + 1;
  const add = (kind: BuildingKind, i: number, j: number, rot: number): Building => {
    const b: Building = { id: nextId++, kind, i, j, rot, placedDay: 1 };
    god.state.buildings.push(b);
    return b;
  };
  add("dentist", 10, 23, 2);
  add("police", 12, 23, 2);
  add("fire_services", 30, 23, 2);
  add("hospital", 20, 41, 0);
  return god;
}

const services = servicesTown(30, STARTING_CREDITS - 9_500);
const servicesNets: number[] = [];
let servicesReply = "";
for (let day = 0; day < 30; day++) {
  const before = services.state.credits;
  const result = services.handle("advance day");
  const delta = services.state.credits - before;
  assert.equal(quotedNet(result.reply), delta, "the quoted net must be the treasury delta");
  servicesNets.push(delta);
  servicesReply = result.reply;
}
check("welfare 5 lifts 60 base homes to 75 settlers; 74 workers housed", () => {
  assert.equal(services.welfare(), 5);
  assert.equal(services.population(), 75);
  assert.equal(services.employed(), 74);
  assert.equal(services.state.people.length, 74);
});
check("demand follows the larger population (75 fish, 75 goods)", () => {
  assert.match(servicesReply, /demand 75, the markets can sell 40 a day/);
  assert.match(servicesReply, /demand 75, the malls can sell 60 a day/);
});
check("the services town pays its way every day", () => {
  for (const net of servicesNets) assert.ok(net > 0, `net ${net}`);
});
check("the status report quotes the welfare and the larger population", () => {
  const reply = services.handle("status").reply;
  assert.match(reply, /employs \*\*74 of 75 people\*\*/);
  assert.match(reply, /Welfare \+5 — the homes hold 125% of their base capacity\./);
});
check("the service balloons show welfare and homes show their scaled capacity", () => {
  const dentist = services.state.buildings.find((b) => b.kind === "dentist")!;
  const hospital = services.state.buildings.find((b) => b.kind === "hospital")!;
  const fire = services.state.buildings.find((b) => b.kind === "fire_services")!;
  const police = services.state.buildings.find((b) => b.kind === "police")!;
  const house = services.state.buildings.find((b) => b.kind === "house")!;
  assert.match(services.inspectById(dentist.id) ?? "", /welfare \+1/);
  assert.match(services.inspectById(hospital.id) ?? "", /welfare \+2/);
  assert.match(services.inspectById(fire.id) ?? "", /welfare \+1/);
  assert.match(services.inspectById(police.id) ?? "", /welfare \+1/);
  assert.match(services.inspectById(house.id) ?? "", /houses \d+\/10 settlers/);
});
check("the catalogue lists the four services and the welfare rule", () => {
  const reply = services.handle("what can I build?").reply;
  assert.match(reply, /\*\*Dentist\*\*/);
  assert.match(reply, /\*\*Hospital\*\*/);
  assert.match(reply, /\*\*Fire Services\*\*/);
  assert.match(reply, /\*\*Police\*\*/);
  assert.match(reply, /Welfare raises every home's capacity by 5% per point \(capped at double\)\./);
});
check("dentist, hospital, fire services and police build by coordinates", () => {
  const town = referenceTown(30, STARTING_CREDITS, 1);
  for (let n = 0; n < 3; n++) {
    town.state.buildings.push({ id: 100 + n, kind: "house", i: 30 + n * 3, j: 30, rot: 0, placedDay: 1 });
  }
  assert.equal(town.population(), 60);
  assert.equal(town.handle("build dentist at 1 1").effects.placed?.kind, "dentist");
  assert.equal(town.handle("build police at 4 1").effects.placed?.kind, "police");
  assert.equal(town.handle("build fire services at 8 1").effects.placed?.kind, "fire_services");
  assert.equal(town.handle("build hospital at 20 10").effects.placed?.kind, "hospital");
});
check("welfare counts only completed services (a rising dentist adds nothing yet)", () => {
  const god = new God({ seed: 7, credits: STARTING_CREDITS, day: 30, founded: true });
  let id = 1;
  const add = (kind: BuildingKind, placedDay: number) =>
    god.state.buildings.push({ id: id++, kind, i: 0, j: 0, rot: 0, placedDay });
  add("town_hall", 1);
  add("house", 1);
  add("house", 1);
  add("dentist", 30); // completes day 32
  assert.equal(god.welfare(), 0);
  assert.equal(god.population(), 20);
  god.handle("advance day"); // day 31
  assert.equal(god.welfare(), 0);
  god.handle("advance day"); // day 32: the dentist completes
  assert.equal(god.welfare(), 1);
  assert.equal(god.population(), 21);
});
check("the dentist is gated by people (1 at 12 people, the next at 14)", () => {
  const god = new God({ seed: 7, credits: STARTING_CREDITS, day: 30, founded: true });
  let id = 1;
  const add = (kind: BuildingKind) =>
    god.state.buildings.push({ id: id++, kind, i: 0, j: 0, rot: 0, placedDay: 1 });
  add("town_hall");
  add("house");
  add("dentist");
  assert.equal(god.population(), 12);
  assert.match(
    god.handle("build dentist").reply,
    /The town of 12 can support \*\*1 Dentist\*\* — the next one at 14 people\. It already holds 1\./
  );
});

console.log("\nledger: leisure (phase 3 — population-scaled culture revenue)");
check("leisure units are one per 4 settlers; a cinema is capped at 30 units", () => {
  const day = ledger({ population: 200, cinemas: 1, cinemaRate: 3, cinemaCap: 30, stadiums: 1, stadiumRate: 1 });
  assert.equal(day.leisureUnits, 50);
  assert.equal(day.leisureRevenue, 3 * 30 + 50);
});
check("no venues → no leisure revenue; net includes it otherwise", () => {
  const none = ledger({ population: 36 });
  assert.equal(none.leisureRevenue, 0);
  const day = ledger({
    population: 36,
    people: workers(28, 40),
    roadSquares: 90,
    supply: [{ dockDist: 30, yardDist: 20 }],
    fish: 72,
    upkeep: 40,
    cinemas: 1, cinemaRate: 3, cinemaCap: 30,
  });
  assert.equal(day.leisureRevenue, 27);
  assert.equal(day.net, 57 + 27);
});

console.log("\nGod: the leisure town (phase 3 — leisure & culture)");

/** Phase 3's cumulative reference town: the phase-2 services town plus
 *  two houses (for the leisure staff), a park (welfare +1), a cinema and
 *  a stadium — welfare 6 → multiplier 1.3 → 98 settlers (76 base), 91
 *  workers, 24 leisure units (cinema 72 + stadium 24 = 96/day). */
function leisureTown(day: number, credits: number): God {
  const god = servicesTown(day, credits);
  let nextId = Math.max(...god.state.buildings.map((b) => b.id)) + 1;
  const add = (kind: BuildingKind, i: number, j: number, rot: number): Building => {
    const b: Building = { id: nextId++, kind, i, j, rot, placedDay: 1 };
    god.state.buildings.push(b);
    return b;
  };
  add("house", 19, 18, 0);
  add("house", 23, 18, 0);
  add("stadium", 3, 23, 2);
  add("cinema", 34, 23, 2);
  add("park", 28, 41, 0);
  return god;
}

const leisure = leisureTown(30, STARTING_CREDITS - 9_500);
const leisureNets: number[] = [];
let leisureReply = "";
for (let day = 0; day < 30; day++) {
  const before = leisure.state.credits;
  const result = leisure.handle("advance day");
  const delta = leisure.state.credits - before;
  assert.equal(quotedNet(result.reply), delta, "the quoted net must be the treasury delta");
  leisureNets.push(delta);
  leisureReply = result.reply;
}
check("welfare 6 lifts 76 base homes to 98 settlers; 91 workers housed", () => {
  assert.equal(leisure.welfare(), 6);
  assert.equal(leisure.population(), 98);
  assert.equal(leisure.employed(), 91);
  assert.equal(leisure.state.people.length, 91);
});
check("a day reports leisure spending (24 units: cinema 72 + stadium 24)", () => {
  assert.match(leisureReply, /The cinemas and stadiums took 96 credits in leisure spending \(24 units of 4 settlers\)\./);
  assert.match(leisureReply, /demand 98, the markets can sell 40 a day/);
  assert.match(leisureReply, /demand 98, the malls can sell 60 a day/);
});
check("the leisure town pays its way every day", () => {
  for (const net of leisureNets) assert.ok(net > 0, `net ${net}`);
});
check("the status report quotes the welfare and the leisure revenue", () => {
  const reply = leisure.handle("status").reply;
  assert.match(reply, /Welfare \+6 — the homes hold 130% of their base capacity\./);
  assert.match(reply, /The cinemas and stadiums earn 96 credits a day from 24 units of 4 settlers\./);
});
check("the leisure balloons show leisure rates and the park's welfare", () => {
  const cinema = leisure.state.buildings.find((b) => b.kind === "cinema")!;
  const stadium = leisure.state.buildings.find((b) => b.kind === "stadium")!;
  const park = leisure.state.buildings.find((b) => b.kind === "park")!;
  assert.match(leisure.inspectById(cinema.id) ?? "", /leisure: 3 credits\/day per 4 settlers \(cap 30 units\)/);
  assert.match(leisure.inspectById(stadium.id) ?? "", /leisure: 1 credit\/day per 4 settlers/);
  assert.match(leisure.inspectById(park.id) ?? "", /welfare \+1/);
});
check("the catalogue lists park, cinema and stadium with the leisure rule", () => {
  const reply = leisure.handle("what can I build?").reply;
  assert.match(reply, /\*\*Park\*\*/);
  assert.match(reply, /\*\*Cinema\*\*/);
  assert.match(reply, /\*\*Stadium\*\*/);
  assert.match(reply, /Leisure: a cinema earns 3 credits a day per 4 settlers \(capped at 30 units\); a stadium earns 1 credit a day per 4 settlers\./);
});
check("park, cinema and stadium build by coordinates", () => {
  const town = referenceTown(30, STARTING_CREDITS, 1);
  for (let n = 0; n < 3; n++) {
    town.state.buildings.push({ id: 100 + n, kind: "house", i: 30 + n * 3, j: 30, rot: 0, placedDay: 1 });
  }
  assert.equal(town.population(), 60);
  assert.equal(town.handle("build park at 1 1").effects.placed?.kind, "park");
  assert.equal(town.handle("build cinema at 6 1").effects.placed?.kind, "cinema");
  assert.equal(town.handle("build stadium at 30 1").effects.placed?.kind, "stadium");
});
check("leisure revenue counts only completed venues (a rising cinema earns nothing yet)", () => {
  const god = new God({ seed: 7, credits: STARTING_CREDITS, day: 30, founded: true });
  let id = 1;
  const add = (kind: BuildingKind, placedDay: number) =>
    god.state.buildings.push({ id: id++, kind, i: 0, j: 0, rot: 0, placedDay });
  add("town_hall", 1);
  add("house", 1);
  add("house", 1);
  add("house", 1); // 28 settlers → 7 leisure units
  add("cinema", 30); // completes day 34
  const r1 = god.handle("advance day"); // day 31
  assert.match(r1.reply, /No leisure spending today — no cinema or stadium stands complete\./);
  god.handle("advance day"); // 32
  god.handle("advance day"); // 33
  god.handle("advance day"); // 34: the cinema completes
  const r2 = god.handle("advance day"); // day 35
  assert.match(r2.reply, /The cinemas and stadiums took 21 credits in leisure spending \(7 units of 4 settlers\)\./);
});

console.log("\nledger: waterfront (phase 4 — tourism & repairs)");
check("tourism is 20/day per tourist ship; repairs 15/day per mechanic while a car park stands", () => {
  const day = ledger({
    population: 36, touristShips: 2, tourismRate: 20, carMechanics: 1, mechanicRate: 15, hasCompleteCarPark: true,
  });
  assert.equal(day.tourismRevenue, 40);
  assert.equal(day.mechanicRevenue, 15);
  const noPark = ledger({ population: 36, carMechanics: 1, mechanicRate: 15, hasCompleteCarPark: false });
  assert.equal(noPark.mechanicRevenue, 0);
});

console.log("\nGod: the waterfront town (phase 4 — tourism & repairs)");

/** Phase 4's cumulative reference town: the phase-3 leisure town plus two
 *  tourist ships (2 per dock, moored by the opened shore), a car park and
 *  a car mechanic — 98 settlers, 97 workers, tourism 40 + repairs 15. */
function waterfrontTown(day: number, credits: number): God {
  const god = leisureTown(day, credits);
  // open the water up to the dock's shore so the tourist ships can moor
  god.terrain.tiles[tileIndex(1, 18)] = TILE.WATER;
  god.terrain.tiles[tileIndex(2, 18)] = TILE.WATER;
  let nextId = Math.max(...god.state.buildings.map((b) => b.id)) + 1;
  const add = (kind: BuildingKind, i: number, j: number, rot: number): Building => {
    const b: Building = { id: nextId++, kind, i, j, rot, placedDay: 1 };
    god.state.buildings.push(b);
    return b;
  };
  const dock = god.state.buildings.find((b) => b.kind === "dock")!;
  for (const i of [1, 2]) {
    const ship = add("tourist_ship", i, 17, 0);
    ship.dockId = dock.id;
  }
  add("car_park", 37, 23, 2);
  add("car_mechanic", 39, 23, 2);
  return god;
}

const waterfront = waterfrontTown(30, STARTING_CREDITS - 9_500);
const waterfrontNets: number[] = [];
let waterfrontReply = "";
for (let day = 0; day < 30; day++) {
  const before = waterfront.state.credits;
  const result = waterfront.handle("advance day");
  const delta = waterfront.state.credits - before;
  assert.equal(quotedNet(result.reply), delta, "the quoted net must be the treasury delta");
  waterfrontNets.push(delta);
  waterfrontReply = result.reply;
}
check("the waterfront town houses 98 workers in 98 settlers", () => {
  assert.equal(waterfront.welfare(), 6);
  assert.equal(waterfront.population(), 98);
  assert.equal(waterfront.employed(), 98);
  assert.equal(waterfront.state.people.length, 98);
});
check("a day reports tourism (2 ships × 20) and repairs (15)", () => {
  assert.match(waterfrontReply, /The tourist ships earned 40 credits in tourism\./);
  assert.match(waterfrontReply, /The car mechanics earned 15 credits in repairs\./);
});
check("the waterfront town pays its way every day", () => {
  for (const net of waterfrontNets) assert.ok(net > 0, `net ${net}`);
});
check("the status report quotes tourism and repairs", () => {
  const reply = waterfront.handle("status").reply;
  assert.match(reply, /Tourism and repairs earn 55 credits a day\./);
});
check("the waterfront balloons show tourism and repairs", () => {
  const ship = waterfront.state.buildings.find((b) => b.kind === "tourist_ship")!;
  const mechanic = waterfront.state.buildings.find((b) => b.kind === "car_mechanic")!;
  assert.match(waterfront.inspectById(ship.id) ?? "", /tourism: 20 credits\/day/);
  assert.match(waterfront.inspectById(mechanic.id) ?? "", /repairs: 15 credits\/day while a car park stands/);
});
check("the catalogue lists the tourist ship and car mechanic with the tourism rule", () => {
  const reply = waterfront.handle("what can I build?").reply;
  assert.match(reply, /\*\*Tourist Ship\*\*/);
  assert.match(reply, /\*\*Car Mechanic\*\*/);
  assert.match(reply, /Tourism: a tourist ship earns 20 credits a day; a car mechanic earns 15 credits a day while a car park stands complete\./);
});
check("the dock's tourist berths cap at 2 (a third ship is refused)", () => {
  const harbour = new God({ seed: 7, credits: STARTING_CREDITS, day: 30, founded: true });
  harbour.terrain.tiles.fill(TILE.GRASS);
  for (let y = 1; y <= 6; y++) {
    for (let x = 1; x <= 6; x++) harbour.terrain.tiles[tileIndex(x, y)] = TILE.WATER;
  }
  let id = 1;
  const add = (kind: BuildingKind, i: number, j: number, rot: number): Building => {
    const b: Building = { id: id++, kind, i, j, rot, placedDay: 1 };
    harbour.state.buildings.push(b);
    return b;
  };
  add("town_hall", 20, 20, 0);
  for (let n = 0; n < 4; n++) add("house", 10 + n * 3, 30, 0);
  const dock = add("dock", 1, 7, 0); // touches the water at (1,6)
  for (const i of [1, 2]) {
    const ship = add("tourist_ship", i, 3, 0);
    ship.dockId = dock.id;
  }
  // the third ship is refused at the berth gate
  const reply = harbour.handle("build tourist ship at 46 3").reply; // local (2,2), rot 0
  assert.match(reply, /No dock serves this water — tourist ships moor within 5 tiles of a dock on the same water, 2 ships to a dock\./);
});
check("tourist ship and car mechanic build by coordinates", () => {
  // a small harbour: a 6×6 sea patch with a dock on its shore
  const harbour = new God({ seed: 7, credits: STARTING_CREDITS, day: 30, founded: true });
  harbour.terrain.tiles.fill(TILE.GRASS);
  for (let y = 1; y <= 6; y++) {
    for (let x = 1; x <= 6; x++) harbour.terrain.tiles[tileIndex(x, y)] = TILE.WATER;
  }
  let id = 1;
  const add = (kind: BuildingKind, i: number, j: number, rot: number) =>
    harbour.state.buildings.push({ id: id++, kind, i, j, rot, placedDay: 1 });
  add("town_hall", 20, 20, 0);
  for (let n = 0; n < 4; n++) add("house", 10 + n * 3, 30, 0);
  add("dock", 1, 7, 0); // touches the water at (1,6)
  const ship = harbour.handle("build tourist ship at 46 3"); // local (2,2), rot 0: (2,2)-(2,3) water
  assert.equal(ship.effects.placed?.kind, "tourist_ship");
  // the car mechanic needs a car park placed first
  assert.match(harbour.handle("build car mechanic").reply, /Car Mechanic requires Car Park first\./);
  assert.equal(harbour.handle("build car park at 40 20").effects.placed?.kind, "car_park");
  assert.equal(harbour.handle("build car mechanic at 44 20").effects.placed?.kind, "car_mechanic");
});
check("repairs need a complete car park (a rising car park pays nothing yet)", () => {
  const god = new God({ seed: 7, credits: STARTING_CREDITS, day: 30, founded: true });
  let id = 1;
  const add = (kind: BuildingKind, placedDay: number) =>
    god.state.buildings.push({ id: id++, kind, i: 0, j: 0, rot: 0, placedDay });
  add("town_hall", 1);
  add("house", 1);
  add("house", 1);
  add("house", 1);
  add("car_park", 30); // completes day 32
  add("car_mechanic", 1); // complete
  const r1 = god.handle("advance day"); // day 31
  assert.match(r1.reply, /No repairs were done today — a complete car mechanic and an open car park are needed\./);
  god.handle("advance day"); // day 32: the car park completes
  const r2 = god.handle("advance day"); // day 33
  assert.match(r2.reply, /The car mechanics earned 15 credits in repairs\./);
});

console.log(`\n${checks} checks passed.\n`);

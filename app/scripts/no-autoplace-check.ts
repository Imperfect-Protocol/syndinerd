// Offline verification: the God never auto-places an agent command;
// coords-less builds stay pending; coords builds place; the server maps
// are self-consistent. Run:
//   npm run no-autoplace-check   (tsx scripts/no-autoplace-check.ts)
import { God } from "../src/lib/economy/god";
import { WORLD_SIZE } from "../src/lib/world/terrain";

let failures = 0;
function check(name: string, cond: boolean, detail = ""): void {
  if (cond) console.log("ok  ", name);
  else { failures += 1; console.log("FAIL", name, detail); }
}

/** Found by scanning 1-based God coords until the hall lands on dry
 *  ground — coordinate founding pins the world (0,0) window. */
function foundByScan(god: God): string | null {
  for (let a = 1; a <= WORLD_SIZE; a++) {
    for (let b = 1; b <= WORLD_SIZE; b++) {
      const r = god.handle(`build town hall at ${a} ${b}`);
      if (r.effects.placed?.kind === "town_hall") return `${a} ${b}`;
    }
  }
  return null;
}

const god = new God({ seed: 12345 });
const spot = foundByScan(god);
check("founding by coords lands on dry ground", spot !== null && god.state.founded, spot ?? "no dry founding spot");

// --- houses so the dock's people prerequisite clears -------------------
const house = god.handle("build house at 12 12");
check("build house at 12 12 places", house.effects.placed?.kind === "house", house.reply);
god.handle("advance day");
god.handle("advance day");
check("house complete → population 8", god.population() === 8, String(god.population()));

// --- the acceptance case: coords-less agent build does NOT place -------
const before = god.state.buildings.length;
const r = god.handle("build dock");
check(
  "build dock (no coords) does not place",
  god.state.buildings.length === before,
  `reply=${r.reply} buildings=${god.state.buildings.length}`
);
check("build dock returns select effect", !!r.effects.select, JSON.stringify(r.effects));
check("build dock leaves a pending proposal", god.state.pending?.kind === "place");

// --- a later command abandons the dock pending for a fresh one ----------
const r2 = god.handle("build house");
check(
  "next command abandons the old pending (new house pending)",
  god.state.pending?.kind === "place" && god.state.pending?.asset === "house",
  r2.reply
);

// --- the agent's way: build by coordinates ------------------------------
const size = WORLD_SIZE;
let dockSpot: { a: number; b: number } | null = null;
outer: for (let j = 0; j < size; j++) {
  for (let i = 0; i < size; i++) {
    for (let rot = 0; rot < 4; rot++) {
      if (!god.previewPlacement("dock", rot, i, j).ok) continue;
      // local → God coords: i = 48 - a - rw + 1, j = b - 1 (dock 3×2, rot 0)
      const a = size - i - 3 + 1;
      const b = j + 1;
      dockSpot = { a, b };
      break outer;
    }
  }
}
check("a spatially valid dock spot exists", dockSpot !== null, "seed 12345 window has no dock spot");
const placed = dockSpot ? god.handle(`build dock at ${dockSpot.a} ${dockSpot.b}`) : null;
check(
  "build dock at <valid coords> places",
  placed?.effects.placed?.kind === "dock",
  placed ? placed.reply : "no coords found"
);
check("no auto-place flavour in the reply", !placed?.reply.includes("Site chosen automatically"), placed?.reply ?? "");

// --- out-of-bounds coords are refused, nothing placed -------------------
const before4 = god.state.buildings.length;
const r4 = god.handle("build house at 48 48");
check("out-of-bounds coords refused", god.state.buildings.length === before4 && !r4.effects.placed, r4.reply);

// --- the server maps are self-consistent --------------------------------
const m = god.maps();
check("map sizes 48×48", m.tiles.length === 2304 && m.buildings.length === 2304 && m.index.length === 2304);
check("heightmap size 49×49", god.patchVertexHeights().length === 2401);
let consistent = true;
const nextId = god.state.nextId;
for (let idx = 0; idx < 2304; idx++) {
  const b = m.buildings[idx];
  const id = m.index[idx];
  if (b === 0 && id !== 0) consistent = false;
  if (b === 1 && (id < 1 || id >= nextId)) consistent = false;
}
check("buildingsmap ↔ indexmap agree", consistent);
const occupied = Array.from(m.buildings).reduce((s, v) => s + v, 0);
check("buildingsmap stamps the footprints", occupied === 28, `occupied=${occupied} (hall 21 + house 6 + dock 1 = 28)`);

process.exit(failures ? 1 : 0);

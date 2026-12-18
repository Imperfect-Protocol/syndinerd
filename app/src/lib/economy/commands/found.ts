/** The found family: `build town hall` (pending select), founding at
 *  exact coordinates (`build town hall at x y` — pins the world origin
 *  window), and founding on the clicked claim window. */
import { WORLD_SIZE, generateTerrain, isBuildable } from "../../world/terrain";
import { rotatedFootprint } from "../../../buildings/registry";
import { FOUNDING_COST } from "../../../buildings/town-hall";
import type { GodResult, PendingProposal } from "../state";
import { facingName, facingRot } from "../placement/facing";
import type { CommandContext } from "./context";
import { describeSpot, fmt, say } from "./format";
import { raiseBuilding } from "./build";

/** Founding starts a placement: the player picks the ground with the
 *  mouse, and the click raises the hall there. */
export function beginFound(ctx: CommandContext, text: string): GodResult {
  const state = ctx.plot.state;
  if (state.founded)
    return say(`The Town Hall already stands. Its ledger holds ${fmt(state.credits)} credits. Build upon it.`);
  if (state.credits < FOUNDING_COST)
    return say(
      `Raising the Town Hall costs **${fmt(FOUNDING_COST)} credits**; the treasury holds only ${fmt(state.credits)}. The settlers must earn more — \`advance day\`.`
    );
  const rot = facingRot(text);
  const coords = text.match(/at\s+(\d+)\s*[, ]\s*(\d+)/);
  if (coords) return foundAtCoords(ctx, rot, Number(coords[1]), Number(coords[2]));
  state.pending = { kind: "found", rot, cost: FOUNDING_COST };
  return say(
    `Point at the ground for the Town Hall, facing **${facingName(rot)}**. The bright 48×48 plot follows your view — hover to preview the footprint, then click to found the town for **${fmt(FOUNDING_COST)} credits**.`,
    { select: { kind: "town_hall", rot } }
  );
}

/** Founding at exact plot coordinates: the town rises on the default
 *  window at the world's origin (there is no camera to pin the plot
 *  to before the hall stands). */
export function foundAtCoords(ctx: CommandContext, rot: number, a: number, b: number): GodResult {
  const state = ctx.plot.state;
  const size = WORLD_SIZE;
  if (a < 1 || b < 1 || a > size || b > size)
    return say(`The plot is ${size}×${size}. Coordinates run 1 to ${size}, with 1,1 at the north-east corner — try \`build town hall at 5,5\`.`);
  const [rw, rh] = rotatedFootprint("town_hall", rot);
  const originI = 0;
  const originJ = 0;
  const i = size - a - rw + 1;
  const j = b - 1;
  if (i < 0 || j < 0 || i + rw > size || j + rh > size)
    return say("The Town Hall with its footprint does not fit at that corner. Choose a spot a little further in.");
  const terrain = generateTerrain(state.seed, originI, originJ);
  for (let y = j; y < j + rh; y++) {
    for (let x = i; x < i + rw; x++) {
      if (!isBuildable(terrain, x, y))
        return say("The Town Hall cannot rise on water. Choose dry ground.");
    }
  }
  state.credits -= FOUNDING_COST;
  state.founded = true;
  ctx.plot.terrain = terrain;
  state.originI = terrain.originI;
  state.originJ = terrain.originJ;
  // a fresh window: the vertex heightmap restarts procedural here
  ctx.plot.vheights.reset(state.seed, terrain.originI, terrain.originJ);
  const hall = raiseBuilding(ctx, "town_hall", i, j, rot);
  return say(
    `So it is written. The town is founded at ${a},${b} — the ${describeSpot({ i, j }, terrain)}: a Town Hall stands facing ${facingName(rot)}. **${fmt(FOUNDING_COST)} credits** spent, ${fmt(state.credits)} remain. Houses will bring settlers; boats will bring fish; the market will turn fish into credits. Advance the days and make this town profitable.`,
    { placed: hall, tilesChanged: true, creditsChanged: true }
  );
}

/** Place the Town Hall on the picked local tile of the claim window. */
export function foundCity(
  ctx: CommandContext,
  originI: number,
  originJ: number,
  i: number,
  j: number,
  pending: PendingProposal & { kind: "found" }
): GodResult {
  const state = ctx.plot.state;
  const rot = pending.rot;
  const [rw, rh] = rotatedFootprint("town_hall", rot);
  if (i < 0 || j < 0 || i + rw > WORLD_SIZE || j + rh > WORLD_SIZE)
    return say("The Town Hall must stand wholly inside the bright plot. Point again.");

  const terrain = generateTerrain(state.seed, originI, originJ);
  for (let y = j; y < j + rh; y++) {
    for (let x = i; x < i + rw; x++) {
      if (!isBuildable(terrain, x, y)) {
        return say("The Town Hall cannot rise on water. Point at dry ground.");
      }
    }
  }

  state.credits -= FOUNDING_COST;
  state.pending = null;
  state.founded = true;
  ctx.plot.terrain = terrain;
  state.originI = terrain.originI;
  state.originJ = terrain.originJ;
  // a fresh window: the vertex heightmap restarts procedural here
  ctx.plot.vheights.reset(state.seed, terrain.originI, terrain.originJ);
  const hall = raiseBuilding(ctx, "town_hall", i, j, rot);
  return say(
    `So it is written. The town is founded at the ${describeSpot({ i, j }, terrain)}: a Town Hall stands facing ${facingName(rot)}, and a plaza of pale concrete surrounds it. **${fmt(FOUNDING_COST)} credits** spent, ${fmt(state.credits)} remain. Houses will bring settlers; boats will bring fish; the market will turn fish into credits. Advance the days and make this town profitable.`,
    { placed: hall, tilesChanged: true, creditsChanged: true }
  );
}

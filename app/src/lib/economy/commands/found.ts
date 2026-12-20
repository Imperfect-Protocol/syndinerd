/** The found family: `build town hall` (pending select), founding at
 *  exact coordinates (`build town hall at x y` — pins the world origin
 *  window), and founding on the clicked claim window. */
import { WORLD_SIZE, generateTerrain, isBuildable, type Terrain } from "../../world/terrain";
import { rotatedFootprint } from "../../../buildings/registry";
import { FOUNDING_COST } from "../../../buildings/town-hall";
import type { GodResult, PendingProposal } from "../state";
import { facingName, facingRot } from "../placement/facing";
import type { CommandContext } from "./context";
import { describeSpot, fmt, say } from "./format";
import { raiseBuilding } from "./build";

export function beginFound(ctx: CommandContext, text: string): GodResult {
  return new FoundCommand().begin(ctx, text);
}

export function foundAtCoords(ctx: CommandContext, rot: number, a: number, b: number): GodResult {
  return new FoundCommand().foundAtCoords(ctx, rot, a, b);
}

export function foundCity(
  ctx: CommandContext,
  originI: number,
  originJ: number,
  i: number,
  j: number,
  pending: PendingProposal & { kind: "found" }
): GodResult {
  return new FoundCommand().foundCity(ctx, originI, originJ, i, j, pending);
}

class FoundCommand {
  begin(ctx: CommandContext, text: string): GodResult {
    const state = ctx.plot.state;
    if (state.founded) return this.alreadyFoundedReply(state.credits);
    if (state.credits < FOUNDING_COST) return this.insufficientCreditsReply(state.credits);
    const rot = facingRot(text);
    const coords = text.match(/at\s+(\d+)\s*[, ]\s*(\d+)/);
    if (coords) return this.foundAtCoords(ctx, rot, Number(coords[1]), Number(coords[2]));
    state.pending = { kind: "found", rot, cost: FOUNDING_COST };
    return say(
      `Point at the ground for the Town Hall, facing **${facingName(rot)}**. The bright 48×48 plot follows your view — hover to preview the footprint, then click to found the town for **${fmt(FOUNDING_COST)} credits**.`,
      { select: { kind: "town_hall", rot } }
    );
  }

  foundAtCoords(ctx: CommandContext, rot: number, a: number, b: number): GodResult {
    const state = ctx.plot.state;
    const size = WORLD_SIZE;
    if (a < 1 || b < 1 || a > size || b > size) return this.outOfBoundsReply(size);
    const [rw, rh] = rotatedFootprint("town_hall", rot);
    const i = size - a - rw + 1;
    const j = b - 1;
    if (i < 0 || j < 0 || i + rw > size || j + rh > size) {
      return say("The Town Hall with its footprint does not fit at that corner. Choose a spot a little further in.");
    }
    const terrain = generateTerrain(state.seed, 0, 0);
    if (!this.footprintDry(terrain, i, j, rw, rh)) {
      return say("The Town Hall cannot rise on water. Choose dry ground.");
    }
    state.credits -= FOUNDING_COST;
    state.founded = true;
    this.installTerrain(ctx, terrain);
    const hall = raiseBuilding(ctx, "town_hall", i, j, rot);
    return say(
      `So it is written. The town is founded at ${a},${b} — the ${describeSpot({ i, j }, terrain)}: a Town Hall stands facing ${facingName(rot)}. **${fmt(FOUNDING_COST)} credits** spent, ${fmt(state.credits)} remain. Houses will bring settlers; boats will bring fish; the market will turn fish into credits. Advance the days and make this town profitable.`,
      { placed: hall, tilesChanged: true, creditsChanged: true }
    );
  }

  foundCity(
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
    if (i < 0 || j < 0 || i + rw > WORLD_SIZE || j + rh > WORLD_SIZE) {
      return say("The Town Hall must stand wholly inside the bright plot. Point again.");
    }
    const terrain = generateTerrain(state.seed, originI, originJ);
    if (!this.footprintDry(terrain, i, j, rw, rh)) {
      return say("The Town Hall cannot rise on water. Point at dry ground.");
    }
    state.credits -= FOUNDING_COST;
    state.pending = null;
    state.founded = true;
    this.installTerrain(ctx, terrain);
    const hall = raiseBuilding(ctx, "town_hall", i, j, rot);
    return say(
      `So it is written. The town is founded at the ${describeSpot({ i, j }, terrain)}: a Town Hall stands facing ${facingName(rot)}, and a plaza of pale concrete surrounds it. **${fmt(FOUNDING_COST)} credits** spent, ${fmt(state.credits)} remain. Houses will bring settlers; boats will bring fish; the market will turn fish into credits. Advance the days and make this town profitable.`,
      { placed: hall, tilesChanged: true, creditsChanged: true }
    );
  }

  private alreadyFoundedReply(credits: number): GodResult {
    return say(`The Town Hall already stands. Its ledger holds ${fmt(credits)} credits. Build upon it.`);
  }

  private insufficientCreditsReply(credits: number): GodResult {
    return say(
      `Raising the Town Hall costs **${fmt(FOUNDING_COST)} credits**; the treasury holds only ${fmt(credits)}. The settlers must earn more — \`advance day\`.`
    );
  }

  private outOfBoundsReply(size: number): GodResult {
    return say(`The plot is ${size}×${size}. Coordinates run 1 to ${size}, with 1,1 at the north-east corner — try \`build town hall at 5,5\`.`);
  }

  private footprintDry(terrain: Terrain, i: number, j: number, rw: number, rh: number): boolean {
    for (let y = j; y < j + rh; y++) {
      for (let x = i; x < i + rw; x++) {
        if (!isBuildable(terrain, x, y)) return false;
      }
    }
    return true;
  }

  private installTerrain(ctx: CommandContext, terrain: Terrain): void {
    const state = ctx.plot.state;
    ctx.plot.terrain = terrain;
    state.originI = terrain.originI;
    state.originJ = terrain.originJ;
    ctx.plot.vheights.reset(state.seed, terrain.originI, terrain.originJ);
  }
}

/** `build a random town` — found (if needed) and raise one of every
 *  affordable work in a seed-shuffled order, deterministically. */
import { ASSETS, rulesFor } from "../../../buildings/registry";
import type { Building, BuildingKind } from "../../../buildings/spec";
import { FOUNDING_COST } from "../../../buildings/town-hall";
import { hash01 } from "../../world/rng";
import type { GodResult } from "../state";
import type { CommandContext } from "./context";
import { fmt, say } from "./format";
import { blockedReason, raiseBuilding } from "./build";

export function randomCity(ctx: CommandContext): GodResult {
  return new RandomCityCommand().run(ctx);
}

interface Founding {
  ok: boolean;
  line?: string;
  error?: GodResult;
}

class RandomCityCommand {
  run(ctx: CommandContext): GodResult {
    const state = ctx.plot.state;
    if (state.pending) state.pending = null;
    const lines: string[] = [];
    let spent = 0;
    const effects: GodResult["effects"] = { tilesChanged: false, creditsChanged: true, placed: undefined };
    if (!state.founded) {
      const founding = this.found(ctx);
      if (!founding.ok) return founding.error!;
      spent += FOUNDING_COST;
      effects.tilesChanged = true;
      lines.push(founding.line!);
    }
    for (const kind of this.shuffledKinds(ctx)) {
      const placed = this.raiseKind(ctx, kind, lines);
      if (!placed) continue;
      spent += placed.cost;
      effects.tilesChanged = true;
      effects.placed = placed.building;
    }
    if (!lines.length) {
      return say("The random founding found no room and no coin — nothing was raised. Advance the days and try again.");
    }
    return this.report(ctx, lines, spent, effects);
  }

  private found(ctx: CommandContext): Founding {
    const state = ctx.plot.state;
    if (state.credits < FOUNDING_COST) {
      return {
        ok: false,
        error: say(`Even a random founding needs **${fmt(FOUNDING_COST)} credits**, and the treasury holds ${fmt(state.credits)}.`),
      };
    }
    const dirs = ["at the east coast", "at the west shore", "on the northern coast", "by the southern water"];
    const where = dirs[Math.floor(hash01(state.seed, state.day) * dirs.length)];
    let spot = ctx.finder.findSpot(where, { preferWater: true, preferEast: /east/.test(where), kind: "town_hall" });
    if (!spot) spot = ctx.finder.findSpot("", { preferWater: false, preferEast: false, kind: "town_hall" });
    if (!spot) {
      return { ok: false, error: say("I scanned the whole coast and found no dry ground for even a random founding.") };
    }
    state.credits -= FOUNDING_COST;
    state.founded = true;
    raiseBuilding(ctx, "town_hall", spot.i, spot.j, spot.rot);
    return { ok: true, line: `a **Town Hall** rose ${where}` };
  }

  private shuffledKinds(ctx: CommandContext): BuildingKind[] {
    const state = ctx.plot.state;
    return (Object.keys(ASSETS) as BuildingKind[])
      .filter((k) => k !== "town_hall")
      .map((k, n) => ({ k, h: hash01(state.seed + n * 7919, state.day + 1) }))
      .sort((a, b) => a.h - b.h)
      .map((e) => e.k);
  }

  private raiseKind(
    ctx: CommandContext,
    kind: BuildingKind,
    lines: string[]
  ): { building: Building; cost: number } | null {
    const state = ctx.plot.state;
    const asset = ASSETS[kind];
    if (blockedReason(ctx, asset)) return null;
    if (state.credits < asset.cost) return null;
    const where = asset.needsWater ? "at the water's edge" : "";
    const spot = ctx.finder.findSpot(where, {
      preferWater: asset.needsWater,
      preferEast: false,
      kind,
      onWater: rulesFor(kind).onWater === true,
    });
    if (!spot || ctx.validator.validate(asset, spot)) return null;
    state.credits -= asset.cost;
    const building = raiseBuilding(ctx, kind, spot.i, spot.j, spot.rot);
    lines.push(`a **${asset.label}**`);
    return { building, cost: asset.cost };
  }

  private report(
    ctx: CommandContext,
    lines: string[],
    spent: number,
    effects: GodResult["effects"]
  ): GodResult {
    const state = ctx.plot.state;
    lines.push(`**${fmt(spent)} credits** spent in all, ${fmt(state.credits)} remain in the treasury.`);
    const rising = state.buildings.filter((b) => !ctx.people.isComplete(b)).length;
    return say(
      `So it is written — a town raised in one breath: ${lines.slice(0, -1).join(", ")}. ${lines[lines.length - 1]} ` +
      (rising ? `The works are rising — ${rising} site(s) stand under construction, and nothing employing can be hired until the Town Hall stands. ` : "") +
      `\`advance day\` and watch the ledger move.`,
      effects
    );
  }
}

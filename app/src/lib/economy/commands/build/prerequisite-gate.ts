import { ASSETS } from "../../../../buildings/registry";
import type { AssetSpec } from "../../../../buildings/spec";
import type { CommandContext } from "../context";

/** Prerequisites, people and per-population caps for an asset. */
export class PrerequisiteGate {
  blockedReason(ctx: CommandContext, asset: AssetSpec): string | null {
    const missing = this.missingRequirements(ctx, asset);
    if (missing.length) return `${asset.label} requires ${missing.join(" and ")} first.`;
    const peopleCheck = this.peopleCheck(ctx, asset);
    if (peopleCheck) return peopleCheck;
    return this.populationCapCheck(ctx, asset);
  }

  private missingRequirements(ctx: CommandContext, asset: AssetSpec): string[] {
    return asset.requires.filter((r) => !ctx.people.has(r)).map((r) => ASSETS[r].label);
  }

  private peopleCheck(ctx: CommandContext, asset: AssetSpec): string | null {
    const need = asset.people ?? 0;
    const people = ctx.people.population();
    const working = ctx.people.committed();
    if (need <= 0 || working + need <= people) return null;
    return `The ${asset.label} employs **${need} people**, but only ${people - working} of the town's ${people} are free (${working} already working or reserved). Build houses — each houses 8.`;
  }

  private populationCapCheck(ctx: CommandContext, asset: AssetSpec): string | null {
    const per = asset.peoplePer ?? 0;
    if (per <= 0) return null;
    const need = asset.people ?? 0;
    const people = ctx.people.population();
    const allowed = 1 + Math.floor(Math.max(0, people - need) / per);
    const have = ctx.people.count(asset.kind);
    if (have < allowed) return null;
    const next = need + allowed * per;
    return `The town of ${people} can support **${allowed} ${asset.label}${allowed === 1 ? "" : "s"}** — the next one at ${next} people. It already holds ${have}. Grow the town first.`;
  }
}

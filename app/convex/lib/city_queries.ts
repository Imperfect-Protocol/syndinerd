import type { QueryCtx, MutationCtx } from "../_generated/server";
import type { Id } from "../_generated/dataModel";

/** Read-side lookups over the Convex tables. */
export class CityQueries {
  constructor(private readonly ctx: QueryCtx | MutationCtx) {}

  async cityFor(playerId: Id<"players">) {
    return await this.ctx.db
      .query("cities")
      .withIndex("by_player", (q) => q.eq("playerId", playerId))
      .unique();
  }

  async playerByCode(code: string) {
    return await this.ctx.db
      .query("players")
      .withIndex("by_code", (q) => q.eq("code", code))
      .unique();
  }

  async senderPlayer(sender: string) {
    return await this.ctx.db
      .query("senders")
      .withIndex("by_sender", (q) => q.eq("sender", sender))
      .unique();
  }

  async worldBySeed(seed: number) {
    return await this.ctx.db
      .query("worlds")
      .withIndex("by_seed", (q) => q.eq("seed", seed))
      .unique();
  }

  async playerById(playerId: Id<"players">) {
    return await this.ctx.db.get(playerId);
  }
}

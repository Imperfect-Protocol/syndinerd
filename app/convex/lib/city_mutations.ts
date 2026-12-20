import type { MutationCtx } from "../_generated/server";
import type { Id } from "../_generated/dataModel";
import type { EconomyState } from "../../src/lib/economy/god";

/** Write-side operations over the Convex tables. */
export class CityMutations {
  constructor(private readonly ctx: MutationCtx) {}

  async insertPlayer(code: string, playerName: string, seed: number): Promise<Id<"players">> {
    return await this.ctx.db.insert("players", { code, playerName, seed, createdAt: Date.now() });
  }

  async insertCity(playerId: Id<"players">, state: EconomyState): Promise<void> {
    await this.ctx.db.insert("cities", { playerId, state, updatedAt: Date.now() });
  }

  async patchCity(cityId: Id<"cities">, state: EconomyState): Promise<void> {
    await this.ctx.db.patch(cityId, { state, updatedAt: Date.now() });
  }

  async ensureWorld(seed: number): Promise<void> {
    const world = await this.worldBySeed(seed);
    if (!world) await this.ctx.db.insert("worlds", { seed, day: 1 });
  }

  async bumpWorld(seed: number, day: number): Promise<void> {
    const world = await this.worldBySeed(seed);
    if (!world) {
      await this.ctx.db.insert("worlds", { seed, day });
    } else if (day > world.day) {
      await this.ctx.db.patch(world._id, { day });
    }
  }

  async bindSender(sender: string, playerId: Id<"players">): Promise<Id<"senders">> {
    const existing = await this.senderByAddress(sender);
    if (existing) {
      if (existing.playerId !== playerId) {
        await this.ctx.db.patch(existing._id, { playerId, boundAt: Date.now() });
      }
      return existing._id;
    }
    return await this.ctx.db.insert("senders", { sender, playerId, boundAt: Date.now() });
  }

  private async worldBySeed(seed: number) {
    return await this.ctx.db
      .query("worlds")
      .withIndex("by_seed", (q) => q.eq("seed", seed))
      .unique();
  }

  private async senderByAddress(sender: string) {
    return await this.ctx.db
      .query("senders")
      .withIndex("by_sender", (q) => q.eq("sender", sender))
      .unique();
  }
}

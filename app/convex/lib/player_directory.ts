import type { QueryCtx } from "../_generated/server";

/** Autocomplete lists for the login dialog: distinct player names and
 *  world seeds matching the typed prefixes. */
export class PlayerDirectory {
  constructor(private readonly ctx: QueryCtx) {}

  async names(prefix: string): Promise<string[]> {
    const lower = prefix.toLowerCase();
    const seen = new Set<string>();
    const names: string[] = [];
    const rows = await this.ctx.db
      .query("players")
      .withIndex("by_playerName")
      .order("desc")
      .take(200);
    for (const row of rows) {
      const name = row.playerName;
      if (!name.toLowerCase().startsWith(lower) || seen.has(name)) continue;
      seen.add(name);
      names.push(name);
      if (names.length >= 8) break;
    }
    return names;
  }

  async seeds(prefix: string): Promise<number[]> {
    const seen = new Set<number>();
    const seeds: number[] = [];
    const rows = await this.ctx.db.query("worlds").withIndex("by_seed").take(1000);
    for (const row of rows) {
      const seed = row.seed;
      if (!String(seed).startsWith(prefix) || seen.has(seed)) continue;
      seen.add(seed);
      seeds.push(seed);
    }
    return seeds;
  }
}

import { mutation, query } from "./_generated/server";
import { v } from "convex/values";
import { God } from "../src/lib/economy/god";
import type { EconomyState, GodResult } from "../src/lib/economy/god";
import { patchHeights } from "../src/lib/world/terrain";
import type { Id } from "./_generated/dataModel";

/** The engine runs INSIDE these mutations: construct the God from the
 *  stored ledger, run the deterministic command, persist the new
 *  ledger. No LLM anywhere near the numbers. */

async function cityFor(ctx: { db: any }, playerId: Id<"players">) {
  return await ctx.db
    .query("cities")
    .withIndex("by_player", (q: any) => q.eq("playerId", playerId))
    .unique();
}

/** Keep the world clock at the highest day any of its players reached —
 *  that is where the next joiner's day 1 begins. */
async function bumpWorld(ctx: { db: any }, seed: number, day: number) {
  const world = await ctx.db
    .query("worlds")
    .withIndex("by_seed", (q: any) => q.eq("seed", seed))
    .unique();
  if (!world) {
    await ctx.db.insert("worlds", { seed, day });
  } else if (day > (world.day as number)) {
    await ctx.db.patch(world._id, { day });
  }
}

/** Create (or re-adopt) a player + their city. The CODE arrives from
 *  the browser: keccak256(player, seed, passphrase) — the passphrase is
 *  never stored, the code is the capability. A duplicate code returns
 *  the existing player (that is "Login with code"). A NEW player in an
 *  existing world (same seed) starts their day 1 at the world's current
 *  day — the highest day anyone in that world has reached. */
export const ensurePlayer = mutation({
  args: { code: v.string(), playerName: v.string(), seed: v.number() },
  handler: async (ctx: any, { code, playerName, seed }: any) => {
    const existing = await ctx.db
      .query("players")
      .withIndex("by_code", (q: any) => q.eq("code", code))
      .unique();
    if (existing) {
      const city = await cityFor(ctx, existing._id);
      return {
        playerId: existing._id,
        existed: true,
        playerName: existing.playerName,
        seed: existing.seed,
        state: city?.state ?? null,
      };
    }
    // Each player's own clock starts at Day 1 — my day 10 can be your
    // day 1. The world clock below still records how far the world has
    // reached (the max day anyone here has played to) for later use.
    const world = await ctx.db
      .query("worlds")
      .withIndex("by_seed", (q: any) => q.eq("seed", seed))
      .unique();
    const playerId = await ctx.db.insert("players", { code, playerName, seed, createdAt: Date.now() });
    const god = new God({ seed });
    const state = god.snapshot();
    await ctx.db.insert("cities", { playerId, state, updatedAt: Date.now() });
    if (!world) await ctx.db.insert("worlds", { seed, day: 1 });
    return { playerId, existed: false, playerName, seed, state };
  },
});

/** Player names for the login dialog's autocomplete — distinct names
 *  matching a prefix, newest first, capped. */
export const listPlayerNames = query({
  args: { prefix: v.string() },
  handler: async (ctx: any, { prefix }: any) => {
    const lower = prefix.toLowerCase();
    const seen = new Set<string>();
    const names: string[] = [];
    const rows = await ctx.db
      .query("players")
      .withIndex("by_playerName")
      .order("desc")
      .take(200);
    for (const row of rows) {
      const name = row.playerName as string;
      if (name.toLowerCase().startsWith(lower) && !seen.has(name)) {
        seen.add(name);
        names.push(name);
        if (names.length >= 8) break;
      }
    }
    return names;
  },
});

/** Seeds (worlds) for the login dialog's autocomplete — distinct seeds
 *  whose decimal form matches the typed prefix. */
export const listSeeds = query({
  args: { prefix: v.string() },
  handler: async (ctx: any, { prefix }: any) => {
    const seen = new Set<number>();
    const seeds: number[] = [];
    const rows = await ctx.db.query("worlds").withIndex("by_seed").take(1000);
    for (const row of rows) {
      const s = row.seed as number;
      if (String(s).startsWith(prefix) && !seen.has(s)) {
        seen.add(s);
        seeds.push(s);
      }
    }
    return seeds;
  },
});

/** Everything the login dialog needs to resolve a typed code. */
export const byCodeFull = query({
  args: { code: v.string() },
  handler: async (ctx: any, { code }: any) => {
    const player = await ctx.db
      .query("players")
      .withIndex("by_code", (q: any) => q.eq("code", code))
      .unique();
    if (!player) return null;
    return {
      playerId: player._id,
      playerName: player.playerName as string,
      seed: player.seed as number,
    };
  },
});

/** The client downloads the patch heightmap: the SAME procedural
 *  function the client runs (lib/world/terrain.ts patchHeights) — 49×49
 *  per-vertex heights. Once the town is founded the ledger's pinned
 *  (originI, originJ) is used; before founding the town has no patch, so
 *  the caller passes its currently-highlighted claim origin. No terrain
 *  is generated or stored — a pure function evaluation server-side. */
export const terrain = query({
  args: {
    playerId: v.id("players"),
    originI: v.optional(v.number()),
    originJ: v.optional(v.number()),
  },
  handler: async (ctx: any, { playerId, originI, originJ }: any) => {
    const city = await cityFor(ctx, playerId);
    if (!city) return null;
    const state = city.state as EconomyState;
    const oi = state.founded ? state.originI : (originI ?? state.originI);
    const oj = state.founded ? state.originJ : (originJ ?? state.originJ);
    // Founded: the vertex law lives in the God — construct it from the
    // stored ledger and read its replayed per-vertex heightmap (the very
    // code the client's mirror runs). Before founding the town has no
    // placements: the pure procedural field at the requested origin.
    const god = new God({ ...state, originI: oi, originJ: oj });
    const heights = god.patchVertexHeights();
    return {
      seed: state.seed,
      originI: oi,
      originJ: oj,
      heights: Array.from(heights),
    };
  },
});

/** The live city ledger — every open browser subscribes. */
export const getCity = query({  args: { playerId: v.id("players") },
  handler: async (ctx: any, { playerId }: any) => {
    const city = await cityFor(ctx, playerId);
    return city ? { state: city.state as EconomyState, updatedAt: city.updatedAt } : null;
  },
});

/** Look a pairing code up (the agent asks before binding). */
export const byCode = query({
  args: { code: v.string() },
  handler: async (ctx: any, { code }: any) => {
    const player = await ctx.db
      .query("players")
      .withIndex("by_code", (q: any) => q.eq("code", code))
      .unique();
    return player ? { playerId: player._id } : null;
  },
});

/** Bind an agent's sender address to a player (idempotent). */
export const bindSender = mutation({
  args: { sender: v.string(), playerId: v.id("players") },
  handler: async (ctx: any, { sender, playerId }: any) => {
    const existing = await ctx.db
      .query("senders")
      .withIndex("by_sender", (q: any) => q.eq("sender", sender))
      .unique();
    if (existing) {
      if (existing.playerId !== playerId) {
        await ctx.db.patch(existing._id, { playerId, boundAt: Date.now() });
      }
      return existing._id;
    }
    return await ctx.db.insert("senders", { sender, playerId, boundAt: Date.now() });
  },
});

/** Whose town is this sender's? Null when unbound. */
export const senderPlayer = query({
  args: { sender: v.string() },
  handler: async (ctx: any, { sender }: any) => {
    const row = await ctx.db
      .query("senders")
      .withIndex("by_sender", (q: any) => q.eq("sender", sender))
      .unique();
    return row ? { playerId: row.playerId } : null;
  },
});

/** One chat command through the God, authoritatively. */
export const command = mutation({
  args: { playerId: v.id("players"), text: v.string(), autoPlace: v.optional(v.boolean()) },
  handler: async (ctx: any, { playerId, text, autoPlace }: any) => {
    const city = await cityFor(ctx, playerId);
    if (!city) {
      return { reply: "No city answers that pairing — say your pairing code again.", effects: {} as GodResult["effects"], autoPlaced: false };
    }
    const god = new God(city.state as Partial<EconomyState>);
    const result = god.handle(text);
    let reply = result.reply;
    let effects = result.effects;
    let autoPlaced = false;
    if (autoPlace && god.state.pending) {
      const placed = god.autoPlacePending();
      if (placed) {
        autoPlaced = true;
        reply = `${reply} (Site chosen automatically.) ${placed.reply}`;
        effects = { ...effects, ...placed.effects };
      }
    }
    const state = god.snapshot();
    await ctx.db.patch(city._id, { state, updatedAt: Date.now() });
    const player: any = await ctx.db.get(playerId);
    await bumpWorld(ctx, player.seed as number, state.day as number);
    return { reply, effects, autoPlaced };
  },
});

/** The click on the map: places the pending proposal. */
export const place = mutation({
  args: {
    playerId: v.id("players"),
    claimI: v.number(),
    claimJ: v.number(),
    i: v.number(),
    j: v.number(),
  },
  handler: async (ctx: any, { playerId, claimI, claimJ, i, j }: any) => {
    const city = await cityFor(ctx, playerId);
    if (!city) {
      return { reply: "No city answers that pairing.", tilesChanged: false };
    }
    const god = new God(city.state as Partial<EconomyState>);
    const result = god.placeAt(claimI, claimJ, i, j);
    const state = god.snapshot();
    await ctx.db.patch(city._id, { state, updatedAt: Date.now() });
    const player: any = await ctx.db.get(playerId);
    await bumpWorld(ctx, player.seed as number, state.day as number);
    return { reply: result.reply, tilesChanged: result.effects.tilesChanged === true };
  },
});

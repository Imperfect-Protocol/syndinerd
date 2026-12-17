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

/** The agent's maps: the God rebuilt from the ledger derives the
 *  per-vertex heightmap, the painted tile grid, occupancy and the
 *  building-id index — the very code the client's mirror runs, so the
 *  numbers agree square for square. Deterministic: same state in, same
 *  maps out. */
export const maps = query({
  args: { playerId: v.id("players") },
  handler: async (ctx: any, { playerId }: any) => {
    const city = await cityFor(ctx, playerId);
    if (!city) return null;
    const state = city.state as EconomyState;
    const god = new God(state);
    const m = god.maps();
    const buildingsById: Record<string, Record<string, unknown>> = {};
    for (const b of state.buildings) {
      const rec: Record<string, unknown> = { kind: b.kind, i: b.i, j: b.j, rot: b.rot };
      if (b.dockId !== undefined) rec.dockId = b.dockId;
      buildingsById[String(b.id)] = rec;
    }
    return {
      seed: state.seed,
      originI: state.originI,
      originJ: state.originJ,
      founded: state.founded,
      day: state.day,
      heightmap: Array.from(god.patchVertexHeights()),
      tiles: Array.from(m.tiles),
      buildings: Array.from(m.buildings),
      index: Array.from(m.index),
      buildingsById,
      labels: {
        tiles: "roadsmap values are painted tile ids: 0 water, 1 sand, 2 coast, 3 grass, 4 gravel, 5 concrete, 6 road",
        roadsmap: "the painted 48×48 tile grid; road squares are 6 (TILE.ROAD), water squares are 0",
        buildingsmap: "1 where a building's or boat's footprint stands, else 0",
        indexmap: "building id per tile, 0 when empty; ids are the keys of buildingsById",
        serverheightmap: "49×49 per-vertex heights, values[j*49+i]; the ground the client draws",
        buildingsById: "ledger records: kind, local tile i/j, rot 0..3, and dockId for boats",
        coords: "God coords are 1-based: (1,1) is the plot's north-east corner; local tile = { i: 48 - x - footprintW + 1, j: y - 1 }; map index = j*48 + i with (0,0) at the window's north-west corner",
        rules: "buildable land = tile != water(0); taken = buildingsmap 1, or front-plaza concrete (roadsmap 5 with buildingsmap 0), or road (6), or water; docks need water within reach and their road strip (2 tiles beyond the front edge) on dry land; boats float on free water within 5 tiles of a dock on the same water body, max 4 boats per dock",
        founding: "before founding, only `build town hall at x y` is valid and it always pins the plot at world origin (0,0); the maps above describe the window at originI/originJ — found first, then re-fetch the maps",
      },
    };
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
  args: { playerId: v.id("players"), text: v.string() },
  handler: async (ctx: any, { playerId, text }: any) => {
    const city = await cityFor(ctx, playerId);
    if (!city) {
      return { reply: "No city answers that pairing — say your pairing code again.", effects: {} as GodResult["effects"] };
    }
    const god = new God(city.state as Partial<EconomyState>);
    const result = god.handle(text);
    const state = god.snapshot();
    await ctx.db.patch(city._id, { state, updatedAt: Date.now() });
    const player: any = await ctx.db.get(playerId);
    await bumpWorld(ctx, player.seed as number, state.day as number);
    return { reply: result.reply, effects: result.effects };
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

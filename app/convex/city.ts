import { mutation, query } from "./_generated/server";
import { v } from "convex/values";
import { God } from "../src/lib/economy/god";
import type { EconomyState, GodResult } from "../src/lib/economy/god";
import { CityMutations } from "./lib/city_mutations";
import { CityQueries } from "./lib/city_queries";
import { MapsPayloadBuilder } from "./lib/maps_payload";
import { PlayerDirectory } from "./lib/player_directory";

/** The engine runs INSIDE these mutations: construct the God from the
 *  stored ledger, run the deterministic command, persist the new
 *  ledger. No LLM anywhere near the numbers. */

/** Create (or re-adopt) a player + their city. The CODE arrives from
 *  the browser: keccak256(player, seed, passphrase) — the passphrase is
 *  never stored, the code is the capability. A duplicate code returns
 *  the existing player (that is "Login with code"). A NEW player in an
 *  existing world (same seed) starts their day 1 at the world's current
 *  day — the highest day anyone in that world has reached. */
export const ensurePlayer = mutation({
  args: { code: v.string(), playerName: v.string(), seed: v.number() },
  handler: async (ctx, { code, playerName, seed }) => {
    const queries = new CityQueries(ctx);
    const existing = await queries.playerByCode(code);
    if (existing) {
      const city = await queries.cityFor(existing._id);
      return {
        playerId: existing._id,
        existed: true,
        playerName: existing.playerName,
        seed: existing.seed,
        state: city?.state ?? null,
      };
    }
    const mutations = new CityMutations(ctx);
    const playerId = await mutations.insertPlayer(code, playerName, seed);
    const state = new God({ seed }).snapshot();
    await mutations.insertCity(playerId, state);
    await mutations.ensureWorld(seed);
    return { playerId, existed: false, playerName, seed, state };
  },
});

/** Player names for the login dialog's autocomplete — distinct names
 *  matching a prefix, newest first, capped. */
export const listPlayerNames = query({
  args: { prefix: v.string() },
  handler: async (ctx, { prefix }) => new PlayerDirectory(ctx).names(prefix),
});

/** Seeds (worlds) for the login dialog's autocomplete — distinct seeds
 *  whose decimal form matches the typed prefix. */
export const listSeeds = query({
  args: { prefix: v.string() },
  handler: async (ctx, { prefix }) => new PlayerDirectory(ctx).seeds(prefix),
});

/** Everything the login dialog needs to resolve a typed code. */
export const byCodeFull = query({
  args: { code: v.string() },
  handler: async (ctx, { code }) => {
    const player = await new CityQueries(ctx).playerByCode(code);
    if (!player) return null;
    return { playerId: player._id, playerName: player.playerName, seed: player.seed };
  },
});

/** The client downloads the patch heightmap: the SAME procedural
 *  function the client runs (lib/world/terrain.ts patchHeights) — 49×49
 *  per-vertex heights. Once the town is founded the ledger's pinned
 *  (originI, originJ) is used; before founding the town has no patch, so
 *  the caller passes its currently-highlighted claim origin. */
export const terrain = query({
  args: {
    playerId: v.id("players"),
    originI: v.optional(v.number()),
    originJ: v.optional(v.number()),
  },
  handler: async (ctx, { playerId, originI, originJ }) => {
    const city = await new CityQueries(ctx).cityFor(playerId);
    if (!city) return null;
    const state = city.state as EconomyState;
    const oi = state.founded ? state.originI : (originI ?? state.originI);
    const oj = state.founded ? state.originJ : (originJ ?? state.originJ);
    const god = new God({ ...state, originI: oi, originJ: oj });
    return {
      seed: state.seed,
      originI: oi,
      originJ: oj,
      heights: Array.from(god.patchVertexHeights()),
    };
  },
});

/** The live city ledger — every open browser subscribes. */
export const getCity = query({
  args: { playerId: v.id("players") },
  handler: async (ctx, { playerId }) => {
    const city = await new CityQueries(ctx).cityFor(playerId);
    return city ? { state: city.state as EconomyState, updatedAt: city.updatedAt } : null;
  },
});

/** The agent's maps: the God rebuilt from the ledger derives the
 *  per-vertex heightmap, the painted tile grid, occupancy and the
 *  building-id index — the very code the client's mirror runs, so the
 *  numbers agree square for square. */
export const maps = query({
  args: { playerId: v.id("players") },
  handler: async (ctx, { playerId }) => {
    const city = await new CityQueries(ctx).cityFor(playerId);
    if (!city) return null;
    return MapsPayloadBuilder.build(city.state as EconomyState);
  },
});

/** Look a pairing code up (the agent asks before binding). */
export const byCode = query({
  args: { code: v.string() },
  handler: async (ctx, { code }) => {
    const player = await new CityQueries(ctx).playerByCode(code);
    return player ? { playerId: player._id } : null;
  },
});

/** Bind an agent's sender address to a player (idempotent). */
export const bindSender = mutation({
  args: { sender: v.string(), playerId: v.id("players") },
  handler: async (ctx, { sender, playerId }) =>
    await new CityMutations(ctx).bindSender(sender, playerId),
});

/** Whose town is this sender's? Null when unbound. */
export const senderPlayer = query({
  args: { sender: v.string() },
  handler: async (ctx, { sender }) => {
    const row = await new CityQueries(ctx).senderPlayer(sender);
    return row ? { playerId: row.playerId } : null;
  },
});

/** One chat command through the God, authoritatively. */
export const command = mutation({
  args: { playerId: v.id("players"), text: v.string() },
  handler: async (ctx, { playerId, text }) => {
    const queries = new CityQueries(ctx);
    const city = await queries.cityFor(playerId);
    if (!city) {
      return {
        reply: "No city answers that pairing — say your pairing code again.",
        effects: {} as GodResult["effects"],
      };
    }
    const god = new God(city.state as Partial<EconomyState>);
    const result = god.handle(text);
    const state = god.snapshot();
    const mutations = new CityMutations(ctx);
    await mutations.patchCity(city._id, state);
    const player = await queries.playerById(playerId);
    if (player) await mutations.bumpWorld(player.seed, state.day);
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
  handler: async (ctx, { playerId, claimI, claimJ, i, j }) => {
    const queries = new CityQueries(ctx);
    const city = await queries.cityFor(playerId);
    if (!city) return { reply: "No city answers that pairing.", tilesChanged: false, placed: null };
    const god = new God(city.state as Partial<EconomyState>);
    const result = god.placeAt(claimI, claimJ, i, j);
    const state = god.snapshot();
    const mutations = new CityMutations(ctx);
    await mutations.patchCity(city._id, state);
    const player = await queries.playerById(playerId);
    if (player) await mutations.bumpWorld(player.seed, state.day);
    return {
      reply: result.reply,
      tilesChanged: result.effects.tilesChanged === true,
      placed: result.effects.placed ?? null,
    };
  },
});

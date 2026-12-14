import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

/**
 * SyndiNERD on Convex — the Artificial God and the Source of Truth live
 * here. One town per code; the Fetch.ai agent binds its ASI:One sender
 * address to a player through the code.
 *
 * Identity: the CODE is a keccak256 hash of (playerName, seed,
 * passphrase) computed in the browser — the passphrase is never stored
 * anywhere, the code is the capability. `seed` is the WORLD: many
 * players share one seed and therefore one terrain (derived, never
 * stored).
 *
 * The city row stores ONLY the small ledger (seed, credits, day,
 * buildings, plazas, flats, people, pending order). Terrain is never
 * stored — it is derived from the seed by the deterministic engine in
 * `src/lib/world/terrain.ts`, which runs identically in the browser and
 * inside these mutations.
 */
export default defineSchema({
  players: defineTable({
    /** keccak256(player, seed, passphrase) — the key to the town. */
    code: v.string(),
    /** The player's chosen name. */
    playerName: v.string(),
    /** The world (terrain seed) this town lives in. */
    seed: v.number(),
    createdAt: v.number(),
  })
    .index("by_code", ["code"])
    .index("by_playerName", ["playerName"])
    .index("by_seed", ["seed"]),

  cities: defineTable({
    playerId: v.id("players"),
    /** The God's full EconomyState (the authoritative ledger). */
    state: v.any(),
    updatedAt: v.number(),
  }).index("by_player", ["playerId"]),

  /** One row per world (seed). `day` is the highest day any player in
   *  this world has reached — a new joiner starts their day 1 there. */
  worlds: defineTable({
    seed: v.number(),
    day: v.number(),
  }).index("by_seed", ["seed"]),

  senders: defineTable({
    /** The agent's stable ASI:One sender address. */
    sender: v.string(),
    playerId: v.id("players"),
    boundAt: v.number(),
  }).index("by_sender", ["sender"]),
});

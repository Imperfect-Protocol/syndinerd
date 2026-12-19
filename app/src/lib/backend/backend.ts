/** The backend interface behind the game: the same surface for the
 *  authoritative Convex backend and the local in-browser fallback. */
import type { EconomyState, GodResult } from "@/lib/economy/god";

export interface Backend {
  mode: "local" | "convex";
  /** The code (keccak256 capability) this town answers to. */
  code: string | null;
  /** The player's chosen name (convex mode). */
  playerName: string | null;
  /** The world seed this town's terrain derives from. */
  seed: number | null;
  /** True once the backend can accept commands. */
  ready: boolean;
  /** The authoritative ledger. */
  state: EconomyState | null;
  send(text: string): Promise<{ reply: string; effects: GodResult["effects"] }>;
  place(claimI: number, claimJ: number, i: number, j: number): Promise<{
    reply: string;
    tilesChanged: boolean;
    placed?: GodResult["effects"]["placed"] | null;
  }>;
  /** The patch heightmap as the SERVER derives it (49×49 per-vertex).
   *  Before founding the caller passes its highlighted claim origin. */
  terrain(originI?: number, originJ?: number): Promise<PatchTerrain | null>;
}

export interface PatchTerrain {
  seed: number;
  originI: number;
  originJ: number;
  /** Row-major 48×48 field heights (metres). */
  heights: number[];
}

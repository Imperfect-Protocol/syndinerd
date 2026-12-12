// Server-authoritative Artificial God — the entry point for the Fetch.ai
// agent bridge. The deterministic economy (god.ts) is THE rulebook; this
// singleton just hosts one shared city on the server so an agent can act
// in the player's name and query the ledger.
//
// Phase 1 (this file): the browser still runs its own God instance for the
// player's chat; the agent talks to THIS instance via /api/god/*.
// Phase 2 (deployment): move the player's chat onto these routes too, so
// player and agent share one city.
//
// State lives in memory on the module's globalThis (survives between warm
// requests) and is mirrored to a JSON file when SYNDINERD_STATE_PATH is
// set. On Wasmer Edge (next-on-pages / edge runtime) memory is per-isolate
// and may reset — set SYNDINERD_STATE_PATH to a persistent volume path, or
// swap `loadPersisted`/`persist` for a KV store.

import { readFileSync, writeFileSync } from "node:fs";
import { God, type EconomyState } from "./god";

const g = globalThis as unknown as { __syndinerdGod?: God };

function loadPersisted(): Partial<EconomyState> | undefined {
  const path = process.env.SYNDINERD_STATE_PATH;
  if (!path) return undefined;
  try {
    const raw = readFileSync(path, "utf8");
    const parsed = JSON.parse(raw) as Partial<EconomyState>;
    // terrain is rebuilt from the seed; drop persisted tile arrays
    delete (parsed as Record<string, unknown>).concrete;
    return parsed;
  } catch {
    return undefined;
  }
}

function persist(state: EconomyState): void {
  const path = process.env.SYNDINERD_STATE_PATH;
  if (!path) return;
  try {
    // the terrain itself is seed-derived; only the ledger needs saving
    const { ...rest } = state;
    writeFileSync(path, JSON.stringify({ ...rest, concrete: state.concrete }), "utf8");
  } catch {
    // persistence is best-effort; the in-memory city keeps running
  }
}

export function serverGod(): God {
  if (!g.__syndinerdGod) g.__syndinerdGod = new God(loadPersisted());
  return g.__syndinerdGod;
}

export function persistGod(): void {
  persist(serverGod().state);
}

export function agentAuthorised(request: Request): boolean {
  const token = process.env.AGENT_TOKEN;
  if (!token) return true; // open bridge until a token is configured
  return request.headers.get("x-agent-token") === token;
}

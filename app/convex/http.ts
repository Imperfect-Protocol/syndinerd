import { httpRouter } from "convex/server";
import { httpAction } from "./_generated/server";
import { api } from "./_generated/api";

/**
 * The Fetch.ai agent's door into Convex.
 *
 * Identity is two-part: the agent's stable ASI:One sender address is the
 * identity, and the player's pairing Code is the capability. Two doors:
 * sender-bound (after /pair) for the conversational agent, and
 * code-direct (POST /agent, guarded by SYNDINERD_API_KEY) where the
 * Code itself is the login token.
 */

const corsHeaders: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
};

const json = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...corsHeaders },
  });

/** GET /pair?sender=...&code=AB12CD — bind a sender to a player. */
const pair = httpAction(async (ctx: any, req: any) => {
  const url = new URL(req.url);
  const sender = url.searchParams.get("sender") ?? "";
  const code = (url.searchParams.get("code") ?? "").toUpperCase().trim();
  if (!sender || !code) return json({ error: "sender and code are required" }, 400);
  const player = await ctx.runQuery(api.city.byCode, { code });
  if (!player) return json({ ok: false, error: "Unknown pairing code" }, 404);
  await ctx.runMutation(api.city.bindSender, { sender, playerId: player.playerId });
  return json({ ok: true, playerId: player.playerId });
});

/** POST /command { sender, text } — one command into the sender's town. */
const command = httpAction(async (ctx: any, req: any) => {
  const body = await req.json().catch(() => null) as { sender?: string; text?: string } | null;
  const sender = body?.sender ?? "";
  const text = (body?.text ?? "").slice(0, 500);
  if (!sender || !text) return json({ error: "sender and text are required" }, 400);
  const bound = await ctx.runQuery(api.city.senderPlayer, { sender });
  if (!bound) {
    return json({
      needPairing: true,
      reply: "I do not know whose town I am shaping. What is your SyndiNERD pairing code? (The six characters in the navbar of your city.)",
    });
  }
  const result = await ctx.runMutation(api.city.command, { playerId: bound.playerId, text });
  return json({ ok: true, reply: result.reply });
});

/** GET /state?sender=... — the agent can read the town's snapshot. */
const state = httpAction(async (ctx: any, req: any) => {
  const url = new URL(req.url);
  const sender = url.searchParams.get("sender") ?? "";
  if (!sender) return json({ error: "sender is required" }, 400);
  const bound = await ctx.runQuery(api.city.senderPlayer, { sender });
  if (!bound) return json({ needPairing: true });
  const city = await ctx.runQuery(api.city.getCity, { playerId: bound.playerId });
  return json({ ok: true, city });
});

// ------------------------------------------------------------------
// The code-direct door: POST /agent { code, command } with the shared
// SYNDINERD_API_KEY. The Code IS the login token — keccak256 of
// (player, seed, passphrase) — so no pairing dance is needed here.
// The API key keeps the door for our Fetch.ai agent and us only.

const corsHeadersWithAuth: Record<string, string> = {
  ...corsHeaders,
  "Access-Control-Allow-Headers": "Content-Type, Authorization, x-api-key",
};

/** Fail closed: no key configured ⇒ nobody gets in. */
function hasAgentKey(req: any): boolean {
  const expected = process.env.SYNDINERD_API_KEY;
  if (!expected) return false;
  const auth = (req.headers.get("authorization") ?? "") as string;
  const bearer = auth.startsWith("Bearer ") ? auth.slice(7).trim() : "";
  const alt = (req.headers.get("x-api-key") ?? "").trim();
  return bearer === expected || alt === expected;
}

/** POST /agent { code, command } — one chat command into the town the
 *  Code opens. Exactly the chat box, addressed by code. Agents can't
 *  click the map, so pending placements are auto-resolved deterministically. */
const agentCommand = httpAction(async (ctx: any, req: any) => {
  if (!hasAgentKey(req)) return json({ error: "unauthorized" }, 401);
  const body = await req.json().catch(() => null) as { code?: string; command?: string } | null;
  const code = (body?.code ?? "").trim().toLowerCase();
  const command = (body?.command ?? "").slice(0, 500).trim();
  if (!code || !command) return json({ error: "code and command are required" }, 400);
  const player = await ctx.runQuery(api.city.byCode, { code });
  if (!player) return json({ error: "unknown code" }, 404);
  const result = await ctx.runMutation(api.city.command, { playerId: player.playerId, text: command, autoPlace: true });
  return json({ ok: true, reply: result.reply, effects: result.effects, autoPlaced: result.autoPlaced === true });
});

/** GET /agent/state?code=0x… — the town's authoritative ledger. */
const agentState = httpAction(async (ctx: any, req: any) => {
  if (!hasAgentKey(req)) return json({ error: "unauthorized" }, 401);
  const url = new URL(req.url);
  const code = (url.searchParams.get("code") ?? "").trim().toLowerCase();
  if (!code) return json({ error: "code is required" }, 400);
  const player = await ctx.runQuery(api.city.byCode, { code });
  if (!player) return json({ error: "unknown code" }, 404);
  const city = await ctx.runQuery(api.city.getCity, { playerId: player.playerId });
  return json({ ok: true, city });
});

/** GET /agent/identity?code=0x… — who/where/day for the agent. */
const agentIdentity = httpAction(async (ctx: any, req: any) => {
  if (!hasAgentKey(req)) return json({ error: "unauthorized" }, 401);
  const url = new URL(req.url);
  const code = (url.searchParams.get("code") ?? "").trim().toLowerCase();
  if (!code) return json({ error: "code is required" }, 400);
  const player = await ctx.runQuery(api.city.byCodeFull, { code });
  if (!player) return json({ error: "unknown code" }, 404);
  const city = await ctx.runQuery(api.city.getCity, { playerId: player.playerId });
  const state = city?.state as any;
  const buildings = Array.isArray(state?.buildings) ? state.buildings : [];
  const people = Array.isArray(state?.people) ? state.people : [];
  const population = people.length;
  // employed = people with a job slot; fall back to building people counts not stored directly here
  const employed = people.filter((p: any) => p && p.job != null).length;
  return json({
    ok: true,
    code,
    playerName: player.playerName,
    seed: player.seed,
    day: state?.day ?? 1,
    originI: state?.originI ?? 0,
    originJ: state?.originJ ?? 0,
    founded: state?.founded === true,
    credits: state?.credits ?? 0,
    population,
    employed,
  });
});

const http = (httpRouter as any)();
http.route({ path: "/pair", method: "GET", handler: pair });
http.route({ path: "/command", method: "POST", handler: command });
http.route({ path: "/state", method: "GET", handler: state });
http.route({ path: "/agent", method: "POST", handler: agentCommand });
http.route({ path: "/agent/state", method: "GET", handler: agentState });
http.route({ path: "/agent/identity", method: "GET", handler: agentIdentity });
http.route({
  path: "/command",
  method: "OPTIONS",
  handler: httpAction(async () => new Response(null, { status: 204, headers: corsHeaders })),
});
http.route({
  path: "/agent",
  method: "OPTIONS",
  handler: httpAction(async () => new Response(null, { status: 204, headers: corsHeadersWithAuth })),
});
http.route({
  path: "/agent/state",
  method: "OPTIONS",
  handler: httpAction(async () => new Response(null, { status: 204, headers: corsHeadersWithAuth })),
});
http.route({
  path: "/agent/identity",
  method: "OPTIONS",
  handler: httpAction(async () => new Response(null, { status: 204, headers: corsHeadersWithAuth })),
});
export default http;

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

/** The /agent* error envelope: { ok: false, error, message }. The `error`
 *  string is the stable code the Fetch agent matches; `message` explains. */
const fail = (error: string, message: string, status: number): Response =>
  json({ ok: false, error, message }, status);

/** GET /pair?sender=...&code=AB12CD — bind a sender to a player. */
const pair = httpAction(async (ctx, req) => {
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
const command = httpAction(async (ctx, req) => {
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
const state = httpAction(async (ctx, req) => {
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
function hasAgentKey(req: Request): boolean {
  const expected = process.env.SYNDINERD_API_KEY;
  if (!expected) return false;
  const auth = req.headers.get("authorization") ?? "";
  const bearer = auth.startsWith("Bearer ") ? auth.slice(7).trim() : "";
  const alt = (req.headers.get("x-api-key") ?? "").trim();
  return bearer === expected || alt === expected;
}

/** POST /agent { code, command } — one chat command into the town the
 *  Code opens. Exactly the chat box, addressed by code. The agent picks
 *  its own coordinates (`build <kind> at <x> <y>`, read from /agent/maps);
 *  a coords-less build stays pending for the player to click. */
const agentCommand = httpAction(async (ctx, req) => {
  if (!hasAgentKey(req)) return fail("unauthorized", "Missing or invalid API key (Authorization: Bearer or x-api-key).", 401);
  const body = await req.json().catch(() => null) as { code?: string; command?: string } | null;
  const code = (body?.code ?? "").trim().toLowerCase();
  const command = (body?.command ?? "").slice(0, 500).trim();
  if (!code || !command) return fail("code and command are required", "Send JSON { code, command }.", 400);
  const player = await ctx.runQuery(api.city.byCode, { code });
  if (!player) return fail("unknown code", "No town answers that code.", 404);
  const result = await ctx.runMutation(api.city.command, { playerId: player.playerId, text: command });
  return json({ ok: true, reply: result.reply, effects: result.effects });
});

/** GET /agent/maps?code=0x… — the server-produced maps the agent reasons
 *  over: the per-vertex heightmap, the painted tile grid, building
 *  occupancy and the building-id index, all derived from the same God
 *  the client mirrors, so the numbers and the God's verdicts agree. */
const agentMaps = httpAction(async (ctx, req) => {
  if (!hasAgentKey(req)) return fail("unauthorized", "Missing or invalid API key (Authorization: Bearer or x-api-key).", 401);
  const url = new URL(req.url);
  const code = (url.searchParams.get("code") ?? "").trim().toLowerCase();
  if (!code) return fail("code is required", "Pass ?code=0x… in the query string.", 400);
  const player = await ctx.runQuery(api.city.byCode, { code });
  if (!player) return fail("unknown code", "No town answers that code.", 404);
  const maps = await ctx.runQuery(api.city.maps, { playerId: player.playerId });
  if (!maps) return fail("unknown code", "No town ledger answers that code.", 404);
  return json({
    ok: true,
    code,
    seed: maps.seed,
    originI: maps.originI,
    originJ: maps.originJ,
    founded: maps.founded,
    day: maps.day,
    serverheightmap: { width: 49, height: 49, format: "float32-row-major", values: maps.heightmap },
    roadsmap: { width: 48, height: 48, format: "u8-row-major", values: maps.tiles },
    buildingsmap: { width: 48, height: 48, format: "u8-row-major", values: maps.buildings },
    indexmap: { width: 48, height: 48, format: "i16-row-major", values: maps.index },
    buildingsById: maps.buildingsById,
    labels: maps.labels,
  });
});

/** GET /agent/state?code=0x… — the town's authoritative ledger. */
const agentState = httpAction(async (ctx, req) => {
  if (!hasAgentKey(req)) return fail("unauthorized", "Missing or invalid API key (Authorization: Bearer or x-api-key).", 401);
  const url = new URL(req.url);
  const code = (url.searchParams.get("code") ?? "").trim().toLowerCase();
  if (!code) return fail("code is required", "Pass ?code=0x… in the query string.", 400);
  const player = await ctx.runQuery(api.city.byCode, { code });
  if (!player) return fail("unknown code", "No town answers that code.", 404);
  const city = await ctx.runQuery(api.city.getCity, { playerId: player.playerId });
  return json({ ok: true, city });
});

/** GET /agent/identity?code=0x… — who/where/day for the agent. */
const agentIdentity = httpAction(async (ctx, req) => {
  if (!hasAgentKey(req)) return fail("unauthorized", "Missing or invalid API key (Authorization: Bearer or x-api-key).", 401);
  const url = new URL(req.url);
  const code = (url.searchParams.get("code") ?? "").trim().toLowerCase();
  if (!code) return fail("code is required", "Pass ?code=0x… in the query string.", 400);
  const player = await ctx.runQuery(api.city.byCodeFull, { code });
  if (!player) return fail("unknown code", "No town answers that code.", 404);
  const city = await ctx.runQuery(api.city.getCity, { playerId: player.playerId });
  const state = city?.state;
  const people = Array.isArray(state?.people) ? state.people : [];
  const population = people.length;
  // employed = people with a job slot; fall back to building people counts not stored directly here
  const employed = people.filter((p) => p && p.job != null).length;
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

const http = httpRouter();
http.route({ path: "/pair", method: "GET", handler: pair });
http.route({ path: "/command", method: "POST", handler: command });
http.route({ path: "/state", method: "GET", handler: state });
http.route({ path: "/agent", method: "POST", handler: agentCommand });
http.route({ path: "/agent/state", method: "GET", handler: agentState });
http.route({ path: "/agent/identity", method: "GET", handler: agentIdentity });
http.route({ path: "/agent/maps", method: "GET", handler: agentMaps });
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
http.route({
  path: "/agent/maps",
  method: "OPTIONS",
  handler: httpAction(async () => new Response(null, { status: 204, headers: corsHeadersWithAuth })),
});
export default http;

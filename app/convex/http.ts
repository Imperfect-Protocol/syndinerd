import { httpRouter } from "convex/server";
import { httpAction } from "./_generated/server";
import { api } from "./_generated/api";

/**
 * The Fetch.ai agent's door into Convex.
 *
 * Identity is two-part: the agent's stable ASI:One sender address is the
 * identity, and the player's 6-character pairing code is the capability
 * that binds it. Flow: an unbound sender asks, the player says their
 * code, the agent calls /pair once — from then on every /command from
 * that sender lands in that player's town.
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

const http = (httpRouter as any)();
http.route({ path: "/pair", method: "GET", handler: pair });
http.route({ path: "/command", method: "POST", handler: command });
http.route({ path: "/state", method: "GET", handler: state });
http.route({
  path: "/command",
  method: "OPTIONS",
  handler: httpAction(async () => new Response(null, { status: 204, headers: corsHeaders })),
});
export default http;

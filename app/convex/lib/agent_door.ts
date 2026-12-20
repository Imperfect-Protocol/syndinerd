import { api } from "../_generated/api";
import type { ActionCtx } from "../_generated/server";
import type { EconomyState } from "../../src/lib/economy/god";
import type { MapsPayloadBuilder } from "./maps_payload";
import { AgentAuthenticator, AgentRequestReader, HttpResponseFactory } from "./http_support";

type MapsPayload = ReturnType<typeof MapsPayloadBuilder.build>;

type JsonResponse = Response;

/** The Fetch.ai agent's HTTP doors: sender-bound compatibility routes and
 *  the shared-key code-direct /agent* routes. */
export class AgentDoor {
  async pair(ctx: ActionCtx, req: Request): Promise<Response> {
    const sender = AgentRequestReader.queryParam(req, "sender");
    const code = AgentRequestReader.queryParam(req, "code").toUpperCase().trim();
    if (!sender || !code) return HttpResponseFactory.json({ error: "sender and code are required" }, 400);
    const player = await ctx.runQuery(api.city.byCode, { code });
    if (!player) return HttpResponseFactory.json({ ok: false, error: "Unknown pairing code" }, 404);
    await ctx.runMutation(api.city.bindSender, { sender, playerId: player.playerId });
    return HttpResponseFactory.json({ ok: true, playerId: player.playerId });
  }

  async command(ctx: ActionCtx, req: Request): Promise<Response> {
    const body = await AgentRequestReader.jsonBody<{ sender?: string; text?: string }>(req);
    const sender = body?.sender ?? "";
    const text = (body?.text ?? "").slice(0, 500);
    if (!sender || !text) return HttpResponseFactory.json({ error: "sender and text are required" }, 400);
    const bound = await ctx.runQuery(api.city.senderPlayer, { sender });
    if (!bound) return this.pairingPrompt();
    const result = await ctx.runMutation(api.city.command, { playerId: bound.playerId, text });
    return HttpResponseFactory.json({ ok: true, reply: result.reply });
  }

  async state(ctx: ActionCtx, req: Request): Promise<Response> {
    const sender = AgentRequestReader.queryParam(req, "sender");
    if (!sender) return HttpResponseFactory.json({ error: "sender is required" }, 400);
    const bound = await ctx.runQuery(api.city.senderPlayer, { sender });
    if (!bound) return HttpResponseFactory.json({ needPairing: true });
    const city = await ctx.runQuery(api.city.getCity, { playerId: bound.playerId });
    return HttpResponseFactory.json({ ok: true, city });
  }

  async agentCommand(ctx: ActionCtx, req: Request): Promise<Response> {
    const denied = this.denyAgent(req);
    if (denied) return denied;
    const body = await AgentRequestReader.jsonBody<{ code?: string; command?: string }>(req);
    const code = AgentRequestReader.normalizedCode(body?.code);
    const command = (body?.command ?? "").slice(0, 500).trim();
    if (!code || !command) {
      return HttpResponseFactory.fail("code and command are required", "Send JSON { code, command }.", 400);
    }
    const player = await ctx.runQuery(api.city.byCode, { code });
    if (!player) return HttpResponseFactory.fail("unknown code", "No town answers that code.", 404);
    const result = await ctx.runMutation(api.city.command, { playerId: player.playerId, text: command });
    return HttpResponseFactory.json({ ok: true, reply: result.reply, effects: result.effects });
  }

  async agentMaps(ctx: ActionCtx, req: Request): Promise<Response> {
    const denied = this.denyAgent(req);
    if (denied) return denied;
    const codeResult = this.agentCode(req);
    if (codeResult instanceof Response) return codeResult;
    const player = await ctx.runQuery(api.city.byCode, { code: codeResult });
    if (!player) return HttpResponseFactory.fail("unknown code", "No town answers that code.", 404);
    const maps = await ctx.runQuery(api.city.maps, { playerId: player.playerId });
    if (!maps) return HttpResponseFactory.fail("unknown code", "No town ledger answers that code.", 404);
    return HttpResponseFactory.json(this.mapsPayload(codeResult, maps));
  }

  async agentState(ctx: ActionCtx, req: Request): Promise<Response> {
    const denied = this.denyAgent(req);
    if (denied) return denied;
    const codeResult = this.agentCode(req);
    if (codeResult instanceof Response) return codeResult;
    const player = await ctx.runQuery(api.city.byCode, { code: codeResult });
    if (!player) return HttpResponseFactory.fail("unknown code", "No town answers that code.", 404);
    const city = await ctx.runQuery(api.city.getCity, { playerId: player.playerId });
    return HttpResponseFactory.json({ ok: true, city });
  }

  async agentIdentity(ctx: ActionCtx, req: Request): Promise<Response> {
    const denied = this.denyAgent(req);
    if (denied) return denied;
    const codeResult = this.agentCode(req);
    if (codeResult instanceof Response) return codeResult;
    const player = await ctx.runQuery(api.city.byCodeFull, { code: codeResult });
    if (!player) return HttpResponseFactory.fail("unknown code", "No town answers that code.", 404);
    const city = await ctx.runQuery(api.city.getCity, { playerId: player.playerId });
    return HttpResponseFactory.json(this.identityPayload(codeResult, player, city));
  }

  private pairingPrompt(): Response {
    return HttpResponseFactory.json({
      needPairing: true,
      reply: "I do not know whose town I am shaping. What is your SyndiNERD pairing code? (The six characters in the navbar of your city.)",
    });
  }

  private denyAgent(req: Request): Response | null {
    if (AgentAuthenticator.isAuthorized(req)) return null;
    return HttpResponseFactory.fail(
      "unauthorized",
      "Missing or invalid API key (Authorization: Bearer or x-api-key).",
      401
    );
  }

  private agentCode(req: Request): string | Response {
    const code = AgentRequestReader.normalizedCode(AgentRequestReader.queryParam(req, "code"));
    if (!code) return HttpResponseFactory.fail("code is required", "Pass ?code=0x… in the query string.", 400);
    return code;
  }

  private mapsPayload(code: string, maps: MapsPayload) {
    return {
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
    };
  }

  private identityPayload(
    code: string,
    player: { playerName: string; seed: number },
    city: { state: EconomyState } | null
  ) {
    const state = city?.state;
    const people = Array.isArray(state?.people) ? state.people : [];
    return {
      ok: true,
      code,
      playerName: player.playerName,
      seed: player.seed,
      day: state?.day ?? 1,
      originI: state?.originI ?? 0,
      originJ: state?.originJ ?? 0,
      founded: state?.founded === true,
      credits: state?.credits ?? 0,
      population: people.length,
      employed: people.filter((p) => p.job != null).length,
    };
  }
}

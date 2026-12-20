import { httpRouter } from "convex/server";
import { httpAction } from "./_generated/server";
import { AgentDoor } from "./lib/agent_door";
import { HttpResponseFactory, corsHeaders, corsHeadersWithAuth } from "./lib/http_support";

/**
 * The Fetch.ai agent's door into Convex.
 *
 * Identity is two-part: the agent's stable ASI:One sender address is the
 * identity, and the player's pairing Code is the capability. Two doors:
 * sender-bound (after /pair) for the conversational agent, and
 * code-direct (POST /agent, guarded by SYNDINERD_API_KEY) where the
 * Code itself is the login token.
 */

const door = new AgentDoor();

const pair = httpAction((ctx, req) => door.pair(ctx, req));
const command = httpAction((ctx, req) => door.command(ctx, req));
const state = httpAction((ctx, req) => door.state(ctx, req));
const agentCommand = httpAction((ctx, req) => door.agentCommand(ctx, req));
const agentMaps = httpAction((ctx, req) => door.agentMaps(ctx, req));
const agentState = httpAction((ctx, req) => door.agentState(ctx, req));
const agentIdentity = httpAction((ctx, req) => door.agentIdentity(ctx, req));

const preflight = (headers: Record<string, string>) =>
  httpAction(async () => HttpResponseFactory.preflight(headers));

const http = httpRouter();
http.route({ path: "/pair", method: "GET", handler: pair });
http.route({ path: "/command", method: "POST", handler: command });
http.route({ path: "/state", method: "GET", handler: state });
http.route({ path: "/agent", method: "POST", handler: agentCommand });
http.route({ path: "/agent/state", method: "GET", handler: agentState });
http.route({ path: "/agent/identity", method: "GET", handler: agentIdentity });
http.route({ path: "/agent/maps", method: "GET", handler: agentMaps });
http.route({ path: "/command", method: "OPTIONS", handler: preflight(corsHeaders) });
http.route({ path: "/agent", method: "OPTIONS", handler: preflight(corsHeadersWithAuth) });
http.route({ path: "/agent/state", method: "OPTIONS", handler: preflight(corsHeadersWithAuth) });
http.route({ path: "/agent/identity", method: "OPTIONS", handler: preflight(corsHeadersWithAuth) });
http.route({ path: "/agent/maps", method: "OPTIONS", handler: preflight(corsHeadersWithAuth) });
export default http;

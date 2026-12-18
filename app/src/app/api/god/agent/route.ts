// POST /api/god/agent — the bridge the Fetch.ai agent talks to.
//
// Body: { "text": "build a house" }
// The text goes straight into the deterministic God's command parser.
// Nothing is auto-placed: `build <kind>` without coordinates leaves a
// pending placement the player clicks on the map; the agent states its
// own spot with `build <kind> at <x> <y>`. The response carries the God's
// reply, the effects, and the economy snapshot.
//
// Natural-language phrasing is the AGENT's job (it is an LLM): it should
// phrase commands the God understands — `build town hall …`, `build house`,
// `build a random town`, `how much for a market?`, `advance day`,
// `status`. Nebius re-voicing stays in /api/god (the player's chat).
//
// Auth: set AGENT_TOKEN in the deployment env and send it as the
// `x-agent-token` header; without the env var the bridge is open.

import { NextResponse } from "next/server";
import { agentAuthorised, persistGod, serverGod } from "@/lib/economy/god-server";

export const dynamic = "force-dynamic";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, x-agent-token",
};

export async function POST(request: Request) {
  if (!agentAuthorised(request)) {
    return NextResponse.json({ error: "unauthorised" }, { status: 401, headers: CORS });
  }
  let text = "";
  try {
    const body = (await request.json()) as { text?: unknown };
    text = typeof body.text === "string" ? body.text : "";
  } catch {
    // fall through to the empty-text reply
  }
  if (!text.trim()) {
    return NextResponse.json(
      { error: "send { \"text\": \"<command>\" }" },
      { status: 400, headers: CORS }
    );
  }

  const god = serverGod();
  const final = god.handle(text);
  persistGod();
  const snap = god.snapshot();

  return NextResponse.json(
    {
      reply: final.reply,
      effects: final.effects,
      snapshot: {
        credits: snap.credits,
        day: snap.day,
        founded: snap.founded,
        population: snap.population,
        fish: snap.fish,
        buildings: snap.buildings.map((b) => ({ ...b })),
        pending: snap.pending,
      },
    },
    { headers: CORS }
  );
}

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS });
}

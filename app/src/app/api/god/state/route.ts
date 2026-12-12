// GET /api/god/state — the agent's window into the city: the full economy
// snapshot plus the claim's terrain (seed, origin, tiles, heights) so a
// client can render the exact same world the God keeps.
//
// CORS is open so the Fetch.ai agent (any origin) can query it. Protect
// writes with AGENT_TOKEN; reads are public by design (it's a city ledger).

import { NextResponse } from "next/server";
import { serverGod } from "@/lib/economy/god-server";

export const dynamic = "force-dynamic";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
};

export async function GET() {
  const god = serverGod();
  const snap = god.snapshot();
  const t = god.terrain;
  return NextResponse.json(
    {
      snapshot: {
        ...snap,
        concrete: [...snap.concrete],
        plazas: [...snap.plazas],
        flats: snap.flats.map((f) => ({ ...f })),
      },
      terrain: {
        seed: t.seed,
        size: t.size,
        originI: t.originI,
        originJ: t.originJ,
        tiles: Array.from(t.tiles),
        heights: Array.from(t.heights),
      },
    },
    { headers: CORS }
  );
}

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS });
}

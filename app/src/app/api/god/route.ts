// Voice of the Artificial God. The deterministic fact is computed in the client
// (credits, placement, ledger are never decided here); this route only re-phrases
// the fact through Nebius Token Factory when keys are configured. Fails soft.

import { NextRequest, NextResponse } from "next/server";

interface VoiceRequest {
  message?: string;
  fact?: string;
  history?: Array<{ role: "user" | "assistant"; content: string }>;
}

const SYSTEM_PROMPT = [
  "You are the Artificial God of SyndiNERD, an isometric city simulation.",
  "A deterministic ledger tool has already decided the player's fate (costs, credits, buildings).",
  "You will receive that decision as FACT. Re-voice it in the God's persona: ancient, precise, slightly wry, fond of commerce.",
  "RULES: Keep every number, building name and day exactly as given. Never invent new costs, buildings, or promises.",
  "Keep under 90 words. Plain text; you may keep **bold** and `code` markers.",
].join(" ");

export async function POST(request: NextRequest) {
  let body: VoiceRequest;
  try {
    body = (await request.json()) as VoiceRequest;
  } catch {
    return NextResponse.json({ text: "", model: "unparseable-request" }, { status: 400 });
  }

  const fact = (body.fact ?? "").trim();
  const message = (body.message ?? "").trim();
  if (!fact) return NextResponse.json({ text: "", model: "no-fact" }, { status: 400 });

  const apiKey = process.env.NEBIUS_API_KEY?.trim();
  const modelId = (process.env.NEBIUS_MODEL_ID ?? process.env.NEBIUS_MODEL ?? "").trim();
  if (!apiKey || !modelId) {
    return NextResponse.json({ text: fact, model: "deterministic-god (set NEBIUS_API_KEY + NEBIUS_MODEL_ID for the LLM voice)" });
  }
  const baseUrl = (process.env.NEBIUS_BASE_URL ?? "https://api.tokenfactory.nebius.com/v1").replace(/\/$/, "");

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8_000);
  try {
    const response = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      signal: controller.signal,
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: modelId,
        temperature: 0.4,
        max_tokens: 220,
        messages: [
          { role: "system", content: SYSTEM_PROMPT },
          ...(body.history ?? []),
          { role: "user", content: `Player says: ${message || "(silent gesture)"}\n\nFACT to re-voice:\n${fact}` },
        ],
      }),
    });
    if (!response.ok) throw new Error(`Nebius HTTP ${response.status}`);
    const data = (await response.json()) as { choices?: Array<{ message?: { content?: string } }> };
    const text = data.choices?.[0]?.message?.content?.trim();
    return NextResponse.json({ text: text || fact, model: modelId });
  } catch {
    // The deterministic reply already stands client-side; never block the game.
    return NextResponse.json({ text: fact, model: "deterministic-god (LLM voice unavailable)" });
  } finally {
    clearTimeout(timeout);
  }
}

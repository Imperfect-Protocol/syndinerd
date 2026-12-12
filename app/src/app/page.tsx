"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import CityView from "@/components/city-view";
import type { CityViewHandle } from "@/components/city-view";
import Navbar from "@/components/navbar";
import ChatConsole, { ChatMessage } from "@/components/chat-console";
import { EconomyState, God, STARTING_CREDITS } from "@/lib/economy/god";

const WELCOME: ChatMessage = {
  role: "god",
  text:
    `I am the Artificial God of an endless coast. The land runs on forever — drag to wander, scroll to zoom; the bright 48×48 plot is wherever you are looking.\n\n` +
    `Founding a city costs **1,000 credits** of your **${STARTING_CREDITS.toLocaleString("en-US")}**. ` +
    `Say \`build a city\` and point at the ground: hover to preview the footprint, then click to found it. ` +
    `Every work rises the same way — \`build a house\` and click the map, or name an exact spot: \`build a house at 5,5\` (1,1 is the plot's north-east corner; the first number counts west from the east edge, the second south from the north edge). ` +
    `Raise houses, docks, boats and markets — and advance the days until the city turns a profit. ` +
    `Impatient? Say \`build a random city\`. Ask \`what can I build?\` for the full catalogue.`,
};

export default function Page() {
  const godRef = useRef<God | null>(null);
  if (!godRef.current) godRef.current = new God();
  const god = godRef.current;

  const [snapshot, setSnapshot] = useState<EconomyState>(() => godRef.current!.snapshot());
  const [messages, setMessages] = useState<ChatMessage[]>([WELCOME]);
  const [open, setOpen] = useState(true);
  const [busy, setBusy] = useState(false);
  const [tilesVersion, setTilesVersion] = useState(0);
  const cityRef = useRef<CityViewHandle | null>(null);

  // ?demo=1 — pre-found a small city so the world starts populated (judge shortcut).
  useEffect(() => {
    if (!new URLSearchParams(window.location.search).has("demo")) return;
    for (const line of ["build a random city", "advance day"]) god.handle(line);
    setSnapshot(god.snapshot());
    setTilesVersion((v) => v + 1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const send = useCallback(
    (text: string) => {
      if (busy) return;
      setBusy(true);
      cityRef.current?.cancelPlacement();
      setMessages((prev) => [...prev, { role: "player", text }]);

      // 1. Deterministic ledger: the fact, computed locally. The LLM never touches credits.
      const result = god.handle(text);
      setSnapshot(god.snapshot());
      if (result.effects.tilesChanged) setTilesVersion((v) => v + 1);
      if (result.effects.select) {
        cityRef.current?.beginPlacement(result.effects.select.kind, result.effects.select.rot);
      }

      const localMessage: ChatMessage = { role: "god", text: result.reply };
      setMessages((prev) => [...prev, localMessage]);

      // 2. Voice: let the Nebius-backed route re-phrase the fact in the God's voice.
      fetch("/api/god", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: text,
          fact: result.reply,
          history: messages.slice(-4).map((m) => ({ role: m.role === "god" ? "assistant" : "user", content: m.text })),
        }),
      })
        .then((res) => (res.ok ? res.json() : null))
        .then((data: { text?: string; model?: string } | null) => {
          if (data?.text && data.text !== result.reply) {
            setMessages((prev) => {
              const next = [...prev];
              next[next.length - 1] = { role: "god", text: data.text!, model: data.model };
              return next;
            });
          }
        })
        .catch(() => {
          /* deterministic reply already stands */
        })
        .finally(() => setBusy(false));
    },
    [busy, god, messages]
  );

  const placeCity = useCallback(
    (globalI: number, globalJ: number, claimI: number, claimJ: number) => {
      const result = god.placeAt(claimI, claimJ, globalI - claimI, globalJ - claimJ);
      setSnapshot(god.snapshot());
      if (result.effects.tilesChanged) setTilesVersion((v) => v + 1);
      setMessages((prev) => [...prev, { role: "god", text: result.reply }]);
    },
    [god]
  );

  const population = useMemo(
    () => (snapshot.founded ? 4 : 0) + snapshot.buildings.filter((b) => b.kind === "house").length * 4,
    [snapshot]
  );

  const suggestions = snapshot.founded
    ? ["build house", "how much for a market?", "advance day", "status"]
    : ["build a city", "build a random city", "what can I build?"];

  return (
    <main>
      <CityView
        ref={cityRef}
        terrain={god.terrain}
        founded={snapshot.founded}
        buildings={snapshot.buildings}
        flats={snapshot.flats}
        tilesVersion={tilesVersion}
        onPlace={placeCity}
      />
      <Navbar
        credits={snapshot.credits}
        day={snapshot.day}
        population={population}
        onCentre={() => cityRef.current?.centre()}
      />
      <ChatConsole
        messages={messages}
        open={open}
        busy={busy}
        onToggle={() => setOpen((o) => !o)}
        onSend={send}
        suggestions={suggestions}
      />
    </main>
  );
}

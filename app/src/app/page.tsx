"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import CityView from "@/components/city-view";
import type { CityViewHandle } from "@/components/city-view";
import Navbar from "@/components/navbar";
import ChatConsole, { ChatMessage } from "@/components/chat-console";
import { EconomyState, God, STARTING_CREDITS } from "@/lib/economy/god";

const SUGGESTIONS = [
  "build a random city",
  "how much for a market?",
  "advance day",
  "status",
];

const WELCOME: ChatMessage = {
  role: "god",
  text:
    `I am the Artificial God of this coast. A wild 48×48 land lies below — grass, gravel, sand, and the eastern sea.\n\n` +
    `Founding a city costs **1,000 credits** of your **${STARTING_CREDITS.toLocaleString("en-US")}**. ` +
    `Say \`build a city at the east coast\`, then raise houses, docks, boats and markets — and advance the days until the city turns a profit. ` +
    `Impatient? Say \`build a random city\` and I raise one of everything. ` +
    `Ask \`what can I build?\` for the full catalogue.`,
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
    const script = [
      "build a city at the east coast", "build",
      "build house", "build",
      "build dock", "build",
      "build market", "build",
      "advance day",
    ];
    for (const line of script) god.handle(line);
    setSnapshot(god.snapshot());
    setTilesVersion((v) => v + 1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const send = useCallback(
    (text: string) => {
      if (busy) return;
      setBusy(true);
      setMessages((prev) => [...prev, { role: "player", text }]);

      // 1. Deterministic ledger: the fact, computed locally. The LLM never touches credits.
      const result = god.handle(text);
      setSnapshot(god.snapshot());
      if (result.effects.tilesChanged) setTilesVersion((v) => v + 1);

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

  const population = useMemo(
    () => (snapshot.founded ? 4 : 0) + snapshot.buildings.filter((b) => b.kind === "house").length * 4,
    [snapshot]
  );

  return (
    <main>
      <CityView
        ref={cityRef}
        terrain={god.terrain}
        buildings={snapshot.buildings}
        tilesVersion={tilesVersion}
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
        suggestions={SUGGESTIONS.filter((s) =>
          snapshot.founded ? s !== SUGGESTIONS[0] : ["build a city at the east coast", "how much for a market?", "what can I build?"].includes(s)
        )}
      />
    </main>
  );
}

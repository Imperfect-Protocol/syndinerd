"use client";

import { useEffect, useRef, useState } from "react";
import { renderRich } from "@/lib/rich-text";

export interface ChatMessage {
  role: "god" | "player";
  text: string;
  model?: string;
}

interface Props {
  messages: ChatMessage[];
  open: boolean;
  busy: boolean;
  onToggle: () => void;
  onSend: (text: string) => void;
  suggestions: string[];
}

export default function ChatConsole({ messages, open, busy, onToggle, onSend, suggestions }: Props) {
  const [draft, setDraft] = useState("");
  const scrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages, open]);

  const submit = () => {
    const text = draft.trim();
    if (!text || busy) return;
    setDraft("");
    onSend(text);
  };

  return (
    <div className="chat-dock">
      <button
        type="button"
        className={open ? "console-handle" : "console-handle folded"}
        onClick={onToggle}
        aria-expanded={open}
        title={open ? "Fold the console" : "Open the console"}
      >
        <span className="grip" />
      </button>
      <div ref={scrollRef} className={open ? "console" : "console folded"} aria-hidden={!open}>
        <div className="console-head">
          <div>
            <span className="who">Artificial God</span>
            <span className="sub">quotes · builds · keeps the ledger</span>
          </div>
          <button className="fold-btn" onClick={onToggle}>
            {open ? "Fold ▾" : "Open ▴"}
          </button>
        </div>
        <div className="messages">
          {messages.map((m, i) => (
            <div key={i} className={`msg ${m.role}`}>
              {renderRich(m.text)}
              {m.model && (
                <span className="meta">voice: {m.model}</span>
              )}
            </div>
          ))}
        </div>
        {open && (
          <div className="chips">
            {suggestions.map((s) => (
              <button key={s} className="chip" onClick={() => onSend(s)}>
                {s}
              </button>
            ))}
          </div>
        )}
      </div>
      <form
        className="chatbar"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder={messages.some((m) => m.role === "player")
            ? "Speak to the Artificial God…"
            : "Say: build a city at the east coast"}
          aria-label="Message the Artificial God"
        />
        <button type="submit" disabled={busy || !draft.trim()}>
          Send
        </button>
      </form>
    </div>
  );
}

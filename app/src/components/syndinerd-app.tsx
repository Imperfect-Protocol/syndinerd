"use client";

import { useCallback, useEffect, useState } from "react";
import { Game, WELCOME } from "@/components/game";
import type { ChatMessage } from "@/components/chat-console";
import LoginDialog, { type GameEntry } from "@/components/login-dialog";
import { ConvexUrlResolver, UrlCodeLoading, isValidCode, readUrlCode } from "@/components/url-entry";
import { useLocalBackend } from "@/lib/backend/local-backend";
import { useConvexBackend } from "@/lib/backend/convex-backend";
import { loadRecentCodes, makeCode, rememberCode } from "@/lib/identity";
import { slugGreeting } from "@/lib/slug-entry";

/** The God and the Source of Truth live in Convex when a deployment is
 *  configured; otherwise the deterministic engine runs in the browser. */
export default function SyndinerdApp({ initialEntry, initialGreetingCode }: {
  initialEntry?: GameEntry;
  initialGreetingCode?: string;
}) {
  const convexUrl = process.env.NEXT_PUBLIC_CONVEX_URL;
  const initialMessages = initialGreetingCode ? [WELCOME, slugGreeting(initialGreetingCode)] : undefined;
  if (convexUrl) return <ConvexGame initialEntry={initialEntry ?? null} initialMessages={initialMessages} />;
  return <LocalGame initialEntry={initialEntry ?? null} initialMessages={initialMessages} />;
}

function LocalGame({ initialEntry, initialMessages }: {
  initialEntry: GameEntry | null;
  initialMessages?: ChatMessage[];
}) {
  const [entry, setEntry] = useState<GameEntry | null>(initialEntry);
  if (entry) return <LocalSession key={entry.code} entry={entry} initialMessages={initialMessages} />;
  return <LocalEntryGate onEnter={setEntry} />;
}

function LocalSession({ entry, initialMessages }: {
  entry: GameEntry;
  initialMessages?: ChatMessage[];
}) {
  const backend = useLocalBackend(entry);
  return <Game backend={backend} initialMessages={initialMessages} />;
}

function LocalEntryGate({ onEnter }: { onEnter: (entry: GameEntry) => void }) {
  const [urlState, setUrlState] = useState<
    | { status: "checking" }
    | { status: "none" }
    | { status: "error"; code: string; error: string }
  >({ status: "checking" });
  const isDemo = typeof window !== "undefined" && new URLSearchParams(window.location.search).has("demo");

  useEffect(() => {
    if (isDemo) {
      const playerName = "demo";
      const seed = Math.floor(Math.random() * 0x7fffffff) | 1;
      const code = makeCode(playerName, seed, "demo");
      rememberCode({ code, playerName, seed });
      onEnter({ code, playerName, seed });
      return;
    }
    const raw = readUrlCode();
    if (!raw) {
      setUrlState({ status: "none" });
      return;
    }
    const code = raw.trim().toLowerCase();
    if (!isValidCode(code)) {
      setUrlState({ status: "error", code, error: "That code link is not valid. Check it, or sign in below." });
      return;
    }
    const recent = loadRecentCodes().find((entry) => entry.code === code);
    if (recent) {
      rememberCode({ code, playerName: recent.playerName, seed: recent.seed });
      onEnter({ code, playerName: recent.playerName, seed: recent.seed });
      return;
    }
    setUrlState({
      status: "error",
      code,
      error: "No town answers that code locally. Check it, or create a new game below.",
    });
  }, [isDemo, onEnter]);

  if (urlState.status === "checking") return <UrlCodeLoading />;
  if (urlState.status === "error") {
    return <LoginDialog onEnter={onEnter} initialCode={urlState.code} initialError={urlState.error} />;
  }
  return <LoginDialog onEnter={onEnter} />;
}

function ConvexGame({ initialEntry, initialMessages }: {
  initialEntry?: GameEntry | null;
  initialMessages?: ChatMessage[];
}) {
  const [entry, setEntry] = useState<GameEntry | null>(initialEntry ?? null);
  const backend = useConvexBackend(entry);
  const [urlState, setUrlState] = useState<
    | { status: "checking" }
    | { status: "none" }
    | { status: "loading"; code: string }
    | { status: "error"; code: string; error: string }
  >(initialEntry ? { status: "none" } : { status: "checking" });

  // ?demo=1 — judges skip the front door: a throwaway identity is minted
  // client-side (deterministic engine, random seed) and the town is
  // pre-founded server-side.
  const isDemo = typeof window !== "undefined" && new URLSearchParams(window.location.search).has("demo");
  useEffect(() => {
    if (!isDemo || entry) return;
    const playerName = "demo";
    const seed = Math.floor(Math.random() * 0x7fffffff) | 1;
    const code = makeCode(playerName, seed, "demo");
    rememberCode({ code, playerName, seed });
    setEntry({ code, playerName, seed });
  }, [isDemo, entry]);

  useEffect(() => {
    if (entry) return;
    if (initialEntry) {
      setUrlState({ status: "none" });
      return;
    }
    if (isDemo) {
      setUrlState({ status: "none" });
      return;
    }
    const raw = readUrlCode();
    if (!raw) {
      setUrlState({ status: "none" });
      return;
    }
    const code = raw.trim().toLowerCase();
    if (!isValidCode(code)) {
      setUrlState({ status: "error", code, error: "That code link is not valid. Check it, or sign in below." });
      return;
    }
    setUrlState({ status: "loading", code });
  }, [entry, isDemo, initialEntry]);

  const onResolved = useCallback((e: GameEntry) => {
    rememberCode(e);
    setEntry(e);
  }, []);

  const onResolveError = useCallback((code: string, error: string) => {
    setUrlState({ status: "error", code, error });
  }, []);

  if (entry) return <Game backend={backend} initialMessages={initialMessages} />;

  if (urlState.status === "checking") return <UrlCodeLoading />;
  if (urlState.status === "loading") {
    return <ConvexUrlResolver code={urlState.code} onResolved={onResolved} onError={onResolveError} />;
  }
  if (urlState.status === "error") {
    return <LoginDialog onEnter={(e) => { rememberCode(e); setEntry(e); }} initialCode={urlState.code} initialError={urlState.error} />;
  }
  return <LoginDialog onEnter={(e) => { rememberCode(e); setEntry(e); }} />;
}

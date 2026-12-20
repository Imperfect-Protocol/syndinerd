"use client";

import { useEffect, useRef, useState } from "react";
import { useParams } from "next/navigation";
import SyndinerdApp from "@/components/syndinerd-app";
import { makeCode, rememberCode } from "@/lib/identity";
import type { GameEntry } from "@/components/login-dialog";
import { parsePlayerSlug, randomPassphrase, randomSeed } from "@/lib/slug-entry";

export default function PlayerSlugPage() {
  const params = useParams<{ player?: string | string[] }>();
  const raw = Array.isArray(params?.player) ? params.player[0] : params?.player;
  const playerName = parsePlayerSlug(raw ?? "");

  // Invalid/empty slug falls back to the normal entry flow.
  if (!playerName) return <SyndinerdApp />;
  return <SlugEntry playerName={playerName} />;
}

function SlugEntry({ playerName }: { playerName: string }) {
  const [entry, setEntry] = useState<GameEntry | null>(null);
  const created = useRef(false);

  useEffect(() => {
    if (created.current) return;
    created.current = true;
    const seed = randomSeed();
    const passphrase = randomPassphrase();
    const code = makeCode(playerName, seed, passphrase);
    const nextEntry: GameEntry = { code, playerName, seed };
    rememberCode(nextEntry); // passphrase never stored
    setEntry(nextEntry);
  }, [playerName]);

  if (!entry) {
    return (
      <main style={{ minHeight: "100vh", display: "grid", placeItems: "center", background: "#0d1117", color: "#c9d1d9", fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace" }}>
        <div style={{ opacity: 0.85, letterSpacing: 0.4 }}>Opening town…</div>
      </main>
    );
  }

  return <SyndinerdApp initialEntry={entry} initialGreetingCode={entry.code} />;
}

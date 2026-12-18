"use client";

import { useEffect, useRef } from "react";
import { useConvex } from "convex/react";
import { api } from "../../convex/_generated/api";
import type { GameEntry } from "@/components/login-dialog";

/** The `?code=` URL entry helpers: read the code, validate its shape,
 *  show the loading screen, and resolve it against Convex before entering. */

export function readUrlCode(): string | null {
  if (typeof window === "undefined") return null;
  return new URLSearchParams(window.location.search).get("code");
}

export function isValidCode(code: string): boolean {
  return /^0x[0-9a-f]{16}$/.test(code);
}

export function UrlCodeLoading() {
  return (
    <main style={{ minHeight: "100vh", display: "grid", placeItems: "center", background: "#0d1117", color: "#c9d1d9", fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace" }}>
      <div style={{ opacity: 0.85, letterSpacing: 0.4 }}>Opening town…</div>
    </main>
  );
}

/** Resolves ?code= against Convex, then enters. Mounted only in Convex mode. */
export function ConvexUrlResolver({
  code,
  onResolved,
  onError,
}: {
  code: string;
  onResolved: (entry: GameEntry) => void;
  onError: (code: string, error: string) => void;
}) {
  const convex = useConvex();
  const done = useRef(false);
  useEffect(() => {
    if (done.current) return;
    done.current = true;
    void (async () => {
      try {
        const r = await convex.query(api.city.byCodeFull, { code });
        if (!r) {
          onError(code, "No town answers that code. Check the link, or sign in below.");
          return;
        }
        onResolved({ code, playerName: r.playerName, seed: r.seed });
      } catch {
        onError(code, "The ledger is out of reach — try again, or sign in below.");
      }
    })();
  }, [code, convex, onResolved, onError]);
  return <UrlCodeLoading />;
}

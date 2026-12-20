"use client";

import { useCallback, useRef, useState } from "react";
import { God } from "@/lib/economy/god";
import type { EconomyState } from "@/lib/economy/god";
import { patchHeights } from "@/lib/world/terrain";
import type { GameEntry } from "@/components/login-dialog";
import type { Backend } from "./backend";

/**
 * LOCAL (fallback): no NEXT_PUBLIC_CONVEX_URL — the God runs in the
 * browser exactly as before. Fully playable offline.
 */
export function useLocalBackend(entry?: GameEntry | null): Backend {
  const godRef = useRef<God | null>(null);
  if (!godRef.current) godRef.current = new God(entry ? { seed: entry.seed } : undefined);
  const [state, setState] = useState<EconomyState | null>(() => godRef.current!.snapshot());

  const send = useCallback(async (text: string) => {
    const god = godRef.current!;
    const result = god.handle(text);
    setState(god.snapshot());
    return { reply: result.reply, effects: result.effects };
  }, []);

  const place = useCallback(async (claimI: number, claimJ: number, i: number, j: number) => {
    const god = godRef.current!;
    const result = god.placeAt(claimI, claimJ, i, j);
    setState(god.snapshot());
    return {
      reply: result.reply,
      tilesChanged: result.effects.tilesChanged === true,
      placed: result.effects.placed ?? null,
    };
  }, []);

  const terrain = useCallback(async (originI?: number, originJ?: number) => {
    const god = godRef.current!;
    const s = god.state;
    const oi = s.founded ? s.originI : (originI ?? s.originI);
    const oj = s.founded ? s.originJ : (originJ ?? s.originJ);
    const heights = s.founded
      ? god.patchVertexHeights() // the live vertex law, placements included
      : patchHeights(s.seed, oi, oj); // nothing placed yet: pure field
    return {
      seed: s.seed,
      originI: oi,
      originJ: oj,
      heights: Array.from(heights),
    };
  }, []);
  return {
    mode: "local",
    code: entry?.code ?? null,
    playerName: entry?.playerName ?? null,
    seed: entry?.seed ?? null,
    ready: true,
    state,
    send,
    place,
    terrain,
  };
}

"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import { God } from "@/lib/economy/god";
import type { EconomyState, GodResult } from "@/lib/economy/god";
import type { GameEntry } from "@/components/login-dialog";

/**
 * The two backends behind one game.
 *
 * CONVEX (authoritative): the God runs inside Convex mutations — the
 * browser keeps only a deterministic mirror of the last ledger for
 * previews and hover balloons. Commands, placements, the daily tick:
 * all decided server-side. The Fetch.ai agent drives the very same
 * mutations through convex/http.ts, so agent and player share one town
 * live.
 *
 * LOCAL (fallback): no NEXT_PUBLIC_CONVEX_URL — the God runs in the
 * browser exactly as before. Fully playable offline.
 */

export interface Backend {
  mode: "local" | "convex";
  /** The code (keccak256 capability) this town answers to. */
  code: string | null;
  /** The player's chosen name (convex mode). */
  playerName: string | null;
  /** The world seed this town's terrain derives from. */
  seed: number | null;
  /** True once the backend can accept commands. */
  ready: boolean;
  /** The authoritative ledger. */
  state: EconomyState | null;
  send(text: string): Promise<{ reply: string; effects: GodResult["effects"] }>;
  place(claimI: number, claimJ: number, i: number, j: number): Promise<{ reply: string; tilesChanged: boolean }>;
}

// ---------------------------------------------------------------- local

export function useLocalBackend(): Backend {
  const godRef = useRef<God | null>(null);
  if (!godRef.current) godRef.current = new God();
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
    return { reply: result.reply, tilesChanged: result.effects.tilesChanged === true };
  }, []);

  return { mode: "local", code: null, playerName: null, seed: null, ready: true, state, send, place };
}

// --------------------------------------------------------------- convex

export function useConvexBackend(entry: GameEntry | null): Backend {
  const ensure = useMutation(api.city.ensurePlayer);
  const sendCmd = useMutation(api.city.command);
  const placeCmd = useMutation(api.city.place);
  const [player, setPlayer] = useState<{ id: string; code: string; playerName: string; seed: number } | null>(null);
  const ensuredCode = useRef<string | null>(null);

  // Adopt or create the player for the chosen code — the code IS the
  // capability: the same code always lands in the same town.
  useEffect(() => {
    if (!entry || ensuredCode.current === entry.code) return;
    ensuredCode.current = entry.code;
    setPlayer(null);
    void ensure({ code: entry.code, playerName: entry.playerName, seed: entry.seed })
      .then((r) => {
        // The server's values are authoritative (a duplicate code adopts
        // the existing row's name and seed).
        setPlayer({ id: r.playerId, code: entry.code, playerName: r.playerName, seed: r.seed });
      })
      .catch(() => { ensuredCode.current = null; });
  }, [entry, ensure]);

  const city = useQuery(
    api.city.getCity,
    player ? { playerId: player.id as never } : "skip"
  );

  const send = useCallback(async (text: string) => {
    if (!player) return { reply: "Still opening your town…", effects: {} as GodResult["effects"] };
    return await sendCmd({ playerId: player.id as never, text });
  }, [player, sendCmd]);

  const place = useCallback(async (claimI: number, claimJ: number, i: number, j: number) => {
    if (!player) return { reply: "Still opening your town…", tilesChanged: false };
    return await placeCmd({ playerId: player.id as never, claimI, claimJ, i, j });
  }, [player, placeCmd]);

  return {
    mode: "convex",
    code: player?.code ?? null,
    playerName: player?.playerName ?? null,
    seed: player?.seed ?? null,
    ready: player !== null && city !== undefined,
    state: (city?.state as EconomyState | undefined) ?? null,
    send,
    place,
  };
}

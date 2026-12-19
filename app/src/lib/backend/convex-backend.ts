"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useConvex, useMutation, useQuery } from "convex/react";
import { api } from "../../../convex/_generated/api";
import type { EconomyState, GodResult } from "@/lib/economy/god";
import type { GameEntry } from "@/components/login-dialog";
import type { Backend, PatchTerrain } from "./backend";

/**
 * CONVEX (authoritative): the God runs inside Convex mutations — the
 * browser keeps only a deterministic mirror of the last ledger for
 * previews and hover balloons. Commands, placements, the daily tick:
 * all decided server-side. The Fetch.ai agent drives the very same
 * mutations through convex/http.ts, so agent and player share one town
 * live.
 */
export function useConvexBackend(entry: GameEntry | null): Backend {
  const convex = useConvex();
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
    if (!player) return { reply: "Still opening your town…", tilesChanged: false, placed: null };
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
    terrain: async (originI?: number, originJ?: number) => {
      if (!player) return null;
      return (await convex.query(api.city.terrain, {
        playerId: player.id as never,
        originI,
        originJ,
      })) as PatchTerrain | null;
    },
  };
}

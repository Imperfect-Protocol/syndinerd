"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import CityView from "@/components/city-view";
import type { CityViewHandle } from "@/components/city-view";
import Navbar from "@/components/navbar";
import ChatConsole, { ChatMessage } from "@/components/chat-console";
import { ASSETS, EconomyState, EconomySnapshot, FISH_PRICE, God, STARTING_CREDITS, BuildingKind } from "@/lib/economy/god";
import { rotatedFootprint } from "@/render/templates";
import { DEBUG_MAPS } from "@/render/world-view";

/** Hover validation + claim preview for a placement session: the
 *  footprint shows green where it fits and red where it does not (water
 *  for boats, overlaps and too-close plazas/roads included), and the
 *  tiles the concrete plaza + road strip would take show in dark
 *  green. With auto facing, the preview picks the same road-facing rot
 *  the click placement will. */
function placementPreview(god: God, kind: BuildingKind, rotRequest: number, autoFacing: boolean) {
  return (tiles: Array<[number, number]>) => {
    const [gi, gj] = tiles[0];
    const oI = god.terrain.originI;
    const oJ = god.terrain.originJ;
    const i = gi - oI;
    const j = gj - oJ;
    const rot = autoFacing ? god.facingFor(kind, i, j, rotRequest) : rotRequest;
    const res = god.previewPlacement(kind, rot, i, j);
    const [rw, rh] = rotatedFootprint(kind, rot);
    const footprint: Array<[number, number]> = [];
    for (let y = 0; y < rh; y++) {
      for (let x = 0; x < rw; x++) footprint.push([gi + x, gj + y]);
    }
    const globalise = (ts: Array<[number, number]>) =>
      ts.map(([x, y]) => [x + oI, y + oJ] as [number, number]);
    return { ok: res.ok, aux: [...globalise(res.plaza), ...globalise(res.road)], tiles: footprint };
  };
}

const WELCOME: ChatMessage = {  role: "god",
  text:
    `I am the Artificial God of an endless coast. The land runs on forever — drag to wander, scroll to zoom; the bright 48×48 plot is wherever you are looking.\n\n` +
    `Raising the Town Hall costs **1,000 credits** of your **${STARTING_CREDITS.toLocaleString("en-US")}**. ` +
    `Say \`build town hall\` and point at the ground: hover to preview the footprint, then click to found it. ` +
    `Every work rises the same way — \`build a house\` and click the map, or name an exact spot: \`build a house at 5,5\` (1,1 is the plot's north-east corner; the first number counts west from the east edge, the second south from the north edge). ` +
    `Buildings face the nearest road, and the preview shows the plaza and road they will claim. ` +
    `Raise houses, docks, boats, markets and car parks — and advance the days until the town turns a profit. ` +
    `The economy in one line: every settler buys a fish a day for ${FISH_PRICE} credits, and a supplied market sells up to ${ASSETS.market.sells} a day. ` +
    `Impatient? Say \`build a random town\`. Ask \`what can I build?\` for the full catalogue.`,
};

export default function Page() {
  const godRef = useRef<God | null>(null);
  if (!godRef.current) godRef.current = new God();
  const god = godRef.current;

  const [snapshot, setSnapshot] = useState<EconomySnapshot>(() => godRef.current!.snapshot());
  const [messages, setMessages] = useState<ChatMessage[]>([WELCOME]);
  const [open, setOpen] = useState(true);
  const [busy, setBusy] = useState(false);
  const [tilesVersion, setTilesVersion] = useState(0);
  const cityRef = useRef<CityViewHandle | null>(null);

  // ?demo=1 — pre-found a small city so the world starts populated (judge shortcut).
  useEffect(() => {
    if (!new URLSearchParams(window.location.search).has("demo")) return;
    for (const line of ["build a random town", "advance day"]) god.handle(line);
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

      // /show <map> — debug terrain overlays, handled entirely in the
      // renderer (never touches the economy or the LLM voice). Bare /show
      // lists the maps; any other name gets a generated colour map.
      const show = text.match(/^\/show(?:\s+(\S+))?\s*$/i);
      if (show) {
        const name = (show[1] ?? "").toLowerCase();
        if (!name) {
          setMessages((prev) => [...prev, { role: "god", text:
            `Maps to show: ${Object.keys(DEBUG_MAPS).join(", ")} — or any other name for a generated colour map. Say \`/show composite\` for normal rendering.` }]);
        } else {
          const known = Object.keys(DEBUG_MAPS).includes(name);
          cityRef.current?.setDebugMap(name);
          setMessages((prev) => [...prev, { role: "god", text:
            known
              ? `The ground now shows the ${name} debug map. Say \`/show composite\` to return to normal.`
              : `No built-in map named "${name}" — showing a generated colour map for it. Say \`/show composite\` to return to normal.` }]);
        }
        setBusy(false);
        return;
      }

      // 1. Deterministic ledger: the fact, computed locally. The LLM never touches credits.
      const result = god.handle(text);
      setSnapshot(god.snapshot());
      if (result.effects.tilesChanged) setTilesVersion((v) => v + 1);
      if (result.effects.select) {
        // the economy-side preview (plaza/road claim, per-building rules)
        // only makes sense once the town exists — founding keeps the
        // renderer's own check because the claim still follows the camera
        const preview = god.state.founded
          ? placementPreview(
              god,
              result.effects.select.kind,
              result.effects.select.rot,
              result.effects.select.autoFacing === true
            )
          : undefined;
        cityRef.current?.beginPlacement(result.effects.select.kind, result.effects.select.rot, preview);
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

  const population = snapshot.population;
  const employed = snapshot.employed;

  const suggestions = snapshot.founded
    ? ["build house", "how much for a market?", "advance day", "status"]
    : ["build town hall", "build a random town", "what can I build?"];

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
        inspect={(objectId) => god.inspectById(objectId)}
      />
      <Navbar
        credits={snapshot.credits}
        day={snapshot.day}
        population={population}
        employed={employed}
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

"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import CityView from "@/components/city-view";
import type { CityViewHandle } from "@/components/city-view";
import Navbar from "@/components/navbar";
import CompassRose from "@/components/compass-rose";
import SettingsPanel from "@/components/settings-panel";
import ChatConsole, { ChatMessage } from "@/components/chat-console";
import type { GraphicsSettingsState } from "@/components/city-view";
import { ASSETS, EconomyState, FISH_PRICE, God, STARTING_CREDITS, BuildingKind } from "@/lib/economy/god";
import { rotatedFootprint } from "@/buildings/registry";
import { patchHeights } from "@/lib/world/terrain";
import type { Backend } from "@/lib/backend/backend";
import { parseUiCommand, runUiCommand } from "@/lib/commands/ui-commands";

/** Hover validation + claim preview for a placement session: the
 *  footprint shows green where it fits and red where it does not (water
 *  for boats, overlaps and too-close plazas/roads included), and the
 *  tiles the concrete plaza + road strip would take show in dark
 *  green. With auto facing, the preview picks the same road-facing rot
 *  the click placement will. Runs against the local MIRROR God —
 *  deterministic, no server round-trip per hover. */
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

function sameGraphicsSettings(a: GraphicsSettingsState, b: GraphicsSettingsState): boolean {
  if (a.kernelEnabled !== b.kernelEnabled || a.kernelSize !== b.kernelSize
    || a.lightResEnabled !== b.lightResEnabled || a.lightResDivisor !== b.lightResDivisor
    || a.animationEnabled !== b.animationEnabled || a.animationRate !== b.animationRate
    || a.shadow !== b.shadow || a.light !== b.light || a.fps !== b.fps
    || a.features.length !== b.features.length) return false;
  for (let i = 0; i < a.features.length; i++) {
    if (a.features[i].key !== b.features[i].key
      || a.features[i].label !== b.features[i].label
      || a.features[i].on !== b.features[i].on) return false;
  }
  return true;
}

export const WELCOME: ChatMessage = {  role: "god",
  text:
    `I am the Artificial God of an endless coast. The land runs on forever — drag to wander, hold Ctrl and drag to rotate/tilt, scroll to zoom; the bright 48×48 plot is wherever you are looking.\n\n` +
    `Raising the Town Hall costs **1,000 credits** of your **${STARTING_CREDITS.toLocaleString("en-US")}**. ` +
    `Say \`build town hall\` and point at the ground: hover to preview the footprint, then click to found it. ` +
    `Every work rises the same way — \`build a house\` and click the map, or name an exact spot: \`build a house at 5,5\` (1,1 is the plot's north-east corner; the first number counts west from the east edge, the second south from the north edge). ` +
    `Buildings face the nearest road, and the preview shows the plaza and road they will claim. ` +
    `Raise houses, docks, boats, markets and car parks — and advance the days until the town turns a profit. ` +
    `The economy in one line: every settler buys a fish a day for ${FISH_PRICE} credits, and a supplied market sells up to ${ASSETS.market.sells} a day. ` +
    `Impatient? Say \`build a random town\`. Ask \`what can I build?\` for the full catalogue.`,
};

export function Game({ backend, initialMessages }: { backend: Backend; initialMessages?: ChatMessage[] }) {  // The mirror God: rebuilt synchronously from the authoritative ledger
  // whenever it changes — previews and hover balloons run against it,
  // deterministically, with zero server round-trips.
  const mirror = useRef<{ state: EconomyState | null; god: God }>({ state: null, god: new God() });
  if (backend.state && backend.state !== mirror.current.state) {
    mirror.current = { state: backend.state, god: new God(backend.state as Partial<EconomyState>) };
  }
  const god = mirror.current.god;

  const [messages, setMessages] = useState<ChatMessage[]>(() => initialMessages ?? [WELCOME]);
  const [open, setOpen] = useState(true);
  // null = not in map-pick mode; otherwise remembers whether chat was open before pick.
  const chatWasOpenBeforePick = useRef<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const [tilesVersion, setTilesVersion] = useState(0);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [graphicsSettings, setGraphicsSettings] = useState<GraphicsSettingsState>({
    features: [],
    kernelEnabled: true, kernelSize: 3,
    lightResEnabled: true, lightResDivisor: 2,
    animationEnabled: true, animationRate: 25,
    shadow: 76, light: 64, fps: 0,
  });
  const cityRef = useRef<CityViewHandle | null>(null);
  const updateGraphics = useCallback((s: GraphicsSettingsState | undefined) => {
    if (!s) return;
    setGraphicsSettings((prev) => (sameGraphicsSettings(prev, s) ? prev : s));
  }, []);
  const didDemo = useRef(false);
  const isDemo = typeof window !== "undefined" && new URLSearchParams(window.location.search).has("demo");

  const cancelPick = useCallback((announce = false) => {
    if (chatWasOpenBeforePick.current === null && !cityRef.current?.isPlacing()) return false;
    cityRef.current?.cancelPlacement();
    if (chatWasOpenBeforePick.current === true) setOpen(true);
    chatWasOpenBeforePick.current = null;
    if (announce) setMessages((prev) => [...prev, { role: "god", text: "Placement cancelled." }]);
    return true;
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      const t = e.target as HTMLElement | null;
      const tag = t?.tagName?.toLowerCase();
      if (tag === "input" || tag === "textarea" || t?.isContentEditable) return;
      cancelPick(true);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [cancelPick]);

  // Keep the settings checkboxes in sync while the panel is open (the
  // chat /enable and /disable commands share the same toggles).
  useEffect(() => {
    if (!settingsOpen) return;
    const tick = () => updateGraphics(cityRef.current?.graphicsSettings());
    tick();
    const id = window.setInterval(tick, 200);
    return () => window.clearInterval(id);
  }, [settingsOpen, updateGraphics]);

  const toggleFeature = useCallback((key: string, on: boolean) => {
    cityRef.current?.setFeature(key, on);
    updateGraphics(cityRef.current?.graphicsSettings());
  }, [updateGraphics]);

  const setKernelSmoothing = useCallback((enabled: boolean, size: 1 | 3 | 5) => {
    cityRef.current?.setKernelSmoothing(enabled, size);
    updateGraphics(cityRef.current?.graphicsSettings());
  }, [updateGraphics]);

  const setLightResolution = useCallback((enabled: boolean, divisor: 1 | 2 | 4) => {
    cityRef.current?.setLightResolution(enabled, divisor);
    updateGraphics(cityRef.current?.graphicsSettings());
  }, [updateGraphics]);

  const setAnimation = useCallback((enabled: boolean, rate: number) => {
    cityRef.current?.setAnimation(enabled, rate);
    updateGraphics(cityRef.current?.graphicsSettings());
  }, [updateGraphics]);

  const setShadow = useCallback((value: number) => {
    cityRef.current?.setShadow(value);
    updateGraphics(cityRef.current?.graphicsSettings());
  }, [updateGraphics]);

  const setLightPower = useCallback((percent: number) => {
    cityRef.current?.setLightPower(percent);
    updateGraphics(cityRef.current?.graphicsSettings());
  }, [updateGraphics]);

  const send = useCallback(
    async (text: string) => {
      if (busyRef.current) return;
      const ui = parseUiCommand(text);
      if (ui?.kind === "cancel") {
        cancelPick(true);
        return;
      }
      busyRef.current = true;
      setBusy(true);
      if (chatWasOpenBeforePick.current !== null) {
        if (chatWasOpenBeforePick.current) setOpen(true);
        chatWasOpenBeforePick.current = null;
      }
      cityRef.current?.cancelPlacement();
      setMessages((prev) => [...prev, { role: "player", text }]);

      // /show, /enable|/disable, centre, goto — client-side UI commands
      // against the renderer and mirror (never touch the economy or the
      // LLM voice).
      if (ui) {
        const replies = runUiCommand(ui, {
          city: cityRef.current,
          god: mirror.current.god,
          terrain: (oi, oj) => backend.terrain(oi, oj),
        });
        setMessages((prev) => [...prev, ...replies.map((reply) => ({ role: "god" as const, text: reply }))]);
        busyRef.current = false;
        setBusy(false);
        return;
      }

      try {
        // 1. Deterministic ledger: the fact — local God or a Convex
        //    mutation; the LLM never touches credits either way.
        const result = await backend.send(text);
        if (result.effects.tilesChanged) setTilesVersion((v) => v + 1);
        const picking = !!result.effects.select;
        if (picking) {
          if (chatWasOpenBeforePick.current === null) chatWasOpenBeforePick.current = open;
          setOpen(false);
          const preview = mirror.current.god.state.founded
            ? placementPreview(
                mirror.current.god,
                result.effects.select!.kind,
                result.effects.select!.rot,
                result.effects.select!.autoFacing === true
              )
            : undefined;
          cityRef.current?.beginPlacement(result.effects.select!.kind, result.effects.select!.rot, preview);
        }
        setMessages((prev) => [...prev, { role: "god", text: result.reply }]);

        // 2. Voice: let the Nebius-backed route re-phrase the fact in the God's voice.
        fetch("/api/god", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ message: text, fact: result.reply }),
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
          .catch(() => { /* deterministic reply already stands */ })
          .finally(() => { busyRef.current = false; setBusy(false); });
      } catch (err) {
        setMessages((prev) => [...prev, { role: "god", text: `The ledger falters — ${err instanceof Error ? err.message : String(err)}. Try again.` }]);
        busyRef.current = false;
        setBusy(false);
      }
    },
    [backend, cancelPick]
  );

  const placeCity = useCallback(
    async (globalI: number, globalJ: number, claimI: number, claimJ: number) => {
      const wasOpenBeforePick = chatWasOpenBeforePick.current;
      chatWasOpenBeforePick.current = null;
      if (wasOpenBeforePick === true) setOpen(true);
      const result = await backend.place(claimI, claimJ, globalI - claimI, globalJ - claimJ);
      if (result.tilesChanged) setTilesVersion((v) => v + 1);
      setMessages((prev) => [...prev, { role: "god", text: result.reply }]);
    },
    [backend]
  );

  // ?demo=1 — pre-found a small town so the world starts populated (judge shortcut).
  useEffect(() => {
    if (!isDemo || !backend.ready || didDemo.current) return;
    didDemo.current = true;
    void (async () => {
      await send("build a random town");
      await send("advance day");
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [backend.ready]);

  // Stable across unrelated UI re-renders (settings poll, chat, FPS);
  // only a new mirror God or tile edit produces fresh arrays.
  const snapshot = useMemo(() => god.snapshot(), [god, tilesVersion]);
  const population = snapshot.population;
  const employed = snapshot.employed;

  // Celebrate newly added buildings regardless of which backend placed
  // them (works even if a deployed server omits `placed` from the reply).
  const seenBuildings = useRef<Set<number> | null>(null);
  const buildingsInitialised = useRef(false);
  useEffect(() => {
    if (!backend.state) return;
    const ids = snapshot.buildings.map((b) => b.id);
    if (!buildingsInitialised.current) {
      buildingsInitialised.current = true;
      seenBuildings.current = new Set(ids);
      return;
    }
    const seen = seenBuildings.current ?? new Set<number>();
    for (const b of snapshot.buildings) {
      if (seen.has(b.id)) continue;
      seen.add(b.id);
      cityRef.current?.celebratePlacement(b, ASSETS[b.kind].cost);
    }
    seenBuildings.current = seen;
  }, [snapshot, backend.state]);

  // The heightmap views stay live: whenever the ledger changes (a
  // placement accepted, a founding pinned the patch) and a heightmap is
  // showing, it re-syncs — client map from the fresh mirror, server map
  // re-downloaded from Convex.
  useEffect(() => {
    const map = cityRef.current?.getDebugMap();
    if (map === "clientheightmap") {
      cityRef.current?.setPatchHeights(mirror.current.god.patchVertexHeights());
    } else if (map === "serverheightmap") {
      const [oi, oj] = cityRef.current?.claimOrigin() ?? [0, 0];
      void backend.terrain(oi, oj).then((t) => {
        if (t) cityRef.current?.setPatchHeights(t.heights);
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [snapshot, tilesVersion]);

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
        playerName={backend.playerName}
        seed={backend.seed}
        code={backend.code}
        onAdvanceDay={() => { void send("advance day"); }}
        busy={busy}
        onCentre={() => cityRef.current?.centre()}
        getFocus={() => cityRef.current?.focus() ?? [0, 0]}
        settingsOpen={settingsOpen}
        onToggleSettings={() => setSettingsOpen((open) => !open)}
      />
      <SettingsPanel
        open={settingsOpen}
        settings={graphicsSettings}
        onToggle={toggleFeature}
        onKernel={setKernelSmoothing}
        onLightRes={setLightResolution}
        onAnimation={setAnimation}
        onShadow={setShadow}
        onLightPower={setLightPower}
      />
      <CompassRose
        getYaw={() => cityRef.current?.getViewYaw() ?? -Math.PI / 4}
        getElevation={() => cityRef.current?.getViewElevation() ?? 1.0}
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

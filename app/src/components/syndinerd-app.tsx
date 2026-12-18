"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import CityView from "@/components/city-view";
import type { CityViewHandle } from "@/components/city-view";
import Navbar from "@/components/navbar";
import ChatConsole, { ChatMessage } from "@/components/chat-console";
import { ASSETS, EconomyState, FISH_PRICE, God, STARTING_CREDITS, BuildingKind } from "@/lib/economy/god";
import { rotatedFootprint } from "@/buildings/registry";
import { DEBUG_MAPS } from "@/render/world-view";
import { patchHeights } from "@/lib/world/terrain";
import { useLocalBackend, useConvexBackend, type Backend } from "@/lib/backend";
import LoginDialog, { type GameEntry } from "@/components/login-dialog";
import { makeCode, rememberCode } from "@/lib/identity";
import { useConvex } from "convex/react";
import { api } from "../../convex/_generated/api";
import { slugGreeting } from "@/lib/slug-entry";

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

function parsePlayerSlug(slug: string): string | null {
  let decoded = slug;
  try { decoded = decodeURIComponent(slug); } catch { /* keep raw */ }
  const name = decoded
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .split(" ")
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
  return name || null;
}

function randomSeed(): number {
  const buf = new Uint32Array(1);
  crypto.getRandomValues(buf);
  // Avoid 0; keep within signed 31-bit for safety with numeric inputs.
  return (buf[0] & 0x7fffffff) || 1;
}

function randomPassphrase(): string {
  const buf = new Uint32Array(4);
  crypto.getRandomValues(buf);
  return Array.from(buf, (n) => n.toString(16).padStart(8, "0")).join("");
}

function Game({ backend, initialMessages }: { backend: Backend; initialMessages?: ChatMessage[] }) {  // The mirror God: rebuilt synchronously from the authoritative ledger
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
  const cityRef = useRef<CityViewHandle | null>(null);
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

  const send = useCallback(
    async (text: string) => {
      if (busyRef.current) return;
      const textTrimmed = text.trim();
      if (/^(cancel|esc|escape)$/i.test(textTrimmed)) {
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

      // /show <map> — debug terrain overlays, handled entirely in the
      // renderer (never touches the economy or the LLM voice).
      const show = text.match(/^\/show(?:\s+(\S+))?\s*$/i);
      if (show) {
        const name = (show[1] ?? "").toLowerCase();
        if (!name) {
          setMessages((prev) => [...prev, { role: "god", text:
            `Maps to show: ${Object.keys(DEBUG_MAPS).join(", ")} — or any other name for a generated colour map. Say \`/show composite\` for normal rendering.` }]);
        } else if (name === "caps") {
          setMessages((prev) => [...prev, { role: "god", text:
            `Feature toggles — \`/enable\` and \`/disable\` switch them live:\n\n${cityRef.current?.featureCaps() ?? "the GPU world is not ready yet"}` }]);
        } else {
          const known = Object.keys(DEBUG_MAPS).includes(name);
          cityRef.current?.setDebugMap(name);
          if (name === "serverheightmap") {
            // the server's terrainHeightMap: the SAME patchHeights law
            // evaluated on Convex, for the highlighted patch (before
            // founding) or the town's pinned patch (after)
            const [oi, oj] = cityRef.current?.claimOrigin() ?? [0, 0];
            void backend.terrain(oi, oj).then((t) => {
              if (t) cityRef.current?.setPatchHeights(t.heights);
            });
          } else if (name === "clientheightmap") {
            // the client's own terrainHeightMap. Founded: the vertex law
            // the client checks placements against (buildings and roads
            // overwrite their squares' corners). Not yet founded: the
            // pure procedural field for the highlighted claim patch.
            const s = mirror.current.god.state;
            cityRef.current?.setPatchHeights(
              s.founded
                ? mirror.current.god.patchVertexHeights()
                : Array.from(patchHeights(s.seed, ...((cityRef.current?.claimOrigin() ?? [0, 0]) as [number, number])))
            );
          }
          setMessages((prev) => [...prev, { role: "god", text:
            known
              ? name === "serverheightmap"
                ? `The ground now shows the SERVER's terrainHeightMap for your 48×48 patch (downloaded from the backend). Compare with \`/show clientheightmap\` — the two must agree square for square. Say \`/show composite\` to return to normal.`
                : name === "clientheightmap"
                ? `The ground now shows the CLIENT's own terrainHeightMap for your 48×48 patch. Compare with \`/show serverheightmap\` — the two must agree square for square. Say \`/show composite\` to return to normal.`
                : `The ground now shows the ${name} debug map. Say \`/show composite\` to return to normal.`
              : `No built-in map named "${name}" — showing a generated colour map for it. Say \`/show composite\` to return to normal.` }]);
        }
        busyRef.current = false;
        setBusy(false);
        return;
      }

      // /enable <feature> · /disable <feature> — the renderer's feature
      // toggles, handled client-side (never touches the economy).
      const toggle = text.match(/^\/(enable|disable)\s+(.+)$/i);
      if (toggle) {
        const reply = cityRef.current?.setFeature(toggle[2].trim(), toggle[1].toLowerCase() === "enable")
          ?? "The GPU world is not ready yet.";
        setMessages((prev) => [...prev, { role: "god", text: reply }]);
        busyRef.current = false;
        setBusy(false);
        return;
      }

      // centre / goto x y — local camera commands.
      const t = text.trim();
      if (/^(centre|center)$/i.test(t)) {
        if (chatWasOpenBeforePick.current !== null) {
          if (chatWasOpenBeforePick.current) setOpen(true);
          chatWasOpenBeforePick.current = null;
        }
        cityRef.current?.cancelPlacement();
        cityRef.current?.centre();
        const f = cityRef.current?.focus() ?? [0, 0];
        setMessages((prev) => [...prev, { role: "god", text: `Centred map at ${f[0]}, ${f[1]}.` }]);
        busyRef.current = false;
        setBusy(false);
        return;
      }
      const go = t.match(/^(?:goto|go ?to)\s+(-?\d+)[,\s]+(-?\d+)$/i);
      if (go) {
        if (chatWasOpenBeforePick.current !== null) {
          if (chatWasOpenBeforePick.current) setOpen(true);
          chatWasOpenBeforePick.current = null;
        }
        cityRef.current?.cancelPlacement();
        const x = Number(go[1]);
        const y = Number(go[2]);
        cityRef.current?.goto(x, y);
        const f = cityRef.current?.focus() ?? [x, y];
        setMessages((prev) => [...prev, { role: "god", text: `Moved map to ${f[0]}, ${f[1]}.` }]);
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
    [backend]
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

  const snapshot = god.snapshot();
  const population = snapshot.population;
  const employed = snapshot.employed;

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
    } else if (map === "clientheightmap") {
      const s = mirror.current.god.state;
      cityRef.current?.setPatchHeights(
        s.founded
          ? mirror.current.god.patchVertexHeights()
          : Array.from(patchHeights(s.seed, ...((cityRef.current?.claimOrigin() ?? [0, 0]) as [number, number])))
      );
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

function readUrlCode(): string | null {
  if (typeof window === "undefined") return null;
  return new URLSearchParams(window.location.search).get("code");
}

function isValidCode(code: string): boolean {
  return /^0x[0-9a-f]{16}$/.test(code);
}

function UrlCodeLoading() {
  return (
    <main style={{ minHeight: "100vh", display: "grid", placeItems: "center", background: "#0d1117", color: "#c9d1d9", fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace" }}>
      <div style={{ opacity: 0.85, letterSpacing: 0.4 }}>Opening town…</div>
    </main>
  );
}

/** Resolves ?code= against Convex, then enters. Mounted only in Convex mode. */
function ConvexUrlResolver({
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

/** The God and the Source of Truth live in Convex when a deployment is
 *  configured; otherwise the deterministic engine runs in the browser. */
export default function SyndinerdApp({ initialEntry, initialGreetingCode }: { initialEntry?: GameEntry; initialGreetingCode?: string }) {
  const convexUrl = process.env.NEXT_PUBLIC_CONVEX_URL;
  const initialMessages = initialGreetingCode ? [WELCOME, slugGreeting(initialGreetingCode)] : undefined;
  if (convexUrl) return <ConvexGame initialEntry={initialEntry ?? null} initialMessages={initialMessages} />;
  return <LocalGame />;
}

function LocalGame() {
  const backend = useLocalBackend();
  return <Game backend={backend} />;
}

function ConvexGame({ initialEntry, initialMessages }: { initialEntry?: GameEntry | null; initialMessages?: ChatMessage[] }) {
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
  }, [entry, isDemo]);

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

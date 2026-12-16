"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useConvex, useMutation, useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import { makeCode, loadRecentCodes, rememberCode, type RecentCode } from "@/lib/identity";

/**
 * The front door. Two views:
 *
 *  CREATE — editable Player / Seed / Passphrase, read-only Code (the
 *  keccak256 of the three, recomputed live). [Play] founds the town.
 *
 *  LOGIN — editable Code (with a dropdown of recent codes), read-only
 *  Player / Seed filled from Convex once the code resolves, Passphrase
 *  hidden (it is never stored — the code is the key).
 *
 * The Code is the one true entry to the game and the token the player
 * shares with their Fetch.ai agent.
 */

export interface GameEntry {
  code: string;
  playerName: string;
  seed: number;
}

interface Props {
  onEnter: (entry: GameEntry) => void;
  initialCode?: string;
  initialError?: string;
}

export default function LoginDialog({ onEnter, initialCode, initialError }: Props) {
  const [mode, setMode] = useState<"create" | "login">(initialCode ? "login" : "create");
  const [playerName, setPlayerName] = useState("");
  const [seedText, setSeedText] = useState("");
  const [passphrase, setPassphrase] = useState("");
  const [code, setCode] = useState(initialCode ?? "");
  const [error, setError] = useState<string | null>(initialError ?? null);
  const [busy, setBusy] = useState(false);

  // If the browser remembers a code, open in login view with it filled.
  useEffect(() => {
    if (initialCode) return;
    const recents = loadRecentCodes();
    if (recents.length > 0) {
      setMode("login");
      setCode(recents[0].code);
    }
  }, [initialCode]);

  const seed = useMemo(() => {
    const n = Number(seedText);
    return seedText !== "" && Number.isFinite(n) && Number.isInteger(n) && n >= 0 ? n : null;
  }, [seedText]);

  const liveCode = useMemo(
    () => (mode === "create" && playerName.trim() && seed !== null && passphrase ? makeCode(playerName.trim(), seed, passphrase) : ""),
    [mode, playerName, seed, passphrase]
  );

  // Create view: dropdowns of existing players / seeds from Convex.
  const [nameFocus, setNameFocus] = useState(false);
  const [seedFocus, setSeedFocus] = useState(false);
  const namePrefix = playerName.trim().length >= 2 ? playerName.trim() : "";
  const seedPrefix = seedText.length >= 2 ? seedText : "";
  const knownNames = useQuery(api.city.listPlayerNames, namePrefix ? { prefix: namePrefix } : "skip");
  const knownSeeds = useQuery(api.city.listSeeds, seedPrefix ? { prefix: seedPrefix } : "skip");

  // Login view: resolve the typed code to its player + seed. The
  // reactive subscription fills the read-only Player / Seed fields; the
  // [Play] click re-checks imperatively so a fast click never races it.
  const convex = useConvex();
  const codeLooksValid = /^0x[0-9a-f]{16}$/.test(code.trim());
  const resolved = useQuery(api.city.byCodeFull, codeLooksValid ? { code: code.trim() } : "skip");

  // Login view: dropdown of the browser's recent codes.
  const [codeFocus, setCodeFocus] = useState(false);
  const [recents, setRecents] = useState<RecentCode[]>([]);
  useEffect(() => setRecents(loadRecentCodes()), [mode, codeFocus]);
  const blurTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const openNameMenu = nameFocus && !!namePrefix && (knownNames?.length ?? 0) > 0;
  const openSeedMenu = seedFocus && !!seedPrefix && (knownSeeds?.length ?? 0) > 0;
  const openCodeMenu = codeFocus && recents.length > 0;

  const enter = (entry: GameEntry) => {
    rememberCode({ code: entry.code, playerName: entry.playerName, seed: entry.seed });
    onEnter(entry);
  };

  const playCreate = async () => {
    setError(null);
    if (!playerName.trim()) return setError("Name your player first.");
    if (seed === null) return setError("The seed must be a whole number — it shapes the world.");
    if (!passphrase) return setError("Choose a passphrase — and remember it. It is never stored.");
    setBusy(true);
    try {
      await enter({ code: liveCode, playerName: playerName.trim(), seed });
    } finally {
      setBusy(false);
    }
  };

  const playLogin = async () => {
    setError(null);
    const trimmed = code.trim();
    if (!codeLooksValid) return setError("A code looks like 0x + 16 hex characters.");
    setBusy(true);
    try {
      const r = await convex!.query(api.city.byCodeFull, { code: trimmed });
      if (!r) {
        setError("No town answers that code. Check it, or create a new game.");
        return;
      }
      enter({ code: trimmed, playerName: r.playerName, seed: r.seed });
    } catch {
      setError("The ledger is out of reach — try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="login-overlay">
      <form
        className="login-card"
        onSubmit={(e) => {
          e.preventDefault();
          void (mode === "create" ? playCreate() : playLogin());
        }}
      >
        <div className="login-head">SyndiNERD <span>◆</span> Artificial God</div>
        <div className="login-sub">
          {mode === "create"
            ? "Name your player, choose a world seed, keep a passphrase. Their hash is your code."
            : "Your code opens your town. It is also what your Fetch.ai agent pairs with."}
        </div>

        <label className="login-field">
          <span className="login-label">Player</span>
          <div className="login-anchor">
            <input
              className="login-input"
              value={mode === "create" ? playerName : resolved?.playerName ?? "…"}
              readOnly={mode === "login"}
              placeholder="who are you?"
              autoComplete="off"
              onChange={(e) => { setPlayerName(e.target.value); setError(null); }}
              onFocus={() => setNameFocus(true)}
              onBlur={() => { blurTimer.current = setTimeout(() => setNameFocus(false), 150); }}
            />
            {openNameMenu && (
              <div className="login-menu" onMouseDown={() => blurTimer.current && clearTimeout(blurTimer.current)}>
                {(knownNames ?? []).map((n) => (
                  <button
                    type="button"
                    key={n}
                    className="login-option"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => { setPlayerName(n); setNameFocus(false); }}
                  >
                    {n}
                  </button>
                ))}
              </div>
            )}
          </div>
        </label>

        <label className="login-field">
          <span className="login-label">Seed</span>
          <div className="login-anchor">
            <input
              className="login-input"
              inputMode="numeric"
              value={mode === "create" ? seedText : resolved ? String(resolved.seed) : "…"}
              readOnly={mode === "login"}
              placeholder="a number shapes the world"
              autoComplete="off"
              onChange={(e) => { setSeedText(e.target.value.replace(/[^0-9]/g, "")); setError(null); }}
              onFocus={() => setSeedFocus(true)}
              onBlur={() => { blurTimer.current = setTimeout(() => setSeedFocus(false), 150); }}
            />
            {openSeedMenu && (
              <div className="login-menu" onMouseDown={() => blurTimer.current && clearTimeout(blurTimer.current)}>
                {(knownSeeds ?? []).map((s) => (
                  <button
                    type="button"
                    key={s}
                    className="login-option"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => { setSeedText(String(s)); setSeedFocus(false); }}
                  >
                    {s}
                  </button>
                ))}
              </div>
            )}
          </div>
        </label>

        {mode === "create" && (
          <label className="login-field">
            <span className="login-label">Passphrase</span>
            <input
              className="login-input"
              type="password"
              value={passphrase}
              placeholder="never stored — do not forget it"
              autoComplete="new-password"
              onChange={(e) => { setPassphrase(e.target.value); setError(null); }}
            />
          </label>
        )}

        <label className="login-field">
          <span className="login-label">Code</span>
          <div className="login-anchor">
            <input
              className="login-input code"
              value={mode === "create" ? liveCode : code}
              readOnly={mode === "create"}
              placeholder={mode === "create" ? "appears as you fill the fields" : "0x…"}
              autoComplete="off"
              spellCheck={false}
              onChange={(e) => { setCode(e.target.value.trim().toLowerCase()); setError(null); }}
              onFocus={() => setCodeFocus(true)}
              onBlur={() => { blurTimer.current = setTimeout(() => setCodeFocus(false), 150); }}
            />
            {openCodeMenu && (
              <div className="login-menu" onMouseDown={() => blurTimer.current && clearTimeout(blurTimer.current)}>
                {recents.map((r) => (
                  <button
                    type="button"
                    key={r.code}
                    className="login-option"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => { setCode(r.code); setCodeFocus(false); }}
                  >
                    <span className="login-option-code">{r.code}</span>
                    <span className="login-option-meta">{r.playerName} · seed {r.seed}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </label>

        {error && <div className="login-error">{error}</div>}

        <div className="login-actions">
          <button
            type="button"
            className="login-btn secondary"
            disabled={busy}
            onClick={() => {
              // leaving the create view: carry the freshly computed code
              // over so Login resolves immediately instead of showing "…"
              if (mode === "create" && liveCode) setCode(liveCode);
              setMode(mode === "create" ? "login" : "create");
              setError(null);
            }}
          >
            {mode === "create" ? "Login with code" : "Create new game"}
          </button>
          <button type="submit" className="login-btn primary" disabled={busy}>
            {busy ? "…" : "Play"}
          </button>
        </div>
      </form>
    </div>
  );
}

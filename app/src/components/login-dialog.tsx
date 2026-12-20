"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useConvex, useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import { makeCode, loadRecentCodes, rememberCode, type RecentCode } from "@/lib/identity";
import { LoginMenu, type LoginMenuOption } from "@/components/login/login-menu";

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

export default function LoginDialog(props: Props) {
  if (process.env.NEXT_PUBLIC_CONVEX_URL) return <ConvexLoginDialog {...props} />;
  return <LocalLoginDialog {...props} />;
}

function LocalLoginDialog(props: Props) {
  const resolveCode = async (code: string) => {
    const recent = loadRecentCodes().find((entry) => entry.code === code);
    return recent ? { playerName: recent.playerName, seed: recent.seed } : null;
  };
  return <LoginForm {...props} resolveCode={resolveCode} />;
}

function ConvexLoginDialog({ onEnter, initialCode, initialError }: Props) {
  const [namePrefix, setNamePrefix] = useState("");
  const [seedPrefix, setSeedPrefix] = useState("");
  const [codePrefix, setCodePrefix] = useState(initialCode ?? "");
  const knownNames = useQuery(api.city.listPlayerNames, namePrefix ? { prefix: namePrefix } : "skip");
  const knownSeeds = useQuery(api.city.listSeeds, seedPrefix ? { prefix: seedPrefix } : "skip");
  const convex = useConvex();
  const codeLooksValid = /^0x[0-9a-f]{16}$/.test(codePrefix.trim());
  const resolved = useQuery(api.city.byCodeFull, codeLooksValid ? { code: codePrefix.trim() } : "skip");
  const resolveCode = async (code: string) => {
    const result = await convex.query(api.city.byCodeFull, { code });
    return result ? { playerName: result.playerName, seed: result.seed } : null;
  };
  return (
    <LoginForm
      onEnter={onEnter}
      initialCode={initialCode}
      initialError={initialError}
      knownNames={knownNames ?? undefined}
      knownSeeds={knownSeeds ?? undefined}
      resolved={resolved ?? null}
      resolveCode={resolveCode}
      onNamePrefix={setNamePrefix}
      onSeedPrefix={setSeedPrefix}
      onCodeChange={setCodePrefix}
    />
  );
}

interface LoginFormProps extends Props {
  knownNames?: readonly string[];
  knownSeeds?: readonly number[];
  resolved?: { playerName: string; seed: number } | null;
  resolveCode: (code: string) => Promise<{ playerName: string; seed: number } | null>;
  onNamePrefix?: (prefix: string) => void;
  onSeedPrefix?: (prefix: string) => void;
  onCodeChange?: (code: string) => void;
}

function LoginForm({
  onEnter,
  initialCode,
  initialError,
  knownNames,
  knownSeeds,
  resolved: resolvedProp,
  resolveCode,
  onNamePrefix,
  onSeedPrefix,
  onCodeChange,
}: LoginFormProps) {
  const [mode, setMode] = useState<"create" | "login">(initialCode ? "login" : "create");
  const [playerName, setPlayerName] = useState("");
  const [seedText, setSeedText] = useState("");
  const [passphrase, setPassphrase] = useState("");
  const [code, setCode] = useState(initialCode ?? "");
  const [error, setError] = useState<string | null>(initialError ?? null);
  const [busy, setBusy] = useState(false);
  const [nameFocus, setNameFocus] = useState(false);
  const [seedFocus, setSeedFocus] = useState(false);
  const [codeFocus, setCodeFocus] = useState(false);
  const [recents, setRecents] = useState<RecentCode[]>([]);
  const blurTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (initialCode) return;
    const saved = loadRecentCodes();
    if (saved.length > 0) {
      setMode("login");
      setCode(saved[0].code);
      onCodeChange?.(saved[0].code);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialCode]);

  useEffect(() => setRecents(loadRecentCodes()), [mode, codeFocus]);

  const seed = useMemo(() => {
    const n = Number(seedText);
    return seedText !== "" && Number.isFinite(n) && Number.isInteger(n) && n >= 0 ? n : null;
  }, [seedText]);

  const liveCode = useMemo(
    () => (mode === "create" && playerName.trim() && seed !== null && passphrase
      ? makeCode(playerName.trim(), seed, passphrase)
      : ""),
    [mode, playerName, seed, passphrase]
  );

  const resolved = resolvedProp !== undefined
    ? resolvedProp
    : recents.find((entry) => entry.code === code.trim()) ?? null;

  const namePrefix = playerName.trim().length >= 2 ? playerName.trim() : "";
  const seedPrefix = seedText.length >= 2 ? seedText : "";
  const localNames = [...new Set(recents.map((entry) => entry.playerName))];
  const localSeeds = [...new Set(recents.map((entry) => entry.seed))];
  const nameMatches = (knownNames ?? localNames)
    .filter((name) => name.toLowerCase().startsWith(namePrefix.toLowerCase()))
    .slice(0, 8);
  const seedMatches = (knownSeeds ?? localSeeds)
    .filter((value) => String(value).startsWith(seedPrefix))
    .slice(0, 8);
  const openNameMenu = nameFocus && !!namePrefix && nameMatches.length > 0;
  const openSeedMenu = seedFocus && !!seedPrefix && seedMatches.length > 0;
  const openCodeMenu = codeFocus && recents.length > 0;
  const keepMenuOpen = () => { if (blurTimer.current) clearTimeout(blurTimer.current); };
  const nameOptions: LoginMenuOption[] = nameMatches.map((name) => ({
    key: name,
    label: name,
    onSelect: () => { setPlayerName(name); setNameFocus(false); },
  }));
  const seedOptions: LoginMenuOption[] = seedMatches.map((value) => ({
    key: String(value),
    label: value,
    onSelect: () => { setSeedText(String(value)); setSeedFocus(false); },
  }));
  const codeOptions: LoginMenuOption[] = recents.map((entry) => ({
    key: entry.code,
    label: entry.code,
    meta: `${entry.playerName} · seed ${entry.seed}`,
    onSelect: () => { setCode(entry.code); setCodeFocus(false); },
  }));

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
    if (!/^0x[0-9a-f]{16}$/.test(trimmed)) {
      return setError("A code looks like 0x + 16 hex characters.");
    }
    setBusy(true);
    try {
      const result = await resolveCode(trimmed);
      if (!result) {
        setError("No town answers that code. Check it, or create a new game.");
        return;
      }
      enter({ code: trimmed, playerName: result.playerName, seed: result.seed });
    } catch {
      setError("The ledger is out of reach — try again.");
    } finally {
      setBusy(false);
    }
  };

  const updateName = (value: string) => {
    setPlayerName(value);
    setError(null);
    onNamePrefix?.(value.trim().length >= 2 ? value.trim() : "");
  };

  const updateSeed = (value: string) => {
    const digits = value.replace(/[^0-9]/g, "");
    setSeedText(digits);
    setError(null);
    onSeedPrefix?.(digits.length >= 2 ? digits : "");
  };

  const updateCode = (value: string) => {
    const normalized = value.trim().toLowerCase();
    setCode(normalized);
    setError(null);
    onCodeChange?.(normalized);
  };

  return (
    <div className="login-overlay">
      <form
        className="login-card"
        onSubmit={(event) => {
          event.preventDefault();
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
              onChange={(event) => updateName(event.target.value)}
              onFocus={() => setNameFocus(true)}
              onBlur={() => { blurTimer.current = setTimeout(() => setNameFocus(false), 150); }}
            />
            {openNameMenu && <LoginMenu options={nameOptions} onMouseDown={keepMenuOpen} />}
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
              onChange={(event) => updateSeed(event.target.value)}
              onFocus={() => setSeedFocus(true)}
              onBlur={() => { blurTimer.current = setTimeout(() => setSeedFocus(false), 150); }}
            />
            {openSeedMenu && <LoginMenu options={seedOptions} onMouseDown={keepMenuOpen} />}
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
              onChange={(event) => { setPassphrase(event.target.value); setError(null); }}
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
              onChange={(event) => updateCode(event.target.value)}
              onFocus={() => setCodeFocus(true)}
              onBlur={() => { blurTimer.current = setTimeout(() => setCodeFocus(false), 150); }}
            />
            {openCodeMenu && <LoginMenu options={codeOptions} onMouseDown={keepMenuOpen} />}
          </div>
        </label>

        {error && <div className="login-error">{error}</div>}

        <div className="login-actions">
          <button
            type="button"
            className="login-btn secondary"
            disabled={busy}
            onClick={() => {
              if (mode === "create" && liveCode) {
                setCode(liveCode);
                onCodeChange?.(liveCode);
              }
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

"use client";

import { useEffect, useState } from "react";
import { abbrevCode } from "@/lib/identity";

interface Props {
  credits: number;
  day: number;
  population: number;
  employed: number;
  onCentre: () => void;
  /** Current camera focus (world tile coords). */
  getFocus?: () => [number, number];
  /** Advance the day (the Day chip is a button). */
  onAdvanceDay: () => void;
  /** True while the day advance is in flight. */
  busy?: boolean;
  /** The player's chosen name (Convex mode). Null in local mode. */
  playerName?: string | null;
  /** The world seed this town's terrain derives from. */
  seed?: number | null;
  /** The keccak256 code — the key to this town, shared with the agent. */
  code?: string | null;
  /** Graphics-settings panel open state + toggle. */
  settingsOpen?: boolean;
  onToggleSettings?: () => void;
}

export default function Navbar({ credits, day, population, employed, onCentre, getFocus, onAdvanceDay, busy, playerName, seed, code, settingsOpen = false, onToggleSettings }: Props) {
  const [copied, setCopied] = useState(false);
  const [seedCopied, setSeedCopied] = useState(false);
  const [focus, setFocus] = useState<[number, number]>([0, 0]);

  // Keep the displayed location in sync with camera movement.
  // Polling is cheap and avoids plumbing render-loop callbacks.
  useEffect(() => {
    if (!getFocus) return;
    const tick = () => {
      const [x, y] = getFocus();
      setFocus((prev) => (prev[0] === x && prev[1] === y ? prev : [x, y]));
    };
    tick();
    const id = window.setInterval(tick, 200);
    return () => window.clearInterval(id);
  }, [getFocus]);

  const copyCode = async () => {
    if (!code) return;
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1200);
    } catch {
      /* clipboard blocked — the chip still shows the abbreviation */
    }
  };

  const copySeed = async () => {
    if (seed === null || seed === undefined) return;
    try {
      await navigator.clipboard.writeText(String(seed));
      setSeedCopied(true);
      setTimeout(() => setSeedCopied(false), 1200);
    } catch {
      /* clipboard blocked — the chip still shows the seed */
    }
  };

  return (
    <nav className="navbar">
      <div className="brand">
        SyndiNERD
      </div>
      <div className="stats">
        {playerName && (
          <div className="stat-chip" title="Player">
            <span className="label">Player</span>
            <span className="value">{playerName}</span>
          </div>
        )}
        {seed !== null && seed !== undefined && (
          <button
            type="button"
            className="stat-chip code-chip"
            title={seedCopied ? "Copied!" : "Click to copy the world seed — same seed, same world; many players may share it"}
            onClick={copySeed}
          >
            <span className="label">{seedCopied ? "Copied" : "Seed"}</span>
            <span className="value">{seed}</span>
          </button>
        )}
        {code && (
          <button
            type="button"
            className="stat-chip code-chip"
            title={copied ? "Copied!" : `${code} — click to copy; give it to your Fetch.ai agent`}
            onClick={copyCode}
          >
            <span className="label">{copied ? "Copied" : "Code"}</span>
            <span className="value">{abbrevCode(code)}</span>
          </button>
        )}
        <button
          type="button"
          className="nav-btn nav-centre-btn"
          onClick={() => {
            onCentre();
            if (getFocus) {
              const [x, y] = getFocus();
              setFocus([x, y]);
            }
          }}
          aria-label={`Centre the map. Current location ${focus[0]}, ${focus[1]}`}
        >
          <span className="nav-btn-main">⌖ {focus[0]}, {focus[1]}</span>
          <span className="nav-balloon" role="tooltip">Click to centre the map</span>
        </button>
        <div className="stat-chip" title="People employed / total population">
          <span className="label">Pop</span>
          <span className="value">{employed} / {population}</span>
        </div>
        <button
          type="button"
          className="stat-chip code-chip"
          title="Advance to the next day — buildings under construction finish, boats sail, the ledger settles"
          onClick={onAdvanceDay}
          disabled={busy}
        >
          <span className="label">Day</span>
          <span className="value">{day}</span>
        </button>
        <div className="stat-chip credits" title="Treasury">
          <span className="label">Credits</span>
          <span className="value">{credits.toLocaleString("en-US")}</span>
        </div>
        {onToggleSettings && (
          <button
            type="button"
            className={settingsOpen ? "nav-btn settings-btn active" : "nav-btn settings-btn"}
            onClick={onToggleSettings}
            aria-label="Graphics settings"
            aria-expanded={settingsOpen}
            title="Graphics settings"
          >
            ⚙
          </button>
        )}
      </div>
    </nav>
  );
}

"use client";

import { useState } from "react";
import { abbrevCode } from "@/lib/identity";

interface Props {
  credits: number;
  day: number;
  population: number;
  employed: number;
  onCentre: () => void;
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
}

export default function Navbar({ credits, day, population, employed, onCentre, onAdvanceDay, busy, playerName, seed, code }: Props) {
  const [copied, setCopied] = useState(false);
  const [seedCopied, setSeedCopied] = useState(false);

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
        SyndiNERD <span>◆</span> Artificial God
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
        <button type="button" className="nav-btn" onClick={onCentre} title="Centre the map">
          ⌖ Centre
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
      </div>
    </nav>
  );
}

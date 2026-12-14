"use client";

import { keccak256 as keccak } from "js-sha3";

/**
 * The Code is the one true key to a town: keccak256 over
 * (playerName, seed, passphrase), computed in the browser. The
 * passphrase is never stored anywhere — lose it and the code cannot be
 * re-derived; the code itself is what you share with the Fetch.ai
 * agent. Convex stores only { code → playerName, seed }.
 *
 * Format: `0x` + 16 lowercase hex chars (the first 16 of the digest) —
 * long enough to be unique in practice, short enough to type or paste.
 */

export function makeCode(playerName: string, seed: number, passphrase: string): string {
  return "0x" + keccak(`${playerName}\u0000${seed}\u0000${passphrase}`).slice(0, 16);
}

/** `0xfa44..6a8c` — navbar-chip abbreviation of a full code. */
export function abbrevCode(code: string): string {
  if (code.length < 12) return code;
  return `${code.slice(0, 6)}..${code.slice(-4)}`;
}

// ------------------------------------------------------- recent codes

const STORAGE_CODES = "syndinerd.codes";

export interface RecentCode {
  code: string;
  playerName: string;
  seed: number;
  /** epoch ms of last use — the list sorts on this, newest first */
  usedAt: number;
}

export function loadRecentCodes(): RecentCode[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(STORAGE_CODES);
    const list = raw ? (JSON.parse(raw) as RecentCode[]) : [];
    return Array.isArray(list) ? list.sort((a, b) => b.usedAt - a.usedAt) : [];
  } catch {
    return [];
  }
}

/** Record a code as just used — moves it to the top of the list. */
export function rememberCode(entry: Omit<RecentCode, "usedAt">): void {
  if (typeof window === "undefined") return;
  const list = loadRecentCodes().filter((c) => c.code !== entry.code);
  list.unshift({ ...entry, usedAt: Date.now() });
  try {
    localStorage.setItem(STORAGE_CODES, JSON.stringify(list.slice(0, 20)));
  } catch {
    /* storage full or blocked — the game still plays, just no memory */
  }
}

export function forgetCode(code: string): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(STORAGE_CODES, JSON.stringify(loadRecentCodes().filter((c) => c.code !== code)));
  } catch {
    /* ignore */
  }
}

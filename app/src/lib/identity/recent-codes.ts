"use client";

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

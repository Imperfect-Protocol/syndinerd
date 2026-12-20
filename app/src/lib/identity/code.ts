"use client";

import { keccak256 as keccak } from "js-sha3";

/** The Code is the one true key to a town: keccak256 over
 *  (playerName, seed, passphrase), computed in the browser. The
 *  passphrase is never stored anywhere — the code itself is what you
 *  share with the Fetch.ai agent. Format: `0x` + 16 lowercase hex. */
export function makeCode(playerName: string, seed: number, passphrase: string): string {
  return "0x" + keccak(`${playerName}\u0000${seed}\u0000${passphrase}`).slice(0, 16);
}

/** `0xfa44..6a8c` — navbar-chip abbreviation of a full code. */
export function abbrevCode(code: string): string {
  if (code.length < 12) return code;
  return `${code.slice(0, 6)}..${code.slice(-4)}`;
}

"use client";

/** Public identity facade: code derivation and the browser's recent-codes
 *  memory, split into focused modules. */
export { abbrevCode, makeCode } from "./identity/code";
export {
  forgetCode,
  loadRecentCodes,
  rememberCode,
  type RecentCode,
} from "./identity/recent-codes";

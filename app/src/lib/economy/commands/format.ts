/** Small reply-shaping helpers shared by the command handlers. */
import { isWater, type Terrain } from "../../world/terrain";
import type { GodResult } from "../state";

export function say(reply: string, effects: GodResult["effects"] = {}): GodResult {
  return { reply, effects };
}

export function fmt(n: number): string {
  return n.toLocaleString("en-US");
}

export function describeSpot(spot: { i: number; j: number }, terrain: Terrain): string {
  const size = terrain.size;
  const vertical = spot.j < size / 3 ? "northern" : spot.j > (2 * size) / 3 ? "southern" : "";
  const horizontal = spot.i < size / 3 ? "western" : spot.i > (2 * size) / 3 ? "eastern" : "central";
  const nearWater =
    isWater(terrain, spot.i - 1, spot.j) || isWater(terrain, spot.i + 1, spot.j) ||
    isWater(terrain, spot.i, spot.j - 1) || isWater(terrain, spot.i, spot.j + 1);
  const edge = nearWater ? "water's edge" : "ground";
  return [vertical, horizontal === "central" && vertical ? "" : horizontal, edge]
    .filter(Boolean)
    .join(" ");
}

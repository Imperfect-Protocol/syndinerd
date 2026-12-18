/**
 * The one building registry: kinds in alias-priority order, their specs,
 * templates, synonyms and kind rules. Adding a building = one file in
 * buildings/ + one entry here.
 */
import type { AssetSpec, BuildingKind, BuildingTemplate, KindRules } from "./spec";
import * as townHall from "./town-hall";
import * as house from "./house";
import * as dock from "./dock";
import * as fishboat from "./fishboat";
import * as market from "./market";
import * as church from "./church";
import * as yard from "./yard";
import * as carPark from "./car-park";

interface KindModule {
  spec: AssetSpec;
  template: BuildingTemplate;
  aliases: string[];
  rules?: KindRules;
}

/** Kind order is alias-priority order: findAsset returns the first kind
 *  whose synonym appears in the command text. */
const MODULES: Array<[BuildingKind, KindModule]> = [
  ["town_hall", townHall],
  ["house", house],
  ["dock", dock],
  ["fishboat", fishboat],
  ["market", market],
  ["church", church],
  ["yard", yard],
  ["car_park", carPark],
];

const BY_KIND = Object.fromEntries(MODULES.map(([kind, mod]) => [kind, mod])) as Record<BuildingKind, KindModule>;

export const BUILDING_KINDS: BuildingKind[] = MODULES.map(([kind]) => kind);

export const ASSETS = Object.fromEntries(
  MODULES.map(([kind, mod]) => [kind, mod.spec])
) as Record<BuildingKind, AssetSpec>;

export const TEMPLATES = Object.fromEntries(
  MODULES.map(([kind, mod]) => [kind, mod.template])
) as Record<BuildingKind, BuildingTemplate>;

export const ALIASES: Array<[BuildingKind, string[]]> = MODULES.map(([kind, mod]) => [kind, mod.aliases]);

/** Kind-specific placement rules (empty object for ordinary buildings). */
export function rulesFor(kind: BuildingKind): KindRules {
  return BY_KIND[kind].rules ?? {};
}

/** Find the asset named in a command text (first alias hit in kind order). */
export function findAsset(text: string): AssetSpec | null {
  for (const [kind, names] of ALIASES)
    if (names.some((n) => text.includes(n))) return ASSETS[kind];
  return null;
}

/** Footprint [width, depth] per kind — the template's canonical W×D. */
export function footprintOf(kind: BuildingKind): [number, number] {
  const t = TEMPLATES[kind];
  return [t.w, t.d];
}

/** Rotated footprint: a 90° step swaps width and depth. */
export function rotatedFootprint(kind: BuildingKind, rot: number): [number, number] {
  const [w, d] = footprintOf(kind);
  return rot % 2 === 0 ? [w, d] : [d, w];
}

/** The template's full height (top of its highest part, in tiles above its
 *  base) — the extrusion depth the indexmap hover ray-tests against. */
export function templateHeight(kind: BuildingKind): number {
  const t = TEMPLATES[kind];
  let h = 0;
  for (const p of t.boxes) h = Math.max(h, p.zBase + p.h);
  for (const p of t.wedges) h = Math.max(h, p.zBase + p.h);
  return h;
}

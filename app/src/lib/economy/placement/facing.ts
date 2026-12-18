/** Facing: which quarter-turn a building's front takes — the rot whose
 *  front faces the closest road (deterministic jitter breaks ties), the
 *  text helpers ("facing north"), and the canonical front offset. */
import { frontOffset } from "../../../buildings/geometry";
import { ASSETS, rulesFor } from "../../../buildings/registry";
import type { BuildingKind } from "../../../buildings/spec";
import { hash01 } from "../../world/rng";
import { frontPlazaTilesOf } from "./plaza";
import type { RoadPlanner } from "./road";
import type { SpotValidator } from "./spot-validator";

export { frontOffset };

export class Facing {
  constructor(
    private readonly validator: SpotValidator,
    private readonly roads: RoadPlanner
  ) {}

  /** The rot whose front faces the CLOSEST road in a straight line
   *  (Chebyshev); deterministic jitter breaks ties. Only rots whose
   *  footprint AND plaza fit at the anchor are considered. */
  chooseFacing(
    kind: BuildingKind,
    anchorFor: (rot: number) => { i: number; j: number },
    fallback = 0
  ): number {
    if (rulesFor(kind).onWater === true) return fallback;
    let best = fallback;
    let bestScore = -Infinity;
    for (const rot of [0, 1, 2, 3]) {
      const { i, j } = anchorFor(rot);
      if (this.validator.validate(ASSETS[kind], { i, j, rot })) continue;
      const plaza = frontPlazaTilesOf(kind, { i, j, rot });
      const score = -this.roads.roadDist(plaza) + hash01(i * 4 + rot, j) * 0.05;
      if (score > bestScore) {
        bestScore = score;
        best = rot;
      }
    }
    return best;
  }

  /** Deterministic facing decision for a spot — the same rule the click
   *  and coordinate placements use, exposed for the preview UI. */
  facingFor(kind: BuildingKind, i: number, j: number, fallback = 0): number {
    return this.chooseFacing(kind, () => ({ i, j }), fallback);
  }
}

/** "facing north/east/south/west" → the matching quarter-turn. +j is
 *  south, so north is rot 2. */
export function facingRot(text: string): number {
  if (/\bnorth\b/.test(text)) return 2;
  if (/\bsouth\b/.test(text)) return 0;
  if (/\bwest\b/.test(text)) return 1;
  if (/\beast\b/.test(text)) return 3;
  return 0;
}

export function facingName(rot: number): string {
  switch (rot % 4) {
    case 1: return "west";
    case 2: return "north";
    case 3: return "east";
    default: return "south";
  }
}

/** The auto-finder: scans the plot row-major for a free buildable spot
 *  whose whole rotated footprint (plus front plaza) fits, scoring
 *  deterministically for the flavour words ("at the east coast"), with
 *  the facing chosen deterministically among the ones that fit. */
import { TILE, isBuildable, isWater, type Terrain } from "../../world/terrain";
import { rotatedFootprint, rulesFor } from "../../../buildings/registry";
import type { BuildingKind } from "../../../buildings/spec";
import { hash01 } from "../../world/rng";
import { placementContextFor } from "./spot-validator";
import type { Plot } from "./plot";
import { PlacementFootprint } from "./placement-footprint";

export interface FindSpotOptions {
  preferWater: boolean;
  preferEast: boolean;
  kind: BuildingKind;
  onWater?: boolean;
}

interface FinderContext extends FindSpotOptions {
  wantsWater: boolean;
  east: boolean;
  west: boolean;
  north: boolean;
  south: boolean;
  center: boolean;
  avoidWater: boolean;
}

interface ScoredSpot {
  i: number;
  j: number;
  rot: number;
  score: number;
}

export class SpotFinder {
  constructor(private readonly plot: Plot) {}

  findSpot(text: string, opts: FindSpotOptions): { i: number; j: number; rot: number } | null {
    const context = this.contextFor(text, opts);
    let best: ScoredSpot | null = null;
    for (let j = 0; j < this.plot.terrain.size; j++) {
      for (let i = 0; i < this.plot.terrain.size; i++) {
        for (const rot of this.rotOrder(i, j)) {
          const candidate = this.evaluate(context, i, j, rot);
          if (candidate && (!best || candidate.score > best.score)) best = candidate;
        }
      }
    }
    return best ? { i: best.i, j: best.j, rot: best.rot } : null;
  }

  private contextFor(text: string, opts: FindSpotOptions): FinderContext {
    return {
      ...opts,
      wantsWater: opts.preferWater || /coast|shore|sea|water|harbour|harbor|beach/.test(text),
      east: opts.preferEast || /east/.test(text),
      west: /west/.test(text),
      north: /north/.test(text),
      south: /south/.test(text),
      center: /center|centre|middle/.test(text),
      avoidWater: /avoid water/.test(text),
    };
  }

  private evaluate(context: FinderContext, i: number, j: number, rot: number): ScoredSpot | null {
    const size = this.plot.terrain.size;
    const [rw, rh] = rotatedFootprint(context.kind, rot);
    if (i + rw > size || j + rh > size) return null;
    const tiles = context.onWater
      ? PlacementFootprint.footprintTiles(context.kind, rot, i, j)
      : PlacementFootprint.withFrontPlaza(context.kind, rot, i, j);
    const fit = this.inspectTiles(context, tiles);
    if (!fit) return null;
    if (this.rejectedByPreferences(context, fit)) return null;
    if (this.rejectedByKindRule(context, i, j, rot)) return null;
    const score = this.score(context, i, j, rot, rw, rh, fit);
    return { i, j, rot, score };
  }

  private inspectTiles(context: FinderContext, tiles: Array<[number, number]>): FitState | null {
    const terrain = this.plot.terrain;
    const size = terrain.size;
    const plot = this.plot;
    const state: FitState = { waterNear: false, concreteTiles: 0, shoreTouch: false };
    for (const [x, y] of tiles) {
      if (x < 0 || y < 0 || x >= size || y >= size) return null;
      const idx = y * size + x;
      const tile = terrain.tiles[idx];
      if (context.onWater) {
        if (plot.occ[idx] === 1 || tile !== TILE.WATER) return null;
        if (this.touchesLand(terrain, x, y)) state.shoreTouch = true;
      } else {
        if (this.blockedLand(terrain, x, y, idx)) return null;
        if (tile === TILE.CONCRETE) state.concreteTiles += 1;
        if (this.waterTouches(terrain, x, y)) state.waterNear = true;
      }
    }
    return state;
  }

  private rejectedByPreferences(context: FinderContext, fit: FitState): boolean {
    const waterNear = context.onWater ? true : fit.waterNear;
    if (context.wantsWater && !waterNear) return true;
    return !context.wantsWater && waterNear && context.avoidWater;
  }

  private rejectedByKindRule(context: FinderContext, i: number, j: number, rot: number): boolean {
    if (context.kind !== "dock") return false;
    return Boolean(rulesFor(context.kind).validate?.(placementContextFor(this.plot), { i, j, rot }));
  }

  private score(
    context: FinderContext,
    i: number,
    j: number,
    rot: number,
    rw: number,
    rh: number,
    fit: FitState
  ): number {
    const size = this.plot.terrain.size;
    const terrain = this.plot.terrain;
    const ci = i + rw / 2;
    const cj = j + rh / 2;
    let score = 0;
    if (context.east) score += ci * 3;
    if (context.west) score += (size - ci) * 3;
    if (context.north) score += cj * 3;
    if (context.south) score += (size - cj) * 3;
    if (context.center) score -= Math.abs(ci - 24) + Math.abs(cj - 24);
    if (context.wantsWater) score += 40;
    score += fit.concreteTiles * 50;
    if (context.onWater) score += fit.shoreTouch ? 30 : 0;
    const tile = terrain.tiles[j * size + i];
    if (tile === TILE.SAND || tile === TILE.COAST) score += context.wantsWater ? 4 : 1;
    if (context.kind === "farm") score += this.farmScore(i, j, rw, rh, tile);
    score += hash01(i, j) * 2;
    return score;
  }

  private farmScore(i: number, j: number, rw: number, rh: number, tile: number): number {
    let score = tile === TILE.GRASS ? 6 : 0;
    const terrain = this.plot.terrain;
    const size = terrain.size;
    let lo = Infinity;
    let hi = -Infinity;
    for (let yy = j; yy < j + rh; yy++) {
      for (let xx = i; xx < i + rw; xx++) {
        const h = terrain.heights[yy * size + xx];
        if (h < lo) lo = h;
        if (h > hi) hi = h;
      }
    }
    return score - (hi - lo) * 20;
  }

  private touchesLand(terrain: Terrain, x: number, y: number): boolean {
    const size = terrain.size;
    return (x > 0 && terrain.tiles[y * size + x - 1] !== TILE.WATER) ||
      (x < size - 1 && terrain.tiles[y * size + x + 1] !== TILE.WATER) ||
      (y > 0 && terrain.tiles[(y - 1) * size + x] !== TILE.WATER) ||
      (y < size - 1 && terrain.tiles[(y + 1) * size + x] !== TILE.WATER);
  }

  private blockedLand(terrain: Terrain, x: number, y: number, idx: number): boolean {
    return this.plot.occ[idx] === 1 || this.plot.plazaBits[idx] === 1 ||
      terrain.tiles[idx] === TILE.ROAD || !isBuildable(terrain, x, y);
  }

  private waterTouches(terrain: Terrain, x: number, y: number): boolean {
    return isWater(terrain, x - 1, y) || isWater(terrain, x + 1, y) ||
      isWater(terrain, x, y - 1) || isWater(terrain, x, y + 1);
  }

  /** Deterministic 90°-step facing order for an anchor tile. */
  private rotOrder(i: number, j: number): number[] {
    const start = Math.floor(hash01(i, j) * 4);
    return [0, 1, 2, 3].map((k) => (start + k) % 4);
  }
}

interface FitState {
  waterNear: boolean;
  concreteTiles: number;
  shoreTouch: boolean;
}

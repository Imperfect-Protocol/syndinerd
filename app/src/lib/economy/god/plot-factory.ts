import { DEFAULT_ORIGIN, WORLD_SIZE, generateTerrain, type Terrain } from "../../world/terrain";
import type { Plot } from "../placement/plot";
import { VertexHeights } from "../placement/vertex-heights";
import { stampFootprint } from "../placement/plot";
import type { EconomyState } from "../state";
import type { FlatPatch } from "../../world/terrain";
import { STARTING_CREDITS } from "./constants";

export interface PlotBuild {
  state: EconomyState;
  plot: Plot;
  vertexHeights: VertexHeights;
  terrain: Terrain;
}

/** Builds the plot from an optional saved state: regenerates the terrain
 *  window, restores tiles, plazas, building footprints and height cuts,
 *  and replays the vertex-height law so server and client agree square
 *  for square. */
export class PlotFactory {
  build(input?: Partial<EconomyState>): PlotBuild {
    const seed = input?.seed ?? (Math.floor(Math.random() * 0x7fffffff) | 1);
    const terrain = generateTerrain(
      seed,
      input?.originI ?? DEFAULT_ORIGIN,
      input?.originJ ?? DEFAULT_ORIGIN
    );
    const state = this.stateFrom(input, seed, terrain);
    const vertexHeights = new VertexHeights(seed, terrain.originI, terrain.originJ);
    const plot = this.plotFrom(state, terrain, vertexHeights);
    this.hydrate(plot, terrain, vertexHeights);
    return { state, plot, vertexHeights, terrain };
  }

  private stateFrom(input: Partial<EconomyState> | undefined, seed: number, terrain: Terrain): EconomyState {
    return {
      seed,
      credits: input?.credits ?? STARTING_CREDITS,
      day: input?.day ?? 1,
      founded: input?.founded ?? false,
      fish: input?.fish ?? 0,
      nextId: input?.nextId ?? 1,
      buildings: input?.buildings ?? [],
      tiles: input?.tiles ?? [],
      originI: terrain.originI,
      originJ: terrain.originJ,
      concrete: input?.concrete ?? [],
      plazas: input?.plazas ?? [],
      flats: input?.flats ?? [],
      pending: input?.pending ?? null,
      people: input?.people ?? [],
    };
  }

  private plotFrom(state: EconomyState, terrain: Terrain, vertexHeights: VertexHeights): Plot {
    return {
      terrain,
      state,
      occ: new Uint8Array(WORLD_SIZE * WORLD_SIZE),
      plazaBits: new Uint8Array(WORLD_SIZE * WORLD_SIZE),
      bids: new Int32Array(WORLD_SIZE * WORLD_SIZE),
      vheights: vertexHeights,
    };
  }

  private hydrate(plot: Plot, terrain: Terrain, vertexHeights: VertexHeights): void {
    for (const idx of plot.state.plazas) plot.plazaBits[idx] = 1;
    for (const building of plot.state.buildings) stampFootprint(plot, building);
    this.restoreTiles(plot.state, terrain);
    this.applyFlats(plot.state.flats, terrain);
    vertexHeights.replay(plot.state.buildings, terrain.tiles);
  }

  private restoreTiles(state: EconomyState, terrain: Terrain): void {
    if (state.tiles.length === WORLD_SIZE * WORLD_SIZE) terrain.tiles.set(state.tiles);
  }

  private applyFlats(flats: FlatPatch[], terrain: Terrain): void {
    for (const flat of flats) this.applyFlat(flat, terrain);
  }

  private applyFlat(flat: FlatPatch, terrain: Terrain): void {
    const x0 = Math.max(0, flat.x - terrain.originI);
    const y0 = Math.max(0, flat.y - terrain.originJ);
    const x1 = Math.min(WORLD_SIZE - 1, flat.x - terrain.originI + flat.w - 1);
    const y1 = Math.min(WORLD_SIZE - 1, flat.y - terrain.originJ + flat.d - 1);
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const idx = y * WORLD_SIZE + x;
        terrain.heights[idx] = Math.min(terrain.heights[idx], flat.z);
      }
    }
  }
}

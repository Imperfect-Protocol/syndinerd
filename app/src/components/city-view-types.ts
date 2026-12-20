import type { Building, BuildingKind } from "@/lib/economy/god";
import type { Terrain, FlatPatch } from "@/lib/world/terrain";
import type { FrameTimings, RenderTimings } from "@/render/world-view";

export interface Props {
  terrain: Terrain;
  founded: boolean;
  buildings: Building[];
  flats: FlatPatch[];
  tilesVersion: number;
  onPlace: (globalI: number, globalJ: number, claimI: number, claimJ: number) => void;
  /** The numbers shown in a hover balloon: given the object id the index
   *  map resolved under the cursor, the economy answers with that
   *  building's lines (or null). */
  inspect?: (objectId: number) => string | null;
}

export interface PlacementPreview {
  ok: boolean;
  aux: Array<[number, number]>;
  tiles?: Array<[number, number]>;
}

export interface FeatureState {
  key: string;
  label: string;
  on: boolean;
}

export interface GraphicsSettingsState {
  features: FeatureState[];
  kernelEnabled: boolean;
  kernelSize: 1 | 3 | 5;
  lightResEnabled: boolean;
  lightResDivisor: 1 | 2 | 4;
  animationEnabled: boolean;
  animationRate: number;
  shadow: number;
  light: number;
  fps: number;
}

export interface CityViewHandle {
  centre(): void;
  goto(x: number, y: number): void;
  startFlyby(): void;
  stopFlyby(): void;
  timeFullRender(): Promise<RenderTimings | null>;
  timeFlyby(): Promise<FrameTimings | null>;
  focus(): [number, number];
  featureStates(): FeatureState[];
  graphicsSettings(): GraphicsSettingsState;
  setKernelSmoothing(enabled: boolean, size: 1 | 3 | 5): void;
  setLightResolution(enabled: boolean, divisor: 1 | 2 | 4): void;
  setAnimation(enabled: boolean, rate: number): void;
  setShadow(value: number): void;
  setLightPower(percent: number): void;
  getViewYaw(): number;
  getViewElevation(): number;
  beginPlacement(
    kind: BuildingKind,
    rot: number,
    preview?: (tiles: Array<[number, number]>) => PlacementPreview | null
  ): void;
  cancelPlacement(): void;
  isPlacing(): boolean;
  setDebugMap(name: string): void;
  setPatchHeights(heights: ArrayLike<number>): void;
  setFeature(name: string, on: boolean): string;
  featureCaps(): string;
  claimOrigin(): [number, number];
  getDebugMap(): string;
  celebratePlacement(building: Building, cost: number): void;
}

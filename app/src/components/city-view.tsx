"use client";

import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import { WorldView } from "@/render/world-view";
import { DEFAULT_ELEVATION } from "@/render/view-model";
import { Terrain } from "@/lib/world/terrain";
import { Building, BuildingKind } from "@/lib/economy/god";
import type { FlatPatch } from "@/lib/world/terrain";
import { rotatedFootprint, rulesFor } from "@/buildings/registry";
import { frontPlazaTiles, roadStripTiles } from "@/buildings/geometry";

interface Props {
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
  /** Current camera focus in world tile coords (rounded). */
  focus(): [number, number];
  /** Current graphics-effect checkbox states for the settings panel. */
  featureStates(): FeatureState[];
  graphicsSettings(): GraphicsSettingsState;
  setKernelSmoothing(enabled: boolean, size: 1 | 3 | 5): void;
  setLightResolution(enabled: boolean, divisor: 1 | 2 | 4): void;
  setAnimation(enabled: boolean, rate: number): void;
  setShadow(value: number): void;
  setLightPower(percent: number): void;
  /** Current camera yaw in radians (for the compass rose). */
  getViewYaw(): number;
  /** Current camera elevation in radians (for the compass rose). */
  getViewElevation(): number;
  beginPlacement(kind: BuildingKind, rot: number, preview?: (tiles: Array<[number, number]>) => PlacementPreview | null): void;
  cancelPlacement(): void;
  isPlacing(): boolean;
  /** Switch the ground shader to a /show debug map ("composite" or any key
   *  of DEBUG_MAPS). Unknown names fall back to a hash color. */
  setDebugMap(name: string): void;
  /** Upload a 48×48 patch heightmap for /show serverheightmap (server
   *  download) or /show clientheightmap (the client's own law). */
  setPatchHeights(heights: ArrayLike<number>): void;
  /** Toggle a rendering feature; returns the God's reply. */
  setFeature(name: string, on: boolean): string;
  /** The feature toggles, one line each — /show caps. */
  featureCaps(): string;
  /** The claim window's global origin — the highlighted 48×48 patch
   *  (follows the view before founding, pinned after). */
  claimOrigin(): [number, number];
  /** The active debug map name ("composite" when normal). */
  getDebugMap(): string;
  /** Animate a just-placed building: floating cost balloon and tile glow. */
  celebratePlacement(building: Building, cost: number): void;
}

/** The balloon's text with its numerals in gold — the same emphasis the
 *  chat console gives a key figure in <strong>. */
function BalloonNumbers({ text }: { text: string }) {
  return (
    <>
      {text.split(/(\d+)/g).map((part, n) =>
        /^\d/.test(part) ? (
          <span key={n} className="balloon-number">{part}</span>
        ) : (
          part
        )
      )}
    </>
  );
}

const CityView = forwardRef<CityViewHandle, Props>(function CityView(
  { terrain, founded, buildings, flats, tilesVersion, onPlace, inspect },
  ref
) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const viewRef = useRef<WorldView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [rendering, setRendering] = useState(true);
  /** The hover balloon: the building's numbers, following the cursor. */
  const [balloon, setBalloon] = useState<{ text: string; x: number; y: number } | null>(null);
  const [costFloats, setCostFloats] = useState<Array<{ id: number; x: number; y: number; text: string }>>([]);
  const costId = useRef(0);
  const costTimers = useRef<number[]>([]);
  useEffect(() => () => {
    for (const timer of costTimers.current) window.clearTimeout(timer);
    costTimers.current = [];
  }, []);
  const inspectRef = useRef(inspect);
  inspectRef.current = inspect;
  /** Bumped once the GPU view exists — the sync effects below depend on
   *  it, so a founding that races GPU start-up is re-applied. */
  const [viewReady, setViewReady] = useState(0);

  // latest props for the async GPU start-up and pointer callbacks (the
  // create effect's closure must not go stale)
  const terrainRef = useRef(terrain);
  terrainRef.current = terrain;
  const foundedRef = useRef(founded);
  foundedRef.current = founded;
  const buildingsRef = useRef(buildings);
  buildingsRef.current = buildings;
  const flatsRef = useRef(flats);
  flatsRef.current = flats;
  const onPlaceRef = useRef(onPlace);
  onPlaceRef.current = onPlace;

  const handlePlace = useRef(
    (globalI: number, globalJ: number, claimI: number, claimJ: number) => {
      viewRef.current?.cancelPlacement();
      onPlaceRef.current(globalI, globalJ, claimI, claimJ);
    }
  );

  useImperativeHandle(ref, () => ({
    centre: () => viewRef.current?.centre(),
    goto: (x, y) => viewRef.current?.goto(x, y),
    focus: () => viewRef.current?.focus() ?? [0, 0],
    featureStates: () => viewRef.current?.featureStates() ?? [],
    graphicsSettings: () => viewRef.current?.graphicsSettings() ?? {
      features: [],
      kernelEnabled: true, kernelSize: 3,
      lightResEnabled: true, lightResDivisor: 2,
      animationEnabled: true, animationRate: 25,
      shadow: 76, light: 64, fps: 0,
    },
    setKernelSmoothing: (enabled, size) => viewRef.current?.setKernelSmoothing(enabled, size),
    setLightResolution: (enabled, divisor) => viewRef.current?.setLightResolution(enabled, divisor),
    setAnimation: (enabled, rate) => viewRef.current?.setAnimation(enabled, rate),
    setShadow: (value) => viewRef.current?.setShadow(value),
    setLightPower: (percent) => viewRef.current?.setLightPower(percent),
    getViewYaw: () => viewRef.current?.viewYaw() ?? -Math.PI / 4,
    getViewElevation: () => viewRef.current?.viewElevation() ?? DEFAULT_ELEVATION,
    beginPlacement: (kind, rot, preview) =>
      viewRef.current?.beginPlacement(kind, rot, (gi, gj, ci, cj) => handlePlace.current(gi, gj, ci, cj), preview),
    cancelPlacement: () => viewRef.current?.cancelPlacement(),
    isPlacing: () => viewRef.current?.isPlacing() ?? false,
    setDebugMap: (name) => viewRef.current?.setDebugMap(name),
    setPatchHeights: (heights) => viewRef.current?.setPatchHeights(heights),
    setFeature: (name, on) => viewRef.current?.setFeature(name, on) ?? "The GPU world is not ready yet.",
    featureCaps: () => viewRef.current?.featureCaps() ?? "The GPU world is not ready yet.",
    claimOrigin: () => viewRef.current?.claimOrigin() ?? [0, 0],
    getDebugMap: () => viewRef.current?.getDebugMap() ?? "composite",
    celebratePlacement: (building, cost) => {
      const t = terrainRef.current;
      const oi = t.originI;
      const oj = t.originJ;
      const kind = building.kind as BuildingKind;
      const [rw, rh] = rotatedFootprint(kind, building.rot);
      const tiles: Array<[number, number]> = [];
      for (let j = 0; j < rh; j++) {
        for (let i = 0; i < rw; i++) tiles.push([oi + building.i + i, oj + building.j + j]);
      }
      const aux: Array<[number, number]> = [];
      if (!rulesFor(kind).onWater) {
        const spot = { i: building.i, j: building.j, rot: building.rot };
        for (const [x, y] of frontPlazaTiles(spot, rw, rh)) aux.push([oi + x, oj + y]);
        for (const [x, y] of roadStripTiles(spot, rw, rh)) aux.push([oi + x, oj + y]);
      }
      viewRef.current?.flashPlacement(tiles, aux);
      const pt = viewRef.current?.projectTile(oi + building.i + rw / 2, oj + building.j + rh / 2);
      if (!pt) return;
      const id = ++costId.current;
      setCostFloats((prev) => [...prev, {
        id, x: pt[0], y: pt[1], text: `$${cost.toLocaleString("en-US")}`,
      }]);
      const timer = window.setTimeout(() => {
        setCostFloats((prev) => prev.filter((f) => f.id !== id));
        costTimers.current = costTimers.current.filter((t) => t !== timer);
      }, 3000);
      costTimers.current.push(timer);
    },
  }), []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let raf = 0;
    let cancelled = false;
    let observer: ResizeObserver | null = null;

    const loop = (now: number) => {
      viewRef.current?.render(now);
      raf = requestAnimationFrame(loop);
    };

    WorldView.create(canvas, terrainRef.current, foundedRef.current)
      .then((result) => {
        if (typeof result === "string") {
          setError(result);
          setRendering(false);
          return;
        }
        if (cancelled) {
          result.destroy();
          return;
        }
        viewRef.current = result;
        // Centre immediately so first paint is not at a stale origin.
        result.centre();
        setViewReady((v) => v + 1); // the sync effects below now have a view
        result.onInspect = (objectId, cx, cy) => {
          if (objectId < 1 || !inspectRef.current) { setBalloon(null); return; }
          const text = inspectRef.current(objectId);
          setBalloon(text ? { text, x: cx, y: cy } : null);
        };
        observer = new ResizeObserver(() => result.render(performance.now()));
        observer.observe(canvas);
        result.render(performance.now());
        raf = requestAnimationFrame(() => {
          if (!cancelled) setRendering(false);
          loop(performance.now());
        });
      })
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : String(err));
        setRendering(false);
      });

    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      observer?.disconnect();
      viewRef.current?.destroy();
      viewRef.current = null;
    };
  }, []);

  useEffect(() => {
    viewRef.current?.setFlats(flats, terrain.originI, terrain.originJ);
  }, [flats, terrain, viewReady]);

  useEffect(() => {
    viewRef.current?.setBuildings(buildings);
  }, [buildings, viewReady]);



  // founding moves the terrain window; every tile edit replaces the plot.
  // Centre once on initial load. If state arrives async (Convex), the first
  // sync may be the default unfounded world; when a founded city arrives,
  // centre on it once.
  const didInitialCentre = useRef(false);
  const centredFounded = useRef(false);
  useEffect(() => {
    viewRef.current?.setTerrain(terrain, founded);
    if (viewReady > 0) {
      if (founded && !centredFounded.current) {
        viewRef.current?.centre();
        centredFounded.current = true;
        didInitialCentre.current = true;
      } else if (!didInitialCentre.current) {
        viewRef.current?.centre();
        didInitialCentre.current = true;
      }
    }
  }, [terrain, founded, tilesVersion, viewReady]);

  return (
    <>
      <canvas ref={canvasRef} className="world-canvas" />
      {rendering && !error && (
        <div className="world-loading" role="status" aria-live="polite">
          <div className="world-loading-inner">
            <div className="world-loading-ring" aria-hidden="true" />
            <p className="world-loading-title">Rendering the world…</p>
            <p className="world-loading-sub">Preparing terrain, textures and lighting</p>
          </div>
        </div>
      )}
      {balloon && (
        <div className="building-balloon" style={{ left: balloon.x + 16, top: balloon.y + 16 }}>
          <BalloonNumbers text={balloon.text} />
        </div>
      )}
      {costFloats.map((f) => (
        <div key={f.id} className="placement-cost" style={{ left: f.x, top: f.y }}>
          {f.text}
        </div>
      ))}
      {error && (
        <div className="world-fallback">
          <div>
            <p><strong>The GPU world cannot start here.</strong></p>
            <p>{error}</p>
            <p>SyndiNERD renders with WebGPU — Chrome/Edge 113+, Safari 18+, or Firefox with WebGPU enabled.</p>
          </div>
        </div>
      )}
    </>
  );
});

export default CityView;

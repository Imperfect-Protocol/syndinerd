import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import { WorldView } from "@/render/world-view";
import { DEFAULT_ELEVATION } from "@/render/view-model";
import { rotatedFootprint, rulesFor } from "@/buildings/registry";
import { frontPlazaTiles, roadStripTiles } from "@/buildings/geometry";
import type { Building, BuildingKind } from "@/lib/economy/god";
import { BalloonNumbers } from "@/components/building-balloon";
import { CostFloats, WorldFallback, WorldLoading, type CostFloat } from "@/components/world-overlays";
import type { CityViewHandle, GraphicsSettingsState, Props } from "@/components/city-view-types";

export type {
  CityViewHandle, FeatureState, GraphicsSettingsState, PlacementPreview, Props,
} from "@/components/city-view-types";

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
  const [costFloats, setCostFloats] = useState<CostFloat[]>([]);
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
    startFlyby: () => viewRef.current?.startFlyby(),
    stopFlyby: () => viewRef.current?.stopFlyby(),
    timeFullRender: () => (viewRef.current ? viewRef.current.timeFullRender() : Promise.resolve(null)),
    timeFlyby: () => (viewRef.current ? viewRef.current.timeFlyby() : Promise.resolve(null)),
    focus: () => viewRef.current?.focus() ?? [0, 0],
    featureStates: () => viewRef.current?.featureStates() ?? [],
    graphicsSettings: () => viewRef.current?.graphicsSettings() ?? {
      features: [],
      kernelEnabled: true, kernelSize: 3,
      lightResEnabled: true, lightResDivisor: 2,
      animationEnabled: true, animationRate: 25,
      shadow: 100, light: 80, fps: 0,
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
      {rendering && !error && <WorldLoading />}
      {balloon && (
        <div className="building-balloon" style={{ left: balloon.x + 16, top: balloon.y + 16 }}>
          <BalloonNumbers text={balloon.text} />
        </div>
      )}
      <CostFloats floats={costFloats} />
      {error && <WorldFallback error={error} />}
    </>
  );
});

export default CityView;

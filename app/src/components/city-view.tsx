"use client";

import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import { WorldView } from "@/render/world-view";
import { Terrain } from "@/lib/world/terrain";
import { Building } from "@/lib/economy/god";

interface Props {
  terrain: Terrain;
  buildings: Building[];
  tilesVersion: number;
}

export interface CityViewHandle {
  centre(): void;
}

const CityView = forwardRef<CityViewHandle, Props>(function CityView({ terrain, buildings, tilesVersion }, ref) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const viewRef = useRef<WorldView | null>(null);
  const [error, setError] = useState<string | null>(null);

  // latest buildings for the async GPU start-up (the create effect's
  // closure must not go stale)
  const buildingsRef = useRef(buildings);
  buildingsRef.current = buildings;

  useImperativeHandle(ref, () => ({ centre: () => viewRef.current?.centre() }), []);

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

    WorldView.create(canvas, terrain)
      .then((result) => {
        if (typeof result === "string") {
          setError(result);
          return;
        }
        if (cancelled) {
          result.destroy();
          return;
        }
        viewRef.current = result;
        result.setBuildings(buildingsRef.current);
        observer = new ResizeObserver(() => result.render(performance.now()));
        observer.observe(canvas);
        raf = requestAnimationFrame(loop);
      })
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : String(err));
      });

    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      observer?.disconnect();
      viewRef.current?.destroy();
      viewRef.current = null;
    };
  }, [terrain]);

  useEffect(() => {
    viewRef.current?.setBuildings(buildings);
  }, [buildings]);

  useEffect(() => {
    if (tilesVersion > 0) viewRef.current?.updateTiles(terrain.tiles);
  }, [tilesVersion, terrain]);

  return (
    <>
      <canvas ref={canvasRef} className="world-canvas" />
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

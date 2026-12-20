export interface CostFloat {
  id: number;
  x: number;
  y: number;
  text: string;
}

export function WorldLoading() {
  return (
    <div className="world-loading" role="status" aria-live="polite">
      <div className="world-loading-inner">
        <div className="world-loading-ring" aria-hidden="true" />
        <p className="world-loading-title">Rendering the world…</p>
        <p className="world-loading-sub">Preparing terrain, textures and lighting</p>
      </div>
    </div>
  );
}

export function CostFloats({ floats }: { floats: CostFloat[] }) {
  return (
    <>
      {floats.map((f) => (
        <div key={f.id} className="placement-cost" style={{ left: f.x, top: f.y }}>
          {f.text}
        </div>
      ))}
    </>
  );
}

export function WorldFallback({ error }: { error: string }) {
  return (
    <div className="world-fallback">
      <div>
        <p><strong>The GPU world cannot start here.</strong></p>
        <p>{error}</p>
        <p>SyndiNERD renders with WebGPU — Chrome/Edge 113+, Safari 18+, or Firefox with WebGPU enabled.</p>
      </div>
    </div>
  );
}

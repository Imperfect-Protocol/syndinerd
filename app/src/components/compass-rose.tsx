"use client";

import { useEffect, useState } from "react";
import { DEFAULT_ELEVATION } from "@/render/view-model";

const CARDINALS: Array<{ label: string; dx: number; dy: number; north?: boolean }> = [
  { label: "N", dx: 0, dy: -1, north: true },
  { label: "E", dx: 1, dy: 0 },
  { label: "S", dx: 0, dy: 1 },
  { label: "W", dx: -1, dy: 0 },
];

/** Project a world ground direction onto screen coordinates (x right,
 *  y down), normalised. World +X = east, +Y = south, north = -Y. */
function screenDir(dx: number, dy: number, yaw: number, elevation: number): [number, number] {
  const sin = Math.sin(yaw);
  const cos = Math.cos(yaw);
  const se = Math.sin(elevation);
  // Mirrored relative to the raw world-axis projection so the rose reads
  // clockwise N → E → S → W (west on the left of north).
  const sx = dx * sin - dy * cos;
  const syUp = -se * (dx * cos + dy * sin);
  const len = Math.hypot(sx, syUp) || 1;
  return [sx / len, -syUp / len];
}

export default function CompassRose({
  getYaw,
  getElevation,
}: {
  getYaw: () => number;
  getElevation: () => number;
}) {
  const [yaw, setYaw] = useState(-Math.PI / 4);
  const [elevation, setElevation] = useState(DEFAULT_ELEVATION);

  useEffect(() => {
    const tick = () => {
      setYaw(getYaw());
      setElevation(getElevation());
    };
    tick();
    const id = window.setInterval(tick, 80);
    return () => window.clearInterval(id);
  }, [getYaw, getElevation]);

  const center = 36;
  const ringRadius = 31;
  const labelRadius = 22;
  const [nx, ny] = screenDir(0, -1, yaw, elevation);

  return (
    <div className="compass-rose" aria-label="Compass rose" title="Hold Ctrl and drag the map to rotate and tilt the view">
      <svg viewBox="0 0 72 72" width="72" height="72" role="img" aria-label="Compass">
        <circle cx={center} cy={center} r={ringRadius} className="compass-ring" />
        <circle cx={center} cy={center} r={ringRadius - 4} className="compass-ring inner" />
        {Array.from({ length: 8 }, (_, i) => {
          const a = (i / 8) * Math.PI * 2;
          const r0 = ringRadius - 4;
          const r1 = ringRadius - (i % 2 === 0 ? 0 : 2);
          return (
            <line
              key={i}
              x1={center + Math.sin(a) * r0}
              y1={center - Math.cos(a) * r0}
              x2={center + Math.sin(a) * r1}
              y2={center - Math.cos(a) * r1}
              className="compass-tick"
            />
          );
        })}
        <line
          x1={center}
          y1={center}
          x2={center + nx * 17}
          y2={center + ny * 17}
          className="compass-needle"
        />
        <line
          x1={center}
          y1={center}
          x2={center - nx * 11}
          y2={center - ny * 11}
          className="compass-tail"
        />
        <circle cx={center} cy={center} r={2.6} className="compass-hub" />
        {CARDINALS.map(({ label, dx, dy, north }) => {
          const [px, py] = screenDir(dx, dy, yaw, elevation);
          return (
            <text
              key={label}
              x={center + px * labelRadius}
              y={center + py * labelRadius}
              textAnchor="middle"
              dominantBaseline="central"
              className={north ? "compass-label north" : "compass-label"}
            >
              {label}
            </text>
          );
        })}
      </svg>
    </div>
  );
}

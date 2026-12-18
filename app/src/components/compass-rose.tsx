"use client";

import { useEffect, useState } from "react";

/** IsoCamera's fixed elevation sine (1/√3): the XY part of its up axis
 *  is scaled by this, so horizontal world directions project with the
 *  same squash on screen. */
const ELEV_SIN = Math.sin(Math.asin(Math.sqrt(1 / 3)));

const CARDINALS: Array<{ label: string; dx: number; dy: number; north?: boolean }> = [
  { label: "N", dx: 0, dy: -1, north: true },
  { label: "E", dx: 1, dy: 0 },
  { label: "S", dx: 0, dy: 1 },
  { label: "W", dx: -1, dy: 0 },
];

/** Project a world ground direction onto screen coordinates (x right,
 *  y down), normalised. World +X = east, +Y = south, north = -Y. */
function screenDir(dx: number, dy: number, yaw: number): [number, number] {
  const sin = Math.sin(yaw);
  const cos = Math.cos(yaw);
  const sx = -dx * sin + dy * cos;
  const syUp = -ELEV_SIN * (dx * cos + dy * sin);
  const len = Math.hypot(sx, syUp) || 1;
  return [sx / len, -syUp / len];
}

export default function CompassRose({ getYaw }: { getYaw: () => number }) {
  const [yaw, setYaw] = useState(-Math.PI / 4);

  useEffect(() => {
    const tick = () => setYaw(getYaw());
    tick();
    const id = window.setInterval(tick, 80);
    return () => window.clearInterval(id);
  }, [getYaw]);

  const center = 36;
  const ringRadius = 31;
  const labelRadius = 22;
  const [nx, ny] = screenDir(0, -1, yaw);

  return (
    <div className="compass-rose" aria-label="Compass rose" title="Hold Ctrl and drag the map to rotate the view">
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
          const [px, py] = screenDir(dx, dy, yaw);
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

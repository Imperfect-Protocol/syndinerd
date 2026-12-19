"use client";

import type { GraphicsSettingsState } from "@/components/city-view";

interface Props {
  open: boolean;
  settings: GraphicsSettingsState;
  onToggle: (key: string, on: boolean) => void;
  onKernel: (enabled: boolean, size: 1 | 3 | 5) => void;
  onLightRes: (enabled: boolean, divisor: 1 | 2 | 4) => void;
}

const KERNEL_SIZES: Array<1 | 3 | 5> = [1, 3, 5];
const RES_DIVISORS: Array<1 | 2 | 4> = [1, 2, 4];
const RES_LABELS: Record<1 | 2 | 4, string> = { 1: "1x1 full", 2: "2x2 half", 4: "4x4 quarter" };

/** Sliding graphics-settings panel below the navbar. */
export default function SettingsPanel({
  open, settings, onToggle, onKernel, onLightRes,
}: Props) {
  const kernelIndex = Math.max(0, KERNEL_SIZES.indexOf(settings.kernelSize));
  const resIndex = Math.max(0, RES_DIVISORS.indexOf(settings.lightResDivisor));
  const effectiveKernel = settings.kernelEnabled ? settings.kernelSize : 1;
  const effectiveRes = settings.lightResEnabled ? settings.lightResDivisor : 1;

  return (
    <div className={open ? "settings-panel open" : "settings-panel"} aria-hidden={!open}>
      <div className="settings-head">
        <span className="settings-title">Graphics</span>
        <span className="settings-sub">live toggles</span>
      </div>
      <div className="settings-list">
        {settings.features.map((feature) => (
          <label key={feature.key} className="settings-row">
            <input
              type="checkbox"
              checked={feature.on}
              onChange={(event) => onToggle(feature.key, event.target.checked)}
              tabIndex={open ? 0 : -1}
            />
            <span className="settings-label">{feature.label}</span>
          </label>
        ))}
      </div>
      <div className="settings-divider" />
      <label className="settings-row">
        <input
          type="checkbox"
          checked={settings.kernelEnabled}
          onChange={(event) => onKernel(event.target.checked, settings.kernelSize)}
          tabIndex={open ? 0 : -1}
        />
        <span className="settings-label">Kernel smoothing</span>
      </label>
      <div className="settings-slider-row">
        <input
          type="range"
          min={0}
          max={2}
          step={1}
          value={kernelIndex}
          disabled={!settings.kernelEnabled}
          onChange={(event) => onKernel(settings.kernelEnabled, KERNEL_SIZES[Number(event.target.value)])}
          aria-label="Convolution kernel size"
          aria-valuetext={`${effectiveKernel}x${effectiveKernel}`}
        />
        <span className="settings-slider-balloon" role="tooltip">
          {effectiveKernel}x{effectiveKernel}
        </span>
      </div>
      <label className="settings-row">
        <input
          type="checkbox"
          checked={settings.lightResEnabled}
          onChange={(event) => onLightRes(event.target.checked, settings.lightResDivisor)}
          tabIndex={open ? 0 : -1}
        />
        <span className="settings-label">Light FX resolution</span>
      </label>
      <div className="settings-slider-row">
        <input
          type="range"
          min={0}
          max={2}
          step={1}
          value={resIndex}
          disabled={!settings.lightResEnabled}
          onChange={(event) => onLightRes(settings.lightResEnabled, RES_DIVISORS[Number(event.target.value)])}
          aria-label="Light effect resolution"
          aria-valuetext={RES_LABELS[effectiveRes]}
        />
        <span className="settings-slider-balloon" role="tooltip">
          {RES_LABELS[effectiveRes]}
        </span>
      </div>
    </div>
  );
}

"use client";

import { useEffect, useState, type KeyboardEvent } from "react";
import type { GraphicsSettingsState } from "@/components/city-view";

interface Props {
  open: boolean;
  settings: GraphicsSettingsState;
  onToggle: (key: string, on: boolean) => void;
  onKernel: (enabled: boolean, size: 1 | 3 | 5) => void;
  onLightRes: (enabled: boolean, divisor: 1 | 2 | 4) => void;
}

const KERNEL_SIZES: Array<1 | 3 | 5> = [1, 3, 5];
// Slider runs coarse → fine: 4x4 quarter, 2x2 half, 1x1 full.
const RES_DIVISORS: Array<1 | 2 | 4> = [4, 2, 1];
const RES_LABELS: Record<1 | 2 | 4, string> = { 1: "1x1 full", 2: "2x2 half", 4: "4x4 quarter" };

/** Sliding graphics-settings panel below the navbar. */
export default function SettingsPanel({
  open, settings, onToggle, onKernel, onLightRes,
}: Props) {
  const [kernelDraft, setKernelDraft] = useState<number | null>(null);
  const [resDraft, setResDraft] = useState<number | null>(null);
  const kernelIndex = kernelDraft ?? Math.max(0, KERNEL_SIZES.indexOf(settings.kernelSize));
  const resIndex = resDraft ?? Math.max(0, RES_DIVISORS.indexOf(settings.lightResDivisor));
  const effectiveKernel = settings.kernelEnabled ? KERNEL_SIZES[kernelIndex] : 1;
  const effectiveRes = settings.lightResEnabled ? RES_DIVISORS[resIndex] : 1;
  const commitKernel = (index: number): void => {
    setKernelDraft(null);
    onKernel(settings.kernelEnabled, KERNEL_SIZES[index]);
  };
  const commitRes = (index: number): void => {
    setResDraft(null);
    onLightRes(settings.lightResEnabled, RES_DIVISORS[index]);
  };
  const onSliderKeyUp = (event: KeyboardEvent<HTMLInputElement>, commit: (index: number) => void): void => {
    if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End", "PageUp", "PageDown"].includes(event.key)) {
      commit(Number(event.currentTarget.value));
    }
  };
  useEffect(() => {
    if (kernelDraft === null) return;
    const release = (): void => commitKernel(kernelDraft);
    window.addEventListener("pointerup", release, { once: true });
    window.addEventListener("pointercancel", release, { once: true });
    return () => {
      window.removeEventListener("pointerup", release);
      window.removeEventListener("pointercancel", release);
    };
  });
  useEffect(() => {
    if (resDraft === null) return;
    const release = (): void => commitRes(resDraft);
    window.addEventListener("pointerup", release, { once: true });
    window.addEventListener("pointercancel", release, { once: true });
    return () => {
      window.removeEventListener("pointerup", release);
      window.removeEventListener("pointercancel", release);
    };
  });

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
          onChange={(event) => setKernelDraft(Number(event.target.value))}
          onKeyUp={(event) => onSliderKeyUp(event, commitKernel)}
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
          onChange={(event) => setResDraft(Number(event.target.value))}
          onKeyUp={(event) => onSliderKeyUp(event, commitRes)}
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

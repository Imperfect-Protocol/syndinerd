"use client";

import { useEffect, useState, type KeyboardEvent } from "react";
import type { GraphicsSettingsState } from "@/components/city-view";
import { ANIMATION_RATES } from "@/render/render-config";

interface Props {
  open: boolean;
  settings: GraphicsSettingsState;
  onToggle: (key: string, on: boolean) => void;
  onKernel: (enabled: boolean, size: 1 | 3 | 5) => void;
  onLightRes: (enabled: boolean, divisor: 1 | 2 | 4) => void;
  onAnimation: (enabled: boolean, rate: number) => void;
  onShadow: (value: number) => void;
  onLightPower: (percent: number) => void;
}

const KERNEL_SIZES: Array<1 | 3 | 5> = [1, 3, 5];
// Slider runs coarse → fine: 4x4 quarter, 2x2 half, 1x1 full.
const RES_DIVISORS: Array<1 | 2 | 4> = [4, 2, 1];
const RES_LABELS: Record<1 | 2 | 4, string> = { 1: "1x1 full", 2: "2x2 half", 4: "4x4 quarter" };
const KEY_STEPS = ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End", "PageUp", "PageDown"];

interface SliderProps {
  value: number;
  min: number;
  max: number;
  step?: number;
  disabled?: boolean;
  ariaLabel: string;
  format: (value: number) => string;
  onCommit: (value: number) => void;
  tabIndex?: number;
}

/** Range slider that previews while dragging and applies on release. */
function SettingSlider({
  value, min, max, step = 1, disabled = false, ariaLabel, format, onCommit, tabIndex,
}: SliderProps) {
  const [draft, setDraft] = useState<number | null>(null);
  const current = draft ?? value;
  useEffect(() => {
    if (draft === null) return;
    const release = (): void => {
      setDraft(null);
      onCommit(draft);
    };
    window.addEventListener("pointerup", release, { once: true });
    window.addEventListener("pointercancel", release, { once: true });
    return () => {
      window.removeEventListener("pointerup", release);
      window.removeEventListener("pointercancel", release);
    };
  });
  const onKeyUp = (event: KeyboardEvent<HTMLInputElement>): void => {
    if (!KEY_STEPS.includes(event.key)) return;
    const next = Number(event.currentTarget.value);
    setDraft(null);
    onCommit(next);
  };
  const display = format(current);
  return (
    <div className="settings-slider-row">
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={current}
        disabled={disabled}
        onChange={(event) => setDraft(Number(event.target.value))}
        onKeyUp={onKeyUp}
        aria-label={ariaLabel}
        aria-valuetext={display}
        tabIndex={tabIndex}
      />
      <span className="settings-slider-balloon" role="tooltip">{display}</span>
    </div>
  );
}

/** Sliding graphics-settings panel below the navbar. */
export default function SettingsPanel({
  open, settings, onToggle, onKernel, onLightRes, onAnimation, onShadow, onLightPower,
}: Props) {
  const kernelIndex = Math.max(0, KERNEL_SIZES.indexOf(settings.kernelSize));
  const resIndex = Math.max(0, RES_DIVISORS.indexOf(settings.lightResDivisor));
  const animationIndex = Math.max(0, ANIMATION_RATES.indexOf(settings.animationRate));

  return (
    <div className={open ? "settings-panel open" : "settings-panel"} aria-hidden={!open}>
      <div className="settings-fps">
        <span>FPS</span>
        <span className="settings-fps-value">{Math.round(settings.fps)}</span>
      </div>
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
      <SettingSlider
        value={kernelIndex}
        min={0}
        max={2}
        disabled={!settings.kernelEnabled}
        ariaLabel="Convolution kernel size"
        format={(index) => {
          const size = settings.kernelEnabled ? KERNEL_SIZES[index] : 1;
          return `${size}x${size}`;
        }}
        onCommit={(index) => onKernel(settings.kernelEnabled, KERNEL_SIZES[index])}
        tabIndex={open ? 0 : -1}
      />
      <label className="settings-row">
        <input
          type="checkbox"
          checked={settings.lightResEnabled}
          onChange={(event) => onLightRes(event.target.checked, settings.lightResDivisor)}
          tabIndex={open ? 0 : -1}
        />
        <span className="settings-label">Light FX resolution</span>
      </label>
      <SettingSlider
        value={resIndex}
        min={0}
        max={2}
        disabled={!settings.lightResEnabled}
        ariaLabel="Light effect resolution"
        format={(index) => RES_LABELS[settings.lightResEnabled ? RES_DIVISORS[index] : 1]}
        onCommit={(index) => onLightRes(settings.lightResEnabled, RES_DIVISORS[index])}
        tabIndex={open ? 0 : -1}
      />
      <label className="settings-row">
        <input
          type="checkbox"
          checked={settings.animationEnabled}
          onChange={(event) => onAnimation(event.target.checked, settings.animationRate)}
          tabIndex={open ? 0 : -1}
        />
        <span className="settings-label">Animation</span>
      </label>
      <SettingSlider
        value={animationIndex}
        min={0}
        max={ANIMATION_RATES.length - 1}
        disabled={!settings.animationEnabled}
        ariaLabel="Animation framerate"
        format={(index) => `${settings.animationEnabled ? ANIMATION_RATES[index] : 0}%`}
        onCommit={(index) => onAnimation(settings.animationEnabled, ANIMATION_RATES[index])}
        tabIndex={open ? 0 : -1}
      />
      <div className="settings-row settings-row-static">
        <span className="settings-label">Shadow</span>
      </div>
      <SettingSlider
        value={settings.shadow}
        min={0}
        max={100}
        step={2}
        ariaLabel="Shadow strength"
        format={(value) => `${(100 - value) / 2}% ambient`}
        onCommit={onShadow}
        tabIndex={open ? 0 : -1}
      />
      <div className="settings-row settings-row-static">
        <span className="settings-label">Light</span>
      </div>
      <SettingSlider
        value={settings.light}
        min={10}
        max={80}
        ariaLabel="Radiosity light power"
        format={(value) => `${value}%`}
        onCommit={onLightPower}
        tabIndex={open ? 0 : -1}
      />
    </div>
  );
}

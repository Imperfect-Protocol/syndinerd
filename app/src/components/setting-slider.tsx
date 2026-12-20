"use client";

import { useEffect, useState, type KeyboardEvent } from "react";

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
export default function SettingSlider({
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


"use client";

import type { FeatureState } from "@/components/city-view";

interface Props {
  open: boolean;
  features: FeatureState[];
  onToggle: (key: string, on: boolean) => void;
}

/** Sliding graphics-settings panel below the navbar. */
export default function SettingsPanel({ open, features, onToggle }: Props) {
  return (
    <div className={open ? "settings-panel open" : "settings-panel"} aria-hidden={!open}>
      <div className="settings-head">
        <span className="settings-title">Graphics</span>
        <span className="settings-sub">live toggles</span>
      </div>
      <div className="settings-list">
        {features.map((feature) => (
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
    </div>
  );
}

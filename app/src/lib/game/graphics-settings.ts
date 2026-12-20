import type { GraphicsSettingsState } from "@/components/city-view-types";

/** Structural equality for the graphics-settings snapshot polled from
 *  the renderer, so unchanged polls do not trigger React re-renders. */
export function sameGraphicsSettings(a: GraphicsSettingsState, b: GraphicsSettingsState): boolean {
  if (a.kernelEnabled !== b.kernelEnabled || a.kernelSize !== b.kernelSize ||
    a.lightResEnabled !== b.lightResEnabled || a.lightResDivisor !== b.lightResDivisor ||
    a.animationEnabled !== b.animationEnabled || a.animationRate !== b.animationRate ||
    a.shadow !== b.shadow || a.light !== b.light || a.fps !== b.fps ||
    a.features.length !== b.features.length) {
    return false;
  }
  for (let i = 0; i < a.features.length; i++) {
    const left = a.features[i];
    const right = b.features[i];
    if (left.key !== right.key || left.label !== right.label || left.on !== right.on) return false;
  }
  return true;
}

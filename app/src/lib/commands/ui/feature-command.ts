import type { UiCommandWorld } from "./types";

/** `/enable|/disable <feature>` — live renderer feature toggles. */
export class FeatureCommand {
  run(feature: string, enable: boolean, world: UiCommandWorld): string[] {
    return [world.city?.setFeature(feature, enable) ?? "The GPU world is not ready yet."];
  }
}

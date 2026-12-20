import type { UiCommandWorld } from "./types";

/** `centre` — re-focus the camera on the town or world origin. */
export class CentreCommand {
  run(world: UiCommandWorld): string[] {
    world.city?.centre();
    const focus = world.city?.focus() ?? [0, 0];
    return [`Centred map at ${focus[0]}, ${focus[1]}.`];
  }
}

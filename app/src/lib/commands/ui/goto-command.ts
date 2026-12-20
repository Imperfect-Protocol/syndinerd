import type { UiCommandWorld } from "./types";

/** `goto x y` — move camera focus to a world tile coord. */
export class GotoCommand {
  run(x: number, y: number, world: UiCommandWorld): string[] {
    world.city?.goto(x, y);
    const focus = world.city?.focus() ?? [x, y];
    return [`Moved map to ${focus[0]}, ${focus[1]}.`];
  }
}

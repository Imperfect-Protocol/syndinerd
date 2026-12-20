import type { UiCommandWorld } from "./types";

/** `/demo [flyby|stop]` — scripted camera demos. */
export class DemoCommand {
  run(name: string, world: UiCommandWorld): string[] {
    if (!name) return ["Demos: `flyby` — a slow figure-eight flyby over the town; `stop` — end it and restore the camera."];
    if (name === "flyby") {
      if (!world.city) return ["The GPU world is not ready yet."];
      world.city.startFlyby();
      return ["The camera lifts off — a slow figure-eight flyby over the town. Say `/demo stop` or drag to take the controls back."];
    }
    if (name === "stop") {
      world.city?.stopFlyby();
      return ["Flyby stopped — back to building."];
    }
    return [`No demo called "${name}". Try \`/demo flyby\` or \`/demo stop\`.`];
  }
}

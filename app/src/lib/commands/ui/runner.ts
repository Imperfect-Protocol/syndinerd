import { CentreCommand } from "./centre-command";
import { DemoCommand } from "./demo-command";
import { FeatureCommand } from "./feature-command";
import { GotoCommand } from "./goto-command";
import { ShowCommand } from "./show-command";
import { TimeCommand } from "./time-command";
import type { UiCommand, UiCommandWorld } from "./types";

/** Runs a parsed UI command and returns the replies to append to chat. */
export class UiCommandRunner {
  private readonly show = new ShowCommand();
  private readonly feature = new FeatureCommand();
  private readonly centre = new CentreCommand();
  private readonly goto = new GotoCommand();
  private readonly demo = new DemoCommand();
  private readonly time = new TimeCommand();

  async run(command: UiCommand, world: UiCommandWorld): Promise<string[]> {
    switch (command.kind) {
      case "cancel":
        return [];
      case "show":
        return this.show.run(command.map, world);
      case "feature":
        return this.feature.run(command.feature, command.enable, world);
      case "centre":
        return this.centre.run(world);
      case "goto":
        return this.goto.run(command.x, command.y, world);
      case "demo":
        return this.demo.run(command.name, world);
      case "time":
        return this.time.run(command.target, world);
    }
  }
}

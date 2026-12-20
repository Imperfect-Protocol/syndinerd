/** Client-side UI command interception: `/show`, `/enable|/disable`,
 *  `centre`, `goto`, `/demo`, `/time` and `cancel`. Public facade over the
 *  ui/ command classes; never touches the economy. */
import { UiCommandParser } from "./ui/parser";
import { UiCommandRunner } from "./ui/runner";
import type { UiCommand, UiCommandWorld } from "./ui/types";

export type { UiCommand, UiCommandWorld } from "./ui/types";

const runner = new UiCommandRunner();

/** Parse a chat line as a UI command, or null when it is a God command. */
export function parseUiCommand(text: string): UiCommand | null {
  return UiCommandParser.parse(text);
}

/** Run a parsed UI command and return the replies to append to the chat. */
export function runUiCommand(cmd: UiCommand, world: UiCommandWorld): Promise<string[]> {
  return runner.run(cmd, world);
}

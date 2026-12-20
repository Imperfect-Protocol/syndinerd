import type { CommandContext } from "../commands/context";
import type { GodResult } from "../state";

export type CommandPredicate = (text: string) => boolean;
export type CommandHandler = (ctx: CommandContext, text: string) => GodResult;

/** One route in the God's command dispatcher (Strategy pattern). */
export class CommandRoute {
  constructor(
    private readonly predicate: CommandPredicate,
    private readonly handler: CommandHandler
  ) {}

  matches(text: string): boolean {
    return this.predicate(text);
  }

  run(ctx: CommandContext, text: string): GodResult {
    return this.handler(ctx, text);
  }
}

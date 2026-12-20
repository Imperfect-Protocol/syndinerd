import type { CommandContext } from "../commands/context";
import { normalize } from "../commands/parser";
import { advanceDay } from "../commands/advance";
import { buildFromText } from "../commands/build";
import { catalogue } from "../commands/catalogue";
import { beginFound } from "../commands/found";
import { quoteFromText } from "../commands/quote";
import { randomCity } from "../commands/random-city";
import { status } from "../commands/status";
import { say } from "../commands/format";
import type { GodResult } from "../state";
import { CommandRoute } from "./command-route";

/** Dispatches one chat command to the matching handler (Chain of
 *  Responsibility over explicit routes). */
export class CommandRouter {
  private readonly routes: CommandRoute[] = [
    new CommandRoute((text) => /(what|list).*(build|assets)|help|options/.test(text), catalogue),
    new CommandRoute(
      (text) => /random|surprise/.test(text) && /(town|settlement|build|found|start|create|make)/.test(text),
      randomCity
    ),
    new CommandRoute(
      (text) => /(build|construct|place|erect|raise|found|create|make).*(town ?hall|city ?hall)|\bfound\b.*\btown\b/.test(text),
      beginFound
    ),
    new CommandRoute((text) => /(how much|cost|price|quote)/.test(text), quoteFromText),
    new CommandRoute(
      (text) => /^(build|confirm|yes|do it|approved?)[.!?]*$/.test(text),
      () => say("Name the thing and it rises — `build a house`, or `build a random town`. Ask `how much for …` first if you like.")
    ),
    new CommandRoute((text) => /(build|construct|place|erect|raise)/.test(text), buildFromText),
    new CommandRoute((text) => /(advance|next day|new day|run day|end day)/.test(text), advanceDay),
    new CommandRoute(
      (text) => /(status|report|ledger|how.*(town|economy)|population)/.test(text),
      status
    ),
  ];

  constructor(private readonly ctx: CommandContext) {}

  dispatch(rawText: string): GodResult {
    const text = normalize(rawText);
    if (!text) return say("Speak, and I shall answer. Ask `what can I build?` to begin.");
    this.ctx.plot.state.pending = null;
    for (const route of this.routes) {
      if (route.matches(text)) return route.run(this.ctx, text);
    }
    return say(
      "I am the Artificial God of this coast. I quote, I build, I keep the ledger. Try `build town hall`, then click a spot on the map."
    );
  }
}

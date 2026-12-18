import { describe, expect, it } from "vitest";
import { God } from "../src/lib/economy/god";
import snapshot from "./fixtures/commands-snapshot.json";

/** The command-script snapshot: a fixed-seed town runs every command
 *  family (catalogue, quote, found, build select/coords/auto, advance,
 *  status, random town, fallback) and the click flow (placeAt). Replies
 *  must stay byte-identical across refactors (R1-3 commands/). */

function runScript(): Array<{ command: string; reply: string; placed?: string }> {
  const god = new God({ seed: 12345 });
  const out: Array<{ command: string; reply: string; placed?: string }> = [];
  const say = (command: string) => {
    const r = god.handle(command);
    out.push({
      command,
      reply: r.reply,
      ...(r.effects.placed
        ? { placed: `${r.effects.placed.kind}@${r.effects.placed.i},${r.effects.placed.j}r${r.effects.placed.rot}` }
        : {}),
    });
  };
  for (const c of [
    "what can I build?",
    "how much for a market?",
    "build town hall",
    "build town hall at 1 1",
    "build town hall at 2 2",
    "build house at 12 12",
    "advance day",
    "advance day",
    "status",
    "build dock",
    "build dock at 9 4",
    "build house at 10 10",
    "build fishboat",
    "build a house at the coast",
    "advance day",
    "build a random town",
    "what is the meaning of life",
  ]) say(c);
  return out;
}

function runClickScript(): Array<{ command: string; reply: string }> {
  const god = new God({ seed: 12345 });
  const out: Array<{ command: string; reply: string }> = [];
  const push = (command: string, reply: string) => out.push({ command, reply });
  push("placeAt (nothing pending)", god.placeAt(0, 0, 41, 0).reply);
  push("build town hall", god.handle("build town hall").reply);
  push("placeAt found (41,0)", god.placeAt(0, 0, 41, 0).reply);
  push("build house", god.handle("build house").reply);
  push("placeAt house (34,11)", god.placeAt(0, 0, 34, 11).reply);
  return out;
}

describe("command replies snapshot", () => {
  it("the command script replies byte-identically", () => {
    expect(runScript()).toEqual(snapshot.script);
  });

  it("the click-placement script replies byte-identically", () => {
    expect(runClickScript()).toEqual(snapshot.clicks);
  });
});

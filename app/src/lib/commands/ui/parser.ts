import type { UiCommand } from "./types";

/** Parse a chat line as a UI command, or null when it is a God command. */
export class UiCommandParser {
  static parse(text: string): UiCommand | null {
    const t = text.trim();
    if (/^(cancel|esc|escape)$/i.test(t)) return { kind: "cancel" };
    const show = t.match(/^\/show(?:\s+(\S+))?\s*$/i);
    if (show) return { kind: "show", map: (show[1] ?? "").toLowerCase() };
    const toggle = t.match(/^\/(enable|disable)\s+(.+)$/i);
    if (toggle) {
      return { kind: "feature", feature: toggle[2].trim(), enable: toggle[1].toLowerCase() === "enable" };
    }
    if (/^(centre|center)$/i.test(t)) return { kind: "centre" };
    const go = t.match(/^(?:goto|go ?to)\s+(-?\d+)[,\s]+(-?\d+)$/i);
    if (go) return { kind: "goto", x: Number(go[1]), y: Number(go[2]) };
    const demo = t.match(/^\/demo(?:\s+(\S+))?\s*$/i);
    if (demo) return { kind: "demo", name: (demo[1] ?? "").toLowerCase() };
    const time = t.match(/^\/time(?:\s+(\S+))?\s*$/i);
    if (time) return { kind: "time", target: (time[1] ?? "").toLowerCase() };
    return null;
  }
}

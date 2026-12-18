/** Client-side UI command interception: `/show`, `/enable|/disable`,
 *  `centre`, `goto` and `cancel`. Parsing + execution against the
 *  renderer and the local mirror God — never touches the economy. */
import type { CityViewHandle } from "@/components/city-view";
import type { God } from "@/lib/economy/god";
import { patchHeights } from "@/lib/world/terrain";
import { DEBUG_MAPS } from "@/render/world-view";

export type UiCommand =
  | { kind: "cancel" }
  | { kind: "show"; map: string }
  | { kind: "feature"; feature: string; enable: boolean }
  | { kind: "centre" }
  | { kind: "goto"; x: number; y: number };

/** Parse a chat line as a UI command, or null when it is a God command. */
export function parseUiCommand(text: string): UiCommand | null {
  const t = text.trim();
  if (/^(cancel|esc|escape)$/i.test(t)) return { kind: "cancel" };
  const show = t.match(/^\/show(?:\s+(\S+))?\s*$/i);
  if (show) return { kind: "show", map: (show[1] ?? "").toLowerCase() };
  const toggle = t.match(/^\/(enable|disable)\s+(.+)$/i);
  if (toggle) return { kind: "feature", feature: toggle[2].trim(), enable: toggle[1].toLowerCase() === "enable" };
  if (/^(centre|center)$/i.test(t)) return { kind: "centre" };
  const go = t.match(/^(?:goto|go ?to)\s+(-?\d+)[,\s]+(-?\d+)$/i);
  if (go) return { kind: "goto", x: Number(go[1]), y: Number(go[2]) };
  return null;
}

/** What a UI command needs from the app: the renderer handle, the local
 *  mirror God, and the backend's server-heightmap fetch. */
export interface UiCommandWorld {
  city: CityViewHandle | null;
  god: God;
  terrain(originI?: number, originJ?: number): Promise<{ heights: number[] } | null>;
}

/** Run a parsed UI command and return the replies to append to the chat. */
export function runUiCommand(cmd: UiCommand, world: UiCommandWorld): string[] {
  const city = world.city;
  switch (cmd.kind) {
    case "cancel":
      return [];
    case "show": {
      const name = cmd.map;
      if (!name) {
        return [`Maps to show: ${Object.keys(DEBUG_MAPS).join(", ")} — or any other name for a generated colour map. Say \`/show composite\` for normal rendering.`];
      }
      if (name === "caps") {
        return [`Feature toggles — \`/enable\` and \`/disable\` switch them live:\n\n${city?.featureCaps() ?? "the GPU world is not ready yet"}`];
      }
      const known = Object.keys(DEBUG_MAPS).includes(name);
      city?.setDebugMap(name);
      if (name === "serverheightmap") {
        // the server's terrainHeightMap: the SAME patchHeights law
        // evaluated on Convex, for the highlighted patch (before
        // founding) or the town's pinned patch (after)
        const [oi, oj] = city?.claimOrigin() ?? [0, 0];
        void world.terrain(oi, oj).then((t) => {
          if (t) city?.setPatchHeights(t.heights);
        });
      } else if (name === "clientheightmap") {
        // the client's own terrainHeightMap. Founded: the vertex law
        // the client checks placements against (buildings and roads
        // overwrite their squares' corners). Not yet founded: the
        // pure procedural field for the highlighted claim patch.
        const s = world.god.state;
        city?.setPatchHeights(
          s.founded
            ? world.god.patchVertexHeights()
            : Array.from(patchHeights(s.seed, ...((city?.claimOrigin() ?? [0, 0]) as [number, number])))
        );
      }
      return [known
        ? name === "serverheightmap"
          ? `The ground now shows the SERVER's terrainHeightMap for your 48×48 patch (downloaded from the backend). Compare with \`/show clientheightmap\` — the two must agree square for square. Say \`/show composite\` to return to normal.`
          : name === "clientheightmap"
          ? `The ground now shows the CLIENT's own terrainHeightMap for your 48×48 patch. Compare with \`/show serverheightmap\` — the two must agree square for square. Say \`/show composite\` to return to normal.`
          : `The ground now shows the ${name} debug map. Say \`/show composite\` to return to normal.`
        : `No built-in map named "${name}" — showing a generated colour map for it. Say \`/show composite\` to return to normal.`];
    }
    case "feature": {
      return [city?.setFeature(cmd.feature, cmd.enable) ?? "The GPU world is not ready yet."];
    }
    case "centre": {
      city?.centre();
      const f = city?.focus() ?? [0, 0];
      return [`Centred map at ${f[0]}, ${f[1]}.`];
    }
    case "goto": {
      city?.goto(cmd.x, cmd.y);
      const f = city?.focus() ?? [cmd.x, cmd.y];
      return [`Moved map to ${f[0]}, ${f[1]}.`];
    }
  }
}

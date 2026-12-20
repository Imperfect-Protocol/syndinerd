import { patchHeights } from "@/lib/world/terrain";
import { DEBUG_MAPS } from "@/render/world-view";
import type { UiCommandWorld } from "./types";

/** `/show <map>` — debug-map switching and heightmap comparisons. */
export class ShowCommand {
  run(map: string, world: UiCommandWorld): string[] {
    if (!map) return [this.listMessage()];
    if (map === "caps") return [this.capsMessage(world)];
    const known = Object.keys(DEBUG_MAPS).includes(map);
    world.city?.setDebugMap(map);
    this.applyHeightMap(map, world);
    return [known ? this.knownMessage(map) : this.generatedMessage(map)];
  }

  private listMessage(): string {
    return `Maps to show: ${Object.keys(DEBUG_MAPS).join(", ")} — or any other name for a generated colour map. Say \`/show composite\` for normal rendering.`;
  }

  private capsMessage(world: UiCommandWorld): string {
    return `Feature toggles — \`/enable\` and \`/disable\` switch them live:\n\n${world.city?.featureCaps() ?? "the GPU world is not ready yet"}`;
  }

  private applyHeightMap(map: string, world: UiCommandWorld): void {
    if (map === "serverheightmap") this.showServerHeightMap(world);
    else if (map === "clientheightmap") this.showClientHeightMap(world);
  }

  private showServerHeightMap(world: UiCommandWorld): void {
    const city = world.city;
    const [oi, oj] = city?.claimOrigin() ?? [0, 0];
    void world.terrain(oi, oj).then((t) => {
      if (t) city?.setPatchHeights(t.heights);
    });
  }

  private showClientHeightMap(world: UiCommandWorld): void {
    const city = world.city;
    const state = world.god.state;
    city?.setPatchHeights(
      state.founded
        ? world.god.patchVertexHeights()
        : Array.from(patchHeights(state.seed, ...((city?.claimOrigin() ?? [0, 0]) as [number, number])))
    );
  }

  private knownMessage(map: string): string {
    if (map === "serverheightmap") {
      return "The ground now shows the SERVER's terrainHeightMap for your 48×48 patch (downloaded from the backend). Compare with `/show clientheightmap` — the two must agree square for square. Say `/show composite` to return to normal.";
    }
    if (map === "clientheightmap") {
      return "The ground now shows the CLIENT's own terrainHeightMap for your 48×48 patch. Compare with `/show serverheightmap` — the two must agree square for square. Say `/show composite` to return to normal.";
    }
    return `The ground now shows the ${map} debug map. Say \`/show composite\` to return to normal.`;
  }

  private generatedMessage(map: string): string {
    return `No built-in map named "${map}" — showing a generated colour map for it. Say \`/show composite\` to return to normal.`;
  }
}

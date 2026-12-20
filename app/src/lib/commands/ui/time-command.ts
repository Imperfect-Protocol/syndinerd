import { percentile } from "@/render/frame-stats";
import type { FrameTimings } from "@/render/world-view";
import type { UiCommandWorld } from "./types";

const PERCENTILES = [5, 25, 50, 75, 95];

/** `/time render|flyby` — benchmark render frames and report timings. */
export class TimeCommand {
  async run(target: string, world: UiCommandWorld): Promise<string[]> {
    if (target === "render") {
      const timings = await (world.city?.timeFullRender() ?? Promise.resolve(null));
      if (timings === null) return ["The GPU world is not ready yet."];
      return [
        `Full re-render: ${timings.fullMs.toFixed(3)} ms.`,
        ...this.frameLines(timings),
      ];
    }
    if (target === "flyby") {
      const timings = await (world.city?.timeFlyby() ?? Promise.resolve(null));
      if (timings === null) return ["The GPU world is not ready yet."];
      return this.frameLines(timings);
    }
    return ["Time what? Try `/time render` or `/time flyby`."];
  }

  private frameLines(timings: FrameTimings): string[] {
    const perFrame = timings.framesMs / timings.frameCount;
    const pct = (p: number) => `${p}%: ${percentile(timings.frameTimesMs, p).toFixed(3)} ms`;
    return [
      `${timings.frameCount} frames: ${timings.framesMs.toFixed(3)} ms (${perFrame.toFixed(3)} ms/frame).`,
      `Per-frame percentiles — ${PERCENTILES.map(pct).join(" · ")}.`,
    ];
  }
}

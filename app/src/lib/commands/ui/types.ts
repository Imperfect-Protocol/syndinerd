import type { CityViewHandle } from "@/components/city-view";
import type { God } from "@/lib/economy/god";

export type UiCommand =
  | { kind: "cancel" }
  | { kind: "show"; map: string }
  | { kind: "feature"; feature: string; enable: boolean }
  | { kind: "centre" }
  | { kind: "goto"; x: number; y: number }
  | { kind: "demo"; name: string }
  | { kind: "time"; target: string };

/** What a UI command needs from the app: the renderer handle, the local
 *  mirror God, and the backend's server-heightmap fetch. */
export interface UiCommandWorld {
  city: CityViewHandle | null;
  god: God;
  terrain(originI?: number, originJ?: number): Promise<{ heights: number[] } | null>;
}

/** Public build command surface, wired from its focused collaborators. */
import type { AssetSpec, Building, BuildingKind } from "../../../buildings/spec";
import type { GodResult, PendingProposal } from "../state";
import type { CommandContext } from "./context";
import { AutoPlacement } from "./build/auto-placement";
import { BuildCommand } from "./build/build-command";
import { BuildingRaiser } from "./build/building-raiser";
import { ClickPlacement } from "./build/click-placement";
import { CoordinatePlacement } from "./build/coordinate-placement";
import { PrerequisiteGate } from "./build/prerequisite-gate";

export function raiseBuilding(
  ctx: CommandContext,
  kind: BuildingKind,
  i: number,
  j: number,
  rot: number
): Building {
  return new BuildingRaiser().raise(ctx, kind, i, j, rot);
}

export function blockedReason(ctx: CommandContext, asset: AssetSpec): string | null {
  return new PrerequisiteGate().blockedReason(ctx, asset);
}

export function buildFromText(ctx: CommandContext, text: string): GodResult {
  return new BuildCommand().run(ctx, text);
}

export function placeAtCoords(
  ctx: CommandContext,
  asset: AssetSpec,
  rotRequest: number,
  a: number,
  b: number
): GodResult {
  return new CoordinatePlacement().place(ctx, asset, rotRequest, a, b);
}

export function placeAuto(
  ctx: CommandContext,
  asset: AssetSpec,
  rot: number,
  text: string
): GodResult {
  return new AutoPlacement().place(ctx, asset, rot, text);
}

export function placeClicked(
  ctx: CommandContext,
  asset: AssetSpec,
  pending: PendingProposal & { kind: "place" },
  i: number,
  j: number
): GodResult {
  return new ClickPlacement().place(ctx, asset, pending, i, j);
}

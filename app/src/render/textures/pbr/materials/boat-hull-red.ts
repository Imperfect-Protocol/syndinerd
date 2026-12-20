import { paintedPanels } from "../material-helpers";
import type { PbrMaterialDefinition } from "../types";

/** PBR material maps: Red boat hull. */
const hullRed = paintedPanels("#8e2b24", "#5d1a16", "#c46a58", 661);

export const boatHullRedMaterial: PbrMaterialDefinition = {
  id: "boat_hull_red",
  label: "Red boat hull",
  albedo: hullRed.albedo,
  normal: hullRed.normal,
  roughness: hullRed.rough,
};

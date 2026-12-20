import { paintedPanels } from "../material-helpers";
import type { PbrMaterialDefinition } from "../types";

/** PBR material maps: Blue boat hull. */
const hullBlue = paintedPanels("#244a78", "#152e4e", "#6e94bd", 673);

export const boatHullBlueMaterial: PbrMaterialDefinition = {
  id: "boat_hull_blue",
  label: "Blue boat hull",
  albedo: hullBlue.albedo,
  normal: hullBlue.normal,
  roughness: hullBlue.rough,
};

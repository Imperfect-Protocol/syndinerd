import { paintedPanels } from "../material-helpers";
import type { PbrMaterialDefinition } from "../types";

/** PBR material maps: Teal painted metal. */
const tealMetal = paintedPanels("#2e7f8a", "#1c5159", "#75b8c0", 701, 4);

export const tealPaintedMetalMaterial: PbrMaterialDefinition = {
  id: "teal_painted_metal",
  label: "Teal painted metal",
  albedo: tealMetal.albedo,
  normal: tealMetal.normal,
  roughness: tealMetal.rough,
};

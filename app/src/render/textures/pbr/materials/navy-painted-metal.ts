import { paintedPanels } from "../material-helpers";
import type { PbrMaterialDefinition } from "../types";

/** PBR material maps: Navy painted metal. */
const navyMetal = paintedPanels("#263a5f", "#17233c", "#607aa6", 691, 4);

export const navyPaintedMetalMaterial: PbrMaterialDefinition = {
  id: "navy_painted_metal",
  label: "Navy painted metal",
  albedo: navyMetal.albedo,
  normal: navyMetal.normal,
  roughness: navyMetal.rough,
};

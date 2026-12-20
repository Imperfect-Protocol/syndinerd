import { paintedPanels } from "../material-helpers";
import type { PbrMaterialDefinition } from "../types";

/** PBR material maps: Red painted metal. */
const redMetal = paintedPanels("#9c2b24", "#671b17", "#d16f60", 683, 4);

export const redPaintedMetalMaterial: PbrMaterialDefinition = {
  id: "red_painted_metal",
  label: "Red painted metal",
  albedo: redMetal.albedo,
  normal: redMetal.normal,
  roughness: redMetal.rough,
};

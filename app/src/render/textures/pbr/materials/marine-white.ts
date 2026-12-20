import { paintedPanels } from "../material-helpers";
import type { PbrMaterialDefinition } from "../types";

/** PBR material maps: Marine white paint. */
const marine = paintedPanels("#e5e5df", "#b9b9b2", "#ffffff", 677, 4);

export const marineWhiteMaterial: PbrMaterialDefinition = {
  id: "marine_white",
  label: "Marine white paint",
  albedo: marine.albedo,
  normal: marine.normal,
  roughness: marine.rough,
};

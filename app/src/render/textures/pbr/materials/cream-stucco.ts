import { plasterAlbedo, plasterNormal, plasterRough } from "../material-helpers";
import type { PbrMaterialDefinition } from "../types";

/** PBR material maps: Cream stucco. */
const creamStuccoAlbedo = plasterAlbedo("#d8c7a5", "#e8d9ba", "#b9a784", 587);

const creamStuccoNormal = plasterNormal(593);

const creamStuccoRough = plasterRough("#c0c0c0", 599);

export const creamStuccoMaterial: PbrMaterialDefinition = {
  id: "cream_stucco",
  label: "Cream stucco",
  albedo: creamStuccoAlbedo,
  normal: creamStuccoNormal,
  roughness: creamStuccoRough,
};

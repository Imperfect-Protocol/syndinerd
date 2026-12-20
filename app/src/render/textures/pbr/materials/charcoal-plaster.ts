import { plasterAlbedo, plasterNormal, plasterRough } from "../material-helpers";
import type { PbrMaterialDefinition } from "../types";

/** PBR material maps: Charcoal plaster. */
const charcoalPlasterAlbedo = plasterAlbedo("#3e3c46", "#55515d", "#2c2a33", 601);

const charcoalPlasterNormal = plasterNormal(607);

const charcoalPlasterRough = plasterRough("#aeaeae", 613);

export const charcoalPlasterMaterial: PbrMaterialDefinition = {
  id: "charcoal_plaster",
  label: "Charcoal plaster",
  albedo: charcoalPlasterAlbedo,
  normal: charcoalPlasterNormal,
  roughness: charcoalPlasterRough,
};

import { plasterAlbedo, plasterNormal, plasterRough } from "../material-helpers";
import type { PbrMaterialDefinition } from "../types";

/** PBR material maps: White plaster. */
const whitePlasterAlbedo = plasterAlbedo("#e3e1d9", "#f2f0e9", "#c9c7bf", 571);

const whitePlasterNormal = plasterNormal(577);

const whitePlasterRough = plasterRough("#c6c6c6", 581);

export const whitePlasterMaterial: PbrMaterialDefinition = {
  id: "white_plaster",
  label: "White plaster",
  albedo: whitePlasterAlbedo,
  normal: whitePlasterNormal,
  roughness: whitePlasterRough,
};

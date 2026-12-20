import type { PbrMaterialDefinition, PbrMaterialId } from "./types";
import { darkRedBrickMaterial } from "./materials/dark-red-brick";
import { darkGreyMetalRoofMaterial } from "./materials/dark-grey-metal-roof";
import { whiteGreyConcreteSmoothMaterial } from "./materials/white-grey-concrete-smooth";
import { whiteGreyConcreteRoughMaterial } from "./materials/white-grey-concrete-rough";
import { plainsGrainsMaterial } from "./materials/plains-grains";
import { darkRedWoodMaterial } from "./materials/dark-red-wood";
import { darkGreyTarmacMaterial } from "./materials/dark-grey-tarmac";
import { darkBrownMudMaterial } from "./materials/dark-brown-mud";
import { darkGreenGrassMaterial } from "./materials/dark-green-grass";
import { darkBlueWavyWaterMaterial } from "./materials/dark-blue-wavy-water";
import { windowGlassMaterial } from "./materials/window-glass";
import { paleStoneMasonryMaterial } from "./materials/pale-stone-masonry";
import { redClayTilesMaterial } from "./materials/red-clay-tiles";
import { slateRoofMaterial } from "./materials/slate-roof";
import { corrugatedMetalMaterial } from "./materials/corrugated-metal";
import { whitePlasterMaterial } from "./materials/white-plaster";
import { creamStuccoMaterial } from "./materials/cream-stucco";
import { darkTimberMaterial } from "./materials/dark-timber";
import { canvasAwningMaterial } from "./materials/canvas-awning";
import { farmCropsMaterial } from "./materials/farm-crops";
import { parkLawnMaterial } from "./materials/park-lawn";
import { stadiumPitchMaterial } from "./materials/stadium-pitch";
import { boatHullRedMaterial } from "./materials/boat-hull-red";
import { boatHullBlueMaterial } from "./materials/boat-hull-blue";
import { marineWhiteMaterial } from "./materials/marine-white";
import { redPaintedMetalMaterial } from "./materials/red-painted-metal";
import { navyPaintedMetalMaterial } from "./materials/navy-painted-metal";
import { goldTrimMaterial } from "./materials/gold-trim";
import { charcoalPlasterMaterial } from "./materials/charcoal-plaster";
import { tealPaintedMetalMaterial } from "./materials/teal-painted-metal";
import { whitePaintMaterial } from "./materials/white-paint";
import { weatheredStainMaterial } from "./materials/weathered-stain";

export const PBR_MATERIALS: Record<PbrMaterialId, PbrMaterialDefinition> = {
  dark_red_brick: darkRedBrickMaterial,
  dark_grey_metal_roof: darkGreyMetalRoofMaterial,
  white_grey_concrete_smooth: whiteGreyConcreteSmoothMaterial,
  white_grey_concrete_rough: whiteGreyConcreteRoughMaterial,
  plains_grains: plainsGrainsMaterial,
  dark_red_wood: darkRedWoodMaterial,
  dark_grey_tarmac: darkGreyTarmacMaterial,
  dark_brown_mud: darkBrownMudMaterial,
  dark_green_grass: darkGreenGrassMaterial,
  dark_blue_wavy_water: darkBlueWavyWaterMaterial,
  window_glass: windowGlassMaterial,
  pale_stone_masonry: paleStoneMasonryMaterial,
  red_clay_tiles: redClayTilesMaterial,
  slate_roof: slateRoofMaterial,
  corrugated_metal: corrugatedMetalMaterial,
  white_plaster: whitePlasterMaterial,
  cream_stucco: creamStuccoMaterial,
  dark_timber: darkTimberMaterial,
  canvas_awning: canvasAwningMaterial,
  farm_crops: farmCropsMaterial,
  park_lawn: parkLawnMaterial,
  stadium_pitch: stadiumPitchMaterial,
  boat_hull_red: boatHullRedMaterial,
  boat_hull_blue: boatHullBlueMaterial,
  marine_white: marineWhiteMaterial,
  red_painted_metal: redPaintedMetalMaterial,
  navy_painted_metal: navyPaintedMetalMaterial,
  gold_trim: goldTrimMaterial,
  charcoal_plaster: charcoalPlasterMaterial,
  teal_painted_metal: tealPaintedMetalMaterial,
  white_paint: whitePaintMaterial,
  weathered_stain: weatheredStainMaterial,
};

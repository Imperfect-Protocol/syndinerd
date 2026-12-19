import { PBR_MATERIAL_IDS, PBR_SPECULAR } from "./textures/pbr-materials";

/** Compile-time render pipeline configuration: toggles select shader
 *  variants / stages, never runtime on/off branches inside WGSL. */
export interface RenderConfig {
  lightmap: boolean;
  radiosity: boolean;
  textures: boolean;
  featureMap: boolean;
  animation: boolean;
  haze: boolean;
  relief: boolean;
  glare: boolean;
  bloom: boolean;
  colorGrid: boolean;
  smoothGrid: boolean;
  /** Effective convolution kernel: 1 = off, 3 = 3×3, 5 = 5×5. */
  kernelSize: 1 | 3 | 5;
  /** Effective light-effect resolution divisor: 1 full, 2 half, 4 quarter. */
  resolutionDivisor: 1 | 2 | 4;
}

export const DEFAULT_RENDER_CONFIG: RenderConfig = {
  lightmap: true,
  radiosity: true,
  textures: true,
  featureMap: true,
  animation: true,
  haze: true,
  relief: true,
  glare: true,
  bloom: true,
  colorGrid: true,
  smoothGrid: true,
  kernelSize: 3,
  resolutionDivisor: 2,
};

export interface MaterialShaderConfig {
  lightmap: boolean;
  radiosity: boolean;
  textures: boolean;
  kernelSize: 1 | 3 | 5;
  featureMap: boolean;
  materialCount: number;
  specularMask: number[];
}

export interface GroundShaderConfig extends MaterialShaderConfig {
  animation: boolean;
  haze: boolean;
  relief: boolean;
  colorGrid: boolean;
  smoothGrid: boolean;
}

export function materialShaderConfig(config: RenderConfig): MaterialShaderConfig {
  return {
    lightmap: config.lightmap,
    radiosity: config.radiosity,
    textures: config.textures,
    kernelSize: config.kernelSize,
    featureMap: config.featureMap,
    materialCount: PBR_MATERIAL_IDS.length,
    specularMask: PBR_MATERIAL_IDS.map((id) => PBR_SPECULAR[id]),
  };
}

export function groundShaderConfig(config: RenderConfig): GroundShaderConfig {
  return {
    ...materialShaderConfig(config),
    animation: config.animation,
    haze: config.haze,
    relief: config.relief,
    colorGrid: config.colorGrid,
    smoothGrid: config.smoothGrid,
  };
}

export function sameConfig(a: RenderConfig, b: RenderConfig): boolean {
  return a.lightmap === b.lightmap
    && a.radiosity === b.radiosity
    && a.textures === b.textures
    && a.featureMap === b.featureMap
    && a.animation === b.animation
    && a.haze === b.haze
    && a.relief === b.relief
    && a.glare === b.glare
    && a.bloom === b.bloom
    && a.colorGrid === b.colorGrid
    && a.smoothGrid === b.smoothGrid
    && a.kernelSize === b.kernelSize
    && a.resolutionDivisor === b.resolutionDivisor;
}

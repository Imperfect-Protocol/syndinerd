/**
 * MaterialResources — the one group-1 material bind group shared by
 * ground, box and wedge clumps:
 *   PBR albedo / normal / roughness texture arrays (48×48 layers),
 *   material sampler, direct light map, radiosity map,
 *   MaterialParams uniform.
 *
 * The PBR SVG maps are rasterized ONCE at page load at 48×48 and uploaded
 * into GPU texture arrays; nothing re-rasterizes on placement, toggles or
 * per frame. The uniform carries dynamic values only (no on/off flags —
 * feature toggles select shader/pipeline variants instead).
 */
import {
  BUF, GpuBuffer, STAGE, TEXU, TextureArray,
} from "imperfect-graphics";
import type {
  GpuDevice, LightMapTexture, WgpuBindGroup, WgpuBindGroupLayout,
  WgpuTexture, WgpuTextureView,
} from "imperfect-graphics";
import {
  PBR_FEATURE_HEIGHT, PBR_FEATURE_WIDTH, PBR_FEATURES,
  PBR_MATERIALS, PBR_MATERIAL_IDS, PBR_TEXTURE_SIZE,
} from "./textures/pbr-materials";
import { rasterizeSvg } from "./textures/svg-rasterizer";

const PBR_SAMPLER = {
  addressModeU: "repeat",
  addressModeV: "repeat",
  magFilter: "linear",
  minFilter: "linear",
  mipmapFilter: "linear",
} as const;

const FEATURE_SAMPLER = {
  addressModeU: "repeat",
  addressModeV: "repeat",
  magFilter: "nearest",
  minFilter: "nearest",
  mipmapFilter: "nearest",
} as const;

export class MaterialResources {
  readonly layout: WgpuBindGroupLayout;
  readonly featureLayout: WgpuBindGroupLayout;
  readonly featureGroup: WgpuBindGroup;
  readonly texturesAvailable: boolean;
  private readonly uniform: GpuBuffer;
  private readonly uniformData = new Float32Array(24);
  private readonly albedoArray: TextureArray;
  private readonly normalArray: TextureArray;
  private readonly roughnessArray: TextureArray;
  private readonly featureArray: TextureArray;
  private readonly dummyDirect: TextureArray;
  private readonly dummyRadio: TextureArray;
  private readonly dummyShadow: WgpuTexture;
  private readonly dummyFeatureScreen: WgpuTexture;
  private readonly shadowVPBuffer: GpuBuffer;
  private readonly shadowVPData = new Float32Array(16);
  private directView: WgpuTextureView;
  private radioView: WgpuTextureView;
  private shadowView: WgpuTextureView;
  private featureScreenView: WgpuTextureView;
  private directSize: [number, number] = [1, 1];
  private radioSize: [number, number] = [1, 1];
  private group: WgpuBindGroup;
  private plotX = 0;
  private plotY = 0;
  private plotSize = 48;
  private ambientFloor = 0.12;
  private radiosityPower = 0.64;
  private lightGain = 2.85;
  private visibilityRadius = 200;
  private hazeStart = 50;
  private dirty = true;

  private constructor(
    private readonly gpu: GpuDevice,
    albedoArray: TextureArray,
    normalArray: TextureArray,
    roughnessArray: TextureArray,
    featureArray: TextureArray,
    texturesAvailable: boolean,
  ) {
    this.albedoArray = albedoArray;
    this.normalArray = normalArray;
    this.roughnessArray = roughnessArray;
    this.featureArray = featureArray;
    this.texturesAvailable = texturesAvailable;
    const dev = gpu.device;
    this.layout = dev.createBindGroupLayout({
      entries: [
        { binding: 0, visibility: STAGE.FRAGMENT, texture: { sampleType: "float", viewDimension: "2d-array" } },
        { binding: 1, visibility: STAGE.FRAGMENT, texture: { sampleType: "float", viewDimension: "2d-array" } },
        { binding: 2, visibility: STAGE.FRAGMENT, texture: { sampleType: "float", viewDimension: "2d-array" } },
        { binding: 3, visibility: STAGE.FRAGMENT, sampler: { type: "filtering" } },
        { binding: 4, visibility: STAGE.FRAGMENT, texture: { sampleType: "unfilterable-float" } },
        { binding: 5, visibility: STAGE.FRAGMENT, texture: { sampleType: "unfilterable-float" } },
        { binding: 6, visibility: STAGE.VERTEX | STAGE.FRAGMENT, buffer: { type: "uniform" } },
        { binding: 7, visibility: STAGE.FRAGMENT, texture: { sampleType: "unfilterable-float" } },
        { binding: 8, visibility: STAGE.FRAGMENT, buffer: { type: "uniform" } },
        { binding: 9, visibility: STAGE.FRAGMENT, texture: { sampleType: "float" } },
      ],
    });
    this.featureLayout = dev.createBindGroupLayout({
      entries: [
        { binding: 10, visibility: STAGE.FRAGMENT, texture: { sampleType: "float", viewDimension: "2d-array" } },
        { binding: 11, visibility: STAGE.FRAGMENT, sampler: { type: "non-filtering" } },
      ],
    });
    this.featureGroup = dev.createBindGroup({
      layout: this.featureLayout,
      entries: [
        { binding: 10, resource: featureArray.view },
        { binding: 11, resource: featureArray.sampler },
      ],
    });
    this.uniform = GpuBuffer.create(gpu, 96, BUF.UNIFORM | BUF.COPY_DST);
    this.dummyDirect = TextureArray.create(gpu, {
      width: 4, height: 4, layers: 1, format: "r32float", mipLevelCount: 3,
      usage: TEXU.TEXTURE_BINDING | TEXU.COPY_DST,
    });
    this.dummyRadio = TextureArray.create(gpu, {
      width: 4, height: 4, layers: 1, format: "r32float", mipLevelCount: 3,
      usage: TEXU.TEXTURE_BINDING | TEXU.COPY_DST,
    });
    this.dummyShadow = dev.createTexture({
      size: { width: 1, height: 1 },
      format: "depth32float",
      usage: TEXU.TEXTURE_BINDING | TEXU.RENDER_ATTACHMENT,
    });
    this.shadowView = this.dummyShadow.createView();
    this.dummyFeatureScreen = dev.createTexture({
      size: { width: 1, height: 1 },
      format: "rgba8unorm",
      usage: TEXU.TEXTURE_BINDING | TEXU.RENDER_ATTACHMENT,
    });
    this.featureScreenView = this.dummyFeatureScreen.createView();
    this.shadowVPBuffer = GpuBuffer.create(gpu, 64, BUF.UNIFORM | BUF.COPY_DST);
    this.directView = this.dummyDirect.raw.createView({ dimension: "2d" });
    this.radioView = this.dummyRadio.raw.createView({ dimension: "2d" });
    this.group = this.buildGroup();
  }

  static async create(gpu: GpuDevice): Promise<MaterialResources> {
    const size = PBR_TEXTURE_SIZE;
    const svgs = (field: "albedo" | "normal" | "roughness"): string[] =>
      PBR_MATERIAL_IDS.map((id) => PBR_MATERIALS[id][field]);
    try {
      const albedo = await TextureArray.fromSVGs(gpu, svgs("albedo"), size, size, {
        rasterizer: rasterizeSvg, sampler: PBR_SAMPLER, mipLevels: 3,
      });
      const normal = await TextureArray.fromSVGs(gpu, svgs("normal"), size, size, {
        rasterizer: rasterizeSvg, sampler: PBR_SAMPLER, mipLevels: 3,
      });
      const roughness = await TextureArray.fromSVGs(gpu, svgs("roughness"), size, size, {
        rasterizer: rasterizeSvg, sampler: PBR_SAMPLER, mipLevels: 3,
      });
      const features = await TextureArray.fromSVGs(
        gpu, PBR_MATERIAL_IDS.map((id) => PBR_FEATURES[id]),
        PBR_FEATURE_WIDTH, PBR_FEATURE_HEIGHT,
        { rasterizer: rasterizeSvg, sampler: FEATURE_SAMPLER, flipY: false },
      );
      return new MaterialResources(gpu, albedo, normal, roughness, features, true);
    } catch {
      const fallback = (): TextureArray => TextureArray.create(gpu, {
        width: size, height: size, layers: PBR_MATERIAL_IDS.length,
        format: "rgba8unorm", mipLevelCount: 3,
        usage: TEXU.TEXTURE_BINDING | TEXU.COPY_DST,
        sampler: PBR_SAMPLER,
      });
      const featureFallback = (): TextureArray => TextureArray.create(gpu, {
        width: PBR_FEATURE_WIDTH, height: PBR_FEATURE_HEIGHT,
        layers: PBR_MATERIAL_IDS.length,
        format: "rgba8unorm",
        usage: TEXU.TEXTURE_BINDING | TEXU.COPY_DST,
        sampler: FEATURE_SAMPLER,
      });
      return new MaterialResources(
        gpu, fallback(), fallback(), fallback(), featureFallback(), false,
      );
    }
  }

  private buildGroup(): WgpuBindGroup {
    return this.gpu.device.createBindGroup({
      layout: this.layout,
      entries: [
        { binding: 0, resource: this.albedoArray.view },
        { binding: 1, resource: this.normalArray.view },
        { binding: 2, resource: this.roughnessArray.view },
        { binding: 3, resource: this.albedoArray.sampler },
        { binding: 4, resource: this.directView },
        { binding: 5, resource: this.radioView },
        { binding: 6, resource: { buffer: this.uniform.raw } },
        { binding: 7, resource: this.shadowView },
        { binding: 8, resource: { buffer: this.shadowVPBuffer.raw } },
        { binding: 9, resource: this.featureScreenView },
      ],
    });
  }

  get bindGroup(): WgpuBindGroup {
    return this.group;
  }

  setPlot(originI: number, originJ: number, size: number): void {
    if (this.plotX === originI && this.plotY === originJ && this.plotSize === size) return;
    this.plotX = originI;
    this.plotY = originJ;
    this.plotSize = size;
    this.dirty = true;
  }

  setLightMaps(direct: LightMapTexture | null, radio: LightMapTexture | null): void {
    this.directView = direct ? direct.view : this.dummyDirect.raw.createView({ dimension: "2d" });
    this.radioView = radio ? radio.view : this.dummyRadio.raw.createView({ dimension: "2d" });
    this.directSize = direct ? [direct.width, direct.height] : [1, 1];
    this.radioSize = radio ? [radio.width, radio.height] : [1, 1];
    this.group = this.buildGroup();
    this.dirty = true;
  }

  setFeatureScreen(view: WgpuTextureView): void {
    this.featureScreenView = view;
    this.group = this.buildGroup();
  }

  setShadowMap(view: WgpuTextureView, vp: ArrayLike<number>): void {
    this.shadowView = view;
    this.shadowVPData.set(vp);
    this.gpu.queue.writeBuffer(this.shadowVPBuffer.raw, 0, this.shadowVPData);
    this.group = this.buildGroup();
  }

  setLightGain(gain: number): void {
    if (this.lightGain !== gain) {
      this.lightGain = gain;
      this.dirty = true;
    }
  }

  setAmbientFloor(floor: number): void {
    if (this.ambientFloor !== floor) {
      this.ambientFloor = floor;
      this.dirty = true;
    }
  }

  setRadiosityPower(power: number): void {
    if (this.radiosityPower !== power) {
      this.radiosityPower = power;
      this.dirty = true;
    }
  }

  setVisibility(radiusTiles: number, hazeStartTiles: number): void {
    if (this.visibilityRadius !== radiusTiles || this.hazeStart !== hazeStartTiles) {
      this.visibilityRadius = radiusTiles;
      this.hazeStart = hazeStartTiles;
      this.dirty = true;
    }
  }

  /** Write the uniform only when something changed (not per-frame work). */
  sync(): void {
    if (!this.dirty) return;
    this.dirty = false;
    const d = this.uniformData;
    d.fill(0);
    d[0] = this.plotX;
    d[1] = this.plotY;
    d[2] = this.plotSize;
    d[3] = this.plotSize;
    d[4] = this.lightGain;
    d[5] = this.ambientFloor;
    d[6] = this.radiosityPower;
    d[8] = this.directSize[0];
    d[9] = this.directSize[1];
    d[10] = this.radioSize[0];
    d[11] = this.radioSize[1];
    d[12] = this.visibilityRadius;
    d[13] = this.hazeStart;
    this.gpu.queue.writeBuffer(this.uniform.raw, 0, d);
  }

  dispose(): void {
    this.albedoArray.dispose();
    this.normalArray.dispose();
    this.roughnessArray.dispose();
    this.featureArray.dispose();
    this.dummyDirect.dispose();
    this.dummyRadio.dispose();
    this.dummyShadow.destroy();
    this.dummyFeatureScreen.destroy();
  }
}

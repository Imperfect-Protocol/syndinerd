/**
 * MaterialResources — the one group-1 material bind group shared by
 * ground, box and wedge clumps:
 *   PBR albedo / normal / roughness texture arrays (48×48 layers),
 *   material sampler, direct light map, radiosity map,
 *   MaterialParams uniform.
 *
 * The PBR SVG maps are rasterized ONCE at page load at 48×48 and uploaded
 * into GPU texture arrays; nothing re-rasterizes on placement or per frame.
 */
import {
  BUF, GpuBuffer, STAGE, TEXU, TextureArray,
} from "imperfect-graphics";
import type {
  GpuDevice, LightMapTexture, WgpuBindGroup, WgpuBindGroupLayout,
  WgpuTextureView,
} from "imperfect-graphics";
import {
  PBR_MATERIALS, PBR_MATERIAL_IDS, PBR_TEXTURE_SIZE,
} from "./textures/pbr-materials";
import { rasterizeSvg } from "./textures/svg-rasterizer";

export interface MaterialFlags {
  lightmap: boolean;
  radiosity: boolean;
  textures: boolean;
  colorGrid: boolean;
  smoothGrid: boolean;
}

const PBR_SAMPLER = {
  addressModeU: "repeat",
  addressModeV: "repeat",
  magFilter: "linear",
  minFilter: "linear",
  mipmapFilter: "linear",
} as const;

export class MaterialResources {
  readonly layout: WgpuBindGroupLayout;
  readonly flags: MaterialFlags;
  private readonly uniform: GpuBuffer;
  private readonly uniformData = new Float32Array(24);
  private readonly albedoArray: TextureArray;
  private readonly normalArray: TextureArray;
  private readonly roughnessArray: TextureArray;
  private readonly dummyDirect: TextureArray;
  private readonly dummyRadio: TextureArray;
  private directView: WgpuTextureView;
  private radioView: WgpuTextureView;
  private directSize: [number, number] = [1, 1];
  private radioSize: [number, number] = [1, 1];
  private group: WgpuBindGroup;
  private plotX = 0;
  private plotY = 0;
  private plotSize = 48;
  private ambientFloor = 0.20;
  private lightGain = 2.85;
  private visibilityRadius = 200;
  private hazeStart = 50;
  private dirty = true;

  private constructor(
    private readonly gpu: GpuDevice,
    albedoArray: TextureArray,
    normalArray: TextureArray,
    roughnessArray: TextureArray,
    texturesAvailable: boolean,
  ) {
    this.albedoArray = albedoArray;
    this.normalArray = normalArray;
    this.roughnessArray = roughnessArray;
    this.flags = {
      lightmap: true, radiosity: true, textures: texturesAvailable,
      colorGrid: true, smoothGrid: true,
    };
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
      ],
    });
    this.uniform = GpuBuffer.create(gpu, 96, BUF.UNIFORM | BUF.COPY_DST);
    // r32float dummy maps are single-layer 1×1; they're only bound when a
    // light map is absent and flags gate the shader reads.
    this.dummyDirect = TextureArray.create(gpu, {
      width: 1, height: 1, layers: 1, format: "r32float",
      usage: TEXU.TEXTURE_BINDING | TEXU.COPY_DST,
    });
    this.dummyRadio = TextureArray.create(gpu, {
      width: 1, height: 1, layers: 1, format: "r32float",
      usage: TEXU.TEXTURE_BINDING | TEXU.COPY_DST,
    });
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
        rasterizer: rasterizeSvg, sampler: PBR_SAMPLER,
      });
      const normal = await TextureArray.fromSVGs(gpu, svgs("normal"), size, size, {
        rasterizer: rasterizeSvg, sampler: PBR_SAMPLER,
      });
      const roughness = await TextureArray.fromSVGs(gpu, svgs("roughness"), size, size, {
        rasterizer: rasterizeSvg, sampler: PBR_SAMPLER,
      });
      return new MaterialResources(gpu, albedo, normal, roughness, true);
    } catch {
      // If SVG rasterization is unavailable, keep a valid bind group with
      // textures disabled (shader falls back to part colours/flat normals).
      const fallback = (): TextureArray => TextureArray.create(gpu, {
        width: size, height: size, layers: PBR_MATERIAL_IDS.length,
        format: "rgba8unorm",
        usage: TEXU.TEXTURE_BINDING | TEXU.COPY_DST,
        sampler: PBR_SAMPLER,
      });
      return new MaterialResources(gpu, fallback(), fallback(), fallback(), false);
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

  setFlags(flags: Partial<MaterialFlags>): void {
    let changed = false;
    if (flags.lightmap !== undefined && flags.lightmap !== this.flags.lightmap) {
      this.flags.lightmap = flags.lightmap; changed = true;
    }
    if (flags.radiosity !== undefined && flags.radiosity !== this.flags.radiosity) {
      this.flags.radiosity = flags.radiosity; changed = true;
    }
    if (flags.textures !== undefined && flags.textures !== this.flags.textures) {
      this.flags.textures = flags.textures; changed = true;
    }
    if (flags.colorGrid !== undefined && flags.colorGrid !== this.flags.colorGrid) {
      this.flags.colorGrid = flags.colorGrid; changed = true;
    }
    if (flags.smoothGrid !== undefined && flags.smoothGrid !== this.flags.smoothGrid) {
      this.flags.smoothGrid = flags.smoothGrid; changed = true;
    }
    if (changed) this.dirty = true;
  }

  setLightMaps(direct: LightMapTexture | null, radio: LightMapTexture | null): void {
    this.directView = direct ? direct.view : this.dummyDirect.raw.createView({ dimension: "2d" });
    this.radioView = radio ? radio.view : this.dummyRadio.raw.createView({ dimension: "2d" });
    this.directSize = direct ? [direct.width, direct.height] : [1, 1];
    this.radioSize = radio ? [radio.width, radio.height] : [1, 1];
    this.group = this.buildGroup();
    this.dirty = true;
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
    d[0] = this.plotX;
    d[1] = this.plotY;
    d[2] = this.plotSize;
    d[3] = this.plotSize;
    d[4] = this.flags.lightmap ? 1 : 0;
    d[5] = this.flags.radiosity ? 1 : 0;
    d[6] = this.flags.textures ? 1 : 0;
    d[7] = this.lightGain;
    d[8] = this.directSize[0];
    d[9] = this.directSize[1];
    d[10] = this.radioSize[0];
    d[11] = this.radioSize[1];
    d[12] = this.ambientFloor;
    d[20] = this.flags.colorGrid ? 1 : 0;
    d[21] = this.visibilityRadius;
    d[22] = this.hazeStart;
    d[23] = this.flags.smoothGrid ? 1 : 0;
    this.gpu.queue.writeBuffer(this.uniform.raw, 0, d);
  }

  dispose(): void {
    this.albedoArray.dispose();
    this.normalArray.dispose();
    this.roughnessArray.dispose();
    this.dummyDirect.dispose();
    this.dummyRadio.dispose();
  }
}

/**
 * MaterialResources — the one group-1 material bind group shared by
 * ground, box and wedge clumps:
 *   atlas texture (per-building-kind SVG artwork), sampler,
 *   direct light map, radiosity map, MaterialParams uniform.
 *
 * Owns the library Texture instances, the uniform write and rebuilds
 * the bind group when a light map is baked or replaced. Flags toggle
 * textures / lightmap / radiosity without rebuilding pipelines.
 */
import {
  BUF, GpuBuffer, STAGE, TEXU, Texture,
} from "imperfect-graphics";
import type {
  GpuDevice, LightMapTexture, WgpuBindGroup, WgpuBindGroupLayout,
  WgpuTextureView,
} from "imperfect-graphics";
import {
  ATLAS_COLS, ATLAS_HEIGHT, ATLAS_ROWS, ATLAS_WIDTH, buildingAtlasSVG,
} from "./textures/building-svgs";
import { rasterizeSvg } from "./textures/svg-rasterizer";

export interface MaterialFlags {
  lightmap: boolean;
  radiosity: boolean;
  textures: boolean;
}

export class MaterialResources {
  readonly layout: WgpuBindGroupLayout;
  readonly flags: MaterialFlags = { lightmap: true, radiosity: true, textures: true };
  private readonly uniform: GpuBuffer;
  private readonly uniformData = new Float32Array(24);
  private readonly atlas: Texture;
  private readonly white: Texture;
  private readonly dummyDirect: Texture;
  private readonly dummyRadio: Texture;
  private directView: WgpuTextureView;
  private radioView: WgpuTextureView;
  private directSize: [number, number] = [1, 1];
  private radioSize: [number, number] = [1, 1];
  private group: WgpuBindGroup;
  private plotX = 0;
  private plotY = 0;
  private plotSize = 48;
  private ambientFloor = 0.18;
  private lightGain = 2.85;
  private dirty = true;

  private constructor(private readonly gpu: GpuDevice, atlas: Texture, white: Texture) {
    this.atlas = atlas;
    this.white = white;
    const dev = gpu.device;
    this.layout = dev.createBindGroupLayout({
      entries: [
        { binding: 0, visibility: STAGE.FRAGMENT, texture: { sampleType: "float" } },
        { binding: 1, visibility: STAGE.FRAGMENT, sampler: { type: "filtering" } },
        { binding: 2, visibility: STAGE.FRAGMENT, texture: { sampleType: "unfilterable-float" } },
        { binding: 3, visibility: STAGE.FRAGMENT, texture: { sampleType: "unfilterable-float" } },
        { binding: 4, visibility: STAGE.FRAGMENT, buffer: { type: "uniform" } },
      ],
    });
    this.uniform = GpuBuffer.create(gpu, 96, BUF.UNIFORM | BUF.COPY_DST);
    this.dummyDirect = Texture.create(gpu, {
      width: 1, height: 1, format: "r32float",
      usage: TEXU.TEXTURE_BINDING | TEXU.COPY_DST,
      data: new Float32Array([0]),
    });
    this.dummyRadio = Texture.create(gpu, {
      width: 1, height: 1, format: "r32float",
      usage: TEXU.TEXTURE_BINDING | TEXU.COPY_DST,
      data: new Float32Array([0]),
    });
    this.directView = this.dummyDirect.view;
    this.radioView = this.dummyRadio.view;
    this.group = this.buildGroup();
  }

  static async create(gpu: GpuDevice): Promise<MaterialResources> {
    let white: Texture;
    try {
      white = await Texture.fromSVG(gpu, "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"1\" height=\"1\"><rect width=\"1\" height=\"1\" fill=\"#ffffff\"/></svg>",
        1, 1, { rasterizer: rasterizeSvg });
    } catch {
      white = Texture.create(gpu, {
        width: 1, height: 1, format: "rgba8unorm",
        usage: TEXU.TEXTURE_BINDING | TEXU.COPY_DST,
        data: new Uint8Array([255, 255, 255, 255]),
      });
    }
    let atlas: Texture;
    try {
      atlas = await Texture.fromSVG(gpu, buildingAtlasSVG(), ATLAS_WIDTH, ATLAS_HEIGHT, {
        rasterizer: rasterizeSvg,
        mipmaps: true,
        sampler: {
          addressModeU: "clamp-to-edge",
          addressModeV: "clamp-to-edge",
          magFilter: "linear",
          minFilter: "linear",
          mipmapFilter: "linear",
        },
      });
    } catch {
      atlas = white;
    }
    return new MaterialResources(gpu, atlas, white);
  }

  private buildGroup(): WgpuBindGroup {
    return this.gpu.device.createBindGroup({
      layout: this.layout,
      entries: [
        { binding: 0, resource: this.atlas.view },
        { binding: 1, resource: this.atlas.sampler },
        { binding: 2, resource: this.directView },
        { binding: 3, resource: this.radioView },
        { binding: 4, resource: { buffer: this.uniform.raw } },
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
    if (changed) this.dirty = true;
  }

  setLightMaps(direct: LightMapTexture | null, radio: LightMapTexture | null): void {
    this.directView = direct ? direct.view : this.dummyDirect.view;
    this.radioView = radio ? radio.view : this.dummyRadio.view;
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
    d[16] = ATLAS_COLS;
    d[17] = ATLAS_ROWS;
    this.gpu.queue.writeBuffer(this.uniform.raw, 0, d);
  }

  dispose(): void {
    this.atlas.dispose();
    if (this.white !== this.atlas) this.white.dispose();
    this.dummyDirect.dispose();
    this.dummyRadio.dispose();
  }
}

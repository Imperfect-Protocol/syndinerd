import { BUF, FrameRecord, GpuBuffer, STAGE, TEXU } from "imperfect-graphics";
import type {
  GpuDevice,
  WgpuBindGroup,
  WgpuBindGroupLayout,
  WgpuTexture,
} from "imperfect-graphics";
import { WORLD_SIZE, type Terrain } from "@/lib/world/terrain";
import { MaterialResources } from "./materials";
import { GpuTextureUpload } from "./gpu-texture-upload";
import { NoiseTexture } from "./noise-texture";

export interface WorldBindings {
  frameUniform: GpuBuffer;
  flatsUniform: GpuBuffer;
  group0: WgpuBindGroup;
  group0Layout: WgpuBindGroupLayout;
  materials: MaterialResources;
  serverHeightsTex: WgpuTexture;
  biomeTex: WgpuTexture;
}

/** Builds the world's group-0 bindings and textures (the WGSL law's
 *  Frame uniform, terrain dummies, noise variation, patch heights). */
export class WorldBindingsFactory {
  static async create(gpu: GpuDevice, terrain: Terrain): Promise<WorldBindings> {
    const dev = gpu.device;
    const frameUniform = GpuBuffer.create(gpu, FrameRecord.BYTES, BUF.UNIFORM | BUF.COPY_DST);
    const heightTexture = WorldBindingsFactory.dummyFloatTexture(dev);
    GpuTextureUpload.upload(gpu, heightTexture, new Float32Array([0]), 256, 1, 1);
    const biomeTex = WorldBindingsFactory.seedTexture(dev, terrain.seed);
    GpuTextureUpload.upload(gpu, biomeTex, new Uint32Array([terrain.seed >>> 0]), 256, 1, 1);
    const noiseTexture = WorldBindingsFactory.noiseTexture(dev);
    GpuTextureUpload.upload(gpu, noiseTexture, NoiseTexture.data(), 256 * 4, 256, 256);
    const serverHeightsTex = WorldBindingsFactory.patchHeightTexture(dev);
    const flatsUniform = GpuBuffer.create(gpu, (1 + 3 * 12 * WORLD_SIZE) * 16, BUF.UNIFORM | BUF.COPY_DST);
    const group0Layout = WorldBindingsFactory.group0Layout(dev);
    const group0 = WorldBindingsFactory.group0(dev, {
      group0Layout,
      frameUniform,
      heightTexture,
      biomeTex,
      noiseTexture,
      flatsUniform,
      serverHeightsTex,
    });
    const materials = await MaterialResources.create(gpu);
    return { frameUniform, flatsUniform, group0, group0Layout, materials, serverHeightsTex, biomeTex };
  }

  private static dummyFloatTexture(dev: GpuDevice["device"]): WgpuTexture {
    return dev.createTexture({
      size: { width: 1, height: 1 },
      format: "r32float",
      usage: TEXU.TEXTURE_BINDING | TEXU.COPY_DST,
    });
  }

  private static seedTexture(dev: GpuDevice["device"], seed: number): WgpuTexture {
    const texture = dev.createTexture({
      size: { width: 1, height: 1 },
      format: "r32uint",
      usage: TEXU.TEXTURE_BINDING | TEXU.COPY_DST,
    });
    return texture;
  }

  private static noiseTexture(dev: GpuDevice["device"]): WgpuTexture {
    return dev.createTexture({
      size: { width: 256, height: 256 },
      format: "rgba8unorm",
      usage: TEXU.TEXTURE_BINDING | TEXU.COPY_DST,
    });
  }

  private static patchHeightTexture(dev: GpuDevice["device"]): WgpuTexture {
    return dev.createTexture({
      size: { width: WORLD_SIZE + 1, height: WORLD_SIZE + 1 },
      format: "r32float",
      usage: TEXU.TEXTURE_BINDING | TEXU.COPY_DST,
    });
  }

  private static group0Layout(dev: GpuDevice["device"]): WgpuBindGroupLayout {
    const allStages = STAGE.VERTEX | STAGE.FRAGMENT | STAGE.COMPUTE;
    return dev.createBindGroupLayout({
      entries: [
        { binding: 0, visibility: allStages, buffer: { type: "uniform" } },
        { binding: 1, visibility: allStages, texture: { sampleType: "unfilterable-float" } },
        { binding: 2, visibility: allStages, texture: { sampleType: "uint" } },
        { binding: 3, visibility: STAGE.FRAGMENT, texture: { sampleType: "float" } },
        { binding: 4, visibility: STAGE.FRAGMENT, sampler: { type: "filtering" } },
        { binding: 5, visibility: STAGE.VERTEX | STAGE.FRAGMENT, buffer: { type: "uniform" } },
        { binding: 6, visibility: STAGE.FRAGMENT, texture: { sampleType: "unfilterable-float" } },
      ],
    });
  }

  private static group0(
    dev: GpuDevice["device"],
    parts: {
      group0Layout: WgpuBindGroupLayout;
      frameUniform: GpuBuffer;
      heightTexture: WgpuTexture;
      biomeTex: WgpuTexture;
      noiseTexture: WgpuTexture;
      flatsUniform: GpuBuffer;
      serverHeightsTex: WgpuTexture;
    }
  ): WgpuBindGroup {
    return dev.createBindGroup({
      layout: parts.group0Layout,
      entries: [
        { binding: 0, resource: { buffer: parts.frameUniform.raw } },
        { binding: 1, resource: parts.heightTexture.createView() },
        { binding: 2, resource: parts.biomeTex.createView() },
        { binding: 3, resource: parts.noiseTexture.createView() },
        { binding: 4, resource: dev.createSampler({ addressModeU: "repeat", addressModeV: "repeat" }) },
        { binding: 5, resource: { buffer: parts.flatsUniform.raw } },
        { binding: 6, resource: parts.serverHeightsTex.createView() },
      ],
    });
  }
}

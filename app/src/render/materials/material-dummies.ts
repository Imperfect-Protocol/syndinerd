import { BUF, GpuBuffer, TEXU, TextureArray } from "imperfect-graphics";
import type { GpuDevice, WgpuTexture, WgpuTextureView } from "imperfect-graphics";

export interface MaterialDummies {
  dummyDirect: TextureArray;
  dummyRadio: TextureArray;
  dummyShadow: WgpuTexture;
  shadowView: WgpuTextureView;
  dummyFeatureScreen: WgpuTexture;
  featureScreenView: WgpuTextureView;
  shadowVPBuffer: GpuBuffer;
  directView: WgpuTextureView;
  radioView: WgpuTextureView;
}

/** Placeholder GPU resources used until real light maps / shadow maps
 *  are bound into the material group. */
export class MaterialDummyFactory {
  static create(gpu: GpuDevice): MaterialDummies {
    const dev = gpu.device;
    const dummyDirect = MaterialDummyFactory.dummyMap(gpu);
    const dummyRadio = MaterialDummyFactory.dummyMap(gpu);
    const dummyShadow = MaterialDummyFactory.depthTexture(dev);
    const shadowView = dummyShadow.createView();
    const dummyFeatureScreen = MaterialDummyFactory.featureTexture(dev);
    const featureScreenView = dummyFeatureScreen.createView();
    return {
      dummyDirect,
      dummyRadio,
      dummyShadow,
      shadowView,
      dummyFeatureScreen,
      featureScreenView,
      shadowVPBuffer: GpuBuffer.create(gpu, 64, BUF.UNIFORM | BUF.COPY_DST),
      directView: dummyDirect.raw.createView({ dimension: "2d" }),
      radioView: dummyRadio.raw.createView({ dimension: "2d" }),
    };
  }

  private static dummyMap(gpu: GpuDevice): TextureArray {
    return TextureArray.create(gpu, {
      width: 4, height: 4, layers: 1, format: "r32float", mipLevelCount: 3,
      usage: TEXU.TEXTURE_BINDING | TEXU.COPY_DST,
    });
  }

  private static depthTexture(dev: GpuDevice["device"]): WgpuTexture {
    return dev.createTexture({
      size: { width: 1, height: 1 },
      format: "depth32float",
      usage: TEXU.TEXTURE_BINDING | TEXU.RENDER_ATTACHMENT,
    });
  }

  private static featureTexture(dev: GpuDevice["device"]): WgpuTexture {
    return dev.createTexture({
      size: { width: 1, height: 1 },
      format: "rgba8unorm",
      usage: TEXU.TEXTURE_BINDING | TEXU.RENDER_ATTACHMENT,
    });
  }
}

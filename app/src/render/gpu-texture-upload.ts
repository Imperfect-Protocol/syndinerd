import { BUF, GpuBuffer } from "imperfect-graphics";
import type { GpuDevice, WgpuTexture } from "imperfect-graphics";

/** Copies CPU texture data into a GPU texture through a staging buffer. */
export class GpuTextureUpload {
  static upload(
    gpu: GpuDevice,
    texture: WgpuTexture,
    data: ArrayBufferView,
    bytesPerRow: number,
    width: number,
    height: number
  ): void {
    const staging = GpuBuffer.seeded(gpu, data, BUF.COPY_SRC);
    const encoder = gpu.device.createCommandEncoder();
    encoder.copyBufferToTexture(
      { buffer: staging.raw, bytesPerRow },
      { texture },
      { width, height }
    );
    gpu.queue.submit([encoder.finish()]);
    staging.destroy();
  }
}

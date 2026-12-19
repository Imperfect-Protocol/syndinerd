/**
 * ShadowMap — one orthographic sun-depth pass over all building parts
 * from the single main sun direction, re-rendered only when buildings
 * or the sun direction change. The soft penumbra comes from the 5-light
 * lightmap bake; building shaders sample this single depth map with a
 * 3×3 smoothing kernel for self-shadowing.
 */
import { TEXU } from "imperfect-graphics";
import type {
  GpuDevice, GpuBuffer, WgpuBindGroup, WgpuTexture, WgpuTextureView,
} from "imperfect-graphics";
import type { BoxClump } from "./clumps/box-clump";
import type { WedgeClump } from "./clumps/wedge-clump";

const SHADOW_SIZE = 1024;
const SHADOW_HALF_EXTENT = 56;
const LIGHT_DISTANCE = 160;
const LIGHT_NEAR = 1;
const LIGHT_FAR = 320;

function normalize3(x: number, y: number, z: number): [number, number, number] {
  const len = Math.hypot(x, y, z) || 1;
  return [x / len, y / len, z / len];
}

/** Orthographic view-projection from the sun, covering the 48×48 plot
 *  plus building heights, in WebGPU clip depth [0, 1]. */
export function sunViewProj(
  sunDir: readonly [number, number, number],
  centerX: number,
  centerY: number,
): Float32Array {
  const [lx, ly, lz] = normalize3(sunDir[0], sunDir[1], sunDir[2]);
  const up: [number, number, number] = Math.abs(lz) > 0.95 ? [0, 1, 0] : [0, 0, 1];
  // forward = from eye toward target = -sunDir
  const fx = -lx, fy = -ly, fz = -lz;
  let rx = fy * up[2] - fz * up[1];
  let ry = fz * up[0] - fx * up[2];
  let rz = fx * up[1] - fy * up[0];
  const rl = Math.hypot(rx, ry, rz) || 1;
  rx /= rl; ry /= rl; rz /= rl;
  const ux = ry * fz - rz * fy;
  const uy = rz * fx - rx * fz;
  const uz = rx * fy - ry * fx;
  const ex = centerX + lx * LIGHT_DISTANCE;
  const ey = centerY + ly * LIGHT_DISTANCE;
  const ez = lz * LIGHT_DISTANCE;
  const tx = -(rx * ex + ry * ey + rz * ez);
  const ty = -(ux * ex + uy * ey + uz * ez);
  const tz = -(lx * ex + ly * ey + lz * ez);
  const s = 1 / SHADOW_HALF_EXTENT;
  const a = -1 / (LIGHT_FAR - LIGHT_NEAR);
  const b = -LIGHT_NEAR / (LIGHT_FAR - LIGHT_NEAR);
  const m = [
    [rx * s, ry * s, rz * s, tx * s],
    [ux * s, uy * s, uz * s, ty * s],
    [lx * a, ly * a, lz * a, tz * a + b],
    [0, 0, 0, 1],
  ];
  const vp = new Float32Array(16);
  for (let col = 0; col < 4; col++) {
    for (let row = 0; row < 4; row++) {
      vp[col * 4 + row] = m[row][col];
    }
  }
  return vp;
}

export class ShadowMap {
  readonly size = SHADOW_SIZE;
  readonly view: WgpuTextureView;
  private readonly texture: WgpuTexture;
  private dirty = true;

  constructor(
    private readonly gpu: GpuDevice,
    private readonly group0: WgpuBindGroup,
    private readonly frameUniform: GpuBuffer,
  ) {
    this.texture = gpu.device.createTexture({
      size: { width: SHADOW_SIZE, height: SHADOW_SIZE },
      format: "depth32float",
      usage: TEXU.RENDER_ATTACHMENT | TEXU.TEXTURE_BINDING,
    });
    this.view = this.texture.createView();
  }

  markDirty(): void {
    this.dirty = true;
  }

  /** Render the main-direction sun depth map if stale; returns its VP. */
  bake(
    sunDir: readonly [number, number, number],
    centerX: number,
    centerY: number,
    boxes: BoxClump,
    wedges: WedgeClump,
  ): Float32Array | null {
    if (!this.dirty) return null;
    this.dirty = false;
    const vp = sunViewProj(sunDir, centerX, centerY);
    // The depth-only building vertex shaders read frame.viewProj.
    this.gpu.queue.writeBuffer(this.frameUniform.raw, 0, vp);
    const encoder = this.gpu.device.createCommandEncoder();
    const pass = encoder.beginRenderPass({
      colorAttachments: [],
      depthStencilAttachment: {
        view: this.view,
        depthClearValue: 1.0,
        depthLoadOp: "clear",
        depthStoreOp: "store",
      },
    });
    pass.setBindGroup(0, this.group0);
    boxes.drawShadow(pass);
    wedges.drawShadow(pass);
    pass.end();
    this.gpu.queue.submit([encoder.finish()]);
    return vp;
  }

  dispose(): void {
    this.texture.destroy();
  }
}

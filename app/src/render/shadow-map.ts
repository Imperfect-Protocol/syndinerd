/**
 * ShadowMap — five orthographic sun-depth layers from slightly jittered
 * directions (0.5° apart). Re-rendered only when buildings or the sun
 * direction change; building shaders accumulate light across the five
 * directions for soft self-shadows.
 */
import { TEXU } from "imperfect-graphics";
import type {
  GpuDevice, GpuBuffer, WgpuBindGroup, WgpuTexture, WgpuTextureView,
} from "imperfect-graphics";
import type { BoxClump } from "./clumps/box-clump";
import type { WedgeClump } from "./clumps/wedge-clump";

const SHADOW_SIZE = 1024;
const SHADOW_LAYERS = 5;
const SHADOW_ANGLE_RAD = (2.0 * Math.PI) / 180;
const SHADOW_HALF_EXTENT = 56;
const LIGHT_DISTANCE = 160;
const LIGHT_NEAR = 1;
const LIGHT_FAR = 320;

function normalize3(x: number, y: number, z: number): [number, number, number] {
  const len = Math.hypot(x, y, z) || 1;
  return [x / len, y / len, z / len];
}

/** Five sun directions: centre plus four 0.5° offsets in the sun's
 *  tangent plane. */
export function jitteredSunDirs(
  sunDir: readonly [number, number, number],
): Array<[number, number, number]> {
  const [lx, ly, lz] = normalize3(sunDir[0], sunDir[1], sunDir[2]);
  const up: [number, number, number] = Math.abs(lz) > 0.95 ? [0, 1, 0] : [0, 0, 1];
  const [ux, uy, uz] = normalize3(
    ly * up[2] - lz * up[1],
    lz * up[0] - lx * up[2],
    lx * up[1] - ly * up[0],
  );
  const [vx, vy, vz] = normalize3(
    ly * uz - lz * uy,
    lz * ux - lx * uz,
    lx * uy - ly * ux,
  );
  const a = SHADOW_ANGLE_RAD;
  return [
    [lx, ly, lz],
    normalize3(lx + ux * a, ly + uy * a, lz + uz * a),
    normalize3(lx - ux * a, ly - uy * a, lz - uz * a),
    normalize3(lx + vx * a, ly + vy * a, lz + vz * a),
    normalize3(lx - vx * a, ly - vy * a, lz - vz * a),
  ];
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
  private readonly layerViews: WgpuTextureView[];
  private dirty = true;

  constructor(
    private readonly gpu: GpuDevice,
    private readonly group0: WgpuBindGroup,
    private readonly frameUniform: GpuBuffer,
  ) {
    this.texture = gpu.device.createTexture({
      size: { width: SHADOW_SIZE, height: SHADOW_SIZE, depthOrArrayLayers: SHADOW_LAYERS },
      format: "depth32float",
      usage: TEXU.RENDER_ATTACHMENT | TEXU.TEXTURE_BINDING,
    });
    this.view = this.texture.createView({ dimension: "2d-array" });
    this.layerViews = Array.from({ length: SHADOW_LAYERS }, (_, i) =>
      this.texture.createView({ dimension: "2d", baseArrayLayer: i, arrayLayerCount: 1 }),
    );
  }

  markDirty(): void {
    this.dirty = true;
  }

  /** Render the five sun-depth layers if stale; returns their VPs. */
  bake(
    sunDir: readonly [number, number, number],
    centerX: number,
    centerY: number,
    boxes: BoxClump,
    wedges: WedgeClump,
  ): Float32Array | null {
    if (!this.dirty) return null;
    this.dirty = false;
    const dirs = jitteredSunDirs(sunDir);
    const vps = new Float32Array(SHADOW_LAYERS * 16);
    for (let layer = 0; layer < SHADOW_LAYERS; layer++) {
      const vp = sunViewProj(dirs[layer], centerX, centerY);
      vps.set(vp, layer * 16);
      // The depth-only building vertex shaders read frame.viewProj.
      this.gpu.queue.writeBuffer(this.frameUniform.raw, 0, vp);
      const encoder = this.gpu.device.createCommandEncoder();
      const pass = encoder.beginRenderPass({
        colorAttachments: [],
        depthStencilAttachment: {
          view: this.layerViews[layer],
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
    }
    return vps;
  }

  dispose(): void {
    this.texture.destroy();
  }
}

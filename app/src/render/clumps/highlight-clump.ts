/**
 * HighlightClump — the placement preview: one translucent quad per tile of
 * the footprint under the cursor, green where the footprint fits, red where
 * it does not. Drawn above the ground and the grid, below every building.
 */
import { BUF, GpuBuffer, RenderClump, WGSL_COMMON } from "imperfect-graphics";
import type { GpuDevice } from "imperfect-graphics";
import type {
  WgpuBindGroup, WgpuBindGroupLayout, WgpuPipelineLayout,
  WgpuRenderPassEncoder, WgpuRenderPipeline,
} from "imperfect-graphics";
import { terrainWgsl } from "../terrain-wgsl";

const MAX_TILES = 192;

const HIGHLIGHT_WGSL = /* wgsl */ `
struct VOut {
  @builtin(position) clip : vec4<f32>,
  @location(0) uv : vec2<f32>,
  @location(1) @interpolate(flat) valid : f32,
};

@vertex
fn highlightVs(@builtin(vertex_index) vi : u32,
               @location(0) inst : vec4<f32>) -> VOut {
  var quad = array<vec2<f32>, 6>(
    vec2<f32>(0.0, 0.0), vec2<f32>(1.0, 0.0), vec2<f32>(1.0, 1.0),
    vec2<f32>(0.0, 0.0), vec2<f32>(1.0, 1.0), vec2<f32>(0.0, 1.0)
  );
  let p = quad[vi];
  let inset = vec2<f32>(0.06);
  let world = vec2<f32>(inst.x, inst.y) + mix(inset, vec2<f32>(1.0) - inset, p);
  var out : VOut;
  out.clip = frame.viewProj * vec4<f32>(world, surfaceZ(world) + 0.06, 1.0);
  out.uv = p;
  out.valid = inst.z;
  return out;
}

@fragment
fn highlightFs(out : VOut) -> @location(0) vec4<f32> {
  let edge = min(min(out.uv.x, 1.0 - out.uv.x), min(out.uv.y, 1.0 - out.uv.y));
  let border = 1.0 - smoothstep(0.03, 0.10, edge);
  // mode 0 = red (blocked), 1 = green (fits), 2 = dark green (plaza/road claim)
  let tint = select(
    select(vec3<f32>(0.95, 0.28, 0.22), vec3<f32>(0.10, 0.52, 0.22), out.valid > 1.5),
    vec3<f32>(0.25, 0.95, 0.45),
    out.valid > 0.5 && out.valid < 1.5
  );
  return vec4<f32>(tint, 0.16 + 0.34 * border);
}
`;

export class HighlightClump extends RenderClump {
  private pipeline!: WgpuRenderPipeline;
  private readonly pipelineLayout: WgpuPipelineLayout;
  private readonly instances: GpuBuffer;
  private readonly data = new Float32Array(MAX_TILES * 4);
  private count = 0;

  constructor(
    private readonly gpu: GpuDevice,
    private readonly canvasFormat: string,
    private readonly group0: WgpuBindGroup,
    group0Layout: WgpuBindGroupLayout,
    relief = true,
  ) {
    super("highlight");
    const dev = gpu.device;
    this.pipelineLayout = dev.createPipelineLayout({ bindGroupLayouts: [group0Layout] });
    this.instances = GpuBuffer.create(gpu, MAX_TILES * 16, BUF.VERTEX | BUF.COPY_DST);
    this.rebuildPipeline(relief);
  }

  setRelief(relief: boolean): void {
    this.rebuildPipeline(relief);
  }

  private rebuildPipeline(relief: boolean): void {
    const dev = this.gpu.device;
    const module = dev.createShaderModule({
      code: WGSL_COMMON + terrainWgsl(relief) + HIGHLIGHT_WGSL,
    });
    this.pipeline = dev.createRenderPipeline({
      layout: this.pipelineLayout,
      vertex: {
        module, entryPoint: "highlightVs",
        buffers: [{ arrayStride: 16, stepMode: "instance", attributes: [{ shaderLocation: 0, offset: 0, format: "float32x4" }] }],
      },
      fragment: {
        module, entryPoint: "highlightFs",
        targets: [{
          format: this.canvasFormat,
          blend: {
            color: { srcFactor: "src-alpha", dstFactor: "one-minus-src-alpha", operation: "add" },
            alpha: { srcFactor: "one", dstFactor: "one-minus-src-alpha", operation: "add" },
          },
        }],
      },
      primitive: { topology: "triangle-list", cullMode: "none" },
      depthStencil: { format: "depth24plus", depthWriteEnabled: false, depthCompare: "less-equal" },
    });
  }

  /** Show these tiles (global tile coordinates) — footprint tiles green
   *  or red, then the aux tiles (plaza + road claim) in dark green;
   *  null hides everything. */
  show(tiles: Array<[number, number]> | null, valid: boolean, aux: Array<[number, number]> = []): void {
    if (!tiles || tiles.length === 0) {
      this.count = 0;
      return;
    }
    let n = 0;
    for (const [x, y] of tiles) {
      if (n >= MAX_TILES) break;
      const o = n * 4;
      this.data[o] = x;
      this.data[o + 1] = y;
      this.data[o + 2] = valid ? 1 : 0;
      this.data[o + 3] = 0;
      n++;
    }
    for (const [x, y] of aux) {
      if (n >= MAX_TILES) break;
      const o = n * 4;
      this.data[o] = x;
      this.data[o + 1] = y;
      this.data[o + 2] = 2;
      this.data[o + 3] = 0;
      n++;
    }
    this.count = n;
    this.gpu.queue.writeBuffer(this.instances.raw, 0, this.data.subarray(0, n * 4));
  }

  override enqueueKernels(): void {
    // pure draw
  }

  override drawPass(pass: WgpuRenderPassEncoder): void {
    if (this.count === 0) return;
    pass.setPipeline(this.pipeline);
    pass.setBindGroup(0, this.group0);
    pass.setVertexBuffer(0, this.instances.raw);
    pass.draw(6, this.count);
  }
}

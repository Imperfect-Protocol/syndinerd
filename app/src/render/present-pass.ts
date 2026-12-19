/**
 * PresentPass — blits a retained screen-space still image to the canvas.
 * Used both for final presentation and for cheap overlay-only redraws
 * while animation is off (e.g. placement preview over a frozen frame).
 */
import type {
  GpuDevice, WgpuBindGroup, WgpuBindGroupLayout, WgpuCommandEncoder,
  WgpuRenderPipeline, WgpuTextureView,
} from "imperfect-graphics";

const PRESENT_WGSL = /* wgsl */ `
struct VOut {
  @builtin(position) pos : vec4f,
  @location(0) uv : vec2f,
};

@vertex
fn presentVs(@builtin(vertex_index) vi : u32) -> VOut {
  var corners = array<vec2f, 3>(
    vec2f(-1.0, -1.0),
    vec2f(3.0, -1.0),
    vec2f(-1.0, 3.0)
  );
  let p = corners[vi];
  var out : VOut;
  out.pos = vec4f(p, 0.0, 1.0);
  out.uv = vec2f(p.x * 0.5 + 0.5, 0.5 - p.y * 0.5);
  return out;
}

@group(0) @binding(0) var srcTex : texture_2d<f32>;
@group(0) @binding(1) var srcSamp : sampler;

@fragment
fn presentFs(in : VOut) -> @location(0) vec4f {
  return textureSample(srcTex, srcSamp, in.uv);
}
`;

export class PresentPass {
  private readonly layout: WgpuBindGroupLayout;
  private readonly pipeline: WgpuRenderPipeline;
  private readonly sampler: object;
  private group: WgpuBindGroup | null = null;
  private source: WgpuTextureView | null = null;

  constructor(private readonly gpu: GpuDevice, canvasFormat: string) {
    const dev = gpu.device;
    this.layout = dev.createBindGroupLayout({
      entries: [
        { binding: 0, visibility: 0x2, texture: { sampleType: "float" } },
        { binding: 1, visibility: 0x2, sampler: { type: "filtering" } },
      ],
    });
    this.sampler = dev.createSampler({
      addressModeU: "clamp-to-edge",
      addressModeV: "clamp-to-edge",
      magFilter: "linear",
      minFilter: "linear",
    });
    const module = dev.createShaderModule({ code: PRESENT_WGSL });
    this.pipeline = dev.createRenderPipeline({
      layout: dev.createPipelineLayout({ bindGroupLayouts: [this.layout] }),
      vertex: { module, entryPoint: "presentVs" },
      fragment: {
        module, entryPoint: "presentFs",
        targets: [{ format: canvasFormat }],
      },
      primitive: { topology: "triangle-list" },
    });
  }

  render(encoder: WgpuCommandEncoder, canvasView: WgpuTextureView, source: WgpuTextureView): void {
    if (this.source !== source) {
      this.source = source;
      this.group = this.gpu.device.createBindGroup({
        layout: this.layout,
        entries: [
          { binding: 0, resource: source },
          { binding: 1, resource: this.sampler },
        ],
      });
    }
    if (this.group === null) return;
    const pass = encoder.beginRenderPass({
      colorAttachments: [{
        view: canvasView,
        clearValue: { r: 0, g: 0, b: 0, a: 1 },
        loadOp: "clear",
        storeOp: "store",
      }],
    });
    pass.setPipeline(this.pipeline);
    pass.setBindGroup(0, this.group);
    pass.draw(3);
    pass.end();
  }
}

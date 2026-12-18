/**
 * GlarePass — screen-space specular glare.
 *
 * Pass A renders only building specular reflections into an off-screen
 * glare source texture (reusing the main pass depth buffer so occluded
 * highlights don't leak). Pass B convolves that texture with a 5×5
 * kernel (sum 20) and adds the result to the canvas with additive blend.
 *
 * Kernel:
 *   0 0 2 0 0
 *   0 1 1 1 0
 *   2 1 4 1 2
 *   0 1 1 1 0
 *   0 0 2 0 0   ÷ 20
 */
import { TEXU } from "imperfect-graphics";
import type {
  GpuDevice, WgpuBindGroup, WgpuBindGroupLayout, WgpuCommandEncoder,
  WgpuRenderPassEncoder, WgpuRenderPipeline, WgpuTexture, WgpuTextureView,
} from "imperfect-graphics";
import type { BoxClump } from "./clumps/box-clump";
import type { WedgeClump } from "./clumps/wedge-clump";

const GLARE_STRENGTH = 2.5;

const GLARE_WGSL = /* wgsl */ `
@group(0) @binding(0) var glareTex : texture_2d<f32>;

@vertex
fn glareVs(@builtin(vertex_index) vi : u32) -> @builtin(position) vec4<f32> {
  var corners = array<vec2<f32>, 3>(
    vec2<f32>(-1.0, -1.0),
    vec2<f32>(3.0, -1.0),
    vec2<f32>(-1.0, 3.0)
  );
  return vec4<f32>(corners[vi], 0.0, 1.0);
}

fn glareWeight(x : i32, y : i32) -> f32 {
  let ax = abs(x);
  let ay = abs(y);
  if (ay == 2) { return select(0.0, 2.0, ax == 0); }
  if (ay == 1) { return select(0.0, 1.0, ax <= 1); }
  if (ax == 0) { return 4.0; }
  if (ax == 1) { return 1.0; }
  if (ax == 2) { return 2.0; }
  return 0.0;
}

@fragment
fn glareFs(@builtin(position) frag : vec4<f32>) -> @location(0) vec4<f32> {
  let dims = vec2i(textureDimensions(glareTex));
  let c = vec2i(floor(frag.xy));
  var sum = vec3<f32>(0.0);
  for (var y = -2; y <= 2; y = y + 1) {
    for (var x = -2; x <= 2; x = x + 1) {
      let w = glareWeight(x, y);
      if (w > 0.0) {
        let p = clamp(c + vec2i(x, y), vec2i(0), dims - vec2i(1));
        sum = sum + w * textureLoad(glareTex, p, 0).rgb;
      }
    }
  }
  return vec4<f32>(sum / 20.0 * ${GLARE_STRENGTH.toFixed(3)}, 1.0);
}
`;

export class GlarePass {
  private readonly layout: WgpuBindGroupLayout;
  private readonly pipeline: WgpuRenderPipeline;
  private target: WgpuTexture | null = null;
  private targetView: WgpuTextureView | null = null;
  private bindGroup: WgpuBindGroup | null = null;
  private width = 0;
  private height = 0;

  constructor(private readonly gpu: GpuDevice, canvasFormat: string) {
    const dev = gpu.device;
    this.layout = dev.createBindGroupLayout({
      entries: [
        { binding: 0, visibility: 0x2, texture: { sampleType: "float" } },
      ],
    });
    this.pipeline = dev.createRenderPipeline({
      layout: dev.createPipelineLayout({ bindGroupLayouts: [this.layout] }),
      vertex: {
        module: dev.createShaderModule({ code: GLARE_WGSL }),
        entryPoint: "glareVs",
      },
      fragment: {
        module: dev.createShaderModule({ code: GLARE_WGSL }),
        entryPoint: "glareFs",
        targets: [{
          format: canvasFormat,
          blend: {
            color: { srcFactor: "one", dstFactor: "one", operation: "add" },
            alpha: { srcFactor: "zero", dstFactor: "one", operation: "add" },
          },
        }],
      },
      primitive: { topology: "triangle-list" },
    });
  }

  resize(width: number, height: number): void {
    if (width === this.width && height === this.height && this.targetView !== null) return;
    this.target?.destroy();
    this.width = width;
    this.height = height;
    this.target = this.gpu.device.createTexture({
      size: { width, height },
      format: "rgba8unorm",
      usage: TEXU.RENDER_ATTACHMENT | TEXU.TEXTURE_BINDING,
    });
    this.targetView = this.target.createView();
    this.bindGroup = this.gpu.device.createBindGroup({
      layout: this.layout,
      entries: [{ binding: 0, resource: this.targetView }],
    });
  }

  render(
    encoder: WgpuCommandEncoder,
    canvasView: WgpuTextureView,
    depthView: WgpuTextureView,
    boxes: BoxClump,
    wedges: WedgeClump,
  ): void {
    if (this.targetView === null || this.bindGroup === null) return;
    // Pass A: specular-only source into the off-screen glare texture.
    const source = encoder.beginRenderPass({
      colorAttachments: [{
        view: this.targetView,
        clearValue: { r: 0, g: 0, b: 0, a: 1 },
        loadOp: "clear",
        storeOp: "store",
      }],
      depthStencilAttachment: {
        view: depthView,
        depthClearValue: 1.0,
        depthLoadOp: "load",
        depthStoreOp: "store",
      },
    });
    boxes.drawGlare(source);
    wedges.drawGlare(source);
    source.end();
    // Pass B: 5×5 convolution, additive onto the already-rendered canvas.
    const pass: WgpuRenderPassEncoder = encoder.beginRenderPass({
      colorAttachments: [{
        view: canvasView,
        clearValue: { r: 0, g: 0, b: 0, a: 0 },
        loadOp: "load",
        storeOp: "store",
      }],
    });
    pass.setPipeline(this.pipeline);
    pass.setBindGroup(0, this.bindGroup);
    pass.draw(3);
    pass.end();
  }

  dispose(): void {
    this.target?.destroy();
    this.target = null;
    this.targetView = null;
    this.bindGroup = null;
  }
}

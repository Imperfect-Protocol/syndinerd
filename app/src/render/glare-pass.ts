/**
 * GlarePass — screen-space specular glare stage.
 *
 * Pass A renders only building specular reflections into an off-screen
 * glare source texture (at full/half/quarter resolution) reusing the
 * main depth buffer. Pass B convolves that texture with a compile-time
 * unrolled kernel (1×1 / 3×3 / 5×5, non-zero taps only) and adds the
 * result onto the canvas.
 */
import { BUF, GpuBuffer, TEXU } from "imperfect-graphics";
import type {
  GpuDevice, WgpuBindGroup, WgpuBindGroupLayout, WgpuCommandEncoder,
  WgpuRenderPassEncoder, WgpuRenderPipeline, WgpuTexture, WgpuTextureView,
} from "imperfect-graphics";
import type { BoxClump } from "./clumps/box-clump";
import type { WedgeClump } from "./clumps/wedge-clump";

const GLARE_STRENGTH = 2.5;

function kernelTaps(size: 1 | 3 | 5): Array<[number, number, number]> {
  if (size === 1) return [[0, 0, 1]];
  if (size === 3) {
    return [
      [-1, -1, 1], [0, -1, 2], [1, -1, 1],
      [-1, 0, 2], [0, 0, 4], [1, 0, 2],
      [-1, 1, 1], [0, 1, 2], [1, 1, 1],
    ];
  }
  return [
    [0, -2, 2],
    [-1, -1, 1], [0, -1, 1], [1, -1, 1],
    [-2, 0, 2], [-1, 0, 1], [0, 0, 4], [1, 0, 1], [2, 0, 2],
    [-1, 1, 1], [0, 1, 1], [1, 1, 1],
    [0, 2, 2],
  ];
}

function glareWgsl(size: 1 | 3 | 5): string {
  const taps = kernelTaps(size);
  const sum = taps.reduce((n, [, , w]) => n + w, 0);
  const lines = taps.map(([dx, dy, w]) =>
    `    sum = sum + ${w.toFixed(1)} * textureLoad(glareTex, clamp(c + vec2i(${dx}, ${dy}), vec2i(0), dims - vec2i(1)), 0).rgb;`,
  ).join("\n");
  return /* wgsl */ `
struct GlareUniforms {
  scale : vec4f,
};
@group(0) @binding(0) var glareTex : texture_2d<f32>;
@group(0) @binding(1) var<uniform> gu : GlareUniforms;

@vertex
fn glareVs(@builtin(vertex_index) vi : u32) -> @builtin(position) vec4<f32> {
  var corners = array<vec2<f32>, 3>(
    vec2<f32>(-1.0, -1.0),
    vec2<f32>(3.0, -1.0),
    vec2<f32>(-1.0, 3.0)
  );
  return vec4<f32>(corners[vi], 0.0, 1.0);
}

@fragment
fn glareFs(@builtin(position) frag : vec4<f32>) -> @location(0) vec4<f32> {
  let dims = vec2i(textureDimensions(glareTex));
  let c = vec2i(floor(frag.xy * gu.scale.xy));
  var sum = vec3<f32>(0.0);
${lines}
  return vec4<f32>(sum / ${sum.toFixed(1)} * ${GLARE_STRENGTH.toFixed(3)}, 1.0);
}
`;
}

export class GlarePass {
  private readonly layout: WgpuBindGroupLayout;
  private readonly uniform: GpuBuffer;
  private readonly uniformData = new Float32Array(4);
  private pipeline: WgpuRenderPipeline;
  private target: WgpuTexture | null = null;
  private targetView: WgpuTextureView | null = null;
  private depthTarget: WgpuTexture | null = null;
  private depthTargetView: WgpuTextureView | null = null;
  private bindGroup: WgpuBindGroup | null = null;
  private canvasW = 0;
  private canvasH = 0;
  private targetW = 0;
  private targetH = 0;
  private kernelSize: 1 | 3 | 5 = 5;
  private divisor: 1 | 2 | 4 = 1;

  constructor(private readonly gpu: GpuDevice, private readonly canvasFormat: string) {
    const dev = gpu.device;
    this.layout = dev.createBindGroupLayout({
      entries: [
        { binding: 0, visibility: 0x2, texture: { sampleType: "float" } },
        { binding: 1, visibility: 0x2, buffer: { type: "uniform" } },
      ],
    });
    this.uniform = GpuBuffer.create(gpu, 16, BUF.UNIFORM | BUF.COPY_DST);
    this.pipeline = this.buildPipeline();
  }

  private buildPipeline(): WgpuRenderPipeline {
    const dev = this.gpu.device;
    const module = dev.createShaderModule({ code: glareWgsl(this.kernelSize) });
    return dev.createRenderPipeline({
      layout: dev.createPipelineLayout({ bindGroupLayouts: [this.layout] }),
      vertex: { module, entryPoint: "glareVs" },
      fragment: {
        module, entryPoint: "glareFs",
        targets: [{
          format: this.canvasFormat,
          blend: {
            color: { srcFactor: "one", dstFactor: "one", operation: "add" },
            alpha: { srcFactor: "zero", dstFactor: "one", operation: "add" },
          },
        }],
      },
      primitive: { topology: "triangle-list" },
    });
  }

  setKernel(size: 1 | 3 | 5): void {
    if (size === this.kernelSize) return;
    this.kernelSize = size;
    this.pipeline = this.buildPipeline();
  }

  setResolutionDivisor(divisor: 1 | 2 | 4): void {
    if (divisor === this.divisor) return;
    this.divisor = divisor;
    if (this.canvasW > 0 && this.canvasH > 0) this.resize(this.canvasW, this.canvasH);
  }

  resize(width: number, height: number): void {
    this.canvasW = width;
    this.canvasH = height;
    const tw = Math.max(1, Math.ceil(width / this.divisor));
    const th = Math.max(1, Math.ceil(height / this.divisor));
    if (tw === this.targetW && th === this.targetH && this.targetView !== null) return;
    this.target?.destroy();
    this.depthTarget?.destroy();
    this.targetW = tw;
    this.targetH = th;
    this.target = this.gpu.device.createTexture({
      size: { width: tw, height: th },
      format: "rgba8unorm",
      usage: TEXU.RENDER_ATTACHMENT | TEXU.TEXTURE_BINDING,
    });
    this.targetView = this.target.createView();
    // At reduced resolution the source pass cannot share the full-size
    // main depth attachment, so it gets a matching reduced depth buffer
    // (populated by a depth-only prepass in render()).
    if (this.divisor > 1) {
      this.depthTarget = this.gpu.device.createTexture({
        size: { width: tw, height: th },
        format: "depth24plus",
        usage: TEXU.RENDER_ATTACHMENT,
      });
      this.depthTargetView = this.depthTarget.createView();
    } else {
      this.depthTarget = null;
      this.depthTargetView = null;
    }
    this.bindGroup = this.gpu.device.createBindGroup({
      layout: this.layout,
      entries: [
        { binding: 0, resource: this.targetView },
        { binding: 1, resource: { buffer: this.uniform.raw } },
      ],
    });
    this.uniformData[0] = tw / Math.max(1, width);
    this.uniformData[1] = th / Math.max(1, height);
    this.uniformData[2] = 0;
    this.uniformData[3] = 0;
    this.gpu.queue.writeBuffer(this.uniform.raw, 0, this.uniformData);
  }

  render(
    encoder: WgpuCommandEncoder,
    canvasView: WgpuTextureView,
    depthView: WgpuTextureView,
    boxes: BoxClump,
    wedges: WedgeClump,
  ): void {
    if (this.targetView === null || this.bindGroup === null) return;
    let sourceDepth = depthView;
    if (this.depthTargetView !== null) {
      sourceDepth = this.depthTargetView;
      const prepass = encoder.beginRenderPass({
        colorAttachments: [],
        depthStencilAttachment: {
          view: this.depthTargetView,
          depthClearValue: 1.0,
          depthLoadOp: "clear",
          depthStoreOp: "store",
        },
      });
      boxes.drawGlareDepth(prepass);
      wedges.drawGlareDepth(prepass);
      prepass.end();
    }
    const source = encoder.beginRenderPass({
      colorAttachments: [{
        view: this.targetView,
        clearValue: { r: 0, g: 0, b: 0, a: 1 },
        loadOp: "clear",
        storeOp: "store",
      }],
      depthStencilAttachment: {
        view: sourceDepth,
        depthClearValue: 1.0,
        depthLoadOp: "load",
        depthStoreOp: "store",
      },
    });
    boxes.drawGlare(source);
    wedges.drawGlare(source);
    source.end();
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
    this.depthTarget?.destroy();
    this.depthTarget = null;
    this.depthTargetView = null;
    this.bindGroup = null;
  }
}

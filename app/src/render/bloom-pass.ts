/**
 * BloomPass — final screen-space bloom stage.
 *
 * Extracts bright areas from the rendered scene into a half-resolution
 * target, runs a separable 9-tap Gaussian blur (horizontal + vertical),
 * then composites scene + bloom onto the canvas.
 */
import { TEXU } from "imperfect-graphics";
import type {
  GpuDevice, WgpuBindGroup, WgpuBindGroupLayout, WgpuCommandEncoder,
  WgpuRenderPipeline, WgpuTexture, WgpuTextureView,
} from "imperfect-graphics";

const BLOOM_THRESHOLD = 0.72;
const BLOOM_STRENGTH = 0.85;

const BLOOM_WGSL = /* wgsl */ `
struct VOut {
  @builtin(position) pos : vec4f,
  @location(0) uv : vec2f,
};

@vertex
fn fullVs(@builtin(vertex_index) vi : u32) -> VOut {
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
fn extractFs(in : VOut) -> @location(0) vec4f {
  let c = textureSample(srcTex, srcSamp, in.uv).rgb;
  let brightness = max(c.r, max(c.g, c.b));
  let t = max(brightness - ${BLOOM_THRESHOLD.toFixed(3)}, 0.0) / max(brightness, 1e-4);
  return vec4f(c * t, 1.0);
}

fn blurTap(uv : vec2f, offset : vec2f, texel : vec2f) -> vec3f {
  return textureSample(srcTex, srcSamp, uv + offset * texel).rgb;
}

fn blur9(uv : vec2f, direction : vec2f) -> vec3f {
  let dims = vec2f(f32(textureDimensions(srcTex).x), f32(textureDimensions(srcTex).y));
  let texel = direction / max(dims, vec2f(1.0));
  var sum = blurTap(uv, vec2f(0.0), texel) * 0.227027;
  sum += (blurTap(uv, vec2f(1.0), texel) + blurTap(uv, vec2f(-1.0), texel)) * 0.1945946;
  sum += (blurTap(uv, vec2f(2.0), texel) + blurTap(uv, vec2f(-2.0), texel)) * 0.1216216;
  sum += (blurTap(uv, vec2f(3.0), texel) + blurTap(uv, vec2f(-3.0), texel)) * 0.054054;
  sum += (blurTap(uv, vec2f(4.0), texel) + blurTap(uv, vec2f(-4.0), texel)) * 0.016216;
  return sum;
}

@fragment
fn blurHFs(in : VOut) -> @location(0) vec4f {
  return vec4f(blur9(in.uv, vec2f(1.0, 0.0)), 1.0);
}

@fragment
fn blurVFs(in : VOut) -> @location(0) vec4f {
  return vec4f(blur9(in.uv, vec2f(0.0, 1.0)), 1.0);
}

@group(0) @binding(0) var sceneTex : texture_2d<f32>;
@group(0) @binding(1) var bloomTex : texture_2d<f32>;
@group(0) @binding(2) var compSamp : sampler;

@fragment
fn compositeFs(in : VOut) -> @location(0) vec4f {
  let scene = textureSample(sceneTex, compSamp, in.uv);
  let bloom = textureSample(bloomTex, compSamp, in.uv).rgb;
  return vec4f(scene.rgb + bloom * ${BLOOM_STRENGTH.toFixed(3)}, scene.a);
}
`;

export class BloomPass {
  private readonly singleLayout: WgpuBindGroupLayout;
  private readonly compositeLayout: WgpuBindGroupLayout;
  private readonly extractPipeline: WgpuRenderPipeline;
  private readonly blurHPipeline: WgpuRenderPipeline;
  private readonly blurVPipeline: WgpuRenderPipeline;
  private readonly compositePipeline: WgpuRenderPipeline;
  private readonly sampler: object;
  private bloomA: WgpuTexture | null = null;
  private bloomB: WgpuTexture | null = null;
  private bloomAView: WgpuTextureView | null = null;
  private bloomBView: WgpuTextureView | null = null;
  private resultTexture: WgpuTexture | null = null;
  private resultView: WgpuTextureView | null = null;
  private extractGroup: WgpuBindGroup | null = null;
  private blurHGroup: WgpuBindGroup | null = null;
  private blurVGroup: WgpuBindGroup | null = null;
  private compositeGroup: WgpuBindGroup | null = null;
  private width = 0;
  private height = 0;
  private sceneView: WgpuTextureView | null = null;

  constructor(private readonly gpu: GpuDevice, private readonly canvasFormat: string) {
    const dev = gpu.device;
    this.singleLayout = dev.createBindGroupLayout({
      entries: [
        { binding: 0, visibility: 0x2, texture: { sampleType: "float" } },
        { binding: 1, visibility: 0x2, sampler: { type: "filtering" } },
      ],
    });
    this.compositeLayout = dev.createBindGroupLayout({
      entries: [
        { binding: 0, visibility: 0x2, texture: { sampleType: "float" } },
        { binding: 1, visibility: 0x2, texture: { sampleType: "float" } },
        { binding: 2, visibility: 0x2, sampler: { type: "filtering" } },
      ],
    });
    this.sampler = dev.createSampler({
      addressModeU: "clamp-to-edge",
      addressModeV: "clamp-to-edge",
      magFilter: "linear",
      minFilter: "linear",
    });
    const module = dev.createShaderModule({ code: BLOOM_WGSL });
    const singleLayout = dev.createPipelineLayout({ bindGroupLayouts: [this.singleLayout] });
    const compositeLayout = dev.createPipelineLayout({ bindGroupLayouts: [this.compositeLayout] });
    const base = { primitive: { topology: "triangle-list" } } as const;
    this.extractPipeline = dev.createRenderPipeline({
      ...base,
      layout: singleLayout,
      vertex: { module, entryPoint: "fullVs" },
      fragment: { module, entryPoint: "extractFs", targets: [{ format: "rgba8unorm" }] },
    });
    this.blurHPipeline = dev.createRenderPipeline({
      ...base,
      layout: singleLayout,
      vertex: { module, entryPoint: "fullVs" },
      fragment: { module, entryPoint: "blurHFs", targets: [{ format: "rgba8unorm" }] },
    });
    this.blurVPipeline = dev.createRenderPipeline({
      ...base,
      layout: singleLayout,
      vertex: { module, entryPoint: "fullVs" },
      fragment: { module, entryPoint: "blurVFs", targets: [{ format: "rgba8unorm" }] },
    });
    this.compositePipeline = dev.createRenderPipeline({
      ...base,
      layout: compositeLayout,
      vertex: { module, entryPoint: "fullVs" },
      fragment: { module, entryPoint: "compositeFs", targets: [{ format: this.canvasFormat }] },
    });
  }

  resize(width: number, height: number, sceneView: WgpuTextureView): void {
    this.sceneView = sceneView;
    if (width !== this.width || height !== this.height || this.bloomA === null) {
      this.width = width;
      this.height = height;
      const bw = Math.max(1, Math.ceil(width / 2));
      const bh = Math.max(1, Math.ceil(height / 2));
      this.bloomA?.destroy();
      this.bloomB?.destroy();
      this.bloomA = this.gpu.device.createTexture({
        size: { width: bw, height: bh },
        format: "rgba8unorm",
        usage: TEXU.RENDER_ATTACHMENT | TEXU.TEXTURE_BINDING,
      });
      this.bloomB = this.gpu.device.createTexture({
        size: { width: bw, height: bh },
        format: "rgba8unorm",
        usage: TEXU.RENDER_ATTACHMENT | TEXU.TEXTURE_BINDING,
      });
      this.bloomAView = this.bloomA.createView();
      this.bloomBView = this.bloomB.createView();
      this.resultTexture?.destroy();
      this.resultTexture = this.gpu.device.createTexture({
        size: { width, height },
        format: this.canvasFormat,
        usage: TEXU.RENDER_ATTACHMENT | TEXU.TEXTURE_BINDING,
      });
      this.resultView = this.resultTexture.createView();
    }
    this.rebuildGroups();
  }

  get compositeView(): WgpuTextureView | null {
    return this.resultView;
  }

  private rebuildGroups(): void {
    if (this.sceneView === null || this.bloomAView === null || this.bloomBView === null) return;
    const dev = this.gpu.device;
    this.extractGroup = dev.createBindGroup({
      layout: this.singleLayout,
      entries: [
        { binding: 0, resource: this.sceneView },
        { binding: 1, resource: this.sampler },
      ],
    });
    this.blurHGroup = dev.createBindGroup({
      layout: this.singleLayout,
      entries: [
        { binding: 0, resource: this.bloomAView },
        { binding: 1, resource: this.sampler },
      ],
    });
    this.blurVGroup = dev.createBindGroup({
      layout: this.singleLayout,
      entries: [
        { binding: 0, resource: this.bloomBView },
        { binding: 1, resource: this.sampler },
      ],
    });
    this.compositeGroup = dev.createBindGroup({
      layout: this.compositeLayout,
      entries: [
        { binding: 0, resource: this.sceneView },
        { binding: 1, resource: this.bloomAView },
        { binding: 2, resource: this.sampler },
      ],
    });
  }

  render(encoder: WgpuCommandEncoder): void {
    if (this.bloomAView === null || this.bloomBView === null || this.resultView === null) return;
    if (this.extractGroup === null || this.blurHGroup === null
      || this.blurVGroup === null || this.compositeGroup === null) return;
    const fullscreen = (
      view: WgpuTextureView, pipeline: WgpuRenderPipeline, group: WgpuBindGroup,
    ): void => {
      const pass = encoder.beginRenderPass({
        colorAttachments: [{
          view,
          clearValue: { r: 0, g: 0, b: 0, a: 1 },
          loadOp: "clear",
          storeOp: "store",
        }],
      });
      pass.setPipeline(pipeline);
      pass.setBindGroup(0, group);
      pass.draw(3);
      pass.end();
    };
    fullscreen(this.bloomAView, this.extractPipeline, this.extractGroup);
    fullscreen(this.bloomBView, this.blurHPipeline, this.blurHGroup);
    fullscreen(this.bloomAView, this.blurVPipeline, this.blurVGroup);
    fullscreen(this.resultView, this.compositePipeline, this.compositeGroup);
  }

  dispose(): void {
    this.bloomA?.destroy();
    this.bloomB?.destroy();
    this.resultTexture?.destroy();
    this.bloomA = null;
    this.bloomB = null;
    this.bloomAView = null;
    this.bloomBView = null;
    this.resultTexture = null;
    this.resultView = null;
  }
}

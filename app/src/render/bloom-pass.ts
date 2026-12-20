/**
 * BloomPass — final screen-space bloom stage.
 *
 * Extracts bright areas from the rendered scene into a half-resolution
 * target, runs a separable 9-tap Gaussian blur (horizontal + vertical),
 * then composites scene + bloom onto the canvas.
 */
import { TEXU } from "imperfect-graphics";
import { BLOOM_STRENGTH, BLOOM_THRESHOLD, BLOOM_WGSL } from "./bloom-wgsl";
import type {
  GpuDevice, WgpuBindGroup, WgpuBindGroupLayout, WgpuCommandEncoder,
  WgpuRenderPipeline, WgpuTexture, WgpuTextureView,
} from "imperfect-graphics";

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

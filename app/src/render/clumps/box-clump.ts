/**
 * BoxClump — syndinerd's buildings as instanced boxes.
 *
 * Compile-time pipeline variants: PBR vs plain-colour base, light-map
 * multiply stage, radiosity additive stage, and a specular-only glare
 * stage. No feature on/off branches live in the shaders; toggling a
 * setting rebuilds the pipeline set.
 */
import {
  BUF, GpuBuffer, RenderClump, WGSL_COMMON, wgslMaterial,
} from "imperfect-graphics";
import type {
  GpuDevice, WgpuBindGroup, WgpuBindGroupLayout, WgpuPipelineLayout,
  WgpuRenderPassEncoder, WgpuRenderPipeline,
} from "imperfect-graphics";
import { MAX_BOX_INSTANCES } from "../templates";
import { ROT2_WGSL } from "./rot2.wgsl";
import { boxWgsl } from "./box-shader";
import type { MaterialResources } from "../materials";
import {
  DEFAULT_RENDER_CONFIG, materialShaderConfig,
  type RenderConfig,
} from "../render-config";
import { cullInstances, planesEqual, type FrustumPlanes } from "./instance-cull";

export class BoxClump extends RenderClump {
  private basePipeline!: WgpuRenderPipeline;
  private lightPipeline: WgpuRenderPipeline | null = null;
  private radioPipeline: WgpuRenderPipeline | null = null;
  private glarePipeline!: WgpuRenderPipeline;
  private glareDepthPipeline!: WgpuRenderPipeline;
  private readonly pipelineLayout: WgpuPipelineLayout;
  private readonly shadowLayout: WgpuPipelineLayout;
  private readonly featureLayout: WgpuPipelineLayout;
  private featurePipeline!: WgpuRenderPipeline;
  private readonly instances: GpuBuffer;
  private readonly shadowInstances: GpuBuffer;
  private shadowCount = 0;
  private shadowPipeline!: WgpuRenderPipeline;
  private sourceData = new Float32Array(0);
  private sourceCount = 0;
  private readonly visibleScratch = new Float32Array(MAX_BOX_INSTANCES * 16);
  private visibleCount = 0;
  private lastPlanes: FrustumPlanes | null = null;
  private config: RenderConfig = DEFAULT_RENDER_CONFIG;

  constructor(
    private readonly gpu: GpuDevice,
    private readonly canvasFormat: string,
    private readonly group0: WgpuBindGroup,
    group0Layout: WgpuBindGroupLayout,
    private readonly materials: MaterialResources,
    config: RenderConfig = DEFAULT_RENDER_CONFIG,
  ) {
    super("boxes");
    const dev = gpu.device;
    this.pipelineLayout = dev.createPipelineLayout({
      bindGroupLayouts: [group0Layout, materials.layout],
    });
    this.shadowLayout = dev.createPipelineLayout({
      bindGroupLayouts: [group0Layout],
    });
    this.featureLayout = dev.createPipelineLayout({
      bindGroupLayouts: [group0Layout, materials.featureLayout],
    });
    this.instances = GpuBuffer.create(gpu, MAX_BOX_INSTANCES * 64, BUF.VERTEX | BUF.COPY_DST);
    this.shadowInstances = GpuBuffer.create(gpu, MAX_BOX_INSTANCES * 64, BUF.VERTEX | BUF.COPY_DST);
    this.rebuildPipelines(config);
  }

  setConfig(config: RenderConfig): void {
    this.config = config;
    this.rebuildPipelines(config);
  }

  /** Declarative WebGPU pipeline table (base, light, radio, glare, shadow, feature variants) kept together for binding parity with the shader chunks. */
  private rebuildPipelines(config: RenderConfig): void {
    const dev = this.gpu.device;
    const module = dev.createShaderModule({
      code: WGSL_COMMON + wgslMaterial(materialShaderConfig(config)) + boxWgsl(materialShaderConfig(config)),
    });
    const layout = this.pipelineLayout;
    const base = {
      layout,
      primitive: { topology: "triangle-list", cullMode: "none" },
    } as const;
    const vertex = {
      module, entryPoint: "boxVs",
      buffers: [
        { arrayStride: 64, stepMode: "instance", attributes: [
          { shaderLocation: 0, offset: 0, format: "float32x4" },
          { shaderLocation: 1, offset: 16, format: "float32x4" },
          { shaderLocation: 2, offset: 32, format: "float32x4" },
          { shaderLocation: 3, offset: 48, format: "float32x4" },
        ] },
      ],
    };
    const multiplyBlend = {
      color: { srcFactor: "dst", dstFactor: "zero", operation: "add" },
      alpha: { srcFactor: "zero", dstFactor: "one", operation: "add" },
    };
    const additiveBlend = {
      color: { srcFactor: "one", dstFactor: "one", operation: "add" },
      alpha: { srcFactor: "zero", dstFactor: "one", operation: "add" },
    };
    this.basePipeline = dev.createRenderPipeline({
      ...base,
      vertex,
      fragment: { module, entryPoint: "boxBaseFs", targets: [{ format: this.canvasFormat }] },
      depthStencil: { format: "depth24plus", depthWriteEnabled: true, depthCompare: "less" },
    });
    this.featurePipeline = dev.createRenderPipeline({
      ...base,
      layout: this.featureLayout,
      vertex,
      fragment: { module, entryPoint: "boxFeatureFs", targets: [{ format: "rgba8unorm" }] },
      depthStencil: { format: "depth24plus", depthWriteEnabled: true, depthCompare: "less" },
    });
    this.glarePipeline = dev.createRenderPipeline({
      ...base,
      vertex,
      fragment: { module, entryPoint: "boxGlareFs", targets: [{ format: "rgba8unorm" }] },
      depthStencil: { format: "depth24plus", depthWriteEnabled: false, depthCompare: "less-equal" },
    });
    this.glareDepthPipeline = dev.createRenderPipeline({
      ...base,
      vertex,
      depthStencil: { format: "depth24plus", depthWriteEnabled: true, depthCompare: "less" },
    });
    this.shadowPipeline = dev.createRenderPipeline({
      ...base,
      layout: this.shadowLayout,
      vertex,
      depthStencil: { format: "depth32float", depthWriteEnabled: true, depthCompare: "less" },
    });
    this.lightPipeline = config.lightmap ? dev.createRenderPipeline({
      ...base,
      vertex,
      fragment: {
        module, entryPoint: "boxLightFs",
        targets: [{ format: this.canvasFormat, blend: multiplyBlend }],
      },
      depthStencil: { format: "depth24plus", depthWriteEnabled: false, depthCompare: "less-equal" },
    }) : null;
    this.radioPipeline = config.lightmap && config.radiosity ? dev.createRenderPipeline({
      ...base,
      vertex,
      fragment: {
        module, entryPoint: "boxRadioFs",
        targets: [{ format: this.canvasFormat, blend: additiveBlend }],
      },
      depthStencil: { format: "depth24plus", depthWriteEnabled: false, depthCompare: "less-equal" },
    }) : null;
  }

  setInstances(data: Float32Array, count: number): void {
    this.sourceCount = Math.min(count, MAX_BOX_INSTANCES);
    this.sourceData = data.slice(0, this.sourceCount * 16);
    this.visibleCount = this.sourceCount;
    this.shadowCount = this.sourceCount;
    this.lastPlanes = null;
    if (this.sourceCount > 0) {
      this.gpu.queue.writeBuffer(this.instances.raw, 0, this.sourceData);
      this.gpu.queue.writeBuffer(this.shadowInstances.raw, 0, this.sourceData);
    }
  }

  /** Feature-map prepass: writes the resolved material layer per pixel. */
  drawFeature(pass: WgpuRenderPassEncoder): void {
    if (this.visibleCount === 0) return;
    pass.setPipeline(this.featurePipeline);
    pass.setBindGroup(0, this.group0);
    pass.setBindGroup(1, this.materials.featureGroup);
    pass.setVertexBuffer(0, this.instances.raw);
    pass.draw(36, this.visibleCount);
  }

  /** Sun-depth pass over all box parts (including off-camera occluders). */
  drawShadow(pass: WgpuRenderPassEncoder): void {
    if (this.shadowCount === 0) return;
    pass.setPipeline(this.shadowPipeline);
    pass.setBindGroup(0, this.group0);
    pass.setVertexBuffer(0, this.shadowInstances.raw);
    pass.draw(36, this.shadowCount);
  }

  /** Keep only building parts intersecting the camera frustum. */
  setFrustum(planes: FrustumPlanes): void {
    if (this.lastPlanes !== null && planesEqual(this.lastPlanes, planes)) return;
    this.lastPlanes = planes;
    const n = cullInstances(planes, this.sourceData, this.sourceCount, this.visibleScratch);
    this.visibleCount = n;
    if (n > 0) {
      this.gpu.queue.writeBuffer(this.instances.raw, 0, this.visibleScratch.subarray(0, n * 16));
    }
  }

  override enqueueKernels(): void {
    // static instances — a pure draw
  }

  override drawPass(pass: WgpuRenderPassEncoder): void {
    if (this.visibleCount === 0) return;
    pass.setPipeline(this.basePipeline);
    pass.setBindGroup(0, this.group0);
    pass.setBindGroup(1, this.materials.bindGroup);
    pass.setVertexBuffer(0, this.instances.raw);
    pass.draw(36, this.visibleCount);
  }

  drawLightPass(pass: WgpuRenderPassEncoder): void {
    if (this.visibleCount === 0 || this.lightPipeline === null) return;
    pass.setPipeline(this.lightPipeline);
    pass.setBindGroup(0, this.group0);
    pass.setBindGroup(1, this.materials.bindGroup);
    pass.setVertexBuffer(0, this.instances.raw);
    pass.draw(36, this.visibleCount);
  }

  drawRadioPass(pass: WgpuRenderPassEncoder): void {
    if (this.visibleCount === 0 || this.radioPipeline === null) return;
    pass.setPipeline(this.radioPipeline);
    pass.setBindGroup(0, this.group0);
    pass.setBindGroup(1, this.materials.bindGroup);
    pass.setVertexBuffer(0, this.instances.raw);
    pass.draw(36, this.visibleCount);
  }

  /** Depth-only prepass for the reduced-resolution glare target. */
  drawGlareDepth(pass: WgpuRenderPassEncoder): void {
    if (this.visibleCount === 0) return;
    pass.setPipeline(this.glareDepthPipeline);
    pass.setBindGroup(0, this.group0);
    pass.setBindGroup(1, this.materials.bindGroup);
    pass.setVertexBuffer(0, this.instances.raw);
    pass.draw(36, this.visibleCount);
  }

  /** Specular-only pass into the off-screen glare source texture. */
  drawGlare(pass: WgpuRenderPassEncoder): void {
    if (this.visibleCount === 0) return;
    pass.setPipeline(this.glarePipeline);
    pass.setBindGroup(0, this.group0);
    pass.setBindGroup(1, this.materials.bindGroup);
    pass.setVertexBuffer(0, this.instances.raw);
    pass.draw(36, this.visibleCount);
  }
}

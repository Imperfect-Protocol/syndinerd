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
import type { MaterialResources } from "../materials";
import {
  DEFAULT_RENDER_CONFIG, materialShaderConfig,
  type MaterialShaderConfig, type RenderConfig,
} from "../render-config";
import { cullInstances, planesEqual, type FrustumPlanes } from "./instance-cull";

function boxWgsl(config: MaterialShaderConfig): string {
  const pbr = config.textures;
  const featureOn = config.featureMap !== false;
  const materialCount = Math.max(1, config.materialCount ?? 10);
  const pbrSetup = pbr ? /* wgsl */ `
  let pbr = materialSamplePbr(uv, out.screenUV, i32(out.mat + 0.5), out.world);
  let col = pbr.albedo;
  let geomN = normalize(out.normal);
  let n = materialTangentNormal(out.worldPos, uv, geomN, pbr.normal);
  let roughness = pbr.roughness;
  let matLayer = pbr.layer;` : /* wgsl */ `
  let col = out.color;
  let geomN = normalize(out.normal);
  let n = geomN;
  let roughness = 0.65;
  let matLayer = clamp(i32(out.mat + 0.5), 0, ${materialCount - 1});`;
  const pbrAlbedo = pbr
    ? `  let albedo = materialSamplePbr(uv, out.screenUV, i32(out.mat + 0.5), out.world).albedo;`
    : `  let albedo = out.color;`;
  const lightFs = config.lightmap ? /* wgsl */ `
@fragment
fn boxLightFs(out : BOut) -> @location(0) vec4<f32> {
  if (distance(out.world, frame.camPos.yz) > material.range.x) { discard; }
  if (!materialInPlot(out.world)) { discard; }
  let geomN = normalize(out.normal);
  let sun = normalize(frame.sunDir.xyz);
  let vis = materialSelfShadow(out.worldPos, geomN);
  let direct = vis * max(dot(geomN, sun), 0.0) * material.light.x;
  let L = clamp(direct + material.light.y, 0.0, 1.0);
  return vec4<f32>(L, L, L, 1.0);
}
` : "";
  const radioFs = config.lightmap && config.radiosity ? /* wgsl */ `
@fragment
fn boxRadioFs(out : BOut) -> @location(0) vec4<f32> {
  if (distance(out.world, frame.camPos.yz) > material.range.x) { discard; }
  if (!materialInPlot(out.world)) { discard; }
  let uv = out.uv * 2.0;
${pbrAlbedo}
  let lb = materialRadioAt(out.world) * material.light.x * material.light.z;
  return vec4<f32>(albedo * lb, 1.0);
}
` : "";
  const visCode = /* wgsl */ `
  let vis = materialSelfShadow(out.worldPos, geomN);`;

  return /* wgsl */ `
struct BOut {
  @builtin(position) clip : vec4<f32>,
  @location(0) normal : vec3<f32>,
  @location(1) @interpolate(flat) color : vec3<f32>,
  @location(2) uv : vec2<f32>,
  @location(3) world : vec2<f32>,
  @location(4) @interpolate(flat) mat : f32,
  @location(5) worldPos : vec3<f32>,
  @location(6) @interpolate(flat) front : f32,
  @location(7) @interpolate(linear) screenUV : vec2<f32>,
};

${ROT2_WGSL}

@vertex
fn boxVs(@builtin(vertex_index) vi : u32,
         @location(0) v0 : vec4<f32>,
         @location(1) v1 : vec4<f32>,
         @location(2) v2 : vec4<f32>,
         @location(3) v3 : vec4<f32>) -> BOut {
  var cubeP = array<vec3<f32>, 36>(
    vec3<f32>(0.5, -0.5, -0.5), vec3<f32>(0.5, 0.5, -0.5), vec3<f32>(0.5, 0.5, 0.5),
    vec3<f32>(0.5, -0.5, -0.5), vec3<f32>(0.5, 0.5, 0.5), vec3<f32>(0.5, -0.5, 0.5),
    vec3<f32>(-0.5, -0.5, 0.5), vec3<f32>(-0.5, 0.5, 0.5), vec3<f32>(-0.5, 0.5, -0.5),
    vec3<f32>(-0.5, -0.5, 0.5), vec3<f32>(-0.5, 0.5, -0.5), vec3<f32>(-0.5, -0.5, -0.5),
    vec3<f32>(-0.5, 0.5, -0.5), vec3<f32>(-0.5, 0.5, 0.5), vec3<f32>(0.5, 0.5, 0.5),
    vec3<f32>(-0.5, 0.5, -0.5), vec3<f32>(0.5, 0.5, 0.5), vec3<f32>(0.5, 0.5, -0.5),
    vec3<f32>(-0.5, -0.5, -0.5), vec3<f32>(0.5, -0.5, -0.5), vec3<f32>(0.5, -0.5, 0.5),
    vec3<f32>(-0.5, -0.5, -0.5), vec3<f32>(0.5, -0.5, 0.5), vec3<f32>(-0.5, -0.5, 0.5),
    vec3<f32>(-0.5, -0.5, 0.5), vec3<f32>(0.5, -0.5, 0.5), vec3<f32>(0.5, 0.5, 0.5),
    vec3<f32>(-0.5, -0.5, 0.5), vec3<f32>(0.5, 0.5, 0.5), vec3<f32>(-0.5, 0.5, 0.5),
    vec3<f32>(0.5, -0.5, -0.5), vec3<f32>(-0.5, -0.5, -0.5), vec3<f32>(-0.5, 0.5, -0.5),
    vec3<f32>(0.5, -0.5, -0.5), vec3<f32>(-0.5, 0.5, -0.5), vec3<f32>(0.5, 0.5, -0.5)
  );
  var cubeN = array<vec3<f32>, 36>(
    vec3<f32>(1.0, 0.0, 0.0), vec3<f32>(1.0, 0.0, 0.0), vec3<f32>(1.0, 0.0, 0.0),
    vec3<f32>(1.0, 0.0, 0.0), vec3<f32>(1.0, 0.0, 0.0), vec3<f32>(1.0, 0.0, 0.0),
    vec3<f32>(-1.0, 0.0, 0.0), vec3<f32>(-1.0, 0.0, 0.0), vec3<f32>(-1.0, 0.0, 0.0),
    vec3<f32>(-1.0, 0.0, 0.0), vec3<f32>(-1.0, 0.0, 0.0), vec3<f32>(-1.0, 0.0, 0.0),
    vec3<f32>(0.0, 1.0, 0.0), vec3<f32>(0.0, 1.0, 0.0), vec3<f32>(0.0, 1.0, 0.0),
    vec3<f32>(0.0, 1.0, 0.0), vec3<f32>(0.0, 1.0, 0.0), vec3<f32>(0.0, 1.0, 0.0),
    vec3<f32>(0.0, -1.0, 0.0), vec3<f32>(0.0, -1.0, 0.0), vec3<f32>(0.0, -1.0, 0.0),
    vec3<f32>(0.0, -1.0, 0.0), vec3<f32>(0.0, -1.0, 0.0), vec3<f32>(0.0, -1.0, 0.0),
    vec3<f32>(0.0, 0.0, 1.0), vec3<f32>(0.0, 0.0, 1.0), vec3<f32>(0.0, 0.0, 1.0),
    vec3<f32>(0.0, 0.0, 1.0), vec3<f32>(0.0, 0.0, 1.0), vec3<f32>(0.0, 0.0, 1.0),
    vec3<f32>(0.0, 0.0, -1.0), vec3<f32>(0.0, 0.0, -1.0), vec3<f32>(0.0, 0.0, -1.0),
    vec3<f32>(0.0, 0.0, -1.0), vec3<f32>(0.0, 0.0, -1.0), vec3<f32>(0.0, 0.0, -1.0)
  );
  let p = cubeP[vi];
  let rot = u32(v0.z + 0.5);
  let rel = vec2<f32>(v1.x + p.x * v1.z, v1.y + p.y * v1.w);
  let r = rot2(rel, rot);
  let world = vec3<f32>(v0.x + r.x, v0.y + r.y, v0.w + (p.z + 0.5) * v2.x);
  let n = cubeN[vi];
  let nr = rot2(vec2<f32>(n.x, n.y), rot);
  let jitter = fract(sin(v0.x * 12.9898 + v0.y * 78.233) * 43758.5453);
  var out : BOut;
  out.clip = frame.viewProj * vec4<f32>(world, 1.0);
  out.normal = vec3<f32>(nr.x, nr.y, n.z);
  out.color = v2.yzw * (1.0 + (jitter - 0.5) * 0.12);
  let an = abs(n);
  if (an.x > 0.5) {
    out.uv = vec2<f32>(p.y + 0.5, p.z + 0.5);
  } else if (an.y > 0.5) {
    out.uv = vec2<f32>(p.x + 0.5, p.z + 0.5);
  } else {
    out.uv = vec2<f32>(p.x + 0.5, p.y + 0.5);
  }
  out.world = world.xy;
  out.mat = v3.y;
  out.worldPos = world;
  // Doors only on the ground-level front (+Y) wall, never on towers/upper parts.
  out.front = select(0.0, 1.0, n.y > 0.5 && v0.w <= 0.05 && v2.x <= 1.25);
  let ndc = out.clip.xyz / max(out.clip.w, 1e-5);
  out.screenUV = vec2<f32>(ndc.x * 0.5 + 0.5, 0.5 - ndc.y * 0.5);
  return out;
}

@fragment
fn boxFeatureFs(out : BOut) -> @location(0) vec4<f32> {
  let base = clamp(i32(out.mat + 0.5), 0, ${materialCount - 1});
  ${featureOn ? `let fy = 1.0 - out.uv.y;
  let faceV = select(fy * 0.5, 0.5 + fy * 0.5, out.front > 0.5);
  let fuv = vec2<f32>(out.uv.x, faceV);
  let f = i32(round(textureSampleLevel(featureArray, featureSamp, fuv, base, 0.0).r * 255.0 / 8.0));
  let idx = clamp(f, 0, ${materialCount - 1});` : `let idx = base;`}
  return vec4<f32>(f32(idx) / 255.0, 0.0, 0.0, 1.0);
}

@fragment
fn boxBaseFs(out : BOut) -> @location(0) vec4<f32> {
  let uv = out.uv * 2.0;
${pbrSetup}
  let sun = normalize(frame.sunDir.xyz);
  let ndl = max(dot(n, sun), 0.0);
  let flat = 0.78 + 0.22 * frame.sunDir.z;
  let shade = (0.78 + 0.22 * ndl) / flat;
  if (distance(out.world, frame.camPos.yz) > material.range.x) { discard; }
  return vec4<f32>(col * shade, 1.0);
}
${lightFs}
${radioFs}
@fragment
fn boxGlareFs(out : BOut) -> @location(0) vec4<f32> {
  let uv = out.uv * 2.0;
${pbrSetup}
${visCode}
  let specMask = materialSpecularMask(matLayer);
  if (specMask <= 0.001) { discard; }
  if (distance(out.world, frame.camPos.yz) > material.range.x) { discard; }
  return vec4<f32>(materialSpecularGlare(n, vis, out.world, uv, roughness) * specMask, 1.0);
}
`;
}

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

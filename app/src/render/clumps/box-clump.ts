/**
 * BoxClump — syndinerd's buildings as a SkyNERD RenderClump: the unit
 * cube instanced once per template PART (48-byte instances carrying the
 * part's offset from its building's footprint centre plus a rot count),
 * rotated 90° steps over the vertical axis in the vertex shader and
 * shaded by the scene's ONE sun through the shared Frame uniform.
 * Cube corners/normals come from function-local arrays indexed by
 * vertex_index — the draw pattern proven in this app.
 */
import {
  BUF, GpuBuffer, RenderClump, WGSL_COMMON, WGSL_MATERIAL,
} from "imperfect-graphics";
import type { GpuDevice } from "imperfect-graphics";
import type {
  WgpuBindGroup, WgpuBindGroupLayout,
  WgpuRenderPassEncoder, WgpuRenderPipeline,
} from "imperfect-graphics";
import { MAX_BOX_INSTANCES } from "../templates";
import { ROT2_WGSL } from "./rot2.wgsl";
import type { MaterialResources } from "../materials";

const BOX_WGSL = /* wgsl */ `
struct BOut {
  @builtin(position) clip : vec4<f32>,
  @location(0) normal : vec3<f32>,
  @location(1) @interpolate(flat) color : vec3<f32>,
  @location(2) uv : vec2<f32>,
  @location(3) world : vec2<f32>,
  @location(4) @interpolate(flat) mat : f32,
  @location(5) worldPos : vec3<f32>,
};

${ROT2_WGSL}

@vertex
fn boxVs(@builtin(vertex_index) vi : u32,
         @location(0) v0 : vec4<f32>, // centerX, centerY, rot, zBase
         @location(1) v1 : vec4<f32>, // relX, relY, sizeX, sizeY
         @location(2) v2 : vec4<f32>, // height, r, g, b
         @location(3) v3 : vec4<f32>  // buildingId, -, -, -
) -> BOut {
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
  let world = vec3<f32>(
    v0.x + r.x,
    v0.y + r.y,
    v0.w + (p.z + 0.5) * v2.x
  );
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
  return out;
}

@fragment
fn boxFs(out : BOut) -> @location(0) vec4<f32> {
  let uv = out.uv * 2.0;
  let pbr = materialSamplePbr(uv, i32(out.mat + 0.5));
  let col = select(out.color, pbr.albedo, material.flags.z > 0.5);
  let geomN = normalize(out.normal);
  let n = materialTangentNormal(out.worldPos, uv, geomN, pbr.normal);
  let sun = normalize(frame.sunDir.xyz);
  let useLightMap = material.flags.x > 0.5 && materialInPlot(out.world);
  var vis = 1.0;
  var L = 0.0;
  if (useLightMap) {
    let d = materialDirectAt(out.world);
    let b = materialRadioAt(out.world);
    vis = clamp(d / max(sun.z, 1e-3), 0.0, 1.0);
    let direct = vis * max(dot(n, sun), 0.0) * material.flags.w;
    L = materialCombineLight(direct, b);
  } else {
    let ndl = max(dot(n, sun), 0.0);
    let flat = 0.78 + 0.22 * frame.sunDir.z;
    L = (0.78 + 0.22 * ndl) / flat;
  }
  let spec = materialSpecular(n, vis, out.world, uv, pbr.roughness);
  return vec4<f32>(col * L + spec, 1.0);
}

@fragment
fn boxGlareFs(out : BOut) -> @location(0) vec4<f32> {
  let uv = out.uv * 2.0;
  let pbr = materialSamplePbr(uv, i32(out.mat + 0.5));
  let geomN = normalize(out.normal);
  let n = materialTangentNormal(out.worldPos, uv, geomN, pbr.normal);
  let sun = normalize(frame.sunDir.xyz);
  let useLightMap = material.flags.x > 0.5 && materialInPlot(out.world);
  var vis = 1.0;
  if (useLightMap) {
    let d = materialDirectAt(out.world);
    vis = clamp(d / max(sun.z, 1e-3), 0.0, 1.0);
  }
  return vec4<f32>(materialSpecularGlare(n, vis, out.world, uv, pbr.roughness), 1.0);
}
`;

export class BoxClump extends RenderClump {
  private readonly pipeline: WgpuRenderPipeline;
  private readonly glarePipeline: WgpuRenderPipeline;
  private readonly instances: GpuBuffer;
  private count = 0;

  constructor(
    private readonly gpu: GpuDevice,
    canvasFormat: string,
    private readonly group0: WgpuBindGroup,
    group0Layout: WgpuBindGroupLayout,
    private readonly materials: MaterialResources
  ) {
    super("boxes");
    const dev = gpu.device;
    const module = dev.createShaderModule({ code: WGSL_COMMON + WGSL_MATERIAL + BOX_WGSL });
    const pipelineLayout = dev.createPipelineLayout({
      bindGroupLayouts: [group0Layout, materials.layout],
    });
    this.pipeline = dev.createRenderPipeline({
      layout: pipelineLayout,
      vertex: {
        module, entryPoint: "boxVs",
        buffers: [
          { arrayStride: 64, stepMode: "instance", attributes: [
            { shaderLocation: 0, offset: 0, format: "float32x4" },
            { shaderLocation: 1, offset: 16, format: "float32x4" },
            { shaderLocation: 2, offset: 32, format: "float32x4" },
            { shaderLocation: 3, offset: 48, format: "float32x4" },
          ] },
        ],
      },
      fragment: { module, entryPoint: "boxFs", targets: [{ format: canvasFormat }] },
      primitive: { topology: "triangle-list", cullMode: "none" },
      depthStencil: {
        format: "depth24plus",
        depthWriteEnabled: true,
        depthCompare: "less",
      },
    });
    this.glarePipeline = dev.createRenderPipeline({
      layout: pipelineLayout,
      vertex: {
        module, entryPoint: "boxVs",
        buffers: [
          { arrayStride: 64, stepMode: "instance", attributes: [
            { shaderLocation: 0, offset: 0, format: "float32x4" },
            { shaderLocation: 1, offset: 16, format: "float32x4" },
            { shaderLocation: 2, offset: 32, format: "float32x4" },
            { shaderLocation: 3, offset: 48, format: "float32x4" },
          ] },
        ],
      },
      fragment: { module, entryPoint: "boxGlareFs", targets: [{ format: "rgba8unorm" }] },
      primitive: { topology: "triangle-list", cullMode: "none" },
      depthStencil: {
        format: "depth24plus",
        depthWriteEnabled: false,
        depthCompare: "less-equal",
      },
    });
    this.instances = GpuBuffer.create(gpu, MAX_BOX_INSTANCES * 64, BUF.VERTEX | BUF.COPY_DST);
  }

  setInstances(data: Float32Array, count: number): void {
    this.count = Math.min(count, MAX_BOX_INSTANCES);
    if (this.count > 0) {
      this.gpu.queue.writeBuffer(this.instances.raw, 0, data);
    }
  }

  override enqueueKernels(): void {
    // static instances — a pure draw
  }

  override drawPass(pass: WgpuRenderPassEncoder): void {
    if (this.count === 0) return;
    pass.setPipeline(this.pipeline);
    pass.setBindGroup(0, this.group0);
    pass.setBindGroup(1, this.materials.bindGroup);
    pass.setVertexBuffer(0, this.instances.raw);
    pass.draw(36, this.count);
  }

  /** Specular-only pass into the off-screen glare source texture. */
  drawGlare(pass: WgpuRenderPassEncoder): void {
    if (this.count === 0) return;
    pass.setPipeline(this.glarePipeline);
    pass.setBindGroup(0, this.group0);
    pass.setBindGroup(1, this.materials.bindGroup);
    pass.setVertexBuffer(0, this.instances.raw);
    pass.draw(36, this.count);
  }
}

/**
 * WedgeClump — gable roofs as a SkyNERD RenderClump: a triangular
 * prism (ridge along the canonical X axis) instanced once per template
 * roof part with the same 48-byte rotated instances as BoxClump — 18
 * non-indexed verts (2 slopes ×6 + 2 gables ×3) from function-local
 * arrays indexed by vertex_index, normals baked. Vertical span: the
 * prism's z runs 0..1 and the shader scales it to zBase + z·height.
 */
import {
  BUF, GpuBuffer, RenderClump, WGSL_COMMON, WGSL_MATERIAL,
} from "imperfect-graphics";
import type { GpuDevice } from "imperfect-graphics";
import type {
  WgpuBindGroup, WgpuBindGroupLayout,
  WgpuRenderPassEncoder, WgpuRenderPipeline,
} from "imperfect-graphics";
import type { MaterialResources } from "./materials";

const ROT2 = /* wgsl */ `
fn rot2(v : vec2<f32>, k : u32) -> vec2<f32> {
  if (k == 1u) { return vec2<f32>(-v.y, v.x); }
  if (k == 2u) { return vec2<f32>(-v.x, -v.y); }
  if (k == 3u) { return vec2<f32>(v.y, -v.x); }
  return v;
}
`;

const WEDGE_WGSL = /* wgsl */ `
struct WOut {
  @builtin(position) clip : vec4<f32>,
  @location(0) normal : vec3<f32>,
  @location(1) @interpolate(flat) color : vec3<f32>,
  @location(2) @interpolate(flat) pick : f32,
  @location(3) uv : vec2<f32>,
  @location(4) world : vec2<f32>,
  @location(5) @interpolate(flat) atlas : f32,
};

${ROT2}

@vertex
fn wedgeVs(@builtin(vertex_index) vi : u32,
           @location(0) v0 : vec4<f32>, // centerX, centerY, rot, zBase
           @location(1) v1 : vec4<f32>, // relX, relY, sizeX, sizeY
           @location(2) v2 : vec4<f32>, // height, r, g, b
           @location(3) v3 : vec4<f32>  // buildingId, -, -, -
) -> WOut {
  var wedgeP = array<vec3<f32>, 18>(
    // right slope (y = -0.5 side)
    vec3<f32>(-0.5, 0.0, 1.0), vec3<f32>(0.5, 0.0, 1.0), vec3<f32>(0.5, -0.5, 0.0),
    vec3<f32>(-0.5, 0.0, 1.0), vec3<f32>(0.5, -0.5, 0.0), vec3<f32>(-0.5, -0.5, 0.0),
    // left slope (y = +0.5 side)
    vec3<f32>(0.5, 0.0, 1.0), vec3<f32>(-0.5, 0.0, 1.0), vec3<f32>(-0.5, 0.5, 0.0),
    vec3<f32>(0.5, 0.0, 1.0), vec3<f32>(-0.5, 0.5, 0.0), vec3<f32>(0.5, 0.5, 0.0),
    // gable at +x
    vec3<f32>(0.5, -0.5, 0.0), vec3<f32>(0.5, 0.5, 0.0), vec3<f32>(0.5, 0.0, 1.0),
    // gable at -x
    vec3<f32>(-0.5, 0.5, 0.0), vec3<f32>(-0.5, -0.5, 0.0), vec3<f32>(-0.5, 0.0, 1.0)
  );
  var wedgeN = array<vec3<f32>, 18>(
    vec3<f32>(0.0, -0.707, 0.707), vec3<f32>(0.0, -0.707, 0.707), vec3<f32>(0.0, -0.707, 0.707),
    vec3<f32>(0.0, -0.707, 0.707), vec3<f32>(0.0, -0.707, 0.707), vec3<f32>(0.0, -0.707, 0.707),
    vec3<f32>(0.0, 0.707, 0.707), vec3<f32>(0.0, 0.707, 0.707), vec3<f32>(0.0, 0.707, 0.707),
    vec3<f32>(0.0, 0.707, 0.707), vec3<f32>(0.0, 0.707, 0.707), vec3<f32>(0.0, 0.707, 0.707),
    vec3<f32>(1.0, 0.0, 0.0), vec3<f32>(1.0, 0.0, 0.0), vec3<f32>(1.0, 0.0, 0.0),
    vec3<f32>(-1.0, 0.0, 0.0), vec3<f32>(-1.0, 0.0, 0.0), vec3<f32>(-1.0, 0.0, 0.0)
  );
  let p = wedgeP[vi];
  let rot = u32(v0.z + 0.5);
  let rel = vec2<f32>(v1.x + p.x * v1.z, v1.y + p.y * v1.w);
  let r = rot2(rel, rot);
  let world = vec3<f32>(
    v0.x + r.x,
    v0.y + r.y,
    v0.w + p.z * v2.x
  );
  let n = wedgeN[vi];
  let nr = rot2(vec2<f32>(n.x, n.y), rot);
  var out : WOut;
  out.clip = frame.viewProj * vec4<f32>(world, 1.0);
  out.normal = vec3<f32>(nr.x, nr.y, n.z);
  out.color = v2.yzw;
  out.pick = v3.x;
  out.uv = vec2<f32>(p.x + 0.5, p.z);
  out.world = world.xy;
  out.atlas = v3.y;
  return out;
}

@fragment
fn wedgeFs(out : WOut) -> @location(0) vec4<f32> {
  let tex = materialSampleAtlas(out.uv, i32(out.atlas + 0.5));
  let col = out.color * tex;
  let n = normalize(out.normal);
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
  let spec = materialSpecular(n, vis, out.world, out.uv);
  return vec4<f32>(col * L + spec, 1.0);
}

// the picking pass: the building's id in R (low byte) and G (high byte)
@fragment
fn wedgePickFs(out : WOut) -> @location(0) vec4<f32> {
  let id = max(out.pick, 0.0);
  return vec4<f32>(
    (id % 256.0 + 0.5) / 255.0,
    (floor(id / 256.0) + 0.5) / 255.0,
    0.0, 1.0
  );
}
`;

const MAX_INSTANCES = 1024;

export class WedgeClump extends RenderClump {
  private readonly pipeline: WgpuRenderPipeline;
  private readonly pickPipeline: WgpuRenderPipeline;
  private readonly instances: GpuBuffer;
  private count = 0;

  constructor(
    private readonly gpu: GpuDevice,
    canvasFormat: string,
    private readonly group0: WgpuBindGroup,
    group0Layout: WgpuBindGroupLayout,
    private readonly materials: MaterialResources
  ) {
    super("wedges");
    const dev = gpu.device;
    const module = dev.createShaderModule({ code: WGSL_COMMON + WGSL_MATERIAL + WEDGE_WGSL });
    const pipelineLayout = dev.createPipelineLayout({
      bindGroupLayouts: [group0Layout, materials.layout],
    });
    this.pipeline = dev.createRenderPipeline({
      layout: pipelineLayout,
      vertex: {
        module, entryPoint: "wedgeVs",
        buffers: [
          { arrayStride: 64, stepMode: "instance", attributes: [
            { shaderLocation: 0, offset: 0, format: "float32x4" },
            { shaderLocation: 1, offset: 16, format: "float32x4" },
            { shaderLocation: 2, offset: 32, format: "float32x4" },
            { shaderLocation: 3, offset: 48, format: "float32x4" },
          ] },
        ],
      },
      fragment: { module, entryPoint: "wedgeFs", targets: [{ format: canvasFormat }] },
      primitive: { topology: "triangle-list", cullMode: "none" },
      depthStencil: {
        format: "depth24plus",
        depthWriteEnabled: true,
        depthCompare: "less",
      },
    });
    this.pickPipeline = dev.createRenderPipeline({
      layout: pipelineLayout,
      vertex: { module, entryPoint: "wedgeVs", buffers: [
        { arrayStride: 64, stepMode: "instance", attributes: [
          { shaderLocation: 0, offset: 0, format: "float32x4" },
          { shaderLocation: 1, offset: 16, format: "float32x4" },
          { shaderLocation: 2, offset: 32, format: "float32x4" },
          { shaderLocation: 3, offset: 48, format: "float32x4" },
        ] },
      ] },
      fragment: { module, entryPoint: "wedgePickFs", targets: [{ format: "rgba8unorm" }] },
      primitive: { topology: "triangle-list", cullMode: "none" },
      depthStencil: {
        format: "depth24plus",
        depthWriteEnabled: true,
        depthCompare: "less",
      },
    });
    this.instances = GpuBuffer.create(gpu, MAX_INSTANCES * 64, BUF.VERTEX | BUF.COPY_DST);
  }

  setInstances(data: Float32Array, count: number): void {
    this.count = Math.min(count, MAX_INSTANCES);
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
    pass.draw(18, this.count);
  }

  /** The picking pass: same instances, id colours instead of shading. */
  drawPick(pass: WgpuRenderPassEncoder): void {
    if (this.count === 0) return;
    pass.setPipeline(this.pickPipeline);
    pass.setBindGroup(0, this.group0);
    pass.setBindGroup(1, this.materials.bindGroup);
    pass.setVertexBuffer(0, this.instances.raw);
    pass.draw(18, this.count);
  }
}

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
  BUF, GpuBuffer, RenderClump, WGSL_COMMON,
} from "imperfect-graphics";
import type { GpuDevice } from "imperfect-graphics";
import type {
  WgpuBindGroup, WgpuBindGroupLayout,
  WgpuRenderPassEncoder, WgpuRenderPipeline,
} from "imperfect-graphics";

const ROT2 = /* wgsl */ `
fn rot2(v : vec2<f32>, k : u32) -> vec2<f32> {
  if (k == 1u) { return vec2<f32>(-v.y, v.x); }
  if (k == 2u) { return vec2<f32>(-v.x, -v.y); }
  if (k == 3u) { return vec2<f32>(v.y, -v.x); }
  return v;
}
`;

const BOX_WGSL = /* wgsl */ `
struct BOut {
  @builtin(position) clip : vec4<f32>,
  @location(0) normal : vec3<f32>,
  @location(1) @interpolate(flat) color : vec3<f32>,
  @location(2) @interpolate(flat) pick : f32,
};

${ROT2}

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
    vec3<f32>(0.0, 0.0, 1.0), vec3<f32>(0.0, 0.0, 1.0), vec3<f32>(0.0, 0.0, 1.0),
    vec3<f32>(0.0, 0.0, 1.0), vec3<f32>(0.0, 0.0, 1.0), vec3<f32>(0.0, 0.0, 1.0),
    vec3<f32>(0.0, 0.0, -1.0), vec3<f32>(0.0, 0.0, -1.0), vec3<f32>(0.0, 0.0, -1.0),
    vec3<f32>(0.0, 0.0, -1.0), vec3<f32>(0.0, 0.0, -1.0), vec3<f32>(0.0, 0.0, -1.0),
    vec3<f32>(0.0, 1.0, 0.0), vec3<f32>(0.0, 1.0, 0.0), vec3<f32>(0.0, 1.0, 0.0),
    vec3<f32>(0.0, 1.0, 0.0), vec3<f32>(0.0, 1.0, 0.0), vec3<f32>(0.0, 1.0, 0.0),
    vec3<f32>(0.0, -1.0, 0.0), vec3<f32>(0.0, -1.0, 0.0), vec3<f32>(0.0, -1.0, 0.0),
    vec3<f32>(0.0, -1.0, 0.0), vec3<f32>(0.0, -1.0, 0.0), vec3<f32>(0.0, -1.0, 0.0)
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
  out.pick = v3.x;
  return out;
}

@fragment
fn boxFs(out : BOut) -> @location(0) vec4<f32> {
  let ndl = max(dot(out.normal, normalize(frame.sunDir.xyz)), 0.0);
  let flat = 0.78 + 0.22 * frame.sunDir.z;
  let shade = (0.78 + 0.22 * ndl) / flat;
  return vec4<f32>(out.color * shade, 1.0);
}

// the picking pass: the building's id in R (low byte) and G (high byte)
@fragment
fn boxPickFs(out : BOut) -> @location(0) vec4<f32> {
  let id = max(out.pick, 0.0);
  return vec4<f32>(
    (id % 256.0 + 0.5) / 255.0,
    (floor(id / 256.0) + 0.5) / 255.0,
    0.0, 1.0
  );
}
`;

const MAX_INSTANCES = 2048;

export class BoxClump extends RenderClump {
  private readonly pipeline: WgpuRenderPipeline;
  private readonly pickPipeline: WgpuRenderPipeline;
  private readonly instances: GpuBuffer;
  private count = 0;

  constructor(
    private readonly gpu: GpuDevice,
    canvasFormat: string,
    private readonly group0: WgpuBindGroup,
    group0Layout: WgpuBindGroupLayout
  ) {
    super("boxes");
    const dev = gpu.device;
    const module = dev.createShaderModule({ code: WGSL_COMMON + BOX_WGSL });
    this.pipeline = dev.createRenderPipeline({
      layout: dev.createPipelineLayout({ bindGroupLayouts: [group0Layout] }),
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
    this.pickPipeline = dev.createRenderPipeline({
      layout: dev.createPipelineLayout({ bindGroupLayouts: [group0Layout] }),
      vertex: { module, entryPoint: "boxVs", buffers: [
        { arrayStride: 64, stepMode: "instance", attributes: [
          { shaderLocation: 0, offset: 0, format: "float32x4" },
          { shaderLocation: 1, offset: 16, format: "float32x4" },
          { shaderLocation: 2, offset: 32, format: "float32x4" },
          { shaderLocation: 3, offset: 48, format: "float32x4" },
        ] },
      ] },
      fragment: { module, entryPoint: "boxPickFs", targets: [{ format: "rgba8unorm" }] },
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
    pass.setVertexBuffer(0, this.instances.raw);
    pass.draw(36, this.count);
  }

  /** The picking pass: same instances, id colours instead of shading. */
  drawPick(pass: WgpuRenderPassEncoder): void {
    if (this.count === 0) return;
    pass.setPipeline(this.pickPipeline);
    pass.setBindGroup(0, this.group0);
    pass.setVertexBuffer(0, this.instances.raw);
    pass.draw(36, this.count);
  }
}

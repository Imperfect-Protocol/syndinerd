/**
 * TileClump — syndinerd's flat world (48×48 coherent tiles) as a
 * SkyNERD RenderClump: one unit quad instanced per tile, plus the
 * green grid overlay drawn additively over the same instances.
 * Z-up: tiles live on the XY plane at height 0. Shares the sky's
 * group0 — the one Frame uniform every shader reads. Quad corners are
 * generated from vertex_index (a private array), and instances ride a
 * VERTEX-step buffer — the draw pattern proven in this app; the
 * library's indexed QuadGeometry path is under investigation.
 * `frame.camPos.x` carries the animation time (the flat world has no
 * camera-height use for it).
 */
import {
  BUF, GpuBuffer, RenderClump, WGSL_COMMON,
} from "imperfect-graphics";
import type { GpuDevice } from "imperfect-graphics";
import type {
  WgpuBindGroup, WgpuBindGroupLayout,
  WgpuRenderPassEncoder, WgpuRenderPipeline,
} from "imperfect-graphics";
import { Terrain, TILE, WORLD_SIZE } from "@/lib/world/terrain";
import { hash01 } from "@/lib/world/rng";

const TILE_GRID_WGSL = /* wgsl */ `
struct VOut {
  @builtin(position) clip : vec4<f32>,
  @location(0) uv : vec2<f32>,
  @location(1) world : vec2<f32>,
  @location(2) @interpolate(flat) params : vec3<f32>, // tileType, variation, lift
};

var<private> QUAD = array<vec2<f32>, 6>(
  vec2<f32>(-0.5, -0.5), vec2<f32>(0.5, -0.5), vec2<f32>(0.5, 0.5),
  vec2<f32>(-0.5, -0.5), vec2<f32>(0.5, 0.5), vec2<f32>(-0.5, 0.5)
);

fn tileVertex(inst : vec4<f32>, vi : u32, lift : f32) -> VOut {
  var quad = array<vec2<f32>, 6>(
    vec2<f32>(-0.5, -0.5), vec2<f32>(0.5, -0.5), vec2<f32>(0.5, 0.5),
    vec2<f32>(-0.5, -0.5), vec2<f32>(0.5, 0.5), vec2<f32>(-0.5, 0.5)
  );
  let p = quad[vi];
  let wx = inst.x + p.x;
  let wy = inst.y + p.y;
  var out : VOut;
  out.clip = frame.viewProj * vec4<f32>(wx, wy, lift, 1.0);
  out.uv = p + vec2<f32>(0.5);
  out.world = vec2<f32>(wx, wy);
  out.params = vec3<f32>(inst.z, inst.w, lift);
  return out;
}

@vertex
fn tileVs(@builtin(vertex_index) vi : u32, @location(0) inst : vec4<f32>) -> VOut {
  return tileVertex(inst, vi, 0.0);
}

@vertex
fn gridVs(@builtin(vertex_index) vi : u32, @location(0) inst : vec4<f32>) -> VOut {
  return tileVertex(inst, vi, 0.06);
}

fn tileColor(t : u32, variation : f32, world : vec2<f32>, time : f32) -> vec3<f32> {
  var base : vec3<f32>;
  if (t == ${TILE.WATER}u) {
    let wave = sin(time * 1.4 + world.x * 0.9 + world.y * 0.7) * 0.045
             + sin(time * 0.6 + world.y * 1.6) * 0.03;
    base = vec3<f32>(0.12, 0.30, 0.52) + vec3<f32>(wave * 0.5, wave * 0.9, wave * 1.3);
  } else if (t == ${TILE.SAND}u) {
    base = vec3<f32>(0.84, 0.76, 0.55);
  } else if (t == ${TILE.COAST}u) {
    base = vec3<f32>(0.72, 0.71, 0.55);
  } else if (t == ${TILE.GRASS}u) {
    base = vec3<f32>(0.33, 0.56, 0.27);
  } else if (t == ${TILE.GRAVEL}u) {
    base = vec3<f32>(0.51, 0.49, 0.46);
  } else {
    base = vec3<f32>(0.82, 0.84, 0.88); // bright concrete grey
  }
  return base * (1.0 + (variation - 0.5) * 0.12);
}

@fragment
fn tileFs(out : VOut) -> @location(0) vec4<f32> {
  let color = tileColor(u32(out.params.x), out.params.y, out.world, frame.camPos.x);
  return vec4<f32>(color, 1.0);
}

@fragment
fn gridFs(out : VOut) -> @location(0) vec4<f32> {
  // One hairline per seam (the -x/-y edges only, so neighbouring tiles do
  // not stack their lines additively), tinted over the tile.
  let e = min(out.uv.x, out.uv.y);
  let line = 1.0 - smoothstep(0.008, 0.040, e);
  return vec4<f32>(vec3<f32>(0.18, 0.85, 0.42) * line * 0.32, line);
}
`;

export class TileClump extends RenderClump {
  private readonly tilePipeline: WgpuRenderPipeline;
  private readonly gridPipeline: WgpuRenderPipeline;
  private readonly instances: GpuBuffer;
  private readonly count = WORLD_SIZE * WORLD_SIZE;

  constructor(
    private readonly gpu: GpuDevice,
    canvasFormat: string,
    private readonly group0: WgpuBindGroup,
    group0Layout: WgpuBindGroupLayout,
    terrain: Terrain
  ) {
    super("tiles");
    const dev = gpu.device;
    const module = dev.createShaderModule({ code: WGSL_COMMON + TILE_GRID_WGSL });

    const depthStencil = {
      format: "depth24plus",
      depthWriteEnabled: true,
      depthCompare: "less",
    } as const;
    const vertexBuffers = [
      { arrayStride: 16, stepMode: "instance", attributes: [{ shaderLocation: 0, offset: 0, format: "float32x4" }] },
    ];
    const layout = dev.createPipelineLayout({ bindGroupLayouts: [group0Layout] });
    this.tilePipeline = dev.createRenderPipeline({
      layout,
      vertex: { module, entryPoint: "tileVs", buffers: vertexBuffers },
      fragment: { module, entryPoint: "tileFs", targets: [{ format: canvasFormat }] },
      primitive: { topology: "triangle-list", cullMode: "none" },
      depthStencil,
    });
    this.gridPipeline = dev.createRenderPipeline({
      layout,
      vertex: { module, entryPoint: "gridVs", buffers: vertexBuffers },
      fragment: {
        module, entryPoint: "gridFs",
        targets: [{
          format: canvasFormat,
          blend: {
            color: { srcFactor: "one", dstFactor: "one", operation: "add" },
            alpha: { srcFactor: "one", dstFactor: "one", operation: "add" },
          },
        }],
      },
      primitive: { topology: "triangle-list", cullMode: "none" },
      depthStencil: { ...depthStencil, depthWriteEnabled: false },
    });

    this.instances = GpuBuffer.create(gpu, this.count * 16, BUF.VERTEX | BUF.COPY_DST);
    this.setTiles(terrain.tiles);
  }

  setTiles(tiles: Uint8Array): void {
    const data = new Float32Array(this.count * 4);
    for (let idx = 0; idx < this.count; idx++) {
      const i = idx % WORLD_SIZE;
      const j = Math.floor(idx / WORLD_SIZE);
      data[idx * 4] = i - (WORLD_SIZE - 1) / 2;
      data[idx * 4 + 1] = j - (WORLD_SIZE - 1) / 2;
      data[idx * 4 + 2] = tiles[idx];
      data[idx * 4 + 3] = hash01(i, j);
    }
    this.gpu.queue.writeBuffer(this.instances.raw, 0, data);
  }

  override enqueueKernels(): void {
    // static world — a pure draw, no generation kernels
  }

  override drawPass(pass: WgpuRenderPassEncoder): void {
    pass.setVertexBuffer(0, this.instances.raw);

    pass.setPipeline(this.tilePipeline);
    pass.setBindGroup(0, this.group0);
    pass.draw(6, this.count);

    pass.setPipeline(this.gridPipeline);
    pass.setBindGroup(0, this.group0);
    pass.draw(6, this.count);
  }
}

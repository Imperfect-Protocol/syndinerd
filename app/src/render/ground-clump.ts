/**
 * GroundClump — the infinite world drawn the SkyNERD way.
 *
 * The terrain is a CONTINUOUS height field sampled over unbounded global
 * tile coordinates (the GPU twin of `TerrainField`, in terrain-wgsl.ts).
 * A static tessellated mesh follows the camera by shifting its integer
 * window origin, so panning never runs out of land and never shows a seam.
 * The relief is deliberately LOW (RELIEF tiles at full height): the
 * isometric view reads as gentle country, not mountains, and water is the
 * flat z = 0 sea plane. Normals come from the field, so the one sun shades
 * the slopes exactly as SkyNERD shades its land.
 *
 * Three draws share this clump:
 *   - the ground mesh: per-pixel palette (deep water -> shoal -> sand ->
 *     grass), relief-shaded, dimmed to half light outside the claim;
 *   - the economy's edits: one draped quad per concrete/road tile;
 *   - the claim grid: a draped 48×48 mesh with antialiased green hairlines.
 *
 * The claim origin rides the Frame record's spare `params` row (y, z); the
 * view window's integer origin rides params.x/params.w; the world seed
 * rides the biome texture's single u32 texel (binding 2). Only syndinerd
 * reads any of these.
 */
import { BUF, GpuBuffer, RenderClump, WGSL_COMMON } from "imperfect-graphics";
import type { GpuDevice } from "imperfect-graphics";
import type {
  WgpuBindGroup, WgpuBindGroupLayout,
  WgpuRenderPassEncoder, WgpuRenderPipeline,
} from "imperfect-graphics";
import { TILE, WORLD_SIZE } from "@/lib/world/terrain";
import { TERRAIN_WGSL } from "./terrain-wgsl";

/** Half the ground mesh, in tiles — covers the view at maximum zoom. */
export const GROUND_RADIUS = 208;
const GROUND_CELLS = GROUND_RADIUS * 2;
/** The most edited tiles a city plot can overlay (48x48). */
const MAX_CITY = WORLD_SIZE * WORLD_SIZE;
/** Vertical offsets that keep the overlays above the ground mesh. */
const CITY_LIFT = 0.03;
const GRID_LIFT = 0.08;

const GROUND_WGSL = /* wgsl */ `
struct VOut {
  @builtin(position) clip : vec4<f32>,
  @location(0) world : vec2<f32>,
  @location(1) normal : vec3<f32>,
};

struct CityOut {
  @builtin(position) clip : vec4<f32>,
  @location(0) @interpolate(flat) kind : f32,
};

// params.xw is the integer origin of the ground mesh's local lattice
@vertex
fn groundVs(@builtin(vertex_index) vi : u32,
            @location(0) local : vec2<f32>) -> VOut {
  let world = frame.params.xw + local;
  var out : VOut;
  out.clip = frame.viewProj * vec4<f32>(world, surfaceZ(world), 1.0);
  out.world = world;
  out.normal = groundNormal(world);
  return out;
}

fn terrainColour(p : vec2<f32>, h : f32) -> vec3<f32> {
  let s = worldSeed();

  let deep  = vec3<f32>(0.07, 0.21, 0.42);
  let shoal = vec3<f32>(0.20, 0.44, 0.62);
  let water = mix(deep, shoal, smoothstep(0.16, SEA, h));

  let sand  = vec3<f32>(0.80, 0.73, 0.53);
  let grass = mix(vec3<f32>(0.30, 0.52, 0.26),
                  vec3<f32>(0.42, 0.61, 0.28),
                  smoothstep(BEACH, 0.64, h));

  // the waterline gets a narrow, soft band of wet sand
  var c = mix(water, sand, smoothstep(SEA - 0.006, SEA + 0.010, h));
  c = mix(c, grass, smoothstep(BEACH - 0.02, BEACH + 0.06, h));

  // scree pockets on the high land, blended by the ore field
  let ore = value2(p, 5.3333333, s + 404);
  let land = smoothstep(BEACH, BEACH + 0.05, h);
  c = mix(c, vec3<f32>(0.50, 0.48, 0.45), smoothstep(0.70, 0.80, ore) * land);

  // a slow mottle so the plains are not a flat wash
  c *= 0.96 + 0.08 * value2(p, 1.7, s + 909);

  // the shallows read slightly lighter than open water
  let wet = 1.0 - smoothstep(SEA - 0.14, SEA, h);
  c = mix(c, c + vec3<f32>(0.01, 0.02, 0.03), wet);
  return c;
}

fn inClaim(p : vec2<f32>) -> bool {
  let o = frame.params.yz;
  return p.x >= o.x && p.x < o.x + ${WORLD_SIZE}.0
      && p.y >= o.y && p.y < o.y + ${WORLD_SIZE}.0;
}

@fragment
fn groundFs(in : VOut) -> @location(0) vec4<f32> {
  let h = fieldHeight(in.world);
  var c = terrainColour(in.world, h);

  // the one sun's relief, normalised so flat ground keeps its palette
  let sun = normalize(frame.sunDir.xyz);
  let lit = SHADE_AMBIENT + SHADE_SUN * max(dot(normalize(in.normal), sun), 0.0);
  let flat = SHADE_AMBIENT + SHADE_SUN * max(sun.z, 0.0);
  c *= lit / max(flat, 1e-4);

  // the claim is the bright, worked land; the rest is context at half light
  let dim = select(0.5, 1.0, inClaim(in.world));
  return vec4<f32>(c * dim, 1.0);
}

// --- the city's edits, one draped quad per concrete/road tile ----------
@vertex
fn cityVs(@builtin(vertex_index) vi : u32,
          @location(0) inst : vec4<f32>) -> CityOut {
  var quad = array<vec2<f32>, 6>(
    vec2<f32>(0.0, 0.0), vec2<f32>(1.0, 0.0), vec2<f32>(1.0, 1.0),
    vec2<f32>(0.0, 0.0), vec2<f32>(1.0, 1.0), vec2<f32>(0.0, 1.0)
  );
  let world = inst.xy + quad[vi];
  var out : CityOut;
  out.clip = frame.viewProj * vec4<f32>(world, surfaceZ(world) + ${CITY_LIFT}, 1.0);
  out.kind = inst.z;
  return out;
}

@fragment
fn cityFs(in : CityOut) -> @location(0) vec4<f32> {
  let concrete = vec3<f32>(0.82, 0.84, 0.88);
  let road = vec3<f32>(0.30, 0.31, 0.34);
  let c = mix(road, concrete, step(0.5, in.kind));
  return vec4<f32>(c, 1.0);
}

// --- the 48x48 claim grid, draped and antialiased in screen space ------
@vertex
fn gridVs(@builtin(vertex_index) vi : u32,
          @location(0) local : vec2<f32>) -> VOut {
  let world = frame.params.yz + local;
  var out : VOut;
  out.clip = frame.viewProj * vec4<f32>(world, surfaceZ(world) + ${GRID_LIFT}, 1.0);
  out.world = world;
  out.normal = vec3<f32>(0.0, 0.0, 1.0);
  return out;
}

@fragment
fn gridFs(in : VOut) -> @location(0) vec4<f32> {
  // distance to the nearest seam, measured in screen pixels
  let fx = abs(fract(in.world.x + 0.5) - 0.5);
  let fy = abs(fract(in.world.y + 0.5) - 0.5);
  let fw = fwidth(in.world);
  let px = min(fx / max(fw.x, 1e-6), fy / max(fw.y, 1e-6));
  let line = 1.0 - smoothstep(0.6, 1.6, px);
  return vec4<f32>(vec3<f32>(0.18, 0.85, 0.42), line * 0.34);
}
`;

/** A regular triangle grid of local tile coordinates, diagonal (i,j)->(i+1,j+1)
 *  to match the city and highlight quads exactly. */
function gridMesh(cells: number): { verts: Float32Array; indices: Uint32Array } {
  const verts = new Float32Array((cells + 1) * (cells + 1) * 2);
  let v = 0;
  for (let j = 0; j <= cells; j++) {
    for (let i = 0; i <= cells; i++) {
      verts[v++] = i;
      verts[v++] = j;
    }
  }
  const indices = new Uint32Array(cells * cells * 6);
  let n = 0;
  for (let j = 0; j < cells; j++) {
    for (let i = 0; i < cells; i++) {
      const a = j * (cells + 1) + i;
      const b = a + 1;
      const c = a + cells + 1;
      const d = c + 1;
      indices[n++] = a; indices[n++] = b; indices[n++] = d;
      indices[n++] = a; indices[n++] = d; indices[n++] = c;
    }
  }
  return { verts, indices };
}

const QUAD = new Float32Array([
  0, 0, 1, 0, 1, 1,
  0, 0, 1, 1, 0, 1,
]);

export class GroundClump extends RenderClump {
  private readonly groundPipeline: WgpuRenderPipeline;
  private readonly cityPipeline: WgpuRenderPipeline;
  private readonly gridPipeline: WgpuRenderPipeline;
  private readonly groundVerts: GpuBuffer;
  private readonly groundIndices: GpuBuffer;
  private readonly gridVerts: GpuBuffer;
  private readonly gridIndices: GpuBuffer;
  private readonly cityVerts: GpuBuffer;
  private readonly cityData = new Float32Array(MAX_CITY * 4);
  private cityCount = 0;
  private cityTiles: Uint8Array | null = null;
  private cityOrigin = { i: 0, j: 0 };

  constructor(
    private readonly gpu: GpuDevice,
    canvasFormat: string,
    private readonly group0: WgpuBindGroup,
    group0Layout: WgpuBindGroupLayout
  ) {
    super("ground");
    const dev = gpu.device;
    const module = dev.createShaderModule({ code: WGSL_COMMON + TERRAIN_WGSL + GROUND_WGSL });
    const layout = dev.createPipelineLayout({ bindGroupLayouts: [group0Layout] });
    const base = {
      layout,
      primitive: { topology: "triangle-list", cullMode: "none" },
    } as const;
    const depth = { format: "depth24plus", depthWriteEnabled: true, depthCompare: "less" } as const;
    const posBuffer = {
      arrayStride: 8, stepMode: "vertex" as const,
      attributes: [{ shaderLocation: 0, offset: 0, format: "float32x2" as const }],
    };

    this.groundPipeline = dev.createRenderPipeline({
      ...base,
      vertex: { module, entryPoint: "groundVs", buffers: [posBuffer] },
      fragment: { module, entryPoint: "groundFs", targets: [{ format: canvasFormat }] },
      depthStencil: depth,
    });
    this.cityPipeline = dev.createRenderPipeline({
      ...base,
      vertex: {
        module, entryPoint: "cityVs",
        buffers: [{ arrayStride: 16, stepMode: "instance", attributes: [{ shaderLocation: 0, offset: 0, format: "float32x4" }] }],
      },
      fragment: { module, entryPoint: "cityFs", targets: [{ format: canvasFormat }] },
      depthStencil: depth,
    });
    this.gridPipeline = dev.createRenderPipeline({
      ...base,
      vertex: { module, entryPoint: "gridVs", buffers: [posBuffer] },
      fragment: {
        module, entryPoint: "gridFs",
        targets: [{
          format: canvasFormat,
          blend: {
            color: { srcFactor: "src-alpha", dstFactor: "one-minus-src-alpha", operation: "add" },
            alpha: { srcFactor: "one", dstFactor: "one-minus-src-alpha", operation: "add" },
          },
        }],
      },
      depthStencil: { ...depth, depthWriteEnabled: false, depthCompare: "less-equal" },
    });

    const ground = gridMesh(GROUND_CELLS);
    this.groundVerts = GpuBuffer.seeded(gpu, ground.verts, BUF.VERTEX);
    this.groundIndices = GpuBuffer.seeded(gpu, ground.indices, BUF.INDEX);
    const grid = gridMesh(WORLD_SIZE);
    this.gridVerts = GpuBuffer.seeded(gpu, grid.verts, BUF.VERTEX);
    this.gridIndices = GpuBuffer.seeded(gpu, grid.indices, BUF.INDEX);
    this.cityVerts = GpuBuffer.create(gpu, MAX_CITY * 16, BUF.VERTEX | BUF.COPY_DST);
  }

  /** The founded plot: its edited tiles become flat overlays. */
  setCity(i: number, j: number, tiles: Uint8Array): void {
    this.cityOrigin = { i, j };
    this.cityTiles = tiles;
    this.rebuildCity();
  }

  /** The economy changed tiles in place (plaza, roads). */
  updateCity(tiles: Uint8Array): void {
    if (!this.cityTiles) return;
    this.cityTiles = tiles;
    this.rebuildCity();
  }

  private rebuildCity(): void {
    const tiles = this.cityTiles;
    if (!tiles) {
      this.cityCount = 0;
      return;
    }
    const baseI = this.cityOrigin.i;
    const baseJ = this.cityOrigin.j;
    let n = 0;
    for (let j = 0; j < WORLD_SIZE; j++) {
      for (let i = 0; i < WORLD_SIZE; i++) {
        const t = tiles[j * WORLD_SIZE + i];
        if (t !== TILE.CONCRETE && t !== TILE.ROAD) continue;
        const o = n * 4;
        this.cityData[o] = baseI + i;
        this.cityData[o + 1] = baseJ + j;
        this.cityData[o + 2] = t === TILE.CONCRETE ? 1 : 0;
        this.cityData[o + 3] = 0;
        n++;
      }
    }
    this.cityCount = n;
    if (n > 0) {
      this.gpu.queue.writeBuffer(this.cityVerts.raw, 0, this.cityData.subarray(0, n * 4));
    }
  }

  override enqueueKernels(): void {
    // static world — a pure draw, no generation kernels
  }

  override drawPass(pass: WgpuRenderPassEncoder): void {
    pass.setBindGroup(0, this.group0);

    pass.setVertexBuffer(0, this.groundVerts.raw);
    pass.setIndexBuffer(this.groundIndices.raw, "uint32");
    pass.setPipeline(this.groundPipeline);
    pass.drawIndexed(GROUND_CELLS * GROUND_CELLS * 6);

    if (this.cityCount > 0) {
      pass.setVertexBuffer(0, this.cityVerts.raw);
      pass.setPipeline(this.cityPipeline);
      pass.draw(6, this.cityCount);
    }

    pass.setVertexBuffer(0, this.gridVerts.raw);
    pass.setIndexBuffer(this.gridIndices.raw, "uint32");
    pass.setPipeline(this.gridPipeline);
    pass.drawIndexed(WORLD_SIZE * WORLD_SIZE * 6);
  }
}

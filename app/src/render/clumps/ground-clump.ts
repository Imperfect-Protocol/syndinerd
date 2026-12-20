/**
 * GroundClump — the infinite world drawn the SkyNERD way.
 *
 * The terrain is a CONTINUOUS height field sampled over unbounded global
 * tile coordinates (the GPU twin of `TerrainField`, in terrain-wgsl.ts).
 * A static tessellated mesh follows the camera by shifting its integer
 * window origin, so panning never runs out of land and never shows a seam.
 */
import { BUF, GpuBuffer, RenderClump, WGSL_COMMON, sphereCulled, wgslMaterial } from "imperfect-graphics";
import type { GpuDevice } from "imperfect-graphics";
import type {
  WgpuBindGroup, WgpuBindGroupLayout, WgpuPipelineLayout,
  WgpuRenderPassEncoder, WgpuRenderPipeline,
} from "imperfect-graphics";
import { TILE, WORLD_SIZE } from "@/lib/world/terrain";
import { terrainWgsl } from "../terrain-wgsl";
import {
  DEFAULT_RENDER_CONFIG, groundShaderConfig, materialShaderConfig,
  type RenderConfig,
} from "../render-config";
import type { BuildingRef } from "../templates";
import { rotatedFootprint } from "@/buildings/registry";
import { frontPlazaTiles } from "@/buildings/geometry";
import type { BuildingKind } from "@/buildings/spec";
import type { MaterialResources } from "../materials";
import type { FrustumPlanes } from "./instance-cull";
import { DEFAULT_OVERLAY_POLICY, groundWgsl, type OverlayPolicy } from "./ground-shader";
import {
  GRID_CELLS, GRID_SUBDIV, GROUND_CELLS, GROUND_CHUNK_CELLS,
  chunkedGridMesh, gridMesh, type GroundChunk,
} from "./ground-mesh";

export { GROUND_RADIUS } from "./ground-mesh";
export { DEFAULT_OVERLAY_POLICY } from "./ground-shader";
export type { OverlayPolicy } from "./ground-shader";

export class GroundClump extends RenderClump {
  private groundPipeline!: WgpuRenderPipeline;
  private cityPipeline!: WgpuRenderPipeline;
  private groundFeaturePipeline!: WgpuRenderPipeline;
  private cityFeaturePipeline!: WgpuRenderPipeline;
  private indexPipeline!: WgpuRenderPipeline;
  private gridPipeline!: WgpuRenderPipeline;
  private groundLightPipeline: WgpuRenderPipeline | null = null;
  private cityLightPipeline: WgpuRenderPipeline | null = null;
  private groundRadioPipeline: WgpuRenderPipeline | null = null;
  private cityRadioPipeline: WgpuRenderPipeline | null = null;
  private groundHazePipeline: WgpuRenderPipeline | null = null;
  private cityHazePipeline: WgpuRenderPipeline | null = null;
  private readonly pipelineLayout: WgpuPipelineLayout;
  private readonly featureLayout: WgpuPipelineLayout;
  private readonly groundVerts: GpuBuffer;
  private readonly groundIndices: GpuBuffer;
  private readonly groundChunks: GroundChunk[];
  private readonly visibleGroundChunks: GroundChunk[];
  private plotVisible = true;
  private readonly gridVerts: GpuBuffer;
  private readonly gridIndices: GpuBuffer;
  private readonly cityVerts: GpuBuffer;
  private readonly cityData: Float32Array;
  private cityCount = 0;
  private cityTiles: Uint8Array | null = null;
  private cityOrigin = { i: 0, j: 0 };
  overlaysVisible = true;
  private debugIndex = 0;
  private readonly indexVerts: GpuBuffer;
  private readonly indexData: Float32Array;
  private indexCount = 0;
  private buildingRefs: BuildingRef[] = [];
  private config: RenderConfig = DEFAULT_RENDER_CONFIG;

  constructor(
    private readonly gpu: GpuDevice,
    private readonly canvasFormat: string,
    private readonly group0: WgpuBindGroup,
    group0Layout: WgpuBindGroupLayout,
    private readonly materials: MaterialResources,
    private readonly policy: OverlayPolicy = DEFAULT_OVERLAY_POLICY,
    config: RenderConfig = DEFAULT_RENDER_CONFIG,
  ) {
    super("ground");
    const dev = gpu.device;
    this.cityData = new Float32Array(policy.maxCityTiles * 4);
    this.indexData = new Float32Array(policy.maxCityTiles * 4);
    this.pipelineLayout = dev.createPipelineLayout({
      bindGroupLayouts: [group0Layout, materials.layout],
    });
    this.featureLayout = dev.createPipelineLayout({
      bindGroupLayouts: [group0Layout],
    });
    const ground = chunkedGridMesh(GROUND_CELLS, GROUND_CHUNK_CELLS);
    this.groundChunks = ground.chunks;
    this.visibleGroundChunks = [...ground.chunks];
    this.groundVerts = GpuBuffer.seeded(gpu, ground.verts, BUF.VERTEX);
    this.groundIndices = GpuBuffer.seeded(gpu, ground.indices, BUF.INDEX);
    const grid = gridMesh(GRID_CELLS, 1 / GRID_SUBDIV);
    this.gridVerts = GpuBuffer.seeded(gpu, grid.verts, BUF.VERTEX);
    this.gridIndices = GpuBuffer.seeded(gpu, grid.indices, BUF.INDEX);
    this.cityVerts = GpuBuffer.create(gpu, policy.maxCityTiles * 16, BUF.VERTEX | BUF.COPY_DST);
    this.indexVerts = GpuBuffer.create(gpu, policy.maxCityTiles * 16, BUF.VERTEX | BUF.COPY_DST);
    this.rebuildPipelines(config);
  }

  /** Cull ground chunks and the city/claim overlays to the view frustum. */
  setFrustum(
    planes: FrustumPlanes,
    originX: number,
    originY: number,
    claimI: number,
    claimJ: number,
  ): void {
    const visible = this.visibleGroundChunks;
    visible.length = 0;
    for (const chunk of this.groundChunks) {
      if (!sphereCulled(planes, originX + chunk.cx, originY + chunk.cy, 0.5, chunk.radius)) {
        visible.push(chunk);
      }
    }
    const plotRadius = WORLD_SIZE * Math.SQRT1_2 + 2;
    this.plotVisible = !sphereCulled(
      planes, claimI + WORLD_SIZE / 2, claimJ + WORLD_SIZE / 2, 0.5, plotRadius,
    );
  }

  /** Rebuild the pipeline variants for a new render configuration. */
  setConfig(config: RenderConfig): void {
    this.config = config;
    this.rebuildPipelines(config);
  }

  /** Declarative WebGPU pipeline table: all ground/city/feature/light/radio/haze variants are built side by side so the binding and blend contract is visible in one place. */
  private rebuildPipelines(config: RenderConfig): void {
    const dev = this.gpu.device;
    const module = dev.createShaderModule({
      code: WGSL_COMMON
        + terrainWgsl(config.relief)
        + wgslMaterial(materialShaderConfig(config))
        + groundWgsl(this.policy, groundShaderConfig(config)),
    });
    const layout = this.pipelineLayout;
    const base = {
      layout,
      primitive: { topology: "triangle-list", cullMode: "none" },
    } as const;
    const depth = { format: "depth24plus", depthWriteEnabled: true, depthCompare: "less" } as const;
    const stageDepth = { format: "depth24plus", depthWriteEnabled: false, depthCompare: "less-equal" } as const;
    const posBuffer = {
      arrayStride: 8, stepMode: "vertex" as const,
      attributes: [{ shaderLocation: 0, offset: 0, format: "float32x2" as const }],
    };
    const instBuffer = {
      arrayStride: 16, stepMode: "instance" as const,
      attributes: [{ shaderLocation: 0, offset: 0, format: "float32x4" as const }],
    };
    const alphaBlend = {
      color: { srcFactor: "src-alpha", dstFactor: "one-minus-src-alpha", operation: "add" },
      alpha: { srcFactor: "one", dstFactor: "one-minus-src-alpha", operation: "add" },
    };
    const multiplyBlend = {
      color: { srcFactor: "dst", dstFactor: "zero", operation: "add" },
      alpha: { srcFactor: "zero", dstFactor: "one", operation: "add" },
    };
    const additiveBlend = {
      color: { srcFactor: "one", dstFactor: "one", operation: "add" },
      alpha: { srcFactor: "zero", dstFactor: "one", operation: "add" },
    };

    this.groundPipeline = dev.createRenderPipeline({
      ...base,
      vertex: { module, entryPoint: "groundVs", buffers: [posBuffer] },
      fragment: { module, entryPoint: "groundFs", targets: [{ format: this.canvasFormat }] },
      depthStencil: depth,
    });
    this.cityPipeline = dev.createRenderPipeline({
      ...base,
      vertex: { module, entryPoint: "cityVs", buffers: [instBuffer] },
      fragment: {
        module, entryPoint: "cityBaseFs",
        targets: [{ format: this.canvasFormat, blend: alphaBlend }],
      },
      depthStencil: depth,
    });
    this.groundFeaturePipeline = dev.createRenderPipeline({
      ...base,
      layout: this.featureLayout,
      vertex: { module, entryPoint: "groundVs", buffers: [posBuffer] },
      fragment: { module, entryPoint: "groundFeatureFs", targets: [{ format: "rgba8unorm" }] },
      depthStencil: depth,
    });
    this.cityFeaturePipeline = dev.createRenderPipeline({
      ...base,
      layout: this.featureLayout,
      vertex: { module, entryPoint: "cityVs", buffers: [instBuffer] },
      fragment: { module, entryPoint: "cityFeatureFs", targets: [{ format: "rgba8unorm" }] },
      depthStencil: depth,
    });
    this.indexPipeline = dev.createRenderPipeline({
      ...base,
      vertex: { module, entryPoint: "cityVs", buffers: [instBuffer] },
      fragment: { module, entryPoint: "indexFs", targets: [{ format: this.canvasFormat }] },
      depthStencil: depth,
    });
    this.gridPipeline = dev.createRenderPipeline({
      ...base,
      vertex: { module, entryPoint: "gridVs", buffers: [posBuffer] },
      fragment: {
        module, entryPoint: "gridFs",
        targets: [{ format: this.canvasFormat, blend: alphaBlend }],
      },
      depthStencil: stageDepth,
    });

    this.groundLightPipeline = null;
    this.cityLightPipeline = null;
    this.groundRadioPipeline = null;
    this.cityRadioPipeline = null;
    this.groundHazePipeline = null;
    this.cityHazePipeline = null;
    if (config.lightmap) {
      this.groundLightPipeline = dev.createRenderPipeline({
        ...base,
        vertex: { module, entryPoint: "groundVs", buffers: [posBuffer] },
        fragment: {
          module, entryPoint: "groundLightFs",
          targets: [{ format: this.canvasFormat, blend: multiplyBlend }],
        },
        depthStencil: stageDepth,
      });
      this.cityLightPipeline = dev.createRenderPipeline({
        ...base,
        vertex: { module, entryPoint: "cityVs", buffers: [instBuffer] },
        fragment: {
          module, entryPoint: "cityLightFs",
          targets: [{ format: this.canvasFormat, blend: multiplyBlend }],
        },
        depthStencil: stageDepth,
      });
    }
    if (config.lightmap && config.radiosity) {
      this.groundRadioPipeline = dev.createRenderPipeline({
        ...base,
        vertex: { module, entryPoint: "groundVs", buffers: [posBuffer] },
        fragment: {
          module, entryPoint: "groundRadioFs",
          targets: [{ format: this.canvasFormat, blend: additiveBlend }],
        },
        depthStencil: stageDepth,
      });
      this.cityRadioPipeline = dev.createRenderPipeline({
        ...base,
        vertex: { module, entryPoint: "cityVs", buffers: [instBuffer] },
        fragment: {
          module, entryPoint: "cityRadioFs",
          targets: [{ format: this.canvasFormat, blend: additiveBlend }],
        },
        depthStencil: stageDepth,
      });
    }
    if (config.haze) {
      this.groundHazePipeline = dev.createRenderPipeline({
        ...base,
        vertex: { module, entryPoint: "groundVs", buffers: [posBuffer] },
        fragment: {
          module, entryPoint: "groundHazeFs",
          targets: [{ format: this.canvasFormat, blend: alphaBlend }],
        },
        depthStencil: stageDepth,
      });
      this.cityHazePipeline = dev.createRenderPipeline({
        ...base,
        vertex: { module, entryPoint: "cityVs", buffers: [instBuffer] },
        fragment: {
          module, entryPoint: "cityHazeFs",
          targets: [{ format: this.canvasFormat, blend: alphaBlend }],
        },
        depthStencil: stageDepth,
      });
    }
  }

  /** The active /show debug index; 1 (indexmap) swaps the city/grid
   *  overlays for the object-id quads. */
  setDebugIndex(index: number): void {
    this.debugIndex = index;
  }

  /** The objects for the indexmap: one quad per footprint tile of every
   *  building, inst.z = its object id. Rebuilt whenever buildings change. */
  setObjects(buildings: BuildingRef[], originI: number, originJ: number): void {
    this.buildingRefs = buildings;
    let n = 0;
    for (const b of buildings) {
      const id = b.id ?? 0;
      if (id < 1) continue;
      const [rw, rh] = rotatedFootprint(b.kind as BuildingKind, b.rot);
      for (let y = 0; y < rh; y++) {
        for (let x = 0; x < rw; x++) {
          if (n >= this.policy.maxCityTiles) break;
          const o = n * 4;
          this.indexData[o] = originI + b.i + x;
          this.indexData[o + 1] = originJ + b.j + y;
          this.indexData[o + 2] = id;
          this.indexData[o + 3] = 0;
          n++;
        }
      }
    }
    this.indexCount = n;
    if (n > 0) {
      this.gpu.queue.writeBuffer(this.indexVerts.raw, 0, this.indexData.subarray(0, n * 4));
    }
    if (this.cityTiles) this.rebuildCity();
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

  /** Builds the concrete/road overlay instance buffer from the tile bitmap in one pass; the single loop keeps the road-connection mask calculation legible. */
  private rebuildCity(): void {
    const tiles = this.cityTiles;
    if (!tiles) {
      this.cityCount = 0;
      return;
    }
    const baseI = this.cityOrigin.i;
    const baseJ = this.cityOrigin.j;
    // Market / Farm / Dock / Park pads are mud instead of concrete
    // (footprint + front plaza); other buildings keep their concrete.
    const mud = new Set<number>();
    const mark = (localX: number, localY: number): void => {
      if (localX >= 0 && localY >= 0 && localX < WORLD_SIZE && localY < WORLD_SIZE) {
        mud.add(localY * WORLD_SIZE + localX);
      }
    };
    for (const b of this.buildingRefs) {
      if (b.kind !== "market" && b.kind !== "farm" && b.kind !== "dock" && b.kind !== "park") continue;
      const kind = b.kind as BuildingKind;
      const [rw, rh] = rotatedFootprint(kind, b.rot);
      for (let y = 0; y < rh; y++) {
        for (let x = 0; x < rw; x++) mark(b.i + x, b.j + y);
      }
      for (const [px, py] of frontPlazaTiles({ i: b.i, j: b.j, rot: b.rot }, rw, rh)) {
        mark(px, py);
      }
    }
    const isRoad = (x: number, y: number): boolean =>
      x >= 0 && y >= 0 && x < WORLD_SIZE && y < WORLD_SIZE
      && tiles[y * WORLD_SIZE + x] === TILE.ROAD;
    let n = 0;
    for (let j = 0; j < WORLD_SIZE; j++) {
      for (let i = 0; i < WORLD_SIZE; i++) {
        const t = tiles[j * WORLD_SIZE + i];
        if (t !== TILE.CONCRETE && t !== TILE.ROAD) continue;
        const o = n * 4;
        this.cityData[o] = baseI + i;
        this.cityData[o + 1] = baseJ + j;
        this.cityData[o + 2] = t === TILE.ROAD ? 0 : (mud.has(j * WORLD_SIZE + i) ? 2 : 1);
        // N=1, E=2, S=4, W=8 road-connection mask for rounded corners/arms
        this.cityData[o + 3] = t === TILE.ROAD
          ? (isRoad(i, j - 1) ? 1 : 0)
            | (isRoad(i + 1, j) ? 2 : 0)
            | (isRoad(i, j + 1) ? 4 : 0)
            | (isRoad(i - 1, j) ? 8 : 0)
          : 0;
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

  /** Feature-map prepass: ground/city material layer per pixel. */
  drawFeature(pass: WgpuRenderPassEncoder): void {
    pass.setBindGroup(0, this.group0);
    this.drawGround(pass, this.groundFeaturePipeline);
    if (this.overlaysVisible && this.plotVisible && this.cityCount > 0) {
      pass.setVertexBuffer(0, this.cityVerts.raw);
      pass.setPipeline(this.cityFeaturePipeline);
      pass.draw(6, this.cityCount);
    }
  }

  private drawGround(pass: WgpuRenderPassEncoder, pipeline: WgpuRenderPipeline): void {
    if (this.visibleGroundChunks.length === 0) return;
    pass.setVertexBuffer(0, this.groundVerts.raw);
    pass.setIndexBuffer(this.groundIndices.raw, "uint32");
    pass.setPipeline(pipeline);
    for (const chunk of this.visibleGroundChunks) {
      pass.drawIndexed(chunk.indexCount, 1, chunk.firstIndex);
    }
  }

  override drawPass(pass: WgpuRenderPassEncoder): void {
    pass.setBindGroup(0, this.group0);
    pass.setBindGroup(1, this.materials.bindGroup);

    this.drawGround(pass, this.groundPipeline);

    // indexmap: object-id quads over the grey ground, nothing else
    if (this.debugIndex === 1) {
      if (this.indexCount > 0 && this.plotVisible) {
        pass.setVertexBuffer(0, this.indexVerts.raw);
        pass.setPipeline(this.indexPipeline);
        pass.draw(6, this.indexCount);
      }
      return;
    }

    if (!this.overlaysVisible) return;
    if (this.plotVisible && this.cityCount > 0) {
      pass.setVertexBuffer(0, this.cityVerts.raw);
      pass.setPipeline(this.cityPipeline);
      pass.draw(6, this.cityCount);
    }

    if (this.plotVisible) {
      pass.setVertexBuffer(0, this.gridVerts.raw);
      pass.setIndexBuffer(this.gridIndices.raw, "uint32");
      pass.setPipeline(this.gridPipeline);
      pass.drawIndexed(GRID_CELLS * GRID_CELLS * 6);
    }
  }

  /** Light-map stage: multiply-blended on top of the base pass. */
  drawLightPass(pass: WgpuRenderPassEncoder): void {
    if (this.groundLightPipeline === null) return;
    pass.setBindGroup(0, this.group0);
    pass.setBindGroup(1, this.materials.bindGroup);
    this.drawGround(pass, this.groundLightPipeline);
    if (this.overlaysVisible && this.plotVisible && this.cityCount > 0 && this.cityLightPipeline !== null) {
      pass.setVertexBuffer(0, this.cityVerts.raw);
      pass.setPipeline(this.cityLightPipeline);
      pass.draw(6, this.cityCount);
    }
  }

  /** Radiosity stage: additive on top of the light map. */
  drawRadioPass(pass: WgpuRenderPassEncoder): void {
    if (this.groundRadioPipeline === null) return;
    pass.setBindGroup(0, this.group0);
    pass.setBindGroup(1, this.materials.bindGroup);
    this.drawGround(pass, this.groundRadioPipeline);
    if (this.overlaysVisible && this.plotVisible && this.cityCount > 0 && this.cityRadioPipeline !== null) {
      pass.setVertexBuffer(0, this.cityVerts.raw);
      pass.setPipeline(this.cityRadioPipeline);
      pass.draw(6, this.cityCount);
    }
  }

  /** Haze stage: alpha-blended fog on top of the lit scene. */
  drawHazePass(pass: WgpuRenderPassEncoder): void {
    if (this.groundHazePipeline === null) return;
    pass.setBindGroup(0, this.group0);
    pass.setBindGroup(1, this.materials.bindGroup);
    this.drawGround(pass, this.groundHazePipeline);
    if (this.overlaysVisible && this.plotVisible && this.cityCount > 0 && this.cityHazePipeline !== null) {
      pass.setVertexBuffer(0, this.cityVerts.raw);
      pass.setPipeline(this.cityHazePipeline);
      pass.draw(6, this.cityCount);
    }
  }
}

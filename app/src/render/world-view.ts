/**
 * WorldView — syndinerd's conductor, built on the imperfect-graphics
 * pipeline (the GpuWorldRenderer frame flow with IsoCamera): one frame
 * = resize → iso VP into the Frame record → clump kernels (none) →
 * one render pass: sky, infinite tiles + green claim grid, buildings,
 * placement highlight.
 *
 * The camera pans freely over an unbounded terrain field. Until a city is
 * founded, the bright gridded 48×48 claim follows the view centre; founding
 * pins it to the city plot. A placement session turns the mouse into a
 * footprint preview; a click hands the chosen global tiles back to the app.
 */
import {
  BUF, DEFAULT_FEATURES, DEFAULT_TIME_OF_DAY, FrameRecord, GpuBuffer,
  GpuDevice, GROUND_GRADE, hash01v, IsoCamera, KernelQueue, Light,
  Scene, SkyClump, SKY_MOODS, STAGE, TEXU,
} from "imperfect-graphics";
import type {
  GpuDevice as GpuDeviceT, SkyMood, WgpuCanvasContext, WgpuTexture,
  WgpuTextureView, WgpuBindGroup, WgpuBindGroupLayout,
} from "imperfect-graphics";
import type { Terrain } from "@/lib/world/terrain";
import { TerrainField, WORLD_SIZE, elevationOf, type FlatPatch } from "@/lib/world/terrain";
import { GroundClump, GROUND_RADIUS } from "./ground-clump";
import { HighlightClump } from "./highlight-clump";
import { BoxClump } from "./box-clump";
import { WedgeClump } from "./wedge-clump";
import { expandBuildings, rotatedFootprint, type BuildingRef } from "./templates";
import type { BuildingKind } from "@/lib/economy/god";

/** Periodic value noise for the variation texture (the renderer's own
 *  vnoise scheme, fed by the library's hash01v). */
function vnoise(u: number, v: number, freq: number, salt: number): number {
  const gx = u * freq;
  const gy = v * freq;
  const x0 = Math.floor(gx);
  const y0 = Math.floor(gy);
  const smooth = (t: number): number => t * t * t * (t * (t * 6 - 15) + 10);
  const fx = smooth(gx - x0);
  const fy = smooth(gy - y0);
  const wrap = (i: number): number => i - Math.floor(i / freq) * freq;
  const n00 = hash01v(wrap(x0), wrap(y0), salt);
  const n10 = hash01v(wrap(x0 + 1), wrap(y0), salt);
  const n01 = hash01v(wrap(x0), wrap(y0 + 1), salt);
  const n11 = hash01v(wrap(x0 + 1), wrap(y0 + 1), salt);
  const a = n00 + (n10 - n00) * fx;
  const b = n01 + (n11 - n01) * fx;
  return a + (b - a) * fy;
}

interface Placement {
  kind: BuildingKind;
  rot: number;
  onPlace: (globalI: number, globalJ: number, claimI: number, claimJ: number) => void;
  /** Economy-side validation for the hover: returns whether the anchor
   *  fits, the plaza/road tiles the build would claim (drawn dark
   *  green), and optionally replacement footprint tiles (when the
   *  economy picks a different facing than the preview's rot). */
  preview?: (tiles: Array<[number, number]>) => {
    ok: boolean;
    aux: Array<[number, number]>;
    tiles?: Array<[number, number]>;
  } | null;
}

export class WorldView {
  private readonly queue = new KernelQueue();
  private readonly record = new FrameRecord();
  private readonly iso = new IsoCamera();
  private readonly scene = new Scene();
  private readonly frameUniform: GpuBuffer;
  private readonly flatsUniform: GpuBuffer;
  private readonly field: TerrainField;
  /** Building cuts — clamped into field.heightAt and uploaded to the GPU. */
  private flats: FlatPatch[] = [];
  private readonly ground: GroundClump;
  private readonly boxes: BoxClump;
  private readonly wedges: WedgeClump;
  private readonly highlight: HighlightClump;
  private depthTexture: WgpuTexture | null = null;
  private depthView: WgpuTextureView | null = null;
  private fbW = 0;
  private fbH = 0;
  private lost = false;
  private zoom = 1.0;
  private mood: SkyMood = SKY_MOODS[DEFAULT_TIME_OF_DAY];
  private cityOrigin: { i: number; j: number } | null = null;
  private buildingRefs: BuildingRef[] = [];
  private placing: Placement | null = null;
  /** Hover balloon: the app inspects the building under a tile and
   *  positions its own balloon. Set by CityView; called on every
   *  pointer move when no placement is active. */
  onInspect: ((gI: number, gJ: number, clientX: number, clientY: number) => void) | null = null;
  private hover: Array<[number, number]> | null = null;
  private hoverValid = false;
  /** Anchor tile of the last computed preview — the placement preview is
   *  computed once per square and only recomputed when the cursor moves
   *  onto a different square. */
  private previewAnchor: [number, number] | null = null;
  private dragPointer: number | null = null;
  private dragX = 0;
  private dragY = 0;
  private dragMoved = false;

  private constructor(
    private readonly gpu: GpuDeviceT,
    private readonly canvas: HTMLCanvasElement,
    private readonly context: WgpuCanvasContext,
    private readonly format: string,
    terrain: Terrain,
    founded: boolean,
    group0: WgpuBindGroup,
    group0Layout: WgpuBindGroupLayout,
    frameUniform: GpuBuffer,
    flatsUniform: GpuBuffer
  ) {
    this.frameUniform = frameUniform;
    this.flatsUniform = flatsUniform;
    void this.gpu.device.lost.then(() => {
      this.lost = true;
    });
    canvas.addEventListener("wheel", this.onWheel, { passive: false });
    canvas.addEventListener("pointerdown", this.onPointerDown);
    canvas.addEventListener("pointermove", this.onPointerMove);
    canvas.addEventListener("pointerup", this.onPointerEnd);
    canvas.addEventListener("pointercancel", this.onPointerEnd);
    canvas.addEventListener("pointerleave", this.onPointerLeave);
    this.scene.setLights([Light.sun()]);
    this.scene.addClump(new SkyClump(gpu, format, group0, group0Layout));
    this.field = new TerrainField(terrain.seed);
    this.ground = new GroundClump(gpu, format, group0, group0Layout);
    this.scene.addClump(this.ground);
    this.boxes = new BoxClump(gpu, format, group0, group0Layout);
    this.scene.addClump(this.boxes);
    this.wedges = new WedgeClump(gpu, format, group0, group0Layout);
    this.scene.addClump(this.wedges);
    this.highlight = new HighlightClump(gpu, format, group0, group0Layout);
    this.scene.addClump(this.highlight);
    this.setTerrain(terrain, founded);
  }

  /** Acquire everything, or return a reason string. Never throws. */
  static async create(canvas: HTMLCanvasElement, terrain: Terrain, founded: boolean): Promise<WorldView | string> {
    const gpu = await GpuDevice.create();
    if (!gpu) return "WebGPU is unavailable in this browser";
    const context = canvas.getContext("webgpu") as unknown as WgpuCanvasContext | null;
    if (!context) return "canvas.getContext('webgpu') returned null";
    const format = gpu.canvasFormat;
    context.configure({ device: gpu.device, format, alphaMode: "opaque" });
    const dev = gpu.device;

    const frameUniform = GpuBuffer.create(gpu, FrameRecord.BYTES, BUF.UNIFORM | BUF.COPY_DST);

    // group 0 — the Frame uniform + the world's textures (the WGSL
    // law declares these bindings). The flat world doesn't read
    // heights/biomes: 1×1 dummies carry them for the sky's module.
    const allStages = STAGE.VERTEX | STAGE.FRAGMENT | STAGE.COMPUTE;
    const heightTexture = dev.createTexture({
      size: { width: 1, height: 1 }, format: "r32float",
      usage: TEXU.TEXTURE_BINDING | TEXU.COPY_DST,
    });
    WorldView.upload(gpu, heightTexture, new Float32Array([0]), 256, 1, 1);
    // binding 2 carries the world seed as one u32 texel, so the shader's
    // lattice hash matches the CPU field exactly.
    const biomeTexture = dev.createTexture({
      size: { width: 1, height: 1 }, format: "r32uint",
      usage: TEXU.TEXTURE_BINDING | TEXU.COPY_DST,
    });
    WorldView.upload(gpu, biomeTexture, new Uint32Array([terrain.seed >>> 0]), 256, 1, 1);
    const noiseTexture = dev.createTexture({
      size: { width: 256, height: 256 }, format: "rgba8unorm",
      usage: TEXU.TEXTURE_BINDING | TEXU.COPY_DST,
    });
    WorldView.upload(gpu, noiseTexture, WorldView.noiseData(), 256 * 4, 256, 256);

    const flatsUniform = GpuBuffer.create(gpu, (1 + 3 * 12 * WORLD_SIZE) * 16, BUF.UNIFORM | BUF.COPY_DST);

    const group0Layout = dev.createBindGroupLayout({
      entries: [
        { binding: 0, visibility: allStages, buffer: { type: "uniform" } },
        { binding: 1, visibility: allStages, texture: { sampleType: "unfilterable-float" } },
        { binding: 2, visibility: allStages, texture: { sampleType: "uint" } },
        { binding: 3, visibility: STAGE.FRAGMENT, texture: { sampleType: "float" } },
        { binding: 4, visibility: STAGE.FRAGMENT, sampler: { type: "filtering" } },
        { binding: 5, visibility: STAGE.VERTEX | STAGE.FRAGMENT, buffer: { type: "uniform" } },
      ],
    });
    const group0 = dev.createBindGroup({
      layout: group0Layout,
      entries: [
        { binding: 0, resource: { buffer: frameUniform.raw } },
        { binding: 1, resource: heightTexture.createView() },
        { binding: 2, resource: biomeTexture.createView() },
        { binding: 3, resource: noiseTexture.createView() },
        { binding: 4, resource: dev.createSampler({ addressModeU: "repeat", addressModeV: "repeat" }) },
        { binding: 5, resource: { buffer: flatsUniform.raw } },
      ],
    });

    return new WorldView(gpu, canvas, context, format,
      terrain, founded, group0, group0Layout, frameUniform, flatsUniform);
  }

  private static upload(
    gpu: GpuDeviceT, texture: WgpuTexture, data: ArrayBufferView,
    bytesPerRow: number, width: number, height: number
  ): void {
    const staging = GpuBuffer.seeded(gpu, data, BUF.COPY_SRC);
    const encoder = gpu.device.createCommandEncoder();
    encoder.copyBufferToTexture(
      { buffer: staging.raw, bytesPerRow },
      { texture },
      { width, height }
    );
    gpu.queue.submit([encoder.finish()]);
    staging.destroy();
  }

  private static noiseData(): Uint8Array {
    const data = new Uint8Array(256 * 256 * 4);
    for (let y = 0; y < 256; y++) {
      for (let x = 0; x < 256; x++) {
        const u = x / 256;
        const v = y / 256;
        const o = (y * 256 + x) * 4;
        data[o] = Math.round(255 * vnoise(u, v, 8, 7));
        data[o + 1] = Math.round(255 * vnoise(u, v, 32, 11));
        data[o + 2] = Math.round(255 * hash01v(x, y, 13));
        data[o + 3] = 255;
      }
    }
    return data;
  }

  private onWheel = (event: WheelEvent): void => {
    event.preventDefault();
    this.zoom = Math.min(2.4, Math.max(0.55, this.zoom * Math.exp(event.deltaY * 0.0012)));
  };

  private onPointerDown = (event: PointerEvent): void => {
    if (event.button !== 0) return;
    this.dragPointer = event.pointerId;
    this.dragX = event.clientX;
    this.dragY = event.clientY;
    this.dragMoved = false;
    // Capture keeps the drag alive outside the canvas; if the pointer is
    // already gone, the drag still tracks while it stays over the canvas.
    try {
      this.canvas.setPointerCapture(event.pointerId);
    } catch {
      // no active pointer to capture
    }
    this.canvas.classList.add("dragging");
  };

  private onPointerMove = (event: PointerEvent): void => {
    if (event.pointerId === this.dragPointer) {
      const dx = event.clientX - this.dragX;
      const dy = event.clientY - this.dragY;
      if (!this.dragMoved && Math.abs(dx) + Math.abs(dy) > 4) {
        this.dragMoved = true;
        this.previewAnchor = null;
        if (this.placing) this.highlight.show(null, false);
        else this.onInspect?.(-1, -1, -1, -1); // dragging: hide the balloon
      }
      this.dragX = event.clientX;
      this.dragY = event.clientY;
      if (!this.dragMoved) return;
      // The world follows the cursor, so the focus moves the other way.
      // Ortho: one CSS pixel is 2·halfExtent / width metres on both axes.
      const worldPerPx = (2 * 36 * this.zoom) / Math.max(1, this.canvas.clientWidth);
      this.iso.pan(-dx * worldPerPx, dy * worldPerPx);
      return;
    }
    if (this.placing) this.previewAt(event.clientX, event.clientY);
    else if (this.onInspect && !this.dragMoved) {
      const [gx, gy] = this.groundAt(event.clientX, event.clientY);
      this.onInspect(Math.floor(gx), Math.floor(gy), event.clientX, event.clientY);
    }
  };

  private onPointerEnd = (event: PointerEvent): void => {
    if (event.pointerId !== this.dragPointer) return;
    this.dragPointer = null;
    this.canvas.classList.remove("dragging");
    if (this.placing && !this.dragMoved && this.hover && this.hoverValid) {
      const [ci, cj] = this.claim();
      const anchor = this.hover[0];
      const { onPlace } = this.placing;
      // the placement is done — stop previewing. The road/terrain plan
      // for that building is already laid; nothing keeps running.
      this.placing = null;
      this.previewAnchor = null;
      this.hover = null;
      this.hoverValid = false;
      this.highlight.show(null, false);
      onPlace(anchor[0], anchor[1], ci, cj);
    }
  };

  private onPointerLeave = (): void => {
    if (this.placing) {
      this.hover = null;
      this.previewAnchor = null;
      this.highlight.show(null, false);
    }
    this.onInspect?.(-1, -1, -1, -1);
  };

  /** The claim window's global origin: the view centre while unclaimed,
   *  then the city plot once founded. */
  private claim(): [number, number] {
    if (this.cityOrigin) return [this.cityOrigin.i, this.cityOrigin.j];
    const half = WORLD_SIZE / 2;
    return [
      Math.round(this.iso.focus[0]) - half,
      Math.round(this.iso.focus[1]) - half,
    ];
  }

  /** Ground point under a CSS pixel, in world tile space. */
  private groundAt(clientX: number, clientY: number): [number, number] {
    const rect = this.canvas.getBoundingClientRect();
    const sx = ((clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
    const sy = 1 - ((clientY - rect.top) / Math.max(1, rect.height)) * 2;
    return this.iso.unproject(sx, sy, 36 * this.zoom, rect.width / Math.max(1, rect.height));
  }

  /** Highlight the footprint under the cursor and remember whether it fits.
   *  Computed once per square: moving the cursor within the same square
   *  recomputes nothing. */
  private previewAt(clientX: number, clientY: number): void {
    if (!this.placing) return;
    const [x, y] = this.groundAt(clientX, clientY);
    const [rw, rh] = rotatedFootprint(this.placing.kind, this.placing.rot);
    const ax = Math.floor(x) - Math.floor((rw - 1) / 2);
    const ay = Math.floor(y) - Math.floor((rh - 1) / 2);
    if (this.previewAnchor && this.previewAnchor[0] === ax && this.previewAnchor[1] === ay) return;
    this.previewAnchor = [ax, ay];
    const [ci, cj] = this.claim();

    const tiles: Array<[number, number]> = [];
    let valid = true;
    for (let j = 0; j < rh; j++) {
      for (let i = 0; i < rw; i++) {
        const gx = ax + i;
        const gy = ay + j;
        tiles.push([gx, gy]);
        if (
          gx < ci || gx >= ci + WORLD_SIZE || gy < cj || gy >= cj + WORLD_SIZE ||
          this.field.isWater(gx, gy)
        ) {
          valid = false;
        }
      }
    }
    // the economy's validator (when attached) decides: it knows about
    // buildings, plazas, roads, boats-on-water and the facing it would pick
    let shown = tiles;
    let aux: Array<[number, number]> = [];
    if (this.placing.preview) {
      const res = this.placing.preview(tiles);
      if (res) {
        valid = res.ok;
        aux = res.aux;
        if (res.tiles) shown = res.tiles;
      }
    }
    this.hover = shown;
    this.hoverValid = valid;
    this.highlight.show(shown, valid, aux);
  }
  /** SkyNerd's resize: dpr-aware framebuffer match, depth recreated on change. */
  private resize(): void {
    const dpr = window.devicePixelRatio || 1;
    const w = Math.max(2, Math.round(this.canvas.clientWidth * dpr));
    const h = Math.max(2, Math.round(this.canvas.clientHeight * dpr));
    if (w === this.fbW && h === this.fbH) return;
    this.fbW = w;
    this.fbH = h;
    this.canvas.width = w;
    this.canvas.height = h;
    this.depthTexture?.destroy();
    this.depthTexture = this.gpu.device.createTexture({
      size: { width: w, height: h },
      format: "depth24plus",
      usage: TEXU.RENDER_ATTACHMENT,
    });
    this.depthView = this.depthTexture.createView();
  }

  get ready(): boolean {
    return !this.lost;
  }

  /** Upload the cuts as FOUR bitmaps the shader composes: the procedural
   *  terrain (water vs land, computed in the shader) plus one
   *  base-elevation bitmap per layer — buildings, roads, boats — baked
   *  once here, whenever the terrain changes. Nothing recomputes per
   *  frame (see terrain-wgsl.ts). */
  setFlats(flats: FlatPatch[], originI = 0, originJ = 0): void {
    this.flats = flats;
    this.field.flats = flats;   // building seating follows the cuts
    const row = 12;             // four tiles per vec4, 48 tiles per row
    const layer = row * WORLD_SIZE;
    const data = new Float32Array((1 + 3 * layer) * 4);
    for (let k = 4; k < data.length; k++) data[k] = 1e6; // no cut
    data[0] = originI;
    data[1] = originJ;
    const base = { building: 1, road: 1 + layer, boat: 1 + 2 * layer };
    for (const f of flats) {
      const off = base[f.layer ?? "building"];
      const x0 = Math.max(0, f.x - originI);
      const y0 = Math.max(0, f.y - originJ);
      const x1 = Math.min(WORLD_SIZE - 1, f.x - originI + f.w - 1);
      const y1 = Math.min(WORLD_SIZE - 1, f.y - originJ + f.d - 1);
      for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) {
          const k = (off + row * y + (x >> 2)) * 4 + (x & 3);
          if (f.z < data[k]) data[k] = f.z;
        }
      }
    }
    this.gpu.queue.writeBuffer(this.flatsUniform.raw, 0, data);
  }

  setBuildings(buildings: BuildingRef[]): void {
    this.buildingRefs = buildings;
    const originI = this.cityOrigin?.i ?? 0;
    const originJ = this.cityOrigin?.j ?? 0;
    const liftAt = (x: number, y: number): number => elevationOf(this.field.heightAt(x, y));
    const { boxData, boxCount, wedgeData, wedgeCount } =
      expandBuildings(buildings, originI, originJ, liftAt);
    this.boxes.setInstances(boxData, boxCount);
    this.wedges.setInstances(wedgeData, wedgeCount);
  }

  /** Adopt the economy's terrain window; a founded city pins the claim. */
  setTerrain(terrain: Terrain, founded: boolean): void {
    this.cityOrigin = founded ? { i: terrain.originI, j: terrain.originJ } : null;
    if (founded) this.ground.setCity(terrain.originI, terrain.originJ, terrain.tiles);
    this.setBuildings(this.buildingRefs);
  }

  beginPlacement(
    kind: BuildingKind,
    rot: number,
    onPlace: Placement["onPlace"],
    preview?: Placement["preview"]
  ): void {
    this.placing = { kind, rot, onPlace, preview };
    this.previewAnchor = null;
    this.hover = null;
    this.highlight.show(null, false);
    this.canvas.classList.add("placing");
  }

  cancelPlacement(): void {
    this.placing = null;
    this.previewAnchor = null;
    this.hover = null;
    this.highlight.show(null, false);
    this.canvas.classList.remove("placing");
  }

  /** Re-focus the camera on the city (or the world origin). */
  centre(): void {
    if (this.cityOrigin) {
      this.iso.centreOn(this.cityOrigin.i + WORLD_SIZE / 2, this.cityOrigin.j + WORLD_SIZE / 2);
    } else {
      this.iso.centre();
    }
  }

  render(nowMs: number): void {
    this.resize();
    if (!this.ready || this.fbW < 4 || this.depthView === null) return;
    const aspect = this.fbW / this.fbH;

    // the iso VP + the Frame record (the sky reads the basis rows and
    // the sun; the tiles read the animation time off camPos.x)
    const viewProj = this.iso.adopt(36 * this.zoom, aspect);
    const axes = this.iso.axes;
    this.record.viewProj = viewProj;
    this.record.setCamPos([nowMs / 1000, this.zoom, aspect], 0);
    this.record.setRight(axes.right, this.fbW * 0.8);
    this.record.setUp(axes.up, this.fbW);
    this.record.setFwd(axes.fwd, this.fbH);
    const [claimI, claimJ] = this.claim();
    // params.xw: the ground mesh's integer window origin (the mesh lattice
    // snaps to whole tiles so the field never slides); params.yz: the claim
    // window's global origin (see ground-clump)
    const viewX = Math.round(this.iso.focus[0]) - GROUND_RADIUS;
    const viewY = Math.round(this.iso.focus[1]) - GROUND_RADIUS;
    this.record.setParams(viewX, claimI, claimJ, viewY);
    this.record.setSunDir(this.mood.sunDir);
    this.record.setFeatures([
      DEFAULT_FEATURES.haze ? 1 : 0,
      DEFAULT_FEATURES.relief ? 1 : 0,
      DEFAULT_FEATURES.sunShadows ? 1 : 0,
      DEFAULT_FEATURES.waterReflections ? 1 : 0,
    ]);
    this.record.setZenith(this.mood.zenith, this.mood.discSize);
    this.record.setFog(this.mood.fog, this.mood.brightness);
    this.record.setSunTint(this.mood.disc, this.mood.ambient);
    this.record.setExtras(0, 1.0, 0);
    this.record.setGrade([255, 255, 255], GROUND_GRADE);
    this.gpu.queue.writeBuffer(this.frameUniform.raw, 0, this.record.data);

    const encoder = this.gpu.device.createCommandEncoder();
    this.scene.generate(this.queue, encoder);
    const pass = encoder.beginRenderPass({
      colorAttachments: [{
        view: this.context.getCurrentTexture().createView(),
        clearValue: { r: 0.72, g: 0.78, b: 0.84, a: 1.0 },
        loadOp: "clear",
        storeOp: "store",
      }],
      depthStencilAttachment: {
        view: this.depthView,
        depthClearValue: 1.0,
        depthLoadOp: "clear",
        depthStoreOp: "store",
      },
    });
    this.scene.draw(pass);
    pass.end();
    this.gpu.queue.submit([encoder.finish()]);
  }

  destroy(): void {
    this.canvas.removeEventListener("wheel", this.onWheel);
    this.canvas.removeEventListener("pointerdown", this.onPointerDown);
    this.canvas.removeEventListener("pointermove", this.onPointerMove);
    this.canvas.removeEventListener("pointerup", this.onPointerEnd);
    this.canvas.removeEventListener("pointercancel", this.onPointerEnd);
    this.canvas.removeEventListener("pointerleave", this.onPointerLeave);
    this.depthTexture?.destroy();
    this.gpu.device.destroy();
  }
}

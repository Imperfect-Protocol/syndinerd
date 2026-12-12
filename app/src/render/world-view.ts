/**
 * WorldView — syndinerd's conductor, built on the imperfect-graphics
 * pipeline (the GpuWorldRenderer frame flow with IsoCamera): one frame
 * = resize → iso VP into the Frame record → clump kernels (none) →
 * one render pass: sky, tiles + green grid, building boxes.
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
import { TileClump } from "./tile-clump";
import { BoxClump } from "./box-clump";
import { WedgeClump } from "./wedge-clump";
import { expandBuildings, type BuildingRef } from "./templates";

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

export class WorldView {
  private readonly queue = new KernelQueue();
  private readonly record = new FrameRecord();
  private readonly iso = new IsoCamera();
  private readonly scene = new Scene();
  private readonly frameUniform: GpuBuffer;
  private readonly tiles: TileClump;
  private readonly boxes: BoxClump;
  private readonly wedges: WedgeClump;
  private depthTexture: WgpuTexture | null = null;
  private depthView: WgpuTextureView | null = null;
  private fbW = 0;
  private fbH = 0;
  private lost = false;
  private zoom = 1.0;
  private mood: SkyMood = SKY_MOODS[DEFAULT_TIME_OF_DAY];
  private dragPointer: number | null = null;
  private dragX = 0;
  private dragY = 0;

  private constructor(
    private readonly gpu: GpuDeviceT,
    private readonly canvas: HTMLCanvasElement,
    private readonly context: WgpuCanvasContext,
    private readonly format: string,
    terrain: Terrain,
    group0: WgpuBindGroup,
    group0Layout: WgpuBindGroupLayout,
    frameUniform: GpuBuffer
  ) {
    this.frameUniform = frameUniform;
    void this.gpu.device.lost.then(() => {
      this.lost = true;
    });
    canvas.addEventListener("wheel", this.onWheel, { passive: false });
    canvas.addEventListener("pointerdown", this.onPointerDown);
    canvas.addEventListener("pointermove", this.onPointerMove);
    canvas.addEventListener("pointerup", this.onPointerEnd);
    canvas.addEventListener("pointercancel", this.onPointerEnd);
    this.scene.setLights([Light.sun()]);
    this.scene.addClump(new SkyClump(gpu, format, group0, group0Layout));
    this.tiles = new TileClump(gpu, format, group0, group0Layout, terrain);
    this.scene.addClump(this.tiles);
    this.boxes = new BoxClump(gpu, format, group0, group0Layout);
    this.scene.addClump(this.boxes);
    this.wedges = new WedgeClump(gpu, format, group0, group0Layout);
    this.scene.addClump(this.wedges);
  }

  /** Acquire everything, or return a reason string. Never throws. */
  static async create(canvas: HTMLCanvasElement, terrain: Terrain): Promise<WorldView | string> {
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
    const biomeTexture = dev.createTexture({
      size: { width: 1, height: 1 }, format: "r8uint",
      usage: TEXU.TEXTURE_BINDING | TEXU.COPY_DST,
    });
    WorldView.upload(gpu, biomeTexture, new Uint8Array([0]), 256, 1, 1);
    const noiseTexture = dev.createTexture({
      size: { width: 256, height: 256 }, format: "rgba8unorm",
      usage: TEXU.TEXTURE_BINDING | TEXU.COPY_DST,
    });
    WorldView.upload(gpu, noiseTexture, WorldView.noiseData(), 256 * 4, 256, 256);

    const group0Layout = dev.createBindGroupLayout({
      entries: [
        { binding: 0, visibility: allStages, buffer: { type: "uniform" } },
        { binding: 1, visibility: allStages, texture: { sampleType: "unfilterable-float" } },
        { binding: 2, visibility: allStages, texture: { sampleType: "uint" } },
        { binding: 3, visibility: STAGE.FRAGMENT, texture: { sampleType: "float" } },
        { binding: 4, visibility: STAGE.FRAGMENT, sampler: { type: "filtering" } },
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
      ],
    });

    return new WorldView(gpu, canvas, context, format, terrain, group0, group0Layout, frameUniform);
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
    this.zoom = Math.min(3.0, Math.max(0.55, this.zoom * Math.exp(event.deltaY * 0.0012)));
  };

  private onPointerDown = (event: PointerEvent): void => {
    if (event.button !== 0) return;
    this.dragPointer = event.pointerId;
    this.dragX = event.clientX;
    this.dragY = event.clientY;
    // Capture keeps the drag alive outside the canvas; if the pointer is
    // already gone, the drag still tracks while it stays over the canvas.
    try {
      this.canvas.setPointerCapture(event.pointerId);
    } catch {
      // no active pointer to capture
    }
    this.canvas.classList.add("dragging");  };

  private onPointerMove = (event: PointerEvent): void => {
    if (event.pointerId !== this.dragPointer) return;
    const dx = event.clientX - this.dragX;
    const dy = event.clientY - this.dragY;
    this.dragX = event.clientX;
    this.dragY = event.clientY;
    // The world follows the cursor, so the focus moves the other way.
    // Ortho: one CSS pixel is 2·halfExtent / width metres on both axes.
    const worldPerPx = (2 * 36 * this.zoom) / Math.max(1, this.canvas.clientWidth);
    this.iso.pan(-dx * worldPerPx, dy * worldPerPx);
  };

  private onPointerEnd = (event: PointerEvent): void => {
    if (event.pointerId !== this.dragPointer) return;
    this.dragPointer = null;
    this.canvas.classList.remove("dragging");
  };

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

  setBuildings(buildings: BuildingRef[]): void {
    const { boxData, boxCount, wedgeData, wedgeCount } = expandBuildings(buildings);
    this.boxes.setInstances(boxData, boxCount);
    this.wedges.setInstances(wedgeData, wedgeCount);
  }

  updateTiles(tiles: Uint8Array): void {
    this.tiles.setTiles(tiles);
  }

  /** Re-focus the camera on the world origin. */
  centre(): void {
    this.iso.centre();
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
    this.record.setParams(100, 0, 0, 0);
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
    this.depthTexture?.destroy();
    this.gpu.device.destroy();
  }
}


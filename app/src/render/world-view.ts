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
  BUF, DEFAULT_TIME_OF_DAY, FrameRecord, frustumPlanes, GpuBuffer,
  GpuDevice, GROUND_GRADE, hash01v, IsoCamera, KernelQueue, Light,
  Scene, SkyClump, SKY_MOODS, STAGE, TEXU,
} from "imperfect-graphics";
import type {
  GpuDevice as GpuDeviceT, SkyMood, WgpuCanvasContext, WgpuTexture,
  WgpuTextureView, WgpuBindGroup, WgpuBindGroupLayout,
} from "imperfect-graphics";
import type { Terrain } from "@/lib/world/terrain";
import { TerrainField, WORLD_SIZE, elevationOf, type FlatPatch } from "@/lib/world/terrain";
import { GroundClump } from "./clumps/ground-clump";
import { HighlightClump } from "./clumps/highlight-clump";
import { BoxClump } from "./clumps/box-clump";
import { WedgeClump } from "./clumps/wedge-clump";
import { expandBuildings, type BuildingRef } from "./templates";
import { CAMERA_CONE_RADIANS, HALF_EXTENT, ViewModel } from "./view-model";
import { rotatedFootprint, templateHeight } from "@/buildings/registry";
import type { BuildingKind } from "@/buildings/spec";
import { MaterialResources } from "./materials";
import { LightMapController } from "./lightmap";
import { GlarePass } from "./glare-pass";
import { BloomPass } from "./bloom-pass";
import { PresentPass } from "./present-pass";
import { ShadowMap } from "./shadow-map";
import {
  ANIMATION_RATES, DEFAULT_RENDER_CONFIG, type RenderConfig,
} from "./render-config";

/** Debug map name -> index carried in frame.extras.w by the /show command.
 *  Any other name is encoded as 100 + hash(name) % 9000 so the shader can
 *  give it its own generated colour. */
export const DEBUG_MAPS: Record<string, number> = {
  composite: 0,
  indexmap: 1,
  watermap: 2,
  buildingsmap: 3,
  roadsmap: 4,
  heightmap: 5,
  serverheightmap: 6,
  clientheightmap: 7,
  lightmap: 8,
  radiosity: 9,
};

export function debugIndexFor(name: string): number {
  const key = name.trim().toLowerCase();
  const known = DEBUG_MAPS[key];
  if (known !== undefined) return known;
  let h = 0;
  for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) >>> 0;
  return 100 + (h % 9000);
}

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
  private readonly sky: SkyClump;
  private field: TerrainField;
  /** Building cuts — clamped into field.heightAt and uploaded to the GPU. */
  private flats: FlatPatch[] = [];
  private readonly ground: GroundClump;
  private readonly boxes: BoxClump;
  private readonly wedges: WedgeClump;
  private readonly highlight: HighlightClump;
  private readonly group0: WgpuBindGroup;
  private readonly materials: MaterialResources;
  private readonly lightMaps: LightMapController;
  private readonly glare: GlarePass;
  private readonly bloom: BloomPass;
  private readonly present: PresentPass;
  private readonly shadowMap: ShadowMap;
  private renderDirty = true;
  private overlayDirty = false;
  private terrainOrigin = { i: 0, j: 0 };
  private depthTexture: WgpuTexture | null = null;
  private depthView: WgpuTextureView | null = null;
  private featureTexture: WgpuTexture | null = null;
  private featureView: WgpuTextureView | null = null;
  private sceneTexture: WgpuTexture | null = null;
  private sceneView: WgpuTextureView | null = null;
  private fbW = 0;
  private fbH = 0;
  private lost = false;
  /** Camera + claim-window policy (zoom, pan, claim origin). */
  private readonly view = new ViewModel();
  private mood: SkyMood = SKY_MOODS[DEFAULT_TIME_OF_DAY];
  private cityOrigin: { i: number; j: number } | null = null;
  private buildingRefs: BuildingRef[] = [];
  private placing: Placement | null = null;
  /** Hover balloon: called on every pointer move when no placement is
   *  active, with the object id under the cursor resolved from the index
   *  data (0 = no object). Set by CityView, which positions its balloon. */
  onInspect: ((objectId: number, clientX: number, clientY: number) => void) | null = null;
  private hover: Array<[number, number]> | null = null;
  private hoverValid = false;
  /** /show <map> debug overlay: "composite" (normal) or one of the named
   *  debug maps. Reflected into frame.extras.w so the ground shader can
   *  read it. */
  private debugMap = "composite";
  /** Anchor tile of the last computed preview — the placement preview is
   *  computed once per square and only recomputed when the cursor moves
   *  onto a different square. */
  /** Compile-time pipeline configuration; toggles rebuild pipeline variants. */
  private config: RenderConfig = { ...DEFAULT_RENDER_CONFIG };
  private kernelEnabled = true;
  private kernelSizeRaw: 1 | 3 | 5 = 3;
  private lightResEnabled = true;
  private lightResDivisorRaw: 1 | 2 | 4 = 2;
  private animationEnabled = true;
  private animationRateRaw = 25;
  private animationTick = 0;
  /** Shadow strength 0..100: ambient runs 50% at 0 down to 0% at 100. */
  private shadow = 76;
  /** Radiosity power 10..80 percent. */
  private lightPower = 64;
  /** Absolute rendered-frame counter, wrapping at 2^32. */
  private frameCount = 0;
  private lastFpsFrames = 0;
  private lastFpsMs = 0;
  private fps = 0;
  private readonly fpsTimer: ReturnType<typeof setInterval>;

  private previewAnchor: [number, number] | null = null;
  private dragPointer: number | null = null;
  private dragX = 0;
  private dragY = 0;
  private dragMoved = false;
  /** Ctrl/Cmd-drag orbits the camera instead of panning. */
  private dragRotate = false;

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
    flatsUniform: GpuBuffer,
    materials: MaterialResources,
    private readonly serverHeightsTex: WgpuTexture,
    private readonly biomeTex: WgpuTexture
  ) {
    this.frameUniform = frameUniform;
    this.flatsUniform = flatsUniform;
    this.group0 = group0;
    this.materials = materials;
    this.materials.setAmbientFloor((100 - this.shadow) / 200);
    this.materials.setRadiosityPower(this.lightPower / 100);
    void this.gpu.device.lost.then(() => {
      this.lost = true;
    });
    canvas.addEventListener("wheel", this.onWheel, { passive: false });
    canvas.addEventListener("pointerdown", this.onPointerDown);
    canvas.addEventListener("pointermove", this.onPointerMove);
    canvas.addEventListener("pointerup", this.onPointerEnd);
    canvas.addEventListener("pointercancel", this.onPointerEnd);
    canvas.addEventListener("pointerleave", this.onPointerLeave);
    canvas.addEventListener("contextmenu", this.onContextMenu);
    this.scene.setLights([Light.sun()]);
    this.sky = new SkyClump(gpu, format, group0, group0Layout);
    this.scene.addClump(this.sky);
    this.field = new TerrainField(terrain.seed);
    this.lightMaps = new LightMapController(gpu);
    this.glare = new GlarePass(gpu, format);
    this.bloom = new BloomPass(gpu, format);
    this.present = new PresentPass(gpu, format);
    this.config = {
      ...DEFAULT_RENDER_CONFIG,
      textures: materials.texturesAvailable,
      kernelSize: this.kernelEnabled ? this.kernelSizeRaw : 1,
      resolutionDivisor: this.lightResEnabled ? this.lightResDivisorRaw : 1,
    };
    this.ground = new GroundClump(gpu, format, group0, group0Layout, materials, undefined, this.config);
    this.scene.addClump(this.ground);
    this.boxes = new BoxClump(gpu, format, group0, group0Layout, materials, this.config);
    this.scene.addClump(this.boxes);
    this.wedges = new WedgeClump(gpu, format, group0, group0Layout, materials, this.config);
    this.scene.addClump(this.wedges);
    this.highlight = new HighlightClump(gpu, format, group0, group0Layout, this.config.relief);
    this.scene.addClump(this.highlight);
    this.glare.setKernel(this.config.kernelSize);
    this.glare.setResolutionDivisor(this.config.resolutionDivisor);
    this.lightMaps.setResolutionDivisor(this.config.resolutionDivisor);
    this.shadowMap = new ShadowMap(gpu, group0, frameUniform);
    this.lastFpsMs = performance.now();
    this.fpsTimer = setInterval(() => {
      const now = performance.now();
      const frames = (this.frameCount - this.lastFpsFrames) >>> 0;
      const elapsed = (now - this.lastFpsMs) / 1000;
      this.fps = elapsed > 0 ? frames / elapsed : 0;
      this.lastFpsFrames = this.frameCount;
      this.lastFpsMs = now;
    }, 3000);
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

    // binding 6 — the patch heights texture (r32float 49×49 per vertex),
    // uploaded by setPatchHeights for the /show serverheightmap and
    // /show clientheightmap debug maps
    const serverHeightsTexture = dev.createTexture({
      size: { width: WORLD_SIZE + 1, height: WORLD_SIZE + 1 }, format: "r32float",
      usage: TEXU.TEXTURE_BINDING | TEXU.COPY_DST,
    });

    const flatsUniform = GpuBuffer.create(gpu, (1 + 3 * 12 * WORLD_SIZE) * 16, BUF.UNIFORM | BUF.COPY_DST);

    const group0Layout = dev.createBindGroupLayout({
      entries: [
        { binding: 0, visibility: allStages, buffer: { type: "uniform" } },
        { binding: 1, visibility: allStages, texture: { sampleType: "unfilterable-float" } },
        { binding: 2, visibility: allStages, texture: { sampleType: "uint" } },
        { binding: 3, visibility: STAGE.FRAGMENT, texture: { sampleType: "float" } },
        { binding: 4, visibility: STAGE.FRAGMENT, sampler: { type: "filtering" } },
        { binding: 5, visibility: STAGE.VERTEX | STAGE.FRAGMENT, buffer: { type: "uniform" } },
        { binding: 6, visibility: STAGE.FRAGMENT, texture: { sampleType: "unfilterable-float" } },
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
        { binding: 6, resource: serverHeightsTexture.createView() },
      ],
    });

    const materials = await MaterialResources.create(gpu);

    return new WorldView(gpu, canvas, context, format,
      terrain, founded, group0, group0Layout, frameUniform, flatsUniform,
      materials, serverHeightsTexture, biomeTexture);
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

  private requestRender(): void {
    this.renderDirty = true;
  }

  private requestOverlay(): void {
    this.overlayDirty = true;
  }

  private onWheel = (event: WheelEvent): void => {
    event.preventDefault();
    this.view.zoomBy(event.deltaY);
    this.requestRender();
  };

  private onContextMenu = (event: MouseEvent): void => {
    if (event.ctrlKey || event.metaKey) event.preventDefault();
  };

  private onPointerDown = (event: PointerEvent): void => {
    const orbit = event.ctrlKey || event.metaKey;
    if (event.button !== 0 && !orbit) return;
    this.dragPointer = event.pointerId;
    this.dragX = event.clientX;
    this.dragY = event.clientY;
    this.dragMoved = false;
    this.dragRotate = orbit;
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
        else this.onInspect?.(0, -1, -1); // dragging: hide the balloon
        this.canvas.classList.remove("hover-object");
      }
      this.dragX = event.clientX;
      this.dragY = event.clientY;
      if (!this.dragMoved) return;
      if (this.dragRotate || event.ctrlKey || event.metaKey) {
        this.view.rotateBy(dx);
        this.view.tiltBy(dy);
      } else {
        // The world follows the cursor, so the focus moves the other way.
        const [panX, panY] = this.view.panDelta(dx, dy, this.canvas.clientWidth);
        this.iso.pan(panX, panY);
      }
      this.requestRender();
      return;
    }
    if (this.placing) this.previewAt(event.clientX, event.clientY);
    else if (this.onInspect && !this.dragMoved) {
      // hover picking checks the index map: the object id under the cursor
      const objectId = this.pickObject(event.clientX, event.clientY);
      this.canvas.classList.toggle("hover-object", objectId > 0);
      this.onInspect(objectId, event.clientX, event.clientY);
    }
  };

  private onPointerEnd = (event: PointerEvent): void => {
    if (event.pointerId !== this.dragPointer) return;
    this.dragPointer = null;
    this.canvas.classList.remove("dragging");
    if (this.placing && !this.dragMoved && !this.dragRotate && this.hover && this.hoverValid) {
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
      this.requestOverlay();
      onPlace(anchor[0], anchor[1], ci, cj);
    }
    // The drag is over: hover picking may resume on the next move.
    this.dragMoved = false;
    this.dragRotate = false;
  };

  private onPointerLeave = (): void => {
    if (this.placing) {
      this.hover = null;
      this.previewAnchor = null;
      this.highlight.show(null, false);
      this.requestOverlay();
    }
    this.canvas.classList.remove("hover-object");
    this.onInspect?.(0, -1, -1);
  };

  /** The claim window's global origin: the view centre while unclaimed,
   *  then the city plot once founded (the view model's policy). */
  private claim(): [number, number] {
    return this.view.claimOrigin(this.iso.focus, this.cityOrigin);
  }

  /** Ground point under a CSS pixel, in world tile space. */
  private groundAt(clientX: number, clientY: number): [number, number] {
    const rect = this.canvas.getBoundingClientRect();
    const sx = ((clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
    const sy = 1 - ((clientY - rect.top) / Math.max(1, rect.height)) * 2;
    return this.iso.unproject(sx, sy, HALF_EXTENT * this.view.zoom, rect.width / Math.max(1, rect.height));
  }

  /** The object id under a CSS pixel, checked against the index map: the
   *  same per-building footprints `/show indexmap` colours, extruded by
   *  each building's height (seated on its ground lift, like the meshes),
   *  ray-tested with the orthographic view ray. Roofs and walls count, not
   *  just footprint ground. 0 when no object is under the cursor. */
  private pickObject(clientX: number, clientY: number): number {
    if (this.buildingRefs.length === 0) return 0;
    const [gx, gy] = this.groundAt(clientX, clientY);
    const eye = this.iso.position;
    const rx = gx - eye[0];
    const ry = gy - eye[1];
    const rz = -eye[2];
    const rl = Math.hypot(rx, ry, rz);
    if (rl < 1e-6) return 0;
    const dx = rx / rl;
    const dy = ry / rl;
    const dz = rz / rl;
    const originI = this.cityOrigin?.i ?? 0;
    const originJ = this.cityOrigin?.j ?? 0;
    const axis = (o: number, d: number, lo: number, hi: number): [number, number] | null => {
      if (Math.abs(d) < 1e-9) return o >= lo && o <= hi ? [-Infinity, Infinity] : null;
      const a = (lo - o) / d;
      const c = (hi - o) / d;
      return a < c ? [a, c] : [c, a];
    };
    let bestId = 0;
    let bestT = Infinity;
    for (const b of this.buildingRefs) {
      const id = b.id ?? 0;
      if (id < 1) continue;
      const kind = b.kind as BuildingKind;
      const [rw, rh] = rotatedFootprint(kind, b.rot);
      const x0 = originI + b.i;
      const y0 = originJ + b.j;
      // seat on the highest ground under the footprint, as expandBuildings does
      let lift = 0;
      for (let k = 0; k <= 2; k++) {
        for (let m = 0; m <= 2; m++) {
          lift = Math.max(lift, elevationOf(this.field.heightAt(x0 + (rw * k) / 2, y0 + (rh * m) / 2)));
        }
      }
      const full = templateHeight(kind);
      const height = b.complete === false
        ? 0.25 + 0.55 * Math.max(0, Math.min(1, b.progress ?? 0))
        : full;
      const ixv = axis(eye[0], dx, x0, x0 + rw);
      if (!ixv) continue;
      const iyv = axis(eye[1], dy, y0, y0 + rh);
      if (!iyv) continue;
      const izv = axis(eye[2], dz, lift, lift + height);
      if (!izv) continue;
      const lo = Math.max(ixv[0], iyv[0], izv[0], 0);
      const hi = Math.min(ixv[1], iyv[1], izv[1]);
      if (lo <= hi && lo < bestT) {
        bestT = lo;
        bestId = id;
      }
    }
    return bestId;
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
    this.requestOverlay();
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
    this.featureTexture?.destroy();
    this.featureTexture = this.gpu.device.createTexture({
      size: { width: w, height: h },
      format: "rgba8unorm",
      usage: TEXU.RENDER_ATTACHMENT | TEXU.TEXTURE_BINDING,
    });
    this.featureView = this.featureTexture.createView();
    this.materials.setFeatureScreen(this.featureView);
    this.sceneTexture?.destroy();
    this.sceneTexture = this.gpu.device.createTexture({
      size: { width: w, height: h },
      format: this.format,
      usage: TEXU.RENDER_ATTACHMENT | TEXU.TEXTURE_BINDING,
    });
    this.sceneView = this.sceneTexture.createView();
    this.glare.resize(w, h);
    this.bloom.resize(w, h, this.sceneView);
    this.requestRender();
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
    this.requestLightMapBake();
    this.requestRender();
  }

  /** Rebuild pipeline variants for the current configuration. */
  private applyConfig(): void {
    const prevRelief = this.config.relief;
    const animationRate = this.animationEnabled && this.animationRateRaw > 0
      ? this.animationRateRaw
      : 0;
    this.animationTick = 0;
    this.config = {
      ...this.config,
      kernelSize: this.kernelEnabled ? this.kernelSizeRaw : 1,
      resolutionDivisor: this.lightResEnabled ? this.lightResDivisorRaw : 1,
      animation: animationRate > 0,
      animationRate,
    };
    this.ground.setConfig(this.config);
    this.boxes.setConfig(this.config);
    this.wedges.setConfig(this.config);
    this.highlight.setRelief(this.config.relief);
    this.glare.setKernel(this.config.kernelSize);
    this.glare.setResolutionDivisor(this.config.resolutionDivisor);
    this.lightMaps.setResolutionDivisor(this.config.resolutionDivisor);
    if (prevRelief !== this.config.relief) {
      this.setBuildings(this.buildingRefs);
    }
    this.requestRender();
  }

  /** Toggle a rendering feature by name (aliases accepted). Returns the
   *  God's reply line. Rebuilds the affected pipeline variants. */
  setFeature(nameRaw: string, on: boolean): string {
    const name = nameRaw.trim().toLowerCase();
    const table: Array<{ keys: string[]; label: string; apply: (v: boolean) => void }> = [
      { keys: ["relief mapping", "relief", "hill shading"], label: "relief mapping", apply: (v) => { this.config.relief = v; this.applyConfig(); } },
      { keys: ["haze", "fog"], label: "haze", apply: (v) => { this.config.haze = v; this.applyConfig(); } },
      { keys: ["glare"], label: "glare", apply: (v) => { this.config.glare = v; this.applyConfig(); } },
      { keys: ["bloom", "bloom filter", "bloomfilter"], label: "bloom filter", apply: (v) => { this.config.bloom = v; this.applyConfig(); } },
      { keys: ["animation", "animate"], label: "animation", apply: (v) => { this.animationEnabled = v; this.applyConfig(); } },
      { keys: ["lightmap", "lightmaps", "light map", "light maps", "light"], label: "lightmap", apply: (v) => { this.config.lightmap = v; this.applyConfig(); } },
      { keys: ["radiosity", "bounce"], label: "radiosity", apply: (v) => { this.config.radiosity = v; this.applyConfig(); } },
      { keys: ["textures", "texture"], label: "textures", apply: (v) => { this.config.textures = v; this.applyConfig(); } },
      { keys: ["feature map", "featuremap", "features"], label: "feature map", apply: (v) => { this.config.featureMap = v; this.applyConfig(); } },
      { keys: ["color grid", "colorgrid", "grid color", "grid"], label: "color grid", apply: (v) => { this.config.colorGrid = v; this.applyConfig(); } },
      { keys: ["smooth grid", "smoothgrid", "grid smooth"], label: "smooth grid", apply: (v) => { this.config.smoothGrid = v; this.applyConfig(); } },
      { keys: ["relief map", "reliefmap", "height map", "heightmap"], label: "relief map", apply: (v) => {
        if (v) this.setDebugMap("heightmap");
        else if (this.debugMap === "heightmap") this.setDebugMap("composite");
      } },
    ];
    const hit = table.find((t) => t.keys.includes(name));
    if (!hit) {
      return `No feature called "${nameRaw.trim()}". Say \`/show caps\` for the list.`;
    }
    hit.apply(on);
    return `${on ? "Enabled" : "Disabled"} **${hit.label}**. Say \`/show caps\` for the full list.`;
  }

  /** The graphics-effect checkboxes for the settings panel. */
  featureStates(): Array<{ key: string; label: string; on: boolean }> {
    const c = this.config;
    return [
      { key: "lightmap", label: "Light map", on: c.lightmap },
      { key: "radiosity", label: "Radiosity", on: c.radiosity },
      { key: "textures", label: "PBR textures", on: c.textures },
      { key: "featureMap", label: "Feature Map", on: c.featureMap },
      { key: "haze", label: "Haze", on: c.haze },
      { key: "relief", label: "Relief mapping", on: c.relief },
      { key: "glare", label: "Specular glare", on: c.glare },
      { key: "bloom", label: "Bloom Filter", on: c.bloom },
      { key: "colorGrid", label: "Color Grid", on: c.colorGrid },
      { key: "smoothGrid", label: "Smooth Grid", on: c.smoothGrid },
    ];
  }

  graphicsSettings(): {
    features: Array<{ key: string; label: string; on: boolean }>;
    kernelEnabled: boolean;
    kernelSize: 1 | 3 | 5;
    lightResEnabled: boolean;
    lightResDivisor: 1 | 2 | 4;
    animationEnabled: boolean;
    animationRate: number;
    shadow: number;
    light: number;
    fps: number;
  } {
    return {
      features: this.featureStates(),
      kernelEnabled: this.kernelEnabled,
      kernelSize: this.kernelSizeRaw,
      lightResEnabled: this.lightResEnabled,
      lightResDivisor: this.lightResDivisorRaw,
      animationEnabled: this.animationEnabled,
      animationRate: this.animationRateRaw,
      shadow: this.shadow,
      light: this.lightPower,
      fps: this.fps,
    };
  }

  setShadow(shadow: number): void {
    const next = Math.max(0, Math.min(100, Math.round(shadow)));
    if (next === this.shadow) return;
    this.shadow = next;
    this.materials.setAmbientFloor((100 - next) / 200);
    this.requestRender();
  }

  setLightPower(percent: number): void {
    const next = Math.max(10, Math.min(80, Math.round(percent)));
    if (next === this.lightPower) return;
    this.lightPower = next;
    this.materials.setRadiosityPower(next / 100);
    this.requestRender();
  }

  setKernelSmoothing(enabled: boolean, size: 1 | 3 | 5): void {
    if (this.kernelEnabled === enabled && this.kernelSizeRaw === size) return;
    this.kernelEnabled = enabled;
    this.kernelSizeRaw = size;
    this.applyConfig();
  }

  setLightResolution(enabled: boolean, divisor: 1 | 2 | 4): void {
    if (this.lightResEnabled === enabled && this.lightResDivisorRaw === divisor) return;
    this.lightResEnabled = enabled;
    this.lightResDivisorRaw = divisor;
    this.applyConfig();
  }

  setAnimation(enabled: boolean, rate: number): void {
    const next = ANIMATION_RATES.includes(rate) ? rate : 100;
    if (this.animationEnabled === enabled && this.animationRateRaw === next) return;
    this.animationEnabled = enabled;
    this.animationRateRaw = next;
    this.applyConfig();
  }

  /** The feature toggles, one line each — /show caps. */
  featureCaps(): string {
    const c = this.config;
    return [
      `relief mapping: ${c.relief ? "**on**" : "off"}`,
      `haze: ${c.haze ? "**on**" : "off"}`,
      `glare: ${c.glare ? "**on**" : "off"}`,
      `bloom filter: ${c.bloom ? "**on**" : "off"}`,
      `lightmap: ${c.lightmap ? "**on**" : "off"}`,
      `radiosity: ${c.radiosity ? "**on**" : "off"}`,
      `textures: ${c.textures ? "**on**" : "off"}`,
      `feature map: ${c.featureMap ? "**on**" : "off"}`,
      `animation: ${c.animation ? `**on** (${c.animationRate}%)` : "off"}`,
      `color grid: ${c.colorGrid ? "**on**" : "off"}`,
      `smooth grid: ${c.smoothGrid ? "**on**" : "off"}`,
      `relief map: ${this.debugMap === "heightmap" ? "**on**" : "off"}`,
    ].join(" · ");
  }

  /** Upload a 49×49 per-vertex patch heightmap into the debug-map texture
   *  — the ONE shared procedural law's output (patchHeights), whether it
   *  came from the server's download (/show serverheightmap) or the
   *  client's own game state (/show clientheightmap). Both maps render
   *  this same texture the same way. */
  setPatchHeights(heights: ArrayLike<number>): void {
    const n = WORLD_SIZE + 1; // 49 vertices per side
    // r32float rows must be 256-byte aligned: 49 floats (196 bytes) per
    // row padded into 256-byte strides
    const rowBytes = 256;
    const floatsPerRow = rowBytes / 4;
    const padded = new Float32Array(floatsPerRow * n);
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        padded[y * floatsPerRow + x] = heights[y * n + x] ?? 0;
      }
    }
    const tex = this.serverHeightsTex;
    WorldView.upload(this.gpu, tex, padded, rowBytes, n, n);
    this.requestRender();
  }

  setBuildings(buildings: BuildingRef[]): void {
    this.buildingRefs = buildings;
    const originI = this.cityOrigin?.i ?? 0;
    const originJ = this.cityOrigin?.j ?? 0;
    // relief off flattens the world to the sea plane — the buildings go
    // flat with it, or they would float over a chart
    const liftAt = (x: number, y: number): number =>
      this.config.relief ? elevationOf(this.field.heightAt(x, y)) : 0;
    const { boxData, boxCount, wedgeData, wedgeCount } =
      expandBuildings(buildings, originI, originJ, liftAt);
    this.boxes.setInstances(boxData, boxCount);
    this.wedges.setInstances(wedgeData, wedgeCount);
    this.ground.setObjects(buildings, originI, originJ);
    this.shadowMap.markDirty();
    this.requestLightMapBake();
    this.requestRender();
  }

  /** Adopt the economy's terrain window; a founded city pins the claim.
   *  A CHANGED SEED re-seeds the GPU world too: the canvas mounts before
   *  the backend's state arrives (the mirror starts with a random seed),
   *  so the biome texel and the CPU field must follow the real seed the
   *  moment it is known — or the GPU renders a different planet. */
  setTerrain(terrain: Terrain, founded: boolean): void {
    this.terrainOrigin = { i: terrain.originI, j: terrain.originJ };
    if (terrain.seed !== this.field.seed) {
      WorldView.upload(this.gpu, this.biomeTex, new Uint32Array([terrain.seed >>> 0]), 256, 1, 1);
      const flats = this.field.flats;
      this.field = new TerrainField(terrain.seed);
      this.field.flats = flats;
    }
    this.cityOrigin = founded ? { i: terrain.originI, j: terrain.originJ } : null;
    if (founded) this.ground.setCity(terrain.originI, terrain.originJ, terrain.tiles);
    this.setBuildings(this.buildingRefs);
  }

  /** Queue an on-demand lightmap bake (coalesced; runs at next render). */
  private requestLightMapBake(): void {
    const origin = this.cityOrigin ?? this.terrainOrigin;
    this.materials.setPlot(origin.i, origin.j, WORLD_SIZE);
    this.lightMaps.request({
      field: this.field,
      originI: origin.i,
      originJ: origin.j,
      buildings: this.buildingRefs,
      sunDir: this.mood.sunDir,
    });
    this.requestRender();
  }

  /** Change the sun direction (also re-bakes the light maps on demand). */
  setSunDirection(dir: readonly [number, number, number]): void {
    const len = Math.hypot(dir[0], dir[1], dir[2]) || 1;
    this.mood = {
      ...this.mood,
      sunDir: [dir[0] / len, dir[1] / len, dir[2] / len],
    };
    this.shadowMap.markDirty();
    this.requestLightMapBake();
    this.requestRender();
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
    this.canvas.classList.remove("hover-object");
    this.canvas.classList.add("placing");
    this.requestOverlay();
  }

  cancelPlacement(): void {
    this.placing = null;
    this.previewAnchor = null;
    this.hover = null;
    this.highlight.show(null, false);
    this.canvas.classList.remove("placing");
    this.requestOverlay();
  }

  isPlacing(): boolean {
    return this.placing !== null;
  }

  /** Switch the ground shader to a debug map: "composite" (normal), any
   *  key of DEBUG_MAPS, or any other name (generated colour in the shader).
   *  In a debug mode only the ground map is drawn — sky, buildings, the
   *  city/grid overlays and the placement highlight are hidden. */
  setDebugMap(name: string): void {
    this.debugMap = name.trim().toLowerCase();
    const debug = debugIndexFor(this.debugMap) !== 0;
    this.sky.visible = !debug;
    this.boxes.visible = !debug;
    this.wedges.visible = !debug;
    this.highlight.visible = !debug;
    this.ground.overlaysVisible = !debug;
    this.ground.setDebugIndex(debugIndexFor(this.debugMap));
    this.requestRender();
  }

  getDebugMap(): string {
    return this.debugMap;
  }

  /** The claim window's global origin: the view centre while unclaimed,
   *  then the city plot once founded. */
  claimOrigin(): [number, number] {
    return this.claim();
  }

  /** Re-focus the camera on the city (or the world origin). */
  centre(): void {
    const target = this.view.centreTarget(this.cityOrigin);
    if (target) this.iso.centreOn(target[0], target[1]);
    else this.iso.centre();
    this.requestRender();
  }

  /** Move camera focus to a world tile coord. */
  goto(x: number, y: number): void {
    this.iso.centreOn(x, y);
    this.requestRender();
  }

  /** Project a world tile position to client screen pixels (for DOM
   *  placement cost balloons). */
  projectTile(x: number, y: number): [number, number] | null {
    const z = (this.config.relief ? elevationOf(this.field.heightAt(x, y)) : 0) + 0.6;
    const vp = this.iso.viewProj;
    const cx = vp[0] * x + vp[4] * y + vp[8] * z + vp[12];
    const cy = vp[1] * x + vp[5] * y + vp[9] * z + vp[13];
    const cw = vp[3] * x + vp[7] * y + vp[11] * z + vp[15];
    if (cw <= 1e-5) return null;
    const nx = cx / cw;
    const ny = cy / cw;
    const rect = this.canvas.getBoundingClientRect();
    return [
      rect.left + (nx * 0.5 + 0.5) * rect.width,
      rect.top + (0.5 - ny * 0.5) * rect.height,
    ];
  }

  /** Glow the placed footprint/claim tiles for a moment. */
  flashPlacement(tiles: Array<[number, number]>, aux: Array<[number, number]>): void {
    this.highlight.startFlash(tiles, aux, performance.now());
    this.overlayDirty = true;
  }

  /** Current camera focus in world tile coords (rounded). */
  focus(): [number, number] {
    return [Math.round(this.iso.focus[0]), Math.round(this.iso.focus[1])];
  }

  /** Current camera yaw in radians (for the compass rose). */
  viewYaw(): number {
    return this.view.yaw;
  }

  /** Current camera elevation in radians (for the compass rose). */
  viewElevation(): number {
    return this.view.elevation;
  }

  /** Draw the placement preview as a post-effect over the retained still. */
  private drawHighlightOverlay(
    encoder: ReturnType<GpuDeviceT["device"]["createCommandEncoder"]>,
    canvasView: WgpuTextureView,
  ): void {
    if (!this.highlight.visible || this.depthView === null) return;
    const pass = encoder.beginRenderPass({
      colorAttachments: [{
        view: canvasView,
        clearValue: { r: 0, g: 0, b: 0, a: 0 },
        loadOp: "load",
        storeOp: "store",
      }],
      depthStencilAttachment: {
        view: this.depthView,
        depthClearValue: 1.0,
        depthLoadOp: "load",
        depthStoreOp: "store",
      },
    });
    this.highlight.drawPass(pass);
    pass.end();
  }

  render(nowMs: number): void {
    this.resize();
    if (!this.ready || this.fbW < 4 || this.depthView === null || this.sceneView === null) return;
    if (this.highlight.updateFlash(nowMs)) this.overlayDirty = true;
    const rate = this.config.animationRate;
    const animate = this.config.animation && rate > 0;
    if (!animate && !this.renderDirty && !this.overlayDirty) return;
    if (animate && rate < 100 && !this.renderDirty && !this.overlayDirty) {
      const stride = Math.max(1, Math.round(100 / rate));
      this.animationTick = (this.animationTick + 1) % stride;
      if (this.animationTick !== 0) return;
    } else {
      this.animationTick = 0;
    }
    this.frameCount = (this.frameCount + 1) >>> 0;
    const full = animate || this.renderDirty;
    const debugActive = debugIndexFor(this.debugMap) !== 0;
    const canvasView = this.context.getCurrentTexture().createView();
    const bloomActive = this.config.bloom && !debugActive && this.bloom.compositeView !== null;

    if (!full) {
      // Static still: only re-present the retained image and the placement
      // highlight overlay, without re-rendering the scene.
      const encoder = this.gpu.device.createCommandEncoder();
      const stillView = bloomActive ? this.bloom.compositeView! : this.sceneView;
      this.present.render(encoder, canvasView, stillView);
      this.drawHighlightOverlay(encoder, canvasView);
      this.overlayDirty = false;
      this.gpu.queue.submit([encoder.finish()]);
      return;
    }

    const aspect = this.fbW / this.fbH;

    // on-demand lightmap bake: only when buildings/flats/sun changed
    if (this.lightMaps.stale) {
      const maps = this.lightMaps.bakeIfNeeded();
      if (maps) this.materials.setLightMaps(maps.direct, maps.radiosity);
    }
    const plotOrigin = this.cityOrigin ?? this.terrainOrigin;
    this.materials.setPlot(plotOrigin.i, plotOrigin.j, WORLD_SIZE);
    this.materials.setLightGain(1 / Math.max(this.mood.sunDir[2], 0.2));
    this.materials.sync();

    // the iso VP + the Frame record (the sky reads the basis rows and
    // the sun; the tiles read the animation time off camPos.x)
    const viewProj = this.iso.adoptPerspective(
      HALF_EXTENT * this.view.zoom, aspect, this.view.yaw, this.view.elevation,
      CAMERA_CONE_RADIANS,
    );
    const axes = this.iso.axes;
    const focal = this.iso.perspective
      ? (this.fbH * 0.5) / Math.max(this.iso.tanHalfVertical, 1e-6)
      : this.fbW * 0.8;
    this.record.viewProj = viewProj;
    // camPos.x = animation time; camPos.yz = camera ground focus (visibility/haze center)
    this.record.setCamPos([nowMs / 1000, this.iso.focus[0], this.iso.focus[1]], 0);
    this.record.setRight(axes.right, focal);
    this.record.setUp(axes.up, this.fbW);
    this.record.setFwd(axes.fwd, this.fbH);
    const [claimI, claimJ] = this.claim();
    // Re-bake the sun self-shadow map on demand, before the frame uniform
    // is overwritten with the camera view-projection.
    const shadowVP = this.shadowMap.bake(
      this.mood.sunDir,
      claimI + WORLD_SIZE / 2,
      claimJ + WORLD_SIZE / 2,
      this.boxes,
      this.wedges,
    );
    if (shadowVP) this.materials.setShadowMap(this.shadowMap.view, shadowVP);
    // params.xw: the ground mesh's integer window origin (the mesh lattice
    // snaps to whole tiles so the field never slides); params.yz: the claim
    // window's global origin (see ground-clump)
    const [viewX, viewY] = this.view.viewOrigin(this.iso.focus);
    // Frustum cull: only draw buildings and ground chunks inside the view.
    const planes = frustumPlanes(viewProj);
    this.boxes.setFrustum(planes);
    this.wedges.setFrustum(planes);
    this.ground.setFrustum(planes, viewX, viewY, claimI, claimJ);
    this.record.setParams(viewX, claimI, claimJ, viewY);
    this.record.setSunDir(this.mood.sunDir);
    // the debug maps are flat charts, not terrain: relief off whenever a
    // debug map is showing (everything except /show composite)
    this.record.setFeatures([0, 0, 0, 0]);
    this.record.setZenith(this.mood.zenith, this.mood.discSize);
    this.record.setFog(this.mood.fog, this.mood.brightness);
    this.record.setSunTint(this.mood.disc, this.mood.ambient);
    this.record.setExtras(0, 1.0, 0);
    this.record.setDebugMap(debugIndexFor(this.debugMap));
    this.record.setGrade([255, 255, 255], GROUND_GRADE);
    this.gpu.queue.writeBuffer(this.frameUniform.raw, 0, this.record.data);

    // Camera-space feature-map prepass: every later effect reads this
    // screen-space material-layer map instead of resampling feature maps.
    if (this.featureView !== null) {
      const featureEncoder = this.gpu.device.createCommandEncoder();
      const featurePass = featureEncoder.beginRenderPass({
        colorAttachments: [{
          view: this.featureView,
          clearValue: { r: 0, g: 0, b: 0, a: 1 },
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
      this.ground.drawFeature(featurePass);
      if (this.boxes.visible) this.boxes.drawFeature(featurePass);
      if (this.wedges.visible) this.wedges.drawFeature(featurePass);
      featurePass.end();
      this.gpu.queue.submit([featureEncoder.finish()]);
    }

    const encoder = this.gpu.device.createCommandEncoder();
    this.scene.generate(this.queue, encoder);
    const pass = encoder.beginRenderPass({
      colorAttachments: [{
        view: this.sceneView,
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
    // Stage order: base geometry → light map (multiply) → radiosity
    // (additive) → haze (alpha), then the specular/glare convolution stage.
    if (this.sky.visible) this.sky.drawPass(pass);
    this.ground.drawPass(pass);
    if (this.boxes.visible) this.boxes.drawPass(pass);
    if (this.wedges.visible) this.wedges.drawPass(pass);
    if (!debugActive) {
      this.ground.drawLightPass(pass);
      if (this.boxes.visible) this.boxes.drawLightPass(pass);
      if (this.wedges.visible) this.wedges.drawLightPass(pass);
      this.ground.drawRadioPass(pass);
      if (this.boxes.visible) this.boxes.drawRadioPass(pass);
      if (this.wedges.visible) this.wedges.drawRadioPass(pass);
      this.ground.drawHazePass(pass);
    }
    pass.end();
    if (!debugActive && this.config.glare) {
      this.glare.render(encoder, this.sceneView, this.depthView, this.boxes, this.wedges);
    }
    if (bloomActive) this.bloom.render(encoder);
    const stillView = bloomActive && this.bloom.compositeView !== null
      ? this.bloom.compositeView
      : this.sceneView;
    this.present.render(encoder, canvasView, stillView);
    this.drawHighlightOverlay(encoder, canvasView);
    this.renderDirty = false;
    this.overlayDirty = false;
    this.gpu.queue.submit([encoder.finish()]);
  }

  destroy(): void {
    clearInterval(this.fpsTimer);
    this.canvas.removeEventListener("wheel", this.onWheel);
    this.canvas.removeEventListener("pointerdown", this.onPointerDown);
    this.canvas.removeEventListener("pointermove", this.onPointerMove);
    this.canvas.removeEventListener("pointerup", this.onPointerEnd);
    this.canvas.removeEventListener("pointercancel", this.onPointerEnd);
    this.canvas.removeEventListener("pointerleave", this.onPointerLeave);
    this.canvas.removeEventListener("contextmenu", this.onContextMenu);
    this.depthTexture?.destroy();
    this.featureTexture?.destroy();
    this.sceneTexture?.destroy();
    this.glare.dispose();
    this.bloom.dispose();
    this.lightMaps.dispose();
    this.shadowMap.dispose();
    this.materials.dispose();
    this.gpu.device.destroy();
  }
}

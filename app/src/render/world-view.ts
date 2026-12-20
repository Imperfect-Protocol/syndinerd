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
  DEFAULT_TIME_OF_DAY, FrameRecord, frustumPlanes, GpuBuffer, GpuDevice,
  GROUND_GRADE, IsoCamera, KernelQueue, Light, Scene, SkyClump, SKY_MOODS,
  TEXU,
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
import { DEBUG_MAPS, debugIndexFor } from "./debug-maps";
import { FlatsBaker } from "./flats-baker";
import { GpuTextureUpload } from "./gpu-texture-upload";
import { WorldBindingsFactory } from "./world-bindings";
import { FlybyPath, type CameraPose } from "./flyby/flyby-path";

export { DEBUG_MAPS, debugIndexFor } from "./debug-maps";

export interface FrameTimings {
  framesMs: number;
  frameCount: number;
  frameTimesMs: number[];
}

export interface RenderTimings extends FrameTimings {
  fullMs: number;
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
  private shadow = 100;
  /** Radiosity power 10..80 percent. */
  private lightPower = 80;
  /** Absolute rendered-frame counter, wrapping at 2^32. */
  private frameCount = 0;
  private lastFpsFrames = 0;
  private lastFpsMs = 0;
  private fps = 0;
  private readonly fpsTimer: ReturnType<typeof setInterval>;
  private flyby: { path: FlybyPath; startedAt: number; saved: CameraPose } | null = null;
  private flybyTiming: {
    samples: number[];
    pending: Promise<void>[];
    resolve: (timings: FrameTimings) => void;
  } | null = null;

  private previewAnchor: [number, number] | null = null;
  private dragPointer: number | null = null;
  private dragX = 0;
  private dragY = 0;
  private dragMoved = false;
  /** Ctrl/Cmd-drag orbits the camera instead of panning. */
  private dragRotate = false;

  /** Wires the renderer collaborators and GPU pipelines; kept as one declarative composition block so resource ownership and bind order stay visible. */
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
    const bindings = await WorldBindingsFactory.create(gpu, terrain);
    return new WorldView(
      gpu, canvas, context, format, terrain, founded,
      bindings.group0, bindings.group0Layout, bindings.frameUniform, bindings.flatsUniform,
      bindings.materials, bindings.serverHeightsTex, bindings.biomeTex
    );
  }

  private requestRender(): void {
    this.renderDirty = true;
  }

  private requestOverlay(): void {
    this.overlayDirty = true;
  }

  private onWheel = (event: WheelEvent): void => {
    event.preventDefault();
    this.cancelFlyby();
    this.view.zoomBy(event.deltaY);
    this.requestRender();
  };

  private onContextMenu = (event: MouseEvent): void => {
    if (event.ctrlKey || event.metaKey) event.preventDefault();
  };

  private onPointerDown = (event: PointerEvent): void => {
    const orbit = event.ctrlKey || event.metaKey;
    if (event.button !== 0 && !orbit) return;
    this.cancelFlyby();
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
    const ray = this.viewRay(clientX, clientY);
    if (!ray) return 0;
    let bestId = 0;
    let bestT = Infinity;
    for (const building of this.buildingRefs) {
      const hit = this.buildingHit(building, ray);
      if (hit !== null && hit < bestT) {
        bestT = hit;
        bestId = building.id ?? 0;
      }
    }
    return bestId;
  }

  private viewRay(clientX: number, clientY: number): { eye: number[]; dir: number[] } | null {
    const [gx, gy] = this.groundAt(clientX, clientY);
    const eye = this.iso.position;
    const rx = gx - eye[0];
    const ry = gy - eye[1];
    const rz = -eye[2];
    const rl = Math.hypot(rx, ry, rz);
    if (rl < 1e-6) return null;
    return { eye: [...eye], dir: [rx / rl, ry / rl, rz / rl] };
  }

  private buildingHit(building: BuildingRef, ray: { eye: number[]; dir: number[] }): number | null {
    const id = building.id ?? 0;
    if (id < 1) return null;
    const originI = this.cityOrigin?.i ?? 0;
    const originJ = this.cityOrigin?.j ?? 0;
    const kind = building.kind as BuildingKind;
    const [rw, rh] = rotatedFootprint(kind, building.rot);
    const x0 = originI + building.i;
    const y0 = originJ + building.j;
    const lift = this.buildingLift(x0, y0, rw, rh);
    const height = this.buildingHeight(building, kind);
    const ix = this.slabInterval(ray.eye[0], ray.dir[0], x0, x0 + rw);
    const iy = this.slabInterval(ray.eye[1], ray.dir[1], y0, y0 + rh);
    const iz = this.slabInterval(ray.eye[2], ray.dir[2], lift, lift + height);
    if (!ix || !iy || !iz) return null;
    const lo = Math.max(ix[0], iy[0], iz[0], 0);
    const hi = Math.min(ix[1], iy[1], iz[1]);
    return lo <= hi ? lo : null;
  }

  private buildingLift(x0: number, y0: number, rw: number, rh: number): number {
    let lift = 0;
    for (let k = 0; k <= 2; k++) {
      for (let m = 0; m <= 2; m++) {
        lift = Math.max(lift, elevationOf(this.field.heightAt(x0 + (rw * k) / 2, y0 + (rh * m) / 2)));
      }
    }
    return lift;
  }

  private buildingHeight(building: BuildingRef, kind: BuildingKind): number {
    if (building.complete !== false) return templateHeight(kind);
    return 0.25 + 0.55 * Math.max(0, Math.min(1, building.progress ?? 0));
  }

  private slabInterval(o: number, d: number, lo: number, hi: number): [number, number] | null {
    if (Math.abs(d) < 1e-9) return o >= lo && o <= hi ? [-Infinity, Infinity] : null;
    const a = (lo - o) / d;
    const c = (hi - o) / d;
    return a < c ? [a, c] : [c, a];
  }

  /** Highlight the footprint under the cursor and remember whether it fits.
   *  Computed once per square: moving the cursor within the same square
   *  recomputes nothing. */
  private previewAt(clientX: number, clientY: number): void {
    if (!this.placing) return;
    const anchor = this.previewAnchorAt(clientX, clientY);
    if (!anchor) return;
    const { ax, ay } = anchor;
    this.previewAnchor = [ax, ay];
    const [ci, cj] = this.claim();
    const tiles = this.previewTiles(ax, ay, ci, cj);
    const outcome = this.previewOutcome(tiles);
    this.hover = outcome.shown;
    this.hoverValid = outcome.valid;
    this.highlight.show(outcome.shown, outcome.valid, outcome.aux);
    this.requestOverlay();
  }

  private previewAnchorAt(clientX: number, clientY: number): { ax: number; ay: number } | null {
    const placing = this.placing!;
    const [x, y] = this.groundAt(clientX, clientY);
    const [rw, rh] = rotatedFootprint(placing.kind, placing.rot);
    const ax = Math.floor(x) - Math.floor((rw - 1) / 2);
    const ay = Math.floor(y) - Math.floor((rh - 1) / 2);
    if (this.previewAnchor && this.previewAnchor[0] === ax && this.previewAnchor[1] === ay) return null;
    return { ax, ay };
  }

  private previewTiles(ax: number, ay: number, ci: number, cj: number): Array<[number, number]> {
    const placing = this.placing!;
    const [rw, rh] = rotatedFootprint(placing.kind, placing.rot);
    const tiles: Array<[number, number]> = [];
    for (let j = 0; j < rh; j++) {
      for (let i = 0; i < rw; i++) tiles.push([ax + i, ay + j]);
    }
    return tiles;
  }

  private previewOutcome(tiles: Array<[number, number]>) {
    const [ci, cj] = this.claim();
    let valid = tiles.every(([gx, gy]) =>
      gx >= ci && gx < ci + WORLD_SIZE && gy >= cj && gy < cj + WORLD_SIZE && !this.field.isWater(gx, gy)
    );
    let shown = tiles;
    let aux: Array<[number, number]> = [];
    if (this.placing?.preview) {
      const res = this.placing.preview(tiles);
      if (res) {
        valid = res.ok;
        aux = res.aux;
        if (res.tiles) shown = res.tiles;
      }
    }
    return { shown, valid, aux };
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
    const data = FlatsBaker.bake(flats, originI, originJ);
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
    GpuTextureUpload.upload(this.gpu, tex, padded, rowBytes, n, n);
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
    if (terrain.seed !== this.field.seed) {
      GpuTextureUpload.upload(this.gpu, this.biomeTex, new Uint32Array([terrain.seed >>> 0]), 256, 1, 1);
      const flats = this.field.flats;
      this.field = new TerrainField(terrain.seed);
      this.field.flats = flats;
    }
    this.cityOrigin = founded ? { i: terrain.originI, j: terrain.originJ } : null;
    if (founded) this.ground.setCity(terrain.originI, terrain.originJ, terrain.tiles);
    this.setBuildings(this.buildingRefs);
  }

  /** Queue an on-demand lightmap bake (coalesced; runs at next render).
   *  Until the first building confirms the city origin there is no plot to
   *  light, so the maps stay off. */
  private requestLightMapBake(): void {
    if (this.cityOrigin === null) {
      this.clearLightMaps();
      return;
    }
    this.materials.setPlot(this.cityOrigin.i, this.cityOrigin.j, WORLD_SIZE);
    this.lightMaps.request({
      field: this.field,
      originI: this.cityOrigin.i,
      originJ: this.cityOrigin.j,
      buildings: this.buildingRefs,
      sunDir: this.mood.sunDir,
    });
    this.requestRender();
  }

  private clearLightMaps(): void {
    if (this.lightMaps.directMap === null && this.lightMaps.radiosityMap === null) return;
    this.lightMaps.clear();
    this.materials.setLightMaps(null, null);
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
    this.cancelFlyby();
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
    this.cancelFlyby();
    const target = this.view.centreTarget(this.cityOrigin);
    if (target) this.iso.centreOn(target[0], target[1]);
    else this.iso.centre();
    this.requestRender();
  }

  /** Move camera focus to a world tile coord. */
  goto(x: number, y: number): void {
    this.cancelFlyby();
    this.iso.centreOn(x, y);
    this.requestRender();
  }

  /** Start the slow figure-eight demo flyby over the town. */
  startFlyby(): void {
    const center = this.flybyCenter();
    const saved = this.currentPose();
    this.flyby = {
      path: new FlybyPath({ centerX: center[0], centerY: center[1], start: saved }),
      startedAt: performance.now(),
      saved,
    };
    this.requestRender();
  }

  private flybyCenter(): [number, number] {
    return this.cityOrigin
      ? [this.cityOrigin.i + WORLD_SIZE / 2, this.cityOrigin.j + WORLD_SIZE / 2]
      : [this.iso.focus[0], this.iso.focus[1]];
  }

  private currentPose(): CameraPose {
    return {
      focusX: this.iso.focus[0],
      focusY: this.iso.focus[1],
      zoom: this.view.zoom,
      yaw: this.view.yaw,
      elevation: this.view.elevation,
    };
  }

  /** End the demo and return the camera to where it was before the flyby. */
  stopFlyby(): void {
    if (this.flyby !== null) {
      this.applyCameraPose(this.flyby.saved);
      this.flyby = null;
      this.requestRender();
    }
    this.finishFlybyTiming();
  }

  private cancelFlyby(): void {
    this.flyby = null;
    this.finishFlybyTiming();
  }

  private updateFlyby(nowMs: number): boolean {
    if (this.flyby === null) return false;
    const pose = this.flyby.path.poseAt(nowMs - this.flyby.startedAt);
    if (pose === null) {
      this.applyCameraPose(this.flyby.saved);
      this.flyby = null;
      this.finishFlybyTiming();
      this.requestRender();
      return false;
    }
    this.applyCameraPose(pose);
    return true;
  }

  private applyCameraPose(pose: CameraPose): void {
    this.view.zoom = pose.zoom;
    this.view.yaw = pose.yaw;
    this.view.elevation = pose.elevation;
    this.iso.centreOn(pose.focusX, pose.focusY);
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

  /** Measure one full re-render (including a fresh light/shadow bake, like
   *  a state-changing frame) and a batch of normal full frames. */
  async timeFullRender(frameCount = 50): Promise<RenderTimings> {
    const fullMs = await this.timeFullRenderOnce();
    const frameTimesMs = await this.timeFrames(frameCount);
    const framesMs = frameTimesMs.reduce((sum, ms) => sum + ms, 0);
    return { fullMs, framesMs, frameCount, frameTimesMs };
  }

  /** Run the real flyby and collect per-frame render timings until it ends. */
  timeFlyby(): Promise<FrameTimings> {
    this.stopFlyby();
    return new Promise((resolve) => {
      this.flybyTiming = { samples: [], pending: [], resolve };
      this.startFlyby();
    });
  }

  private recordFlybyFrame(startMs: number): void {
    const session = this.flybyTiming;
    if (session === null) return;
    const frame = this.waitForGpu().then(() => {
      session.samples.push(performance.now() - startMs);
    });
    session.pending.push(frame);
  }

  private finishFlybyTiming(): void {
    const session = this.flybyTiming;
    if (session === null) return;
    this.flybyTiming = null;
    void Promise.all(session.pending).then(() => {
      const framesMs = session.samples.reduce((sum, ms) => sum + ms, 0);
      session.resolve({
        framesMs,
        frameCount: session.samples.length,
        frameTimesMs: session.samples,
      });
    });
  }

  private async timeFullRenderOnce(): Promise<number> {
    const start = performance.now();
    this.clearLightMaps();
    this.requestLightMapBake();
    this.shadowMap.markDirty();
    this.renderDirty = true;
    this.render(performance.now());
    await this.waitForGpu();
    return performance.now() - start;
  }

  private async timeFrames(frameCount: number): Promise<number[]> {
    const times: number[] = [];
    for (let i = 0; i < frameCount; i++) {
      const start = performance.now();
      this.renderDirty = true;
      this.render(performance.now());
      await this.waitForGpu();
      times.push(performance.now() - start);
    }
    return times;
  }

  private async waitForGpu(): Promise<void> {
    const queue = this.gpu.device.queue as unknown as {
      onSubmittedWorkDone?: () => Promise<unknown>;
    };
    if (queue.onSubmittedWorkDone) await queue.onSubmittedWorkDone();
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
    const flying = this.updateFlyby(nowMs);
    const frameStart = flying && this.flybyTiming !== null ? performance.now() : null;
    const animate = this.animationActive(flying);
    if (animate === null) return;
    this.frameCount = (this.frameCount + 1) >>> 0;
    const full = animate || this.renderDirty;
    const debugActive = debugIndexFor(this.debugMap) !== 0;
    const canvasView = this.context.getCurrentTexture().createView();
    const bloomActive = this.config.bloom && !debugActive && this.bloom.compositeView !== null;
    if (!full) {
      this.renderStill(canvasView, bloomActive);
      return;
    }
    this.renderScene(nowMs, canvasView, debugActive, bloomActive);
    if (frameStart !== null) this.recordFlybyFrame(frameStart);
  }

  /** Returns whether animation is active, or null when this tick is skipped. */
  private animationActive(flying: boolean): boolean | null {
    const rate = this.config.animationRate;
    const animate = flying || (this.config.animation && rate > 0);
    if (!animate && !this.renderDirty && !this.overlayDirty) return null;
    if (!flying && animate && rate < 100 && !this.renderDirty && !this.overlayDirty) {
      const stride = Math.max(1, Math.round(100 / rate));
      this.animationTick = (this.animationTick + 1) % stride;
      if (this.animationTick !== 0) return null;
    } else {
      this.animationTick = 0;
    }
    return animate;
  }

  /** Static still: re-present the retained image and placement overlay. */
  private renderStill(canvasView: WgpuTextureView, bloomActive: boolean): void {
    const encoder = this.gpu.device.createCommandEncoder();
    const stillView = bloomActive ? this.bloom.compositeView! : this.sceneView!;
    this.present.render(encoder, canvasView, stillView);
    this.drawHighlightOverlay(encoder, canvasView);
    this.overlayDirty = false;
    this.gpu.queue.submit([encoder.finish()]);
  }

  private renderScene(
    nowMs: number,
    canvasView: WgpuTextureView,
    debugActive: boolean,
    bloomActive: boolean
  ): void {
    this.bakeLightMaps();
    this.syncMaterials();
    const view = this.prepareView(nowMs);
    this.bakeShadow(view.claimI, view.claimJ);
    this.setFrustums(view.viewProj, view.viewX, view.viewY, view.claimI, view.claimJ);
    this.writeFrameRecord(nowMs, view);
    this.drawFeaturePrepass();
    const encoder = this.gpu.device.createCommandEncoder();
    this.scene.generate(this.queue, encoder);
    this.drawScenePass(encoder, debugActive);
    this.drawPostEffects(encoder, canvasView, debugActive, bloomActive);
    this.renderDirty = false;
    this.overlayDirty = false;
    this.gpu.queue.submit([encoder.finish()]);
  }

  private bakeLightMaps(): void {
    if (!this.lightMaps.stale) return;
    const maps = this.lightMaps.bakeIfNeeded();
    if (maps) this.materials.setLightMaps(maps.direct, maps.radiosity);
  }

  private syncMaterials(): void {
    if (this.cityOrigin) {
      this.materials.setPlot(this.cityOrigin.i, this.cityOrigin.j, WORLD_SIZE);
    }
    this.materials.setLightGain(1 / Math.max(this.mood.sunDir[2], 0.2));
    const lightMapActive = this.config.lightmap && this.lightMaps.directMap !== null;
    this.materials.setClaimHighlight(!lightMapActive);
    this.materials.setGridFade(this.flyby ? 0 : this.cityOrigin ? 0.5 : 1);
    this.materials.sync();
  }

  private prepareView(nowMs: number) {
    const aspect = this.fbW / this.fbH;
    const viewProj = this.iso.adoptPerspective(
      HALF_EXTENT * this.view.zoom, aspect, this.view.yaw, this.view.elevation,
      CAMERA_CONE_RADIANS,
    );
    const axes = this.iso.axes;
    const focal = this.iso.perspective
      ? (this.fbH * 0.5) / Math.max(this.iso.tanHalfVertical, 1e-6)
      : this.fbW * 0.8;
    this.record.viewProj = viewProj;
    this.record.setCamPos([nowMs / 1000, this.iso.focus[0], this.iso.focus[1]], 0);
    this.record.setRight(axes.right, focal);
    this.record.setUp(axes.up, this.fbW);
    this.record.setFwd(axes.fwd, this.fbH);
    const [claimI, claimJ] = this.claim();
    const [viewX, viewY] = this.view.viewOrigin(this.iso.focus);
    return { viewProj, claimI, claimJ, viewX, viewY };
  }

  private bakeShadow(claimI: number, claimJ: number): void {
    const shadowVP = this.shadowMap.bake(
      this.mood.sunDir,
      claimI + WORLD_SIZE / 2,
      claimJ + WORLD_SIZE / 2,
      this.boxes,
      this.wedges,
    );
    if (shadowVP) this.materials.setShadowMap(this.shadowMap.view, shadowVP);
  }

  private setFrustums(
    viewProj: Float32Array,
    viewX: number,
    viewY: number,
    claimI: number,
    claimJ: number
  ): void {
    const planes = frustumPlanes(viewProj);
    this.boxes.setFrustum(planes);
    this.wedges.setFrustum(planes);
    this.ground.setFrustum(planes, viewX, viewY, claimI, claimJ);
  }

  private writeFrameRecord(
    nowMs: number,
    view: { claimI: number; claimJ: number; viewX: number; viewY: number }
  ): void {
    this.record.setParams(view.viewX, view.claimI, view.claimJ, view.viewY);
    this.record.setSunDir(this.mood.sunDir);
    this.record.setFeatures([0, 0, 0, 0]);
    this.record.setZenith(this.mood.zenith, this.mood.discSize);
    this.record.setFog(this.mood.fog, this.mood.brightness);
    this.record.setSunTint(this.mood.disc, this.mood.ambient);
    this.record.setExtras(0, 1.0, 0);
    this.record.setDebugMap(debugIndexFor(this.debugMap));
    this.record.setGrade([255, 255, 255], GROUND_GRADE);
    this.gpu.queue.writeBuffer(this.frameUniform.raw, 0, this.record.data);
  }

  private drawFeaturePrepass(): void {
    if (this.featureView === null) return;
    const encoder = this.gpu.device.createCommandEncoder();
    const pass = encoder.beginRenderPass({
      colorAttachments: [{
        view: this.featureView,
        clearValue: { r: 0, g: 0, b: 0, a: 1 },
        loadOp: "clear",
        storeOp: "store",
      }],
      depthStencilAttachment: {
        view: this.depthView!,
        depthClearValue: 1.0,
        depthLoadOp: "clear",
        depthStoreOp: "store",
      },
    });
    this.ground.drawFeature(pass);
    if (this.boxes.visible) this.boxes.drawFeature(pass);
    if (this.wedges.visible) this.wedges.drawFeature(pass);
    pass.end();
    this.gpu.queue.submit([encoder.finish()]);
  }

  private drawScenePass(
    encoder: ReturnType<GpuDeviceT["device"]["createCommandEncoder"]>,
    debugActive: boolean
  ): void {
    const pass = encoder.beginRenderPass({
      colorAttachments: [{
        view: this.sceneView!,
        clearValue: { r: 0.72, g: 0.78, b: 0.84, a: 1.0 },
        loadOp: "clear",
        storeOp: "store",
      }],
      depthStencilAttachment: {
        view: this.depthView!,
        depthClearValue: 1.0,
        depthLoadOp: "clear",
        depthStoreOp: "store",
      },
    });
    if (this.sky.visible) this.sky.drawPass(pass);
    this.ground.drawPass(pass);
    if (this.boxes.visible) this.boxes.drawPass(pass);
    if (this.wedges.visible) this.wedges.drawPass(pass);
    if (!debugActive) this.drawLightPasses(pass);
    pass.end();
  }

  private drawLightPasses(pass: ReturnType<ReturnType<GpuDeviceT["device"]["createCommandEncoder"]>["beginRenderPass"]>): void {
    if (this.lightMaps.directMap !== null) {
      this.ground.drawLightPass(pass);
      if (this.boxes.visible) this.boxes.drawLightPass(pass);
      if (this.wedges.visible) this.wedges.drawLightPass(pass);
      this.ground.drawRadioPass(pass);
      if (this.boxes.visible) this.boxes.drawRadioPass(pass);
      if (this.wedges.visible) this.wedges.drawRadioPass(pass);
    }
    this.ground.drawHazePass(pass);
  }

  private drawPostEffects(
    encoder: ReturnType<GpuDeviceT["device"]["createCommandEncoder"]>,
    canvasView: WgpuTextureView,
    debugActive: boolean,
    bloomActive: boolean
  ): void {
    if (!debugActive && this.config.glare) {
      this.glare.render(encoder, this.sceneView!, this.depthView!, this.boxes, this.wedges);
    }
    if (bloomActive) this.bloom.render(encoder);
    const stillView = bloomActive && this.bloom.compositeView !== null
      ? this.bloom.compositeView
      : this.sceneView!;
    this.present.render(encoder, canvasView, stillView);
    this.drawHighlightOverlay(encoder, canvasView);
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

# HANDOVER — SyndiNERD WebGPU isometric city

## What we are building

A fullscreen isometric flat-world city app ("Artificial God" chat builder):

- **App**: `imperfect-labs/syndinerd/app` — Next.js 15 + TypeScript, port 3100.
  `npm install && npm run dev`. `?demo=1` pre-founds a city (populated screenshot state).
- **Graphics library**: `syndinerd/imperfect-graphics` (git submodule of the
  imperfect-graphics repo) — a VERBATIM copy of
  `skynerd_genesis/src/pipeline/*` (scene graph, KernelQueue, GpuBuffer, FrameRecord,
  SkyClump, terrain/flora kernels, WGSL law) plus two additions: `scene/iso-camera.ts`
  (IsoCamera, orthographic, Z-up) and `geometries/box.ts`. Consumed by the app via
  `package.json` → `"imperfect-graphics": "file:../imperfect-graphics"`.
  NEVER touch `skynerd_genesis` itself. Library import specifiers were de-extensioned
  (`.js` → none) for bundler resolution.
- **World**: flat 48×48 tiles on the XY plane (Z-up!), tile ids from
  `src/lib/world/terrain.ts` (seeded value noise; WATER/SAND/COAST/GRASS/GRAVEL/CONCRETE;
  ocean pushed to the east edge; coast = sand touching water).
- **Economy**: `src/lib/economy/god.ts` — DETERMINISTIC and authoritative (credits,
  placement, daily ledger). The LLM (Nebius, `/api/god` route) only re-phrases its
  replies. Chat flow: `build a city at the east coast` → quote → `build` → founded.

## What WORKS (verified)

- UI: navbar credits/day/pop (upper right), chatbox + folding chat console, suggestion chips.
- Economy: full flow verified (founding 1,000 cr, plaza concrete tiles, advance-day ledger, 6,184 cr end state).
- WebGPU init: library `GpuDevice.create()` (SkyNerd contract: never throws).
- **SkyClump renders on the user's machine** — grey/blue noon sky is visible. So:
  device, canvas context, group0 (Frame uniform + textures), render pass all work.
- Fullscreen triangle through the TILE pipeline draws (user saw a red screen when the
  tile fragment was solid red and tileVs ignored its inputs) → tile pipeline, WGSL
  module, group0 binding are VALID.

## What WAS BROKEN (root cause found + fixed, tree at HEAD has the fix)

**`IsoCamera.adopt` projected depth to OpenGL's clip range [-1, 1], but WebGPU
clips to [0, 1].** Every world point landed at ndc.z ≈ −0.34, so the rasterizer
clipped all tiles (and boxes) away; only the clear/sky colour was ever visible —
the "grey screen". The earlier "the VP is correct" check only inspected screen
x/y (`x=(X+Y)·0.024, y=(Y−X)·0.022+Z·0.044`), never depth.

Fix (in `imperfect-graphics/src/scene/iso-camera.ts`): the row-major ortho
projection is now

```
z row = [0, 0, -1/(far-near), -near/(far-near)]
```

i.e. `depth = 0` at the near plane and `1` at the far plane (WebGPU convention),
instead of `-2/(far-near), -(far+near)/(far-near)`.

The "indexed QuadGeometry path" hypothesis was a **red herring**: the bisect red
was the fullscreen-triangle build. The `vertex_index` + instance-buffer +
`draw(6, count)` pattern now in the tree is fine and stays.

Verified in the real browser WebGPU backend with the app's own shipped WGSL:
same tile pipeline rendered offscreen gives **0% non-clear pixels with the old
projection, 38.5% with the fixed one** (grass/sand/water colours), no shader or
validation errors. `tsc --noEmit` is clean in both packages.

## Current HEAD state

- `imperfect-graphics/src/scene/iso-camera.ts` — **fixed** (WebGPU [0,1] depth;
  see above). This is the only change needed for the world to appear.
- `src/render/tile-clump.ts` / `src/render/box-clump.ts` — already on the
  `vertex_index` + instance-buffer pattern; unchanged.
- `src/render/world-view.ts` — clear colour (0.72,0.78,0.84), camera
  `this.iso.adopt(36 * this.zoom, aspect)`; unchanged.

**First action**: rebuild and restart, then hard-refresh:

```bash
cd imperfect-labs/syndinerd/app
./node_modules/.bin/tsc --noEmit          # clean
npm run build && npm run start           # or: npm run dev (kill the old start first)
```

If tiles do NOT appear after this, capture the canvas and check `depthCompare`
and the VP's third row before re-bisecting the geometry path.

## Bugs already fixed (do NOT rediscover)

- `stepMode: "instance"` missing on vertex-buffer layouts → black world.
- Box instance attributes must interleave over ONE buffer with stride 32
  (offsets 0 and 16) — two separate slots at offset 0 read the same bytes.
- `bytesPerRow` for texture uploads MUST be a multiple of 256 (the 1×1 dummy
  height/biome textures in `world-view.ts` upload with bytesPerRow 256). Invalid
  bytesPerRow poisons the whole command buffer ("[Invalid CommandBuffer]" and
  everything renders nothing).
- A canvas can hold only ONE context type — never call `getContext('2d')` on the
  same canvas as `getContext('webgpu')` (this poisoned an earlier build).
- Stray `next start` on port 3100 → EADDRINUSE. Kill before starting.
- `outputFileTracingRoot` is pinned in `next.config.mjs` (stray ~/package-lock.json).
- The app folder is `syndinerd/app` (inside the existing docs repo), NOT `sindinerd`.

## Conventions

- Z-up. Tiles at z=0, lift grid to z=0.06. Boxes span z 0..height.
- `FrameRecord` (256 B) is the ONLY uniform: `frame.camPos.x` carries animation
  time (WorldView writes it there; the flat world has no eye-height use), sky
  reads right/up/fwd rows (`right.w = fbW·0.8` focal stand-in), `frame.sunDir`
  lights the boxes.
- group0 (built in `world-view.ts`): binding 0 uniform + bindings 1–4
  height/biome/noise textures + sampler (1×1 dummies for height/biome; real 256²
  noise). All clumps share it — same as SkyClump does.
- No CPU/Canvas2D fallback: WebGPU only (user's explicit requirement).
- Instance buffers: `GpuBuffer.create(gpu, bytes, BUF.VERTEX | BUF.COPY_DST)` then
  `gpu.queue.writeBuffer(raw, 0, Float32Array)`.
- Test headless (chromium for-testing binary at
  `~/Library/Caches/ms-playwright/chromium-1259/chrome-mac-arm64/Google Chrome for Testing.app/.../Google Chrome for Testing`
  with `--headless=new --enable-unsafe-webgpu --screenshot=... --enable-logging=stderr`).
  Headless compositing is FLAKY (sometimes shows nothing); the user's browser is the
  ground truth — they watch live at http://localhost:3100.

## Nice next steps (after tiles render)

- Sim humans (instanced small boxes walking tile paths).
- Wire the chat to the live Fetch.ai agent (`skymas-starter/fetch-agent` style) so
  ASI:One sessions drive the same `god.ts` economy.
- Merry Shipmas: project registration on app.merryshipmas.com still pending the
  owner's explicit yes; submissions close 20 Dec 08:59 Europe/Warsaw.
